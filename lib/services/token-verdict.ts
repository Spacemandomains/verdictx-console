import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { readJson, fail } from "../x402";
import { serviceOrigin } from "../agent-config";
import { dexscreenerToken, type DexAggregate } from "../providers/dexscreener";
import { geckoterminalTokenPools } from "../providers/geckoterminal";
import { goplusTokenSecurity, type GoPlusSecurity } from "../providers/goplus";
import { rugcheckTokenSecurity, type SolanaSecurity } from "../providers/rugcheck";
import { scoreToken, type VerdictFacts } from "../scoring";
import { generateCommentary } from "../commentary";
import {
  countRecentByPayer,
  fundingSourceFor,
  saveOperation,
} from "../db";

// ============================================================================
// SERVICE — Token Verdict ($0.02), VerdictX Console.
//
// One field in ({tokenAddress} — contractAddress / address accepted as
// aliases so bots wired for other verdict APIs can switch hosts with no
// code change), an AX1-shaped envelope out:
//   { operation_id, status_url, status,
//     result: { grade, one_liner, roast, metrics }, page_url, image_url,
//     disclaimer }
// Grades are VerdictX's own: SOLID / SHAKY / BAGGED / RUG, mapped from a
// deterministic score over real facts (DexScreener/GeckoTerminal market
// data + GoPlus on Base, RugCheck on Solana). The roast is generated from
// those facts only. Unknown token / provider failure -> 502, never
// charged. The verdict is saved to Neon BEFORE the response returns (and
// therefore before settlement finalizes), so status_url recovery is free
// and a buyer never pays twice for a lost response.
// Rate limit: 10 paid calls/minute per paying address.
// ============================================================================

export const DISCLAIMER =
  "The grade, score and facts are computed from public market and contract-security data at call time and are labelled as facts. The roast and one-liner are entertainment. Nothing here is financial advice.";

const RATE_LIMIT_PER_MIN = 10;

/** Best-effort payer wallet from the x402 payment header (v2 or v1). */
function payerFromRequest(request: NextRequest): string | null {
  const header =
    request.headers.get("payment-signature") ??
    request.headers.get("x-payment");
  if (!header) return null;
  try {
    const decoded = JSON.parse(
      Buffer.from(header, "base64").toString("utf8"),
    ) as {
      payload?: { authorization?: { from?: string } };
      accepted?: unknown;
    };
    const from = decoded.payload?.authorization?.from;
    return typeof from === "string" ? from : null;
  } catch {
    return null;
  }
}

function emptyDex(): DexAggregate {
  return {
    pairCount: 0,
    liquidityUsd: null,
    deepestPoolUsd: null,
    deepestPoolDex: null,
    volume24hUsd: null,
    buys24h: null,
    sells24h: null,
    priceChange24hPct: null,
    priceUsd: null,
    oldestPairCreatedAt: null,
    tokenName: null,
    tokenSymbol: null,
  };
}

function baseFacts(dex: DexAggregate, sec: GoPlusSecurity | null): VerdictFacts {
  const pct = (v: number | null) => (v === null ? null : v * 100);
  return {
    tokenName: dex.tokenName ?? sec?.tokenName ?? null,
    tokenSymbol: dex.tokenSymbol ?? sec?.tokenSymbol ?? null,
    priceUsd: dex.priceUsd,
    liquidityUsd: dex.liquidityUsd,
    deepestPoolUsd: dex.deepestPoolUsd,
    deepestPoolDex: dex.deepestPoolDex,
    poolCount: dex.pairCount,
    volume24hUsd: dex.volume24hUsd,
    buys24h: dex.buys24h,
    sells24h: dex.sells24h,
    priceChange24hPct: dex.priceChange24hPct,
    pairAgeDays:
      dex.oldestPairCreatedAt !== null
        ? (Date.now() - dex.oldestPairCreatedAt) / 86_400_000
        : null,
    holderCount: sec?.holderCount ?? null,
    topHolderPct: pct(sec?.topHolderPct ?? null),
    top10HolderPct: pct(sec?.top10HolderPct ?? null),
    isHoneypot: sec?.isHoneypot ?? null,
    cannotSellAll: sec?.cannotSellAll ?? null,
    isMintable: sec?.isMintable ?? null,
    canTakeBackOwnership: sec?.canTakeBackOwnership ?? null,
    transferPausable: sec?.transferPausable ?? null,
    isBlacklisted: sec?.isBlacklisted ?? null,
    isProxy: sec?.isProxy ?? null,
    isOpenSource: sec?.isOpenSource ?? null,
    ownershipRenounced:
      sec?.hasOwner === null || sec?.hasOwner === undefined
        ? null
        : !sec.hasOwner,
    buyTaxPct: sec?.buyTaxPct ?? null,
    sellTaxPct: sec?.sellTaxPct ?? null,
    isTrustListed: sec?.isTrustListed ?? null,
    mintAuthorityActive: null,
    freezeAuthorityActive: null,
    rugcheckScore: null,
    rugcheckRisks: null,
  };
}

function solanaFacts(dex: DexAggregate, sec: SolanaSecurity | null): VerdictFacts {
  const pct = (v: number | null) => (v === null ? null : v * 100);
  return {
    tokenName: dex.tokenName ?? sec?.tokenName ?? null,
    tokenSymbol: dex.tokenSymbol ?? sec?.tokenSymbol ?? null,
    priceUsd: dex.priceUsd,
    liquidityUsd: dex.liquidityUsd,
    deepestPoolUsd: dex.deepestPoolUsd,
    deepestPoolDex: dex.deepestPoolDex,
    poolCount: dex.pairCount,
    volume24hUsd: dex.volume24hUsd,
    buys24h: dex.buys24h,
    sells24h: dex.sells24h,
    priceChange24hPct: dex.priceChange24hPct,
    pairAgeDays:
      dex.oldestPairCreatedAt !== null
        ? (Date.now() - dex.oldestPairCreatedAt) / 86_400_000
        : null,
    holderCount: sec?.holderCount ?? null,
    topHolderPct: pct(sec?.topHolderPct ?? null),
    top10HolderPct: pct(sec?.top10HolderPct ?? null),
    isHoneypot: null,
    cannotSellAll: null,
    isMintable: null,
    canTakeBackOwnership: null,
    transferPausable: null,
    isBlacklisted: null,
    isProxy: null,
    isOpenSource: null,
    ownershipRenounced: null,
    buyTaxPct: null,
    sellTaxPct: null,
    isTrustListed: null,
    mintAuthorityActive: sec?.mintAuthorityActive ?? null,
    freezeAuthorityActive: sec?.freezeAuthorityActive ?? null,
    rugcheckScore: sec?.rugcheckScore ?? null,
    rugcheckRisks: sec?.riskNames ?? null,
  };
}

export async function tokenVerdictHandler(
  request: NextRequest,
): Promise<NextResponse> {
  const parsed = await readJson(request);
  if ("error" in parsed) return parsed.error;

  const rawAddress =
    parsed.body.tokenAddress ?? parsed.body.contractAddress ?? parsed.body.address;
  if (typeof rawAddress !== "string" || !rawAddress.trim()) {
    return NextResponse.json(
      {
        error:
          "Missing required field: tokenAddress (a Base 0x contract address or a Solana mint)",
      },
      { status: 400 },
    );
  }
  const addr = rawAddress.trim();

  let chain =
    typeof parsed.body.chain === "string" && parsed.body.chain.trim()
      ? parsed.body.chain.trim().toLowerCase()
      : /^0x[0-9a-fA-F]{40}$/.test(addr)
        ? "base"
        : "solana";
  if (chain !== "base" && chain !== "solana") {
    return NextResponse.json(
      { error: `Unsupported chain "${chain}": use "base" or "solana".` },
      { status: 400 },
    );
  }
  if (chain === "base" && !/^0x[0-9a-fA-F]{40}$/.test(addr)) {
    return NextResponse.json(
      { error: "Invalid Base token address: expected a 0x contract address." },
      { status: 400 },
    );
  }
  if (chain === "solana" && !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(addr)) {
    return NextResponse.json(
      { error: "Invalid Solana mint: expected a base58 mint address." },
      { status: 400 },
    );
  }

  const requestKey =
    typeof parsed.body.requestKey === "string" && parsed.body.requestKey.trim()
      ? parsed.body.requestKey.trim().slice(0, 200)
      : null;

  // --- Rate limit: 10 paid calls/min per paying address (429 = not a
  // 2xx, so an over-limit call is never charged). ---
  const payer = payerFromRequest(request);
  if (payer) {
    try {
      const recent = await countRecentByPayer(payer);
      if (recent >= RATE_LIMIT_PER_MIN) {
        return NextResponse.json(
          {
            error: `Rate limit: ${RATE_LIMIT_PER_MIN} verdict calls per minute per paying address.`,
          },
          { status: 429, headers: { "Retry-After": "60" } },
        );
      }
    } catch {
      // Rate-limit store unavailable: fail open rather than block buyers.
    }
  }

  try {
    const [dexRes, secRes] = await Promise.allSettled([
      dexscreenerToken(addr, chain),
      chain === "base"
        ? goplusTokenSecurity(addr, chain)
        : rugcheckTokenSecurity(addr),
    ]);

    let dex = dexRes.status === "fulfilled" ? dexRes.value : null;
    const sec = secRes.status === "fulfilled" ? secRes.value : null;

    // GeckoTerminal fallback when DexScreener lists no pairs.
    if (dex && dex.pairCount === 0) {
      try {
        const gecko = await geckoterminalTokenPools(addr, chain);
        if (gecko.poolCount > 0) {
          dex = {
            ...dex,
            pairCount: gecko.poolCount,
            liquidityUsd: gecko.totalReserveUsd,
            deepestPoolUsd: gecko.totalReserveUsd,
            volume24hUsd: gecko.volume24hUsd,
            oldestPairCreatedAt: gecko.oldestPoolCreatedAt,
          };
        }
      } catch {
        // Fallback failing changes nothing.
      }
    }

    const dexHasData = Boolean(dex && (dex.pairCount > 0 || dex.tokenSymbol));
    if ((!dex || !dexHasData) && !sec) {
      const dexErr = dexRes.status === "rejected" ? dexRes.reason : null;
      return fail(
        dexErr instanceof Error
          ? `No verdict data available for ${addr} on ${chain}: ${dexErr.message}`
          : `No market or security data found for ${addr} on ${chain} — the token may not exist or may not be indexed yet. No verdict was generated.`,
      );
    }
    if (!dex) dex = emptyDex();
    if (dexRes.status === "rejected") {
      dex = { ...dex, pairCount: null as unknown as number, liquidityUsd: null };
    }

    const facts =
      chain === "base"
        ? baseFacts(dex, sec as GoPlusSecurity | null)
        : solanaFacts(dex, sec as SolanaSecurity | null);
    const { verdict, grade, score, reasons } = scoreToken(facts);
    const commentary = await generateCommentary({
      grade,
      score,
      facts,
      reasons,
      chain,
    });

    const metrics = {
      liquidity: facts.liquidityUsd,
      volume: facts.volume24hUsd,
      buys: facts.buys24h,
      sells: facts.sells24h,
    };
    const providersUsed = [
      ...(dexRes.status === "fulfilled" ? ["dexscreener"] : []),
      ...(sec ? [chain === "base" ? "goplus" : "rugcheck"] : []),
    ];

    const operation_id = randomUUID();
    const origin = serviceOrigin();
    const status_url = `${origin}/api/token-verdict/operations/${operation_id}`;
    const page_url = `${origin}/v/${operation_id}`;
    const image_url = `${origin}/v/${operation_id}/card.png`;

    const result: Record<string, unknown> = {
      grade,
      score,
      verdict,
      token: { name: facts.tokenName, symbol: facts.tokenSymbol },
      address: addr,
      chain,
      one_liner: commentary.one_liner,
      roast: commentary.roast,
      commentary_engine: commentary.engine,
      metrics,
      reasons,
      facts,
      providersUsed,
      page_url,
      image_url,
    };

    // Flat top-level verdict fields (leader shape) alongside the
    // original result envelope, which existing buyers already parse.
    const envelope: Record<string, unknown> = {
      verdict,
      grade,
      score,
      reasons,
      facts,
      token: result.token,
      address: addr,
      chain,
      one_liner: commentary.one_liner,
      metrics,
      operation_id,
      status_url,
      status: "settled",
      result,
      page_url,
      image_url,
      disclaimer: DISCLAIMER,
    };

    // Save BEFORE the response returns (settlement finalizes on the 2xx):
    // a lost response is recoverable for free via status_url.
    try {
      await saveOperation({
        operation_id,
        request_key: requestKey,
        address: addr,
        chain,
        payer,
        funding_source: fundingSourceFor(payer),
        status: "prepared",
        result_json: envelope,
        created_at: new Date().toISOString(),
      });
    } catch (err) {
      return fail(
        `Verdict computed but could not be saved for recovery: ${
          err instanceof Error ? err.message : "storage failed"
        }`,
      );
    }

    return NextResponse.json(envelope);
  } catch (err) {
    return fail(err instanceof Error ? err.message : "Token verdict failed");
  }
}

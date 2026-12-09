// ============================================================================
// DEXSCREENER PROVIDER — free, no API key. Liquidity, pools, volume,
// buy/sell counts, price change and pair age for a token on a chain.
//
// Contract:
//   - HTTP failure -> throw (the service handler turns that into a 502,
//                     which is never charged).
//   - Token simply not listed -> returns an aggregate with zero pairs
//                     (that is a fact, not an error).
// ============================================================================

export interface DexAggregate {
  pairCount: number;
  /** Total USD liquidity across the token's pairs on the chain. */
  liquidityUsd: number | null;
  /** USD liquidity of the single deepest pair. */
  deepestPoolUsd: number | null;
  deepestPoolDex: string | null;
  volume24hUsd: number | null;
  /** 24h transaction counts summed across pairs (null when unreported). */
  buys24h: number | null;
  sells24h: number | null;
  /** 24h price change % of the deepest pair. */
  priceChange24hPct: number | null;
  priceUsd: number | null;
  /** Epoch ms when the OLDEST pair was created. */
  oldestPairCreatedAt: number | null;
  tokenName: string | null;
  tokenSymbol: string | null;
}

interface DexPair {
  chainId?: string;
  dexId?: string;
  baseToken?: { address?: string; name?: string; symbol?: string };
  quoteToken?: { address?: string };
  priceUsd?: string;
  volume?: { h24?: number };
  txns?: { h24?: { buys?: number; sells?: number } };
  priceChange?: { h24?: number };
  liquidity?: { usd?: number };
  pairCreatedAt?: number;
}

const CHAIN_IDS: Record<string, string> = { base: "base", solana: "solana" };

export async function dexscreenerToken(
  address: string,
  chain = "base",
): Promise<DexAggregate> {
  const chainId = CHAIN_IDS[chain] ?? chain;
  const res = await fetch(
    `https://api.dexscreener.com/latest/dex/tokens/${address}`,
    { signal: AbortSignal.timeout(20000) },
  );
  if (!res.ok) throw new Error(`DexScreener failed: HTTP ${res.status}`);
  const data = (await res.json()) as { pairs?: DexPair[] | null };
  const isSolana = chain === "solana";
  const lower = address.toLowerCase();
  const pairs = (Array.isArray(data.pairs) ? data.pairs : []).filter(
    (p) =>
      p.chainId === chainId &&
      (isSolana
        ? p.baseToken?.address === address || p.quoteToken?.address === address
        : p.baseToken?.address?.toLowerCase() === lower ||
          p.quoteToken?.address?.toLowerCase() === lower),
  );

  if (!pairs.length) {
    return {
      pairCount: 0,
      liquidityUsd: 0,
      deepestPoolUsd: 0,
      deepestPoolDex: null,
      volume24hUsd: 0,
      buys24h: 0,
      sells24h: 0,
      priceChange24hPct: null,
      priceUsd: null,
      oldestPairCreatedAt: null,
      tokenName: null,
      tokenSymbol: null,
    };
  }

  const withLiq = pairs
    .map((p) => ({ p, liq: typeof p.liquidity?.usd === "number" ? p.liquidity.usd : 0 }))
    .sort((a, b) => b.liq - a.liq);
  const deepest = withLiq[0].p;
  const baseSide = pairs.find((p) =>
    isSolana
      ? p.baseToken?.address === address
      : p.baseToken?.address?.toLowerCase() === lower,
  );
  const sumTxns = (key: "buys" | "sells"): number | null => {
    let seen = false;
    let total = 0;
    for (const p of pairs) {
      const v = p.txns?.h24?.[key];
      if (typeof v === "number") {
        seen = true;
        total += v;
      }
    }
    return seen ? total : null;
  };

  return {
    pairCount: pairs.length,
    liquidityUsd: withLiq.reduce((sum, x) => sum + x.liq, 0),
    deepestPoolUsd: withLiq[0].liq,
    deepestPoolDex: deepest.dexId ?? null,
    volume24hUsd: pairs.reduce(
      (sum, p) => sum + (typeof p.volume?.h24 === "number" ? p.volume.h24 : 0),
      0,
    ),
    buys24h: sumTxns("buys"),
    sells24h: sumTxns("sells"),
    priceChange24hPct:
      typeof deepest.priceChange?.h24 === "number"
        ? deepest.priceChange.h24
        : null,
    priceUsd: deepest.priceUsd ? Number(deepest.priceUsd) : null,
    oldestPairCreatedAt: pairs.reduce<number | null>(
      (min, p) =>
        typeof p.pairCreatedAt === "number"
          ? min === null
            ? p.pairCreatedAt
            : Math.min(min, p.pairCreatedAt)
          : min,
      null,
    ),
    tokenName: baseSide?.baseToken?.name ?? null,
    tokenSymbol: baseSide?.baseToken?.symbol ?? null,
  };
}

// ============================================================================
// AGENT CONFIG — VerdictX Console services.
//
// One paid service: Token Verdict. The homepage, /openapi.json, llms.txt,
// the A2A agent card and the /.well-known/x402 discovery file are all
// generated from this list.
//
// NOTE: keep `description` <= 500 chars. A 507-char description broke CDP
// payments on a sibling project; ~490 chars proven in production Dec 14,
// 2026. Longer text lives in /agents.md and /llms.txt.
// ============================================================================

export interface ServiceDef {
  slug: string;
  name: string;
  description: string;
  priceEnv: string;
  defaultPrice: string;
  inputExample: Record<string, unknown>;
  inputSchema: Record<string, { type: string; description: string }>;
  inputRequired: string[];
  outputExample: Record<string, unknown>;
}

export const SERVICES: ServiceDef[] = [
  {
    slug: "token-verdict",
    name: "Token Verdict",
    description:
      "Token safety check, rug check and token verdict for Base and Solana: is this token safe to buy, or a scam? Send a contract address or Solana mint, get a pre-trade verdict — grade SOLID/SHAKY/BAGGED/RUG, 0-100 token risk score, reasons and facts: honeypot flag, cannot-sell-all, buy/sell tax, mint/freeze authority, owner powers (mint, pause, blacklist, proxy), holder concentration, liquidity, pool age, volume. Unknown token = not charged. No API key.",
    priceEnv: "PRICE_TOKEN_VERDICT",
    defaultPrice: "$0.02",
    // Leader shape: GET ?address=0x…&chain=base (POST JSON aliases
    // tokenAddress / contractAddress / address also accepted).
    inputExample: {
      address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
      chain: "base",
    },
    inputSchema: {
      address: {
        type: "string",
        description:
          "Token contract address (Base 0x…) or Solana mint. GET ?address=&chain=base|solana, or POST JSON {address} (aliases: tokenAddress, contractAddress).",
      },
      chain: {
        type: "string",
        description: "Optional: 'base' (default for 0x…) or 'solana'.",
      },
      requestKey: {
        type: "string",
        description:
          "Optional caller idempotency/correlation key, stored on the operation.",
      },
    },
    inputRequired: ["address"],
    outputExample: {
      verdict: "clean",
      grade: "SOLID",
      score: 88,
      reasons: ["Deep liquidity", "No honeypot flag", "Ownership renounced"],
      facts: {
        tokenName: "USD Coin",
        tokenSymbol: "USDC",
        liquidityUsd: 98878895,
        volume24hUsd: 412000000,
        isHoneypot: false,
        cannotSellAll: false,
        buyTaxPct: 0,
        sellTaxPct: 0,
        top10HolderPct: 42.1,
      },
      token: { name: "USD Coin", symbol: "USDC" },
      address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
      chain: "base",
      one_liner: "$USDC scores 88/100 — SOLID.",
      metrics: {
        liquidity: 98878895,
        volume: 412000000,
        buys: 152340,
        sells: 148120,
      },
      operation_id: "00000000-0000-4000-8000-000000000000",
      status_url:
        "https://verdictx-console.vercel.app/api/token-verdict/operations/00000000-0000-4000-8000-000000000000",
      status: "settled",
      page_url:
        "https://verdictx-console.vercel.app/v/00000000-0000-4000-8000-000000000000",
      image_url:
        "https://verdictx-console.vercel.app/v/00000000-0000-4000-8000-000000000000/card.png",
      disclaimer:
        "The grade, score and facts are computed from public market and contract-security data at call time. The roast and one-liner are entertainment. Nothing here is financial advice.",
    },
  },
];

export function getService(slug: string): ServiceDef {
  const svc = SERVICES.find((s) => s.slug === slug);
  if (!svc) throw new Error(`Unknown service slug in agent-config: ${slug}`);
  return svc;
}

export function priceFor(svc: ServiceDef): string {
  return process.env[svc.priceEnv] ?? svc.defaultPrice;
}

/** Public origin of this deployment, e.g. https://verdictx-console.vercel.app */
export function serviceOrigin(): string {
  return (process.env.SERVICE_ORIGIN ?? "http://localhost:3000").replace(/\/$/, "");
}

/** Brand shown on the homepage, OpenAPI doc, and catalog listings. */
export const BRAND = {
  name: process.env.SERVICE_NAME ?? "VerdictX Console",
  tagline:
    process.env.SERVICE_TAGLINE ??
    "One call, one verdict: grade, roast and live metrics for any Base or Solana token — with the contract-safety facts shown, not hidden.",
};

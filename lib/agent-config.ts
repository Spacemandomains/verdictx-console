// ============================================================================
// AGENT CONFIG — VerdictX Console services.
//
// One paid service: Token Verdict. The homepage, /openapi.json, llms.txt,
// the A2A agent card and the /.well-known/x402 discovery file are all
// generated from this list.
//
// NOTE: keep `description` SHORT (<= 270 chars). A 507-char description
// broke CDP payments on a sibling project — the long text lives in
// /agents.md and /llms.txt, the 402 challenge carries the short version.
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
      "Token verdict for Base and Solana: a grade, one-liner, roast and live metrics (liquidity, volume, buys, sells) over deterministic contract-safety facts — honeypot, mint/freeze, holder concentration. Returns a shareable verdict page and card.",
    priceEnv: "PRICE_TOKEN_VERDICT",
    defaultPrice: "$0.02",
    inputExample: {
      tokenAddress: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
    },
    inputSchema: {
      tokenAddress: {
        type: "string",
        description:
          "Token contract address (Base 0x…) or Solana mint. Aliases accepted: contractAddress, address.",
      },
      chain: {
        type: "string",
        description: "Optional: 'base' (default) or 'solana'.",
      },
      requestKey: {
        type: "string",
        description:
          "Optional caller idempotency/correlation key, stored on the operation.",
      },
    },
    inputRequired: ["tokenAddress"],
    outputExample: {
      operation_id: "00000000-0000-4000-8000-000000000000",
      status_url:
        "https://verdictx-console.vercel.app/api/token-verdict/operations/00000000-0000-4000-8000-000000000000",
      status: "settled",
      result: {
        grade: "SOLID",
        score: 88,
        one_liner: "$USDC scores 88/100 — SOLID.",
        roast:
          "Deep liquidity, real volume, and no contract traps in the data checked. The roast writes itself: there is barely anything to roast.",
        metrics: {
          liquidity: 98878895,
          volume: 412000000,
          buys: 152340,
          sells: 148120,
        },
      },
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

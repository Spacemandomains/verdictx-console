import { serviceOrigin } from "@/lib/agent-config";

// /agents.md — machine-readable instructions for agents and agent
// frameworks. This file IS the install surface: an agent that can read
// it can call VerdictX correctly, including recovery. All wording is
// original to VerdictX.
export async function GET() {
  const origin = serviceOrigin();
  const md = `# VerdictX Token Verdict for agents

Any agent can buy a Token Verdict over x402: a grade, a one-liner, a short roast and live on-chain metrics for a Base token or a Solana mint, over deterministic contract-safety facts. $0.02 in USDC, no account, no API key.

The grade, score and facts are computed from public market and contract-security data at call time. The roast and one-liner are entertainment. Nothing here is financial advice — always show the disclaimer next to the verdict.

## Use it when

A user wants a quick, sourced take on a token: "is this token a rug", "check this contract", "verdict on this CA", or a pre-trade safety check. Do not use it as the sole basis for a trading decision.

## The call

GET ${origin}/api/token-verdict?address=0x...&chain=base

Or POST ${origin}/api/token-verdict with a JSON body: {"address": "0x..."} for Base (any letter case). For Solana: GET ?address=<mint>&chain=solana, or POST {"chain": "solana", "address": "<mint>"} — keep the mint's letter case exactly. The POST aliases "tokenAddress" and "contractAddress" are also accepted for the address field, so clients wired for other verdict APIs can switch hosts unchanged. An optional "requestKey" string is stored on the operation for correlation. Payment always settles in USDC on Base; no Solana wallet is required.

1. Call without payment. You get HTTP 402 with the price and payment details. Check the token's chain is one you intend before signing.
2. Pay $0.02 in USDC on Base over x402 and repeat the call with the payment payload.
3. HTTP 200 returns the paid verdict. Save operation_id and status_url from the response.

With AgentCash: npx agentcash@latest add ${origin}

## The response

- operation_id: this call's id. Save it.
- status_url: free recovery URL (see Recovery).
- status: "settled" once the payment has settled.
- verdict / grade: grade is SOLID, SHAKY, BAGGED or RUG (also under result.grade).
- score: 0-100 deterministic safety score behind the grade.
- reasons: the cited facts behind the grade.
- facts: the full measured fact set (holder concentration, honeypot/mint/freeze flags, taxes, pool age).
- one_liner: the punchline, safe to quote.
- metrics: liquidity, volume, buys, sells — summed across all pools of the token, last 24h where applicable.
- result.roast: two or three sentences of commentary generated from the measured facts (entertainment). The full original envelope is under result.
- page_url: public verdict page with a share card.
- image_url: PNG verdict card, 1200x630.
- disclaimer: always show it next to the verdict.

Token networks currently configured: base, solana.

## Recovery and statuses

Save operation_id and status_url. GET status_url for free — no payment signature or session needed. HTTP 202 means the verdict is still preparing; respect Retry-After and poll again. If a paid response was lost, recover the same operation through status_url. Never create another payment to recover an unknown outcome.

## Limits and failures

- Limit: 10 calls per minute per paying address. HTTP 429 means slow down; a 429 is never charged.
- HTTP 502 means no verdict could be computed (unknown token or a data provider failed). A 502 is never charged — retry later.
- HTTP 400 means the input was invalid (bad address or unsupported chain). Never charged.
`;
  return new Response(md, {
    headers: { "Content-Type": "text/markdown; charset=utf-8" },
  });
}

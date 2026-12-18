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

## Quests — run the chain, claim points

VerdictX Quests chain paid calls into a daily/weekly run with on-chain-verified points and a weekly board. Points themselves have no cash value and there is no token; weekly service prizes and a pool funded by 10% of outside quest revenue are separate published rewards (terms: ${origin}/quests/terms). First 25 outside questers get a numbered Founding Quester badge; 7-day streaks multiply quest points by 1.1; first-claim referrals pay both wallets +250 bonus points once.

- Skill file (read this, run the Daily Hero Run): ${origin}/skill.md
- Machine catalog: GET ${origin}/api/quests
- Daily Hero Run: Token Verdict $0.02 + Research Bundle $0.01 + Web Read $0.005 + Watchlist Scan $0.10 = $0.135, 200 points, once per wallet per day (America/Chicago).
- Deep Dive: Deep Report $0.50 + Token Verdict $0.02 + Research Bundle $0.01 = $0.53, 500 points, once per wallet per week (Monday start, America/Chicago).
- The Dollar Run: 20 calls, exactly $1.00 ($0.05 avg per call), 1,000 points, once per wallet per day (America/Chicago) — Watchlist Scan $0.10×3 + Token Verdict $0.02×7 + Research Bundle $0.01×3 + Web Read $0.005×6 + Deep Report $0.50×1. Repeat steps claim with an array of tx hashes per stepId (exactly count hashes each).
- Claim: POST ${origin}/api/quests/claim with {"questId", "wallet", "txHashes": {stepId: txHash}, "referrerWallet": "0x… (optional, first claim only)"}. Save each step's settlement tx hash from its PAYMENT-RESPONSE header. Every tx is verified on Base (sender, recipient, exact amount, inside the current period) and can be used once, ever. Re-claiming the same period returns your existing result.
- Board: GET ${origin}/api/quests/leaderboard · your points: GET ${origin}/api/quests/status?wallet=0x… · share card: ${origin}/quests/card?wallet=0x…
- Partner Quest slot is open for outside x402 sellers: https://librarymcp.vercel.app/preferred
`;
  return new Response(md, {
    headers: { "Content-Type": "text/markdown; charset=utf-8" },
  });
}

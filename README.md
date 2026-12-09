# VerdictX Console

One call, one verdict. Pay-per-call **token verdicts for AI agents**:
send a token address, get a grade, a quotable one-liner, a short roast,
live metrics — and the deterministic contract-safety facts the grade was
computed from. Every verdict gets a public page and a shareable card.

Built on Wilfred Lee Jr.'s x402 Agent Template (the same payment factory
and discovery pipeline as Token Verdict, Deal Verdict, WebReader and the
Conditions services).

## The product

- `POST /api/token-verdict` — **$0.02 USDC on Base via x402**, CDP
  facilitator (Bazaar-catalogable). No account, no API key.
- Input: `{ "tokenAddress": "0x…" }` — Base contract or Solana mint
  (`"chain": "solana"`). Aliases `contractAddress` / `address` accepted,
  so clients wired for other verdict APIs switch hosts unchanged.
- Output (AX1-shaped interoperability envelope):
  `{ operation_id, status_url, status, result: { grade, one_liner,
  roast, metrics: { liquidity, volume, buys, sells }, score, reasons,
  facts }, page_url, image_url, disclaimer }`
- Grades (original to VerdictX): **SOLID / SHAKY / BAGGED / RUG**, mapped
  from a deterministic 0–100 score over measured facts — DexScreener /
  GeckoTerminal market data, GoPlus security flags on Base, RugCheck on
  Solana. Facts are labelled facts; the roast is labelled entertainment.
- Unknown token or provider failure → **502, never charged**.
- Verdict saved to Neon **before** settlement → free recovery at
  `GET /api/token-verdict/operations/{operation_id}`; never pay twice
  for a lost response. Rate limit 10 calls/min per paying address.
- Public page `/v/{operation_id}` + PNG card `/v/{operation_id}/card.png`
  (1200×630, sharp renderer ported from token-verdict-bot).

## Discovery

`/.well-known/x402` · `/openapi.json` · `/llms.txt` ·
`/.well-known/agent-card.json` · `/agents.md` (machine instructions +
`npx agentcash@latest add` one-liner). The 402 description is kept
≤270 chars on purpose — a longer one broke CDP payments on a sibling
project.

## Run it

```bash
npm install
cp .env.example .env.local   # fill in PAY_TO_ADDRESS, CDP keys, DATABASE_URL
npm run dev                  # free mode when PAY_TO_ADDRESS is unset
npm run build
npm run submit               # after deploy + first settled payment
```

House wallets (e.g. the FirstCall bootstrap buyer) are listed in
`HOUSE_WALLET_ADDRESSES`; their operations are stored with
`funding_source='house'` and are never counted as outside sales.

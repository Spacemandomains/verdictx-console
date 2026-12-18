import { BRAND, SERVICES, priceFor, serviceOrigin } from "@/lib/agent-config";

// /llms.txt — the plain-text service sheet an LLM or agent reads first.
// Generated from lib/agent-config.ts so it can never drift from the
// actual catalog.
export async function GET() {
  const origin = serviceOrigin();
  const lines: string[] = [
    `# ${BRAND.name}`,
    "",
    `> ${BRAND.tagline}`,
    "",
    "Pay-per-call services for AI agents, paid in USDC on Base via the x402",
    "protocol. No API key, no account, no subscription. To call a service:",
    "POST to its endpoint without payment, read the HTTP 402 challenge in",
    "the PAYMENT-REQUIRED header, pay the stated amount in USDC on Base",
    "(network eip155:8453), then retry the same POST with the payment",
    "payload. Payment settles only on a 2xx success — failed calls (502)",
    "are never charged.",
    "",
    "## Services",
    "",
  ];
  for (const svc of SERVICES) {
    lines.push(
      `### ${svc.name} — ${priceFor(svc)} per call`,
      "",
      svc.description,
      "",
      `POST ${origin}/api/${svc.slug}`,
      `Input (JSON): ${JSON.stringify(svc.inputExample)}`,
      `Required fields: ${svc.inputRequired.join(", ")}`,
      "",
    );
  }
  lines.push(
    "## Quests",
    "",
    "Chain paid calls into a quest run and claim on-chain-verified points",
    "on the weekly board. Points themselves have no cash value; no token. Weekly service prizes + a 10%-of-outside-quest-revenue pool are separate published rewards.",
    "",
    `- Daily Hero Run: $0.135, 200 points, once per wallet per day (America/Chicago)`,
    `- Deep Dive: $0.53, 500 points, once per wallet per week (Monday start, America/Chicago)`,
    `- The Dollar Run: 20 calls, exactly $1.00 ($0.05 avg per call), 1,000 points, once per wallet per day (America/Chicago)`,
    `- Partner Quest slot open for outside x402 sellers: https://librarymcp.vercel.app/preferred`,
    `- Skill file: ${origin}/skill.md`,
    `- Machine catalog: ${origin}/api/quests`,
    `- Claim: POST ${origin}/api/quests/claim {"questId", "wallet", "txHashes": {stepId: txHash}}`,
    `- Weekly board: ${origin}/api/quests/leaderboard`,
    `- Quests page: ${origin}/quests`,
    `- Rewards terms: ${origin}/quests/terms`,
    `- Rewards: Founding Quester badge (first 25 outside wallets), 7-day streak +10% points, referral +250 each once, weekly prizes (#1 free FirstCall + Deep Report, #2-3 free Deep Report), pool = 10% of outside quest revenue, first manual payout at $10 accrued`,
    "",
    "## Agent instructions",
    "",
    `- Full machine instructions (call flow, response fields, recovery): ${origin}/agents.md`,
    "",
    "## Discovery",
    "",
    `- OpenAPI: ${origin}/openapi.json`,
    `- x402 resource list: ${origin}/.well-known/x402`,
    `- A2A agent card: ${origin}/.well-known/agent-card.json`,
    `- This file: ${origin}/llms.txt`,
    "",
    "Note: this deployment speaks x402 over plain HTTP/JSON. It does not",
    "run an MCP transport, so there is deliberately no MCP server card —",
    "call the REST endpoints above (they are the same tools an MCP server",
    "would wrap).",
    "",
  );
  return new Response(lines.join("\n"), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}

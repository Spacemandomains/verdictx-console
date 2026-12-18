import { serviceOrigin } from "@/lib/agent-config";
import { QUESTS, PAY_TO, currentPeriod, questAvgPerCallUsd, questCalls } from "@/lib/quests";

export const dynamic = "force-dynamic";

// GET /api/quests — machine-readable quest catalog.
export async function GET() {
  const origin = serviceOrigin();
  return Response.json({
    name: "VerdictX Quests",
    how_it_works: [
      "Pick a quest.",
      "Your agent pays each step endpoint over x402 (USDC on Base). Save the settlement tx hash from each PAYMENT-RESPONSE header.",
      "POST the tx hashes to the claim URL. The server verifies each payment on-chain: sender = your wallet, recipient = payTo, amount = exact step price, settled inside the current period.",
      "Points land on the weekly board. Points have no cash value; there is no token and no prize pool.",
    ],
    payTo: PAY_TO,
    network: "eip155:8453",
    asset: "USDC",
    claim_url: `${origin}/api/quests/claim`,
    claim_body: {
      questId: "daily-hero-run",
      wallet: "0xYourPayingWallet",
      txHashes: { "token-verdict": "0x…", "research-bundle": "0x…" },
      note: "Repeat steps (count > 1, e.g. The Dollar Run) take an array of tx hashes per stepId: {\"token-verdict\": [\"0x…\", …]} with exactly count hashes. Every hash is verified individually and can be used once, ever.",
    },
    leaderboard_url: `${origin}/api/quests/leaderboard`,
    status_url: `${origin}/api/quests/status?wallet=0x…`,
    card_url: `${origin}/quests/card?wallet=0x…`,
    quests_page: `${origin}/quests`,
    skill_url: `${origin}/skill.md`,
    quests: QUESTS.map((q) => ({
      id: q.id,
      name: q.name,
      status: q.status,
      period: q.period,
      period_rule: q.periodRule,
      current_period:
        q.status === "live"
          ? (() => {
              const p = currentPeriod(q);
              return {
                key: p.key,
                label: p.label,
                starts: new Date(p.startMs).toISOString(),
                ends: new Date(p.endMs).toISOString(),
              };
            })()
          : null,
      description: q.description,
      calls: questCalls(q),
      total_usd: q.totalUsd,
      avg_per_call_usd: questAvgPerCallUsd(q),
      total_points: q.totalPoints,
      completion_bonus_points: q.completionBonus,
      steps: q.steps.map((s) => ({
        id: s.id,
        name: s.name,
        endpoint: s.endpoint,
        method: s.method,
        price_usd: s.priceUsd,
        count: s.count,
        subtotal_usd: Math.round(s.priceUsd * s.count * 1000) / 1000,
        points_per_call: s.points,
        points: s.points * s.count,
        example_body: s.exampleBody,
      })),
      ...(q.id === "partner-quest"
        ? { partner_slot: "open", apply_url: "https://librarymcp.vercel.app/preferred" }
        : {}),
    })),
  });
}

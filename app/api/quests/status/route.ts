import { serviceOrigin } from "@/lib/agent-config";
import { walletStatus } from "@/lib/quests";

export const dynamic = "force-dynamic";

// GET /api/quests/status?wallet=0x… — points and history for one wallet.
export async function GET(req: Request) {
  const wallet = new URL(req.url).searchParams.get("wallet") ?? "";
  if (!/^0x[0-9a-fA-F]{40}$/.test(wallet))
    return Response.json(
      { error: "wallet query param must be a Base address (0x + 40 hex chars)" },
      { status: 400 },
    );
  const origin = serviceOrigin();
  const s = await walletStatus(wallet);
  return Response.json({
    wallet: s.wallet,
    funding_source: s.fundingSource,
    total_points: s.totalPoints,
    weekly_points: s.weeklyPoints,
    weekly_rank: s.fundingSource === "house" ? null : s.weeklyRank,
    completions: s.completions,
    founding_number: s.foundingNumber,
    streak_current: s.streak.current,
    streak_longest: s.streak.longest,
    bonus_points: s.bonusPoints,
    history: s.history.map((c) => ({
      quest_id: c.quest_id,
      period: c.period_key,
      points: c.points,
      base_points: c.base_points,
      multiplier: c.multiplier,
      claimed_at: c.created_at,
    })),
    card_url: `${origin}/quests/card?wallet=${s.wallet}`,
    catalog_url: `${origin}/api/quests`,
  });
}

import { currentWeek, leaderboard, rewardsSummary } from "@/lib/quests";

export const dynamic = "force-dynamic";

// GET /api/quests/leaderboard — weekly (current America/Chicago week,
// Monday start) + all-time. House wallets are always excluded.
export async function GET() {
  const week = currentWeek();
  const [weekly, allTime, rewards] = await Promise.all([
    leaderboard(week.startMs),
    leaderboard(null),
    rewardsSummary(),
  ]);
  const rank = (rows: typeof weekly) =>
    rows.map((r, i) => ({ rank: i + 1, ...r }));
  return Response.json({
    week: {
      key: week.key,
      label: week.label,
      starts: new Date(week.startMs).toISOString(),
      ends: new Date(week.endMs).toISOString(),
    },
    weekly: rank(weekly),
    all_time: rank(allTime),
    founding: rewards.founding,
    pool: rewards.pool,
    previous_week_winners: rewards.previous_week,
    note: "Points themselves have no cash value and are not cash-redeemable; weekly service prizes and the 10% pool are separate published rewards (see /quests/terms). House wallets are excluded from this board.",
  });
}

import { currentWeek, leaderboard } from "@/lib/quests";

export const dynamic = "force-dynamic";

// GET /api/quests/leaderboard — weekly (current America/Chicago week,
// Monday start) + all-time. House wallets are always excluded.
export async function GET() {
  const week = currentWeek();
  const [weekly, allTime] = await Promise.all([
    leaderboard(week.startMs),
    leaderboard(null),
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
    note: "Points have no cash value. House wallets are excluded from this board.",
  });
}

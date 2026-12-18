// Pure rewards math — no imports, unit-tested by scripts/test-rewards.mjs.

export const FOUNDING_SPOTS = 25;
export const REFERRAL_BONUS_POINTS = 250;
export const STREAK_MULTIPLIER = 1.1;
export const STREAK_MULTIPLIER_MIN_DAYS = 7;
export const POOL_RATE = 0.1;
export const POOL_PAYOUT_THRESHOLD_USD = 10;

export interface StreakInfo {
  current: number;
  longest: number;
}

const DAY_MS = 86_400_000;

function dayNumber(dateKey: string): number {
  const [y, m, d] = dateKey.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
}

/**
 * Streaks from distinct America/Chicago date keys (YYYY-MM-DD).
 * Current streak ends today, or yesterday if today has no completion yet
 * (streak still alive). Pass includeToday=true at claim time when the
 * claim being recorded lands today.
 */
export function computeStreaks(
  dateKeys: string[],
  todayKey: string,
  includeToday = false,
): StreakInfo {
  const days = [...new Set(dateKeys.map(dayNumber))].sort((a, b) => a - b);
  if (includeToday) {
    const t = dayNumber(todayKey);
    if (!days.includes(t)) {
      days.push(t);
      days.sort((a, b) => a - b);
    }
  }
  if (!days.length) return { current: 0, longest: 0 };
  let longest = 1;
  let run = 1;
  for (let i = 1; i < days.length; i++) {
    run = days[i] === days[i - 1] + 1 ? run + 1 : 1;
    if (run > longest) longest = run;
  }
  const today = dayNumber(todayKey);
  const last = days[days.length - 1];
  let current = 0;
  if (last === today || last === today - 1) {
    current = 1;
    for (let i = days.length - 1; i > 0; i--) {
      if (days[i - 1] === days[i] - 1) current += 1;
      else break;
    }
  }
  return { current, longest: Math.max(longest, current) };
}

export function streakMultiplier(currentStreak: number): number {
  return currentStreak >= STREAK_MULTIPLIER_MIN_DAYS ? STREAK_MULTIPLIER : 1;
}

export function applyMultiplier(basePoints: number, multiplier: number): number {
  return Math.round(basePoints * multiplier);
}

export interface PoolRow {
  wallet: string;
  points: number;
  distinctDays: number;
  spendUsd: number;
}

export interface PoolPreviewRow extends PoolRow {
  weight: number;
  capUsd: number;
  previewUsd: number;
}

/**
 * Pro-rata preview: weight = points × distinct quest days. Per-wallet
 * payout is capped below that wallet's weekly quest spend (99% of spend)
 * so farming can never profit. Preview only — payout is manual.
 */
export function poolPreview(rows: PoolRow[], poolUsd: number): PoolPreviewRow[] {
  const weighted = rows.map((r) => ({
    ...r,
    weight: r.points * Math.max(1, r.distinctDays),
    capUsd: Math.floor(r.spendUsd * 0.99 * 1e6) / 1e6,
  }));
  const totalWeight = weighted.reduce((s, r) => s + r.weight, 0);
  return weighted
    .map((r) => ({
      ...r,
      previewUsd:
        totalWeight > 0 && poolUsd > 0
          ? Math.min(
              Math.floor(((poolUsd * r.weight) / totalWeight) * 1e6) / 1e6,
              r.capUsd,
            )
          : 0,
    }))
    .sort((a, b) => b.previewUsd - a.previewUsd);
}

export function poolAccrualUsd(outsideQuestRevenueUsd: number): number {
  return Math.round(outsideQuestRevenueUsd * POOL_RATE * 1e6) / 1e6;
}

export interface WeeklyPrize {
  rank: number;
  prize: string;
  valueUsd: number;
}

export function prizesForRank(rank: number): WeeklyPrize[] {
  if (rank === 1)
    return [
      { rank, prize: "free-firstcall-job", valueUsd: 0.25 },
      { rank, prize: "free-deep-report", valueUsd: 0.5 },
    ];
  if (rank === 2 || rank === 3)
    return [{ rank, prize: "free-deep-report", valueUsd: 0.5 }];
  if (rank >= 4 && rank <= 10)
    return [{ rank, prize: "featured-top-10", valueUsd: 0 }];
  return [];
}

export const PRIZE_LABELS: Record<string, string> = {
  "free-firstcall-job": "Free FirstCall job ($0.25 value)",
  "free-deep-report": "Free Deep Report ($0.50 value)",
  "featured-top-10": "Featured in the weekly top 10",
};

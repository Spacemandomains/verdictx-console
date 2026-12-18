// ============================================================================
// VERDICTX QUESTS — the quest layer.
//
// Pick a quest, your agent pays each step over x402, then claims points
// with the settlement tx hashes. Points are verified on-chain (Base USDC
// Transfer logs), never taken on trust. Points themselves have no cash
// value and there is no token; weekly service prizes and a 10%-of-outside-
// quest-revenue pool are separate published rewards (see /quests/terms).
//
// House wallets (HOUSE_WALLET_ADDRESSES) can claim for testing but are
// flagged funding_source='house' and excluded from the public board:
// house volume never counts as outside activity.
// ============================================================================

import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import { fundingSourceFor } from "@/lib/db";
import { PAY_TO } from "@/lib/quest-verify";
import {
  FOUNDING_SPOTS,
  POOL_PAYOUT_THRESHOLD_USD,
  REFERRAL_BONUS_POINTS,
  applyMultiplier,
  computeStreaks,
  poolAccrualUsd,
  poolPreview,
  prizesForRank,
  streakMultiplier,
  type StreakInfo,
} from "@/lib/rewards-core";

export {
  FOUNDING_SPOTS,
  POOL_PAYOUT_THRESHOLD_USD,
  REFERRAL_BONUS_POINTS,
} from "@/lib/rewards-core";
export type { StreakInfo };

export { PAY_TO };

export interface QuestStep {
  id: string;
  name: string;
  endpoint: string;
  method: "POST";
  priceUsd: number;
  amountMicro: number;
  /** Points per call. */
  points: number;
  /** How many paid calls of this step the quest requires. */
  count: number;
  exampleBody: Record<string, unknown>;
}

export interface Quest {
  id: string;
  name: string;
  status: "live" | "open";
  period: "daily" | "weekly" | "partner";
  periodRule: string;
  description: string;
  steps: QuestStep[];
  completionBonus: number;
  totalUsd: number;
  totalPoints: number;
}

const step = (
  id: string,
  name: string,
  endpoint: string,
  priceUsd: number,
  points: number,
  exampleBody: Record<string, unknown>,
  count = 1,
): QuestStep => ({
  id,
  name,
  endpoint,
  method: "POST",
  priceUsd,
  amountMicro: Math.round(priceUsd * 1e6),
  points,
  count,
  exampleBody,
});

// Step endpoints/prices verified live by unpaid 402 preflight, Dec 17 2026.
const TOKEN_VERDICT = (points: number, count = 1) =>
  step(
    "token-verdict",
    "Token Verdict Bundle",
    "https://crypto-intel-agent.vercel.app/api/token-verdict",
    0.02,
    points,
    { address: "0x833589fCD6eDb6e08f4c7C32D4f71b54bdA02913", chain: "base" },
    count,
  );
const RESEARCH = (points: number, count = 1) =>
  step(
    "research-bundle",
    "Research Bundle",
    "https://x402-web-reader.vercel.app/api/research-bundle",
    0.01,
    points,
    { query: "x402 agent payments on Base" },
    count,
  );

export const QUESTS: Quest[] = [
  {
    id: "daily-hero-run",
    name: "Daily Hero Run",
    status: "live",
    period: "daily",
    periodRule:
      "Once per wallet per day. The day is the America/Chicago calendar day; every step payment must settle inside that day.",
    description:
      "Run the four hero calls in one chain: a token verdict, a research bundle, a web read and a watchlist scan. Your agent pays each step over x402, then claims with the four settlement tx hashes.",
    steps: [
      TOKEN_VERDICT(25),
      RESEARCH(25),
      step(
        "web-read",
        "Web Read",
        "https://x402-web-reader.vercel.app/api/read",
        0.005,
        25,
        { url: "https://example.com" },
      ),
      step(
        "watchlist-scan",
        "Watchlist Scan",
        "https://crypto-intel-agent.vercel.app/api/watchlist-scan",
        0.1,
        25,
        {
          tokens: ["0x833589fCD6eDb6e08f4c7C32D4f71b54bdA02913"],
          chain: "base",
        },
      ),
    ],
    completionBonus: 100,
    totalUsd: 0.135,
    totalPoints: 200,
  },
  {
    id: "deep-dive",
    name: "Deep Dive",
    status: "live",
    period: "weekly",
    periodRule:
      "Once per wallet per week. The week starts Monday 00:00 America/Chicago; every step payment must settle inside that week.",
    description:
      "The heavy run: a full deep report on one token, backed by a verdict and a research bundle. Once a week, 500 points.",
    steps: [
      step(
        "deep-report",
        "Deep Report",
        "https://crypto-intel-agent.vercel.app/api/deep-report",
        0.5,
        400,
        { address: "0x833589fCD6eDb6e08f4c7C32D4f71b54bdA02913", chain: "base" },
      ),
      TOKEN_VERDICT(50),
      RESEARCH(50),
    ],
    completionBonus: 0,
    totalUsd: 0.53,
    totalPoints: 500,
  },
  {
    id: "dollar-run",
    name: "The Dollar Run",
    status: "live",
    period: "daily",
    periodRule:
      "Once per wallet per day. The day is the America/Chicago calendar day; every step payment must settle inside that day.",
    description:
      "The full research workflow in one run: scan 3 watchlists, verdict 7 tokens, research 3 questions, read 6 sources, then deep-report the top pick. 20 calls, exactly $1.00 — a $0.05 average per call, no list price changed.",
    steps: [
      step(
        "watchlist-scan",
        "Watchlist Scan",
        "https://crypto-intel-agent.vercel.app/api/watchlist-scan",
        0.1,
        75,
        {
          tokens: ["0x833589fCD6eDb6e08f4c7C32D4f71b54bdA02913"],
          chain: "base",
        },
        3,
      ),
      TOKEN_VERDICT(20, 7),
      RESEARCH(20, 3),
      step(
        "web-read",
        "Web Read",
        "https://x402-web-reader.vercel.app/api/read",
        0.005,
        20,
        { url: "https://example.com" },
        6,
      ),
      step(
        "deep-report",
        "Deep Report",
        "https://crypto-intel-agent.vercel.app/api/deep-report",
        0.5,
        400,
        { address: "0x833589fCD6eDb6e08f4c7C32D4f71b54bdA02913", chain: "base" },
      ),
    ],
    completionBonus: 40,
    totalUsd: 1.0,
    totalPoints: 1000,
  },
  {
    id: "partner-quest",
    name: "Partner Quest",
    status: "open",
    period: "partner",
    periodRule: "Slots open — no partner quest is live yet.",
    description:
      "One slot on the board for an outside x402 seller: agents run your paid endpoint as a quest step and earn points for it. Slots are open now through Library Preferred.",
    steps: [],
    completionBonus: 0,
    totalUsd: 0,
    totalPoints: 0,
  },
];

export function getQuest(id: string): Quest | null {
  return QUESTS.find((q) => q.id === id) ?? null;
}

export function questCalls(q: Quest): number {
  return q.steps.reduce((n, s) => n + s.count, 0);
}

export function questAvgPerCallUsd(q: Quest): number {
  const calls = questCalls(q);
  return calls ? Math.round((q.totalUsd / calls) * 10000) / 10000 : 0;
}

// ---------------------------------------------------------------------------
// Periods (America/Chicago)
// ---------------------------------------------------------------------------

const TZ = "America/Chicago";

function ctParts(date: Date): { y: number; m: number; d: number; weekday: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return {
    y: Number(get("year")),
    m: Number(get("month")),
    d: Number(get("day")),
    weekday: days.indexOf(get("weekday")),
  };
}

/** UTC instant of 00:00 America/Chicago on the given CT calendar date. */
export function ctMidnightUtc(y: number, m: number, d: number): number {
  // Noon UTC is 06:00/07:00 CT the same calendar day, so the CT hour at
  // noon UTC gives the offset; verify and adjust for DST-transition days.
  let guess = Date.UTC(y, m - 1, d, 12);
  const hourFmt = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ,
    hour: "2-digit",
    hourCycle: "h23",
  });
  const offsetH = 12 - Number(hourFmt.format(new Date(guess)));
  guess = Date.UTC(y, m - 1, d, offsetH);
  for (let i = 0; i < 3; i++) {
    const p = ctParts(new Date(guess));
    const hour = Number(hourFmt.format(new Date(guess)));
    const dayDiff =
      (Date.UTC(y, m - 1, d) - Date.UTC(p.y, p.m - 1, p.d)) / 86_400_000;
    const adjustH = dayDiff * 24 - hour;
    if (adjustH === 0) break;
    guess += adjustH * 3_600_000;
  }
  return guess;
}

export interface QuestPeriod {
  key: string;
  startMs: number;
  endMs: number;
  label: string;
}

export function currentPeriod(
  quest: Quest,
  now: Date = new Date(),
): QuestPeriod {
  const { y, m, d, weekday } = ctParts(now);
  if (quest.period === "weekly") {
    const sinceMonday = (weekday + 6) % 7;
    const monday = new Date(Date.UTC(y, m - 1, d - sinceMonday));
    const my = monday.getUTCFullYear();
    const mm = monday.getUTCMonth() + 1;
    const md = monday.getUTCDate();
    const next = new Date(Date.UTC(my, mm - 1, md + 7));
    const startMs = ctMidnightUtc(my, mm, md);
    const endMs = ctMidnightUtc(
      next.getUTCFullYear(),
      next.getUTCMonth() + 1,
      next.getUTCDate(),
    );
    const key = `${my}-${String(mm).padStart(2, "0")}-${String(md).padStart(2, "0")}`;
    return { key: `week-${key}`, startMs, endMs, label: `week of ${key} (America/Chicago)` };
  }
  const tomorrow = new Date(Date.UTC(y, m - 1, d + 1));
  const startMs = ctMidnightUtc(y, m, d);
  const endMs = ctMidnightUtc(
    tomorrow.getUTCFullYear(),
    tomorrow.getUTCMonth() + 1,
    tomorrow.getUTCDate(),
  );
  const key = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  return { key, startMs, endMs, label: `${key} (America/Chicago)` };
}

/** America/Chicago calendar date key (YYYY-MM-DD) for an instant. */
export function ctDateKey(date: Date): string {
  const { y, m, d } = ctParts(date);
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** Current CT week window, for the weekly leaderboard. */
export function currentWeek(now: Date = new Date()): QuestPeriod {
  return currentPeriod(
    { period: "weekly" } as Quest,
    now,
  );
}

/** Previous completed CT week window. */
export function previousWeek(now: Date = new Date()): QuestPeriod {
  const cur = currentWeek(now);
  return currentWeek(new Date(cur.startMs - 1));
}

// ---------------------------------------------------------------------------
// Storage (Neon; process-local fallback when DATABASE_URL is unset)
// ---------------------------------------------------------------------------

export interface QuestClaim {
  id: string;
  quest_id: string;
  wallet: string;
  period_key: string;
  points: number;
  base_points: number;
  multiplier: number;
  funding_source: "external" | "house";
  created_at: string;
}

type Sql = NeonQueryFunction<false, false>;
let sqlPromise: Promise<Sql | null> | null = null;

async function getSql(): Promise<Sql | null> {
  if (!process.env.DATABASE_URL) return null;
  if (!sqlPromise) {
    sqlPromise = (async () => {
      const sql = neon(process.env.DATABASE_URL as string);
      await sql`
        CREATE TABLE IF NOT EXISTS quest_claims (
          id             UUID PRIMARY KEY,
          quest_id       TEXT NOT NULL,
          wallet         TEXT NOT NULL,
          period_key     TEXT NOT NULL,
          points         INT NOT NULL,
          funding_source TEXT NOT NULL DEFAULT 'external',
          created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
          UNIQUE (quest_id, wallet, period_key)
        )`;
      await sql`ALTER TABLE quest_claims ADD COLUMN IF NOT EXISTS base_points INT`;
      await sql`ALTER TABLE quest_claims ADD COLUMN IF NOT EXISTS multiplier NUMERIC NOT NULL DEFAULT 1`;
      await sql`
        CREATE TABLE IF NOT EXISTS quest_step_txs (
          tx_hash      TEXT PRIMARY KEY,
          claim_id     UUID NOT NULL REFERENCES quest_claims(id),
          step_id      TEXT NOT NULL,
          amount_micro BIGINT NOT NULL,
          block_time   TIMESTAMPTZ NOT NULL
        )`;
      await sql`
        CREATE INDEX IF NOT EXISTS quest_claims_wallet_time
          ON quest_claims (wallet, created_at DESC)`;
      await sql`
        CREATE TABLE IF NOT EXISTS quest_founding (
          wallet     TEXT PRIMARY KEY,
          number     INT NOT NULL UNIQUE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )`;
      await sql`
        CREATE TABLE IF NOT EXISTS quest_bonus_points (
          id         UUID PRIMARY KEY,
          wallet     TEXT NOT NULL,
          points     INT NOT NULL,
          reason     TEXT NOT NULL,
          ref_wallet TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          UNIQUE (reason, ref_wallet, wallet)
        )`;
      await sql`
        CREATE TABLE IF NOT EXISTS quest_prizes (
          id         UUID PRIMARY KEY,
          week_key   TEXT NOT NULL,
          rank       INT NOT NULL,
          wallet     TEXT NOT NULL,
          prize      TEXT NOT NULL,
          code_hash  TEXT,
          status     TEXT NOT NULL DEFAULT 'pending',
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          UNIQUE (week_key, rank, prize)
        )`;
      await sql`
        CREATE TABLE IF NOT EXISTS quest_pool_payouts (
          id         UUID PRIMARY KEY,
          week_key   TEXT NOT NULL,
          wallet     TEXT NOT NULL,
          amount_usd NUMERIC NOT NULL,
          tx_hash    TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )`;
      return sql;
    })().catch((err) => {
      sqlPromise = null;
      throw err;
    });
  }
  return sqlPromise;
}

export interface BonusPoints {
  wallet: string;
  points: number;
  reason: string;
  ref_wallet: string;
  created_at: string;
}

const memoryClaims: QuestClaim[] = [];
const memoryTxs = new Set<string>();
const memoryFounding = new Map<string, number>();
const memoryBonuses: BonusPoints[] = [];
const memoryPayouts: Array<{ amount_usd: number }> = [];

function rowToClaim(r: Record<string, unknown>): QuestClaim {
  return {
    id: String(r.id),
    quest_id: String(r.quest_id),
    wallet: String(r.wallet),
    period_key: String(r.period_key),
    points: Number(r.points),
    base_points: r.base_points == null ? Number(r.points) : Number(r.base_points),
    multiplier: r.multiplier == null ? 1 : Number(r.multiplier),
    funding_source: r.funding_source === "house" ? "house" : "external",
    created_at: new Date(r.created_at as string).toISOString(),
  };
}

async function loadAllClaims(): Promise<QuestClaim[]> {
  const sql = await getSql();
  if (!sql) return [...memoryClaims];
  const rows = (await sql`
    SELECT * FROM quest_claims ORDER BY created_at ASC`) as Array<Record<string, unknown>>;
  return rows.map(rowToClaim);
}

async function loadBonuses(): Promise<BonusPoints[]> {
  const sql = await getSql();
  if (!sql) return [...memoryBonuses];
  const rows = (await sql`
    SELECT wallet, points, reason, ref_wallet, created_at
    FROM quest_bonus_points ORDER BY created_at ASC`) as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    wallet: String(r.wallet),
    points: Number(r.points),
    reason: String(r.reason),
    ref_wallet: String(r.ref_wallet),
    created_at: new Date(r.created_at as string).toISOString(),
  }));
}

async function loadFounding(): Promise<Map<string, number>> {
  const sql = await getSql();
  if (!sql) return new Map(memoryFounding);
  const rows = (await sql`
    SELECT wallet, number FROM quest_founding`) as Array<Record<string, unknown>>;
  return new Map(rows.map((r) => [String(r.wallet), Number(r.number)]));
}

/**
 * Assign founding numbers to the first 25 distinct outside wallets in
 * first-completion order. Backfills history, then new claims take the
 * next number. House wallets never get a spot.
 */
export async function ensureFounding(): Promise<Map<string, number>> {
  const founding = await loadFounding();
  if (founding.size >= FOUNDING_SPOTS) return founding;
  const claims = await loadAllClaims();
  const firstSeen: string[] = [];
  for (const c of claims) {
    if (c.funding_source !== "external") continue;
    if (!firstSeen.includes(c.wallet)) firstSeen.push(c.wallet);
  }
  const sql = await getSql();
  for (const wallet of firstSeen) {
    if (founding.size >= FOUNDING_SPOTS) break;
    if (founding.has(wallet)) continue;
    const number = founding.size + 1;
    if (!sql) {
      memoryFounding.set(wallet, number);
      founding.set(wallet, number);
    } else {
      const rows = (await sql`
        INSERT INTO quest_founding (wallet, number) VALUES (${wallet}, ${number})
        ON CONFLICT DO NOTHING RETURNING wallet, number`) as Array<Record<string, unknown>>;
      if (rows.length) founding.set(wallet, Number(rows[0].number));
      else return loadFounding(); // lost a race; reload authoritative state
    }
  }
  return founding;
}

export async function findClaim(
  questId: string,
  wallet: string,
  periodKey: string,
): Promise<QuestClaim | null> {
  const w = wallet.toLowerCase();
  const sql = await getSql();
  if (!sql)
    return (
      memoryClaims.find(
        (c) => c.quest_id === questId && c.wallet === w && c.period_key === periodKey,
      ) ?? null
    );
  const rows = (await sql`
    SELECT * FROM quest_claims
    WHERE quest_id = ${questId} AND wallet = ${w} AND period_key = ${periodKey}
    LIMIT 1`) as Array<Record<string, unknown>>;
  return rows.length ? rowToClaim(rows[0]) : null;
}

export async function txAlreadyUsed(txHash: string): Promise<boolean> {
  const h = txHash.toLowerCase();
  const sql = await getSql();
  if (!sql) return memoryTxs.has(h);
  const rows = (await sql`
    SELECT tx_hash FROM quest_step_txs WHERE tx_hash = ${h} LIMIT 1`) as unknown[];
  return rows.length > 0;
}

export class TxReuseError extends Error {}
export class DuplicateClaimError extends Error {}

/** Insert a verified claim + its step txs. Unique constraints are the guard. */
export async function recordClaim(
  claim: QuestClaim,
  stepTxs: Array<{ stepId: string; txHash: string; amountMicro: number; blockTime: string }>,
): Promise<void> {
  const sql = await getSql();
  if (!sql) {
    if (memoryClaims.some((c) => c.quest_id === claim.quest_id && c.wallet === claim.wallet && c.period_key === claim.period_key))
      throw new DuplicateClaimError("already claimed");
    for (const t of stepTxs)
      if (memoryTxs.has(t.txHash.toLowerCase()))
        throw new TxReuseError(t.txHash);
    memoryClaims.push(claim);
    for (const t of stepTxs) memoryTxs.add(t.txHash.toLowerCase());
    return;
  }
  try {
    await sql`
      INSERT INTO quest_claims (id, quest_id, wallet, period_key, points, base_points, multiplier, funding_source)
      VALUES (${claim.id}, ${claim.quest_id}, ${claim.wallet}, ${claim.period_key},
              ${claim.points}, ${claim.base_points}, ${claim.multiplier}, ${claim.funding_source})`;
  } catch (err) {
    if (String(err).includes("quest_claims_quest_id_wallet_period_key_key") || String(err).includes("duplicate key"))
      throw new DuplicateClaimError("already claimed");
    throw err;
  }
  try {
    for (const t of stepTxs) {
      await sql`
        INSERT INTO quest_step_txs (tx_hash, claim_id, step_id, amount_micro, block_time)
        VALUES (${t.txHash.toLowerCase()}, ${claim.id}, ${t.stepId}, ${t.amountMicro}, ${t.blockTime})`;
    }
  } catch (err) {
    await sql`DELETE FROM quest_step_txs WHERE claim_id = ${claim.id}`;
    await sql`DELETE FROM quest_claims WHERE id = ${claim.id}`;
    if (String(err).includes("duplicate key") || String(err).includes("quest_step_txs_pkey"))
      throw new TxReuseError("tx hash already used in another claim");
    throw err;
  }
}

function claimDateKeys(claims: QuestClaim[], wallet: string): string[] {
  return claims
    .filter((c) => c.wallet === wallet)
    .map((c) => ctDateKey(new Date(c.created_at)));
}

/** Multiplier for a claim landing today, from the wallet's streak incl. today. */
export async function prospectiveMultiplier(
  wallet: string,
  fundingSource: "external" | "house",
): Promise<{ multiplier: number; streak: StreakInfo }> {
  const claims = await loadAllClaims();
  const streak = computeStreaks(
    claimDateKeys(claims, wallet.toLowerCase()),
    ctDateKey(new Date()),
    true,
  );
  return {
    multiplier: fundingSource === "external" ? streakMultiplier(streak.current) : 1,
    streak,
  };
}

export interface AwardResult {
  foundingNumber: number | null;
  referralBonusAwarded: boolean;
}

/** Post-claim rewards: founding spot + referral bonus. Outside wallets only. */
export async function awardAfterClaim(
  claim: QuestClaim,
  referrerWallet: string | null,
): Promise<AwardResult> {
  if (claim.funding_source !== "external")
    return { foundingNumber: null, referralBonusAwarded: false };
  const founding = await ensureFounding();
  let referralBonusAwarded = false;
  const referrer = referrerWallet?.toLowerCase() ?? null;
  if (referrer && referrer !== claim.wallet && fundingSourceFor(referrer) === "external") {
    const claims = await loadAllClaims();
    const mine = claims.filter(
      (c) => c.wallet === claim.wallet && c.funding_source === "external",
    );
    const referrerDone = claims.some(
      (c) => c.wallet === referrer && c.funding_source === "external",
    );
    const bonuses = await loadBonuses();
    const already = bonuses.some(
      (b) => b.reason === "referral" && b.ref_wallet === claim.wallet,
    );
    if (mine.length === 1 && referrerDone && !already) {
      const sql = await getSql();
      const rows: BonusPoints[] = [claim.wallet, referrer].map((wallet) => ({
        wallet,
        points: REFERRAL_BONUS_POINTS,
        reason: "referral",
        ref_wallet: claim.wallet,
        created_at: new Date().toISOString(),
      }));
      if (!sql) {
        memoryBonuses.push(...rows);
        referralBonusAwarded = true;
      } else {
        for (const r of rows) {
          const inserted = (await sql`
            INSERT INTO quest_bonus_points (id, wallet, points, reason, ref_wallet)
            VALUES (gen_random_uuid(), ${r.wallet}, ${r.points}, ${r.reason}, ${r.ref_wallet})
            ON CONFLICT DO NOTHING RETURNING id`) as unknown[];
          if (inserted.length) referralBonusAwarded = true;
        }
      }
    }
  }
  return { foundingNumber: founding.get(claim.wallet) ?? null, referralBonusAwarded };
}

export interface BoardRow {
  wallet: string;
  points: number;
  completions: number;
  founding_number: number | null;
  streak_current: number;
  streak_longest: number;
}

function boardFrom(
  claims: QuestClaim[],
  bonuses: BonusPoints[],
  founding: Map<string, number>,
  sinceMs: number | null,
  untilMs: number | null,
  limit: number,
): BoardRow[] {
  const inRange = (iso: string) => {
    const t = Date.parse(iso);
    return (sinceMs === null || t >= sinceMs) && (untilMs === null || t < untilMs);
  };
  const agg = new Map<string, { points: number; completions: number }>();
  for (const c of claims) {
    if (c.funding_source === "house" || !inRange(c.created_at)) continue;
    const row = agg.get(c.wallet) ?? { points: 0, completions: 0 };
    row.points += c.points;
    row.completions += 1;
    agg.set(c.wallet, row);
  }
  for (const b of bonuses) {
    if (!inRange(b.created_at)) continue;
    const row = agg.get(b.wallet) ?? { points: 0, completions: 0 };
    row.points += b.points;
    agg.set(b.wallet, row);
  }
  const todayKey = ctDateKey(new Date());
  return [...agg.entries()]
    .map(([wallet, r]) => {
      const streak = computeStreaks(claimDateKeys(claims, wallet), todayKey);
      return {
        wallet,
        points: r.points,
        completions: r.completions,
        founding_number: founding.get(wallet) ?? null,
        streak_current: streak.current,
        streak_longest: streak.longest,
      };
    })
    .sort((a, b) => b.points - a.points || b.completions - a.completions)
    .slice(0, limit);
}

/** Leaderboard, house wallets always excluded. sinceMs=null → all-time. */
export async function leaderboard(
  sinceMs: number | null,
  limit = 50,
  untilMs: number | null = null,
): Promise<BoardRow[]> {
  const [claims, bonuses, founding] = await Promise.all([
    loadAllClaims(),
    loadBonuses(),
    ensureFounding(),
  ]);
  return boardFrom(claims, bonuses, founding, sinceMs, untilMs, limit);
}

export async function walletStatus(wallet: string): Promise<{
  wallet: string;
  fundingSource: "external" | "house";
  totalPoints: number;
  weeklyPoints: number;
  weeklyRank: number | null;
  completions: number;
  foundingNumber: number | null;
  streak: StreakInfo;
  bonusPoints: number;
  history: QuestClaim[];
}> {
  const w = wallet.toLowerCase();
  const week = currentWeek();
  const [claims, bonuses, founding] = await Promise.all([
    loadAllClaims(),
    loadBonuses(),
    ensureFounding(),
  ]);
  const history = claims
    .filter((c) => c.wallet === w)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const myBonuses = bonuses.filter((b) => b.wallet === w);
  const board = boardFrom(claims, bonuses, founding, week.startMs, null, 500);
  const idx = board.findIndex((r) => r.wallet === w);
  const inWeek = (iso: string) => Date.parse(iso) >= week.startMs;
  return {
    wallet: w,
    fundingSource: fundingSourceFor(w),
    totalPoints:
      history.reduce((s, c) => s + c.points, 0) +
      myBonuses.reduce((s, b) => s + b.points, 0),
    weeklyPoints:
      history.filter((c) => inWeek(c.created_at)).reduce((s, c) => s + c.points, 0) +
      myBonuses.filter((b) => inWeek(b.created_at)).reduce((s, b) => s + b.points, 0),
    weeklyRank: idx >= 0 ? idx + 1 : null,
    completions: history.length,
    foundingNumber: founding.get(w) ?? null,
    streak: computeStreaks(claimDateKeys(claims, w), ctDateKey(new Date())),
    bonusPoints: myBonuses.reduce((s, b) => s + b.points, 0),
    history,
  };
}

// ---------------------------------------------------------------------------
// Rewards summary: founding, pool, weekly prizes
// ---------------------------------------------------------------------------

function questRevenueUsd(claims: QuestClaim[], sinceMs: number | null, untilMs: number | null): number {
  let total = 0;
  for (const c of claims) {
    if (c.funding_source !== "external") continue;
    const t = Date.parse(c.created_at);
    if (sinceMs !== null && t < sinceMs) continue;
    if (untilMs !== null && t >= untilMs) continue;
    total += getQuest(c.quest_id)?.totalUsd ?? 0;
  }
  return Math.round(total * 1e6) / 1e6;
}

export async function rewardsSummary() {
  const week = currentWeek();
  const prev = previousWeek();
  const [claims, bonuses, founding] = await Promise.all([
    loadAllClaims(),
    loadBonuses(),
    ensureFounding(),
  ]);
  const sql = await getSql();
  let paidOutUsd = 0;
  if (!sql) paidOutUsd = memoryPayouts.reduce((s, p) => s + p.amount_usd, 0);
  else {
    const rows = (await sql`
      SELECT COALESCE(SUM(amount_usd), 0) AS total FROM quest_pool_payouts`) as Array<Record<string, unknown>>;
    paidOutUsd = Number(rows[0]?.total ?? 0);
  }
  const weekRevenue = questRevenueUsd(claims, week.startMs, week.endMs);
  const allRevenue = questRevenueUsd(claims, null, null);
  const accruedAllTime = poolAccrualUsd(allRevenue);
  const weekBoard = boardFrom(claims, bonuses, founding, week.startMs, week.endMs, 500);
  const previewRows = weekBoard.map((r) => {
    const mine = claims.filter(
      (c) =>
        c.wallet === r.wallet &&
        c.funding_source === "external" &&
        Date.parse(c.created_at) >= week.startMs &&
        Date.parse(c.created_at) < week.endMs,
    );
    return {
      wallet: r.wallet,
      points: r.points,
      distinctDays: new Set(mine.map((c) => ctDateKey(new Date(c.created_at)))).size,
      spendUsd: Math.round(mine.reduce((s, c) => s + (getQuest(c.quest_id)?.totalUsd ?? 0), 0) * 1e6) / 1e6,
    };
  });
  const prevBoard = boardFrom(claims, bonuses, founding, prev.startMs, prev.endMs, 10);
  return {
    founding: {
      spots: FOUNDING_SPOTS,
      claimed: founding.size,
      remaining: Math.max(0, FOUNDING_SPOTS - founding.size),
    },
    pool: {
      rate: 0.1,
      current_week_key: week.key,
      current_week_outside_quest_revenue_usd: weekRevenue,
      current_week_accrual_usd: poolAccrualUsd(weekRevenue),
      all_time_accrued_usd: accruedAllTime,
      paid_out_usd: Math.round(paidOutUsd * 1e6) / 1e6,
      balance_usd: Math.round((accruedAllTime - paidOutUsd) * 1e6) / 1e6,
      payout_threshold_usd: POOL_PAYOUT_THRESHOLD_USD,
      payout_preview_current_week: poolPreview(previewRows, poolAccrualUsd(weekRevenue)),
    },
    previous_week: {
      key: prev.key,
      label: prev.label,
      winners: prevBoard.map((r, i) => ({
        rank: i + 1,
        wallet: r.wallet,
        points: r.points,
        founding_number: r.founding_number,
        prizes: prizesForRank(i + 1).map((p) => p.prize),
      })),
    },
  };
}

export { applyMultiplier };

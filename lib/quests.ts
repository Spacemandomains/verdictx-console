// ============================================================================
// VERDICTX QUESTS — the quest layer.
//
// Pick a quest, your agent pays each step over x402, then claims points
// with the settlement tx hashes. Points are verified on-chain (Base USDC
// Transfer logs), never taken on trust. Points have no cash value, there
// is no token and no prize pool — the weekly board is bragging rights.
//
// House wallets (HOUSE_WALLET_ADDRESSES) can claim for testing but are
// flagged funding_source='house' and excluded from the public board:
// house volume never counts as outside activity.
// ============================================================================

import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import { fundingSourceFor } from "@/lib/db";
import { PAY_TO } from "@/lib/quest-verify";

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

/** Current CT week window, for the weekly leaderboard. */
export function currentWeek(now: Date = new Date()): QuestPeriod {
  return currentPeriod(
    { period: "weekly" } as Quest,
    now,
  );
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
      return sql;
    })().catch((err) => {
      sqlPromise = null;
      throw err;
    });
  }
  return sqlPromise;
}

const memoryClaims: QuestClaim[] = [];
const memoryTxs = new Set<string>();

function rowToClaim(r: Record<string, unknown>): QuestClaim {
  return {
    id: String(r.id),
    quest_id: String(r.quest_id),
    wallet: String(r.wallet),
    period_key: String(r.period_key),
    points: Number(r.points),
    funding_source: r.funding_source === "house" ? "house" : "external",
    created_at: new Date(r.created_at as string).toISOString(),
  };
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
      INSERT INTO quest_claims (id, quest_id, wallet, period_key, points, funding_source)
      VALUES (${claim.id}, ${claim.quest_id}, ${claim.wallet}, ${claim.period_key},
              ${claim.points}, ${claim.funding_source})`;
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
    // Roll the claim back so a reused tx never leaves a points row behind.
    await sql`DELETE FROM quest_step_txs WHERE claim_id = ${claim.id}`;
    await sql`DELETE FROM quest_claims WHERE id = ${claim.id}`;
    if (String(err).includes("duplicate key") || String(err).includes("quest_step_txs_pkey"))
      throw new TxReuseError("tx hash already used in another claim");
    throw err;
  }
}

export interface BoardRow {
  wallet: string;
  points: number;
  completions: number;
}

/** Leaderboard, house wallets always excluded. sinceMs=null → all-time. */
export async function leaderboard(
  sinceMs: number | null,
  limit = 50,
): Promise<BoardRow[]> {
  const sql = await getSql();
  if (!sql) {
    const agg = new Map<string, BoardRow>();
    for (const c of memoryClaims) {
      if (c.funding_source === "house") continue;
      if (sinceMs !== null && Date.parse(c.created_at) < sinceMs) continue;
      const row = agg.get(c.wallet) ?? { wallet: c.wallet, points: 0, completions: 0 };
      row.points += c.points;
      row.completions += 1;
      agg.set(c.wallet, row);
    }
    return [...agg.values()]
      .sort((a, b) => b.points - a.points)
      .slice(0, limit);
  }
  const since = sinceMs === null ? null : new Date(sinceMs).toISOString();
  const rows = (await sql`
    SELECT wallet, SUM(points)::int AS points, COUNT(*)::int AS completions
    FROM quest_claims
    WHERE funding_source = 'external'
      AND (${since}::timestamptz IS NULL OR created_at >= ${since}::timestamptz)
    GROUP BY wallet
    ORDER BY points DESC, completions DESC
    LIMIT ${limit}`) as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    wallet: String(r.wallet),
    points: Number(r.points),
    completions: Number(r.completions),
  }));
}

export async function walletStatus(wallet: string): Promise<{
  wallet: string;
  fundingSource: "external" | "house";
  totalPoints: number;
  weeklyPoints: number;
  weeklyRank: number | null;
  completions: number;
  history: QuestClaim[];
}> {
  const w = wallet.toLowerCase();
  const week = currentWeek();
  const sql = await getSql();
  let history: QuestClaim[];
  if (!sql) {
    history = memoryClaims
      .filter((c) => c.wallet === w)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  } else {
    const rows = (await sql`
      SELECT * FROM quest_claims WHERE wallet = ${w}
      ORDER BY created_at DESC LIMIT 100`) as Array<Record<string, unknown>>;
    history = rows.map(rowToClaim);
  }
  const board = await leaderboard(week.startMs, 500);
  const idx = board.findIndex((r) => r.wallet === w);
  return {
    wallet: w,
    fundingSource: fundingSourceFor(w),
    totalPoints: history.reduce((s, c) => s + c.points, 0),
    weeklyPoints: history
      .filter((c) => Date.parse(c.created_at) >= week.startMs)
      .reduce((s, c) => s + c.points, 0),
    weeklyRank: idx >= 0 ? idx + 1 : null,
    completions: history.length,
    history,
  };
}

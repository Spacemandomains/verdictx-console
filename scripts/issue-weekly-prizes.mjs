// Issue weekly quest prizes manually. Run with DATABASE_URL set:
//   DATABASE_URL=... node scripts/issue-weekly-prizes.mjs [weekKey]
// Computes the previous completed America/Chicago week's winners from
// quest_claims + quest_bonus_points (house excluded), creates prize rows
// with hashed one-time codes, and prints each code ONCE. Already-issued
// prizes are skipped and their codes are never reprinted.
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { neon } from "@neondatabase/serverless";

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is required");
  process.exit(1);
}
const sql = neon(process.env.DATABASE_URL);

// Previous Mon-start America/Chicago week window.
function ctParts(date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago",
    year: "numeric", month: "2-digit", day: "2-digit", weekday: "short",
  }).formatToParts(date);
  const get = (t) => parts.find((p) => p.type === t)?.value ?? "";
  return {
    y: Number(get("year")), m: Number(get("month")), d: Number(get("day")),
    weekday: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday")),
  };
}
function ctMidnightUtc(y, m, d) {
  let guess = Date.UTC(y, m - 1, d, 12);
  const hourFmt = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago", hour: "2-digit", hourCycle: "h23",
  });
  const offsetH = 12 - Number(hourFmt.format(new Date(guess)));
  guess = Date.UTC(y, m - 1, d, offsetH);
  for (let i = 0; i < 3; i++) {
    const p = ctParts(new Date(guess));
    const hour = Number(hourFmt.format(new Date(guess)));
    const dayDiff = (Date.UTC(y, m - 1, d) - Date.UTC(p.y, p.m - 1, p.d)) / 86400000;
    const adjustH = dayDiff * 24 - hour;
    if (adjustH === 0) break;
    guess += adjustH * 3600000;
  }
  return guess;
}
function weekWindow(now) {
  const { y, m, d, weekday } = ctParts(now);
  const monday = new Date(Date.UTC(y, m - 1, d - ((weekday + 6) % 7)));
  const next = new Date(monday.getTime() + 7 * 86400000);
  const key = `week-${monday.toISOString().slice(0, 10)}`;
  return {
    key,
    startMs: ctMidnightUtc(monday.getUTCFullYear(), monday.getUTCMonth() + 1, monday.getUTCDate()),
    endMs: ctMidnightUtc(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate()),
  };
}

const cur = weekWindow(new Date());
const prev = weekWindow(new Date(cur.startMs - 1));
const weekKey = process.argv[2] ?? prev.key;
if (weekKey !== prev.key) {
  console.error(`Only the previous completed week (${prev.key}) can be issued; got ${weekKey}`);
  process.exit(1);
}

await sql`
  CREATE TABLE IF NOT EXISTS quest_prizes (
    id UUID PRIMARY KEY, week_key TEXT NOT NULL, rank INT NOT NULL,
    wallet TEXT NOT NULL, prize TEXT NOT NULL, code_hash TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (week_key, rank, prize))`;

const start = new Date(prev.startMs).toISOString();
const end = new Date(prev.endMs).toISOString();
const claims = await sql`
  SELECT wallet, points FROM quest_claims
  WHERE funding_source = 'external' AND created_at >= ${start} AND created_at < ${end}`;
const bonuses = await sql`
  SELECT wallet, points FROM quest_bonus_points
  WHERE created_at >= ${start} AND created_at < ${end}`;
const agg = new Map();
for (const r of [...claims, ...bonuses]) {
  const row = agg.get(r.wallet) ?? { wallet: r.wallet, points: 0, completions: 0 };
  row.points += Number(r.points);
  agg.set(r.wallet, row);
}
for (const r of claims) agg.get(r.wallet).completions += 1;
const board = [...agg.values()]
  .sort((a, b) => b.points - a.points || b.completions - a.completions)
  .slice(0, 10);

const prizesForRank = (rank) =>
  rank === 1 ? ["free-firstcall-job", "free-deep-report"]
  : rank <= 3 ? ["free-deep-report"]
  : rank <= 10 ? ["featured-top-10"]
  : [];

if (!board.length) {
  console.log(`${weekKey}: no outside questers — no prizes to issue.`);
  process.exit(0);
}
for (const [i, row] of board.entries()) {
  const rank = i + 1;
  for (const prize of prizesForRank(rank)) {
    const code = prize === "featured-top-10" ? null : `VQ-${randomBytes(9).toString("hex").toUpperCase()}`;
    const codeHash = code ? createHash("sha256").update(code).digest("hex") : null;
    const inserted = await sql`
      INSERT INTO quest_prizes (id, week_key, rank, wallet, prize, code_hash, status)
      VALUES (${randomUUID()}, ${weekKey}, ${rank}, ${row.wallet}, ${prize}, ${codeHash}, 'issued')
      ON CONFLICT DO NOTHING RETURNING id`;
    if (inserted.length)
      console.log(`#${rank} ${row.wallet} ${prize}${code ? ` code=${code}` : ""} (${row.points} pts)`);
    else
      console.log(`#${rank} ${row.wallet} ${prize} already issued — code not reprinted`);
  }
}
console.log("Codes above are shown once. Deliver them to the winning wallets; only hashes are stored.");

// Unit tests for rewards math. Run: node scripts/test-rewards.mjs
import assert from "node:assert";
import {
  FOUNDING_SPOTS,
  applyMultiplier,
  computeStreaks,
  poolAccrualUsd,
  poolPreview,
  prizesForRank,
  streakMultiplier,
} from "../lib/rewards-core.ts";

let n = 0;
const ok = (name, fn) => { fn(); n++; console.log(`ok ${n} - ${name}`); };

ok("founding spots = 25", () => assert.equal(FOUNDING_SPOTS, 25));

ok("streak: 7 consecutive days ending today", () => {
  const days = ["2026-12-11","2026-12-12","2026-12-13","2026-12-14","2026-12-15","2026-12-16","2026-12-17"];
  assert.deepEqual(computeStreaks(days, "2026-12-17"), { current: 7, longest: 7 });
});

ok("streak: alive from yesterday, longest preserved", () => {
  const days = ["2026-12-10","2026-12-11","2026-12-12","2026-12-16"];
  assert.deepEqual(computeStreaks(days, "2026-12-17"), { current: 1, longest: 3 });
});

ok("streak: dead streak = 0 current", () => {
  assert.deepEqual(computeStreaks(["2026-12-10","2026-12-11"], "2026-12-17"),
    { current: 0, longest: 2 });
});

ok("streak: includeToday extends to 7 at claim time", () => {
  const days = ["2026-12-11","2026-12-12","2026-12-13","2026-12-14","2026-12-15","2026-12-16"];
  assert.equal(computeStreaks(days, "2026-12-17", true).current, 7);
  assert.equal(computeStreaks(days, "2026-12-17").current, 6);
});

ok("multiplier: 1.1 at 7+, 1 below; points rounded", () => {
  assert.equal(streakMultiplier(7), 1.1);
  assert.equal(streakMultiplier(6), 1);
  assert.equal(applyMultiplier(200, 1.1), 220);
  assert.equal(applyMultiplier(1000, 1.1), 1100);
  assert.equal(applyMultiplier(500, 1), 500);
});

ok("pool accrual: 10% of outside revenue", () => {
  assert.equal(poolAccrualUsd(100), 10);
  assert.equal(poolAccrualUsd(1), 0.1);
  assert.equal(poolAccrualUsd(0), 0);
});

ok("pool preview: pro-rata points x days, capped below spend", () => {
  const rows = [
    { wallet: "0xa", points: 1000, distinctDays: 5, spendUsd: 5 },
    { wallet: "0xb", points: 1000, distinctDays: 1, spendUsd: 1 },
  ];
  const prev = poolPreview(rows, 12);
  // weights 5000 vs 1000 -> 10 vs 2, caps 4.95 / 0.99 bind both
  assert.equal(prev[0].wallet, "0xa");
  assert.equal(prev[0].previewUsd, 4.95);
  assert.equal(prev[1].previewUsd, 0.99);
  assert.ok(prev.every((r) => r.previewUsd < r.spendUsd));
});

ok("pool preview: zero pool pays zero", () => {
  const prev = poolPreview([{ wallet: "0xa", points: 10, distinctDays: 1, spendUsd: 1 }], 0);
  assert.equal(prev[0].previewUsd, 0);
});

ok("prizes by rank", () => {
  assert.deepEqual(prizesForRank(1).map((p) => p.prize),
    ["free-firstcall-job", "free-deep-report"]);
  assert.deepEqual(prizesForRank(2).map((p) => p.prize), ["free-deep-report"]);
  assert.deepEqual(prizesForRank(3).map((p) => p.prize), ["free-deep-report"]);
  assert.deepEqual(prizesForRank(10).map((p) => p.prize), ["featured-top-10"]);
  assert.deepEqual(prizesForRank(11), []);
});

console.log(`\n${n} tests passed`);

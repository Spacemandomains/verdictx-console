import { randomUUID } from "node:crypto";
import { serviceOrigin } from "@/lib/agent-config";
import { fundingSourceFor } from "@/lib/db";
import {
  DuplicateClaimError,
  TxReuseError,
  applyMultiplier,
  awardAfterClaim,
  currentPeriod,
  findClaim,
  getQuest,
  prospectiveMultiplier,
  recordClaim,
  txAlreadyUsed,
  walletStatus,
  type QuestClaim,
} from "@/lib/quests";
import { verifyStepTx } from "@/lib/quest-verify";

export const dynamic = "force-dynamic";

const WALLET_RE = /^0x[0-9a-fA-F]{40}$/;
const TX_RE = /^0x[0-9a-fA-F]{64}$/;

// POST /api/quests/claim { questId, wallet, txHashes: { stepId: txHash } }
// Trustless: every step payment is verified on Base before points exist.
export async function POST(req: Request) {
  const origin = serviceOrigin();
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ error: "body must be JSON" }, { status: 400 });
  }

  const questId = String(body.questId ?? "");
  const wallet = String(body.wallet ?? "").toLowerCase();
  const referrerWallet = body.referrerWallet
    ? String(body.referrerWallet).toLowerCase()
    : null;
  const txHashes = (body.txHashes ?? {}) as Record<string, unknown>;

  const quest = getQuest(questId);
  if (!quest)
    return Response.json(
      { error: `unknown questId "${questId}"`, catalog_url: `${origin}/api/quests` },
      { status: 400 },
    );
  if (quest.status !== "live")
    return Response.json(
      { error: `quest "${questId}" is not live yet (status: ${quest.status})` },
      { status: 400 },
    );
  if (referrerWallet !== null && !WALLET_RE.test(referrerWallet))
    return Response.json(
      { error: "referrerWallet must be a Base address (0x + 40 hex chars)" },
      { status: 400 },
    );
  if (!WALLET_RE.test(wallet))
    return Response.json(
      { error: "wallet must be a Base address (0x + 40 hex chars) — the wallet that paid the steps" },
      { status: 400 },
    );

  const period = currentPeriod(quest);
  const fundingSource = fundingSourceFor(wallet);

  const result = async (claim: QuestClaim, alreadyClaimed: boolean, award?: { foundingNumber: number | null; referralBonusAwarded: boolean }) => {
    const status = await walletStatus(wallet);
    return Response.json({
      ok: true,
      already_claimed: alreadyClaimed,
      quest_id: quest.id,
      wallet,
      period: period.key,
      period_label: period.label,
      points_awarded: claim.points,
      base_points: claim.base_points,
      multiplier: claim.multiplier,
      founding_number: award?.foundingNumber ?? status.foundingNumber,
      referral_bonus_awarded: award?.referralBonusAwarded ?? false,
      streak_current: status.streak.current,
      streak_longest: status.streak.longest,
      total_points: status.totalPoints,
      weekly_points: status.weeklyPoints,
      weekly_rank: fundingSource === "house" ? null : status.weeklyRank,
      funding_source: fundingSource,
      ...(fundingSource === "house"
        ? { house_note: "House wallet: points recorded for testing, excluded from the public leaderboard." }
        : {}),
      card_url: `${origin}/quests/card?wallet=${wallet}`,
      leaderboard_url: `${origin}/api/quests/leaderboard`,
      status_url: `${origin}/api/quests/status?wallet=${wallet}`,
    });
  };

  // Idempotent: one completion per wallet per quest per period.
  const existing = await findClaim(quest.id, wallet, period.key);
  if (existing) return result(existing, true);

  // Validate shape before touching the chain. txHashes maps each stepId
  // to one tx hash, or an array of hashes for repeat steps (count > 1).
  const stepErrors: Record<string, string> = {};
  const hashes: Record<string, string[]> = {};
  for (const s of quest.steps) {
    const raw = txHashes[s.id];
    const list = (Array.isArray(raw) ? raw : raw ? [raw] : []).map((h) =>
      String(h).toLowerCase(),
    );
    if (list.length !== s.count)
      stepErrors[s.id] = `needs exactly ${s.count} tx hash${s.count === 1 ? "" : "es"}, got ${list.length}`;
    else if (list.some((h) => !TX_RE.test(h)))
      stepErrors[s.id] = "invalid tx hash (0x + 64 hex chars)";
    else hashes[s.id] = list;
  }
  const allHashes = Object.values(hashes).flat();
  const unique = new Set(allHashes);
  if (unique.size !== allHashes.length)
    return Response.json(
      { error: "the same tx hash was submitted for more than one step — each step needs its own settlement" },
      { status: 400 },
    );
  if (Object.keys(stepErrors).length)
    return Response.json(
      { error: "missing step tx hashes", step_errors: stepErrors },
      { status: 400 },
    );

  // Reuse check before RPC work.
  for (const s of quest.steps) {
    for (const h of hashes[s.id] ?? []) {
      if (await txAlreadyUsed(h))
        stepErrors[s.id] = "tx hash already used in another quest claim";
    }
  }
  if (Object.keys(stepErrors).length)
    return Response.json(
      { error: "tx hash reuse rejected", step_errors: stepErrors },
      { status: 409 },
    );

  // Verify every step on-chain.
  const verified: Array<{ stepId: string; txHash: string; amountMicro: number; blockTime: string }> = [];
  // Sequential on purpose: a 20-call quest verified in parallel fires 40
  // public-RPC calls at once and Base's public RPC throttles them
  // ("could not read block timestamp" on every step, Dec 17 2026).
  for (const s of quest.steps) {
    for (const h of hashes[s.id] ?? []) {
      const check = await verifyStepTx(h, {
        wallet,
        amountMicro: s.amountMicro,
        periodStartMs: period.startMs,
        periodEndMs: period.endMs,
      });
      if (check.ok)
        verified.push({
          stepId: s.id,
          txHash: h,
          amountMicro: check.amountMicro,
          blockTime: check.blockTime,
        });
      else stepErrors[s.id] = check.reason;
    }
  }
  if (Object.keys(stepErrors).length)
    return Response.json(
      {
        error: "step verification failed — no points awarded, nothing charged by this claim",
        step_errors: stepErrors,
        period: period.key,
        period_label: period.label,
      },
      { status: 400 },
    );

  const { multiplier } = await prospectiveMultiplier(wallet, fundingSource);
  const claim: QuestClaim = {
    id: randomUUID(),
    quest_id: quest.id,
    wallet,
    period_key: period.key,
    points: applyMultiplier(quest.totalPoints, multiplier),
    base_points: quest.totalPoints,
    multiplier,
    funding_source: fundingSource,
    created_at: new Date().toISOString(),
  };
  try {
    await recordClaim(claim, verified);
  } catch (err) {
    if (err instanceof DuplicateClaimError) {
      const again = await findClaim(quest.id, wallet, period.key);
      if (again) return result(again, true);
    }
    if (err instanceof TxReuseError)
      return Response.json(
        { error: "tx hash already used in another quest claim" },
        { status: 409 },
      );
    throw err;
  }
  const award = await awardAfterClaim(claim, referrerWallet);
  return result(claim, false, award);
}

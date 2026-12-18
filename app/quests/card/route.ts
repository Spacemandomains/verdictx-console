import { renderQuestCardPng } from "@/lib/quest-card";
import { walletStatus } from "@/lib/quests";

export const dynamic = "force-dynamic";

// GET /quests/card?wallet=0x… — shareable 1200x630 PNG. Unknown wallets
// render a 0-point card instead of erroring.
export async function GET(req: Request) {
  const wallet = new URL(req.url).searchParams.get("wallet") ?? "";
  const valid = /^0x[0-9a-fA-F]{40}$/.test(wallet);
  const s = valid
    ? await walletStatus(wallet)
    : {
        wallet: wallet || "0x0000000000000000000000000000000000000000",
        totalPoints: 0,
        weeklyPoints: 0,
        weeklyRank: null,
        completions: 0,
        foundingNumber: null,
        streak: { current: 0, longest: 0 },
        fundingSource: "external" as const,
      };
  const png = await renderQuestCardPng({
    wallet: s.wallet,
    totalPoints: s.totalPoints,
    weeklyPoints: s.weeklyPoints,
    weeklyRank: s.fundingSource === "house" ? null : s.weeklyRank,
    completions: s.completions,
    foundingNumber: s.foundingNumber,
    streakCurrent: s.streak.current,
  });
  return new Response(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=60",
    },
  });
}

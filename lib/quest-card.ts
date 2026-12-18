// Quest share card — 1200x630 PNG via sharp SVG, light house style.
import sharp from "sharp";
import { shortenAddress } from "@/lib/card";

function esc(s: unknown): string {
  return String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export interface QuestCardInput {
  wallet: string;
  totalPoints: number;
  weeklyPoints: number;
  weeklyRank: number | null;
  completions: number;
  foundingNumber?: number | null;
  streakCurrent?: number;
}

export function buildQuestCardSvg(v: QuestCardInput): string {
  const badgeLine = [
    v.foundingNumber ? `FOUNDING QUESTER #${v.foundingNumber}` : null,
    v.streakCurrent && v.streakCurrent > 1 ? `${v.streakCurrent}-DAY STREAK` : null,
  ]
    .filter(Boolean)
    .join("  ·  ");
  const rankLine =
    v.weeklyRank !== null
      ? `#${v.weeklyRank} on this week's board`
      : "Not on this week's board yet";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <style>
    .brand { font: 700 34px 'DejaVu Sans', sans-serif; fill: #111827; letter-spacing: 3px; }
    .addr  { font: 400 30px 'DejaVu Sans Mono', monospace; fill: #6b7280; }
    .big   { font: 700 150px 'DejaVu Sans', sans-serif; fill: #111827; }
    .unit  { font: 700 34px 'DejaVu Sans', sans-serif; fill: #6b7280; }
    .rank  { font: 700 40px 'DejaVu Sans', sans-serif; fill: #15803d; }
    .factL { font: 700 20px 'DejaVu Sans', sans-serif; fill: #9ca3af; letter-spacing: 1px; }
    .factV { font: 700 36px 'DejaVu Sans', sans-serif; fill: #111827; }
    .footer{ font: 400 24px 'DejaVu Sans', sans-serif; fill: #6b7280; }
  </style>
  <rect width="1200" height="630" fill="#fffaf3"/>
  <rect x="0" y="0" width="1200" height="14" fill="#22c55e"/>
  <text x="64" y="104" class="brand">VERDICTX QUESTS</text>
  <text x="64" y="156" class="addr">${esc(shortenAddress(v.wallet))}</text>
  <text x="64" y="330" class="big">${v.totalPoints}</text>
  <text x="${64 + String(v.totalPoints).length * 88 + 16}" y="330" class="unit">POINTS</text>
  <text x="64" y="404" class="rank">${esc(rankLine)}</text>
  ${badgeLine ? `<text x="64" y="448" class="factV" fill="#b45309">${esc(badgeLine)}</text>` : ""}
  <line x1="64" y1="456" x2="1136" y2="456" stroke="#e5e7eb" stroke-width="2"/>
  <text x="64" y="500" class="factL">POINTS THIS WEEK</text>
  <text x="64" y="546" class="factV">${v.weeklyPoints}</text>
  <text x="520" y="500" class="factL">QUESTS COMPLETED</text>
  <text x="520" y="546" class="factV">${v.completions}</text>
  <text x="600" y="606" text-anchor="middle" class="footer">Run the Daily Hero Run — verdictxconsole.vercel.app/quests</text>
</svg>`;
}

export async function renderQuestCardPng(v: QuestCardInput): Promise<Buffer> {
  return sharp(Buffer.from(buildQuestCardSvg(v))).png().toBuffer();
}

// ============================================================================
// VERDICT CARD RENDERER — ported from ~/workspace/token-verdict-bot/
// render-card.mjs (Wilfred's existing sharp-based renderer, built Nov
// 2026 but never wired into an endpoint) and restyled for VerdictX:
// original grade labels SOLID / SHAKY / BAGGED / RUG, VerdictX footer,
// one-liner + metrics (liquidity / volume / buys / sells).
//
// Builds an SVG string, converts SVG -> PNG (1200x630) with sharp.
// ============================================================================

import sharp from "sharp";

export const CARD_WIDTH = 1200;
export const CARD_HEIGHT = 630;
export const FOOTER_LINE =
  "VerdictX Console — $0.02/call via x402 — verdictx-console.vercel.app";

export interface CardInput {
  address: string;
  chain: string;
  symbol: string | null;
  name: string | null;
  grade: string;
  score: number;
  one_liner: string;
  reasons: string[];
  metrics: {
    liquidity: number | null;
    volume: number | null;
    buys: number | null;
    sells: number | null;
  };
}

const GRADE_STYLE: Record<string, { label: string; color: string }> = {
  SOLID: { label: "SOLID", color: "#22c55e" },
  SHAKY: { label: "SHAKY", color: "#f59e0b" },
  BAGGED: { label: "BAGGED", color: "#f97316" },
  RUG: { label: "RUG", color: "#ef4444" },
};

function esc(s: unknown): string {
  return String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function shortenAddress(address: string): string {
  const a = String(address ?? "");
  if (a.length <= 20) return a;
  return `${a.slice(0, 8)}…${a.slice(-6)}`;
}

function fmtUsd(n: number | null): string {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return "—";
  const v = Number(n);
  if (v >= 1_000_000) return `$${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 1_000) return `$${(v / 1_000).toFixed(1)}K`;
  return `$${v.toFixed(0)}`;
}

function fmtCount(n: number | null): string {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return "—";
  const v = Number(n);
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}K`;
  return `${v}`;
}

/** Wrap a line to `maxChars`, returning at most `maxLines` lines. */
function wrap(text: string, maxChars: number, maxLines: number): string[] {
  const words = String(text ?? "").split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    if ((line + " " + w).trim().length > maxChars && line) {
      lines.push(line);
      line = w;
      if (lines.length === maxLines) break;
    } else {
      line = (line + " " + w).trim();
    }
  }
  if (lines.length < maxLines && line) lines.push(line);
  if (lines.length === maxLines) {
    const joined = lines.join(" ");
    if (joined.length < String(text).trim().length) {
      lines[maxLines - 1] = lines[maxLines - 1].replace(/…?$/, "") + "…";
    }
  }
  return lines;
}

export function buildCardSvg(v: CardInput): string {
  const style = GRADE_STYLE[v.grade] ?? {
    label: String(v.grade ?? "UNKNOWN").toUpperCase(),
    color: "#94a3b8",
  };
  const score = Math.max(0, Math.min(100, Math.round(Number(v.score ?? 0))));
  const reasons = (Array.isArray(v.reasons) ? v.reasons : []).slice(0, 2);

  const oneLinerSvg = wrap(v.one_liner, 46, 2)
    .map(
      (ln, j) =>
        `<text x="56" y="${262 + j * 36}" class="oneliner">${esc(ln)}</text>`,
    )
    .join("\n      ");
  const reasonSvg = reasons
    .map((r, i) => {
      const y = 356 + i * 62;
      const lines = wrap(r, 58, 2);
      const tspans = lines
        .map(
          (ln, j) =>
            `<text x="92" y="${y + j * 28}" class="reason">${esc(ln)}</text>`,
        )
        .join("");
      return `<circle cx="66" cy="${y - 8}" r="7" fill="${style.color}"/>${tspans}`;
    })
    .join("\n      ");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_WIDTH}" height="${CARD_HEIGHT}" viewBox="0 0 ${CARD_WIDTH} ${CARD_HEIGHT}">
  <style>
    .title   { font: 700 34px 'DejaVu Sans', sans-serif; fill: #f8fafc; letter-spacing: 3px; }
    .chain   { font: 700 22px 'DejaVu Sans', sans-serif; fill: #0b0f19; }
    .token   { font: 700 40px 'DejaVu Sans', sans-serif; fill: #f8fafc; }
    .addr    { font: 400 26px 'DejaVu Sans Mono', monospace; fill: #94a3b8; }
    .oneliner{ font: 700 29px 'DejaVu Sans', sans-serif; fill: #e2e8f0; }
    .reason  { font: 400 25px 'DejaVu Sans', sans-serif; fill: #cbd5e1; }
    .score   { font: 700 170px 'DejaVu Sans', sans-serif; }
    .of100   { font: 400 30px 'DejaVu Sans', sans-serif; fill: #94a3b8; }
    .verdict { font: 700 52px 'DejaVu Sans', sans-serif; }
    .factL   { font: 700 19px 'DejaVu Sans', sans-serif; fill: #64748b; letter-spacing: 1px; }
    .factV   { font: 700 27px 'DejaVu Sans', sans-serif; fill: #f1f5f9; }
    .footer  { font: 400 24px 'DejaVu Sans', sans-serif; fill: #94a3b8; }
  </style>
  <rect width="${CARD_WIDTH}" height="${CARD_HEIGHT}" fill="#0b0f19"/>
  <rect x="0" y="0" width="10" height="${CARD_HEIGHT}" fill="${style.color}"/>

  <text x="56" y="96" class="title">VERDICTX</text>
  <g>
    <rect x="986" y="62" width="158" height="42" rx="21" fill="${style.color}"/>
    <text x="1065" y="91" text-anchor="middle" class="chain">${esc(
      String(v.chain ?? "base").toUpperCase(),
    )}</text>
  </g>

  <text x="56" y="168" class="token">${esc(
    v.symbol ? `$${v.symbol}` : "Token",
  )}${v.name ? `  ·  ${esc(v.name)}` : ""}</text>
  <text x="56" y="208" class="addr">${esc(shortenAddress(v.address))}</text>

  ${oneLinerSvg}
  ${reasonSvg}

  <text x="1010" y="322" text-anchor="middle" class="score" fill="${style.color}">${score}</text>
  <text x="1010" y="364" text-anchor="middle" class="of100">/ 100</text>
  <text x="1010" y="430" text-anchor="middle" class="verdict" fill="${style.color}">${esc(style.label)}</text>

  <line x1="56" y1="492" x2="1144" y2="492" stroke="#1e293b" stroke-width="2"/>
  <text x="56"  y="524" class="factL">LIQUIDITY</text>
  <text x="56"  y="558" class="factV">${esc(fmtUsd(v.metrics.liquidity))}</text>
  <text x="316" y="524" class="factL">VOLUME 24H</text>
  <text x="316" y="558" class="factV">${esc(fmtUsd(v.metrics.volume))}</text>
  <text x="576" y="524" class="factL">BUYS 24H</text>
  <text x="576" y="558" class="factV">${esc(fmtCount(v.metrics.buys))}</text>
  <text x="796" y="524" class="factL">SELLS 24H</text>
  <text x="796" y="558" class="factV">${esc(fmtCount(v.metrics.sells))}</text>

  <rect x="0" y="596" width="${CARD_WIDTH}" height="34" fill="#0f172a"/>
  <text x="600" y="621" text-anchor="middle" class="footer">${esc(FOOTER_LINE)}</text>
</svg>`;
}

export async function renderCardPng(v: CardInput): Promise<Buffer> {
  const svg = buildCardSvg(v);
  return sharp(Buffer.from(svg)).png().toBuffer();
}

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getOperation } from "@/lib/db";
import { serviceOrigin } from "@/lib/agent-config";

// ============================================================================
// PUBLIC VERDICT PAGE — /v/{operation_id}
//
// The shareable surface: every paid verdict gets a permanent public page
// whose og:image is the verdict card. Facts are shown in full, labelled
// as facts; the roast is labelled entertainment.
// ============================================================================

export const dynamic = "force-dynamic";

interface VerdictResult {
  grade?: string;
  score?: number;
  token?: { name?: string | null; symbol?: string | null };
  address?: string;
  chain?: string;
  one_liner?: string;
  roast?: string;
  reasons?: string[];
  metrics?: {
    liquidity?: number | null;
    volume?: number | null;
    buys?: number | null;
    sells?: number | null;
  };
  facts?: Record<string, unknown>;
  providersUsed?: string[];
  page_url?: string;
  image_url?: string;
}

const GRADE_COLORS: Record<string, string> = {
  SOLID: "#22c55e",
  SHAKY: "#f59e0b",
  BAGGED: "#f97316",
  RUG: "#ef4444",
};

async function load(id: string) {
  if (!/^[0-9a-fA-F-]{36}$/.test(id)) return null;
  const op = await getOperation(id).catch(() => null);
  if (!op?.result_json) return null;
  const result = (op.result_json.result ?? {}) as VerdictResult;
  return { op, result };
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const data = await load(id);
  if (!data) return { title: "Verdict not found — VerdictX Console" };
  const { result } = data;
  const sym = result.token?.symbol ? `$${result.token.symbol}` : "Token";
  const title = `${sym} — ${result.grade ?? ""} ${result.score ?? ""}/100 · VerdictX`;
  const origin = serviceOrigin();
  const image = `${origin}/v/${id}/card.png`;
  return {
    title,
    description: result.one_liner ?? "Token verdict by VerdictX Console.",
    openGraph: { title, description: result.one_liner ?? "", images: [image] },
    twitter: {
      card: "summary_large_image",
      title,
      description: result.one_liner ?? "",
      images: [image],
    },
  };
}

const fmtUsd = (n: number | null | undefined): string =>
  n === null || n === undefined
    ? "unknown"
    : n >= 1_000_000
      ? `$${(n / 1_000_000).toFixed(2)}M`
      : n >= 1_000
        ? `$${(n / 1_000).toFixed(1)}k`
        : `$${n.toFixed(0)}`;
const fmtVal = (v: unknown): string =>
  v === null || v === undefined
    ? "unknown"
    : typeof v === "boolean"
      ? v
        ? "yes"
        : "no"
      : typeof v === "number"
        ? Number.isInteger(v)
          ? String(v)
          : v.toFixed(2)
        : String(v);

export default async function VerdictPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const data = await load(id);
  if (!data) notFound();
  const { op, result } = data;
  const facts = result.facts ?? {};
  const color = GRADE_COLORS[result.grade ?? ""] ?? "#64748b";
  const origin = serviceOrigin();

  const factRows: Array<[string, unknown]> = [
    ["Liquidity (all pools)", facts.liquidityUsd != null ? fmtUsd(facts.liquidityUsd as number) : null],
    ["Deepest pool", facts.deepestPoolUsd != null ? fmtUsd(facts.deepestPoolUsd as number) : null],
    ["Volume 24h", facts.volume24hUsd != null ? fmtUsd(facts.volume24hUsd as number) : null],
    ["Buys 24h", facts.buys24h ?? null],
    ["Sells 24h", facts.sells24h ?? null],
    ["Price change 24h %", facts.priceChange24hPct ?? null],
    ["Pool age (days)", facts.pairAgeDays != null ? Math.floor(facts.pairAgeDays as number) : null],
    ["Holders", facts.holderCount ?? null],
    ["Top holder %", facts.topHolderPct ?? null],
    ["Top 10 holders %", facts.top10HolderPct ?? null],
    ["Honeypot", facts.isHoneypot ?? null],
    ["Mintable", facts.isMintable ?? null],
    ["Mint authority active", facts.mintAuthorityActive ?? null],
    ["Freeze authority active", facts.freezeAuthorityActive ?? null],
    ["Transfers pausable", facts.transferPausable ?? null],
    ["Buy tax %", facts.buyTaxPct ?? null],
    ["Sell tax %", facts.sellTaxPct ?? null],
  ];

  return (
    <main style={{ maxWidth: 760, margin: "0 auto", padding: "56px 24px 96px", lineHeight: 1.6 }}>
      <p style={{ letterSpacing: 3, fontWeight: 700, color: "#b45309", margin: "0 0 8px" }}>
        VERDICTX
      </p>
      <h1 style={{ fontSize: 36, margin: "0 0 4px" }}>
        {result.token?.symbol ? `$${result.token.symbol}` : "Token"}
        {result.token?.name ? (
          <span style={{ color: "#6b7280", fontWeight: 400 }}> · {result.token.name}</span>
        ) : null}
      </h1>
      <p style={{ color: "#6b7280", margin: "0 0 24px", wordBreak: "break-all" }}>
        {result.address} · {(result.chain ?? "base").toUpperCase()} ·{" "}
        {new Date(op.created_at).toUTCString()}
      </p>

      <div
        style={{
          display: "flex",
          gap: 24,
          alignItems: "center",
          background: "#fff7ed",
          border: `2px solid ${color}`,
          borderRadius: 12,
          padding: "20px 24px",
          marginBottom: 24,
        }}
      >
        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: 64, fontWeight: 800, color, lineHeight: 1 }}>
            {result.score}
          </div>
          <div style={{ color: "#6b7280" }}>/ 100</div>
          <div style={{ fontSize: 24, fontWeight: 800, color }}>{result.grade}</div>
        </div>
        <div>
          <p style={{ fontSize: 20, fontWeight: 700, margin: "0 0 8px" }}>
            {result.one_liner}
          </p>
          <p style={{ margin: 0 }}>{result.roast}</p>
          <p style={{ margin: "8px 0 0", fontSize: 13, color: "#9ca3af" }}>
            Roast = entertainment. Facts below = measured data.
          </p>
        </div>
      </div>

      <h2 style={{ marginTop: 32 }}>Why — the cited reasons</h2>
      <ul>
        {(result.reasons ?? []).map((r, i) => (
          <li key={i} style={{ marginBottom: 6 }}>
            {r}
          </li>
        ))}
      </ul>

      <h2 style={{ marginTop: 32 }}>The facts</h2>
      <table style={{ borderCollapse: "collapse", width: "100%" }}>
        <tbody>
          {factRows
            .filter(([, v]) => v !== null && v !== undefined)
            .map(([label, v]) => (
              <tr key={label} style={{ borderBottom: "1px solid #e5e7eb" }}>
                <td style={{ padding: "8px 12px 8px 0", color: "#6b7280" }}>{label}</td>
                <td style={{ padding: "8px 0", fontWeight: 600 }}>{fmtVal(v)}</td>
              </tr>
            ))}
        </tbody>
      </table>
      <p style={{ color: "#6b7280", fontSize: 14 }}>
        Sources: {(result.providersUsed ?? []).join(", ") || "market data"} ·
        dexscreener / geckoterminal market data.
      </p>

      <p style={{ marginTop: 32 }}>
        <img
          src={`${origin}/v/${id}/card.png`}
          alt="Verdict card"
          style={{ width: "100%", borderRadius: 12, border: "1px solid #e5e7eb" }}
        />
      </p>

      <p style={{ fontSize: 14, color: "#6b7280", marginTop: 32 }}>
        The grade, score and facts are computed from public market and
        contract-security data at call time and are labelled as facts. The
        roast and one-liner are entertainment. Nothing here is financial
        advice.
      </p>
      <p style={{ fontSize: 14 }}>
        Get a verdict on any token:{" "}
        <code>POST {origin}/api/token-verdict</code> — $0.02 USDC via x402, no
        account. Machine instructions: <a href={`${origin}/agents.md`}>{origin}/agents.md</a>
      </p>
    </main>
  );
}

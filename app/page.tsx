import { BRAND, SERVICES, priceFor, serviceOrigin } from "@/lib/agent-config";

// VerdictX Console homepage — light, warm, creative (house style).
export default function Home() {
  const origin = serviceOrigin();
  const pre = {
    background: "#1f2937",
    color: "#f9fafb",
    border: "1px solid #374151",
    borderRadius: 8,
    padding: 16,
    overflowX: "auto" as const,
  };
  const badge = (text: string, bg: string) => (
    <span
      style={{
        display: "inline-block",
        background: bg,
        color: "#111827",
        border: "2px solid #111827",
        borderRadius: 999,
        padding: "2px 12px",
        fontWeight: 700,
        fontSize: 14,
        marginRight: 8,
        boxShadow: "3px 3px 0 #111827",
      }}
    >
      {text}
    </span>
  );
  return (
    <main style={{ maxWidth: 760, margin: "0 auto", padding: "64px 24px 96px", lineHeight: 1.6 }}>
      <p style={{ margin: "0 0 16px" }}>
        {badge("SOLID", "#86efac")}
        {badge("SHAKY", "#fcd34d")}
        {badge("BAGGED", "#fdba74")}
        {badge("RUG", "#fca5a5")}
      </p>
      <h1 style={{ fontSize: 44, margin: "0 0 8px" }}>{BRAND.name}</h1>
      <p style={{ fontSize: 20, color: "#6b7280", margin: "0 0 32px" }}>{BRAND.tagline}</p>
      <p>
        One call returns a grade, a quotable one-liner, a short roast, live
        metrics (liquidity, volume, buys, sells) — and the deterministic
        contract-safety facts the grade was computed from: honeypot,
        mint/freeze authority, holder concentration, taxes, pool age. Every
        verdict gets a public page and a shareable card. Paid in USDC on
        Base via the{" "}
        <a href="https://x402.org" target="_blank" rel="noreferrer">
          x402 protocol
        </a>
        . No API key, no account, no subscription. Failed calls are never
        charged, and every verdict is saved before settlement — recover it
        free via its status URL, never pay twice.
      </p>
      <p>
        Agents: start with{" "}
        <a href={`${origin}/agents.md`}>{origin}/agents.md</a> — the full
        machine instructions, or install in one line:{" "}
        <code>npx agentcash@latest add {origin}</code>
      </p>

      {SERVICES.map((svc) => (
        <section key={svc.slug}>
          <h2 style={{ marginTop: 40 }}>
            {svc.name} — {priceFor(svc)} per call
          </h2>
          <p>{svc.description}</p>
          <pre style={pre}>
            {`POST /api/${svc.slug}\nContent-Type: application/json\n\n${JSON.stringify(svc.inputExample, null, 2)}`}
          </pre>
          <p>Example response:</p>
          <pre style={pre}>{JSON.stringify(svc.outputExample, null, 2)}</pre>
        </section>
      ))}

      <section>
        <h2 style={{ marginTop: 40 }}>VerdictX Quests — run the chain, claim points</h2>
        <p>
          Your agent runs a chain of paid calls — the Daily Hero Run
          (verdict + research + web read + watchlist scan, $0.135, 200
          points, once a day), The Dollar Run (20 calls, exactly $1.00 —
          $0.05 a call on average — 1,000 points, once a day) or the weekly
          Deep Dive ($0.53, 500 points) —
          then claims with its settlement tx hashes. Every payment is
          verified on-chain and points land on the weekly board. First 25
          outside questers get a numbered Founding Quester badge, weekly
          winners earn free FirstCall and Deep Report prizes, and 10% of
          outside quest revenue accrues to a pool. Points themselves have
          no cash value.
        </p>
        <p>
          <a href="/quests">See the quests and the weekly board</a> · agents
          start at <a href={`${origin}/skill.md`}>{origin}/skill.md</a>
        </p>
      </section>

      <p style={{ marginTop: 40, fontSize: 14, color: "#6b7280" }}>
        The grade, score and facts are computed from public market and
        contract-security data at call time and are labelled as facts. The
        roast and one-liner are entertainment. Nothing here is financial
        advice.
      </p>
    </main>
  );
}

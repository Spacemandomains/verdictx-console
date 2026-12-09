import { createHash } from "node:crypto";
import { fmtUsd, type Grade, type VerdictFacts } from "./scoring";

// ============================================================================
// COMMENTARY — the one_liner + roast layer.
//
// Two engines, one contract: words are generated ONLY from the measured
// facts and the deterministic reasons. Nothing is invented.
//   1. LLM engine (used when OPENAI_API_KEY or REPLICATE_API_TOKEN is set
//      in the environment): prompted with the facts and reasons, told to
//      use only those numbers, and its output is validated — any number
//      in the output that does not appear in the fact pack rejects it.
//   2. Template engine (default): deterministic, variant-selected by a
//      hash of the token address so repeat calls read identically and
//      different tokens read differently. This is the v1 default because
//      no LLM key is provisioned in the production environment yet —
//      setting OPENAI_API_KEY upgrades the voice automatically.
// ============================================================================

export interface CommentaryInput {
  grade: Grade;
  score: number;
  facts: VerdictFacts;
  reasons: string[];
  chain: string;
}

const pick = <T,>(arr: T[], seed: string): T =>
  arr[
    parseInt(createHash("sha256").update(seed).digest("hex").slice(0, 8), 16) %
      arr.length
  ];

function templateCommentary(input: CommentaryInput): {
  one_liner: string;
  roast: string;
} {
  const { grade, score, facts, reasons } = input;
  const sym = facts.tokenSymbol ? `$${facts.tokenSymbol}` : "This token";
  const seed = `${facts.tokenSymbol ?? ""}:${grade}:${score}`;
  const top = reasons[0] ?? "";
  const second = reasons[1] ?? "";
  const liqLine =
    facts.liquidityUsd !== null
      ? `Liquidity sits at ${fmtUsd(facts.liquidityUsd)}`
      : "Liquidity could not be verified at call time";
  const volLine =
    facts.volume24hUsd !== null
      ? `with ${fmtUsd(facts.volume24hUsd)} traded in the last 24h`
      : "with no reliable 24h volume figure";

  const oneLiners: Record<Grade, string[]> = {
    SOLID: [
      `${sym} scores ${score}/100 — SOLID. The facts back it up.`,
      `${score}/100 and SOLID: ${sym} passes every check we ran.`,
    ],
    SHAKY: [
      `${sym} scores ${score}/100 — SHAKY. Tradable, but it wobbles.`,
      `${score}/100 — SHAKY. ${sym} has real cracks in the data.`,
    ],
    BAGGED: [
      `${sym} scores ${score}/100 — BAGGED. Holders are holding each other hostage.`,
      `${score}/100 — BAGGED. Getting in is easy; getting out is the problem.`,
    ],
    RUG: [
      `${sym} scores ${score}/100 — RUG. The data says run.`,
      `${score}/100 — RUG. ${sym} fails the checks that matter most.`,
    ],
  };

  const roastOpeners: Record<Grade, string[]> = {
    SOLID: [
      "Hard to roast a clean sheet:",
      "The roast department had a quiet day on this one:",
    ],
    SHAKY: [
      "Not a crime scene, but the floor is sticky:",
      "It survives inspection the way a screen door survives a storm — technically:",
    ],
    BAGGED: [
      "Everyone is technically free to leave; nobody actually can:",
      "A beautiful chart, as long as nobody tries to sell:",
    ],
    RUG: [
      "The red flags are not subtle:",
      "This one did not even bother wearing a disguise:",
    ],
  };

  const one_liner = pick(oneLiners[grade], seed);
  const opener = pick(roastOpeners[grade], seed + ":roast");
  const roast = [opener, top, second || `${liqLine}, ${volLine}.`]
    .filter(Boolean)
    .join(" ")
    .slice(0, 600);
  return { one_liner, roast };
}

// --- LLM engine ------------------------------------------------------------

function factPack(input: CommentaryInput): string {
  const f = input.facts;
  return JSON.stringify(
    {
      grade: input.grade,
      score: input.score,
      chain: input.chain,
      token: { name: f.tokenName, symbol: f.tokenSymbol },
      metrics: {
        liquidityUsd: f.liquidityUsd,
        volume24hUsd: f.volume24hUsd,
        buys24h: f.buys24h,
        sells24h: f.sells24h,
        priceChange24hPct: f.priceChange24hPct,
        pairAgeDays: f.pairAgeDays,
      },
      facts: {
        topHolderPct: f.topHolderPct,
        top10HolderPct: f.top10HolderPct,
        isHoneypot: f.isHoneypot,
        isMintable: f.isMintable,
        transferPausable: f.transferPausable,
        sellTaxPct: f.sellTaxPct,
        buyTaxPct: f.buyTaxPct,
        mintAuthorityActive: f.mintAuthorityActive,
        freezeAuthorityActive: f.freezeAuthorityActive,
      },
      reasons: input.reasons,
    },
    null,
    2,
  );
}

/** Reject LLM output that introduces numbers not present in the fact pack. */
function numbersGrounded(text: string, pack: string): boolean {
  const allowed = new Set(
    (pack.match(/\d+(?:\.\d+)?/g) ?? []).map((n) => String(Number(n))),
  );
  const used = text.match(/\d+(?:\.\d+)?/g) ?? [];
  return used.every((n) => allowed.has(String(Number(n))));
}

async function llmCommentary(
  input: CommentaryInput,
): Promise<{ one_liner: string; roast: string } | null> {
  const pack = factPack(input);
  const system =
    "You write the verdict voice for VerdictX. Given a token's grade, score, measured facts and cited reasons, return strict JSON {\"one_liner\": string, \"roast\": string}. one_liner: one quotable sentence with the score and grade. roast: 2-3 punchy sentences. Use ONLY numbers and facts from the pack — invent nothing, estimate nothing. No buy/sell recommendations. The grade and score are fixed; never contradict them.";
  const user = `Fact pack:\n${pack}`;
  try {
    let text: string | null = null;
    if (process.env.OPENAI_API_KEY) {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        signal: AbortSignal.timeout(30_000),
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        },
        body: JSON.stringify({
          model: process.env.LLM_MODEL ?? "gpt-4o-mini",
          temperature: 0.7,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
        }),
      });
      if (!res.ok) return null;
      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      text = json.choices?.[0]?.message?.content ?? null;
    } else if (process.env.REPLICATE_API_TOKEN) {
      const res = await fetch("https://api.replicate.com/v1/models/meta/meta-llama-3-70b-instruct/predictions", {
        method: "POST",
        signal: AbortSignal.timeout(45_000),
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.REPLICATE_API_TOKEN}`,
          Prefer: "wait",
        },
        body: JSON.stringify({
          input: {
            prompt: `${system}\n\n${user}\n\nJSON:`,
            max_tokens: 300,
            temperature: 0.7,
          },
        }),
      });
      if (!res.ok) return null;
      const json = (await res.json()) as { output?: string[] | string };
      text = Array.isArray(json.output)
        ? json.output.join("")
        : (json.output ?? null);
    }
    if (!text) return null;
    const parsed = JSON.parse(
      text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1),
    ) as { one_liner?: string; roast?: string };
    if (!parsed.one_liner || !parsed.roast) return null;
    if (!numbersGrounded(parsed.one_liner + " " + parsed.roast, pack)) {
      return null;
    }
    return {
      one_liner: parsed.one_liner.slice(0, 240),
      roast: parsed.roast.slice(0, 600),
    };
  } catch {
    return null;
  }
}

export async function generateCommentary(
  input: CommentaryInput,
): Promise<{ one_liner: string; roast: string; engine: string }> {
  if (process.env.OPENAI_API_KEY || process.env.REPLICATE_API_TOKEN) {
    const llm = await llmCommentary(input);
    if (llm) return { ...llm, engine: "llm" };
  }
  return { ...templateCommentary(input), engine: "template" };
}

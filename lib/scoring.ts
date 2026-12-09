// ============================================================================
// DETERMINISTIC SCORING — VerdictX's differentiator.
//
// A fixed ruleset over measured facts (DexScreener/GeckoTerminal market
// data + GoPlus EVM security flags, or RugCheck for Solana). Same facts
// in, same grade out. The LLM/template layer only writes the words around
// the verdict — it never changes the score and never invents a fact.
// Both market and security sources empty -> the handler returns 502
// (never charged, never a fabricated verdict).
// ============================================================================

/** VerdictX grade labels (original): SOLID / SHAKY / BAGGED / RUG. */
export type Grade = "SOLID" | "SHAKY" | "BAGGED" | "RUG";
export type InternalVerdict = "clean" | "caution" | "rug_risk" | "exit_trap";

export const GRADE_FOR: Record<InternalVerdict, Grade> = {
  clean: "SOLID",
  caution: "SHAKY",
  rug_risk: "RUG",
  exit_trap: "BAGGED",
};

export interface VerdictFacts {
  tokenName: string | null;
  tokenSymbol: string | null;
  priceUsd: number | null;
  liquidityUsd: number | null;
  deepestPoolUsd: number | null;
  deepestPoolDex: string | null;
  poolCount: number | null;
  volume24hUsd: number | null;
  buys24h: number | null;
  sells24h: number | null;
  priceChange24hPct: number | null;
  /** Whole days since the oldest pool was created. */
  pairAgeDays: number | null;
  holderCount: number | null;
  /** Largest holder's share of supply, % (includes contracts/pools). */
  topHolderPct: number | null;
  /** Top-10 holders' combined share of supply, % (incl. contracts/pools). */
  top10HolderPct: number | null;
  isHoneypot: boolean | null;
  cannotSellAll: boolean | null;
  isMintable: boolean | null;
  canTakeBackOwnership: boolean | null;
  transferPausable: boolean | null;
  isBlacklisted: boolean | null;
  isProxy: boolean | null;
  isOpenSource: boolean | null;
  ownershipRenounced: boolean | null;
  buyTaxPct: number | null;
  sellTaxPct: number | null;
  isTrustListed: boolean | null;
  /** Solana-only facts (null on EVM). */
  mintAuthorityActive: boolean | null;
  freezeAuthorityActive: boolean | null;
  rugcheckScore: number | null;
  rugcheckRisks: string[] | null;
}

export const fmtUsd = (n: number | null): string =>
  n === null
    ? "unknown"
    : n >= 1_000_000
      ? `$${(n / 1_000_000).toFixed(2)}M`
      : n >= 1_000
        ? `$${(n / 1_000).toFixed(1)}k`
        : `$${n.toFixed(0)}`;
export const fmtPct = (n: number | null): string =>
  n === null ? "unknown" : `${n.toFixed(1)}%`;

/**
 * Deterministic scoring. Starts at 100, subtracts for each measured risk,
 * floors GoPlus trust-listed tokens at 80. Pure function — unit-testable.
 */
export function scoreToken(facts: VerdictFacts): {
  verdict: InternalVerdict;
  grade: Grade;
  score: number;
  reasons: string[];
} {
  const notes: Array<{ weight: number; text: string }> = [];
  const note = (weight: number, text: string) => notes.push({ weight, text });
  let score = 100;

  // --- Hard stops: a honeypot or unsellable token is a rug, full stop. ---
  if (facts.isHoneypot === true) {
    note(100, "GoPlus flags this contract as a honeypot — buyers may be unable to sell at all.");
    return finish("rug_risk", Math.min(score - 95, 5), notes);
  }
  if (facts.cannotSellAll === true) {
    note(100, "GoPlus flags that holders cannot sell their full position (cannot_sell_all).");
    return finish("rug_risk", Math.min(score - 90, 10), notes);
  }
  if (facts.sellTaxPct !== null && facts.sellTaxPct >= 50) {
    note(100, `Sell tax is ${fmtPct(facts.sellTaxPct)} — selling hands half or more of the position to the contract.`);
    return finish("rug_risk", Math.min(score - 90, 10), notes);
  }

  // --- Liquidity ---
  const liq = facts.liquidityUsd;
  if (liq === null) {
    score -= 40;
    note(40, "Liquidity data was unavailable from market sources at call time — treat this token's depth as unverified, not as zero.");
  } else if (liq === 0) {
    score -= 60;
    note(60, "No tradable liquidity pool was found for this token.");
  } else if (liq < 10_000) {
    score -= 45;
    note(45, `Liquidity is only ${fmtUsd(liq)} across ${facts.poolCount ?? 0} pool(s) — a single modest sell can crash the price.`);
  } else if (liq < 50_000) {
    score -= 30;
    note(30, `Liquidity is thin at ${fmtUsd(liq)} — expect heavy slippage on any real position size.`);
  } else if (liq < 250_000) {
    score -= 15;
    note(15, `Liquidity is modest at ${fmtUsd(liq)} — workable for small trades, fragile for large ones.`);
  } else if (liq < 1_000_000) {
    score -= 5;
    note(5, `Liquidity is ${fmtUsd(liq)} across ${facts.poolCount ?? 0} pool(s) — reasonably deep.`);
  } else {
    note(1, `Liquidity is deep: ${fmtUsd(liq)} across ${facts.poolCount ?? 0} pool(s).`);
  }

  // --- Holder concentration ---
  const top10 = facts.top10HolderPct;
  if (top10 !== null) {
    if (top10 > 80) {
      score -= 30;
      note(30, `The top 10 holders control ${fmtPct(top10)} of supply — a handful of wallets can move or end this market.`);
    } else if (top10 > 60) {
      score -= 20;
      note(20, `The top 10 holders control ${fmtPct(top10)} of supply — heavily concentrated.`);
    } else if (top10 > 40) {
      score -= 10;
      note(10, `The top 10 holders control ${fmtPct(top10)} of supply — more concentrated than established tokens.`);
    } else if (top10 > 25) {
      score -= 5;
      note(5, `The top 10 holders control ${fmtPct(top10)} of supply.`);
    } else {
      note(1, `Supply is well spread: the top 10 holders together hold only ${fmtPct(top10)}.`);
    }
  }
  if (facts.topHolderPct !== null && facts.topHolderPct > 30) {
    score -= 15;
    note(15, `One wallet alone holds ${fmtPct(facts.topHolderPct)} of supply.`);
  }

  // --- Taxes (EVM) ---
  if (facts.sellTaxPct !== null && facts.sellTaxPct > 10) {
    score -= 25;
    note(25, `Sell tax is ${fmtPct(facts.sellTaxPct)} — a punitive exit fee.`);
  } else if (facts.sellTaxPct !== null && facts.sellTaxPct > 5) {
    score -= 10;
    note(10, `Sell tax is ${fmtPct(facts.sellTaxPct)}.`);
  }
  if (facts.buyTaxPct !== null && facts.buyTaxPct > 10) {
    score -= 10;
    note(10, `Buy tax is ${fmtPct(facts.buyTaxPct)}.`);
  }

  // --- Contract control (EVM) ---
  if (facts.canTakeBackOwnership === true) {
    score -= 20;
    note(20, "The contract lets the owner take back ownership — control is never really given up.");
  }
  if (facts.isMintable === true && facts.ownershipRenounced !== true) {
    score -= 10;
    note(10, "New supply can still be minted and ownership has not been renounced — the team can dilute holders.");
  } else if (facts.isMintable === true) {
    note(2, "The contract is mintable, but ownership is renounced, which limits who can use it.");
  }
  if (facts.transferPausable === true) {
    score -= 15;
    note(15, "Transfers can be paused by the contract owner — your exit can be switched off.");
  }
  if (facts.isBlacklisted === true) {
    score -= 5;
    note(5, "The contract includes an address blacklist function.");
  }
  if (facts.isOpenSource === false) {
    score -= 15;
    note(15, "The contract source is not verified/open — its code cannot be independently checked.");
  }
  if (facts.isProxy === true) {
    score -= 5;
    note(5, "The contract is a proxy — its logic can be upgraded after you buy.");
  }

  // --- Solana authorities ---
  if (facts.mintAuthorityActive === true) {
    score -= 15;
    note(15, "The mint authority is still active — new supply can be created at any time.");
  }
  if (facts.freezeAuthorityActive === true) {
    score -= 15;
    note(15, "A freeze authority is still active — holder accounts can be frozen by the authority.");
  }
  if (facts.rugcheckRisks && facts.rugcheckRisks.length) {
    const penalty = Math.min(15, facts.rugcheckRisks.length * 5);
    score -= penalty;
    note(penalty, `RugCheck flags: ${facts.rugcheckRisks.slice(0, 3).join("; ")}.`);
  }

  // --- Age ---
  if (facts.pairAgeDays !== null) {
    if (facts.pairAgeDays < 1) {
      score -= 15;
      note(15, "The oldest liquidity pool is less than a day old — brand-new tokens carry the highest rug risk.");
    } else if (facts.pairAgeDays < 7) {
      score -= 10;
      note(10, `The oldest liquidity pool is only ${Math.floor(facts.pairAgeDays)} day(s) old.`);
    } else if (facts.pairAgeDays < 30) {
      score -= 5;
      note(5, `The oldest liquidity pool is ${Math.floor(facts.pairAgeDays)} days old — still young.`);
    }
  }

  // --- Trust list floor ---
  if (facts.isTrustListed === true && score < 80) {
    score = 80;
    note(3, "This token is on the GoPlus trust list of well-known legitimate tokens, which caps the penalties above.");
  }

  score = Math.max(0, Math.min(100, Math.round(score)));

  // --- BAGGED (exit trap): concentrated supply on a thin pool means the
  // big holders cannot actually get out without collapsing the price. ---
  const exitTrap =
    top10 !== null && top10 >= 50 && liq !== null && liq > 0 && liq < 100_000;
  if (exitTrap && score < 60) {
    note(50, `Exit trap: the top 10 holders control ${fmtPct(top10)} of supply but there is only ${fmtUsd(liq)} of liquidity to sell into.`);
    return finish("exit_trap", score, notes);
  }

  const verdict: InternalVerdict =
    score >= 75 ? "clean" : score >= 45 ? "caution" : "rug_risk";
  if (verdict === "clean" && !notes.some((n) => n.weight <= 1)) {
    note(1, "No honeypot, punitive tax, or contract-control red flags were found in the data checked.");
  }
  return finish(verdict, score, notes);
}

function finish(
  verdict: InternalVerdict,
  score: number,
  notes: Array<{ weight: number; text: string }>,
): { verdict: InternalVerdict; grade: Grade; score: number; reasons: string[] } {
  const reasons = [...notes]
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 5)
    .map((n) => n.text);
  while (reasons.length < 3) {
    reasons.push(
      "Verdict is computed only from the on-chain and market facts returned with this call — no facts were estimated.",
    );
  }
  return {
    verdict,
    grade: GRADE_FOR[verdict],
    score: Math.max(0, Math.min(100, Math.round(score))),
    reasons: reasons.slice(0, 5),
  };
}

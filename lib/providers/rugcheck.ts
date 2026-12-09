// ============================================================================
// RUGCHECK PROVIDER — free Solana token reports (public API, no key).
// Supplies the Solana security fact set: mint/freeze authority, holder
// concentration, and RugCheck's named risk list.
//
// Contract:
//   - HTTP failure / API error -> throw (-> caller weighs it; market data
//                                 alone can still carry a verdict).
//   - Token unknown            -> return null (never invented flags).
// ============================================================================

export interface SolanaSecurity {
  tokenName: string | null;
  tokenSymbol: string | null;
  /** True while the mint authority can still create new supply. */
  mintAuthorityActive: boolean | null;
  /** True while a freeze authority can freeze holder accounts. */
  freezeAuthorityActive: boolean | null;
  /** RugCheck's own normalised score (their scale, shown as a fact). */
  rugcheckScore: number | null;
  /** Names of risks RugCheck flags, e.g. "Mutable metadata". */
  riskNames: string[];
  holderCount: number | null;
  /** Largest holder's share of supply, 0-1. */
  topHolderPct: number | null;
  /** Top-10 holders' combined share of supply, 0-1. */
  top10HolderPct: number | null;
}

export async function rugcheckTokenSecurity(
  mint: string,
): Promise<SolanaSecurity | null> {
  const res = await fetch(
    `https://api.rugcheck.xyz/v1/tokens/${mint}/report/summary`,
    {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(20000),
    },
  );
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`RugCheck failed: HTTP ${res.status}`);
  const data = (await res.json()) as Record<string, unknown>;

  const token = (data.token as Record<string, unknown> | undefined) ?? {};
  const risks = Array.isArray(data.risks)
    ? (data.risks as Array<Record<string, unknown>>)
    : [];
  const holders = Array.isArray(data.topHolders)
    ? (data.topHolders as Array<Record<string, unknown>>)
    : [];
  const pcts = holders
    .map((h) => Number(h.pct))
    .filter((n) => Number.isFinite(n));
  // RugCheck holder pcts are already percentages (0-100) on some responses
  // and fractions on others; normalise: if the top-10 sum exceeds 1.5 the
  // values must be percentages.
  const rawTop10 = pcts.slice(0, 10).reduce((a, b) => a + b, 0);
  const divisor = rawTop10 > 1.5 ? 100 : 1;

  const mintAuth = token.mintAuthority;
  const freezeAuth = token.freezeAuthority;
  return {
    tokenName: token.name ? String(token.name) : null,
    tokenSymbol: token.symbol ? String(token.symbol) : null,
    mintAuthorityActive:
      mintAuth === null || mintAuth === undefined
        ? mintAuth === null
          ? false
          : null
        : Boolean(mintAuth),
    freezeAuthorityActive:
      freezeAuth === null || freezeAuth === undefined
        ? freezeAuth === null
          ? false
          : null
        : Boolean(freezeAuth),
    rugcheckScore:
      typeof data.score_normalised === "number"
        ? data.score_normalised
        : typeof data.score === "number"
          ? data.score
          : null,
    riskNames: risks
      .map((r) => (r.name ? String(r.name) : ""))
      .filter(Boolean)
      .slice(0, 8),
    holderCount:
      typeof data.totalHolders === "number" ? data.totalHolders : null,
    topHolderPct: pcts.length ? Math.max(...pcts) / divisor : null,
    top10HolderPct: pcts.length ? rawTop10 / divisor : null,
  };
}

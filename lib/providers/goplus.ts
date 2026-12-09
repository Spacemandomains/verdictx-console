// ============================================================================
// GOPLUS PROVIDER — free token-security API, no key required for the
// public endpoint (rate-limited). Honeypot, mint, ownership, tax and
// holder-concentration flags for an EVM token.
//
// Contract:
//   - HTTP failure / API error -> throw (-> 502, never charged).
//   - Token unknown to GoPlus  -> return null (a missing-data fact the
//                                 caller weighs; never invented flags).
// ============================================================================

export interface GoPlusSecurity {
  tokenName: string | null;
  tokenSymbol: string | null;
  isHoneypot: boolean | null;
  cannotSellAll: boolean | null;
  isMintable: boolean | null;
  canTakeBackOwnership: boolean | null;
  transferPausable: boolean | null;
  isBlacklisted: boolean | null;
  slippageModifiable: boolean | null;
  isProxy: boolean | null;
  isOpenSource: boolean | null;
  /** True when an owner address is still set (ownership not renounced). */
  hasOwner: boolean | null;
  buyTaxPct: number | null;
  sellTaxPct: number | null;
  holderCount: number | null;
  /** Largest single holder's share of supply, 0-1 (includes contracts). */
  topHolderPct: number | null;
  /** Combined share of the top 10 holders, 0-1 (includes contracts/pools). */
  top10HolderPct: number | null;
  /** GoPlus maintains a trust list of well-known legitimate tokens. */
  isTrustListed: boolean | null;
}

const CHAIN_IDS: Record<string, string> = { base: "8453" };

function flag(v: unknown): boolean | null {
  if (v === "1" || v === 1 || v === true) return true;
  if (v === "0" || v === 0 || v === false) return false;
  return null;
}

function taxPct(v: unknown): number | null {
  if (v === undefined || v === null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n * 100 : null;
}

export async function goplusTokenSecurity(
  address: string,
  chain = "base",
): Promise<GoPlusSecurity | null> {
  const chainId = CHAIN_IDS[chain];
  if (!chainId) throw new Error(`GoPlus: unsupported chain ${chain}`);
  const res = await fetch(
    `https://api.gopluslabs.io/api/v1/token_security/${chainId}?contract_addresses=${address}`,
    { signal: AbortSignal.timeout(20000) },
  );
  if (!res.ok) throw new Error(`GoPlus failed: HTTP ${res.status}`);
  const data = (await res.json()) as {
    code?: number;
    result?: Record<string, Record<string, unknown>>;
  };
  const entry = data.result?.[address.toLowerCase()];
  if (!entry) return null;

  const holders = Array.isArray(entry.holders)
    ? (entry.holders as Array<Record<string, unknown>>)
    : [];
  const percents = holders
    .map((h) => Number(h.percent))
    .filter((n) => Number.isFinite(n));
  const holderCount = Number(entry.holder_count);

  return {
    tokenName: entry.token_name ? String(entry.token_name) : null,
    tokenSymbol: entry.token_symbol ? String(entry.token_symbol) : null,
    isHoneypot: flag(entry.is_honeypot),
    cannotSellAll: flag(entry.cannot_sell_all),
    isMintable: flag(entry.is_mintable),
    canTakeBackOwnership: flag(entry.can_take_back_ownership),
    transferPausable: flag(entry.transfer_pausable),
    isBlacklisted: flag(entry.is_blacklisted),
    slippageModifiable: flag(entry.slippage_modifiable),
    isProxy: flag(entry.is_proxy),
    isOpenSource: flag(entry.is_open_source),
    hasOwner: entry.owner_address
      ? !/^0x0{40}$/i.test(String(entry.owner_address))
      : null,
    buyTaxPct: taxPct(entry.buy_tax),
    sellTaxPct: taxPct(entry.sell_tax),
    holderCount: Number.isFinite(holderCount) ? holderCount : null,
    topHolderPct: percents.length ? Math.max(...percents) : null,
    top10HolderPct: percents.length
      ? percents.slice(0, 10).reduce((a, b) => a + b, 0)
      : null,
    isTrustListed: flag(entry.trust_list),
  };
}

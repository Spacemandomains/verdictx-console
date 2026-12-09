// ============================================================================
// GECKOTERMINAL PROVIDER — free, no API key (public rate limits).
// FALLBACK for liquidity/pool data when DexScreener lists no pairs for a
// token (new or obscure pools sometimes appear here first).
//
// Contract: HTTP failure -> throw (-> 502 path in the caller, which only
// reaches this provider after DexScreener came back empty).
// ============================================================================

export interface GeckoPools {
  poolCount: number;
  totalReserveUsd: number;
  volume24hUsd: number;
  oldestPoolCreatedAt: number | null;
}

const NETWORKS: Record<string, string> = { base: "base", solana: "solana" };

export async function geckoterminalTokenPools(
  address: string,
  chain = "base",
): Promise<GeckoPools> {
  const network = NETWORKS[chain] ?? chain;
  const res = await fetch(
    `https://api.geckoterminal.com/api/v2/networks/${network}/tokens/${address}/pools?page=1`,
    {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(20000),
    },
  );
  if (!res.ok) throw new Error(`GeckoTerminal failed: HTTP ${res.status}`);
  const data = (await res.json()) as {
    data?: Array<{ attributes?: Record<string, unknown> }>;
  };
  const pools = Array.isArray(data.data) ? data.data : [];
  let reserve = 0;
  let volume = 0;
  let oldest: number | null = null;
  for (const pool of pools) {
    const attrs = pool.attributes ?? {};
    reserve += Number(attrs.reserve_in_usd ?? 0) || 0;
    const vol = attrs.volume_usd as { h24?: string } | undefined;
    volume += Number(vol?.h24 ?? 0) || 0;
    const created = attrs.pool_created_at
      ? Date.parse(String(attrs.pool_created_at))
      : NaN;
    if (Number.isFinite(created)) {
      oldest = oldest === null ? created : Math.min(oldest, created);
    }
  }
  return {
    poolCount: pools.length,
    totalReserveUsd: reserve,
    volume24hUsd: volume,
    oldestPoolCreatedAt: oldest,
  };
}

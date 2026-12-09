import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

// ============================================================================
// PERSISTENCE — Neon Postgres (verdictx_operations).
//
// Verdicts are saved BEFORE the paid response is returned (and therefore
// before settlement finalizes on that response), so a buyer whose response
// is lost can recover the exact verdict for free via status_url — they
// never pay twice for the same call.
//
// funding_source is structural honesty: every operation records who paid.
//   'external' — an outside wallet paid.
//   'house'    — a wallet listed in HOUSE_WALLET_ADDRESSES paid (e.g. the
//                FirstCall bootstrap purchase). House volume is internal
//                and must never be reported as outside sales.
// If DATABASE_URL is unset (local free-mode testing), operations fall back
// to a process-local map — fine for a dev run, never used in production.
// ============================================================================

export interface OperationRecord {
  operation_id: string;
  request_key: string | null;
  address: string;
  chain: string;
  payer: string | null;
  funding_source: "external" | "house";
  status: "prepared" | "settled";
  result_json: Record<string, unknown> | null;
  created_at: string;
}

type Sql = NeonQueryFunction<false, false>;

let sqlPromise: Promise<Sql | null> | null = null;

async function getSql(): Promise<Sql | null> {
  if (!process.env.DATABASE_URL) return null;
  if (!sqlPromise) {
    sqlPromise = (async () => {
      const sql = neon(process.env.DATABASE_URL as string);
      await sql`
        CREATE TABLE IF NOT EXISTS verdictx_operations (
          operation_id   UUID PRIMARY KEY,
          request_key    TEXT NULL,
          address        TEXT NOT NULL,
          chain          TEXT NOT NULL DEFAULT 'base',
          payer          TEXT NULL,
          funding_source TEXT NOT NULL DEFAULT 'external',
          status         TEXT NOT NULL DEFAULT 'prepared',
          result_json    JSONB NULL,
          created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
        )`;
      await sql`
        CREATE INDEX IF NOT EXISTS verdictx_ops_payer_time
          ON verdictx_operations (payer, created_at DESC)`;
      await sql`
        CREATE INDEX IF NOT EXISTS verdictx_ops_address_time
          ON verdictx_operations (address, chain, created_at DESC)`;
      return sql;
    })().catch((err) => {
      sqlPromise = null;
      throw err;
    });
  }
  return sqlPromise;
}

// Process-local fallback (dev only, when DATABASE_URL is unset).
const memory = new Map<string, OperationRecord>();

export function houseWallets(): Set<string> {
  return new Set(
    (process.env.HOUSE_WALLET_ADDRESSES ?? "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function fundingSourceFor(payer: string | null): "external" | "house" {
  if (!payer) return "external";
  return houseWallets().has(payer.toLowerCase()) ? "house" : "external";
}

export async function saveOperation(rec: OperationRecord): Promise<void> {
  const sql = await getSql();
  if (!sql) {
    memory.set(rec.operation_id, rec);
    return;
  }
  await sql`
    INSERT INTO verdictx_operations
      (operation_id, request_key, address, chain, payer, funding_source, status, result_json)
    VALUES
      (${rec.operation_id}, ${rec.request_key}, ${rec.address}, ${rec.chain},
       ${rec.payer}, ${rec.funding_source}, ${rec.status},
       ${rec.result_json ? JSON.stringify(rec.result_json) : null}::jsonb)
    ON CONFLICT (operation_id) DO NOTHING`;
}

export async function getOperation(
  operationId: string,
): Promise<OperationRecord | null> {
  const sql = await getSql();
  if (!sql) return memory.get(operationId) ?? null;
  const rows = (await sql`
    SELECT operation_id, request_key, address, chain, payer, funding_source,
           status, result_json, created_at
    FROM verdictx_operations
    WHERE operation_id = ${operationId}
    LIMIT 1`) as Array<Record<string, unknown>>;
  if (!rows.length) return null;
  const r = rows[0];
  return {
    operation_id: String(r.operation_id),
    request_key: (r.request_key as string | null) ?? null,
    address: String(r.address),
    chain: String(r.chain),
    payer: (r.payer as string | null) ?? null,
    funding_source: r.funding_source === "house" ? "house" : "external",
    status: r.status === "settled" ? "settled" : "prepared",
    result_json: (r.result_json as Record<string, unknown> | null) ?? null,
    created_at: new Date(r.created_at as string).toISOString(),
  };
}

/** Paid operations by this payer in the last 60 seconds (rate limiting). */
export async function countRecentByPayer(payer: string): Promise<number> {
  const sql = await getSql();
  if (!sql) {
    const cutoff = Date.now() - 60_000;
    let n = 0;
    for (const rec of memory.values()) {
      if (
        rec.payer?.toLowerCase() === payer.toLowerCase() &&
        Date.parse(rec.created_at) >= cutoff
      ) {
        n++;
      }
    }
    return n;
  }
  const rows = (await sql`
    SELECT COUNT(*)::int AS n
    FROM verdictx_operations
    WHERE payer = ${payer}
      AND created_at >= now() - interval '60 seconds'`) as Array<{
    n: number;
  }>;
  return rows[0]?.n ?? 0;
}

import { NextRequest, NextResponse } from "next/server";
import { getOperation } from "@/lib/db";
import { serviceOrigin } from "@/lib/agent-config";

// ============================================================================
// FREE RECOVERY — GET /api/token-verdict/operations/{operation_id}
//
// The verdict was saved before settlement, so a buyer whose paid response
// was lost recovers the exact same verdict here for free. No payment
// signature is required and no new payment should ever be created to
// recover an unknown outcome.
//   200 -> the operation, with its full result once prepared
//   202 -> still preparing (poll again, honour Retry-After)
//   404 -> unknown operation
// ============================================================================

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!/^[0-9a-fA-F-]{36}$/.test(id)) {
    return NextResponse.json(
      { error: "unknown operation" },
      { status: 404 },
    );
  }
  const op = await getOperation(id).catch(() => null);
  if (!op) {
    return NextResponse.json(
      { error: "unknown operation" },
      { status: 404 },
    );
  }
  const origin = serviceOrigin();
  const status_url = `${origin}/api/token-verdict/operations/${op.operation_id}`;
  const ageMs = Date.now() - Date.parse(op.created_at);
  // Settlement finalizes on the paid 2xx response within seconds; an
  // operation older than 30s that exists was settled (its row is only
  // written inside the paywall, after payment verification).
  const status = op.status === "settled" || ageMs > 30_000 ? "settled" : "prepared";

  if (!op.result_json) {
    return NextResponse.json(
      { operation_id: op.operation_id, status, status_url },
      { status: 202, headers: { "Retry-After": "5" } },
    );
  }
  return NextResponse.json({
    ...op.result_json,
    operation_id: op.operation_id,
    status,
    status_url,
  });
}

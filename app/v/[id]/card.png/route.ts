import { NextRequest } from "next/server";
import { getOperation } from "@/lib/db";
import { renderCardPng, type CardInput } from "@/lib/card";

// ============================================================================
// VERDICT CARD — GET /v/{operation_id}/card.png (1200x630 PNG)
//
// Rendered on demand from the saved operation and cached hard: a verdict
// never changes, so its card never changes. This image is the page's
// og:image and the shareable unit buyers pass around.
// ============================================================================

export const runtime = "nodejs";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!/^[0-9a-fA-F-]{36}$/.test(id)) {
    return new Response("not found", { status: 404 });
  }
  const op = await getOperation(id).catch(() => null);
  const result = op?.result_json?.result as
    | {
        grade?: string;
        score?: number;
        token?: { name?: string | null; symbol?: string | null };
        address?: string;
        chain?: string;
        one_liner?: string;
        reasons?: string[];
        metrics?: CardInput["metrics"];
      }
    | undefined;
  if (!op || !result) {
    return new Response("not found", { status: 404 });
  }
  const png = await renderCardPng({
    address: result.address ?? op.address,
    chain: result.chain ?? op.chain,
    symbol: result.token?.symbol ?? null,
    name: result.token?.name ?? null,
    grade: result.grade ?? "",
    score: result.score ?? 0,
    one_liner: result.one_liner ?? "",
    reasons: result.reasons ?? [],
    metrics: result.metrics ?? {
      liquidity: null,
      volume: null,
      buys: null,
      sells: null,
    },
  });
  return new Response(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}

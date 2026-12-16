import { NextRequest, NextResponse } from "next/server";
import { withX402, x402ResourceServer } from "@x402/next";
import { HTTPFacilitatorClient } from "@x402/core/server";
import type { Network } from "@x402/core/types";
import { ExactEvmScheme } from "@x402/evm/exact/server";
import {
  bazaarResourceServerExtension,
  declareDiscoveryExtension,
} from "@x402/extensions/bazaar";
import { createFacilitatorConfig } from "@coinbase/x402";
import {
  getService,
  priceFor,
  serviceOrigin,
  type ServiceDef,
} from "./agent-config";
import { logPayment } from "./payment-log";

// ============================================================================
// PAYMENT FACTORY — you normally never edit this file.
//
// paidRoute(slug, handler) wraps any JSON handler with the x402 paywall:
//   - No PAY_TO_ADDRESS set  -> free mode (handler runs unpaid, for testing)
//   - PAY_TO_ADDRESS set     -> unpaid calls get HTTP 402 with payment
//                               instructions; paid calls run and settle
//                               ONLY on a 2xx success (return 502 from your
//                               handler on failure and the buyer is never
//                               charged — see the example services).
//   - Bazaar discovery extension is declared on every route, so Coinbase
//     Bazaar and Agentic Market can auto-index the service after its
//     first settled payment.
//
// Facilitator choice (automatic):
//   - CDP_API_KEY_ID + CDP_API_KEY_SECRET set -> Coinbase CDP facilitator
//     (required for Bazaar cataloging).
//   - Otherwise FACILITATOR_URL (default: public testnet facilitator;
//     for mainnet without CDP keys, PayAI's public facilitator works:
//     https://facilitator.payai.network).
// ============================================================================

const payTo = process.env.PAY_TO_ADDRESS as `0x${string}` | undefined;
const network = (process.env.X402_NETWORK ?? "eip155:84532") as Network;
const facilitatorUrl =
  process.env.FACILITATOR_URL ?? "https://x402.org/facilitator";

const useCdp = Boolean(
  process.env.CDP_API_KEY_ID && process.env.CDP_API_KEY_SECRET,
);
const facilitatorClient = useCdp
  ? new HTTPFacilitatorClient(createFacilitatorConfig())
  : new HTTPFacilitatorClient({ url: facilitatorUrl });

const resourceServer = new x402ResourceServer(facilitatorClient)
  .register(network, new ExactEvmScheme())
  .registerExtension(bazaarResourceServerExtension);

export type JsonHandler = (request: NextRequest) => Promise<NextResponse>;

/**
 * Parse handler input from GET query params and/or a JSON body (body wins).
 * Leader shape is GET ?address=0x…&chain=base; POST JSON aliases
 * (tokenAddress / contractAddress / address) keep working unchanged.
 */
export async function readJson(
  request: NextRequest,
): Promise<{ body: Record<string, unknown> } | { error: NextResponse }> {
  const body: Record<string, unknown> = {};
  request.nextUrl.searchParams.forEach((value, key) => {
    body[key] = value;
  });
  const hasBody =
    request.method !== "GET" &&
    request.method !== "HEAD" &&
    Number(request.headers.get("content-length") ?? 0) > 0;
  if (hasBody) {
    try {
      const parsed = (await request.json()) as Record<string, unknown>;
      Object.assign(body, parsed);
    } catch {
      return {
        error: NextResponse.json(
          { error: "Body must be JSON" },
          { status: 400 },
        ),
      };
    }
  }
  return { body };
}

/** Failure response that is NEVER charged (402 paywall settles on 2xx only). */
export function fail(message: string): NextResponse {
  return NextResponse.json({ error: message }, { status: 502 });
}

// Bazaar discovery: leaders declare serviceName + search tags in the
// x402 route config; without them the catalog has nothing to match
// buyer queries against. Tags: max 5, each max 32 chars (x402 schema).
const DISCOVERY_TAGS: Record<string, string[]> = {
  "token-verdict": [
    "token safety check",
    "rug check",
    "token verdict",
    "honeypot check",
    "scam token check",
  ],
};

// serviceName cap is 32 printable-ASCII chars (x402 sanitize drops longer
// names silently): "VerdictX Token Safety & Rug Check" is 33 and would be
// dropped, so the deployed name omits the ampersand (31 chars).
const SERVICE_NAMES: Record<string, string> = {
  "token-verdict": "VerdictX Token Safety Rug Check",
};

function routesFor(svc: ServiceDef) {
  const origin = serviceOrigin();
  return {
    [`/api/${svc.slug}`]: {
      // Canonical resource URL WITHOUT query string. Without this, a
      // leader-shaped GET (?address=0x…&chain=base) puts the query into
      // resource.url and the CDP facilitator verify rejects the payload.
      ...(origin.includes("localhost")
        ? {}
        : { resource: `${origin}/api/${svc.slug}` }),
      accepts: {
        scheme: "exact" as const,
        payTo: payTo as `0x${string}`,
        price: priceFor(svc),
        network,
      },
      description: svc.description,
      serviceName: SERVICE_NAMES[svc.slug] ?? "VerdictX",
      tags: DISCOVERY_TAGS[svc.slug] ?? ["token safety"],
      mimeType: "application/json",
      // Declared input is the leader GET shape (?address=&chain=);
      // POST JSON aliases are still accepted by the handler.
      extensions: declareDiscoveryExtension({
        input: svc.inputExample,
        inputSchema: {
          properties: svc.inputSchema,
          required: svc.inputRequired,
        },
        output: { example: svc.outputExample },
      }),
    },
  };
}

/**
 * Turn a plain JSON handler into a paid endpoint for the given service slug.
 * Usage in app/api/<slug>/route.ts:
 *   export const { POST, GET } = paidRoute("my-service", myHandler);
 */
export function paidRoute(slug: string, handler: JsonHandler) {
  const svc = getService(slug);
  // Self-report settled calls to the central payment log (shared payout
  // wallet, so revenue must be attributed per endpoint). Only on 2xx with
  // a payment header present — i.e. a call that will actually settle.
  const loggingHandler: JsonHandler = async (request) => {
    const response = await handler(request);
    const hasPayment =
      request.headers.has("payment-signature") ||
      request.headers.has("x-payment");
    if (payTo && hasPayment && response.status >= 200 && response.status < 300) {
      const fallbackPrice = Number(priceFor(svc).replace(/[^0-9.]/g, "")) || 0;
      await logPayment(request, "verdictx/" + slug, fallbackPrice);
    }
    return response;
  };
  if (!payTo) return { POST: handler, GET: handler };
  const routes = routesFor(svc);
  return {
    POST: withX402(loggingHandler, routes, resourceServer),
    // Leader shape: a paid GET ?address=0x…&chain=base runs the real
    // handler; an unpaid GET returns the same 402 challenge first.
    GET: withX402(loggingHandler, routes, resourceServer),
  };
}

import { NextResponse } from "next/server";
import { BRAND, SERVICES, priceFor, serviceOrigin } from "@/lib/agent-config";

// Machine-readable service description for x402 directories (x402scan
// reads /openapi.json first). Generated from lib/agent-config.ts.
export async function GET() {
  const origin = serviceOrigin();
  const paths: Record<string, unknown> = {};
  for (const svc of SERVICES) {
    const amount = priceFor(svc).replace(/^\$/, "");
    paths[`/api/${svc.slug}`] = {
      post: {
        operationId: svc.slug.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase()),
        summary: svc.name,
        description: svc.description,
        security: [{ x402: [] }],
        "x-payment-info": {
          protocols: ["x402"],
          price: { mode: "fixed", currency: "USD", amount },
        },
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: svc.inputSchema,
                required: svc.inputRequired,
              },
              example: svc.inputExample,
            },
          },
        },
        responses: {
          "200": { description: "Successful result. Payment settles only on this response." },
          "402": {
            description:
              "Payment required. The response carries an x402 v2 payment challenge in the Payment-Required header: pay in USDC on Base and retry the POST with the payment payload. No API key or account is needed.",
          },
          "502": { description: "The call failed upstream. Failed calls are never charged." },
        },
      },
    };
  }
  return NextResponse.json({
    openapi: "3.1.0",
    info: {
      title: BRAND.name,
      version: "1.0.0",
      description: BRAND.tagline,
      contact: { name: BRAND.name, url: `${origin}/` },
    },
    servers: [{ url: origin }],
    paths,
    components: {
      securitySchemes: {
        x402: {
          type: "apiKey",
          in: "header",
          name: "PAYMENT-SIGNATURE",
          description:
            "x402 v2 payment payload. Call unpaid first to receive the 402 challenge, sign the USDC payment on Base, then retry with this header.",
        },
      },
    },
  });
}

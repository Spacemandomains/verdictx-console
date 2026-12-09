import { NextResponse } from "next/server";
import { BRAND, SERVICES, priceFor, serviceOrigin } from "@/lib/agent-config";

// A2A agent card (/.well-known/agent-card.json) — how A2A-aware agents
// discover what this agent can do before calling it. Generated from
// lib/agent-config.ts.
export async function GET() {
  const origin = serviceOrigin();
  return NextResponse.json({
    name: BRAND.name,
    description: BRAND.tagline,
    url: `${origin}/`,
    provider: { organization: BRAND.name, url: `${origin}/` },
    version: "1.0.0",
    documentationUrl: `${origin}/agents.md`,
    capabilities: {
      streaming: false,
      pushNotifications: false,
      stateTransitionHistory: false,
    },
    defaultInputModes: ["application/json"],
    defaultOutputModes: ["application/json"],
    securitySchemes: {
      x402: {
        type: "apiKey",
        in: "header",
        name: "PAYMENT-SIGNATURE",
        description:
          "x402 v2 payment payload (USDC on Base, network eip155:8453). Call unpaid first to receive the 402 challenge in the PAYMENT-REQUIRED header.",
      },
    },
    security: [{ x402: [] }],
    skills: SERVICES.map((svc) => ({
      id: svc.slug,
      name: svc.name,
      description: `${svc.description} Price: ${priceFor(svc)} per call, paid in USDC on Base via x402. Endpoint: POST ${origin}/api/${svc.slug}`,
      tags: ["x402", "crypto", "token-verdict", "paid-api"],
      inputModes: ["application/json"],
      outputModes: ["application/json"],
      examples: [JSON.stringify(svc.inputExample)],
    })),
  });
}

import { paidRoute } from "@/lib/x402";
import { tokenVerdictHandler } from "@/lib/services/token-verdict";

// Paid endpoint: POST /api/token-verdict — $0.02 USDC on Base via x402.
export const { POST, GET } = paidRoute("token-verdict", tokenVerdictHandler);
export const maxDuration = 60;

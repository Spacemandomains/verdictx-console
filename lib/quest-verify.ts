// ============================================================================
// QUEST PAYMENT VERIFICATION — pure receipt checking, no client trust.
//
// A quest step is proven by an on-chain USDC Transfer on Base:
//   from = claiming wallet, to = PAY_TO, amount = exact step price,
//   block time inside the quest's current period (America/Chicago).
// This module is import-free so it can be unit-tested standalone.
// ============================================================================

export const PAY_TO = "0xea8B7221507d1A0549e1ab96000a54401A7fDaC1";
export const USDC_BASE = "0x833589fCD6eDb6e08f4c7C32D4f71b54bdA02913";
export const BASE_RPC = "https://mainnet.base.org";

// keccak256("Transfer(address,address,uint256)")
export const TRANSFER_TOPIC =
  "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";

export interface ReceiptLog {
  address: string;
  topics: string[];
  data: string;
}
export interface Receipt {
  status?: string;
  logs?: ReceiptLog[];
}

export type StepCheck =
  | { ok: true; amountMicro: number; blockTime: string }
  | { ok: false; reason: string };

function topicAddress(topic: string): string {
  return ("0x" + topic.slice(-40)).toLowerCase();
}

/**
 * Check one settlement receipt against a quest step's expectations.
 * blockTimeSec is the block's unix timestamp (from eth_getBlockByNumber).
 */
export function checkReceipt(
  receipt: Receipt | null,
  blockTimeSec: number | null,
  expect: {
    wallet: string;
    amountMicro: number;
    periodStartMs: number;
    periodEndMs: number;
  },
): StepCheck {
  if (!receipt) return { ok: false, reason: "transaction not found on Base" };
  if (receipt.status !== "0x1")
    return { ok: false, reason: "transaction failed on-chain (status != 1)" };
  if (blockTimeSec === null || !Number.isFinite(blockTimeSec))
    return { ok: false, reason: "could not read block timestamp" };

  const blockMs = blockTimeSec * 1000;
  if (blockMs < expect.periodStartMs || blockMs >= expect.periodEndMs)
    return {
      ok: false,
      reason: `payment settled ${new Date(blockMs).toISOString()}, outside the current quest period (${new Date(expect.periodStartMs).toISOString()} to ${new Date(expect.periodEndMs).toISOString()})`,
    };

  const wallet = expect.wallet.toLowerCase();
  const transfers = (receipt.logs ?? []).filter(
    (l) =>
      l.address?.toLowerCase() === USDC_BASE.toLowerCase() &&
      l.topics?.[0]?.toLowerCase() === TRANSFER_TOPIC &&
      l.topics.length >= 3,
  );
  if (!transfers.length)
    return { ok: false, reason: "no USDC Transfer log in this transaction" };

  const toPayTo = transfers.filter(
    (l) => topicAddress(l.topics[2]) === PAY_TO.toLowerCase(),
  );
  if (!toPayTo.length)
    return {
      ok: false,
      reason: `USDC was not sent to the quest payTo address ${PAY_TO}`,
    };

  const fromWallet = toPayTo.filter(
    (l) => topicAddress(l.topics[1]) === wallet,
  );
  if (!fromWallet.length)
    return {
      ok: false,
      reason: "USDC sender does not match the claiming wallet",
    };

  for (const log of fromWallet) {
    const amount = Number(BigInt(log.data));
    if (amount === expect.amountMicro)
      return {
        ok: true,
        amountMicro: amount,
        blockTime: new Date(blockMs).toISOString(),
      };
  }
  const seen = fromWallet.map((l) => Number(BigInt(l.data)) / 1e6);
  return {
    ok: false,
    reason: `amount mismatch: expected $${(expect.amountMicro / 1e6).toFixed(3)} USDC, transaction sent $${seen.join(", $")}`,
  };
}

/** Fetch receipt + block timestamp from Base public RPC and check it. */
export async function verifyStepTx(
  txHash: string,
  expect: {
    wallet: string;
    amountMicro: number;
    periodStartMs: number;
    periodEndMs: number;
  },
  rpcUrl: string = process.env.BASE_RPC_URL ?? BASE_RPC,
): Promise<StepCheck> {
  const rpc = async (method: string, params: unknown[]) => {
    // Retry with backoff, then fall back to other public Base RPCs —
    // mainnet.base.org throttles bursts (Dec 17 2026 Dollar Run claim).
    const urls = [
      rpcUrl,
      "https://base-rpc.publicnode.com",
      "https://base.drpc.org",
    ].filter((u, i, a) => a.indexOf(u) === i);
    let lastErr: Error = new Error("Base RPC error");
    for (const url of urls) {
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const res = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
          });
          if (!res.ok) throw new Error(`Base RPC HTTP ${res.status}`);
          const json = (await res.json()) as {
            result?: unknown;
            error?: { message?: string };
          };
          if (json.error) throw new Error(json.error.message ?? "Base RPC error");
          return json.result;
        } catch (err) {
          lastErr = err instanceof Error ? err : new Error("Base RPC error");
          await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
        }
      }
    }
    throw lastErr;
  };

  let receipt: (Receipt & { blockNumber?: string }) | null;
  try {
    receipt = (await rpc("eth_getTransactionReceipt", [txHash])) as
      | (Receipt & { blockNumber?: string })
      | null;
  } catch (err) {
    return {
      ok: false,
      reason: `could not verify on Base right now (${err instanceof Error ? err.message : "RPC error"}) — retry the claim, do not pay again`,
    };
  }
  if (!receipt) return checkReceipt(null, null, expect);

  let blockTimeSec: number | null = null;
  try {
    const block = (await rpc("eth_getBlockByNumber", [
      receipt.blockNumber,
      false,
    ])) as { timestamp?: string } | null;
    if (block?.timestamp) blockTimeSec = Number(BigInt(block.timestamp));
  } catch {
    blockTimeSec = null;
  }
  return checkReceipt(receipt, blockTimeSec, expect);
}

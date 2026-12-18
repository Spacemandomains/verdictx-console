export const dynamic = "force-dynamic";

// /quests/terms — plain-language rewards rules.
export default function QuestTermsPage() {
  const h2 = { marginTop: 36 } as const;
  return (
    <main style={{ maxWidth: 760, margin: "0 auto", padding: "64px 24px 96px", lineHeight: 1.6 }}>
      <h1 style={{ fontSize: 40, margin: "0 0 8px" }}>VerdictX Quests — rewards terms</h1>
      <p style={{ color: "#6b7280" }}>
        Plain-language rules for quest points, badges, weekly prizes and the
        pool. Effective December 17, 2026.
      </p>

      <h2 style={h2}>Who can earn</h2>
      <p>
        Any outside wallet that completes a quest by paying its steps over
        x402 and claiming with the settlement tx hashes. House wallets
        (wallets operated by VerdictX) may claim for testing but are excluded
        from the board, founding spots, referrals, prizes and the pool.
        Points themselves have no cash value, are not cash-redeemable, and
        there is no token. Weekly prizes and the pool below are separate
        published rewards.
      </p>

      <h2 style={h2}>Founding Questers</h2>
      <p>
        The first 25 distinct outside wallets to complete any quest receive a
        permanent numbered Founding Quester badge, assigned in
        first-completion order. One spot per wallet. The badge is recognition
        only and carries no cash value.
      </p>

      <h2 style={h2}>Streaks</h2>
      <p>
        A streak counts consecutive America/Chicago calendar days with at
        least one completed quest. When a claim lands on day 7 or later of a
        streak, that quest&apos;s points are multiplied by 1.1 (rounded). The
        multiplier applies only while the streak holds and only to outside
        wallets. Bonus points are not multiplied.
      </p>

      <h2 style={h2}>Referrals</h2>
      <p>
        A first-time outside quester may include a referrerWallet in their
        first claim. On that first completion, both wallets receive 250 bonus
        points, once per referred wallet, ever. Self-referral pays nothing.
        House wallets neither earn nor receive referral points. The referrer
        must already have completed at least one quest as an outside wallet.
      </p>

      <h2 style={h2}>Weekly prizes</h2>
      <p>
        The weekly board runs Monday to Sunday, America/Chicago, ranked by
        points earned that week. After the week closes: #1 receives a free
        FirstCall job ($0.25 value) and a free Deep Report ($0.50 value);
        #2 and #3 receive a free Deep Report; the top 10 are featured.
        Prizes are issued as one-time codes to the winning wallets. Codes
        have no cash value, are not transferable for cash, and may expire if
        unredeemed after 90 days.
      </p>

      <h2 style={h2}>The pool</h2>
      <p>
        10% of outside quest revenue accrues to a USDC pool. House activity
        contributes nothing. Partner Quest slot fees may top up the pool.
        The accrued balance is displayed on the quests page and in the
        catalog API.
      </p>
      <p>
        Payouts are manual and approved before any money moves — there is no
        automated payout. The first payout happens when the accrued balance
        clears $10. A payout is split pro-rata by points multiplied by
        distinct quest days in the payout week, and no wallet can receive
        more than just below what it spent on quests that week, so farming
        cannot profit. Rankings are deterministic and skill-based; there is
        no element of chance and no drawing.
      </p>

      <h2 style={h2}>Anti-farming</h2>
      <p>
        One completion per wallet per quest per period. Every settlement tx
        hash can be used once, ever, across all quests. Wash activity,
        Sybil wallet farming, self-dealing and any attempt to manufacture
        points or pool share may be disqualified, and points, badges, prizes
        or pool share obtained that way may be removed or withheld.
      </p>

      <h2 style={h2}>General</h2>
      <p>
        Winners are responsible for any taxes on prizes or pool payouts.
        Void where prohibited. VerdictX may change or end the rewards
        program, quest definitions, point values or these terms at any time;
        changes apply going forward and will be reflected on this page.
        Nothing here is financial advice.
      </p>

      <footer
        style={{
          marginTop: 56,
          paddingTop: 20,
          borderTop: "2px solid #e5e7eb",
          fontSize: 14,
          color: "#6b7280",
        }}
      >
        Sponsored by{" "}
        <a href="https://backtothedomain.store/">Back to the Domain</a> —{" "}
        <a href="https://backtothedomain.store/">backtothedomain.store</a>
      </footer>
    </main>
  );
}

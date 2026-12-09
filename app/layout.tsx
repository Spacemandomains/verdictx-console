import type { ReactNode } from "react";
import { BRAND } from "@/lib/agent-config";

export const metadata = {
  title: `${BRAND.name} — pay-per-call token verdicts for AI agents`,
  description: BRAND.tagline,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          fontFamily:
            "system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif",
          background: "#fffaf3",
          color: "#1f2937",
        }}
      >
        {children}
      </body>
    </html>
  );
}

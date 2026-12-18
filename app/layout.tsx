import type { ReactNode } from "react";
import { BRAND } from "@/lib/agent-config";

const SITE_URL = "https://verdictxconsole.vercel.app";
const TITLE = `${BRAND.name} — pay-per-call token verdicts for AI agents`;

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: TITLE,
  description: BRAND.tagline,
  openGraph: {
    title: TITLE,
    description: BRAND.tagline,
    url: SITE_URL,
    siteName: BRAND.name,
    type: "website",
    images: [{ url: `${SITE_URL}/og-image.png?v=2`, width: 1200, height: 630, alt: TITLE }],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: BRAND.tagline,
    images: [`${SITE_URL}/og-image.png?v=2`],
  },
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

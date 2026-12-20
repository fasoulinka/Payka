import type { Metadata, Viewport } from "next";
import "./globals.css";
import { APP_NAME, TAGLINE } from "@/lib/config";

export const metadata: Metadata = {
  title: { default: `${APP_NAME}: split the bill`, template: `%s · ${APP_NAME}` },
  description: `${TAGLINE} Snap a receipt, say who had what, send one link. No account.`,
  manifest: "/manifest.webmanifest",
  icons: { icon: [{ url: "/icon.svg", type: "image/svg+xml" }], apple: "/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: APP_NAME, statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#c6ff4d",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

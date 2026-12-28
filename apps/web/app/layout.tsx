import type { Metadata, Viewport } from "next";
import { DM_Sans, Inter } from "next/font/google";
import "./globals.css";
import "./v7.css";
import "./proto.css";
import "./proto-bridge.css";

// Self-hosted via next/font: no third-party request, no layout shift, no leaking the referrer to Google.
const display = DM_Sans({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--font-display", display: "swap" });
const body = Inter({ subsets: ["latin"], variable: "--font-body", display: "swap" });

export const metadata: Metadata = {
  title: "Velaq — Run your business. Run your life. One platform.",
  description:
    "Velaq is one platform in three parts: your personal money and work, your organisation's operations, and the marketplace between them.",
  applicationName: "Velaq",
  appleWebApp: { capable: true, title: "Velaq", statusBarStyle: "default" },
  icons: {
    icon: [{ url: "/icons/favicon-48.png", sizes: "48x48", type: "image/png" }, { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F5F8FC" },
    { media: "(prefers-color-scheme: dark)", color: "#061A33" },
  ],
  viewportFit: "cover",
};

/**
 * Runs before the page paints: marks that JavaScript works and applies the saved theme (shared
 * with the website), or the device's, without a flash.
 */
const boot = `(function(){var d=document.documentElement;d.classList.add('js');try{var t=localStorage.getItem('velaq-theme');if(t!=='light'&&t!=='dark'){t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}d.dataset.theme=t}catch(e){d.dataset.theme='light'}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${display.variable} ${body.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: boot }} />
      </head>
      <body>{children}</body>
    </html>
  );
}

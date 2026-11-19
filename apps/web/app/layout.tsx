import type { Metadata, Viewport } from "next";
import "@fontsource-variable/montserrat";
import "./globals.css";

export const metadata: Metadata = {
  title: "Velaq — One Platform. Every Business Function.",
  description:
    "Velaq runs your organisation's people, money, operations and customers on one platform, and gives every professional a workspace of their own.",
  applicationName: "Velaq",
  appleWebApp: { capable: true, title: "Velaq", statusBarStyle: "default" },
  icons: {
    icon: [{ url: "/icons/favicon-48.png", sizes: "48x48", type: "image/png" }, { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F4F7FC" },
    { media: "(prefers-color-scheme: dark)", color: "#0A274B" },
  ],
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Marks that JavaScript runs, so scroll-in animations only hide content when they can reveal it.
            If the app's scripts haven't started the animations within 2.5 seconds (slow network, blocked
            scripts, older or in-app browsers), the mark is removed and everything shows plainly. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "var d=document.documentElement;d.classList.add('js');setTimeout(function(){if(!d.classList.contains('revealing'))d.classList.remove('js')},2500)",
          }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}

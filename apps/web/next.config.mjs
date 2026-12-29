/** @type {import('next').NextConfig} */

// Security headers for every HTML response. Images, scripts and styles are kept to self plus the
// Google Fonts hosts that next/font falls back to. The marketing site at / is static markup.
// In development Next.js's Fast Refresh runtime calls `new Function(...)` and React DevTools uses
// `eval`, so 'unsafe-eval' is permitted for dev only; production keeps the strict policy.
const IS_DEV = process.env.NODE_ENV !== "production";
const SCRIPT_SRC = IS_DEV
  ? "script-src 'self' 'unsafe-inline' 'unsafe-eval'"
  : "script-src 'self' 'unsafe-inline'";
const SECURITY_HEADERS = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      SCRIPT_SRC,
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com data:",
      "img-src 'self' data: blob:",
      "connect-src 'self'",
      "frame-ancestors 'none'",
      "form-action 'self'",
      "base-uri 'self'",
      "object-src 'none'",
    ].join("; "),
  },
];

const nextConfig = {
  transpilePackages: ["@velaq/contracts"],
  poweredByHeader: false,
  reactStrictMode: true,
  // Next.js's development button sits bottom-left by default, on top of the menu's account card.
  devIndicators: { position: "bottom-right" },
  images: {
    formats: ["image/avif", "image/webp"],
  },
  async headers() {
    return [
      { source: "/:path*", headers: SECURITY_HEADERS },
      // The service worker is always fetched fresh, so an update reaches phones on their next visit.
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }, { key: "Content-Type", value: "application/javascript; charset=utf-8" }] },
    ];
  },
  // The public website is the approved Velaq design, served as one page.
  async rewrites() {
    return { beforeFiles: [{ source: "/", destination: "/site.html" }] };
  },
  // Keeps older bookmarks and share links working after the slug cleanup.
  async redirects() {
    return [
      { source: "/app/invoicing-payment-links", destination: "/app/invoicing", permanent: true },
      { source: "/app/invoicing-payment-links/:rest*", destination: "/app/invoicing/:rest*", permanent: true },
      { source: "/app/income-expense-tracking", destination: "/app/income-expense", permanent: true },
      { source: "/app/income-expense-tracking/:rest*", destination: "/app/income-expense/:rest*", permanent: true },
      { source: "/app/savings-goals", destination: "/app/goals", permanent: true },
      { source: "/app/savings-goals/:rest*", destination: "/app/goals/:rest*", permanent: true },
      { source: "/app/professional-profile", destination: "/app/profile", permanent: true },
      { source: "/app/professional-profile/:rest*", destination: "/app/profile/:rest*", permanent: true },
      { source: "/app/document-vault", destination: "/app/vault", permanent: true },
      { source: "/app/document-vault/:rest*", destination: "/app/vault/:rest*", permanent: true },
      { source: "/app/freelance-income-records", destination: "/app/freelance-income", permanent: true },
      { source: "/app/freelance-income-records/:rest*", destination: "/app/freelance-income/:rest*", permanent: true },
    ];
  },
};
export default nextConfig;

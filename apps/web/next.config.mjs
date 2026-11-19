/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ["@velaq/contracts"],
  poweredByHeader: false,
  // Next.js's development button sits bottom-left by default, on top of the menu's account card.
  devIndicators: { position: "bottom-right" },
  // The service worker is always fetched fresh, so an update reaches phones on their next visit.
  async headers() {
    return [{ source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }, { key: "Content-Type", value: "application/javascript; charset=utf-8" }] }];
  },
};
export default nextConfig;

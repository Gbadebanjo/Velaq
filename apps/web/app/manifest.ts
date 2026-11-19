import type { MetadataRoute } from "next";

/** Lets phones install Velaq to the home screen as an app of its own. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Velaq",
    short_name: "Velaq",
    description: "Your money, work and documents in one private place.",
    id: "/app",
    start_url: "/app",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#F4F7FC",
    theme_color: "#0A274B",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Add a task", url: "/app/tasks", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Income & Expense", url: "/app/income-expense-tracking", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "New invoice", url: "/app/invoicing-payment-links/new", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}

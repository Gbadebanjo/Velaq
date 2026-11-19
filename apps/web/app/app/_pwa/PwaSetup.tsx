"use client";

import { useEffect } from "react";

/** The install offer some browsers make, kept until the page asks for it (see InstallCard). */
export interface InstallPrompt extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}
declare global {
  interface Window {
    velaqInstall?: InstallPrompt | null;
  }
}

/** Registers the service worker (notifications and the offline page) and catches the install offer. */
export function PwaSetup() {
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => undefined);
    const keep = (e: Event) => {
      e.preventDefault();
      window.velaqInstall = e as InstallPrompt;
      window.dispatchEvent(new Event("velaq-install-ready"));
    };
    const installed = () => {
      window.velaqInstall = null;
      window.dispatchEvent(new Event("velaq-install-ready"));
    };
    window.addEventListener("beforeinstallprompt", keep);
    window.addEventListener("appinstalled", installed);
    return () => {
      window.removeEventListener("beforeinstallprompt", keep);
      window.removeEventListener("appinstalled", installed);
    };
  }, []);
  return null;
}

export const isStandalone = () =>
  typeof window !== "undefined" && (window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
export const isIos = () => typeof navigator !== "undefined" && /iphone|ipad|ipod/i.test(navigator.userAgent) && !/crios|fxios/i.test(navigator.userAgent);
export const pushSupported = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

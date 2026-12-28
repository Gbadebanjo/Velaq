"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { isIos, isStandalone } from "./PwaSetup";

const KEY = "velaq-install-hidden";

/** "Get the Velaq app": the browser's install button where there is one, or how to on iPhone. */
export function InstallCard() {
  const [mode, setMode] = useState<"hidden" | "prompt" | "ios">("hidden");
  const [steps, setSteps] = useState(false);

  useEffect(() => {
    const decide = () => {
      let hidden = false;
      try {
        hidden = localStorage.getItem(KEY) === "1";
      } catch {
        /* storage blocked: show the card */
      }
      if (hidden || isStandalone()) return setMode("hidden");
      if (window.velaqInstall) return setMode("prompt");
      setMode(isIos() ? "ios" : "hidden");
    };
    decide();
    window.addEventListener("velaq-install-ready", decide);
    return () => window.removeEventListener("velaq-install-ready", decide);
  }, []);

  const hide = () => {
    try {
      localStorage.setItem(KEY, "1");
    } catch {
      /* not remembered; hidden for now */
    }
    setMode("hidden");
  };
  const install = async () => {
    const p = window.velaqInstall;
    if (!p) return;
    await p.prompt();
    const choice = await p.userChoice.catch(() => ({ outcome: "dismissed" as const }));
    window.velaqInstall = null;
    if (choice.outcome === "accepted") setMode("hidden");
  };

  if (mode === "hidden") return null;
  return (
    <section className="install-card" aria-labelledby="install-h">
      <Image src="/icons/icon-192.png" alt="" className="install-icon" width={52} height={52} unoptimized />
      <div className="install-main">
        <h2 id="install-h">Get the Velaq app</h2>
        <p>Open Velaq from your home screen, full screen, with morning reminders. Free, and no app store needed.</p>
        {mode === "ios" && steps ? (
          <ol className="install-steps">
            <li>Tap <strong>Share</strong> <span aria-hidden="true">(the square with an arrow)</span> at the bottom of Safari.</li>
            <li>Choose <strong>Add to Home Screen</strong>, then <strong>Add</strong>.</li>
            <li>Open Velaq from your home screen and turn on reminders in <Link href="/app/account#reminders">Account</Link>.</li>
          </ol>
        ) : null}
        <div className="install-actions">
          {mode === "prompt" ? <button type="button" className="btn primary sm" onClick={install}>Install</button> : null}
          {mode === "ios" && !steps ? <button type="button" className="btn primary sm" onClick={() => setSteps(true)}>Show me how</button> : null}
          <button type="button" className="text-btn" onClick={hide}>Not now</button>
        </div>
      </div>
    </section>
  );
}

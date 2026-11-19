"use client";

import { useEffect, useState, useTransition } from "react";
import { type ReminderSettings, notifyCall } from "./actions";
import { isIos, isStandalone, pushSupported } from "./PwaSetup";

const keyBytes = (b64: string) => {
  const s = atob(b64.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((b64.length + 3) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};
const deviceName = () => {
  const ua = navigator.userAgent;
  const os = /android/i.test(ua) ? "Android" : /iphone|ipad/i.test(ua) ? "iPhone" : /windows/i.test(ua) ? "Windows" : /mac/i.test(ua) ? "Mac" : "this device";
  const app = /edg\//i.test(ua) ? "Edge" : /chrome|crios/i.test(ua) ? "Chrome" : /firefox|fxios/i.test(ua) ? "Firefox" : /safari/i.test(ua) ? "Safari" : "a browser";
  return `${app} on ${os}`;
};

/** Account → Reminders: phone notifications on this device, and the morning email. */
export function RemindersPanel({ initial }: { initial: ReminderSettings | null }) {
  const [s, setS] = useState(initial);
  const [here, setHere] = useState<"checking" | "on" | "off" | "blocked" | "ios-install" | "unsupported">("checking");
  const [message, setMessage] = useState("");
  const [note, setNote] = useState("");
  const [busy, start] = useTransition();

  useEffect(() => {
    (async () => {
      if (!pushSupported()) return setHere(isIos() && !isStandalone() ? "ios-install" : "unsupported");
      if (Notification.permission === "denied") return setHere("blocked");
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      setHere(sub ? "on" : "off");
    })().catch(() => setHere("unsupported"));
  }, []);

  const turnOn = () =>
    start(async () => {
      setMessage("");
      setNote("");
      if (!s) return setMessage("Reminders couldn't be loaded. Refresh the page.");
      const permission = await Notification.requestPermission();
      if (permission !== "granted") return setHere(permission === "denied" ? "blocked" : "off");
      try {
        const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register("/sw.js"));
        await navigator.serviceWorker.ready;
        const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(s.vapidPublicKey) }));
        const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
        const r = await notifyCall("POST", "/v1/notifications/devices", { endpoint: json.endpoint, keys: json.keys, device: deviceName() });
        if (r.message) return setMessage(r.message);
        if (!r.ok!.pushDigest) {
          const r2 = await notifyCall("PUT", "/v1/notifications", { pushDigest: true });
          if (r2.ok) return (setS(r2.ok), setHere("on"));
        }
        setS(r.ok!);
        setHere("on");
        setNote("Done. Your first summary arrives tomorrow morning.");
      } catch {
        setMessage("This browser couldn't turn on notifications. Try again, or use Chrome.");
      }
    });

  const turnOff = () =>
    start(async () => {
      setMessage("");
      setNote("");
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await notifyCall("DELETE", "/v1/notifications/devices", { endpoint: sub.endpoint });
        await sub.unsubscribe().catch(() => undefined);
      }
      const r = await notifyCall("GET", "/v1/notifications");
      if (r.ok) setS(r.ok);
      setHere("off");
    });

  const test = () =>
    start(async () => {
      setMessage("");
      setNote("");
      const r = await notifyCall<{ sent: number }>("POST", "/v1/notifications/test");
      if (r.message) return setMessage(r.message);
      setNote("Sent. It should appear in a few seconds.");
    });

  // The switch moves straight away and moves back if saving fails.
  const email = (on: boolean) => {
    const before = s;
    if (s) setS({ ...s, emailDigest: on });
    start(async () => {
      setMessage("");
      const r = await notifyCall("PUT", "/v1/notifications", { emailDigest: on });
      if (r.message) {
        setS(before);
        return setMessage(r.message);
      }
      setS(r.ok!);
    });
  };

  return (
    <section className="panel" id="reminders" aria-labelledby="reminders-h">
      <h2 id="reminders-h">Reminders</h2>
      <p className="muted">Each morning around 7am: tasks due, today&apos;s events, documents about to expire and unpaid invoices. Nothing is sent on a quiet day.</p>

      <div className="remind-row">
        <div>
          <p className="remind-title">Phone notifications on this device</p>
          <p className="muted small">
            {here === "on" ? `On.${s && s.devices > 1 ? ` Also on ${s.devices - 1} other ${s.devices === 2 ? "device" : "devices"}.` : ""}`
              : here === "blocked" ? "Notifications are blocked for Velaq. Allow them in your browser's site settings, then come back."
              : here === "ios-install" ? "On iPhone, add Velaq to your Home Screen first (Share, then Add to Home Screen), open it from there, and turn this on."
              : here === "unsupported" ? "This browser can't show notifications. Try Chrome, or use the morning email."
              : here === "checking" ? "Checking…"
              : s && s.devices ? `Off here. On for ${s.devices} other ${s.devices === 1 ? "device" : "devices"}.` : "Off."}
          </p>
        </div>
        {here === "on" || here === "off" ? (
          <label className="cal-switch">
            <input type="checkbox" role="switch" checked={here === "on"} disabled={busy} onChange={(e) => (e.target.checked ? turnOn() : turnOff())} aria-label="Phone notifications on this device" />
          </label>
        ) : null}
      </div>
      {here === "on" ? <button type="button" className="text-btn remind-test" disabled={busy} onClick={test}>Send a test notification</button> : null}

      <div className="remind-row">
        <div>
          <p className="remind-title">Morning email</p>
          <p className="muted small">The same summary, to your email address.</p>
        </div>
        <label className="cal-switch">
          <input type="checkbox" role="switch" checked={!!s?.emailDigest} disabled={!s} onChange={(e) => email(e.target.checked)} aria-label="Morning email" />
        </label>
      </div>
      <p role="status" className="remind-note">{note}</p>
      {message ? <p className="form-error" role="alert">{message}</p> : null}
    </section>
  );
}

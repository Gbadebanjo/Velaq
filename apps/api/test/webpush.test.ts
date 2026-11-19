import { createDecipheriv, createECDH, createHmac, createPublicKey, verify } from "node:crypto";
import { describe, expect, it } from "vitest";
import { encrypt, vapidHeader, vapidKeys } from "../src/notifications/webpush.js";

const hmac = (k: Buffer, d: Buffer) => createHmac("sha256", k).update(d).digest();

describe("Web Push", () => {
  // RFC 8291 Appendix A: the worked example.
  it("matches the standard's worked example exactly", () => {
    const out = encrypt(Buffer.from("When I grow up, I want to be a watermelon"), "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4", "BTBZMqHH6r4Tts7J_aSIgg", {
      senderPrivate: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw",
      salt: "DGv6ra1nlYgDCS1FRnbzlw",
    });
    expect(out.toString("base64url")).toBe("DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN");
  });

  it("can be opened by the browser it was encrypted for", () => {
    const ua = createECDH("prime256v1");
    ua.generateKeys();
    const auth = Buffer.from("0123456789abcdef");
    const msg = JSON.stringify({ title: "Good morning", body: "2 tasks due today" });
    const out = encrypt(Buffer.from(msg), ua.getPublicKey().toString("base64url"), auth.toString("base64url"));
    // Decrypt as a browser would.
    const salt = out.subarray(0, 16);
    const idlen = out[20]!;
    const asPublic = out.subarray(21, 21 + idlen);
    const ct = out.subarray(21 + idlen);
    const shared = ua.computeSecret(asPublic);
    const ikm = hmac(hmac(auth, shared), Buffer.concat([Buffer.from("WebPush: info\0"), ua.getPublicKey(), asPublic, Buffer.from([1])]));
    const prk = hmac(salt, ikm);
    const cek = hmac(prk, Buffer.from("Content-Encoding: aes128gcm\0\x01", "latin1")).subarray(0, 16);
    const nonce = hmac(prk, Buffer.from("Content-Encoding: nonce\0\x01", "latin1")).subarray(0, 12);
    const d = createDecipheriv("aes-128-gcm", cek, nonce);
    d.setAuthTag(ct.subarray(ct.length - 16));
    const plain = Buffer.concat([d.update(ct.subarray(0, ct.length - 16)), d.final()]);
    expect(plain.subarray(0, -1).toString()).toBe(msg);
    expect(plain.at(-1)).toBe(2);
  });

  it("signs a VAPID token the push service can check, with a stable key from AUTH_SECRET", () => {
    const keys = vapidKeys({ AUTH_SECRET: "test-secret" } as NodeJS.ProcessEnv);
    expect(vapidKeys({ AUTH_SECRET: "test-secret" } as NodeJS.ProcessEnv)).toEqual(keys);
    expect(vapidKeys({ AUTH_SECRET: "other" } as NodeJS.ProcessEnv).publicKey).not.toBe(keys.publicKey);
    expect(Buffer.from(keys.publicKey, "base64url")).toHaveLength(65);
    const h = vapidHeader("https://fcm.googleapis.com/fcm/send/abc", keys, "mailto:hello@example.com", Date.parse("2026-11-19T06:00:00Z"));
    const [, t, k] = /^vapid t=([^,]+), k=(.+)$/.exec(h)!;
    expect(k).toBe(keys.publicKey);
    const [head, body, sig] = t!.split(".");
    expect(JSON.parse(Buffer.from(body!, "base64url").toString())).toEqual({ aud: "https://fcm.googleapis.com", exp: Date.parse("2026-11-19T18:00:00Z") / 1000, sub: "mailto:hello@example.com" });
    const pub = Buffer.from(keys.publicKey, "base64url");
    const key = createPublicKey({ format: "jwk", key: { kty: "EC", crv: "P-256", x: pub.subarray(1, 33).toString("base64url"), y: pub.subarray(33).toString("base64url") } });
    expect(verify("sha256", Buffer.from(`${head}.${body}`), { key, dsaEncoding: "ieee-p1363" }, Buffer.from(sig!, "base64url"))).toBe(true);
    expect(() => vapidKeys({ NODE_ENV: "production" } as NodeJS.ProcessEnv)).toThrow(/required in production/);
  });
});

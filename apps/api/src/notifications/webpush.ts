/**
 * Web Push without a library: the message is encrypted for the browser (RFC 8291, aes128gcm) and the
 * request carries a VAPID signature (RFC 8292) proving it comes from Velaq.
 *
 * The VAPID key pair comes from VAPID_PRIVATE_KEY, or is derived from AUTH_SECRET when that isn't set,
 * so phone notifications need no extra setting. It must stay the same, or devices must turn
 * notifications on again.
 */
import { createCipheriv, createECDH, createHmac, createPrivateKey, hkdfSync, randomBytes, sign } from "node:crypto";

const b64u = (b: Buffer) => b.toString("base64url");
const fromB64u = (s: string) => Buffer.from(s, "base64url");
const hmac = (key: Buffer, data: Buffer) => createHmac("sha256", key).update(data).digest();

export interface VapidKeys {
  publicKey: string; // base64url, 65-byte uncompressed point: what browsers get as applicationServerKey
  privateKey: string; // base64url, 32-byte scalar
}

export function vapidKeys(env: NodeJS.ProcessEnv = process.env): VapidKeys {
  const ecdh = createECDH("prime256v1");
  if (env.VAPID_PRIVATE_KEY) {
    ecdh.setPrivateKey(fromB64u(env.VAPID_PRIVATE_KEY));
  } else {
    const secret = env.AUTH_SECRET || (env.NODE_ENV === "production" ? "" : "velaq-local-development-only");
    if (!secret) throw new Error("VAPID_PRIVATE_KEY or AUTH_SECRET is required in production");
    // A derived scalar is almost always a valid key; the counter covers the vanishingly rare case it isn't.
    for (let i = 0; ; i++) {
      try {
        ecdh.setPrivateKey(Buffer.from(hkdfSync("sha256", secret, "velaq-vapid", `vapid-key-${i}`, 32)));
        break;
      } catch (e) {
        if (i > 8) throw e;
      }
    }
  }
  return { publicKey: b64u(ecdh.getPublicKey()), privateKey: b64u(ecdh.getPrivateKey()) };
}

/** The "Authorization: vapid t=…, k=…" header for one push service. */
export function vapidHeader(endpoint: string, keys: VapidKeys, subject: string, now = Date.now()): string {
  const pub = fromB64u(keys.publicKey);
  const key = createPrivateKey({
    format: "jwk",
    key: { kty: "EC", crv: "P-256", d: keys.privateKey, x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)) },
  });
  const head = b64u(Buffer.from(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const body = b64u(Buffer.from(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: subject })));
  const sig = sign("sha256", Buffer.from(`${head}.${body}`), { key, dsaEncoding: "ieee-p1363" });
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${keys.publicKey}`;
}

/**
 * Encrypts one message for a browser's subscription (p256dh and auth, both base64url).
 * `fixed` is only for checking against the RFC's worked example.
 */
export function encrypt(payload: Buffer, p256dh: string, auth: string, fixed?: { senderPrivate: string; salt: string }): Buffer {
  const uaPublic = fromB64u(p256dh);
  const authSecret = fromB64u(auth);
  const sender = createECDH("prime256v1");
  if (fixed) sender.setPrivateKey(fromB64u(fixed.senderPrivate));
  else sender.generateKeys();
  const asPublic = sender.getPublicKey();
  const shared = sender.computeSecret(uaPublic);
  const salt = fixed ? fromB64u(fixed.salt) : randomBytes(16);

  // RFC 8291 section 3.4: combine the shared secret with the auth secret, then derive key and nonce.
  const prkKey = hmac(authSecret, shared);
  const ikm = hmac(prkKey, Buffer.concat([Buffer.from("WebPush: info\0"), uaPublic, asPublic, Buffer.from([1])]));
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.concat([Buffer.from("Content-Encoding: aes128gcm\0"), Buffer.from([1])])).subarray(0, 16);
  const nonce = hmac(prk, Buffer.concat([Buffer.from("Content-Encoding: nonce\0"), Buffer.from([1])])).subarray(0, 12);

  // One record: the message, then the 0x02 "last record" delimiter.
  const c = createCipheriv("aes-128-gcm", cek, nonce);
  const body = Buffer.concat([c.update(Buffer.concat([payload, Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const rs = Buffer.alloc(4);
  rs.writeUInt32BE(4096);
  return Buffer.concat([salt, rs, Buffer.from([asPublic.length]), asPublic, body]);
}

export interface PushTarget {
  endpoint: string;
  p256dh: string;
  auth: string;
}
export type PushResult = "sent" | "gone" | "failed";

/** Sends one notification. "gone" means the device unsubscribed and its record should be removed. */
export async function sendPush(target: PushTarget, message: object, keys: VapidKeys, subject: string, fetcher: typeof fetch = fetch): Promise<PushResult> {
  const body = encrypt(Buffer.from(JSON.stringify(message)), target.p256dh, target.auth);
  try {
    const r = await fetcher(target.endpoint, {
      method: "POST",
      headers: {
        authorization: vapidHeader(target.endpoint, keys, subject),
        "content-encoding": "aes128gcm",
        "content-type": "application/octet-stream",
        ttl: String(12 * 3600),
        urgency: "normal",
      },
      body: new Uint8Array(body),
      signal: AbortSignal.timeout(10_000),
    });
    if (r.status === 404 || r.status === 410) return "gone";
    if (!r.ok) {
      console.error(`Push not sent: the push service answered ${r.status}`);
      return "failed";
    }
    return "sent";
  } catch (e) {
    console.error(`Push not sent: ${e instanceof Error ? e.message : String(e)}`);
    return "failed";
  }
}

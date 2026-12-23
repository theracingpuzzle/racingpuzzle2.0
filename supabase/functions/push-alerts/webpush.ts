// Web Push: encrypts a message for one device (RFC 8291) and signs it (RFC 8292).
const enc = new TextEncoder();
const cat = (...a: Uint8Array[]) => {
  const out = new Uint8Array(a.reduce((n, x) => n + x.length, 0));
  let i = 0;
  for (const x of a) { out.set(x, i); i += x.length; }
  return out;
};
export const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
export const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export type Device = { endpoint: string; p256dh: string; auth: string };

export async function newKey(): Promise<string> {
  const k = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]) as CryptoKeyPair;
  const { kty, crv, d, x, y } = await crypto.subtle.exportKey("jwk", k.privateKey);
  return JSON.stringify({ kty, crv, d, x, y });
}
export const publicKey = (key: string) => {
  const { x, y } = JSON.parse(key);
  return b64(cat(new Uint8Array([4]), unb64(x), unb64(y)));
};

async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, bytes: number) {
  const k = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, k, bytes * 8));
}

export async function encrypt(text: string, d: Device): Promise<Uint8Array> {
  const theirs = unb64(d.p256dh);
  const mine = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]) as CryptoKeyPair;
  const minePub = new Uint8Array(await crypto.subtle.exportKey("raw", mine.publicKey));
  const theirKey = await crypto.subtle.importKey("raw", theirs, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: theirKey }, mine.privateKey, 256));
  const ikm = await hkdf(unb64(d.auth), shared, cat(enc.encode("WebPush: info\0"), theirs, minePub), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, cat(enc.encode(text), new Uint8Array([2]))));
  return cat(salt, new Uint8Array([0, 0, 16, 0, minePub.length]), minePub, body); // record size 4096
}

export async function authHeader(endpoint: string, key: string, subject: string, now = Date.now()): Promise<string> {
  const part = (o: unknown) => b64(enc.encode(JSON.stringify(o)));
  const data = part({ typ: "JWT", alg: "ES256" }) + "." + part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: subject });
  const k = await crypto.subtle.importKey("jwk", JSON.parse(key), { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, k, enc.encode(data)));
  return `vapid t=${data}.${b64(sig)}, k=${publicKey(key)}`;
}

// Returns the push service's status: 201 is sent, 404 and 410 mean the device has gone.
export async function send(d: Device, message: unknown, ttl: number, key: string, subject: string): Promise<number> {
  const resp = await fetch(d.endpoint, {
    method: "POST",
    headers: {
      Authorization: await authHeader(d.endpoint, key, subject),
      "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream",
      TTL: String(Math.max(60, Math.round(ttl))), Urgency: "high",
    },
    body: await encrypt(JSON.stringify(message), d),
  });
  await resp.body?.cancel();
  return resp.status;
}

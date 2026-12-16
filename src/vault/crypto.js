// Vault cryptography, shared by the browser and the Node CLI (both expose WebCrypto).
// Key: PBKDF2-SHA256(passphrase, salt, iterations) -> AES-256-GCM.
// Every encrypted file is: 12-byte random IV | ciphertext | 16-byte GCM tag.
const subtle = globalThis.crypto.subtle;
export const KDF_ITERATIONS = 600000;
const enc = new TextEncoder(), dec = new TextDecoder();

export const b64 = {
  to: (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); },
  from: (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)),
};

/** Passphrases are compared case- and spacing-insensitively so they are easy to share aloud. */
export const normalise = (pass) => pass.trim().toLowerCase().replace(/[\s_]+/g, '-').replace(/-+/g, '-');

export async function deriveKeyBytes(passphrase, saltB64, iterations = KDF_ITERATIONS) {
  const base = await subtle.importKey('raw', enc.encode(normalise(passphrase)), 'PBKDF2', false, ['deriveBits']);
  const bits = await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: b64.from(saltB64), iterations }, base, 256);
  return new Uint8Array(bits);
}
export const importKey = (bytes) => subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']);

export async function encrypt(key, data) {
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv }, key, data));
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12); return out;
}
export async function decrypt(key, data) {
  const u8 = data instanceof Uint8Array ? data : new Uint8Array(data);
  return new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: u8.subarray(0, 12) }, key, u8.subarray(12)));
}
export const encryptJson = async (key, obj) => b64.to(await encrypt(key, enc.encode(JSON.stringify(obj))));
export const decryptJson = async (key, s) => JSON.parse(dec.decode(await decrypt(key, b64.from(s))));
export const randomSalt = () => b64.to(globalThis.crypto.getRandomValues(new Uint8Array(16)));

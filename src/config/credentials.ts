// Credentials are loaded exclusively from environment variables.
// Set the following in .env.local (never commit that file):
//   VITE_DEMO_USER_ID
//   VITE_DEMO_USER_EMAIL
//   VITE_DEMO_USER_USERNAME
//   VITE_DEMO_USER_FULLNAME
//   VITE_DEMO_PASSWORD_HASH  — SHA-256 hex of the password

export const DEMO_USER_ID = import.meta.env.VITE_DEMO_USER_ID as string;
export const DEMO_USER_EMAIL = import.meta.env.VITE_DEMO_USER_EMAIL as string;
export const DEMO_USER_USERNAME = import.meta.env.VITE_DEMO_USER_USERNAME as string;
export const DEMO_USER_FULLNAME = import.meta.env.VITE_DEMO_USER_FULLNAME as string;
export const DEMO_PASSWORD_HASH = import.meta.env.VITE_DEMO_PASSWORD_HASH as string;

if (!DEMO_USER_ID || !DEMO_USER_EMAIL || !DEMO_USER_USERNAME || !DEMO_USER_FULLNAME || !DEMO_PASSWORD_HASH) {
  throw new Error("Missing required credential env vars. Check .env.local.");
}

export const DEMO_USER = {
  id: DEMO_USER_ID,
  email: DEMO_USER_EMAIL,
  passwordHash: DEMO_PASSWORD_HASH,
  fullName: DEMO_USER_FULLNAME,
  username: DEMO_USER_USERNAME,
  phone: "",
};

/** Hash a plaintext password with SHA-256 using Web Crypto API */
export async function hashPassword(plain: string): Promise<string> {
  const buf = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(plain)
  );
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** Verify a plaintext password against a stored SHA-256 hex hash */
export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  const computed = await hashPassword(plain);
  const enc = new TextEncoder();
  const key = await crypto.subtle.generateKey(
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const [macA, macB] = await Promise.all([
    crypto.subtle.sign("HMAC", key, enc.encode(computed)),
    crypto.subtle.sign("HMAC", key, enc.encode(hash)),
  ]);
  const a = new Uint8Array(macA);
  const b = new Uint8Array(macB);
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) mismatch |= a[i] ^ b[i];
  return mismatch === 0;
}

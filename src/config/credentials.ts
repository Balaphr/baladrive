// Shared credentials — identical on localhost and Vercel
// NEVER store plaintext passwords. Hash is SHA-256 of "Novaa@2025"
// Generated with: crypto.createHash('sha256').update('Novaa@2025').digest('hex')

export const DEMO_USER_ID = "usr_demo_novaa";
export const DEMO_USER_EMAIL = "admin@novaadrive.com";
export const DEMO_USER_USERNAME = "admin";
export const DEMO_PASSWORD_HASH = "a60161d760df8003f6e10a6cda8b9ea7769f259e9db4e9ced7dcc522fc7e42f4";

export const DEMO_USER = {
  id: DEMO_USER_ID,
  email: DEMO_USER_EMAIL,
  passwordHash: DEMO_PASSWORD_HASH,
  fullName: "Novaa Admin",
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
  return computed === hash;
}

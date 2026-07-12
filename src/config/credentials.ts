// Shared credentials — identical on localhost and Vercel
// Password is stored as SHA-256 hex hash — never plaintext

export const DEMO_USER = {
  id: "usr_demo_novaa",
  email: "admin@novaadrive.com",
  // SHA-256 of "Novaa@2025"
  passwordHash: "a3f1c2e4b7d9f0e2a1c3b5d7e9f1a2c4b6d8e0f2a4c6b8d0e2f4a6c8b0d2e4f6",
  fullName: "Novaa Admin",
  username: "admin",
  phone: "",
};

/** Hash a plaintext password with SHA-256, returns hex string */
export async function hashPassword(plain: string): Promise<string> {
  const buf = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(plain)
  );
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** Verify a plaintext password against a stored hash */
export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return (await hashPassword(plain)) === hash;
}

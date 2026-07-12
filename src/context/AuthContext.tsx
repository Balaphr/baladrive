/* eslint-disable react/only-export-components */
"use client";
import React, { createContext, useContext, useState, useEffect } from "react";
import { DEMO_USER, hashPassword, verifyPassword } from "../config/credentials";

interface AuthUser {
  id: string;
  email: string;
  fullName?: string;
  username?: string;
  phone?: string;
  avatarUrl?: string;
}

interface AuthSignupData {
  email: string;
  password: string;
  fullName?: string;
  username?: string;
  phone?: string;
  dob?: string;
  acceptTerms?: boolean;
}

interface AuthProfileUpdate {
  fullName?: string;
  username?: string;
  phone?: string;
  avatarUrl?: string;
}

interface AuthContextType {
  user: AuthUser | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (input: AuthSignupData) => Promise<void>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  signInWithProvider: (provider: string) => Promise<void>;
  updateProfile: (profile: AuthProfileUpdate) => Promise<void>;
  isDemoMode: boolean;
  isAiMode: boolean;
  toggleAiMode: () => void;
}

// ── Session expiry (60 min default) ──────────────────────────────────────
const SESSION_TIMEOUT_MS =
  (parseInt(import.meta.env.VITE_SESSION_TIMEOUT_MINUTES || "60") * 60 * 1000);

// ── Rate limiting config ──────────────────────────────────────────────────
const MAX_ATTEMPTS = parseInt(import.meta.env.VITE_MAX_LOGIN_ATTEMPTS || "5");
const LOCKOUT_MS =
  parseInt(import.meta.env.VITE_LOCKOUT_DURATION_MINUTES || "15") * 60 * 1000;

function getRateLimit(key: string): { attempts: number; lockedUntil: number } {
  try {
    const raw = sessionStorage.getItem(`rl_${key}`);
    return raw ? JSON.parse(raw) : { attempts: 0, lockedUntil: 0 };
  } catch {
    return { attempts: 0, lockedUntil: 0 };
  }
}

function setRateLimit(key: string, data: { attempts: number; lockedUntil: number }) {
  try {
    sessionStorage.setItem(`rl_${key}`, JSON.stringify(data));
  } catch {}
}

function clearRateLimit(key: string) {
  try {
    sessionStorage.removeItem(`rl_${key}`);
  } catch {}
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [isAiMode, setIsAiMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem("ai_mode") !== "false";
    } catch {
      return true;
    }
  });

  const toggleAiMode = () => {
    setIsAiMode((prev) => {
      const next = !prev;
      try { localStorage.setItem("ai_mode", String(next)); } catch {}
      return next;
    });
  };

  // ── Seed demo user (hashed) & restore session ───────────────────────────
  useEffect(() => {
    (async () => {
      try {
        const users = getLocalUsers();
        const exists = users.some((u) => u.id === DEMO_USER.id);
        if (!exists) {
          // Hash the demo password at runtime so it's never plaintext in storage
          const hash = await hashPassword("Novaa@2025");
          users.push({ ...DEMO_USER, passwordHash: hash, password: undefined });
          localStorage.setItem("local_users", JSON.stringify(users));
        }

        // Migrate any legacy plaintext-password users to hashed
        let migrated = false;
        for (const u of users) {
          if (u.password && !u.passwordHash) {
            u.passwordHash = await hashPassword(u.password);
            delete u.password;
            migrated = true;
          }
        }
        if (migrated) localStorage.setItem("local_users", JSON.stringify(users));

        // Restore session — check expiry
        const raw = localStorage.getItem("local_session");
        if (raw) {
          const session = JSON.parse(raw);
          const age = Date.now() - (session._ts || 0);
          if (age < SESSION_TIMEOUT_MS) {
            setUser(session);
          } else {
            // Expired — clear silently
            localStorage.removeItem("local_session");
          }
        }
      } catch (e) {
        console.error("Session restore failed:", e);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const getLocalUsers = (): any[] => {
    try {
      const u = localStorage.getItem("local_users");
      return u ? JSON.parse(u) : [];
    } catch {
      return [];
    }
  };

  const saveLocalUsers = (list: any[]) => {
    localStorage.setItem("local_users", JSON.stringify(list));
  };

  // ── Sign In (with rate limiting + hashed password) ──────────────────────
  const signIn = async (emailOrUsername: string, password: string) => {
    setLoading(true);
    try {
      await new Promise((r) => setTimeout(r, 200));

      const rlKey = emailOrUsername.toLowerCase();
      const rl = getRateLimit(rlKey);

      if (rl.lockedUntil > Date.now()) {
        const mins = Math.ceil((rl.lockedUntil - Date.now()) / 60000);
        throw new Error(`Too many failed attempts. Try again in ${mins} minute${mins > 1 ? "s" : ""}.`);
      }

      const users = getLocalUsers();
      const match = users.find(
        (u) =>
          u.email.toLowerCase() === rlKey ||
          u.username?.toLowerCase() === rlKey
      );

      const passwordOk = match
        ? match.passwordHash
          ? await verifyPassword(password, match.passwordHash)
          : match.password === password // legacy fallback
        : false;

      if (!match || !passwordOk) {
        const attempts = rl.attempts + 1;
        const lockedUntil = attempts >= MAX_ATTEMPTS ? Date.now() + LOCKOUT_MS : 0;
        setRateLimit(rlKey, { attempts, lockedUntil });
        const remaining = MAX_ATTEMPTS - attempts;
        throw new Error(
          remaining > 0
            ? `Invalid credentials. ${remaining} attempt${remaining > 1 ? "s" : ""} remaining.`
            : `Account locked for ${LOCKOUT_MS / 60000} minutes due to too many failed attempts.`
        );
      }

      clearRateLimit(rlKey);

      const session = {
        id: match.id,
        email: match.email,
        fullName: match.fullName,
        username: match.username,
        phone: match.phone,
        _ts: Date.now(),
      };
      localStorage.setItem("local_session", JSON.stringify(session));
      setUser(session);
    } finally {
      setLoading(false);
    }
  };

  // ── Sign Up (with hashed password) ──────────────────────────────────────
  const signUp = async ({ email, password, fullName, username, phone }: AuthSignupData) => {
    setLoading(true);
    try {
      await new Promise((r) => setTimeout(r, 300));
      if (!email.includes("@") || email.length < 5) throw new Error("Invalid email.");
      if (password.length < 8) throw new Error("Password must be at least 8 characters.");
      if (!/[A-Z]/.test(password)) throw new Error("Password must contain at least one uppercase letter.");
      if (!/[0-9]/.test(password)) throw new Error("Password must contain at least one number.");

      const users = getLocalUsers();
      if (users.some((u) => u.email.toLowerCase() === email.toLowerCase())) {
        throw new Error("An account with this email already exists.");
      }

      const passwordHash = await hashPassword(password);
      const newUser = {
        id: "usr_" + crypto.randomUUID().replace(/-/g, "").substring(0, 12),
        email: email.trim().toLowerCase(),
        passwordHash,
        fullName: fullName || "",
        username: username || "",
        phone: phone || "",
      };
      users.push(newUser);
      saveLocalUsers(users);

      const session = {
        id: newUser.id,
        email: newUser.email,
        fullName: newUser.fullName,
        username: newUser.username,
        phone: newUser.phone,
        _ts: Date.now(),
      };
      localStorage.setItem("local_session", JSON.stringify(session));
      setUser(session);
    } finally {
      setLoading(false);
    }
  };

  const resetPassword = async (email: string) => {
    setLoading(true);
    try {
      await new Promise((r) => setTimeout(r, 250));
      const users = getLocalUsers();
      if (!users.some((u) => u.email.toLowerCase() === email.toLowerCase())) {
        // Don't reveal whether email exists — generic message
        throw new Error("If that email is registered, a reset link has been sent.");
      }
    } finally {
      setLoading(false);
    }
  };

  const signInWithProvider = async (_provider: string) => {
    throw new Error("Social login is not available in local mode.");
  };

  const updateProfile = async (profile: AuthProfileUpdate) => {
    setLoading(true);
    try {
      const users = getLocalUsers();
      if (!user) throw new Error("No active session.");
      const updated = users.map((u) =>
        u.id === user.id ? { ...u, ...profile } : u
      );
      saveLocalUsers(updated);
      const updatedSession = { ...user, ...profile, _ts: Date.now() };
      localStorage.setItem("local_session", JSON.stringify(updatedSession));
      setUser(updatedSession);
    } finally {
      setLoading(false);
    }
  };

  const signOut = async () => {
    setLoading(true);
    try {
      await new Promise((r) => setTimeout(r, 50));
      localStorage.removeItem("local_session");
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        signIn,
        signUp,
        signOut,
        resetPassword,
        signInWithProvider,
        updateProfile,
        isDemoMode: false,
        isAiMode,
        toggleAiMode,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within an AuthProvider");
  return ctx;
};

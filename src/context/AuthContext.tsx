/* eslint-disable react/only-export-components */
"use client";
import React, { createContext, useContext, useState, useEffect } from "react";
import { DEMO_USER } from "../config/credentials";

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

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [isAiMode, setIsAiMode] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem("ai_mode");
      return stored !== "false";
    } catch {
      return true;
    }
  });

  const toggleAiMode = () => {
    setIsAiMode(prev => {
      const newVal = !prev;
      try {
        localStorage.setItem("ai_mode", String(newVal));
      } catch {}
      return newVal;
    });
  };

  useEffect(() => {
    try {
      // Seed demo user so credentials work on every environment
      const users = getLocalUsers();
      const exists = users.some((u) => u.id === DEMO_USER.id);
      if (!exists) {
        users.push(DEMO_USER);
        localStorage.setItem("local_users", JSON.stringify(users));
      }

      const stored = localStorage.getItem("local_session");
      if (stored) {
        setUser(JSON.parse(stored));
      }
    } catch (e) {
      console.error("Local session load failed:", e);
    } finally {
      setLoading(false);
    }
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

  const signIn = async (emailOrUsername: string, password: string) => {
    setLoading(true);
    try {
      await new Promise((resolve) => setTimeout(resolve, 200));
      const users = getLocalUsers();
      const match = users.find(
        (u) => (u.email.toLowerCase() === emailOrUsername.toLowerCase() || u.username?.toLowerCase() === emailOrUsername.toLowerCase()) && u.password === password
      );
      if (!match) {
        throw new Error("Invalid email/username or password.");
      }
      const session = {
        id: match.id,
        email: match.email,
        fullName: match.fullName,
        username: match.username,
        phone: match.phone
      };
      localStorage.setItem("local_session", JSON.stringify(session));
      setUser(session);
    } finally {
      setLoading(false);
    }
  };

  const signUp = async ({ email, password, fullName, username, phone }: AuthSignupData) => {
    setLoading(true);
    try {
      await new Promise((resolve) => setTimeout(resolve, 300));
      if (!email.includes("@") || email.length < 5) throw new Error("Invalid email.");
      if (password.length < 6) throw new Error("Password must be at least 6 characters.");

      const users = getLocalUsers();
      if (users.some((u) => u.email.toLowerCase() === email.toLowerCase())) {
        throw new Error("User already exists.");
      }

      const newUser = {
        id: "usr_" + Math.random().toString(36).substring(2, 11),
        email: email.trim(),
        password,
        fullName: fullName || "",
        username: username || "",
        phone: phone || ""
      };
      users.push(newUser);
      saveLocalUsers(users);

      const session = {
        id: newUser.id,
        email: newUser.email,
        fullName: newUser.fullName,
        username: newUser.username,
        phone: newUser.phone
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
      await new Promise((resolve) => setTimeout(resolve, 250));
      const users = getLocalUsers();
      const found = users.some((u) => u.email.toLowerCase() === email.toLowerCase());
      if (!found) {
        throw new Error("No account found for that email address.");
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
      if (!user) throw new Error("User session not found.");
      const updatedUsers = users.map((entry) =>
        entry.id === user.id ? { ...entry, ...profile } : entry
      );
      saveLocalUsers(updatedUsers);
      const updatedSession = { ...user, ...profile };
      localStorage.setItem("local_session", JSON.stringify(updatedSession));
      setUser(updatedSession);
    } finally {
      setLoading(false);
    }
  };

  const signOut = async () => {
    setLoading(true);
    try {
      await new Promise((resolve) => setTimeout(resolve, 50));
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
        toggleAiMode
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
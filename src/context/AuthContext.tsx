/* eslint-disable react/only-export-components */
"use client";
import React, { createContext, useContext, useState, useEffect } from "react";
import { supabase, isConfigured } from "../supabaseClient";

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

const mapSupabaseUser = (user: any): AuthUser => ({
  id: user.id,
  email: user.email || "",
  fullName: user.user_metadata?.fullName || user.user_metadata?.name || "",
  username: user.user_metadata?.username || "",
  phone: user.user_metadata?.phone || "",
  avatarUrl: user.user_metadata?.avatar_url || user.user_metadata?.picture || ""
});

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
    if (isConfigured) {
      const initAuth = async () => {
        try {
          const {
            data: { session }
          } = await supabase.auth.getSession();

          if (session?.user) {
            setUser(mapSupabaseUser(session.user));
          }
        } catch (err) {
          console.error("Supabase auth init failed:", err);
        } finally {
          setLoading(false);
        }
      };

      initAuth();

      const {
        data: { subscription }
      } = supabase.auth.onAuthStateChange((_event, session) => {
        if (session?.user) {
          setUser(mapSupabaseUser(session.user));
        } else {
          setUser(null);
        }
        setLoading(false);
      });

      return () => {
        subscription.unsubscribe();
      };
    } else {
      try {
        const stored = localStorage.getItem("local_session");
        if (stored) {
          setUser(JSON.parse(stored));
        }

        const users = localStorage.getItem("local_users");
        if (!users || JSON.parse(users).length === 0) {
          const demoEmail = import.meta.env.VITE_DEMO_EMAIL || "demo@example.com";
          const demoPassword = import.meta.env.VITE_DEMO_PASSWORD || "password";
          localStorage.setItem(
            "local_users",
            JSON.stringify([
              {
                id: "usr_demo",
                email: demoEmail,
                password: demoPassword,
                fullName: "Demo User",
                username: "demo",
                phone: "000-000-0000"
              }
            ])
          );
        }
      } catch (e) {
        console.error("Local session load failed:", e);
      } finally {
        setLoading(false);
      }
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

  const signIn = async (email: string, password: string) => {
    setLoading(true);
    try {
      if (isConfigured) {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        if (data.user) {
          setUser(mapSupabaseUser(data.user));
        }
      } else {
        await new Promise((resolve) => setTimeout(resolve, 200));
        const users = getLocalUsers();
        const match = users.find(
          (u) => u.email.toLowerCase() === email.toLowerCase() && u.password === password
        );
        if (!match) {
          throw new Error("Invalid email or password.");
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
      }
    } finally {
      setLoading(false);
    }
  };

  const signUp = async ({ email, password, fullName, username, phone }: AuthSignupData) => {
    setLoading(true);
    try {
      if (isConfigured) {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              fullName,
              username,
              phone
            }
          }
        });
        if (error) throw error;
        if (data.user) {
          setUser(mapSupabaseUser(data.user));
        }
      } else {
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
      }
    } finally {
      setLoading(false);
    }
  };

  const resetPassword = async (email: string) => {
    setLoading(true);
    try {
      if (isConfigured) {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/`
        });
        if (error) throw error;
      } else {
        await new Promise((resolve) => setTimeout(resolve, 250));
        const users = getLocalUsers();
        const found = users.some((u) => u.email.toLowerCase() === email.toLowerCase());
        if (!found) {
          throw new Error("No account found for that email address.");
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const signInWithProvider = async (provider: string) => {
    if (!isConfigured) {
      throw new Error("Social login is only available when Supabase is configured.");
    }

    const { error } = await supabase.auth.signInWithOAuth({
      provider: provider as any,
      options: {
        scopes: "openid email profile"
      }
    });
    if (error) throw error;
  };

  const updateProfile = async (profile: AuthProfileUpdate) => {
    setLoading(true);
    try {
      if (isConfigured) {
        const metadata = {
          fullName: profile.fullName,
          username: profile.username,
          phone: profile.phone,
          avatar_url: profile.avatarUrl
        };

        const { data, error } = await supabase.auth.updateUser({ data: metadata });
        if (error) throw error;
        if (data.user) {
          setUser(mapSupabaseUser(data.user));
        }
      } else {
        const users = getLocalUsers();
        if (!user) throw new Error("User session not found.");
        const updatedUsers = users.map((entry) =>
          entry.id === user.id ? { ...entry, ...profile } : entry
        );
        saveLocalUsers(updatedUsers);
        const updatedSession = { ...user, ...profile };
        localStorage.setItem("local_session", JSON.stringify(updatedSession));
        setUser(updatedSession);
      }
    } finally {
      setLoading(false);
    }
  };

  const signOut = async () => {
    setLoading(true);
    try {
      if (isConfigured) {
        await supabase.auth.signOut();
        setUser(null);
      } else {
        await new Promise((resolve) => setTimeout(resolve, 50));
        localStorage.removeItem("local_session");
        setUser(null);
      }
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
        isDemoMode: !isConfigured,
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

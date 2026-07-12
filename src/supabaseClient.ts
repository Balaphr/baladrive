import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const isConfigured = 
  !!(supabaseUrl && 
  supabaseAnonKey && 
  !supabaseUrl.includes("your-supabase-url") && 
  !supabaseAnonKey.includes("your-supabase-anon-key") &&
  !supabaseUrl.includes("placeholder-project") &&
  !supabaseUrl.includes("your-project-id") &&
  !supabaseAnonKey.includes("your-anon-public-key"));

// Fallback client to prevent library crashes if keys are unset
export const supabase = createClient(
  isConfigured ? supabaseUrl : "https://placeholder-project-id.supabase.co",
  isConfigured ? supabaseAnonKey : "placeholder-anon-public-api-key"
);

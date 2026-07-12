-- ==========================================
-- NOVADRIVE SUPABASE SCHEMAS & POLICIES
-- ==========================================
-- Paste this script into your Supabase SQL Editor and click Run.
-- It initializes all necessary tables, triggers, and Row Level Security (RLS) policies.

-- 1. PROFILES TABLE (Storage statistics & 2FA statuses)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID REFERENCES auth.users ON DELETE CASCADE PRIMARY KEY,
  email TEXT NOT NULL,
  storage_used BIGINT DEFAULT 0 NOT NULL,
  storage_limit BIGINT DEFAULT 214748364800 NOT NULL, -- 200 GB default limit
  two_factor_enabled BOOLEAN DEFAULT FALSE NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
);

-- Enable RLS
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can select own profile" ON public.profiles
  FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Users can update own profile" ON public.profiles
  FOR UPDATE USING (auth.uid() = id);

-- Trigger to automatically synchronize profile creation when a new user registers in auth
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, storage_used, storage_limit, two_factor_enabled)
  VALUES (new.id, new.email, 0, 214748364800, false);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();


-- 2. FOLDERS TABLE (Hierarchical path trees)
CREATE TABLE IF NOT EXISTS public.folders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  parent_id UUID REFERENCES public.folders ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
);

-- Enable RLS
ALTER TABLE public.folders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own folders" ON public.folders
  FOR ALL USING (auth.uid() = user_id);


-- 3. FILES TABLE (Metadata & file properties for all types)
CREATE TABLE IF NOT EXISTS public.files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users ON DELETE CASCADE NOT NULL,
  folder_id UUID REFERENCES public.folders ON DELETE CASCADE,
  filename TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  size BIGINT NOT NULL,
  mime_type TEXT NOT NULL,
  file_category TEXT NOT NULL, -- 'photo', 'video', 'audio', 'document', 'archive', 'other'
  is_starred BOOLEAN DEFAULT FALSE NOT NULL,
  is_trashed BOOLEAN DEFAULT FALSE NOT NULL,
  trashed_at TIMESTAMP WITH TIME ZONE,
  tags TEXT[] DEFAULT '{}'::text[] NOT NULL,
  shared_link_token TEXT UNIQUE,
  exif_data JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
);

-- Enable RLS
ALTER TABLE public.files ENABLE ROW LEVEL SECURITY;

-- Files Policies
CREATE POLICY "Users can manage own files" ON public.files
  FOR ALL USING (auth.uid() = user_id);

-- Enable select query for anyone if shared_link_token is not null
CREATE POLICY "Anyone can view files shared via link" ON public.files
  FOR SELECT USING (shared_link_token IS NOT NULL);


-- 4. ACTIVITY LOGS TABLE (Tracks operations history)
CREATE TABLE IF NOT EXISTS public.activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users ON DELETE CASCADE NOT NULL,
  action TEXT NOT NULL, -- 'upload', 'delete', 'rename', 'move', 'share', etc.
  details TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
);

-- Enable RLS
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can select own activity logs" ON public.activity_logs
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own activity logs" ON public.activity_logs
  FOR INSERT WITH CHECK (auth.uid() = user_id);


-- ==========================================
-- STORAGE RLS CONFIGURATIONS
-- ==========================================
-- Create a storage bucket named 'novadrive' in your Supabase storage manager.

CREATE POLICY "Allow select matching user ID folder in novadrive" ON storage.objects
  FOR SELECT TO authenticated USING (
    bucket_id = 'novadrive' AND 
    (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "Allow insert matching user ID folder in novadrive" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (
    bucket_id = 'novadrive' AND 
    (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "Allow delete matching user ID folder in novadrive" ON storage.objects
  FOR DELETE TO authenticated USING (
    bucket_id = 'novadrive' AND 
    (storage.foldername(name))[1] = auth.uid()::text
  );

-- Enable select query for anyone if it is a shared public file reference
CREATE POLICY "Allow public select shared files in novadrive" ON storage.objects
  FOR SELECT TO public USING (
    bucket_id = 'novadrive'
  );

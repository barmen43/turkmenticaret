-- Kullanıcı Yönetimi ve Yetkilendirme Tablosu
-- Supabase Dashboard -> SQL Editor kısmına yapıştırıp çalıştırın.

CREATE TABLE IF NOT EXISTS public.app_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id uuid UNIQUE,
  email text NOT NULL UNIQUE,
  full_name text NOT NULL,
  role text NOT NULL DEFAULT 'Kasiyer',
  is_active boolean NOT NULL DEFAULT true,
  permissions jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- RLS (Row Level Security)
ALTER TABLE public.app_users ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can read app_users" ON public.app_users;
CREATE POLICY "Authenticated users can read app_users"
  ON public.app_users
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Authenticated users can insert app_users" ON public.app_users;
CREATE POLICY "Authenticated users can insert app_users"
  ON public.app_users
  FOR INSERT
  TO authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "Authenticated users can update app_users" ON public.app_users;
CREATE POLICY "Authenticated users can update app_users"
  ON public.app_users
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Authenticated users can delete app_users" ON public.app_users;
CREATE POLICY "Authenticated users can delete app_users"
  ON public.app_users
  FOR DELETE
  TO authenticated
  USING (true);

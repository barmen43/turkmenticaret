export const PERMISSION_MODULES = [
  { key: 'dashboard', label: 'Dashboard (Ana Panel)', description: 'Genel özet kartları ve vadesi gelen/geçen uyarıları' },
  { key: 'pos', label: 'Hızlı Satış (POS)', description: 'Barkodlu/hızlı satış yapma ve fiş yazdırma' },
  { key: 'returns', label: 'İade İşlemleri', description: 'Müşteri iadesi alma ve stoğa geri ekleme' },
  { key: 'cash', label: 'Kasa & Gelir/Gider', description: 'Kasa bakiyesi, gelir/gider kayıtları' },
  { key: 'stocks', label: 'Stok Yönetimi', description: 'Stok listesi, yeni parça ekleme ve stok düzenleme' },
  { key: 'customers', label: 'Müşteriler (Cari)', description: 'Müşteri listesi, cari detay ve tahsilat' },
  { key: 'suppliers', label: 'Tedarikçiler', description: 'Tedarikçi listesi, fatura girişi ve ödeme' },
  { key: 'checks', label: 'Çek / Senet', description: 'Çek ve senet takibi' },
  { key: 'reports', label: 'Raporlar', description: 'Tüm satış, stok, envanter, kâr ve cari raporları' },
  { key: 'users', label: 'Kullanıcı & Yetki Yönetimi', description: 'Yeni kullanıcı açma, düzenleme ve yetki verme' },
];

export const ALL_PERMISSIONS = PERMISSION_MODULES.reduce((acc, mod) => {
  acc[mod.key] = true;
  return acc;
}, {});

export const ROLE_PRESETS = {
  'Yönetici': { ...ALL_PERMISSIONS },
  'Kasiyer': {
    dashboard: true,
    pos: true,
    returns: true,
    cash: false,
    stocks: true,
    customers: true,
    suppliers: false,
    checks: false,
    reports: false,
    users: false,
  },
  'Depo Sorumlusu': {
    dashboard: true,
    pos: false,
    returns: false,
    cash: false,
    stocks: true,
    customers: false,
    suppliers: true,
    checks: false,
    reports: true,
    users: false,
  },
  'Muhasebe': {
    dashboard: true,
    pos: false,
    returns: false,
    cash: true,
    stocks: false,
    customers: true,
    suppliers: true,
    checks: true,
    reports: true,
    users: false,
  },
};

export const APP_USERS_SETUP_SQL = `-- Supabase Dashboard -> SQL Editor'a yapıştırıp çalıştırın:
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

ALTER TABLE public.app_users ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can read app_users" ON public.app_users;
CREATE POLICY "Authenticated users can read app_users"
  ON public.app_users FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Authenticated users can insert app_users" ON public.app_users;
CREATE POLICY "Authenticated users can insert app_users"
  ON public.app_users FOR INSERT TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Authenticated users can update app_users" ON public.app_users;
CREATE POLICY "Authenticated users can update app_users"
  ON public.app_users FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Authenticated users can delete app_users" ON public.app_users;
CREATE POLICY "Authenticated users can delete app_users"
  ON public.app_users FOR DELETE TO authenticated USING (true);`;

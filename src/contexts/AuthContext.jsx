import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { ALL_PERMISSIONS } from '../lib/permissions';

const AuthContext = createContext({});

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [appUser, setAppUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadAppUser = useCallback(async (authUser) => {
    if (!authUser) {
      setAppUser(null);
      return;
    }
    try {
      const { data, error } = await supabase
        .from('app_users')
        .select('*')
        .or(`auth_user_id.eq.${authUser.id},email.eq.${authUser.email}`)
        .maybeSingle();

      if (error) {
        // Tablo henüz oluşturulmadıysa veya erişim hatası varsa mevcut kullanıcıyı kilitleme
        setAppUser({
          email: authUser.email,
          full_name: authUser.email?.split('@')[0] || 'Yönetici',
          role: 'Yönetici',
          is_active: true,
          permissions: ALL_PERMISSIONS,
          isBootstrap: true,
        });
        return;
      }

      if (!data) {
        // İlk yönetici kaydı henüz app_users tablosunda yoksa tam yetkiyle devam et
        setAppUser({
          email: authUser.email,
          full_name: authUser.email?.split('@')[0] || 'Yönetici',
          role: 'Yönetici',
          is_active: true,
          permissions: ALL_PERMISSIONS,
          isBootstrap: true,
        });
        return;
      }

      setAppUser(data);
    } catch {
      setAppUser({
        email: authUser.email,
        full_name: authUser.email?.split('@')[0] || 'Yönetici',
        role: 'Yönetici',
        is_active: true,
        permissions: ALL_PERMISSIONS,
        isBootstrap: true,
      });
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    // Safety timeout in case navigator.locks or storage hangs in Chrome
    const timeoutId = setTimeout(() => {
      if (isMounted) {
        setLoading(false);
      }
    }, 4000);

    // Get initial session safely
    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        const sessionUser = data?.session?.user ?? null;
        if (isMounted) {
          setUser(sessionUser);
          await loadAppUser(sessionUser);
          if (isMounted) setLoading(false);
        }
      })
      .catch((err) => {
        console.warn('Session check error:', err);
        if (isMounted) {
          setUser(null);
          setAppUser(null);
          setLoading(false);
        }
      })
      .finally(() => {
        clearTimeout(timeoutId);
      });

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      const sessionUser = session?.user ?? null;
      if (isMounted) {
        setUser(sessionUser);
        loadAppUser(sessionUser);
        setLoading(false);
      }
    });

    return () => {
      isMounted = false;
      clearTimeout(timeoutId);
      subscription.unsubscribe();
    };
  }, [loadAppUser]);

  const signIn = async (email, password) => {
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error) throw error;
  };

  const signOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  };

  const refreshAppUser = useCallback(async () => {
    if (user) {
      await loadAppUser(user);
    }
  }, [user, loadAppUser]);

  const hasPermission = useCallback((permissionKey) => {
    if (!permissionKey) return true;
    if (!appUser) return false;
    if (appUser.is_active === false) return false;
    if (appUser.role === 'Yönetici') return true;
    return Boolean(appUser.permissions?.[permissionKey]);
  }, [appUser]);

  const isAdmin = appUser?.role === 'Yönetici' || Boolean(appUser?.permissions?.users);

  return (
    <AuthContext.Provider value={{ user, appUser, signIn, signOut, loading, hasPermission, isAdmin, refreshAppUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  return useContext(AuthContext);
};

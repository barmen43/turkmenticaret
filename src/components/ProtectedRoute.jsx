import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Loader2, ShieldAlert, LogOut } from 'lucide-react';

export default function ProtectedRoute({ children, requiredPermission }) {
  const { user, appUser, loading, hasPermission, signOut } = useAuth();

  if (loading) {
    return (
      <div className="flex items-center justify-center" style={{ minHeight: '100vh' }}>
        <Loader2 className="animate-spin text-primary" size={48} />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/portal-giris" replace />;
  }

  if (appUser && appUser.is_active === false) {
    return (
      <div className="flex items-center justify-center" style={{ minHeight: '100vh', padding: '1rem' }}>
        <div className="glass-panel text-center" style={{ maxWidth: '420px', padding: '2rem' }}>
          <ShieldAlert size={48} className="text-danger" style={{ margin: '0 auto 1rem' }} />
          <h2 style={{ marginBottom: '0.5rem' }}>Hesap Pasif</h2>
          <p className="text-muted mb-6">Kullanıcı hesabınız yönetici tarafından pasif duruma getirilmiştir.</p>
          <button onClick={() => signOut()} className="btn btn-danger">
            <LogOut size={18} /> Çıkış Yap
          </button>
        </div>
      </div>
    );
  }

  if (requiredPermission && appUser && !hasPermission(requiredPermission)) {
    return (
      <div className="glass-panel text-center" style={{ maxWidth: '520px', margin: '3rem auto', padding: '2.5rem' }}>
        <ShieldAlert size={48} className="text-primary" style={{ margin: '0 auto 1rem' }} />
        <h2 style={{ marginBottom: '0.5rem' }}>Yetkisiz Erişim</h2>
        <p className="text-muted">Bu modülü görüntüleme yetkiniz bulunmamaktadır. Yetki talebi için yöneticinizle iletişime geçin.</p>
      </div>
    );
  }

  return children;
}

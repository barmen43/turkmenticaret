import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { createClient } from '@supabase/supabase-js';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import {
  PERMISSION_MODULES,
  ROLE_PRESETS,
  ALL_PERMISSIONS,
  APP_USERS_SETUP_SQL,
} from '../lib/permissions';
import {
  ShieldCheck,
  UserPlus,
  Edit,
  Trash2,
  Check,
  X,
  Copy,
  AlertTriangle,
  RefreshCw,
  UserCheck,
  UserX,
} from 'lucide-react';

// Ephemeral client so creating a new user doesn't overwrite the current admin's session
const createEphemeralClient = () =>
  createClient(
    import.meta.env.VITE_SUPABASE_URL,
    import.meta.env.VITE_SUPABASE_ANON_KEY,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    }
  );

export default function Users() {
  const { user: currentAuthUser, refreshAppUser } = useAuth();
  const queryClient = useQueryClient();

  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', text: '' });
  const [copiedSql, setCopiedSql] = useState(false);

  const [formData, setFormData] = useState({
    full_name: '',
    email: '',
    password: '',
    role: 'Kasiyer',
    is_active: true,
    permissions: { ...ROLE_PRESETS['Kasiyer'] },
  });

  const {
    data: users = [],
    isLoading,
    error: loadError,
    refetch,
  } = useQuery({
    queryKey: ['app_users'],
    staleTime: 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('app_users')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data || [];
    },
  });

  const isMissingTable =
    loadError &&
    (loadError.code === '42P01' ||
      loadError.code === 'PGRST205' ||
      String(loadError.message || '').includes('app_users'));

  const showFeedback = (type, text) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback({ type: '', text: '' }), 5000);
  };

  const openCreateModal = () => {
    setEditingUser(null);
    setFormData({
      full_name: '',
      email: '',
      password: '',
      role: 'Kasiyer',
      is_active: true,
      permissions: { ...ROLE_PRESETS['Kasiyer'] },
    });
    setModalOpen(true);
  };

  const openEditModal = (u) => {
    setEditingUser(u);
    setFormData({
      full_name: u.full_name || '',
      email: u.email || '',
      password: '',
      role: u.role || 'Özel',
      is_active: u.is_active !== false,
      permissions: { ...(u.permissions || {}) },
    });
    setModalOpen(true);
  };

  const handleRoleChange = (roleName) => {
    if (ROLE_PRESETS[roleName]) {
      setFormData((prev) => ({
        ...prev,
        role: roleName,
        permissions: { ...ROLE_PRESETS[roleName] },
      }));
    } else {
      setFormData((prev) => ({ ...prev, role: roleName }));
    }
  };

  const togglePermission = (key) => {
    setFormData((prev) => ({
      ...prev,
      role: prev.role === 'Yönetici' ? 'Özel' : prev.role,
      permissions: {
        ...prev.permissions,
        [key]: !prev.permissions?.[key],
      },
    }));
  };

  const handleBootstrapCurrentAdmin = async () => {
    if (!currentAuthUser) return;
    setSaving(true);
    try {
      const { error } = await supabase.from('app_users').insert([
        {
          auth_user_id: currentAuthUser.id,
          email: currentAuthUser.email,
          full_name: currentAuthUser.email?.split('@')[0] || 'Yönetici',
          role: 'Yönetici',
          is_active: true,
          permissions: { ...ALL_PERMISSIONS },
        },
      ]);
      if (error) throw error;
      await queryClient.invalidateQueries({ queryKey: ['app_users'] });
      await refreshAppUser();
      showFeedback('success', 'Mevcut hesabınız Yönetici olarak eklendi.');
    } catch (err) {
      showFeedback('error', 'Hata: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const cleanEmail = formData.email.trim().toLowerCase();
      const finalPermissions =
        formData.role === 'Yönetici' ? { ...ALL_PERMISSIONS } : formData.permissions;

      if (editingUser) {
        const { error } = await supabase
          .from('app_users')
          .update({
            full_name: formData.full_name.trim(),
            role: formData.role,
            is_active: formData.is_active,
            permissions: finalPermissions,
            updated_at: new Date().toISOString(),
          })
          .eq('id', editingUser.id);
        if (error) throw error;

        showFeedback('success', 'Kullanıcı bilgileri ve yetkileri güncellendi.');
      } else {
        if (!formData.password || formData.password.length < 6) {
          throw new Error('Şifre en az 6 karakter olmalıdır.');
        }

        let authUserId = null;
        const ephemeral = createEphemeralClient();
        const { data: signUpData, error: signUpError } = await ephemeral.auth.signUp({
          email: cleanEmail,
          password: formData.password,
          options: {
            data: { full_name: formData.full_name.trim() },
          },
        });

        if (signUpError) {
          if (!String(signUpError.message).toLowerCase().includes('already registered')) {
            throw signUpError;
          }
        } else {
          authUserId = signUpData?.user?.id || null;
        }

        const { error: insertError } = await supabase.from('app_users').insert([
          {
            auth_user_id: authUserId,
            email: cleanEmail,
            full_name: formData.full_name.trim(),
            role: formData.role,
            is_active: formData.is_active,
            permissions: finalPermissions,
          },
        ]);
        if (insertError) throw insertError;

        showFeedback(
          'success',
          'Yeni kullanıcı oluşturuldu ve yetkileri tanımlandı. (Supabase e-posta onayı açıksa kullanıcının e-postasını onaylaması gerekebilir.)'
        );
      }

      await queryClient.invalidateQueries({ queryKey: ['app_users'] });
      await refreshAppUser();
      setModalOpen(false);
    } catch (err) {
      showFeedback('error', 'Hata: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (u) => {
    if (u.email === currentAuthUser?.email) {
      showFeedback('error', 'Kendi aktif oturumunuzu pasif yapamazsınız.');
      return;
    }
    try {
      const { error } = await supabase
        .from('app_users')
        .update({ is_active: !u.is_active, updated_at: new Date().toISOString() })
        .eq('id', u.id);
      if (error) throw error;
      await queryClient.invalidateQueries({ queryKey: ['app_users'] });
      showFeedback('success', `${u.full_name} durumu güncellendi.`);
    } catch (err) {
      showFeedback('error', 'Hata: ' + err.message);
    }
  };

  const handleDeleteUser = async (u) => {
    if (u.email === currentAuthUser?.email) {
      showFeedback('error', 'Kendi kullanıcınızı silemezsiniz.');
      return;
    }
    if (!window.confirm(`${u.full_name} (${u.email}) kullanıcısını listeden silmek istediğinize emin misiniz?`)) {
      return;
    }
    try {
      const { error } = await supabase.from('app_users').delete().eq('id', u.id);
      if (error) throw error;
      await queryClient.invalidateQueries({ queryKey: ['app_users'] });
      showFeedback('success', 'Kullanıcı kaydı silindi.');
    } catch (err) {
      showFeedback('error', 'Hata: ' + err.message);
    }
  };

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(APP_USERS_SETUP_SQL);
      setCopiedSql(true);
      setTimeout(() => setCopiedSql(false), 2500);
    } catch {
      showFeedback('error', 'Kopyalama başarısız oldu, kodu manuel seçip kopyalayabilirsiniz.');
    }
  };

  const currentUserInList = users.some(
    (u) => u.email?.toLowerCase() === currentAuthUser?.email?.toLowerCase()
  );

  return (
    <div className="animate-fade-in">
      <div className="flex flex-wrap justify-between items-center gap-4 mb-6">
        <div>
          <h2 className="flex items-center gap-2" style={{ fontSize: '1.8rem', marginBottom: '0.25rem' }}>
            <ShieldCheck className="text-primary" size={28} />
            Kullanıcı & Yetki Yönetimi
          </h2>
          <p className="text-muted">
            Uygulamaya yeni kullanıcı ekleyin, roller atayın ve modül bazlı erişim yetkilerini yönetin.
          </p>
        </div>

        {!isMissingTable && (
          <div className="flex flex-wrap gap-2">
            {!isLoading && !currentUserInList && currentAuthUser && (
              <button
                onClick={handleBootstrapCurrentAdmin}
                disabled={saving}
                className="btn btn-secondary"
              >
                <UserCheck size={18} />
                Mevcut Hesabımı Yönetici Ekle
              </button>
            )}
            <button onClick={openCreateModal} className="btn btn-primary">
              <UserPlus size={18} />
              Yeni Kullanıcı Aç
            </button>
          </div>
        )}
      </div>

      {feedback.text && (
        <div
          className={`badge ${feedback.type === 'error' ? 'badge-danger' : 'badge-success'} mb-4`}
          style={{ display: 'block', padding: '0.85rem 1rem', fontSize: '0.9rem', textTransform: 'none' }}
        >
          {feedback.text}
        </div>
      )}

      {isMissingTable ? (
        <div className="glass-panel" style={{ padding: '2rem', border: '1px solid rgba(249, 115, 22, 0.4)' }}>
          <div className="flex items-center gap-2 mb-3 text-primary">
            <AlertTriangle size={24} />
            <h3 style={{ margin: 0 }}>Veritabanı Kurulumu Gerekli</h3>
          </div>
          <p className="text-muted mb-4">
            Kullanıcı ve yetki kayıtlarını tutmak için Supabase projenizde <code>app_users</code> tablosunun bir kez oluşturulması gerekiyor. Aşağıdaki SQL kodunu kopyalayıp Supabase Dashboard &rarr; <strong>SQL Editor</strong> bölümünde çalıştırın, ardından <strong>Yeniden Kontrol Et</strong> butonuna basın.
          </p>
          <pre
            style={{
              background: 'rgba(0,0,0,0.45)',
              padding: '1rem',
              borderRadius: 'var(--radius-md)',
              overflowX: 'auto',
              fontSize: '0.8rem',
              color: '#e5e7eb',
              border: '1px solid var(--color-border)',
              marginBottom: '1rem',
            }}
          >
            {APP_USERS_SETUP_SQL}
          </pre>
          <div className="flex flex-wrap gap-3">
            <button onClick={handleCopySql} className="btn btn-primary">
              <Copy size={18} />
              {copiedSql ? 'Kopyalandı!' : 'SQL Kurulum Kodunu Kopyala'}
            </button>
            <button onClick={() => refetch()} className="btn btn-secondary">
              <RefreshCw size={18} />
              Yeniden Kontrol Et
            </button>
          </div>
        </div>
      ) : (
        <div className="glass-panel" style={{ padding: '1.25rem' }}>
          {isLoading ? (
            <p className="text-center text-muted" style={{ padding: '2rem 0' }}>
              Kullanıcılar yükleniyor...
            </p>
          ) : users.length === 0 ? (
            <div className="text-center" style={{ padding: '2.5rem 1rem' }}>
              <p className="text-muted mb-4">
                Henüz kayıtlı kullanıcı bulunmuyor. İlk olarak mevcut hesabınızı yönetici olarak ekleyebilir veya yeni kullanıcı açabilirsiniz.
              </p>
              <button onClick={openCreateModal} className="btn btn-primary">
                <UserPlus size={18} /> İlk Kullanıcıyı Ekle
              </button>
            </div>
          ) : (
            <div className="table-container">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Ad Soyad</th>
                    <th>E-Posta</th>
                    <th>Rol</th>
                    <th>Yetkili Modüller</th>
                    <th>Durum</th>
                    <th style={{ textAlign: 'right' }}>İşlemler</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => {
                    const enabledCount =
                      u.role === 'Yönetici'
                        ? PERMISSION_MODULES.length
                        : PERMISSION_MODULES.filter((m) => u.permissions?.[m.key]).length;
                    const isSelf = u.email?.toLowerCase() === currentAuthUser?.email?.toLowerCase();

                    return (
                      <tr key={u.id}>
                        <td className="font-bold">
                          {u.full_name}
                          {isSelf && (
                            <span
                              className="badge badge-warning"
                              style={{ marginLeft: '0.5rem', fontSize: '0.65rem' }}
                            >
                              Siz
                            </span>
                          )}
                        </td>
                        <td>{u.email}</td>
                        <td>
                          <span className="badge badge-success" style={{ textTransform: 'none' }}>
                            {u.role}
                          </span>
                        </td>
                        <td>
                          <span className="text-muted" style={{ fontSize: '0.85rem' }}>
                            {u.role === 'Yönetici'
                              ? 'Tüm Modüller (Tam Yetki)'
                              : `${enabledCount} / ${PERMISSION_MODULES.length} Modül`}
                          </span>
                        </td>
                        <td>
                          {u.is_active !== false ? (
                            <span className="badge badge-success">Aktif</span>
                          ) : (
                            <span className="badge badge-danger">Pasif</span>
                          )}
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <div className="flex gap-2" style={{ justifyContent: 'flex-end' }}>
                            <button
                              onClick={() => openEditModal(u)}
                              className="btn btn-secondary"
                              style={{ padding: '0.4rem 0.7rem', fontSize: '0.85rem' }}
                              title="Düzenle & Yetki Ver"
                            >
                              <Edit size={15} /> Düzenle
                            </button>
                            {!isSelf && (
                              <>
                                <button
                                  onClick={() => handleToggleActive(u)}
                                  className="btn btn-secondary"
                                  style={{ padding: '0.4rem 0.7rem', fontSize: '0.85rem' }}
                                  title={u.is_active !== false ? 'Pasife Al' : 'Aktif Et'}
                                >
                                  {u.is_active !== false ? <UserX size={15} /> : <UserCheck size={15} />}
                                </button>
                                <button
                                  onClick={() => handleDeleteUser(u)}
                                  className="btn btn-danger"
                                  style={{ padding: '0.4rem 0.7rem', fontSize: '0.85rem' }}
                                  title="Sil"
                                >
                                  <Trash2 size={15} />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Create / Edit User Modal */}
      {modalOpen &&
        createPortal(
          <div className="modal-overlay" style={{ zIndex: 9999 }} onClick={() => setModalOpen(false)}>
            <div
              className="modal-content"
              onClick={(e) => e.stopPropagation()}
              style={{ maxWidth: '860px' }}
            >
              <div className="modal-header">
                <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <ShieldCheck className="text-primary" size={22} />
                  {editingUser ? 'Kullanıcıyı Düzenle & Yetkilendir' : 'Yeni Kullanıcı Aç'}
                </h3>
                <button className="modal-close" onClick={() => setModalOpen(false)}>
                  <X size={22} />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="modal-body">
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                    gap: '1rem',
                  }}
                >
                  <div className="form-group">
                    <label className="form-label">Ad Soyad *</label>
                    <input
                      type="text"
                      className="form-input"
                      required
                      value={formData.full_name}
                      onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                      placeholder="Örn: Ahmet Yılmaz"
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">E-Posta *</label>
                    <input
                      type="email"
                      className="form-input"
                      required
                      disabled={Boolean(editingUser)}
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      placeholder="ahmet@turkmenticaret.com"
                    />
                  </div>

                  {!editingUser && (
                    <div className="form-group">
                      <label className="form-label">Şifre * (En az 6 karakter)</label>
                      <input
                        type="password"
                        className="form-input"
                        required
                        minLength={6}
                        value={formData.password}
                        onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                        placeholder="••••••"
                      />
                    </div>
                  )}

                  <div className="form-group">
                    <label className="form-label">Rol Şablonu</label>
                    <select
                      className="form-input"
                      value={formData.role}
                      onChange={(e) => handleRoleChange(e.target.value)}
                    >
                      <option value="Yönetici">Yönetici (Tam Yetki)</option>
                      <option value="Kasiyer">Kasiyer / Satış</option>
                      <option value="Depo Sorumlusu">Depo Sorumlusu</option>
                      <option value="Muhasebe">Muhasebe</option>
                      <option value="Özel">Özel Yetki</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Hesap Durumu</label>
                    <select
                      className="form-input"
                      value={formData.is_active ? 'active' : 'passive'}
                      onChange={(e) =>
                        setFormData({ ...formData, is_active: e.target.value === 'active' })
                      }
                    >
                      <option value="active">Aktif (Giriş Yapabilir)</option>
                      <option value="passive">Pasif (Giriş Engelli)</option>
                    </select>
                  </div>
                </div>

                <div className="mt-4">
                  <label className="form-label" style={{ marginBottom: '0.75rem', display: 'block' }}>
                    Modül Yetkileri
                  </label>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                      gap: '0.5rem',
                    }}
                  >
                    {PERMISSION_MODULES.map((mod) => {
                      const checked =
                        formData.role === 'Yönetici' || Boolean(formData.permissions?.[mod.key]);
                      return (
                        <label
                          key={mod.key}
                          style={{
                            display: 'flex',
                            alignItems: 'flex-start',
                            gap: '0.5rem',
                            padding: '0.55rem 0.65rem',
                            borderRadius: 'var(--radius-md)',
                            border: `1px solid ${checked ? 'rgba(249, 115, 22, 0.5)' : 'var(--color-border)'}`,
                            background: checked ? 'rgba(249, 115, 22, 0.08)' : 'rgba(255,255,255,0.02)',
                            cursor: 'pointer',
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => togglePermission(mod.key)}
                            style={{ marginTop: '0.2rem', width: '16px', height: '16px', accentColor: 'var(--color-primary)' }}
                          />
                          <div>
                            <div className="font-bold" style={{ fontSize: '0.9rem' }}>
                              {mod.label}
                            </div>
                            <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                              {mod.description}
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="flex justify-end gap-3 mt-6" style={{ justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setModalOpen(false)}
                  >
                    İptal
                  </button>
                  <button type="submit" className="btn btn-primary" disabled={saving}>
                    <Check size={18} />
                    {saving ? 'Kaydediliyor...' : editingUser ? 'Yetkileri Kaydet' : 'Kullanıcıyı Oluştur'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

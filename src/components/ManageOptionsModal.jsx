import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { X, Edit2, Trash2, Check, Plus, Tag, Layers, Car } from 'lucide-react';

const TABS = [
  { key: 'categories', label: 'Kategoriler', table: 'categories', stockField: 'category', icon: Layers },
  { key: 'brands', label: 'Markalar', table: 'brands', stockField: 'brand', icon: Tag },
  { key: 'vehicle_brands', label: 'Araç Markaları', table: 'vehicle_brands', stockField: 'vehicle_brand', icon: Car },
];

export default function ManageOptionsModal({ isOpen, onClose, initialTab = 'categories', onOptionsChanged }) {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState(initialTab);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [newName, setNewName] = useState('');
  const [editingName, setEditingName] = useState(null);
  const [editValue, setEditValue] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });

  const currentTab = TABS.find((t) => t.key === activeTab) || TABS[0];

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setEditingName(null);
      setNewName('');
      setMessage({ type: '', text: '' });
    }
  }, [isOpen, initialTab]);

  const loadItems = async (table = currentTab.table) => {
    setLoading(true);
    try {
      const { data, error } = await supabase.from(table).select('name').order('name');
      if (error) throw error;
      setItems((data || []).map((r) => r.name).filter(Boolean));
    } catch (err) {
      setMessage({ type: 'error', text: 'Liste yüklenemedi: ' + err.message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadItems(currentTab.table);
    }
  }, [isOpen, activeTab]);

  const invalidateStockCaches = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['stocks'] }),
      queryClient.invalidateQueries({ queryKey: ['stocks_pos'] }),
      queryClient.invalidateQueries({ queryKey: ['stocks_returns'] }),
      queryClient.invalidateQueries({ queryKey: ['stocks_dropdown'] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats-v3'] }),
      queryClient.invalidateQueries({ queryKey: ['low-stock-items'] }),
    ]);
    if (onOptionsChanged) onOptionsChanged();
  };

  const showMsg = (type, text) => {
    setMessage({ type, text });
    setTimeout(() => setMessage({ type: '', text: '' }), 3500);
  };

  const handleAdd = async (e) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    setSaving(true);
    try {
      const { error } = await supabase.from(currentTab.table).insert([{ name: trimmed }]);
      if (error) throw error;
      setNewName('');
      await loadItems(currentTab.table);
      await invalidateStockCaches();
      showMsg('success', `"${trimmed}" eklendi.`);
    } catch (err) {
      showMsg('error', 'Ekleme hatası: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRename = async (oldName) => {
    const trimmed = editValue.trim();
    if (!trimmed || trimmed === oldName) {
      setEditingName(null);
      return;
    }
    setSaving(true);
    try {
      const { error: optErr } = await supabase
        .from(currentTab.table)
        .update({ name: trimmed })
        .eq('name', oldName);
      if (optErr) throw optErr;

      // Mevcut stok kartlarındaki eski adı da güncelle
      const { error: stockErr } = await supabase
        .from('stocks')
        .update({ [currentTab.stockField]: trimmed })
        .eq(currentTab.stockField, oldName);
      if (stockErr) throw stockErr;

      setEditingName(null);
      await loadItems(currentTab.table);
      await invalidateStockCaches();
      showMsg('success', `"${oldName}" → "${trimmed}" olarak güncellendi.`);
    } catch (err) {
      showMsg('error', 'Güncelleme hatası: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (name) => {
    if (
      !window.confirm(
        `"${name}" kaydını silmek istediğinize emin misiniz? Bu değere sahip stok ürünlerinin ilgili alanı da temizlenecektir.`
      )
    ) {
      return;
    }
    setSaving(true);
    try {
      const { error: optErr } = await supabase.from(currentTab.table).delete().eq('name', name);
      if (optErr) throw optErr;

      // İlgili stok kartlarından bu değeri temizle
      await supabase
        .from('stocks')
        .update({ [currentTab.stockField]: '' })
        .eq(currentTab.stockField, name);

      await loadItems(currentTab.table);
      await invalidateStockCaches();
      showMsg('success', `"${name}" silindi.`);
    } catch (err) {
      showMsg('error', 'Silme hatası: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return createPortal(
    <div className="modal-overlay" style={{ zIndex: 9999 }} onClick={onClose}>
      <div
        className="modal-content"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: '680px' }}
      >
        <div className="modal-header">
          <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Tag className="text-primary" size={20} />
            Marka & Kategori Yönetimi
          </h3>
          <button className="modal-close" onClick={onClose}>
            <X size={22} />
          </button>
        </div>

        <div className="modal-body">
          {/* Tabs */}
          <div className="flex flex-wrap gap-2 mb-4">
            {TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => {
                  setActiveTab(t.key);
                  setEditingName(null);
                }}
                className={`btn ${activeTab === t.key ? 'btn-primary' : 'btn-secondary'}`}
                style={{ padding: '0.45rem 0.9rem', fontSize: '0.85rem' }}
              >
                <t.icon size={15} />
                {t.label}
              </button>
            ))}
          </div>

          {message.text && (
            <div
              className={`badge ${message.type === 'error' ? 'badge-danger' : 'badge-success'} mb-4`}
              style={{ display: 'block', padding: '0.65rem 0.85rem', textTransform: 'none', fontSize: '0.85rem' }}
            >
              {message.text}
            </div>
          )}

          {/* Add New */}
          <form onSubmit={handleAdd} className="flex gap-2 mb-4">
            <input
              type="text"
              className="form-input"
              placeholder={`Yeni ${currentTab.label.slice(0, -3)} adı yazın...`}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
            <button type="submit" className="btn btn-primary" disabled={saving || !newName.trim()} style={{ whiteSpace: 'nowrap' }}>
              <Plus size={16} /> Ekle
            </button>
          </form>

          {/* List */}
          <div
            style={{
              maxHeight: '360px',
              overflowY: 'auto',
              border: '1px solid var(--color-border)',
              borderRadius: 'var(--radius-md)',
            }}
          >
            {loading ? (
              <p className="text-center text-muted" style={{ padding: '2rem 0' }}>
                Yükleniyor...
              </p>
            ) : items.length === 0 ? (
              <p className="text-center text-muted" style={{ padding: '2rem 0' }}>
                Kayıt bulunmuyor.
              </p>
            ) : (
              <table className="data-table">
                <tbody>
                  {items.map((name) => (
                    <tr key={name}>
                      <td>
                        {editingName === name ? (
                          <input
                            type="text"
                            className="form-input"
                            value={editValue}
                            onChange={(e) => setEditValue(e.target.value)}
                            autoFocus
                            style={{ padding: '0.35rem 0.6rem' }}
                          />
                        ) : (
                          <span className="font-bold">{name}</span>
                        )}
                      </td>
                      <td style={{ textAlign: 'right', width: '160px' }}>
                        {editingName === name ? (
                          <div className="flex gap-2" style={{ justifyContent: 'flex-end' }}>
                            <button
                              type="button"
                              onClick={() => handleSaveRename(name)}
                              disabled={saving}
                              className="btn btn-primary"
                              style={{ padding: '0.35rem 0.6rem', fontSize: '0.8rem' }}
                            >
                              <Check size={14} /> Kaydet
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingName(null)}
                              className="btn btn-secondary"
                              style={{ padding: '0.35rem 0.6rem', fontSize: '0.8rem' }}
                            >
                              <X size={14} />
                            </button>
                          </div>
                        ) : (
                          <div className="flex gap-2" style={{ justifyContent: 'flex-end' }}>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingName(name);
                                setEditValue(name);
                              }}
                              className="btn btn-secondary"
                              style={{ padding: '0.35rem 0.6rem', fontSize: '0.8rem' }}
                              title="Yeniden Adlandır"
                            >
                              <Edit2 size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(name)}
                              disabled={saving}
                              className="btn btn-danger"
                              style={{ padding: '0.35rem 0.6rem', fontSize: '0.8rem' }}
                              title="Sil"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

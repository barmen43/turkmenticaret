import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { Search, Plus, Edit, Trash2, BookOpen, Users, Truck, FilePlus, Wallet, X, Check } from 'lucide-react';

export default function Accounts() {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState('');
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [bulkRows, setBulkRows] = useState({});
  const [bulkDate, setBulkDate] = useState(new Date().toISOString().split('T')[0]);
  const [savingBulk, setSavingBulk] = useState(false);

  // Determine the account type based on the URL path
  const isCustomers = location.pathname.includes('musteriler');
  const accountType = isCustomers ? 'Müşteri' : 'Tedarikçi';
  const title = isCustomers ? 'Müşteriler (Cari)' : 'Tedarikçiler';
  const Icon = isCustomers ? Users : Truck;

  const { data: accounts, isLoading, isError, refetch } = useQuery({
    queryKey: ['accounts', accountType, searchTerm],
    staleTime: 0,
    refetchOnMount: 'always',
    queryFn: async () => {
      let query = supabase
        .from('accounts')
        .select('*')
        .eq('account_type', accountType)
        .order('name', { ascending: true });

      if (searchTerm) {
        query = query.or(`name.ilike.%${searchTerm}%,phone.ilike.%${searchTerm}%,contact_name.ilike.%${searchTerm}%`);
      }

      const { data, error } = await query;
      if (error) throw error;

      // Calculate balances (ideally this is done via a SQL View or RPC for performance, but we'll do it here for now)
      // For each account, fetch sum of transactions
      const accountsWithBalance = await Promise.all(data.map(async (acc) => {
        const { data: txData } = await supabase
          .from('transactions')
          .select('amount, transaction_type')
          .eq('account_id', acc.id);
        
        let balance = 0;
        if (txData) {
          txData.forEach(tx => {
            if (tx.transaction_type === 'Borç') balance -= Number(tx.amount);
            if (tx.transaction_type === 'Alacak') balance += Number(tx.amount);
          });
        }
        return { ...acc, balance };
      }));

      return accountsWithBalance;
    }
  });

  const handleDelete = async (id, name) => {
    if (window.confirm(`${name} isimli kaydı silmek istediğinize emin misiniz? (Tüm hareketler de silinir!)`)) {
      await supabase.from('accounts').delete().eq('id', id);
      refetch();
    }
  };

  const openBulkModal = () => {
    const defaultDir = isCustomers ? 'customer_debt' : 'supplier_credit';
    const initial = {};
    (accounts || []).forEach((acc) => {
      initial[acc.id] = { amount: '', direction: defaultDir };
    });
    setBulkRows(initial);
    setBulkDate(new Date().toISOString().split('T')[0]);
    setBulkModalOpen(true);
  };

  const handleSaveBulkBalances = async (e) => {
    e.preventDefault();
    const entries = Object.entries(bulkRows).filter(([, v]) => Number(v.amount) > 0);
    if (entries.length === 0) {
      return alert('Kaydedilecek tutar girmediniz.');
    }

    setSavingBulk(true);
    try {
      const txDate = bulkDate
        ? new Date(`${bulkDate}T12:00:00`).toISOString()
        : new Date().toISOString();

      const payload = entries.map(([accountId, val]) => {
        const isBorc =
          val.direction === 'customer_debt' || val.direction === 'supplier_debit';
        return {
          account_id: accountId,
          transaction_type: isBorc ? 'Borç' : 'Alacak',
          amount: Number(val.amount),
          payment_method: 'Nakit',
          transaction_date: txDate,
          description: 'Açılış Bakiyesi (Toplu Devir)',
        };
      });

      const { error } = await supabase.from('transactions').insert(payload);
      if (error) throw error;

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['accounts'] }),
        queryClient.invalidateQueries({ queryKey: ['transactions'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard-stats-v3'] }),
        queryClient.invalidateQueries({ queryKey: ['overdue-customers'] }),
      ]);
      refetch();
      setBulkModalOpen(false);
      alert(`${entries.length} cari hesabın açılış bakiyesi başarıyla kaydedildi!`);
    } catch (err) {
      alert('Toplu bakiye kaydı sırasında hata: ' + err.message);
    } finally {
      setSavingBulk(false);
    }
  };

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h2 style={{ fontSize: '1.8rem', display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Icon size={28} className="text-primary" />
          {title}
        </h2>
        <div className="flex flex-wrap gap-2">
          {accounts && accounts.length > 0 && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={openBulkModal}
              title="Mevcut hesaplara toplu açılış bakiyesi aktar"
            >
              <Wallet size={18} className="text-primary" />
              <span className="hide-on-mobile">Toplu Açılış Bakiyesi Gir</span>
            </button>
          )}
          <button 
            className="btn btn-primary" 
            onClick={() => navigate(`/portal/cari-ekle?type=${isCustomers ? 'musteri' : 'tedarikci'}`)}
          >
            <Plus size={18} />
            <span className="hide-on-mobile">Yeni {isCustomers ? 'Müşteri' : 'Tedarikçi'} Ekle</span>
          </button>
        </div>
      </div>

      <div className="glass-panel mb-6" style={{ padding: '1.5rem' }}>
        <div style={{ position: 'relative', flex: 1 }}>
          <Search style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-muted)' }} size={20} />
          <input 
            type="text" 
            className="form-input" 
            style={{ paddingLeft: '2.75rem' }}
            placeholder="İsim, yetkili veya telefon ile ara..." 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      <div className="table-container">
        {isLoading ? (
          <div className="text-center" style={{ padding: '3rem' }}>Yükleniyor...</div>
        ) : isError ? (
          <div className="text-center text-danger" style={{ padding: '3rem' }}>Veriler alınırken hata oluştu.</div>
        ) : accounts && accounts.length > 0 ? (
          <table className="data-table">
            <thead>
              <tr>
                <th>Cari Unvanı</th>
                <th className="hide-on-mobile">Yetkili / Telefon</th>
                <th style={{ textAlign: 'right' }}>Bakiye</th>
                <th style={{ textAlign: 'right' }}>İşlemler</th>
              </tr>
            </thead>
            <tbody>
              {accounts.map(acc => (
                <tr key={acc.id} onClick={() => navigate(`/portal/cari-detay/${acc.id}`)} style={{ cursor: 'pointer' }}>
                  <td>
                    <div className="font-bold text-primary">{acc.name}</div>
                    {acc.tax_number && <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>VN: {acc.tax_number}</div>}
                  </td>
                  <td className="hide-on-mobile">
                    <div>{acc.contact_name || '-'}</div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>{acc.phone || '-'}</div>
                  </td>
                  <td style={{ textAlign: 'right', fontWeight: 'bold' }}>
                    <span className={
                      isCustomers
                        ? (acc.balance < 0 ? 'text-danger' : acc.balance > 0 ? 'text-success' : '')
                        : (acc.balance > 0 ? 'text-danger' : acc.balance < 0 ? 'text-success' : '')
                    }>
                      {isCustomers ? (
                        acc.balance < 0 ? 'Borçlu: ' : acc.balance > 0 ? 'Alacaklı: ' : ''
                      ) : (
                        acc.balance > 0 ? 'Borcumuz: ' : acc.balance < 0 ? 'Alacağımız: ' : ''
                      )}
                      ₺{Math.abs(acc.balance).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </td>
                  <td style={{ textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                    <div className="flex justify-end gap-2">
                      {!isCustomers && (
                        <button 
                          className="btn btn-primary" 
                          style={{ padding: '0.4rem 0.65rem', borderRadius: 'var(--radius-sm)', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '4px' }}
                          onClick={() => navigate(`/portal/yeni-stok?supplier_id=${acc.id}`)}
                          title="Bu Tedarikçiden Alış Faturası / Ürün Gir"
                        >
                          <FilePlus size={15} />
                          <span className="hide-on-mobile">Fatura Gir</span>
                        </button>
                      )}
                      <button 
                        className="btn btn-secondary" 
                        style={{ padding: '0.4rem', borderRadius: 'var(--radius-sm)' }}
                        onClick={() => navigate(`/portal/cari-detay/${acc.id}`)}
                        title="Hesap Detayı"
                      >
                        <BookOpen size={16} color="var(--color-primary)" />
                      </button>
                      <button 
                        className="btn btn-secondary" 
                        style={{ padding: '0.4rem', borderRadius: 'var(--radius-sm)' }}
                        onClick={() => navigate(`/portal/cari-duzenle/${acc.id}`)}
                        title="Düzenle"
                      >
                        <Edit size={16} />
                      </button>
                      <button 
                        className="btn btn-danger" 
                        style={{ padding: '0.4rem', borderRadius: 'var(--radius-sm)' }}
                        onClick={() => handleDelete(acc.id, acc.name)}
                        title="Sil"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="text-center" style={{ padding: '4rem', color: 'var(--color-text-muted)' }}>
            Kayıt bulunamadı.
          </div>
        )}
      </div>

      {bulkModalOpen &&
        createPortal(
          <div className="modal-overlay" style={{ zIndex: 9999 }} onClick={() => setBulkModalOpen(false)}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '860px' }}>
              <div className="modal-header">
                <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Wallet className="text-primary" size={20} />
                  Toplu Açılış / Devir Bakiyesi Aktarımı ({title})
                </h3>
                <button className="modal-close" onClick={() => setBulkModalOpen(false)}>
                  <X size={22} />
                </button>
              </div>
              <form onSubmit={handleSaveBulkBalances} className="modal-body">
                <div className="flex flex-wrap justify-between items-center gap-4 mb-4">
                  <p className="text-muted" style={{ fontSize: '0.85rem', margin: 0 }}>
                    Sadece bakiye girmek istediğiniz satırları doldurun; boş bırakılanlar atlanır. Bu işlem kasaya nakit olarak yansımaz.
                  </p>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <label className="form-label" style={{ margin: 0, fontSize: '0.85rem' }}>Devir Tarihi:</label>
                    <input
                      type="date"
                      className="form-input"
                      value={bulkDate}
                      onChange={(e) => setBulkDate(e.target.value)}
                      style={{ width: '160px', padding: '0.4rem 0.6rem' }}
                    />
                  </div>
                </div>

                <div style={{ maxHeight: '420px', overflowY: 'auto', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)' }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Cari Unvanı</th>
                        <th style={{ textAlign: 'right' }}>Mevcut Bakiye</th>
                        <th>Bakiye Yönü</th>
                        <th style={{ width: '150px' }}>Açılış Tutarı (₺)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(accounts || []).map((acc) => {
                        const rowVal = bulkRows[acc.id] || {
                          amount: '',
                          direction: isCustomers ? 'customer_debt' : 'supplier_credit',
                        };
                        return (
                          <tr key={acc.id}>
                            <td className="font-bold">{acc.name}</td>
                            <td style={{ textAlign: 'right', fontSize: '0.85rem' }}>
                              ₺{Math.abs(acc.balance).toLocaleString('tr-TR', { minimumFractionDigits: 2 })}
                            </td>
                            <td>
                              <select
                                className="form-input"
                                style={{ padding: '0.35rem 0.5rem', fontSize: '0.85rem' }}
                                value={rowVal.direction}
                                onChange={(e) =>
                                  setBulkRows((prev) => ({
                                    ...prev,
                                    [acc.id]: { ...rowVal, direction: e.target.value },
                                  }))
                                }
                              >
                                {isCustomers ? (
                                  <>
                                    <option value="customer_debt">Bize Borçlu (Alacağımız)</option>
                                    <option value="customer_credit">Alacaklı (Avans)</option>
                                  </>
                                ) : (
                                  <>
                                    <option value="supplier_credit">Tedarikçiye Borcumuz</option>
                                    <option value="supplier_debit">Tedarikçiden Alacağımız</option>
                                  </>
                                )}
                              </select>
                            </td>
                            <td>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                className="form-input"
                                style={{ padding: '0.35rem 0.5rem', fontSize: '0.9rem' }}
                                placeholder="0.00"
                                value={rowVal.amount}
                                onChange={(e) =>
                                  setBulkRows((prev) => ({
                                    ...prev,
                                    [acc.id]: { ...rowVal, amount: e.target.value },
                                  }))
                                }
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="flex justify-end gap-3 mt-4" style={{ justifyContent: 'flex-end' }}>
                  <button type="button" className="btn btn-secondary" onClick={() => setBulkModalOpen(false)}>
                    İptal
                  </button>
                  <button type="submit" className="btn btn-primary" disabled={savingBulk}>
                    <Check size={18} />
                    {savingBulk ? 'Kaydediliyor...' : 'Girilen Bakiyeleri Kaydet'}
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

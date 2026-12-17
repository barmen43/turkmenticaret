import React, { useState, useEffect } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { Save, X, ArrowLeft, Users, Truck } from 'lucide-react';

export default function AccountForm() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const isEditing = !!id;
  const passedType = searchParams.get('type') === 'musteri' ? 'Müşteri' : searchParams.get('type') === 'tedarikci' ? 'Tedarikçi' : 'Müşteri';

  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    account_type: passedType,
    contact_name: '',
    phone: '',
    email: '',
    tax_office: '',
    tax_number: '',
    address: '',
    notes: '',
    risk_limit: 0,
    default_due_days: 0
  });

  const [openingBalance, setOpeningBalance] = useState({
    amount: '',
    direction: passedType === 'Müşteri' ? 'customer_debt' : 'supplier_credit',
    date: new Date().toISOString().split('T')[0],
    due_date: '',
    note: ''
  });

  useEffect(() => {
    if (!isEditing) return;
    let active = true;
    const fetchAccount = async () => {
      try {
        const { data, error } = await supabase
          .from('accounts')
          .select('*')
          .eq('id', id)
          .single();

        if (error) throw error;
        if (data && active) {
          setFormData(data);
        }
      } catch (err) {
        console.error("Hata:", err);
        alert("Cari bilgileri yüklenirken bir hata oluştu.");
      }
    };
    fetchAccount();
    return () => { active = false; };
  }, [id, isEditing]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
    if (name === 'account_type' && !isEditing) {
      setOpeningBalance(prev => ({
        ...prev,
        direction: value === 'Müşteri' ? 'customer_debt' : 'supplier_credit'
      }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      if (isEditing) {
        const { error } = await supabase
          .from('accounts')
          .update({ ...formData, updated_at: new Date() })
          .eq('id', id);
        if (error) throw error;
      } else {
        const { data: createdAcc, error } = await supabase
          .from('accounts')
          .insert([formData])
          .select()
          .single();
        if (error) throw error;

        const openAmt = Number(openingBalance.amount) || 0;
        if (createdAcc && openAmt > 0) {
          const isBorc =
            openingBalance.direction === 'customer_debt' ||
            openingBalance.direction === 'supplier_debit';
          const txDate = openingBalance.date
            ? new Date(`${openingBalance.date}T12:00:00`).toISOString()
            : new Date().toISOString();
          const desc = openingBalance.note?.trim()
            ? `Açılış Bakiyesi: ${openingBalance.note.trim()}`
            : 'Açılış Bakiyesi (Devir)';

          const { error: txErr } = await supabase.from('transactions').insert([{
            account_id: createdAcc.id,
            transaction_type: isBorc ? 'Borç' : 'Alacak',
            amount: openAmt,
            payment_method: 'Nakit',
            transaction_date: txDate,
            due_date: openingBalance.due_date || null,
            description: desc
          }]);
          if (txErr) throw txErr;
        }
      }

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['accounts'] }),
        queryClient.invalidateQueries({ queryKey: ['transactions'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard-stats-v3'] }),
        queryClient.invalidateQueries({ queryKey: ['overdue-customers'] }),
      ]);

      navigate(formData.account_type === 'Müşteri' ? '/portal/musteriler' : '/portal/tedarikciler');
    } catch (err) {
      console.error("Kaydetme hatası:", err);
      alert("Cari kaydedilirken bir hata oluştu. " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const Icon = formData.account_type === 'Müşteri' ? Users : Truck;

  return (
    <div className="animate-fade-in" style={{ maxWidth: '800px', margin: '0 auto' }}>
      <div className="flex items-center gap-4 mb-6">
        <button 
          onClick={() => navigate(-1)} 
          className="btn btn-secondary"
          style={{ padding: '0.5rem' }}
          title="Geri"
        >
          <ArrowLeft size={20} />
        </button>
        <h2 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Icon size={28} className="text-primary" />
          {isEditing ? 'Cari Düzenle' : `Yeni ${formData.account_type} Ekle`}
        </h2>
      </div>

      <form onSubmit={handleSubmit} className="glass-panel" style={{ padding: '2rem' }}>
        
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '2rem' }}>
          {/* Sol Kolon */}
          <div>
            <h3 className="text-primary mb-4" style={{ fontSize: '1.1rem', borderBottom: '1px solid var(--color-border)', paddingBottom: '0.5rem' }}>
              Temel Bilgiler
            </h3>
            
            <div className="form-group">
              <label className="form-label">Cari Türü *</label>
              <select name="account_type" value={formData.account_type} onChange={handleChange} className="form-input" required>
                <option value="Müşteri">Müşteri</option>
                <option value="Tedarikçi">Tedarikçi</option>
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Cari Unvanı / Firma Adı *</label>
              <input type="text" name="name" value={formData.name} onChange={handleChange} className="form-input" required />
            </div>

            <div className="form-group">
              <label className="form-label">Yetkili Kişi</label>
              <input type="text" name="contact_name" value={formData.contact_name} onChange={handleChange} className="form-input" />
            </div>

            <div className="form-group">
              <label className="form-label">Telefon</label>
              <input type="tel" name="phone" value={formData.phone} onChange={handleChange} className="form-input" />
            </div>

            <div className="form-group">
              <label className="form-label">E-posta</label>
              <input type="email" name="email" value={formData.email} onChange={handleChange} className="form-input" />
            </div>
          </div>

          {/* Sağ Kolon */}
          <div>
            <h3 className="text-primary mb-4" style={{ fontSize: '1.1rem', borderBottom: '1px solid var(--color-border)', paddingBottom: '0.5rem' }}>
              Fatura ve Adres Bilgileri
            </h3>
            
            <div className="form-group">
              <label className="form-label">Vergi Dairesi</label>
              <input type="text" name="tax_office" value={formData.tax_office} onChange={handleChange} className="form-input" />
            </div>

            <div className="form-group">
              <label className="form-label">Vergi / T.C. Kimlik Numarası</label>
              <input type="text" name="tax_number" value={formData.tax_number} onChange={handleChange} className="form-input" />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
              <div className="form-group">
                <label className="form-label text-danger">Risk Limiti (₺)</label>
                <input type="number" name="risk_limit" value={formData.risk_limit} onChange={handleChange} className="form-input" min="0" placeholder="Örn: 50000" />
              </div>
              <div className="form-group">
                <label className="form-label text-primary">Vade (Gün)</label>
                <input type="number" name="default_due_days" value={formData.default_due_days} onChange={handleChange} className="form-input" min="0" placeholder="Örn: 30" />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Açık Adres</label>
              <textarea name="address" value={formData.address} onChange={handleChange} className="form-input" rows="3"></textarea>
            </div>

            <div className="form-group">
              <label className="form-label">Notlar</label>
              <textarea name="notes" value={formData.notes} onChange={handleChange} className="form-input" rows="2"></textarea>
            </div>
          </div>
        </div>

        {!isEditing && (
          <div style={{ marginTop: '1.5rem', paddingTop: '1.5rem', borderTop: '1px solid var(--color-border)' }}>
            <h3 className="text-primary mb-2" style={{ fontSize: '1.1rem' }}>
              Açılış / Devir Bakiyesi (Opsiyonel)
            </h3>
            <p className="text-muted mb-4" style={{ fontSize: '0.85rem' }}>
              Eski sisteminizden kalan bakiye varsa buradan doğrudan açılış bakiyesi olarak girebilirsiniz.
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
              <div className="form-group">
                <label className="form-label">Bakiye Yönü</label>
                <select
                  className="form-input"
                  value={openingBalance.direction}
                  onChange={(e) => setOpeningBalance(prev => ({ ...prev, direction: e.target.value }))}
                >
                  {formData.account_type === 'Müşteri' ? (
                    <>
                      <option value="customer_debt">Müşteri Bize Borçlu (Alacağımız)</option>
                      <option value="customer_credit">Müşteri Alacaklı (Borcumuz / Avans)</option>
                    </>
                  ) : (
                    <>
                      <option value="supplier_credit">Tedarikçiye Borcumuz Var</option>
                      <option value="supplier_debit">Tedarikçiden Alacağımız Var (Avans)</option>
                    </>
                  )}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Açılış Bakiyesi (₺)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="form-input"
                  placeholder="0.00"
                  value={openingBalance.amount}
                  onChange={(e) => setOpeningBalance(prev => ({ ...prev, amount: e.target.value }))}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Devir Tarihi</label>
                <input
                  type="date"
                  className="form-input"
                  value={openingBalance.date}
                  onChange={(e) => setOpeningBalance(prev => ({ ...prev, date: e.target.value }))}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Vade Tarihi (Opsiyonel)</label>
                <input
                  type="date"
                  className="form-input"
                  value={openingBalance.due_date}
                  onChange={(e) => setOpeningBalance(prev => ({ ...prev, due_date: e.target.value }))}
                />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">Devir Açıklaması</label>
              <input
                type="text"
                className="form-input"
                placeholder="Örn: Eski sistemden devir bakiyesi"
                value={openingBalance.note}
                onChange={(e) => setOpeningBalance(prev => ({ ...prev, note: e.target.value }))}
              />
            </div>
          </div>
        )}

        <div className="flex justify-end gap-4 mt-4" style={{ paddingTop: '1.5rem', borderTop: '1px solid var(--color-border)' }}>
          <button type="button" onClick={() => navigate(-1)} className="btn btn-secondary">
            <X size={18} />
            İptal
          </button>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            <Save size={18} />
            {loading ? 'Kaydediliyor...' : 'Kaydet'}
          </button>
        </div>

      </form>
    </div>
  );
}

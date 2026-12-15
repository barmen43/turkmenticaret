import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { HelmetProvider } from 'react-helmet-async';
import { queryClient, asyncStoragePersister } from './lib/queryClient';
import { AuthProvider } from './contexts/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import Layout from './components/Layout';
import PublicLayout from './components/PublicLayout';
import Home from './pages/public/Home';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Stocks from './pages/Stocks';
import StockForm from './pages/StockForm';
import Accounts from './pages/Accounts';
import AccountForm from './pages/AccountForm';
import AccountDetail from './pages/AccountDetail';
import Checks from './pages/Checks';
import POS from './pages/POS';
import Returns from './pages/Returns';
import CashRegister from './pages/CashRegister';
import Reports from './pages/Reports';
import Users from './pages/Users';
import './index.css';

// Automatically reload once if a stale PWA/HTML tries to load an outdated JS chunk after deploy
window.addEventListener('vite:preloadError', () => {
  window.location.reload();
});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <HelmetProvider>
      <PersistQueryClientProvider
        client={queryClient}
        persistOptions={{ persister: asyncStoragePersister, maxAge: 1000 * 60 * 60 * 24 * 7 }}
      >
        <BrowserRouter>
          <AuthProvider>
            <Routes>
              {/* Public Website Routes */}
              <Route path="/" element={<PublicLayout />}>
                <Route index element={<Home />} />
              </Route>

              {/* Hidden Admin Login */}
              <Route path="/portal-giris" element={<Login />} />
              
              {/* Protected Admin Routes (moved to /portal) */}
              <Route path="/portal" element={
                <ProtectedRoute>
                  <Layout />
                </ProtectedRoute>
              }>
                <Route index element={<ProtectedRoute requiredPermission="dashboard"><Dashboard /></ProtectedRoute>} />
                <Route path="stoklar" element={<ProtectedRoute requiredPermission="stocks"><Stocks /></ProtectedRoute>} />
                <Route path="yeni-stok" element={<ProtectedRoute requiredPermission="stocks"><StockForm /></ProtectedRoute>} />
                <Route path="stok-duzenle/:id" element={<ProtectedRoute requiredPermission="stocks"><StockForm /></ProtectedRoute>} />
                
                {/* Cari / Tedarikçi Routes */}
                <Route path="musteriler" element={<ProtectedRoute requiredPermission="customers"><Accounts /></ProtectedRoute>} />
                <Route path="tedarikciler" element={<ProtectedRoute requiredPermission="suppliers"><Accounts /></ProtectedRoute>} />
                <Route path="cari-ekle" element={<ProtectedRoute requiredPermission="customers"><AccountForm /></ProtectedRoute>} />
                <Route path="cari-duzenle/:id" element={<ProtectedRoute requiredPermission="customers"><AccountForm /></ProtectedRoute>} />
                <Route path="cari-detay/:id" element={<ProtectedRoute requiredPermission="customers"><AccountDetail /></ProtectedRoute>} />
                <Route path="cekler" element={<ProtectedRoute requiredPermission="checks"><Checks /></ProtectedRoute>} />
                <Route path="satis" element={<ProtectedRoute requiredPermission="pos"><POS /></ProtectedRoute>} />
                <Route path="iade" element={<ProtectedRoute requiredPermission="returns"><Returns /></ProtectedRoute>} />
                <Route path="kasa" element={<ProtectedRoute requiredPermission="cash"><CashRegister /></ProtectedRoute>} />
                <Route path="raporlar" element={<ProtectedRoute requiredPermission="reports"><Reports /></ProtectedRoute>} />
                <Route path="kullanicilar" element={<ProtectedRoute requiredPermission="users"><Users /></ProtectedRoute>} />
              </Route>
            </Routes>
          </AuthProvider>
        </BrowserRouter>
      </PersistQueryClientProvider>
    </HelmetProvider>
  </StrictMode>,
);

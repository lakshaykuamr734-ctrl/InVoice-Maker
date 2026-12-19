import React, { useCallback, useEffect, useState } from 'react';
import { LogOut, Menu, X } from 'lucide-react';
import type { CompanySettings, Invoice, InvoiceStatus, User } from './types';
import { apiFetch, ApiError } from './utils/api';
import { recalculateInvoiceTotals } from './utils/currency';
import { LoginView } from './components/LoginView';
import { InvoicesDashboard } from './components/InvoicesDashboard';
import { InvoiceBuilder } from './components/InvoiceBuilder';
import { AdminPortal } from './components/AdminPortal';

type AppPage = 'dashboard' | 'builder' | 'admin';

function buildNewInvoiceDraft(settings: CompanySettings): Invoice {
  const today = new Date();
  const due = new Date(today.getTime() + 10 * 24 * 60 * 60 * 1000);
  const issueDate = today.toISOString().slice(0, 10);
  const dueDate = due.toISOString().slice(0, 10);

  const items = [
    {
      id: `row_${Date.now()}`,
      description: 'Website Development',
      quantity: 1,
      rate: 10000,
      amount: 10000,
    },
  ];
  const totals = recalculateInvoiceTotals(
    items,
    0,
    settings.defaultTaxPercent,
    settings.defaultCurrency
  );

  return {
    invoiceNumber: settings.nextInvoiceNumber,
    status: 'Draft',
    issueDate,
    dueDate,
    currency: settings.defaultCurrency,
    billedByName: settings.companyName,
    billedByAddress: settings.address,
    billedByEmail: settings.email,
    billedByPhone: settings.phone,
    billedByGst: settings.gstNumber,
    billedToName: '',
    billedToAddress: '',
    billedToEmail: '',
    billedToPhone: '',
    billedToGst: '',
    ...totals,
    notes: settings.defaultNotes,
    terms: settings.defaultTerms,
    bankName: settings.bankName,
    accountNumber: settings.accountNumber,
    ifscCode: settings.ifscCode,
    upiId: settings.upiId,
  };
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [settings, setSettings] = useState<CompanySettings | null>(null);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  const [page, setPage] = useState<AppPage>('dashboard');
  const [editingInvoice, setEditingInvoice] = useState<Invoice | null>(null);
  const [isNewInvoice, setIsNewInvoice] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const loadWorkspaceData = useCallback(async () => {
    setLoadingData(true);
    try {
      const [settingsRes, invoicesRes] = await Promise.all([
        apiFetch<{ settings: CompanySettings }>('/api/settings'),
        apiFetch<{ invoices: Invoice[] }>('/api/invoices'),
      ]);
      setSettings(settingsRes.settings);
      setInvoices(invoicesRes.invoices);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setUser(null);
      }
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiFetch<{ user: User }>('/api/auth/me');
        if (active) {
          setUser(res.user);
        }
      } catch {
        if (active) {
          setUser(null);
        }
      } finally {
        if (active) {
          setAuthChecking(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (user) {
      loadWorkspaceData();
    }
  }, [user, loadWorkspaceData]);

  const handleLoginSuccess = (loggedInUser: User) => {
    setUser(loggedInUser);
    setPage('dashboard');
  };

  const handleLogout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors on logout
    }
    setUser(null);
    setSettings(null);
    setInvoices([]);
    setEditingInvoice(null);
    setPage('dashboard');
  };

  const handleCreateNewInvoice = () => {
    if (!settings) return;
    setEditingInvoice(buildNewInvoiceDraft(settings));
    setIsNewInvoice(true);
    setPage('builder');
    setMobileMenuOpen(false);
  };

  const handleEditInvoice = (invoice: Invoice) => {
    setEditingInvoice(invoice);
    setIsNewInvoice(false);
    setPage('builder');
    setMobileMenuOpen(false);
  };

  const handleDuplicateInvoice = (invoice: Invoice) => {
    if (!settings) return;
    const today = new Date().toISOString().slice(0, 10);
    const due = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const cloned: Invoice = {
      ...invoice,
      id: undefined,
      invoiceNumber: settings.nextInvoiceNumber,
      status: 'Draft',
      issueDate: today,
      dueDate: due,
      items: invoice.items.map((it, idx) => ({
        ...it,
        id: `row_${Date.now()}_${idx}`,
      })),
    };
    setEditingInvoice(cloned);
    setIsNewInvoice(true);
    setPage('builder');
  };

  const handleSaveInvoice = async (draft: Invoice): Promise<Invoice> => {
    if (draft.id) {
      const res = await apiFetch<{ invoice: Invoice }>(`/api/invoices/${draft.id}`, {
        method: 'PUT',
        body: JSON.stringify(draft),
      });
      setInvoices((prev) => prev.map((i) => (i.id === res.invoice.id ? res.invoice : i)));
      setEditingInvoice(res.invoice);
      setIsNewInvoice(false);
      return res.invoice;
    }

    const res = await apiFetch<{ invoice: Invoice }>('/api/invoices', {
      method: 'POST',
      body: JSON.stringify(draft),
    });
    setInvoices((prev) => [res.invoice, ...prev]);
    setEditingInvoice(res.invoice);
    setIsNewInvoice(false);

    const settingsRes = await apiFetch<{ settings: CompanySettings }>('/api/settings');
    setSettings(settingsRes.settings);

    return res.invoice;
  };

  const handleDeleteInvoice = async (id: number) => {
    await apiFetch(`/api/invoices/${id}`, { method: 'DELETE' });
    setInvoices((prev) => prev.filter((i) => i.id !== id));
  };

  const handleStatusChange = async (id: number, status: InvoiceStatus) => {
    const res = await apiFetch<{ invoice: Invoice }>(`/api/invoices/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    setInvoices((prev) => prev.map((i) => (i.id === id ? res.invoice : i)));
  };

  if (authChecking) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-sm font-medium text-slate-500">Verifying session...</div>
      </div>
    );
  }

  if (!user) {
    return <LoginView onSuccess={handleLoginSuccess} />;
  }

  const companyName = settings?.companyName || 'Lakshay Visuals';

  return (
    <div className="app-shell min-h-screen bg-slate-50 flex flex-col">
      {/* Top Navigation Bar */}
      <header className="no-print bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setPage('dashboard')}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer text-left"
          >
            {companyName}
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            <button
              type="button"
              onClick={() => setPage('dashboard')}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                page === 'dashboard'
                  ? 'text-slate-900 underline underline-offset-8 decoration-2 decoration-blue-700'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Invoices
            </button>
            <button
              type="button"
              onClick={handleCreateNewInvoice}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                page === 'builder'
                  ? 'text-slate-900 underline underline-offset-8 decoration-2 decoration-blue-700'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              New Invoice
            </button>
            {user.role === 'admin' && (
              <button
                type="button"
                onClick={() => setPage('admin')}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  page === 'admin'
                    ? 'text-slate-900 underline underline-offset-8 decoration-2 decoration-blue-700'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Admin Portal
              </button>
            )}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline text-xs text-slate-500 whitespace-nowrap">
              {user.fullName} · {user.role === 'admin' ? 'Admin' : 'Team'}
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="hidden md:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              className="md:hidden p-2 text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-1">
            <button
              type="button"
              onClick={() => {
                setPage('dashboard');
                setMobileMenuOpen(false);
              }}
              className="w-full text-left px-3 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-100 rounded-lg"
            >
              Invoices
            </button>
            <button
              type="button"
              onClick={handleCreateNewInvoice}
              className="w-full text-left px-3 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-100 rounded-lg"
            >
              New Invoice
            </button>
            {user.role === 'admin' && (
              <button
                type="button"
                onClick={() => {
                  setPage('admin');
                  setMobileMenuOpen(false);
                }}
                className="w-full text-left px-3 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-100 rounded-lg"
              >
                Admin Portal
              </button>
            )}
            <div className="pt-2 border-t border-slate-100 flex items-center justify-between px-3 py-2">
              <span className="text-xs text-slate-500">
                {user.fullName} · {user.role === 'admin' ? 'Admin' : 'Team'}
              </span>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {!settings ? (
          <div className="py-12 text-center text-sm text-slate-500">
            Loading workspace...
          </div>
        ) : page === 'dashboard' ? (
          <InvoicesDashboard
            invoices={invoices}
            defaultCurrency={settings.defaultCurrency}
            logoDataUrl={settings.logoDataUrl}
            loading={loadingData}
            onCreateNew={handleCreateNewInvoice}
            onEditInvoice={handleEditInvoice}
            onDuplicateInvoice={handleDuplicateInvoice}
            onDeleteInvoice={handleDeleteInvoice}
            onStatusChange={handleStatusChange}
          />
        ) : page === 'builder' && editingInvoice ? (
          <InvoiceBuilder
            key={editingInvoice.id ?? editingInvoice.invoiceNumber}
            initialInvoice={editingInvoice}
            settings={settings}
            isNew={isNewInvoice}
            onSave={handleSaveInvoice}
            onBack={() => setPage('dashboard')}
          />
        ) : (
          <AdminPortal
            currentUser={user}
            settings={settings}
            onSettingsUpdated={setSettings}
          />
        )}
      </main>
    </div>
  );
}

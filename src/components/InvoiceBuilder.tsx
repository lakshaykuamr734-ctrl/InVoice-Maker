import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Download,
  Eye,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import type {
  CompanySettings,
  CurrencyCode,
  Invoice,
  InvoiceLineItem,
  InvoiceStatus,
} from '../types';
import {
  CURRENCY_LIST,
  SAMPLE_SERVICES,
  formatMoney,
  recalculateInvoiceTotals,
} from '../utils/currency';
import { exportInvoicePdf } from '../utils/pdfExport';
import { InvoicePreview } from './InvoicePreview';

interface InvoiceBuilderProps {
  initialInvoice: Invoice;
  settings: CompanySettings;
  isNew: boolean;
  onSave: (invoice: Invoice) => Promise<Invoice>;
  onBack: () => void;
}

export const InvoiceBuilder: React.FC<InvoiceBuilderProps> = ({
  initialInvoice,
  settings,
  isNew,
  onSave,
  onBack,
}) => {
  const [draft, setDraft] = useState<Invoice>(() => {
    const totals = recalculateInvoiceTotals(
      initialInvoice.items,
      initialInvoice.discountPercent,
      initialInvoice.taxPercent,
      initialInvoice.currency
    );
    return { ...initialInvoice, ...totals };
  });

  const [mobileTab, setMobileTab] = useState<'edit' | 'preview'>('edit');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const applyTotals = (
    nextItems: InvoiceLineItem[],
    nextDiscount: number,
    nextTax: number,
    nextCurrency: CurrencyCode,
    patch: Partial<Invoice> = {}
  ) => {
    const computed = recalculateInvoiceTotals(nextItems, nextDiscount, nextTax, nextCurrency);
    setDraft((prev) => ({
      ...prev,
      ...patch,
      currency: nextCurrency,
      ...computed,
    }));
  };

  const handleFieldChange = <K extends keyof Invoice>(field: K, value: Invoice[K]) => {
    setDraft((prev) => ({ ...prev, [field]: value }));
  };

  const handleCurrencyChange = (nextCurrency: CurrencyCode) => {
    applyTotals(draft.items, draft.discountPercent, draft.taxPercent, nextCurrency);
  };

  const handleDiscountChange = (val: string) => {
    const num = val === '' ? 0 : Math.min(100, Math.max(0, Number(val) || 0));
    applyTotals(draft.items, num, draft.taxPercent, draft.currency);
  };

  const handleTaxChange = (val: string) => {
    const num = val === '' ? 0 : Math.min(100, Math.max(0, Number(val) || 0));
    applyTotals(draft.items, draft.discountPercent, num, draft.currency);
  };

  const handleItemChange = (
    index: number,
    field: 'description' | 'quantity' | 'rate',
    value: string
  ) => {
    const nextItems = draft.items.map((item, idx) => {
      if (idx !== index) return item;
      if (field === 'description') {
        return { ...item, description: value };
      }
      const numeric = value === '' ? 0 : Math.max(0, Number(value) || 0);
      return { ...item, [field]: numeric };
    });
    applyTotals(nextItems, draft.discountPercent, draft.taxPercent, draft.currency);
  };

  const handleAddRow = () => {
    const newRow: InvoiceLineItem = {
      id: `row_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      description: '',
      quantity: 1,
      rate: 0,
      amount: 0,
    };
    applyTotals(
      [...draft.items, newRow],
      draft.discountPercent,
      draft.taxPercent,
      draft.currency
    );
  };

  const handleDeleteRow = (index: number) => {
    if (draft.items.length <= 1) {
      setFeedback({
        type: 'error',
        text: 'At least one service row is required in an invoice.',
      });
      return;
    }
    const nextItems = draft.items.filter((_, idx) => idx !== index);
    applyTotals(nextItems, draft.discountPercent, draft.taxPercent, draft.currency);
  };

  const handleResetBilledBy = () => {
    setDraft((prev) => ({
      ...prev,
      billedByName: settings.companyName,
      billedByAddress: settings.address,
      billedByEmail: settings.email,
      billedByPhone: settings.phone,
      billedByGst: settings.gstNumber,
    }));
  };

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setFeedback(null);

    if (!draft.billedByName.trim() || !draft.billedToName.trim()) {
      setFeedback({
        type: 'error',
        text: 'Billed By and Billed To (client name) are required.',
      });
      return;
    }
    if (draft.items.some((it) => !it.description.trim())) {
      setFeedback({
        type: 'error',
        text: 'Please enter a service description for every row.',
      });
      return;
    }

    setSaving(true);
    try {
      const saved = await onSave(draft);
      setDraft(saved);
      setFeedback({
        type: 'success',
        text: `Invoice ${saved.invoiceNumber} saved successfully.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save invoice.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handlePrint = () => {
    setFeedback(null);
    let beforePrintFired = false;
    const onBeforePrint = () => {
      beforePrintFired = true;
    };
    window.addEventListener('beforeprint', onBeforePrint, { once: true });

    try {
      window.print();
    } catch {
      // Handled by fallback below
    }

    window.setTimeout(() => {
      window.removeEventListener('beforeprint', onBeforePrint);
      if (!beforePrintFired) {
        exportInvoicePdf(draft, settings.logoDataUrl, { autoPrint: true });
        setFeedback({
          type: 'success',
          text: 'Direct browser print is restricted in this preview frame. A print-ready PDF has been downloaded so you can print directly.',
        });
      }
    }, 350);
  };

  const liveNumberLabel = useMemo(() => {
    if (draft.id) return draft.invoiceNumber;
    return `${settings.nextInvoiceNumber} (Auto)`;
  }, [draft.id, draft.invoiceNumber, settings.nextInvoiceNumber]);

  return (
    <div className="space-y-5">
      {/* Builder Toolbar */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>

          <div className="min-w-0">
            <h1 className="font-display text-lg font-bold text-slate-900 truncate">
              {isNew && !draft.id ? 'Create New Invoice' : `Invoice ${draft.invoiceNumber}`}
            </h1>
            <p className="text-xs text-slate-500 font-mono-tabular truncate">
              {liveNumberLabel} · {draft.currency} · {draft.status}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Mobile Edit / Preview switch */}
          <div className="flex lg:hidden items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setMobileTab('edit')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mobileTab === 'edit' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Edit
            </button>
            <button
              type="button"
              onClick={() => setMobileTab('preview')}
              className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mobileTab === 'preview' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Preview</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handlePrint}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Print</span>
          </button>

          <button
            type="button"
            onClick={() => exportInvoicePdf(draft, settings.logoDataUrl)}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Download PDF</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave()}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Invoice'}</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`no-print px-4 py-3 rounded-lg border text-xs font-medium ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Form Editor */}
        <form
          onSubmit={handleSave}
          className={`no-print space-y-6 lg:col-span-6 ${
            mobileTab === 'preview' ? 'hidden lg:block' : ''
          }`}
        >
          {/* Invoice Details & Currency */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-base font-bold text-slate-900">
              Invoice Details & Currency
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Invoice Number
                </label>
                <input
                  type="text"
                  readOnly
                  value={draft.id ? draft.invoiceNumber : settings.nextInvoiceNumber}
                  className="w-full min-h-[40px] px-3 py-2 text-sm font-mono-tabular bg-slate-50 text-slate-700 border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Payment Status
                </label>
                <select
                  value={draft.status}
                  onChange={(e) => handleFieldChange('status', e.target.value as InvoiceStatus)}
                  className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="Draft">Draft</option>
                  <option value="Sent">Sent</option>
                  <option value="Paid">Paid</option>
                  <option value="Overdue">Overdue</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Currency
                </label>
                <select
                  value={draft.currency}
                  onChange={(e) => handleCurrencyChange(e.target.value as CurrencyCode)}
                  className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  {CURRENCY_LIST.map((cur) => (
                    <option key={cur.code} value={cur.code}>
                      {cur.label} - {cur.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Issue Date
                </label>
                <input
                  type="date"
                  value={draft.issueDate}
                  onChange={(e) => handleFieldChange('issueDate', e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Due Date
                </label>
                <input
                  type="date"
                  value={draft.dueDate}
                  onChange={(e) => handleFieldChange('dueDate', e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>
          </section>

          {/* Billed By & Billed To */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-base font-bold text-slate-900">Billed By</h2>
                <button
                  type="button"
                  onClick={handleResetBilledBy}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset to Defaults</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Company / Sender Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={draft.billedByName}
                    onChange={(e) => handleFieldChange('billedByName', e.target.value)}
                    placeholder="Lakshay Visuals"
                    className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    value={draft.billedByEmail}
                    onChange={(e) => handleFieldChange('billedByEmail', e.target.value)}
                    placeholder="billing@lakshayvisuals.in"
                    className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Phone
                  </label>
                  <input
                    type="text"
                    value={draft.billedByPhone}
                    onChange={(e) => handleFieldChange('billedByPhone', e.target.value)}
                    placeholder="+91 98110 45210"
                    className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Address
                  </label>
                  <textarea
                    rows={2}
                    value={draft.billedByAddress}
                    onChange={(e) => handleFieldChange('billedByAddress', e.target.value)}
                    placeholder="Studio address"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    GST Number (Optional)
                  </label>
                  <input
                    type="text"
                    value={draft.billedByGst}
                    onChange={(e) => handleFieldChange('billedByGst', e.target.value)}
                    placeholder="e.g. 06AABCL1234F1Z5"
                    className="w-full min-h-[40px] px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>
            </div>

            <div className="pt-5 border-t border-slate-200 space-y-4">
              <h2 className="font-display text-base font-bold text-slate-900">Billed To</h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Client Name / Business *
                  </label>
                  <input
                    type="text"
                    required
                    value={draft.billedToName}
                    onChange={(e) => handleFieldChange('billedToName', e.target.value)}
                    placeholder="Enter client or company name"
                    className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Client Email
                  </label>
                  <input
                    type="email"
                    value={draft.billedToEmail}
                    onChange={(e) => handleFieldChange('billedToEmail', e.target.value)}
                    placeholder="client@company.com"
                    className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Client Phone
                  </label>
                  <input
                    type="text"
                    value={draft.billedToPhone}
                    onChange={(e) => handleFieldChange('billedToPhone', e.target.value)}
                    placeholder="+91 98..."
                    className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Client Address
                  </label>
                  <textarea
                    rows={2}
                    value={draft.billedToAddress}
                    onChange={(e) => handleFieldChange('billedToAddress', e.target.value)}
                    placeholder="Client billing address"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Client GST Number (Optional)
                  </label>
                  <input
                    type="text"
                    value={draft.billedToGst}
                    onChange={(e) => handleFieldChange('billedToGst', e.target.value)}
                    placeholder="Optional client GSTIN"
                    className="w-full min-h-[40px] px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Services Table */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-base font-bold text-slate-900">
                Services & Line Items
              </h2>
              <button
                type="button"
                onClick={handleAddRow}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Row</span>
              </button>
            </div>

            <datalist id="lv-sample-services">
              {SAMPLE_SERVICES.map((svc) => (
                <option key={svc} value={svc} />
              ))}
            </datalist>

            <div className="space-y-3">
              {draft.items.map((item, idx) => (
                <div
                  key={item.id}
                  className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1">
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Item {idx + 1} - Service Description
                      </label>
                      <input
                        type="text"
                        list="lv-sample-services"
                        required
                        value={item.description}
                        onChange={(e) => handleItemChange(idx, 'description', e.target.value)}
                        placeholder="e.g. Website Development, Logo Design, Hosting"
                        className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteRow(idx)}
                      title="Delete row"
                      aria-label={`Delete row ${idx + 1}`}
                      className="mt-6 min-h-[40px] px-2.5 inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:bg-red-50 border border-transparent hover:border-red-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span className="hidden sm:inline">Delete</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Quantity
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={item.quantity}
                        onChange={(e) => handleItemChange(idx, 'quantity', e.target.value)}
                        className="w-full min-h-[40px] px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Rate ({draft.currency})
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={item.rate}
                        onChange={(e) => handleItemChange(idx, 'rate', e.target.value)}
                        className="w-full min-h-[40px] px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Amount
                      </label>
                      <div className="min-h-[40px] px-3 py-2 text-sm font-mono-tabular font-semibold text-slate-900 bg-slate-100 border border-slate-200 rounded-lg flex items-center justify-end whitespace-nowrap overflow-hidden">
                        {formatMoney(item.amount, draft.currency)}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Discount & Tax/GST */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-base font-bold text-slate-900">
              Discount & Tax / GST
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Discount % (Optional)
                </label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  value={draft.discountPercent}
                  onChange={(e) => handleDiscountChange(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tax / GST % (Optional)
                </label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  value={draft.taxPercent}
                  onChange={(e) => handleTaxChange(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 space-y-2 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span className="font-mono-tabular font-medium text-slate-900">
                  {formatMoney(draft.subtotal, draft.currency)}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Discount ({draft.discountPercent}%)</span>
                <span className="font-mono-tabular font-medium text-emerald-700">
                  -{formatMoney(draft.discountAmount, draft.currency)}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Tax / GST ({draft.taxPercent}%)</span>
                <span className="font-mono-tabular font-medium text-slate-900">
                  {formatMoney(draft.taxAmount, draft.currency)}
                </span>
              </div>
              <div className="pt-2 border-t border-slate-200 flex justify-between font-bold text-base text-slate-900">
                <span>Grand Total</span>
                <span className="font-mono-tabular text-blue-700">
                  {formatMoney(draft.grandTotal, draft.currency)}
                </span>
              </div>
              <p className="text-xs text-slate-600 pt-1">
                <span className="font-semibold text-slate-700">Amount in Words: </span>
                {draft.amountInWords}
              </p>
            </div>
          </section>

          {/* Notes, Terms & Payment Details */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-base font-bold text-slate-900">
              Payment Details, Notes & Terms
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Bank Name
                </label>
                <input
                  type="text"
                  value={draft.bankName}
                  onChange={(e) => handleFieldChange('bankName', e.target.value)}
                  placeholder="e.g. HDFC Bank"
                  className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Account Number
                </label>
                <input
                  type="text"
                  value={draft.accountNumber}
                  onChange={(e) => handleFieldChange('accountNumber', e.target.value)}
                  placeholder="Account number"
                  className="w-full min-h-[40px] px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  IFSC Code
                </label>
                <input
                  type="text"
                  value={draft.ifscCode}
                  onChange={(e) => handleFieldChange('ifscCode', e.target.value)}
                  placeholder="e.g. HDFC0001245"
                  className="w-full min-h-[40px] px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  UPI ID
                </label>
                <input
                  type="text"
                  value={draft.upiId}
                  onChange={(e) => handleFieldChange('upiId', e.target.value)}
                  placeholder="e.g. lakshayvisuals@hdfcbank"
                  className="w-full min-h-[40px] px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Notes
                </label>
                <textarea
                  rows={2}
                  value={draft.notes}
                  onChange={(e) => handleFieldChange('notes', e.target.value)}
                  placeholder="Additional notes for the client"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Terms & Conditions
                </label>
                <textarea
                  rows={3}
                  value={draft.terms}
                  onChange={(e) => handleFieldChange('terms', e.target.value)}
                  placeholder="Payment and delivery terms"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>
          </section>
        </form>

        {/* Right: Sticky Live A4 Preview */}
        <div
          className={`print-sheet-wrapper lg:col-span-6 lg:sticky lg:top-6 ${
            mobileTab === 'edit' ? 'hidden lg:block' : ''
          }`}
        >
          <div className="no-print mb-2.5 flex items-center justify-between text-xs text-slate-500 px-1">
            <span className="font-semibold text-slate-700">Live Invoice Preview (A4)</span>
            <span>Updates as you type</span>
          </div>
          <InvoicePreview invoice={draft} logoDataUrl={settings.logoDataUrl} />
        </div>
      </div>
    </div>
  );
};

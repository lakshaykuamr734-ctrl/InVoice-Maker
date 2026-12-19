import React, { useMemo, useState } from 'react';
import { Copy, Download, FilePlus2, Pencil, Search, Trash2 } from 'lucide-react';
import type { CurrencyCode, Invoice, InvoiceStatus } from '../types';
import { formatMoney } from '../utils/currency';
import { exportInvoicePdf } from '../utils/pdfExport';

interface InvoicesDashboardProps {
  invoices: Invoice[];
  defaultCurrency: CurrencyCode;
  logoDataUrl: string;
  loading: boolean;
  onCreateNew: () => void;
  onEditInvoice: (invoice: Invoice) => void;
  onDuplicateInvoice: (invoice: Invoice) => void;
  onDeleteInvoice: (id: number) => Promise<void>;
  onStatusChange: (id: number, status: InvoiceStatus) => Promise<void>;
}

const STATUS_FILTERS: Array<'All' | InvoiceStatus> = ['All', 'Draft', 'Sent', 'Paid', 'Overdue'];

export const InvoicesDashboard: React.FC<InvoicesDashboardProps> = ({
  invoices,
  defaultCurrency,
  logoDataUrl,
  loading,
  onCreateNew,
  onEditInvoice,
  onDuplicateInvoice,
  onDeleteInvoice,
  onStatusChange,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | InvoiceStatus>('All');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (statusFilter !== 'All' && inv.status !== statusFilter) return false;
      if (!q) return true;
      return (
        inv.invoiceNumber.toLowerCase().includes(q) ||
        inv.billedToName.toLowerCase().includes(q) ||
        (inv.billedToEmail || '').toLowerCase().includes(q)
      );
    });
  }, [invoices, search, statusFilter]);

  const metrics = useMemo(() => {
    const totalCount = invoices.length;
    const paidCount = invoices.filter((i) => i.status === 'Paid').length;
    const pendingCount = invoices.filter((i) => i.status === 'Sent' || i.status === 'Overdue').length;
    const primaryCurrInvoices = invoices.filter((i) => i.currency === defaultCurrency);
    const totalPrimaryBilled = primaryCurrInvoices.reduce((s, i) => s + i.grandTotal, 0);
    const totalPrimaryPaid = primaryCurrInvoices
      .filter((i) => i.status === 'Paid')
      .reduce((s, i) => s + i.grandTotal, 0);

    return {
      totalCount,
      paidCount,
      pendingCount,
      totalPrimaryBilled,
      totalPrimaryPaid,
    };
  }, [invoices, defaultCurrency]);

  const handleStatusSelect = async (id: number, nextStatus: InvoiceStatus) => {
    setBusyId(id);
    try {
      await onStatusChange(id, nextStatus);
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: number) => {
    setBusyId(id);
    try {
      await onDeleteInvoice(id);
      setConfirmDeleteId(null);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            Invoices
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Create, manage, preview, and export client invoices.
          </p>
        </div>

        <button
          type="button"
          onClick={onCreateNew}
          className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FilePlus2 className="w-4 h-4" />
          <span>New Invoice</span>
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Total Invoices</p>
          <p className="mt-1.5 text-2xl font-bold font-mono-tabular text-slate-900">
            {metrics.totalCount}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Paid / Pending</p>
          <p className="mt-1.5 text-2xl font-bold font-mono-tabular text-slate-900">
            {metrics.paidCount}{' '}
            <span className="text-sm font-normal text-slate-400">
              / {metrics.pendingCount} pending
            </span>
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Total Billed ({defaultCurrency})</p>
          <p className="mt-1.5 text-2xl font-bold font-mono-tabular text-slate-900">
            {formatMoney(metrics.totalPrimaryBilled, defaultCurrency)}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Collected ({defaultCurrency})</p>
          <p className="mt-1.5 text-2xl font-bold font-mono-tabular text-emerald-700">
            {formatMoney(metrics.totalPrimaryPaid, defaultCurrency)}
          </p>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {STATUS_FILTERS.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === st
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by invoice # or client name..."
              className="w-full min-h-[40px] pl-9 pr-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((row) => (
              <div key={row} className="h-11 bg-slate-100 rounded-md animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center">
            <p className="font-display text-base font-semibold text-slate-900">
              {invoices.length === 0
                ? 'No invoices created yet'
                : 'No invoices match your search or filter'}
            </p>
            <p className="mt-1 text-sm text-slate-500">
              {invoices.length === 0
                ? 'Create your first invoice to preview and export as a PDF.'
                : 'Try clearing your search query or switching the status filter.'}
            </p>
            <button
              type="button"
              onClick={
                invoices.length === 0
                  ? onCreateNew
                  : () => {
                      setSearch('');
                      setStatusFilter('All');
                    }
              }
              className="mt-4 min-h-[40px] inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            >
              {invoices.length === 0 ? 'Create First Invoice' : 'Reset Filters'}
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
                  <th className="py-3 px-4 whitespace-nowrap">Invoice #</th>
                  <th className="py-3 px-4">Client (Billed To)</th>
                  <th className="py-3 px-4 whitespace-nowrap">Issue / Due Date</th>
                  <th className="py-3 px-4 whitespace-nowrap">Status</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Grand Total</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filtered.map((inv) => {
                  const statusColor =
                    inv.status === 'Paid'
                      ? 'text-emerald-700'
                      : inv.status === 'Sent'
                        ? 'text-amber-700'
                        : inv.status === 'Overdue'
                          ? 'text-red-700'
                          : 'text-slate-600';

                  return (
                    <tr
                      key={inv.id ?? inv.invoiceNumber}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-3 px-4 font-mono-tabular font-semibold text-slate-900 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onEditInvoice(inv)}
                          className="hover:text-blue-700 hover:underline cursor-pointer text-left"
                        >
                          {inv.invoiceNumber}
                        </button>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900 truncate max-w-[240px]">
                          {inv.billedToName}
                        </p>
                        {inv.billedToEmail && (
                          <p className="text-xs text-slate-500 truncate max-w-[240px]">
                            {inv.billedToEmail}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 font-mono-tabular whitespace-nowrap">
                        <span>{inv.issueDate}</span>
                        <span className="text-slate-400 mx-1">/</span>
                        <span>{inv.dueDate}</span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <select
                          aria-label={`Status for ${inv.invoiceNumber}`}
                          disabled={busyId === inv.id}
                          value={inv.status}
                          onChange={(e) =>
                            inv.id &&
                            handleStatusSelect(inv.id, e.target.value as InvoiceStatus)
                          }
                          className={`text-xs font-semibold bg-transparent border border-slate-200 rounded-md px-2 py-1 focus:outline-none focus:ring-2 focus:ring-blue-600 cursor-pointer ${statusColor}`}
                        >
                          <option value="Draft">Draft</option>
                          <option value="Sent">Sent</option>
                          <option value="Paid">Paid</option>
                          <option value="Overdue">Overdue</option>
                        </select>
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular font-semibold text-slate-900 whitespace-nowrap">
                        {formatMoney(inv.grandTotal, inv.currency)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => onEditInvoice(inv)}
                            title="Edit & Preview"
                            className="p-2 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded-md transition-colors cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDuplicateInvoice(inv)}
                            title="Duplicate Invoice"
                            className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => exportInvoicePdf(inv, logoDataUrl)}
                            title="Download PDF"
                            className="p-2 text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 rounded-md transition-colors cursor-pointer"
                          >
                            <Download className="w-4 h-4" />
                          </button>
                          {inv.id && confirmDeleteId === inv.id ? (
                            <button
                              type="button"
                              disabled={busyId === inv.id}
                              onClick={() => inv.id && handleDelete(inv.id)}
                              className="px-2.5 py-1 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-md transition-colors cursor-pointer"
                            >
                              Confirm
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => inv.id && setConfirmDeleteId(inv.id)}
                              title="Delete Invoice"
                              className="p-2 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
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
    </div>
  );
};

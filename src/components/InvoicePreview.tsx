import React from 'react';
import { CheckCircle2, Clock, AlertCircle, FileText } from 'lucide-react';
import type { Invoice, InvoiceStatus } from '../types';
import { formatMoney } from '../utils/currency';
import { BrandMark } from './BrandMark';

interface InvoicePreviewProps {
  invoice: Invoice;
  logoDataUrl?: string;
}

const STATUS_BADGE_MAP: Record<
  InvoiceStatus,
  {
    label: string;
    subtext: string;
    classes: string;
    Icon: React.FC<{ className?: string }>;
  }
> = {
  Paid: {
    label: 'PAID',
    subtext: 'Payment Received',
    classes: 'bg-emerald-50 text-emerald-800 border-emerald-600',
    Icon: CheckCircle2,
  },
  Sent: {
    label: 'SENT',
    subtext: 'Awaiting Payment',
    classes: 'bg-amber-50 text-amber-800 border-amber-500',
    Icon: Clock,
  },
  Overdue: {
    label: 'OVERDUE',
    subtext: 'Payment Overdue',
    classes: 'bg-red-50 text-red-800 border-red-600',
    Icon: AlertCircle,
  },
  Draft: {
    label: 'DRAFT',
    subtext: 'Not Issued',
    classes: 'bg-slate-100 text-slate-700 border-slate-400',
    Icon: FileText,
  },
};

export const InvoicePreview: React.FC<InvoicePreviewProps> = ({ invoice, logoDataUrl }) => {
  const badge = STATUS_BADGE_MAP[invoice.status] || STATUS_BADGE_MAP.Draft;
  const StatusIcon = badge.Icon;

  return (
    <div className="print-only-sheet bg-white border border-slate-200 rounded-xl overflow-hidden text-slate-900 shadow-sm">
      {/* Top Document Accent Bar */}
      <div className="h-1.5 w-full bg-slate-900" />

      <div className="p-6 sm:p-10">
        {/* Letterhead & Invoice Meta */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6 pb-7 border-b border-slate-200">
          <div className="flex items-start gap-4 max-w-md">
            <BrandMark
              logoDataUrl={logoDataUrl}
              companyName={invoice.billedByName || 'Lakshay Visuals'}
              sizeClass="w-14 h-14"
            />
            <div className="min-w-0">
              <h2 className="font-display text-xl font-bold text-slate-900 tracking-tight break-words">
                {invoice.billedByName || 'Lakshay Visuals'}
              </h2>
              {invoice.billedByAddress && (
                <p className="mt-1 text-xs text-slate-600 whitespace-pre-line leading-relaxed">
                  {invoice.billedByAddress}
                </p>
              )}
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600">
                {invoice.billedByEmail && <span>{invoice.billedByEmail}</span>}
                {invoice.billedByEmail && invoice.billedByPhone && (
                  <span aria-hidden="true">·</span>
                )}
                {invoice.billedByPhone && (
                  <span className="tabular-nums">{invoice.billedByPhone}</span>
                )}
              </div>
              {invoice.billedByGst && (
                <p className="mt-1 text-xs font-mono-tabular font-medium text-slate-700">
                  GSTIN: {invoice.billedByGst}
                </p>
              )}
            </div>
          </div>

          <div className="sm:text-right shrink-0 flex flex-col sm:items-end">
            <p className="font-display text-2xl font-extrabold tracking-tight text-slate-900">
              {invoice.billedByGst ? 'TAX INVOICE' : 'INVOICE'}
            </p>
            <p className="mt-1 text-sm font-mono-tabular font-semibold text-blue-700">
              {invoice.invoiceNumber || 'AUTO-GENERATED'}
            </p>

            {/* Dynamic Status Stamp Badge */}
            <div
              className={`mt-3 inline-flex items-center gap-1.5 px-3 py-1 rounded border-2 font-display text-xs font-extrabold tracking-wider ${badge.classes}`}
            >
              <StatusIcon className="w-3.5 h-3.5 shrink-0" />
              <span>{badge.label}</span>
            </div>
            {invoice.status === 'Paid' && (
              <p className="mt-1 text-[11px] font-semibold text-emerald-700">
                Payment Received in Full
              </p>
            )}

            <div className="mt-3 space-y-1 text-xs text-slate-600">
              <p className="tabular-nums">
                <span className="text-slate-400">Issue Date: </span>
                <span className="font-semibold text-slate-900">{invoice.issueDate}</span>
              </p>
              <p className="tabular-nums">
                <span className="text-slate-400">Due Date: </span>
                <span className="font-semibold text-slate-900">{invoice.dueDate}</span>
              </p>
            </div>
          </div>
        </div>

        {/* Billed By & Billed To */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 py-6 border-b border-slate-200">
          <div className="p-4 bg-slate-50/70 border border-slate-200/80 rounded-lg">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Billed By
            </p>
            <p className="mt-1.5 text-sm font-bold text-slate-900">
              {invoice.billedByName || '-'}
            </p>
            {invoice.billedByAddress && (
              <p className="mt-1 text-xs text-slate-600 whitespace-pre-line leading-relaxed">
                {invoice.billedByAddress}
              </p>
            )}
            <div className="mt-2 space-y-0.5 text-xs text-slate-600">
              {invoice.billedByEmail && <p>{invoice.billedByEmail}</p>}
              {invoice.billedByPhone && <p className="tabular-nums">{invoice.billedByPhone}</p>}
              {invoice.billedByGst && (
                <p className="font-mono-tabular text-slate-700">GSTIN: {invoice.billedByGst}</p>
              )}
            </div>
          </div>

          <div className="p-4 bg-slate-50/70 border border-slate-200/80 rounded-lg">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Billed To
            </p>
            <p className="mt-1.5 text-sm font-bold text-slate-900">
              {invoice.billedToName || 'Client Name'}
            </p>
            {invoice.billedToAddress && (
              <p className="mt-1 text-xs text-slate-600 whitespace-pre-line leading-relaxed">
                {invoice.billedToAddress}
              </p>
            )}
            <div className="mt-2 space-y-0.5 text-xs text-slate-600">
              {invoice.billedToEmail && <p>{invoice.billedToEmail}</p>}
              {invoice.billedToPhone && <p className="tabular-nums">{invoice.billedToPhone}</p>}
              {invoice.billedToGst && (
                <p className="font-mono-tabular text-slate-700">GSTIN: {invoice.billedToGst}</p>
              )}
            </div>
          </div>
        </div>

        {/* Services Table */}
        <div className="py-6">
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-900 text-white text-xs">
                  <th className="py-3 px-3.5 font-semibold w-10">#</th>
                  <th className="py-3 px-3.5 font-semibold">Service Description</th>
                  <th className="py-3 px-3.5 font-semibold text-right w-16">Qty</th>
                  <th className="py-3 px-3.5 font-semibold text-right w-32">Rate</th>
                  <th className="py-3 px-3.5 font-semibold text-right w-36">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs sm:text-sm">
                {invoice.items.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-400">
                      No service items added.
                    </td>
                  </tr>
                ) : (
                  invoice.items.map((item, idx) => (
                    <tr key={item.id} className={idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}>
                      <td className="py-3 px-3.5 text-slate-500 font-mono-tabular align-top">
                        {idx + 1}
                      </td>
                      <td className="py-3 px-3.5 text-slate-900 font-medium break-words align-top">
                        {item.description || 'Untitled Service'}
                      </td>
                      <td className="py-3 px-3.5 text-right text-slate-700 font-mono-tabular align-top">
                        {item.quantity}
                      </td>
                      <td className="py-3 px-3.5 text-right text-slate-700 font-mono-tabular align-top whitespace-nowrap">
                        {formatMoney(item.rate, invoice.currency)}
                      </td>
                      <td className="py-3 px-3.5 text-right font-semibold text-slate-900 font-mono-tabular align-top whitespace-nowrap">
                        {formatMoney(item.amount, invoice.currency)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Amount in Words & Totals Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 pt-2 pb-7 border-b border-slate-200 items-start">
          <div className="sm:col-span-7 space-y-3">
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Total Amount in Words
              </p>
              <p className="mt-1 text-sm font-semibold text-slate-900 leading-snug">
                {invoice.amountInWords || 'Rupees Zero Only'}
              </p>
            </div>
            <p className="text-xs text-slate-500">
              Payment Status:{' '}
              <span
                className={`font-semibold ${
                  invoice.status === 'Paid'
                    ? 'text-emerald-700'
                    : invoice.status === 'Overdue'
                      ? 'text-red-700'
                      : invoice.status === 'Sent'
                        ? 'text-amber-700'
                        : 'text-slate-700'
                }`}
              >
                {badge.label} ({badge.subtext})
              </span>
            </p>
          </div>

          <div className="sm:col-span-5 bg-slate-50/70 border border-slate-200 rounded-lg p-4 space-y-2.5 text-xs sm:text-sm">
            <div className="flex items-center justify-between text-slate-600">
              <span>Subtotal</span>
              <span className="font-mono-tabular font-medium text-slate-900">
                {formatMoney(invoice.subtotal, invoice.currency)}
              </span>
            </div>

            {invoice.discountPercent > 0 && (
              <div className="flex items-center justify-between text-slate-600">
                <span>Discount ({invoice.discountPercent}%)</span>
                <span className="font-mono-tabular font-medium text-emerald-700">
                  -{formatMoney(invoice.discountAmount, invoice.currency)}
                </span>
              </div>
            )}

            {invoice.taxPercent > 0 && (
              <div className="flex items-center justify-between text-slate-600">
                <span>Tax / GST ({invoice.taxPercent}%)</span>
                <span className="font-mono-tabular font-medium text-slate-900">
                  {formatMoney(invoice.taxAmount, invoice.currency)}
                </span>
              </div>
            )}

            <div className="pt-2.5 border-t border-slate-300 flex items-center justify-between">
              <span className="font-display font-bold text-slate-900">
                {invoice.status === 'Paid' ? 'Total Paid' : 'Total Due'}
              </span>
              <span className="font-mono-tabular text-base sm:text-lg font-bold text-slate-900">
                {formatMoney(invoice.grandTotal, invoice.currency)}
              </span>
            </div>
          </div>
        </div>

        {/* Payment Details & Notes / Terms */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-6 text-xs">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Payment Details
            </p>
            <div className="mt-2 space-y-1 text-slate-700">
              {invoice.bankName && (
                <p>
                  <span className="text-slate-500">Bank: </span>
                  <span className="font-medium text-slate-900">{invoice.bankName}</span>
                </p>
              )}
              {invoice.accountNumber && (
                <p className="font-mono-tabular">
                  <span className="text-slate-500 font-sans">Account No: </span>
                  <span className="font-medium text-slate-900">{invoice.accountNumber}</span>
                </p>
              )}
              {invoice.ifscCode && (
                <p className="font-mono-tabular">
                  <span className="text-slate-500 font-sans">IFSC Code: </span>
                  <span className="font-medium text-slate-900">{invoice.ifscCode}</span>
                </p>
              )}
              {invoice.upiId && (
                <p className="font-mono-tabular">
                  <span className="text-slate-500 font-sans">UPI ID: </span>
                  <span className="font-medium text-slate-900">{invoice.upiId}</span>
                </p>
              )}
              {!invoice.bankName &&
                !invoice.accountNumber &&
                !invoice.ifscCode &&
                !invoice.upiId && (
                  <p className="text-slate-400">Payment details not specified.</p>
                )}
            </div>
          </div>

          <div className="space-y-3">
            {invoice.notes && (
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Notes
                </p>
                <p className="mt-1 text-slate-700 whitespace-pre-line leading-relaxed">
                  {invoice.notes}
                </p>
              </div>
            )}
            {invoice.terms && (
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Terms & Conditions
                </p>
                <p className="mt-1 text-slate-700 whitespace-pre-line leading-relaxed">
                  {invoice.terms}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Authentic Signatory & Computer-Generated Footer */}
        <div className="mt-8 pt-5 border-t border-slate-200 flex flex-col sm:flex-row sm:items-end justify-between gap-4 text-xs text-slate-500">
          <p>This is a computer-generated invoice and does not require a physical signature.</p>
          <div className="sm:text-right">
            <p className="font-semibold text-slate-800">
              For {invoice.billedByName || 'Lakshay Visuals'}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400">Authorized Billing Desk</p>
          </div>
        </div>
      </div>
    </div>
  );
};

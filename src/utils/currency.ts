import type { CurrencyCode, InvoiceLineItem } from '../types';

export interface CurrencyMeta {
  code: CurrencyCode;
  name: string;
  label: string;
  symbol: string;
  pdfSymbol: string;
  majorUnit: string;
  minorUnit: string;
  locale: string;
}

export const CURRENCIES: Record<CurrencyCode, CurrencyMeta> = {
  INR: {
    code: 'INR',
    name: 'Indian Rupee',
    label: 'INR (Rs)',
    symbol: 'Rs. ',
    pdfSymbol: 'Rs. ',
    majorUnit: 'Rupees',
    minorUnit: 'Paise',
    locale: 'en-IN',
  },
  USD: {
    code: 'USD',
    name: 'US Dollar',
    label: 'USD ($)',
    symbol: '$',
    pdfSymbol: '$',
    majorUnit: 'US Dollars',
    minorUnit: 'Cents',
    locale: 'en-US',
  },
  EUR: {
    code: 'EUR',
    name: 'Euro',
    label: 'EUR (€)',
    symbol: '€',
    pdfSymbol: 'EUR ',
    majorUnit: 'Euros',
    minorUnit: 'Cents',
    locale: 'en-IE',
  },
  GBP: {
    code: 'GBP',
    name: 'British Pound',
    label: 'GBP (£)',
    symbol: '£',
    pdfSymbol: 'GBP ',
    majorUnit: 'British Pounds',
    minorUnit: 'Pence',
    locale: 'en-GB',
  },
  AED: {
    code: 'AED',
    name: 'UAE Dirham',
    label: 'AED (د.إ)',
    symbol: 'AED ',
    pdfSymbol: 'AED ',
    majorUnit: 'UAE Dirhams',
    minorUnit: 'Fils',
    locale: 'en-AE',
  },
  CAD: {
    code: 'CAD',
    name: 'Canadian Dollar',
    label: 'CAD (CA$)',
    symbol: 'CA$',
    pdfSymbol: 'CAD ',
    majorUnit: 'Canadian Dollars',
    minorUnit: 'Cents',
    locale: 'en-CA',
  },
  AUD: {
    code: 'AUD',
    name: 'Australian Dollar',
    label: 'AUD (A$)',
    symbol: 'A$',
    pdfSymbol: 'AUD ',
    majorUnit: 'Australian Dollars',
    minorUnit: 'Cents',
    locale: 'en-AU',
  },
  SGD: {
    code: 'SGD',
    name: 'Singapore Dollar',
    label: 'SGD (S$)',
    symbol: 'S$',
    pdfSymbol: 'SGD ',
    majorUnit: 'Singapore Dollars',
    minorUnit: 'Cents',
    locale: 'en-SG',
  },
};

export const CURRENCY_LIST: CurrencyMeta[] = Object.values(CURRENCIES);

export const SAMPLE_SERVICES: string[] = [
  'Website Development',
  'Domain Registration',
  'Hosting',
  'Logo Design',
  'UI/UX Design',
  'E-Commerce Setup',
  'Brand Identity Package',
  'Social Media Creatives',
  'SEO & Performance Optimization',
  'Video Editing & Motion Graphics',
];

export function formatMoney(amount: number, currency: CurrencyCode, forPdf = false): string {
  const cfg = CURRENCIES[currency] || CURRENCIES.INR;
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat(cfg.locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
  const sym = forPdf ? cfg.pdfSymbol : cfg.symbol;
  return `${sym}${formatted}`;
}

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];

const TENS = [
  '',
  '',
  'Twenty',
  'Thirty',
  'Forty',
  'Fifty',
  'Sixty',
  'Seventy',
  'Eighty',
  'Ninety',
];

function twoDigitsToWords(n: number): string {
  if (n === 0) return '';
  if (n < 20) return ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return o ? `${TENS[t]} ${ONES[o]}` : TENS[t];
}

function threeDigitsToWords(n: number): string {
  if (n === 0) return '';
  const h = Math.floor(n / 100);
  const rem = n % 100;
  const parts: string[] = [];
  if (h > 0) parts.push(`${ONES[h]} Hundred`);
  if (rem > 0) parts.push(twoDigitsToWords(rem));
  return parts.join(' ');
}

function integerToIndianWords(num: number): string {
  if (num === 0) return 'Zero';
  const parts: string[] = [];
  const crore = Math.floor(num / 10000000);
  let rem = num % 10000000;
  const lakh = Math.floor(rem / 100000);
  rem = rem % 100000;
  const thousand = Math.floor(rem / 1000);
  const rest = rem % 1000;

  if (crore > 0) parts.push(`${integerToIndianWords(crore)} Crore`);
  if (lakh > 0) parts.push(`${twoDigitsToWords(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${twoDigitsToWords(thousand)} Thousand`);
  if (rest > 0) parts.push(threeDigitsToWords(rest));
  return parts.join(' ').trim();
}

function integerToInternationalWords(num: number): string {
  if (num === 0) return 'Zero';
  const scales = ['', 'Thousand', 'Million', 'Billion', 'Trillion'];
  const parts: string[] = [];
  let n = num;
  let idx = 0;

  while (n > 0 && idx < scales.length) {
    const chunk = n % 1000;
    if (chunk > 0) {
      const words = threeDigitsToWords(chunk);
      parts.unshift(scales[idx] ? `${words} ${scales[idx]}` : words);
    }
    n = Math.floor(n / 1000);
    idx++;
  }
  return parts.join(' ').trim();
}

export function amountToWords(amount: number, currency: CurrencyCode): string {
  const cfg = CURRENCIES[currency] || CURRENCIES.INR;
  const safe = Number.isFinite(amount) && amount >= 0 ? amount : 0;
  const rounded = Math.round(safe * 100);
  const whole = Math.floor(rounded / 100);
  const fraction = rounded % 100;

  const wholeWords =
    currency === 'INR'
      ? integerToIndianWords(whole)
      : integerToInternationalWords(whole);

  if (fraction > 0) {
    const fractionWords = twoDigitsToWords(fraction);
    return `${cfg.majorUnit} ${wholeWords} and ${fractionWords} ${cfg.minorUnit} Only`;
  }
  return `${cfg.majorUnit} ${wholeWords} Only`;
}

export function recalculateInvoiceTotals(
  items: InvoiceLineItem[],
  discountPercent: number,
  taxPercent: number,
  currency: CurrencyCode
) {
  const normalizedItems = items.map((item) => {
    const qty = Number.isFinite(Number(item.quantity)) ? Math.max(0, Number(item.quantity)) : 0;
    const rate = Number.isFinite(Number(item.rate)) ? Math.max(0, Number(item.rate)) : 0;
    const amount = Math.round(qty * rate * 100) / 100;
    return {
      ...item,
      quantity: qty,
      rate,
      amount,
    };
  });

  const subtotal = Math.round(normalizedItems.reduce((sum, it) => sum + it.amount, 0) * 100) / 100;
  const safeDiscountPct = Math.min(100, Math.max(0, Number(discountPercent) || 0));
  const discountAmount = Math.round(subtotal * (safeDiscountPct / 100) * 100) / 100;
  const taxableBase = Math.max(0, Math.round((subtotal - discountAmount) * 100) / 100);
  const safeTaxPct = Math.min(100, Math.max(0, Number(taxPercent) || 0));
  const taxAmount = Math.round(taxableBase * (safeTaxPct / 100) * 100) / 100;
  const grandTotal = Math.round((taxableBase + taxAmount) * 100) / 100;
  const amountInWords = amountToWords(grandTotal, currency);

  return {
    items: normalizedItems,
    subtotal,
    discountPercent: safeDiscountPct,
    discountAmount,
    taxPercent: safeTaxPct,
    taxAmount,
    grandTotal,
    amountInWords,
  };
}

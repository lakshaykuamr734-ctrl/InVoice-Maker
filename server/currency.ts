export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP' | 'AED' | 'CAD' | 'AUD' | 'SGD';

export interface CurrencyConfig {
  code: CurrencyCode;
  symbol: string;
  pdfSymbol: string;
  name: string;
  majorUnit: string;
  minorUnit: string;
  locale: string;
}

export const CURRENCIES: Record<CurrencyCode, CurrencyConfig> = {
  INR: {
    code: 'INR',
    symbol: 'Rs.',
    pdfSymbol: 'Rs.',
    name: 'Indian Rupee',
    majorUnit: 'Rupees',
    minorUnit: 'Paise',
    locale: 'en-IN',
  },
  USD: {
    code: 'USD',
    symbol: '$',
    pdfSymbol: '$',
    name: 'US Dollar',
    majorUnit: 'US Dollars',
    minorUnit: 'Cents',
    locale: 'en-US',
  },
  EUR: {
    code: 'EUR',
    symbol: 'EUR ',
    pdfSymbol: 'EUR ',
    name: 'Euro',
    majorUnit: 'Euros',
    minorUnit: 'Cents',
    locale: 'en-IE',
  },
  GBP: {
    code: 'GBP',
    symbol: '£',
    pdfSymbol: 'GBP ',
    name: 'British Pound',
    majorUnit: 'British Pounds',
    minorUnit: 'Pence',
    locale: 'en-GB',
  },
  AED: {
    code: 'AED',
    symbol: 'AED ',
    pdfSymbol: 'AED ',
    name: 'UAE Dirham',
    majorUnit: 'UAE Dirhams',
    minorUnit: 'Fils',
    locale: 'en-AE',
  },
  CAD: {
    code: 'CAD',
    symbol: 'CA$',
    pdfSymbol: 'CAD ',
    name: 'Canadian Dollar',
    majorUnit: 'Canadian Dollars',
    minorUnit: 'Cents',
    locale: 'en-CA',
  },
  AUD: {
    code: 'AUD',
    symbol: 'A$',
    pdfSymbol: 'AUD ',
    name: 'Australian Dollar',
    majorUnit: 'Australian Dollars',
    minorUnit: 'Cents',
    locale: 'en-AU',
  },
  SGD: {
    code: 'SGD',
    symbol: 'S$',
    pdfSymbol: 'SGD ',
    name: 'Singapore Dollar',
    majorUnit: 'Singapore Dollars',
    minorUnit: 'Cents',
    locale: 'en-SG',
  },
};

export function isValidCurrency(value: string): value is CurrencyCode {
  return Object.prototype.hasOwnProperty.call(CURRENCIES, value);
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

export function serverAmountToWords(amount: number, currency: CurrencyCode): string {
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

export interface ServerLineItemInput {
  id?: string;
  description: string;
  quantity: number;
  rate: number;
}

export interface ComputedInvoiceTotals {
  items: Array<{
    id: string;
    description: string;
    quantity: number;
    rate: number;
    amount: number;
  }>;
  subtotal: number;
  discountPercent: number;
  discountAmount: number;
  taxPercent: number;
  taxAmount: number;
  grandTotal: number;
  amountInWords: string;
}

export function computeInvoiceTotals(
  rawItems: ServerLineItemInput[],
  rawDiscountPercent: number,
  rawTaxPercent: number,
  currency: CurrencyCode
): ComputedInvoiceTotals {
  const items = rawItems.slice(0, 100).map((item, idx) => {
    const qty = Number.isFinite(Number(item.quantity)) ? Math.max(0, Number(item.quantity)) : 0;
    const rate = Number.isFinite(Number(item.rate)) ? Math.max(0, Number(item.rate)) : 0;
    const amount = Math.round(qty * rate * 100) / 100;
    return {
      id: typeof item.id === 'string' && item.id.trim() ? item.id.trim().slice(0, 64) : `row_${idx + 1}`,
      description: String(item.description || '').trim().slice(0, 500),
      quantity: qty,
      rate,
      amount,
    };
  });

  const subtotal = Math.round(items.reduce((acc, it) => acc + it.amount, 0) * 100) / 100;
  const discountPercent = Number.isFinite(Number(rawDiscountPercent))
    ? Math.min(100, Math.max(0, Number(rawDiscountPercent)))
    : 0;
  const discountAmount = Math.round(subtotal * (discountPercent / 100) * 100) / 100;
  const taxableBase = Math.max(0, Math.round((subtotal - discountAmount) * 100) / 100);
  const taxPercent = Number.isFinite(Number(rawTaxPercent))
    ? Math.min(100, Math.max(0, Number(rawTaxPercent)))
    : 0;
  const taxAmount = Math.round(taxableBase * (taxPercent / 100) * 100) / 100;
  const grandTotal = Math.round((taxableBase + taxAmount) * 100) / 100;
  const amountInWords = serverAmountToWords(grandTotal, currency);

  return {
    items,
    subtotal,
    discountPercent,
    discountAmount,
    taxPercent,
    taxAmount,
    grandTotal,
    amountInWords,
  };
}

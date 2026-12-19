export type UserRole = 'admin' | 'member';

export interface User {
  id: number;
  username: string;
  fullName: string;
  role: UserRole;
  isActive?: boolean;
  createdAt?: string;
}

export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP' | 'AED' | 'CAD' | 'AUD' | 'SGD';

export type InvoiceStatus = 'Draft' | 'Sent' | 'Paid' | 'Overdue';

export interface InvoiceLineItem {
  id: string;
  description: string;
  quantity: number;
  rate: number;
  amount: number;
}

export interface CompanySettings {
  companyName: string;
  logoDataUrl: string;
  address: string;
  email: string;
  phone: string;
  gstNumber: string;
  invoicePrefix: string;
  nextInvoiceSeq: number;
  nextInvoiceNumber: string;
  defaultCurrency: CurrencyCode;
  defaultTaxPercent: number;
  defaultNotes: string;
  defaultTerms: string;
  bankName: string;
  accountNumber: string;
  ifscCode: string;
  upiId: string;
  updatedAt: string;
}

export interface Invoice {
  id?: number;
  invoiceNumber: string;
  status: InvoiceStatus;
  issueDate: string;
  dueDate: string;
  currency: CurrencyCode;
  billedByName: string;
  billedByAddress: string;
  billedByEmail: string;
  billedByPhone: string;
  billedByGst: string;
  billedToName: string;
  billedToAddress: string;
  billedToEmail: string;
  billedToPhone: string;
  billedToGst: string;
  items: InvoiceLineItem[];
  discountPercent: number;
  taxPercent: number;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  grandTotal: number;
  amountInWords: string;
  notes: string;
  terms: string;
  bankName: string;
  accountNumber: string;
  ifscCode: string;
  upiId: string;
  createdByUserId?: number | null;
  createdByName?: string;
  createdAt?: string;
  updatedAt?: string;
}

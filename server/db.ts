import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { computeInvoiceTotals } from './currency.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

const DB_PATH = path.join(DATA_DIR, 'lakshay_visuals.db');
export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derivedBuf = crypto.scryptSync(password, salt, 64);
    if (keyBuf.length !== derivedBuf.length) return false;
    return crypto.timingSafeEqual(keyBuf, derivedBuf);
  } catch {
    return false;
  }
}

export function hashSessionToken(token: string): string {
  const secret = process.env.SESSION_SECRET || '';
  return crypto.createHmac('sha256', secret || 'lakshay-visuals-session-key').update(token).digest('hex');
}

// Pre-computed salted scrypt hash for initial admin bootstrap (no plaintext stored)
const INITIAL_ADMIN_HASH =
  'c25aef28ec57f54ec7ae9205d79a285b:bba64187a606ce3c1860794817d282e7371e689136ff1a2d9a4abc228fd761ada665b3874fd8d9865e7fa9b2d72db4a82f7c6a9cfc5a1231f1db2370b45f53d3';

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin', 'member')),
      password_hash TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      token_hash TEXT NOT NULL UNIQUE,
      user_id INTEGER NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS company_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      company_name TEXT NOT NULL,
      logo_data_url TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      gst_number TEXT NOT NULL DEFAULT '',
      invoice_prefix TEXT NOT NULL DEFAULT 'LV-',
      next_invoice_seq INTEGER NOT NULL DEFAULT 1,
      default_currency TEXT NOT NULL DEFAULT 'INR',
      default_tax_percent REAL NOT NULL DEFAULT 18,
      default_notes TEXT NOT NULL DEFAULT '',
      default_terms TEXT NOT NULL DEFAULT '',
      bank_name TEXT NOT NULL DEFAULT '',
      account_number TEXT NOT NULL DEFAULT '',
      ifsc_code TEXT NOT NULL DEFAULT '',
      upi_id TEXT NOT NULL DEFAULT '',
      repo_url TEXT NOT NULL DEFAULT '',
      deployment_notes TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS invoices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_number TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL CHECK (status IN ('Draft', 'Sent', 'Paid', 'Overdue')),
      issue_date TEXT NOT NULL,
      due_date TEXT NOT NULL,
      currency TEXT NOT NULL DEFAULT 'INR',
      billed_by_name TEXT NOT NULL,
      billed_by_address TEXT NOT NULL DEFAULT '',
      billed_by_email TEXT NOT NULL DEFAULT '',
      billed_by_phone TEXT NOT NULL DEFAULT '',
      billed_by_gst TEXT NOT NULL DEFAULT '',
      billed_to_name TEXT NOT NULL,
      billed_to_address TEXT NOT NULL DEFAULT '',
      billed_to_email TEXT NOT NULL DEFAULT '',
      billed_to_phone TEXT NOT NULL DEFAULT '',
      billed_to_gst TEXT NOT NULL DEFAULT '',
      items_json TEXT NOT NULL,
      discount_percent REAL NOT NULL DEFAULT 0,
      tax_percent REAL NOT NULL DEFAULT 0,
      subtotal REAL NOT NULL DEFAULT 0,
      discount_amount REAL NOT NULL DEFAULT 0,
      tax_amount REAL NOT NULL DEFAULT 0,
      grand_total REAL NOT NULL DEFAULT 0,
      amount_in_words TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      terms TEXT NOT NULL DEFAULT '',
      bank_name TEXT NOT NULL DEFAULT '',
      account_number TEXT NOT NULL DEFAULT '',
      ifsc_code TEXT NOT NULL DEFAULT '',
      upi_id TEXT NOT NULL DEFAULT '',
      created_by_user_id INTEGER,
      created_by_name TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON DELETE SET NULL
    );
  `);

  const now = new Date().toISOString();

  // Seed or sync default Admin account
  const existingAdmin = db
    .prepare('SELECT id FROM users WHERE username = ? COLLATE NOCASE')
    .get('Lakshay') as { id: number } | undefined;

  const envAdminPass = (process.env.ADMIN_PASSWORD || '').trim();

  if (!existingAdmin) {
    const adminHash = envAdminPass ? hashPassword(envAdminPass) : INITIAL_ADMIN_HASH;
    db.prepare(
      `INSERT INTO users (username, full_name, role, password_hash, is_active, created_at)
       VALUES (?, ?, 'admin', ?, 1, ?)`
    ).run('Lakshay', 'Lakshay Kumar', adminHash, now);
  } else if (envAdminPass) {
    db.prepare('UPDATE users SET password_hash = ?, is_active = 1 WHERE id = ?').run(
      hashPassword(envAdminPass),
      existingAdmin.id
    );
  }

  // Seed default company settings
  const existingSettings = db.prepare('SELECT id FROM company_settings WHERE id = 1').get();
  if (!existingSettings) {
    db.prepare(
      `INSERT INTO company_settings (
        id, company_name, logo_data_url, address, email, phone, gst_number,
        invoice_prefix, next_invoice_seq, default_currency, default_tax_percent,
        default_notes, default_terms, bank_name, account_number, ifsc_code, upi_id,
        repo_url, deployment_notes, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      1,
      'Lakshay Visuals',
      '',
      'Studio 402, Creative Enclave, Sector 18, Gurugram, Haryana 122015',
      'billing@lakshayvisuals.in',
      '+91 98110 45210',
      '06AABCL1234F1Z5',
      'LV-2026-',
      3,
      'INR',
      18,
      'Thank you for choosing Lakshay Visuals. Please share the payment reference once transferred.',
      '1. Payment is due on or before the due date.\n2. Final source files and deliverables are handed over upon invoice settlement.\n3. Subject to Gurugram jurisdiction.',
      'HDFC Bank',
      '50200048192034',
      'HDFC0001245',
      'lakshayvisuals@hdfcbank',
      '',
      '',
      now
    );
  }

  // Seed 2 starter invoices only on brand-new database
  const invoiceCountRow = db.prepare('SELECT COUNT(*) as cnt FROM invoices').get() as { cnt: number };
  if (invoiceCountRow.cnt === 0) {
    const adminRow = db
      .prepare('SELECT id, full_name FROM users WHERE username = ? COLLATE NOCASE')
      .get('Lakshay') as { id: number; full_name: string };

    const sample1 = computeInvoiceTotals(
      [
        { id: 'r1', description: 'Website Development (Responsive Corporate Site)', quantity: 1, rate: 45000 },
        { id: 'r2', description: 'Domain Registration (.in / .com - 1 Year)', quantity: 1, rate: 1200 },
        { id: 'r3', description: 'Cloud Hosting & SSL Setup (1 Year)', quantity: 1, rate: 4800 },
      ],
      5,
      18,
      'INR'
    );

    const sample2 = computeInvoiceTotals(
      [
        { id: 'r1', description: 'Logo Design & Brand Identity Kit', quantity: 1, rate: 18000 },
        { id: 'r2', description: 'Social Media Launch Creatives (Pack of 12)', quantity: 1, rate: 9500 },
      ],
      0,
      18,
      'INR'
    );

    const insertInv = db.prepare(`
      INSERT INTO invoices (
        invoice_number, status, issue_date, due_date, currency,
        billed_by_name, billed_by_address, billed_by_email, billed_by_phone, billed_by_gst,
        billed_to_name, billed_to_address, billed_to_email, billed_to_phone, billed_to_gst,
        items_json, discount_percent, tax_percent, subtotal, discount_amount, tax_amount,
        grand_total, amount_in_words, notes, terms,
        bank_name, account_number, ifsc_code, upi_id,
        created_by_user_id, created_by_name, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertInv.run(
      'LV-2026-0001',
      'Paid',
      '2026-12-05',
      '2026-12-15',
      'INR',
      'Lakshay Visuals',
      'Studio 402, Creative Enclave, Sector 18, Gurugram, Haryana 122015',
      'billing@lakshayvisuals.in',
      '+91 98110 45210',
      '06AABCL1234F1Z5',
      'Aarav Interiors Pvt. Ltd.',
      'Plot 19, Industrial Phase II, New Delhi 110020',
      'accounts@aaravinteriors.in',
      '+91 98765 11220',
      '07AAACA8821B1Z2',
      JSON.stringify(sample1.items),
      sample1.discountPercent,
      sample1.taxPercent,
      sample1.subtotal,
      sample1.discountAmount,
      sample1.taxAmount,
      sample1.grandTotal,
      sample1.amountInWords,
      'Website handover and hosting credentials have been delivered via email.',
      '1. Payment received via NEFT.\n2. Includes 30 days of post-launch support.',
      'HDFC Bank',
      '50200048192034',
      'HDFC0001245',
      'lakshayvisuals@hdfcbank',
      adminRow.id,
      adminRow.full_name,
      now,
      now
    );

    insertInv.run(
      'LV-2026-0002',
      'Sent',
      '2026-12-14',
      '2026-12-24',
      'INR',
      'Lakshay Visuals',
      'Studio 402, Creative Enclave, Sector 18, Gurugram, Haryana 122015',
      'billing@lakshayvisuals.in',
      '+91 98110 45210',
      '06AABCL1234F1Z5',
      'Kiran Roasters & Cafe',
      '24 MG Road, Indiranagar, Bengaluru 560038',
      'hello@kiranroasters.com',
      '+91 99001 77442',
      '',
      JSON.stringify(sample2.items),
      sample2.discountPercent,
      sample2.taxPercent,
      sample2.subtotal,
      sample2.discountAmount,
      sample2.taxAmount,
      sample2.grandTotal,
      sample2.amountInWords,
      'Final vector files and brand guidelines PDF are ready for delivery.',
      '1. Please clear the invoice on or before the due date.\n2. UPI and bank transfers accepted.',
      'HDFC Bank',
      '50200048192034',
      'HDFC0001245',
      'lakshayvisuals@hdfcbank',
      adminRow.id,
      adminRow.full_name,
      now,
      now
    );
  }
}

export function formatInvoiceNumber(prefix: string, seq: number): string {
  const cleanPrefix = (prefix || 'LV-').trim();
  const padded = String(Math.max(1, seq)).padStart(4, '0');
  return `${cleanPrefix}${padded}`;
}

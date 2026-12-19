import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {
  clearSessionCookie,
  createUserSession,
  requireAdmin,
  requireAuth,
  setSessionCookie,
  verifyCsrfProtection,
  type AuthedRequest,
} from './server/auth.ts';
import { computeInvoiceTotals, isValidCurrency, type CurrencyCode } from './server/currency.ts';
import { db, formatInvoiceNumber, hashPassword, initDatabase, verifyPassword } from './server/db.ts';

initDatabase();

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '3mb' }));

const ALLOWED_STATUSES = new Set(['Draft', 'Sent', 'Paid', 'Overdue']);

function sanitizeString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function validateLogoDataUrl(value: unknown): string | null {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed) return '';
  const validPrefix =
    trimmed.startsWith('data:image/png;base64,') ||
    trimmed.startsWith('data:image/jpeg;base64,') ||
    trimmed.startsWith('data:image/jpg;base64,') ||
    trimmed.startsWith('data:image/webp;base64,');
  if (!validPrefix || trimmed.length > 2_000_000) {
    return null;
  }
  return trimmed;
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// Auth routes
app.post('/api/auth/login', verifyCsrfProtection, (req, res) => {
  const username = sanitizeString(req.body?.username, 80);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!username || !password) {
    res.status(400).json({ error: 'Username and password are required.' });
    return;
  }

  const user = db
    .prepare(
      `SELECT id, username, full_name, role, password_hash, is_active
       FROM users WHERE username = ? COLLATE NOCASE`
    )
    .get(username) as
    | {
        id: number;
        username: string;
        full_name: string;
        role: 'admin' | 'member';
        password_hash: string;
        is_active: number;
      }
    | undefined;

  if (!user || !verifyPassword(password, user.password_hash)) {
    res.status(401).json({ error: 'Invalid username or password.' });
    return;
  }

  if (user.is_active !== 1) {
    res.status(403).json({ error: 'This account has been disabled by an administrator.' });
    return;
  }

  const rawToken = createUserSession(user.id);
  setSessionCookie(req, res, rawToken);

  res.json({
    user: {
      id: user.id,
      username: user.username,
      fullName: user.full_name,
      role: user.role,
    },
  });
});

app.post('/api/auth/logout', verifyCsrfProtection, requireAuth, (req: AuthedRequest, res) => {
  if (req.sessionTokenHash) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(req.sessionTokenHash);
  }
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: req.user });
});

app.post('/api/auth/change-password', verifyCsrfProtection, requireAuth, (req: AuthedRequest, res) => {
  const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

  if (!currentPassword || newPassword.length < 8) {
    res.status(400).json({ error: 'Current password and a new password of at least 8 characters are required.' });
    return;
  }

  const user = db
    .prepare('SELECT id, password_hash FROM users WHERE id = ?')
    .get(req.user!.id) as { id: number; password_hash: string } | undefined;

  if (!user || !verifyPassword(currentPassword, user.password_hash)) {
    res.status(401).json({ error: 'Current password is incorrect.' });
    return;
  }

  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(newPassword), user.id);
  res.json({ ok: true });
});

// Company settings (readable by all authenticated team members, editable ONLY by Admin)
app.get('/api/settings', requireAuth, (_req, res) => {
  const row = db.prepare('SELECT * FROM company_settings WHERE id = 1').get() as Record<string, unknown>;
  res.json({
    settings: {
      companyName: row.company_name,
      logoDataUrl: row.logo_data_url,
      address: row.address,
      email: row.email,
      phone: row.phone,
      gstNumber: row.gst_number,
      invoicePrefix: row.invoice_prefix,
      nextInvoiceSeq: row.next_invoice_seq,
      nextInvoiceNumber: formatInvoiceNumber(String(row.invoice_prefix), Number(row.next_invoice_seq)),
      defaultCurrency: row.default_currency,
      defaultTaxPercent: row.default_tax_percent,
      defaultNotes: row.default_notes,
      defaultTerms: row.default_terms,
      bankName: row.bank_name,
      accountNumber: row.account_number,
      ifscCode: row.ifsc_code,
      upiId: row.upi_id,
      updatedAt: row.updated_at,
    },
  });
});

app.put('/api/settings', verifyCsrfProtection, requireAuth, requireAdmin, (req, res) => {
  const b = req.body || {};
  const companyName = sanitizeString(b.companyName, 140);
  if (!companyName) {
    res.status(400).json({ error: 'Company name cannot be empty.' });
    return;
  }

  const logoDataUrl = validateLogoDataUrl(b.logoDataUrl);
  if (logoDataUrl === null) {
    res.status(400).json({ error: 'Invalid logo image. Please upload a PNG, JPG, or WebP under 1.5 MB.' });
    return;
  }

  const defaultCurrency = isValidCurrency(String(b.defaultCurrency || 'INR'))
    ? (String(b.defaultCurrency) as CurrencyCode)
    : 'INR';
  const defaultTaxPercent = Math.min(100, Math.max(0, Number(b.defaultTaxPercent) || 0));
  const nextInvoiceSeq = Math.max(1, Math.floor(Number(b.nextInvoiceSeq) || 1));
  const invoicePrefix = sanitizeString(b.invoicePrefix, 24) || 'LV-';
  const now = new Date().toISOString();

  db.prepare(
    `UPDATE company_settings SET
      company_name = ?, logo_data_url = ?, address = ?, email = ?, phone = ?, gst_number = ?,
      invoice_prefix = ?, next_invoice_seq = ?, default_currency = ?, default_tax_percent = ?,
      default_notes = ?, default_terms = ?, bank_name = ?, account_number = ?, ifsc_code = ?,
      upi_id = ?, updated_at = ?
     WHERE id = 1`
  ).run(
    companyName,
    logoDataUrl,
    sanitizeString(b.address, 400),
    sanitizeString(b.email, 160),
    sanitizeString(b.phone, 40),
    sanitizeString(b.gstNumber, 40),
    invoicePrefix,
    nextInvoiceSeq,
    defaultCurrency,
    defaultTaxPercent,
    sanitizeString(b.defaultNotes, 1500),
    sanitizeString(b.defaultTerms, 2000),
    sanitizeString(b.bankName, 140),
    sanitizeString(b.accountNumber, 60),
    sanitizeString(b.ifscCode, 30),
    sanitizeString(b.upiId, 100),
    now
  );

  const row = db.prepare('SELECT * FROM company_settings WHERE id = 1').get() as Record<string, unknown>;
  res.json({
    settings: {
      companyName: row.company_name,
      logoDataUrl: row.logo_data_url,
      address: row.address,
      email: row.email,
      phone: row.phone,
      gstNumber: row.gst_number,
      invoicePrefix: row.invoice_prefix,
      nextInvoiceSeq: row.next_invoice_seq,
      nextInvoiceNumber: formatInvoiceNumber(String(row.invoice_prefix), Number(row.next_invoice_seq)),
      defaultCurrency: row.default_currency,
      defaultTaxPercent: row.default_tax_percent,
      defaultNotes: row.default_notes,
      defaultTerms: row.default_terms,
      bankName: row.bank_name,
      accountNumber: row.account_number,
      ifscCode: row.ifsc_code,
      upiId: row.upi_id,
      updatedAt: row.updated_at,
    },
  });
});

// Admin Team Management routes
app.get('/api/users', requireAuth, requireAdmin, (_req, res) => {
  const rows = db
    .prepare('SELECT id, username, full_name, role, is_active, created_at FROM users ORDER BY id ASC')
    .all() as Array<Record<string, unknown>>;
  res.json({
    users: rows.map((r) => ({
      id: r.id,
      username: r.username,
      fullName: r.full_name,
      role: r.role,
      isActive: r.is_active === 1,
      createdAt: r.created_at,
    })),
  });
});

app.post('/api/users', verifyCsrfProtection, requireAuth, requireAdmin, (req, res) => {
  const username = sanitizeString(req.body?.username, 60);
  const fullName = sanitizeString(req.body?.fullName, 120);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const role = req.body?.role === 'admin' ? 'admin' : 'member';

  if (!username || !/^[a-zA-Z0-9_.-]{3,60}$/.test(username)) {
    res.status(400).json({ error: 'Username must be 3 to 60 characters (letters, numbers, _, ., -).' });
    return;
  }
  if (!fullName) {
    res.status(400).json({ error: 'Full name is required.' });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: 'Password must be at least 6 characters.' });
    return;
  }

  const dup = db.prepare('SELECT id FROM users WHERE username = ? COLLATE NOCASE').get(username);
  if (dup) {
    res.status(409).json({ error: 'This username already exists.' });
    return;
  }

  const now = new Date().toISOString();
  const result = db
    .prepare(
      `INSERT INTO users (username, full_name, role, password_hash, is_active, created_at)
       VALUES (?, ?, ?, ?, 1, ?)`
    )
    .run(username, fullName, role, hashPassword(password), now);

  res.status(201).json({
    user: {
      id: Number(result.lastInsertRowid),
      username,
      fullName,
      role,
      isActive: true,
      createdAt: now,
    },
  });
});

app.patch('/api/users/:id', verifyCsrfProtection, requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const targetId = Number(req.params.id);
  if (!Number.isInteger(targetId) || targetId <= 0) {
    res.status(400).json({ error: 'Invalid user ID.' });
    return;
  }

  const existing = db.prepare('SELECT id, role, is_active FROM users WHERE id = ?').get(targetId) as
    | { id: number; role: string; is_active: number }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  if (typeof req.body?.isActive === 'boolean') {
    if (targetId === req.user!.id && !req.body.isActive) {
      res.status(400).json({ error: 'You cannot disable your own admin account.' });
      return;
    }
    const nextActive = req.body.isActive ? 1 : 0;
    db.prepare('UPDATE users SET is_active = ? WHERE id = ?').run(nextActive, targetId);
    if (nextActive === 0) {
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(targetId);
    }
  }

  if (req.body?.role === 'admin' || req.body?.role === 'member') {
    if (targetId === req.user!.id && req.body.role !== 'admin') {
      res.status(400).json({ error: 'You cannot remove your own admin role.' });
      return;
    }
    db.prepare('UPDATE users SET role = ? WHERE id = ?').run(req.body.role, targetId);
  }

  if (typeof req.body?.newPassword === 'string' && req.body.newPassword.length > 0) {
    if (req.body.newPassword.length < 6) {
      res.status(400).json({ error: 'New password must be at least 6 characters.' });
      return;
    }
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(req.body.newPassword), targetId);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(targetId);
  }

  const updated = db
    .prepare('SELECT id, username, full_name, role, is_active, created_at FROM users WHERE id = ?')
    .get(targetId) as Record<string, unknown>;

  res.json({
    user: {
      id: updated.id,
      username: updated.username,
      fullName: updated.full_name,
      role: updated.role,
      isActive: updated.is_active === 1,
      createdAt: updated.created_at,
    },
  });
});

app.delete('/api/users/:id', verifyCsrfProtection, requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const targetId = Number(req.params.id);
  if (!Number.isInteger(targetId) || targetId <= 0) {
    res.status(400).json({ error: 'Invalid user ID.' });
    return;
  }
  if (targetId === req.user!.id) {
    res.status(400).json({ error: 'You cannot delete your own account.' });
    return;
  }
  const info = db.prepare('DELETE FROM users WHERE id = ?').run(targetId);
  if (info.changes === 0) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  res.json({ ok: true });
});

function mapInvoiceRow(row: Record<string, unknown>) {
  let items: unknown[] = [];
  try {
    items = JSON.parse(String(row.items_json || '[]'));
  } catch {
    items = [];
  }
  return {
    id: row.id,
    invoiceNumber: row.invoice_number,
    status: row.status,
    issueDate: row.issue_date,
    dueDate: row.due_date,
    currency: row.currency,
    billedByName: row.billed_by_name,
    billedByAddress: row.billed_by_address,
    billedByEmail: row.billed_by_email,
    billedByPhone: row.billed_by_phone,
    billedByGst: row.billed_by_gst,
    billedToName: row.billed_to_name,
    billedToAddress: row.billed_to_address,
    billedToEmail: row.billed_to_email,
    billedToPhone: row.billed_to_phone,
    billedToGst: row.billed_to_gst,
    items,
    discountPercent: row.discount_percent,
    taxPercent: row.tax_percent,
    subtotal: row.subtotal,
    discountAmount: row.discount_amount,
    taxAmount: row.tax_amount,
    grandTotal: row.grand_total,
    amountInWords: row.amount_in_words,
    notes: row.notes,
    terms: row.terms,
    bankName: row.bank_name,
    accountNumber: row.account_number,
    ifscCode: row.ifsc_code,
    upiId: row.upi_id,
    createdByUserId: row.created_by_user_id,
    createdByName: row.created_by_name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// Invoices CRUD routes
app.get('/api/invoices', requireAuth, (_req, res) => {
  const rows = db
    .prepare('SELECT * FROM invoices ORDER BY issue_date DESC, id DESC')
    .all() as Array<Record<string, unknown>>;
  res.json({ invoices: rows.map(mapInvoiceRow) });
});

app.get('/api/invoices/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid invoice ID.' });
    return;
  }
  const row = db.prepare('SELECT * FROM invoices WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!row) {
    res.status(404).json({ error: 'Invoice not found.' });
    return;
  }
  res.json({ invoice: mapInvoiceRow(row) });
});

app.post('/api/invoices', verifyCsrfProtection, requireAuth, (req: AuthedRequest, res) => {
  const b = req.body || {};
  const billedByName = sanitizeString(b.billedByName, 160);
  const billedToName = sanitizeString(b.billedToName, 160);
  if (!billedByName || !billedToName) {
    res.status(400).json({ error: 'Billed By and Billed To names are required.' });
    return;
  }

  const rawItems = Array.isArray(b.items) ? b.items : [];
  if (rawItems.length === 0) {
    res.status(400).json({ error: 'Please add at least one service row.' });
    return;
  }

  const currency: CurrencyCode = isValidCurrency(String(b.currency || 'INR'))
    ? (String(b.currency) as CurrencyCode)
    : 'INR';
  const status = ALLOWED_STATUSES.has(String(b.status)) ? String(b.status) : 'Draft';
  const issueDate = sanitizeString(b.issueDate, 20) || new Date().toISOString().slice(0, 10);
  const dueDate = sanitizeString(b.dueDate, 20) || issueDate;

  const computed = computeInvoiceTotals(
    rawItems,
    Number(b.discountPercent) || 0,
    Number(b.taxPercent) || 0,
    currency
  );

  if (computed.items.some((it) => !it.description)) {
    res.status(400).json({ error: 'Every row must include a service description.' });
    return;
  }

  const now = new Date().toISOString();

  db.exec('BEGIN IMMEDIATE;');
  try {
    const settingsRow = db
      .prepare('SELECT invoice_prefix, next_invoice_seq FROM company_settings WHERE id = 1')
      .get() as { invoice_prefix: string; next_invoice_seq: number };

    let seq = settingsRow.next_invoice_seq;
    let invoiceNumber = formatInvoiceNumber(settingsRow.invoice_prefix, seq);

    while (db.prepare('SELECT id FROM invoices WHERE invoice_number = ?').get(invoiceNumber)) {
      seq += 1;
      invoiceNumber = formatInvoiceNumber(settingsRow.invoice_prefix, seq);
    }

    const result = db
      .prepare(
        `INSERT INTO invoices (
          invoice_number, status, issue_date, due_date, currency,
          billed_by_name, billed_by_address, billed_by_email, billed_by_phone, billed_by_gst,
          billed_to_name, billed_to_address, billed_to_email, billed_to_phone, billed_to_gst,
          items_json, discount_percent, tax_percent, subtotal, discount_amount, tax_amount,
          grand_total, amount_in_words, notes, terms,
          bank_name, account_number, ifsc_code, upi_id,
          created_by_user_id, created_by_name, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        invoiceNumber,
        status,
        issueDate,
        dueDate,
        currency,
        billedByName,
        sanitizeString(b.billedByAddress, 400),
        sanitizeString(b.billedByEmail, 160),
        sanitizeString(b.billedByPhone, 40),
        sanitizeString(b.billedByGst, 40),
        billedToName,
        sanitizeString(b.billedToAddress, 400),
        sanitizeString(b.billedToEmail, 160),
        sanitizeString(b.billedToPhone, 40),
        sanitizeString(b.billedToGst, 40),
        JSON.stringify(computed.items),
        computed.discountPercent,
        computed.taxPercent,
        computed.subtotal,
        computed.discountAmount,
        computed.taxAmount,
        computed.grandTotal,
        computed.amountInWords,
        sanitizeString(b.notes, 2000),
        sanitizeString(b.terms, 2500),
        sanitizeString(b.bankName, 140),
        sanitizeString(b.accountNumber, 60),
        sanitizeString(b.ifscCode, 30),
        sanitizeString(b.upiId, 100),
        req.user!.id,
        req.user!.fullName,
        now,
        now
      );

    db.prepare('UPDATE company_settings SET next_invoice_seq = ? WHERE id = 1').run(seq + 1);
    db.exec('COMMIT;');

    const created = db
      .prepare('SELECT * FROM invoices WHERE id = ?')
      .get(Number(result.lastInsertRowid)) as Record<string, unknown>;

    res.status(201).json({ invoice: mapInvoiceRow(created) });
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
});

app.put('/api/invoices/:id', verifyCsrfProtection, requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid invoice ID.' });
    return;
  }

  const existing = db.prepare('SELECT * FROM invoices WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Invoice not found.' });
    return;
  }

  const b = req.body || {};
  const billedByName = sanitizeString(b.billedByName, 160);
  const billedToName = sanitizeString(b.billedToName, 160);
  if (!billedByName || !billedToName) {
    res.status(400).json({ error: 'Billed By and Billed To names are required.' });
    return;
  }

  const rawItems = Array.isArray(b.items) ? b.items : [];
  if (rawItems.length === 0) {
    res.status(400).json({ error: 'At least one service row is required.' });
    return;
  }

  const currency: CurrencyCode = isValidCurrency(String(b.currency || existing.currency))
    ? (String(b.currency || existing.currency) as CurrencyCode)
    : 'INR';
  const status = ALLOWED_STATUSES.has(String(b.status)) ? String(b.status) : String(existing.status);
  const issueDate = sanitizeString(b.issueDate, 20) || String(existing.issue_date);
  const dueDate = sanitizeString(b.dueDate, 20) || issueDate;

  const computed = computeInvoiceTotals(
    rawItems,
    Number(b.discountPercent) || 0,
    Number(b.taxPercent) || 0,
    currency
  );

  if (computed.items.some((it) => !it.description)) {
    res.status(400).json({ error: 'Every row must include a service description.' });
    return;
  }

  const now = new Date().toISOString();

  db.prepare(
    `UPDATE invoices SET
      status = ?, issue_date = ?, due_date = ?, currency = ?,
      billed_by_name = ?, billed_by_address = ?, billed_by_email = ?, billed_by_phone = ?, billed_by_gst = ?,
      billed_to_name = ?, billed_to_address = ?, billed_to_email = ?, billed_to_phone = ?, billed_to_gst = ?,
      items_json = ?, discount_percent = ?, tax_percent = ?, subtotal = ?, discount_amount = ?, tax_amount = ?,
      grand_total = ?, amount_in_words = ?, notes = ?, terms = ?,
      bank_name = ?, account_number = ?, ifsc_code = ?, upi_id = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    status,
    issueDate,
    dueDate,
    currency,
    billedByName,
    sanitizeString(b.billedByAddress, 400),
    sanitizeString(b.billedByEmail, 160),
    sanitizeString(b.billedByPhone, 40),
    sanitizeString(b.billedByGst, 40),
    billedToName,
    sanitizeString(b.billedToAddress, 400),
    sanitizeString(b.billedToEmail, 160),
    sanitizeString(b.billedToPhone, 40),
    sanitizeString(b.billedToGst, 40),
    JSON.stringify(computed.items),
    computed.discountPercent,
    computed.taxPercent,
    computed.subtotal,
    computed.discountAmount,
    computed.taxAmount,
    computed.grandTotal,
    computed.amountInWords,
    sanitizeString(b.notes, 2000),
    sanitizeString(b.terms, 2500),
    sanitizeString(b.bankName, 140),
    sanitizeString(b.accountNumber, 60),
    sanitizeString(b.ifscCode, 30),
    sanitizeString(b.upiId, 100),
    now,
    id
  );

  const updated = db.prepare('SELECT * FROM invoices WHERE id = ?').get(id) as Record<string, unknown>;
  res.json({ invoice: mapInvoiceRow(updated) });
});

app.patch('/api/invoices/:id/status', verifyCsrfProtection, requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const status = String(req.body?.status || '');
  if (!Number.isInteger(id) || id <= 0 || !ALLOWED_STATUSES.has(status)) {
    res.status(400).json({ error: 'Invalid invoice ID or status.' });
    return;
  }

  const info = db
    .prepare('UPDATE invoices SET status = ?, updated_at = ? WHERE id = ?')
    .run(status, new Date().toISOString(), id);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Invoice not found.' });
    return;
  }
  const updated = db.prepare('SELECT * FROM invoices WHERE id = ?').get(id) as Record<string, unknown>;
  res.json({ invoice: mapInvoiceRow(updated) });
});

app.delete('/api/invoices/:id', verifyCsrfProtection, requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid invoice ID.' });
    return;
  }
  const info = db.prepare('DELETE FROM invoices WHERE id = ?').run(id);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Invoice not found.' });
    return;
  }
  res.json({ ok: true });
});

const PORT = 3000;

async function startServer(): Promise<void> {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Lakshay Visuals Invoice Studio running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

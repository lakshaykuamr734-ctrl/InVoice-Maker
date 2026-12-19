import React, { useEffect, useState } from 'react';
import {
  Building2,
  KeyRound,
  Save,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import type { CompanySettings, CurrencyCode, User, UserRole } from '../types';
import { apiFetch } from '../utils/api';
import { CURRENCY_LIST } from '../utils/currency';
import { BrandMark } from './BrandMark';

interface AdminPortalProps {
  currentUser: User;
  settings: CompanySettings;
  onSettingsUpdated: (next: CompanySettings) => void;
}

export const AdminPortal: React.FC<AdminPortalProps> = ({
  currentUser,
  settings,
  onSettingsUpdated,
}) => {
  const [activeTab, setActiveTab] = useState<'company' | 'team' | 'security'>('company');
  const [form, setForm] = useState<CompanySettings>(settings);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const [users, setUsers] = useState<User[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [teamMsg, setTeamMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [newUsername, setNewUsername] = useState('');
  const [newFullName, setNewFullName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('member');
  const [creatingUser, setCreatingUser] = useState(false);

  const [resetTargetId, setResetTargetId] = useState<number | null>(null);
  const [resetPassValue, setResetPassValue] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [myNewPassword, setMyNewPassword] = useState('');
  const [securityMsg, setSecurityMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const loadUsers = async () => {
    setLoadingUsers(true);
    try {
      const res = await apiFetch<{ users: User[] }>('/api/users');
      setUsers(res.users);
    } catch (err) {
      setTeamMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to load team accounts.',
      });
    } finally {
      setLoadingUsers(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setSettingsMsg({
        type: 'error',
        text: 'Please upload a PNG, JPG, or WebP image.',
      });
      return;
    }
    if (file.size > 1_400_000) {
      setSettingsMsg({
        type: 'error',
        text: 'Logo file size must be under 1.4 MB.',
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm((prev) => ({ ...prev, logoDataUrl: reader.result as string }));
        setSettingsMsg(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsMsg(null);
    setSavingSettings(true);
    try {
      const res = await apiFetch<{ settings: CompanySettings }>('/api/settings', {
        method: 'PUT',
        body: JSON.stringify(form),
      });
      onSettingsUpdated(res.settings);
      setSettingsMsg({
        type: 'success',
        text: 'Company settings and defaults saved successfully.',
      });
    } catch (err) {
      setSettingsMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save settings.',
      });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setTeamMsg(null);
    setCreatingUser(true);
    try {
      const res = await apiFetch<{ user: User }>('/api/users', {
        method: 'POST',
        body: JSON.stringify({
          username: newUsername.trim(),
          fullName: newFullName.trim(),
          password: newPassword,
          role: newRole,
        }),
      });
      setUsers((prev) => [...prev, res.user]);
      setNewUsername('');
      setNewFullName('');
      setNewPassword('');
      setNewRole('member');
      setTeamMsg({
        type: 'success',
        text: `Account "${res.user.username}" created with hashed credentials.`,
      });
    } catch (err) {
      setTeamMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to create user.',
      });
    } finally {
      setCreatingUser(false);
    }
  };

  const handleToggleActive = async (target: User) => {
    setTeamMsg(null);
    try {
      const res = await apiFetch<{ user: User }>(`/api/users/${target.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !target.isActive }),
      });
      setUsers((prev) => prev.map((u) => (u.id === target.id ? res.user : u)));
    } catch (err) {
      setTeamMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to update status.',
      });
    }
  };

  const handleRoleChange = async (target: User, role: UserRole) => {
    setTeamMsg(null);
    try {
      const res = await apiFetch<{ user: User }>(`/api/users/${target.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      });
      setUsers((prev) => prev.map((u) => (u.id === target.id ? res.user : u)));
    } catch (err) {
      setTeamMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to update role.',
      });
    }
  };

  const handleResetPassword = async (id: number) => {
    setTeamMsg(null);
    try {
      await apiFetch(`/api/users/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ newPassword: resetPassValue }),
      });
      setResetTargetId(null);
      setResetPassValue('');
      setTeamMsg({
        type: 'success',
        text: 'User password has been reset.',
      });
    } catch (err) {
      setTeamMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to reset password.',
      });
    }
  };

  const handleDeleteUser = async (id: number) => {
    setTeamMsg(null);
    try {
      await apiFetch(`/api/users/${id}`, { method: 'DELETE' });
      setUsers((prev) => prev.filter((u) => u.id !== id));
    } catch (err) {
      setTeamMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to delete user.',
      });
    }
  };

  const handleChangeMyPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSecurityMsg(null);
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword: myNewPassword }),
      });
      setCurrentPassword('');
      setMyNewPassword('');
      setSecurityMsg({
        type: 'success',
        text: 'Your password has been updated.',
      });
    } catch (err) {
      setSecurityMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to update password.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            Admin Portal
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage company details, invoice defaults, and team member accounts.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setActiveTab('company')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'company' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>Company Settings</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('team')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'team' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Team Accounts</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('security')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'security' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>My Password</span>
          </button>
        </div>
      </div>

      {activeTab === 'company' && (
        <form
          onSubmit={handleSaveSettings}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-6"
        >
          {settingsMsg && (
            <div
              role="status"
              className={`px-4 py-3 rounded-lg border text-xs font-medium ${
                settingsMsg.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-700'
              }`}
            >
              {settingsMsg.text}
            </div>
          )}

          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Company Header & Logo
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Configure your company name, logo, contact information, and optional GSTIN.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-4 pb-5 border-b border-slate-200">
            <BrandMark
              logoDataUrl={form.logoDataUrl}
              companyName={form.companyName}
              sizeClass="w-16 h-16"
            />
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <label className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer">
                  <Upload className="w-4 h-4" />
                  <span>Upload Logo</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleLogoUpload}
                    className="hidden"
                  />
                </label>
                {form.logoDataUrl && (
                  <button
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, logoDataUrl: '' }))}
                    className="min-h-[40px] px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                  >
                    Remove Logo
                  </button>
                )}
              </div>
              <p className="text-xs text-slate-500">
                Square PNG, JPG, or WebP (max 1.4 MB). Automatically shown on invoices and PDFs.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Company Name *
              </label>
              <input
                type="text"
                required
                value={form.companyName}
                onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                GST Number (Optional)
              </label>
              <input
                type="text"
                value={form.gstNumber}
                onChange={(e) => setForm({ ...form, gstNumber: e.target.value })}
                className="w-full min-h-[40px] px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Company Email
              </label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Phone Number
              </label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Office Address
              </label>
              <textarea
                rows={2}
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          <div className="pt-5 border-t border-slate-200">
            <h3 className="font-display text-sm font-bold text-slate-900 mb-4">
              Invoice Numbering & Defaults
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Invoice Prefix
                </label>
                <input
                  type="text"
                  value={form.invoicePrefix}
                  onChange={(e) => setForm({ ...form, invoicePrefix: e.target.value })}
                  className="w-full min-h-[40px] px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Next Sequence #
                </label>
                <input
                  type="number"
                  min="1"
                  value={form.nextInvoiceSeq}
                  onChange={(e) =>
                    setForm({ ...form, nextInvoiceSeq: Math.max(1, Number(e.target.value) || 1) })
                  }
                  className="w-full min-h-[40px] px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Default Currency
                </label>
                <select
                  value={form.defaultCurrency}
                  onChange={(e) =>
                    setForm({ ...form, defaultCurrency: e.target.value as CurrencyCode })
                  }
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
                  Default Tax / GST %
                </label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  value={form.defaultTaxPercent}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      defaultTaxPercent: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                    })
                  }
                  className="w-full min-h-[40px] px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>
          </div>

          <div className="pt-5 border-t border-slate-200">
            <h3 className="font-display text-sm font-bold text-slate-900 mb-4">
              Default Payment Details
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Bank Name
                </label>
                <input
                  type="text"
                  value={form.bankName}
                  onChange={(e) => setForm({ ...form, bankName: e.target.value })}
                  className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Account Number
                </label>
                <input
                  type="text"
                  value={form.accountNumber}
                  onChange={(e) => setForm({ ...form, accountNumber: e.target.value })}
                  className="w-full min-h-[40px] px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  IFSC Code
                </label>
                <input
                  type="text"
                  value={form.ifscCode}
                  onChange={(e) => setForm({ ...form, ifscCode: e.target.value })}
                  className="w-full min-h-[40px] px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  UPI ID
                </label>
                <input
                  type="text"
                  value={form.upiId}
                  onChange={(e) => setForm({ ...form, upiId: e.target.value })}
                  className="w-full min-h-[40px] px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Default Notes
                </label>
                <textarea
                  rows={2}
                  value={form.defaultNotes}
                  onChange={(e) => setForm({ ...form, defaultNotes: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Default Terms & Conditions
                </label>
                <textarea
                  rows={3}
                  value={form.defaultTerms}
                  onChange={(e) => setForm({ ...form, defaultTerms: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 flex justify-end">
            <button
              type="submit"
              disabled={savingSettings}
              className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{savingSettings ? 'Saving...' : 'Save Settings'}</span>
            </button>
          </div>
        </form>
      )}

      {activeTab === 'team' && (
        <div className="space-y-6">
          {teamMsg && (
            <div
              role="status"
              className={`px-4 py-3 rounded-lg border text-xs font-medium ${
                teamMsg.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-700'
              }`}
            >
              {teamMsg.text}
            </div>
          )}

          <form
            onSubmit={handleCreateUser}
            className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
          >
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Add Team Member
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Team members can create and manage invoices, while company settings remain
                restricted to admins.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={newFullName}
                  onChange={(e) => setNewFullName(e.target.value)}
                  placeholder="e.g. Rohan Sharma"
                  className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Username *
                </label>
                <input
                  type="text"
                  required
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  placeholder="e.g. rohan"
                  className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Password * (min 6 chars)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Role</label>
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as UserRole)}
                  className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="member">Team Member</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={creatingUser}
                className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>{creatingUser ? 'Creating...' : 'Create Account'}</span>
              </button>
            </div>
          </form>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-slate-900">
                Registered Accounts ({users.length})
              </h3>
            </div>

            {loadingUsers ? (
              <div className="p-6 text-sm text-slate-500">Loading accounts...</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500">
                      <th className="py-3 px-4">Name</th>
                      <th className="py-3 px-4">Username</th>
                      <th className="py-3 px-4">Role</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {users.map((u) => {
                      const isSelf = u.id === currentUser.id;
                      return (
                        <tr key={u.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4 font-medium text-slate-900">
                            {u.fullName}
                            {isSelf && (
                              <span className="ml-2 text-xs text-slate-400">(You)</span>
                            )}
                          </td>
                          <td className="py-3 px-4 font-mono-tabular text-xs text-slate-700">
                            {u.username}
                          </td>
                          <td className="py-3 px-4">
                            <select
                              disabled={isSelf}
                              value={u.role}
                              onChange={(e) => handleRoleChange(u, e.target.value as UserRole)}
                              className="text-xs font-medium bg-white border border-slate-200 rounded-md px-2 py-1 disabled:opacity-60"
                            >
                              <option value="member">Team Member</option>
                              <option value="admin">Admin</option>
                            </select>
                          </td>
                          <td className="py-3 px-4 text-xs font-semibold">
                            <span className={u.isActive ? 'text-emerald-700' : 'text-red-600'}>
                              {u.isActive ? 'Active' : 'Disabled'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              {resetTargetId === u.id ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <input
                                    type="password"
                                    value={resetPassValue}
                                    onChange={(e) => setResetPassValue(e.target.value)}
                                    placeholder="New password"
                                    className="w-32 px-2 py-1 text-xs border border-slate-300 rounded-md"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleResetPassword(u.id)}
                                    className="px-2.5 py-1 text-xs font-semibold text-white bg-blue-700 rounded-md cursor-pointer"
                                  >
                                    Save
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setResetTargetId(null);
                                      setResetPassValue('');
                                    }}
                                    className="px-2 py-1 text-xs text-slate-600 cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setResetTargetId(u.id)}
                                  className="px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-md cursor-pointer"
                                >
                                  Reset Password
                                </button>
                              )}

                              {!isSelf && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleActive(u)}
                                    className="px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-md cursor-pointer"
                                  >
                                    {u.isActive ? 'Disable' : 'Enable'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteUser(u.id)}
                                    aria-label={`Delete ${u.username}`}
                                    className="p-1.5 text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </>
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
      )}

      {activeTab === 'security' && (
        <form
          onSubmit={handleChangeMyPassword}
          className="max-w-lg bg-white border border-slate-200 rounded-xl p-6 space-y-4"
        >
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Change Your Password
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Account: {currentUser.username} ({currentUser.role})
            </p>
          </div>

          {securityMsg && (
            <div
              role="status"
              className={`px-4 py-3 rounded-lg border text-xs font-medium ${
                securityMsg.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-700'
              }`}
            >
              {securityMsg.text}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Current Password
            </label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              New Password (minimum 8 characters)
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={myNewPassword}
              onChange={(e) => setMyNewPassword(e.target.value)}
              className="w-full min-h-[40px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <button
            type="submit"
            className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
          >
            <KeyRound className="w-4 h-4" />
            <span>Update Password</span>
          </button>
        </form>
      )}
    </div>
  );
};

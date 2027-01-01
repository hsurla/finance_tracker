"use client";

import React, { useEffect, useId, useState } from "react";
import {
  CheckCircle2,
  Database,
  Eye,
  EyeOff,
  KeyRound,
  Monitor,
  Moon,
  Plus,
  RotateCcw,
  Sun,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useFinance } from "@/context/FinanceContext";
import {
  applyColorScheme,
  COLOR_SCHEME_EVENT,
  readStoredColorScheme,
  type ColorSchemePreference,
} from "@/lib/theme";
import type { CategoryType } from "@/types/finance";

export default function SettingsPage() {
  const {
    mode,
    supabaseConfigured,
    profile,
    categories,
    updateProfile,
    updatePassword,
    addCategory,
    deleteCategory,
    resetDemoData,
  } = useFinance();
  const baseId = useId();

  const [fullName, setFullName] = useState(profile?.full_name ?? "");
  const [savingsTarget, setSavingsTarget] = useState(
    String(profile?.monthly_savings_target ?? 50000)
  );
  const [profileSaved, setProfileSaved] = useState(false);

  const [catName, setCatName] = useState("");
  const [catType, setCatType] = useState<CategoryType>("expense");
  const [catColor, setCatColor] = useState("#0F4C3A");

  const [schemePref, setSchemePref] = useState<ColorSchemePreference>("system");
  const [osScheme, setOsScheme] = useState<"light" | "dark">("light");

  // Change password state (TSK-51)
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPass, setShowNewPass] = useState(false);
  const [passSaving, setPassSaving] = useState(false);
  const [passError, setPassError] = useState<string | null>(null);
  const [passSuccess, setPassSuccess] = useState<string | null>(null);

  useEffect(() => {
    setFullName(profile?.full_name ?? "");
    setSavingsTarget(String(profile?.monthly_savings_target ?? 50000));
  }, [profile]);

  useEffect(() => {
    const syncPref = () => setSchemePref(readStoredColorScheme());
    syncPref();
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const syncOs = () => setOsScheme(mq.matches ? "dark" : "light");
    syncOs();
    mq.addEventListener("change", syncOs);
    window.addEventListener(COLOR_SCHEME_EVENT, syncPref);
    return () => {
      mq.removeEventListener("change", syncOs);
      window.removeEventListener(COLOR_SCHEME_EVENT, syncPref);
    };
  }, []);

  async function handleProfileSave(e: React.FormEvent) {
    e.preventDefault();
    const targetNum = Number(savingsTarget.replace(/,/g, "").trim());
    await updateProfile({
      full_name: fullName.trim() || "Member",
      monthly_savings_target: Number.isFinite(targetNum) && targetNum >= 0 ? targetNum : 25000,
    });
    setProfileSaved(true);
    setTimeout(() => setProfileSaved(false), 2500);
  }

  async function handleAddCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!catName.trim()) return;
    await addCategory({
      name: catName.trim(),
      type: catType,
      color: catColor,
      icon: "tag",
    });
    setCatName("");
  }

  function handleSchemeSelect(pref: ColorSchemePreference) {
    setSchemePref(pref);
    applyColorScheme(pref);
  }

  async function handlePasswordChange(e: React.FormEvent) {
    e.preventDefault();
    setPassError(null);
    setPassSuccess(null);
    if (newPassword.length < 8) {
      setPassError("New password must be at least 8 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPassError("Passwords do not match.");
      return;
    }
    setPassSaving(true);
    try {
      const res = await updatePassword(newPassword);
      if (res.error) {
        setPassError(res.error);
      } else {
        setPassSuccess(res.message ?? "Password updated.");
        setNewPassword("");
        setConfirmPassword("");
      }
    } finally {
      setPassSaving(false);
    }
  }

  return (
    <AppShell>
      <div className="mb-7">
        <p
          className="text-xs font-semibold uppercase tracking-[0.18em]"
          style={{ color: "var(--accent-gold)" }}
        >
          Preferences &amp; Cloud Vault
        </p>
        <h1 className="font-editorial text-3xl font-semibold mt-1">Settings</h1>
        <p className="text-sm mt-1" style={{ color: "var(--ink-secondary)" }}>
          Personalize your profile, categories, theme preference, and Supabase connection.
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Left Column: Profile & Appearance */}
        <div className="lg:col-span-6 space-y-6">
          <section className="ledger-card p-6">
            <h2 className="font-editorial text-xl font-semibold mb-4">Profile &amp; Savings Goal</h2>
            <form onSubmit={handleProfileSave} className="space-y-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor={`${baseId}-fullname`} className="text-sm font-medium">
                  Account Holder Name (shown on PDF statements)
                </label>
                <input
                  id={`${baseId}-fullname`}
                  type="text"
                  required
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor={`${baseId}-target`} className="text-sm font-medium">
                  Monthly Savings Target (₹ INR)
                </label>
                <input
                  id={`${baseId}-target`}
                  type="text"
                  inputMode="decimal"
                  className="font-num"
                  value={savingsTarget}
                  onChange={(e) => setSavingsTarget(e.target.value)}
                />
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="submit"
                  className="px-5 min-h-[42px] rounded-xl text-sm font-semibold text-white cursor-pointer"
                  style={{ backgroundColor: "var(--brand-emerald)" }}
                >
                  Save Profile
                </button>
                {profileSaved && (
                  <span
                    role="status"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold"
                    style={{ color: "var(--status-income)" }}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Saved
                  </span>
                )}
              </div>
            </form>
          </section>

          {/* Tri-State Theme Selector per modern-web-guidance */}
          <section className="ledger-card p-6">
            <h2 className="font-editorial text-xl font-semibold">Appearance</h2>
            <p className="text-xs mt-1 mb-4" style={{ color: "var(--ink-secondary)" }}>
              Follow your operating system color scheme or pin Editorial Emerald Light / Dark mode.
            </p>
            <fieldset>
              <legend className="visually-hidden">Color scheme preference</legend>
              <div className="grid grid-cols-3 gap-2.5">
                {(
                  [
                    {
                      value: "system",
                      label: "System",
                      sub: `Currently ${osScheme}`,
                      icon: Monitor,
                    },
                    { value: "light", label: "Light", sub: "Warm Ivory", icon: Sun },
                    { value: "dark", label: "Dark", sub: "Forest Obsidian", icon: Moon },
                  ] as const
                ).map((opt) => {
                  const Icon = opt.icon;
                  const checked = schemePref === opt.value;
                  const id = `${baseId}-theme-${opt.value}`;
                  return (
                    <div key={opt.value}>
                      <input
                        id={id}
                        type="radio"
                        name="color_scheme"
                        value={opt.value}
                        checked={checked}
                        onChange={() => handleSchemeSelect(opt.value)}
                        className="visually-hidden"
                      />
                      <label
                        htmlFor={id}
                        className="flex flex-col items-center justify-center text-center p-3.5 rounded-xl border cursor-pointer transition-all"
                        style={{
                          backgroundColor: checked
                            ? "var(--brand-emerald-soft)"
                            : "var(--bg-surface-elevated)",
                          borderColor: checked ? "var(--brand-emerald)" : "var(--border-subtle)",
                        }}
                      >
                        <Icon
                          className="w-4 h-4 mb-1.5"
                          style={{
                            color: checked ? "var(--brand-emerald)" : "var(--ink-secondary)",
                          }}
                        />
                        <span className="text-sm font-semibold">{opt.label}</span>
                        <span className="text-[11px] mt-0.5" style={{ color: "var(--ink-muted)" }}>
                          {opt.sub}
                        </span>
                      </label>
                    </div>
                  );
                })}
              </div>
            </fieldset>
          </section>

          {/* Security & Password Change (TSK-51) */}
          <section className="ledger-card p-6">
            <div className="flex items-center gap-2 mb-1">
              <KeyRound className="w-4 h-4" style={{ color: "var(--accent-gold)" }} />
              <h2 className="font-editorial text-xl font-semibold">Security &amp; Password</h2>
            </div>
            <p className="text-xs mb-4" style={{ color: "var(--ink-secondary)" }}>
              Update the password for your private Supabase account.
            </p>
            {mode !== "supabase" ? (
              <p
                className="text-xs rounded-xl p-3.5 border"
                style={{
                  backgroundColor: "var(--bg-surface-elevated)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--ink-secondary)",
                }}
              >
                You are currently in <strong>Interactive Demo Mode</strong>. Sign in with a live
                Supabase account to change your password.
              </p>
            ) : (
              <form onSubmit={handlePasswordChange} className="space-y-3.5">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor={`${baseId}-newpass`} className="text-sm font-medium">
                    New Password
                  </label>
                  <div className="relative">
                    <input
                      id={`${baseId}-newpass`}
                      type={showNewPass ? "text" : "password"}
                      required
                      minLength={8}
                      autoComplete="new-password"
                      placeholder="Minimum 8 characters"
                      className="w-full pr-11"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                    />
                    <button
                      type="button"
                      aria-pressed={showNewPass}
                      aria-label={showNewPass ? "Hide password" : "Show password"}
                      onClick={() => setShowNewPass((p) => !p)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg cursor-pointer"
                      style={{ color: "var(--ink-secondary)" }}
                    >
                      {showNewPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor={`${baseId}-confpass`} className="text-sm font-medium">
                    Confirm New Password
                  </label>
                  <input
                    id={`${baseId}-confpass`}
                    type={showNewPass ? "text" : "password"}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    placeholder="Re-enter new password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                  />
                </div>

                {passError && (
                  <div
                    role="alert"
                    className="rounded-xl px-3.5 py-2 text-xs"
                    style={{
                      backgroundColor: "var(--status-expense-soft)",
                      color: "var(--status-expense)",
                    }}
                  >
                    {passError}
                  </div>
                )}

                {passSuccess && (
                  <div
                    role="status"
                    className="rounded-xl px-3.5 py-2 text-xs flex items-center gap-1.5"
                    style={{
                      backgroundColor: "var(--status-income-soft)",
                      color: "var(--status-income)",
                    }}
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    {passSuccess}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={passSaving}
                  className="px-5 min-h-[42px] rounded-xl text-sm font-semibold text-white cursor-pointer disabled:opacity-60"
                  style={{ backgroundColor: "var(--brand-emerald)" }}
                >
                  {passSaving ? "Updating…" : "Update Password"}
                </button>
              </form>
            )}
          </section>

          {/* Supabase & Vercel Status */}
          <section className="ledger-card p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-editorial text-xl font-semibold">Supabase Cloud Connection</h2>
                <p className="text-xs mt-1" style={{ color: "var(--ink-secondary)" }}>
                  Free PostgreSQL + Auth + Row-Level Security for 5–10+ private users.
                </p>
              </div>
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold shrink-0"
                style={{
                  backgroundColor:
                    mode === "supabase"
                      ? "var(--status-income-soft)"
                      : "var(--accent-gold-soft)",
                  color:
                    mode === "supabase" ? "var(--status-income)" : "var(--accent-gold)",
                }}
              >
                <Database className="w-3.5 h-3.5" />
                {mode === "supabase" ? "Connected Live" : "Local Demo Mode"}
              </span>
            </div>

            <ol
              className="mt-4 space-y-2 text-xs list-decimal list-inside leading-relaxed"
              style={{ color: "var(--ink-secondary)" }}
            >
              <li>
                Create a free project at <strong>supabase.com</strong> and open{" "}
                <strong>SQL Editor</strong>.
              </li>
              <li>
                Paste &amp; run the entire <code>supabase/schema.sql</code> file from this
                repository (creates tables, RLS policies, and automatic signup seeding).
              </li>
              <li>
                Add <code>NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
                <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> to <code>.env.local</code> (locally) and
                Vercel Project Environment Variables.
              </li>
            </ol>

            {mode === "demo" && (
              <div className="mt-4 pt-4 border-t flex items-center justify-between gap-3" style={{ borderColor: "var(--border-subtle)" }}>
                <span className="text-xs" style={{ color: "var(--ink-muted)" }}>
                  {supabaseConfigured
                    ? "Supabase is configured — click Auth in sidebar to sign in."
                    : "Restore original sample INR transactions & budgets."}
                </span>
                <button
                  type="button"
                  onClick={resetDemoData}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer"
                  style={{ borderColor: "var(--border-strong)" }}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Demo Data
                </button>
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Category Manager */}
        <div className="lg:col-span-6">
          <section className="ledger-card p-6">
            <h2 className="font-editorial text-xl font-semibold">Custom Categories</h2>
            <p className="text-xs mt-1 mb-4" style={{ color: "var(--ink-secondary)" }}>
              Organize your ledger and PDF spending breakdowns with custom categories.
            </p>

            <form onSubmit={handleAddCategory} className="grid sm:grid-cols-12 gap-2.5 mb-6">
              <div className="sm:col-span-5">
                <label htmlFor={`${baseId}-cname`} className="visually-hidden">
                  Category name
                </label>
                <input
                  id={`${baseId}-cname`}
                  type="text"
                  required
                  placeholder="New category name"
                  className="w-full"
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                />
              </div>
              <div className="sm:col-span-3">
                <label htmlFor={`${baseId}-ctype`} className="visually-hidden">
                  Category type
                </label>
                <select
                  id={`${baseId}-ctype`}
                  className="w-full"
                  value={catType}
                  onChange={(e) => setCatType(e.target.value as CategoryType)}
                >
                  <option value="expense">Expense</option>
                  <option value="income">Income</option>
                </select>
              </div>
              <div className="sm:col-span-2 flex items-center">
                <label htmlFor={`${baseId}-ccolor`} className="visually-hidden">
                  Category color
                </label>
                <input
                  id={`${baseId}-ccolor`}
                  type="color"
                  className="w-full p-1 cursor-pointer"
                  value={catColor}
                  onChange={(e) => setCatColor(e.target.value)}
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  className="w-full min-h-[44px] rounded-xl text-sm font-semibold text-white inline-flex items-center justify-center gap-1 cursor-pointer"
                  style={{ backgroundColor: "var(--brand-emerald)" }}
                >
                  <Plus className="w-4 h-4" />
                  Add
                </button>
              </div>
            </form>

            <div className="space-y-4">
              {(["expense", "income"] as const).map((groupType) => {
                const list = categories.filter((c) => c.type === groupType);
                return (
                  <div key={groupType}>
                    <h3
                      className="text-xs font-semibold uppercase tracking-wider mb-2"
                      style={{ color: "var(--ink-muted)" }}
                    >
                      {groupType === "expense" ? "Expense Categories" : "Income Categories"} (
                      {list.length})
                    </h3>
                    <div className="grid sm:grid-cols-2 gap-2">
                      {list.map((cat) => (
                        <div
                          key={cat.id}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border"
                          style={{
                            backgroundColor: "var(--bg-surface-elevated)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          <span className="inline-flex items-center gap-2 text-sm truncate">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: cat.color }}
                            />
                            <span className="truncate">{cat.name}</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => deleteCategory(cat.id)}
                            aria-label={`Delete category ${cat.name}`}
                            className="p-1 rounded hover:opacity-75 cursor-pointer shrink-0"
                            style={{ color: "var(--ink-muted)" }}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </AppShell>
  );
}

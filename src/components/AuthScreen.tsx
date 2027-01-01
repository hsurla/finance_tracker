"use client";

import React, { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Landmark,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useFinance } from "@/context/FinanceContext";

export function AuthScreen() {
  const { signIn, signUp, requestPasswordReset, enterDemoMode, supabaseConfigured } = useFinance();
  const [tab, setTab] = useState<"signin" | "signup" | "forgot">("signin");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);

    try {
      if (tab === "signin") {
        const res = await signIn(email.trim(), password);
        if (res.error) setError(res.error);
      } else if (tab === "signup") {
        const res = await signUp(fullName.trim(), email.trim(), password);
        if (res.error) setError(res.error);
        if (res.message) setNotice(res.message);
      } else {
        const res = await requestPasswordReset(email.trim());
        if (res.error) setError(res.error);
        if (res.message) setNotice(res.message);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="min-h-dvh grid lg:grid-cols-12"
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
      {/* Left Editorial Emerald Showcase */}
      <aside
        className="lg:col-span-6 xl:col-span-7 relative overflow-hidden p-8 sm:p-12 lg:p-16 flex flex-col justify-between text-[#F4F0E8] bg-ledger-grid"
        style={{ backgroundColor: "#0E3B2D" }}
      >
        <div
          className="pointer-events-none absolute -top-28 -right-24 w-96 h-96 rounded-full blur-3xl opacity-25"
          style={{ background: "radial-gradient(circle, #D4A84F 0%, transparent 70%)" }}
        />
        <div
          className="pointer-events-none absolute -bottom-32 -left-20 w-96 h-96 rounded-full blur-3xl opacity-20"
          style={{ background: "radial-gradient(circle, #34D399 0%, transparent 70%)" }}
        />

        <div className="relative z-10 flex items-center gap-3">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center border"
            style={{
              backgroundColor: "rgba(212, 168, 79, 0.14)",
              borderColor: "rgba(212, 168, 79, 0.4)",
              color: "#E3BC6B",
            }}
          >
            <Landmark className="w-5 h-5" />
          </div>
          <div>
            <p className="font-editorial text-xl font-semibold tracking-tight text-white">
              Verdant Ledger
            </p>
            <p className="text-xs uppercase tracking-[0.2em] text-[#A8C4B8]">
              Private Wealth &amp; Cashflow
            </p>
          </div>
        </div>

        <div className="relative z-10 my-10 max-w-xl">
          <span
            className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1 rounded-full mb-5 border"
            style={{
              backgroundColor: "rgba(255,255,255,0.06)",
              borderColor: "rgba(255,255,255,0.14)",
              color: "#E3BC6B",
            }}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Built for private individual ledgers in INR (₹)
          </span>
          <h1 className="font-editorial text-4xl sm:text-5xl font-semibold leading-[1.1] tracking-tight text-white">
            Clarity over every rupee, from daily UPI to executive PDF statements.
          </h1>
          <p className="mt-5 text-base leading-relaxed text-[#BED4CA]">
            Each member receives an isolated, row-level-secured ledger on Supabase—complete with
            multi-account transfers, live category budgets, interactive cashflow analytics, and
            boardroom-grade PDF statements.
          </p>

          {/* Mini statement preview card */}
          <div
            className="mt-8 rounded-2xl p-5 border backdrop-blur-sm"
            style={{
              backgroundColor: "rgba(8, 28, 21, 0.65)",
              borderColor: "rgba(212, 168, 79, 0.25)",
            }}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3 mb-4">
              <div>
                <p className="text-[11px] uppercase tracking-[0.16em] text-[#D9B462]">
                  Executive Statement Preview
                </p>
                <p className="font-editorial text-lg text-white mt-0.5">
                  Monthly Wealth &amp; Cashflow Dossier
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full bg-emerald-400/15 text-emerald-200 border border-emerald-400/25">
                <FileText className="w-3.5 h-3.5" />
                A4 Vector PDF
              </span>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-xl bg-white/5 p-3">
                <p className="text-[11px] text-[#9BB7AB]">Net Worth</p>
                <p className="font-num text-base sm:text-lg font-semibold text-white mt-1">
                  ₹6,42,850
                </p>
              </div>
              <div className="rounded-xl bg-white/5 p-3">
                <p className="text-[11px] text-[#9BB7AB]">Monthly Inflow</p>
                <p className="font-num text-base sm:text-lg font-semibold text-emerald-300 mt-1">
                  ₹1,56,750
                </p>
              </div>
              <div className="rounded-xl bg-white/5 p-3">
                <p className="text-[11px] text-[#9BB7AB]">Savings Rate</p>
                <p className="font-num text-base sm:text-lg font-semibold text-[#E8C574] mt-1">
                  61.2%
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex flex-wrap gap-6 text-xs text-[#A8C4B8]">
          <span className="inline-flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#E3BC6B]" />
            Supabase Row-Level Security
          </span>
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#E3BC6B]" />
            Free Vercel + Supabase Hosting
          </span>
        </div>
      </aside>

      {/* Right Auth Panel */}
      <main className="lg:col-span-6 xl:col-span-5 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md">
          <div className="ledger-card p-7 sm:p-9">
            {tab === "forgot" ? (
              <div className="mb-6">
                <button
                  type="button"
                  onClick={() => {
                    setTab("signin");
                    setError(null);
                    setNotice(null);
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold mb-4 hover:underline cursor-pointer"
                  style={{ color: "var(--brand-emerald)" }}
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to Sign In
                </button>
                <div className="flex items-center gap-2.5">
                  <span
                    className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: "var(--brand-emerald-soft)",
                      color: "var(--brand-emerald)",
                    }}
                  >
                    <KeyRound className="w-4 h-4" />
                  </span>
                  <div>
                    <h2 className="font-editorial text-2xl font-semibold">Reset your password</h2>
                  </div>
                </div>
                <p className="text-sm mt-2" style={{ color: "var(--ink-secondary)" }}>
                  Enter the email linked to your Verdant Ledger account and we&apos;ll send you a
                  secure recovery link.
                </p>
              </div>
            ) : (
              <>
                <div
                  className="grid grid-cols-2 p-1 rounded-xl mb-7"
                  style={{ backgroundColor: "var(--bg-muted)" }}
                  role="tablist"
                  aria-label="Authentication mode"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === "signin"}
                    onClick={() => {
                      setTab("signin");
                      setError(null);
                      setNotice(null);
                    }}
                    className="py-2.5 text-sm font-semibold rounded-lg transition-all cursor-pointer"
                    style={{
                      backgroundColor: tab === "signin" ? "var(--bg-surface)" : "transparent",
                      color: tab === "signin" ? "var(--ink-primary)" : "var(--ink-secondary)",
                      boxShadow: tab === "signin" ? "var(--shadow-card)" : "none",
                    }}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === "signup"}
                    onClick={() => {
                      setTab("signup");
                      setError(null);
                      setNotice(null);
                    }}
                    className="py-2.5 text-sm font-semibold rounded-lg transition-all cursor-pointer"
                    style={{
                      backgroundColor: tab === "signup" ? "var(--bg-surface)" : "transparent",
                      color: tab === "signup" ? "var(--ink-primary)" : "var(--ink-secondary)",
                      boxShadow: tab === "signup" ? "var(--shadow-card)" : "none",
                    }}
                  >
                    Create Account
                  </button>
                </div>

                <h2 className="font-editorial text-2xl font-semibold">
                  {tab === "signin" ? "Welcome back" : "Open your private ledger"}
                </h2>
                <p className="text-sm mt-1 mb-6" style={{ color: "var(--ink-secondary)" }}>
                  {tab === "signin"
                    ? "Sign in with your email to access your accounts and statements."
                    : "Create an isolated personal finance account with starter categories."}
                </p>
              </>
            )}

            {!supabaseConfigured && (
              <div
                className="mb-5 rounded-xl p-3.5 text-xs leading-relaxed border"
                style={{
                  backgroundColor: "var(--accent-gold-soft)",
                  borderColor: "var(--accent-gold)",
                  color: "var(--ink-primary)",
                }}
              >
                <strong>Local Demo Ready:</strong> Supabase keys aren&apos;t set in{" "}
                <code>.env.local</code> yet. Click <strong>Launch Interactive Demo</strong> below to
                explore every feature and PDF template immediately.
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {tab === "signup" && (
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="auth-name" className="text-sm font-medium">
                    Full Name <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="auth-name"
                    name="full_name"
                    type="text"
                    required
                    autoComplete="name"
                    placeholder="e.g. Ananya Iyer"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                  />
                </div>
              )}

              <div className="flex flex-col gap-1.5">
                <label htmlFor="auth-email" className="text-sm font-medium">
                  Email Address <span aria-hidden="true">*</span>
                </label>
                <input
                  id="auth-email"
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              {tab !== "forgot" && (
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="auth-password" className="text-sm font-medium">
                      Password <span aria-hidden="true">*</span>
                    </label>
                    {tab === "signin" && (
                      <button
                        type="button"
                        onClick={() => {
                          setTab("forgot");
                          setError(null);
                          setNotice(null);
                        }}
                        className="text-xs font-semibold hover:underline cursor-pointer"
                        style={{ color: "var(--brand-emerald)" }}
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      id="auth-password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={6}
                      autoComplete={tab === "signin" ? "current-password" : "new-password"}
                      placeholder="Minimum 6 characters"
                      className="w-full pr-11"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                    <button
                      type="button"
                      aria-pressed={showPassword}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg cursor-pointer"
                      style={{ color: "var(--ink-secondary)" }}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="rounded-xl px-3.5 py-2.5 text-sm"
                  style={{
                    backgroundColor: "var(--status-expense-soft)",
                    color: "var(--status-expense)",
                  }}
                >
                  {error}
                </div>
              )}

              {notice && (
                <div
                  role="status"
                  className="rounded-xl px-3.5 py-2.5 text-sm"
                  style={{
                    backgroundColor: "var(--status-income-soft)",
                    color: "var(--status-income)",
                  }}
                >
                  {notice}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[46px] rounded-xl font-semibold text-sm text-white inline-flex items-center justify-center gap-2 transition-opacity hover:opacity-95 disabled:opacity-60 cursor-pointer"
                style={{ backgroundColor: "var(--brand-emerald)" }}
              >
                {submitting
                  ? "Please wait..."
                  : tab === "signin"
                  ? "Sign In to Ledger"
                  : tab === "signup"
                  ? "Create Private Account"
                  : "Send Recovery Link"}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            <div className="relative my-6">
              <div
                className="absolute inset-0 flex items-center"
                aria-hidden="true"
              >
                <div
                  className="w-full border-t"
                  style={{ borderColor: "var(--border-subtle)" }}
                />
              </div>
              <div className="relative flex justify-center text-xs uppercase tracking-wider">
                <span
                  className="px-3"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    color: "var(--ink-muted)",
                  }}
                >
                  Or explore instantly
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={enterDemoMode}
              className="w-full min-h-[46px] rounded-xl font-semibold text-sm border inline-flex items-center justify-center gap-2 transition-colors hover:opacity-90 cursor-pointer"
              style={{
                borderColor: "var(--border-strong)",
                backgroundColor: "var(--bg-surface-elevated)",
                color: "var(--ink-primary)",
              }}
            >
              <Sparkles className="w-4 h-4" style={{ color: "var(--accent-gold)" }} />
              Launch Interactive Demo (Sample INR Data)
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}

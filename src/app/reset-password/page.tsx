"use client";

import React, { Suspense, useEffect, useId, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, CheckCircle2, Eye, EyeOff, KeyRound, Landmark } from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

function ResetPasswordInner() {
  const searchParams = useSearchParams();
  const baseId = useId();

  const [ready, setReady] = useState(false);
  const [hasRecoverySession, setHasRecoverySession] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    let active = true;
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setReady(true);
      setHasRecoverySession(false);
      return;
    }

    const code = searchParams.get("code");

    async function initRecovery() {
      if (!supabase) return;
      if (code) {
        const { error: exErr } = await supabase.auth.exchangeCodeForSession(code);
        if (!active) return;
        if (exErr) {
          setError("This recovery link is invalid or has expired. Please request a new reset email.");
          setHasRecoverySession(false);
          setReady(true);
          return;
        }
        setHasRecoverySession(true);
        setReady(true);
        return;
      }

      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!active) return;
      if (session) {
        setHasRecoverySession(true);
      }
      setReady(true);
    }

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === "PASSWORD_RECOVERY" || (event === "SIGNED_IN" && session)) {
        setHasRecoverySession(true);
        setReady(true);
      }
    });

    initRecovery();

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [searchParams]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match. Please check and try again.");
      return;
    }

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setError("Supabase is not configured.");
      return;
    }

    setSubmitting(true);
    try {
      const { error: updateErr } = await supabase.auth.updateUser({ password });
      if (updateErr) {
        setError(updateErr.message);
      } else {
        setSuccess(true);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="min-h-dvh flex items-center justify-center p-6"
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
      <div className="w-full max-w-md ledger-card p-7 sm:p-9">
        <div className="flex items-center gap-3 mb-6">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center"
            style={{ backgroundColor: "#0F4C3A", color: "#E3BC6B" }}
          >
            <Landmark className="w-5 h-5" />
          </div>
          <div>
            <p className="font-editorial text-lg font-semibold leading-tight">Verdant Ledger</p>
            <p className="text-[11px] uppercase tracking-[0.16em]" style={{ color: "var(--ink-muted)" }}>
              Account Recovery
            </p>
          </div>
        </div>

        {!ready ? (
          <p className="text-sm py-8 text-center" style={{ color: "var(--ink-secondary)" }}>
            Verifying your recovery link…
          </p>
        ) : success ? (
          <div className="space-y-5">
            <div
              role="status"
              className="rounded-xl p-4 flex items-start gap-3 border"
              style={{
                backgroundColor: "var(--status-income-soft)",
                borderColor: "var(--status-income)",
                color: "var(--status-income)",
              }}
            >
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="font-semibold">Password updated successfully</p>
                <p className="mt-1 opacity-90">
                  Your private ledger is secured with your new password.
                </p>
              </div>
            </div>
            <Link
              href="/"
              className="w-full min-h-[46px] rounded-xl font-semibold text-sm text-white inline-flex items-center justify-center gap-2"
              style={{ backgroundColor: "var(--brand-emerald)" }}
            >
              Open Dashboard
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        ) : !hasRecoverySession ? (
          <div className="space-y-5">
            <h1 className="font-editorial text-2xl font-semibold">Recovery link expired</h1>
            <p className="text-sm leading-relaxed" style={{ color: "var(--ink-secondary)" }}>
              {error ??
                "We couldn't find an active password recovery session. Request a fresh recovery email from the Sign In page."}
            </p>
            <Link
              href="/"
              className="w-full min-h-[46px] rounded-xl font-semibold text-sm text-white inline-flex items-center justify-center gap-2"
              style={{ backgroundColor: "var(--brand-emerald)" }}
            >
              Return to Sign In
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2.5 mb-2">
              <KeyRound className="w-5 h-5" style={{ color: "var(--accent-gold)" }} />
              <h1 className="font-editorial text-2xl font-semibold">Set a new password</h1>
            </div>
            <p className="text-sm mb-6" style={{ color: "var(--ink-secondary)" }}>
              Choose a strong password (minimum 8 characters) for your private ledger.
            </p>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor={`${baseId}-new`} className="text-sm font-medium">
                  New Password <span aria-hidden="true">*</span>
                </label>
                <div className="relative">
                  <input
                    id={`${baseId}-new`}
                    type={showPass ? "text" : "password"}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    className="w-full pr-11"
                    placeholder="At least 8 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    aria-pressed={showPass}
                    aria-label={showPass ? "Hide password" : "Show password"}
                    onClick={() => setShowPass((p) => !p)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg cursor-pointer"
                    style={{ color: "var(--ink-secondary)" }}
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor={`${baseId}-confirm`} className="text-sm font-medium">
                  Confirm New Password <span aria-hidden="true">*</span>
                </label>
                <input
                  id={`${baseId}-confirm`}
                  type={showPass ? "text" : "password"}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  placeholder="Re-enter your new password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
              </div>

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

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[46px] rounded-xl font-semibold text-sm text-white inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                style={{ backgroundColor: "var(--brand-emerald)" }}
              >
                {submitting ? "Updating Password…" : "Update Password"}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div
          className="min-h-dvh flex items-center justify-center p-6"
          style={{ backgroundColor: "var(--bg-canvas)", color: "var(--ink-secondary)" }}
        >
          Loading recovery page…
        </div>
      }
    >
      <ResetPasswordInner />
    </Suspense>
  );
}

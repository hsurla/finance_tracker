"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeftRight,
  Building2,
  FileSpreadsheet,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PieChart,
  Plus,
  Repeat,
  Settings,
  Sun,
  Target,
  Wallet,
  X,
} from "lucide-react";
import { useFinance } from "@/context/FinanceContext";
import { AuthScreen } from "@/components/AuthScreen";
import {
  COLOR_SCHEME_EVENT,
  getResolvedColorScheme,
  readStoredColorScheme,
  toggleColorSchemeOpposite,
} from "@/lib/theme";
import { TransactionModal } from "@/components/TransactionModal";

const NAV_ITEMS = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/transactions", label: "Transactions", icon: ArrowLeftRight },
  { href: "/accounts", label: "Accounts", icon: Wallet },
  { href: "/budgets", label: "Budgets", icon: PieChart },
  { href: "/recurring", label: "Recurring & Bills", icon: Repeat },
  { href: "/goals", label: "Savings Goals", icon: Target },
  { href: "/loans", label: "Loans & EMIs", icon: Building2 },
  { href: "/reports", label: "PDF & Reports", icon: FileSpreadsheet },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { mode, loading, profile, signOut } = useFinance();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [quickTxOpen, setQuickTxOpen] = useState(false);
  const [resolvedScheme, setResolvedScheme] = useState<"light" | "dark">("light");

  useEffect(() => {
    const sync = () => {
      const pref = readStoredColorScheme();
      setResolvedScheme(getResolvedColorScheme(pref));
    };
    sync();

    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onStorage = (e: StorageEvent) => {
      if (e.key === "color-scheme") {
        document
          .querySelectorAll<HTMLMetaElement>('meta[name="color-scheme"]')
          .forEach((meta) => {
            meta.content = e.newValue ?? "light dark";
          });
        sync();
      }
    };
    mq.addEventListener("change", sync);
    window.addEventListener("storage", onStorage);
    window.addEventListener(COLOR_SCHEME_EVENT, sync);
    return () => {
      mq.removeEventListener("change", sync);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(COLOR_SCHEME_EVENT, sync);
    };
  }, []);

  if (loading || mode === "loading") {
    return (
      <div
        className="min-h-dvh flex items-center justify-center p-8"
        style={{ backgroundColor: "var(--bg-canvas)" }}
      >
        <div className="flex flex-col items-center gap-3">
          <div
            className="w-11 h-11 rounded-2xl flex items-center justify-center animate-pulse"
            style={{ backgroundColor: "var(--brand-emerald)", color: "#fff" }}
          >
            <Landmark className="w-5 h-5" />
          </div>
          <p className="text-sm font-medium" style={{ color: "var(--ink-secondary)" }}>
            Loading Verdant Ledger…
          </p>
        </div>
      </div>
    );
  }

  if (mode === "unauthenticated") {
    return <AuthScreen />;
  }

  const initials = (profile?.full_name || "VL")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const handleThemeToggle = () => {
    const next = toggleColorSchemeOpposite();
    setResolvedScheme(getResolvedColorScheme(next));
  };

  return (
    <div className="min-h-dvh flex flex-col lg:flex-row" style={{ backgroundColor: "var(--bg-canvas)" }}>
      {/* Desktop Editorial Sidebar */}
      <aside
        className="hidden lg:flex lg:flex-col lg:w-68 xl:w-72 shrink-0 text-[#EAF2EE] border-r sticky top-0 h-dvh"
        style={{
          backgroundColor: "var(--bg-sidebar)",
          borderColor: "rgba(255,255,255,0.08)",
        }}
      >
        <div className="px-6 pt-6 pb-5 flex items-center gap-3">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center border shrink-0"
            style={{
              backgroundColor: "rgba(212, 168, 79, 0.14)",
              borderColor: "rgba(212, 168, 79, 0.35)",
              color: "#E3BC6B",
            }}
          >
            <Landmark className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="font-editorial text-lg font-semibold leading-tight text-white truncate">
              Verdant Ledger
            </p>
            <p className="text-[11px] uppercase tracking-[0.18em] text-[#9BB8AC]">
              {mode === "demo" ? "Interactive Demo" : "Private Vault"}
            </p>
          </div>
        </div>

        <div className="px-4 mb-5">
          <button
            type="button"
            onClick={() => setQuickTxOpen(true)}
            className="w-full min-h-[44px] rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-transform active:scale-[0.99] cursor-pointer"
            style={{
              backgroundColor: "#D4A84F",
              color: "#0C251C",
            }}
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            Record Entry
          </button>
        </div>

        <nav aria-label="Primary navigation" className="flex-1 px-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors"
                style={{
                  backgroundColor: active ? "rgba(255,255,255,0.12)" : "transparent",
                  color: active ? "#FFFFFF" : "#B4CCC1",
                }}
              >
                <Icon
                  className="w-4 h-4 shrink-0"
                  style={{ color: active ? "#E3BC6B" : "#8FB0A2" }}
                />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div
          className="p-4 m-3 rounded-xl border"
          style={{
            backgroundColor: "rgba(255,255,255,0.04)",
            borderColor: "rgba(255,255,255,0.08)",
          }}
        >
          <div className="flex items-center gap-3">
            <div
              className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0"
              style={{ backgroundColor: "#1D614B", color: "#F6EFE2" }}
            >
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-white truncate">
                {profile?.full_name ?? "Member"}
              </p>
              <p className="text-xs text-[#9BB8AC] truncate">{profile?.email}</p>
            </div>
          </div>

          <div className="mt-3 pt-3 border-t border-white/10 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleThemeToggle}
              className="inline-flex items-center gap-1.5 text-xs text-[#C7DBD1] hover:text-white px-2.5 py-1.5 rounded-lg bg-white/5 cursor-pointer"
              aria-label={`Switch to ${resolvedScheme === "dark" ? "light" : "dark"} theme`}
            >
              {resolvedScheme === "dark" ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-[#E3BC6B]" />
                  Light
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-[#E3BC6B]" />
                  Dark
                </>
              )}
            </button>
            <button
              type="button"
              onClick={signOut}
              className="inline-flex items-center gap-1.5 text-xs text-[#C7DBD1] hover:text-white px-2.5 py-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              {mode === "demo" ? "Auth" : "Sign Out"}
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Header */}
      <header
        className="lg:hidden sticky top-0 z-30 flex items-center justify-between px-4 py-3 border-b"
        style={{
          backgroundColor: "var(--bg-sidebar)",
          borderColor: "rgba(255,255,255,0.08)",
          color: "#FFFFFF",
        }}
      >
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
            className="p-2 -ml-1 rounded-lg hover:bg-white/10 cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="font-editorial text-lg font-semibold">Verdant Ledger</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleThemeToggle}
            aria-label={`Switch to ${resolvedScheme === "dark" ? "light" : "dark"} theme`}
            className="p-2 rounded-lg bg-white/10 cursor-pointer"
          >
            {resolvedScheme === "dark" ? (
              <Sun className="w-4 h-4 text-[#E3BC6B]" />
            ) : (
              <Moon className="w-4 h-4 text-[#E3BC6B]" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setQuickTxOpen(true)}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            style={{ backgroundColor: "#D4A84F", color: "#0C251C" }}
          >
            <Plus className="w-3.5 h-3.5" />
            Add
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div
            className="relative w-72 max-w-[82vw] h-full flex flex-col text-white p-5 z-10"
            style={{ backgroundColor: "var(--bg-sidebar)" }}
          >
            <div className="flex items-center justify-between pb-5 border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <Landmark className="w-5 h-5 text-[#E3BC6B]" />
                <span className="font-editorial text-lg font-semibold">Verdant Ledger</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation"
                className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav aria-label="Mobile navigation" className="mt-4 space-y-1 flex-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-medium"
                    style={{
                      backgroundColor: active ? "rgba(255,255,255,0.12)" : "transparent",
                      color: active ? "#FFFFFF" : "#B4CCC1",
                    }}
                  >
                    <Icon
                      className="w-4 h-4"
                      style={{ color: active ? "#E3BC6B" : "#8FB0A2" }}
                    />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                signOut();
              }}
              className="mt-auto flex items-center justify-center gap-2 py-2.5 rounded-xl bg-white/10 text-sm cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              {mode === "demo" ? "Sign In / Switch Account" : "Sign Out"}
            </button>
          </div>
        </div>
      )}

      {/* Main Content Workspace */}
      <main className="flex-1 min-w-0">
        {mode === "demo" && (
          <div
            className="px-4 sm:px-8 py-2 text-xs flex flex-wrap items-center justify-between gap-2 border-b"
            style={{
              backgroundColor: "var(--accent-gold-soft)",
              borderColor: "var(--border-subtle)",
              color: "var(--ink-primary)",
            }}
          >
            <span>
              <strong>Interactive Demo Mode</strong> — Changes save locally in your browser. Connect
              your free Supabase project in <code>.env.local</code> for live multi-user cloud sync.
            </span>
            <Link
              href="/settings"
              className="font-semibold underline underline-offset-2"
              style={{ color: "var(--brand-emerald)" }}
            >
              Setup Supabase →
            </Link>
          </div>
        )}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">{children}</div>
      </main>

      <TransactionModal open={quickTxOpen} onClose={() => setQuickTxOpen(false)} />
    </div>
  );
}

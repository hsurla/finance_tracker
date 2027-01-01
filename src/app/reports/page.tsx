"use client";

import React, { useEffect, useId, useMemo, useState } from "react";
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Landmark,
  Loader2,
  Sparkles,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useFinance } from "@/context/FinanceContext";
import {
  computeBudgetStatuses,
  computeCategoryBreakdown,
  computeGoalProgress,
  computeMonthlyTrend,
  computeNetWorth,
} from "@/lib/analytics";
import { exportTransactionsToCSV } from "@/lib/csv";
import { computeLoanSummary } from "@/lib/loans";
import {
  ACCOUNT_TYPE_LABELS,
  formatINR,
  formatINRCompact,
  formatMonthLabel,
  formatShortDate,
  getMonthDateBounds,
  getMonthKey,
  getTodayISO,
} from "@/lib/format";
import type { ReportConfig } from "@/types/finance";

type PeriodPreset = "this_month" | "last_month" | "last_3_months" | "indian_fy" | "all_time";

function getPresetBounds(preset: PeriodPreset): { start: string; end: string; subtitle: string } {
  const now = new Date();
  if (preset === "this_month") {
    const mk = getMonthKey(now);
    const b = getMonthDateBounds(mk);
    return { ...b, subtitle: `Monthly Statement · ${formatMonthLabel(mk)}` };
  }
  if (preset === "last_month") {
    const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const mk = getMonthKey(prev);
    const b = getMonthDateBounds(mk);
    return { ...b, subtitle: `Monthly Statement · ${formatMonthLabel(mk)}` };
  }
  if (preset === "last_3_months") {
    const startD = new Date(now.getFullYear(), now.getMonth() - 2, 1);
    const endB = getMonthDateBounds(getMonthKey(now));
    return {
      start: `${startD.getFullYear()}-${String(startD.getMonth() + 1).padStart(2, "0")}-01`,
      end: endB.end,
      subtitle: "Quarterly Wealth & Cashflow Statement",
    };
  }
  if (preset === "indian_fy") {
    // Indian Financial Year: April 1 to March 31
    const fyStartYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
    return {
      start: `${fyStartYear}-04-01`,
      end: `${fyStartYear + 1}-03-31`,
      subtitle: `Indian Financial Year Statement · FY ${fyStartYear}–${String(fyStartYear + 1).slice(-2)}`,
    };
  }
  return {
    start: "2020-01-01",
    end: getTodayISO(),
    subtitle: "Complete Historical Wealth Statement",
  };
}

export default function ReportsPage() {
  const { profile, accounts, accountsWithBalances, categories, transactions, budgets, goals, loans } =
    useFinance();
  const baseId = useId();

  const initialPreset = useMemo(() => getPresetBounds("this_month"), []);

  const [preset, setPreset] = useState<PeriodPreset>("this_month");
  const [config, setConfig] = useState<ReportConfig>({
    title: "Personal Financial Statement",
    subtitle: initialPreset.subtitle,
    preparedFor: profile?.full_name || "Account Holder",
    note: "Prepared using Verdant Ledger. All monetary values are denominated in Indian Rupees (INR ₹).",
    startDate: initialPreset.start,
    endDate: initialPreset.end,
    accountId: "all",
    includeSummary: true,
    includeCashflowChart: true,
    includeAccounts: true,
    includeCategories: true,
    includeBudgets: true,
    includeGoals: true,
    includeLoans: true,
    includeTransactions: true,
  });

  const [downloading, setDownloading] = useState(false);
  const [downloadDone, setDownloadDone] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  useEffect(() => {
    if (profile?.full_name) {
      setConfig((prev) => ({ ...prev, preparedFor: profile.full_name }));
    }
  }, [profile?.full_name]);

  function applyPreset(nextPreset: PeriodPreset) {
    setPreset(nextPreset);
    const bounds = getPresetBounds(nextPreset);
    setConfig((prev) => ({
      ...prev,
      startDate: bounds.start,
      endDate: bounds.end,
      subtitle: bounds.subtitle,
    }));
  }

  // Filter transactions & accounts according to report config
  const filteredTransactions = useMemo(() => {
    return transactions
      .filter((tx) => {
        if (tx.occurred_on < config.startDate || tx.occurred_on > config.endDate) return false;
        if (
          config.accountId !== "all" &&
          tx.account_id !== config.accountId &&
          tx.transfer_to_account_id !== config.accountId
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.occurred_on.localeCompare(a.occurred_on));
  }, [transactions, config.startDate, config.endDate, config.accountId]);

  const scopedAccounts = useMemo(
    () =>
      config.accountId === "all"
        ? accountsWithBalances.filter((a) => !a.is_archived)
        : accountsWithBalances.filter((a) => a.id === config.accountId),
    [accountsWithBalances, config.accountId]
  );

  const netWorth = useMemo(() => computeNetWorth(scopedAccounts), [scopedAccounts]);

  const periodSummary = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of filteredTransactions) {
      if (tx.type === "income") income += tx.amount;
      else if (tx.type === "expense") expense += tx.amount;
    }
    const netSavings = income - expense;
    const savingsRate = income > 0 ? (netSavings / income) * 100 : 0;
    const expenseRatio = income > 0 ? (expense / income) * 100 : 0;

    const d1 = new Date(config.startDate);
    const d2 = new Date(config.endDate);
    const days = Math.max(
      1,
      Math.round(Math.abs(d2.getTime() - d1.getTime()) / (1000 * 60 * 60 * 24)) + 1
    );
    const dailyAvgExpense = expense / days;

    return {
      income,
      expense,
      netSavings,
      savingsRate,
      dailyAvgExpense,
      expenseRatio,
      txCount: filteredTransactions.length,
    };
  }, [filteredTransactions, config.startDate, config.endDate]);

  const categoryBreakdown = useMemo(
    () => computeCategoryBreakdown(filteredTransactions, categories, "expense"),
    [filteredTransactions, categories]
  );

  const monthlyTrend = useMemo(() => {
    const [y, m] = config.endDate.split("-").map(Number);
    const anchor = y && m ? new Date(y, m - 1, 1) : new Date();
    return computeMonthlyTrend(transactions, 6, anchor);
  }, [transactions, config.endDate]);

  const budgetMonthKey = config.endDate.slice(0, 7);
  const budgetStatuses = useMemo(
    () => computeBudgetStatuses(budgets, transactions, categories, budgetMonthKey),
    [budgets, transactions, categories, budgetMonthKey]
  );

  const goalProgress = useMemo(
    () => computeGoalProgress(goals, accountsWithBalances),
    [goals, accountsWithBalances]
  );

  const loanSummaries = useMemo(() => loans.map((l) => computeLoanSummary(l)), [loans]);

  const referenceId = useMemo(() => {
    const stamp = config.endDate.replace(/-/g, "");
    return `VL-${stamp}-${String(filteredTransactions.length).padStart(3, "0")}`;
  }, [config.endDate, filteredTransactions.length]);

  const generatedDate = useMemo(() => formatShortDate(getTodayISO()), []);

  const accMap = useMemo(() => new Map(accounts.map((a) => [a.id, a.name])), [accounts]);
  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  async function handleDownloadPDF() {
    setDownloading(true);
    setPdfError(null);
    setDownloadDone(false);

    try {
      const [{ pdf }, { ExecutiveStatementPDF, registerPdfFonts }] = await Promise.all([
        import("@react-pdf/renderer"),
        import("@/components/pdf/ExecutiveStatementPDF"),
      ]);

      registerPdfFonts(window.location.origin);

      const doc = (
        <ExecutiveStatementPDF
          config={config}
          referenceId={referenceId}
          generatedDate={generatedDate}
          netWorth={netWorth}
          periodSummary={periodSummary}
          monthlyTrend={monthlyTrend}
          accountsWithBalances={scopedAccounts}
          categoryBreakdown={categoryBreakdown}
          budgetStatuses={budgetStatuses}
          goalProgress={goalProgress}
          loanSummaries={loanSummaries}
          transactions={filteredTransactions}
          categories={categories}
        />
      );

      const blob = await pdf(doc).toBlob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      const safeName = config.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "");
      link.download = `${safeName || "verdant-statement"}-${config.startDate}-to-${config.endDate}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 4000);

      setDownloadDone(true);
      setTimeout(() => setDownloadDone(false), 3500);
    } catch (err) {
      setPdfError(
        err instanceof Error ? err.message : "Failed to build PDF statement. Please retry."
      );
    } finally {
      setDownloading(false);
    }
  }

  const maxTrendVal = Math.max(1000, ...monthlyTrend.flatMap((t) => [t.income, t.expense]));

  return (
    <AppShell>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <p
            className="text-xs font-semibold uppercase tracking-[0.18em] inline-flex items-center gap-1.5"
            style={{ color: "var(--accent-gold)" }}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Executive Data Extraction Studio
          </p>
          <h1 className="font-editorial text-3xl font-semibold mt-1">
            PDF Statements &amp; Exports
          </h1>
          <p className="text-sm mt-1" style={{ color: "var(--ink-secondary)" }}>
            Customize your period, toggle executive sections, preview the A4 dossier live, and
            download a vector PDF or Excel-ready CSV.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() =>
              exportTransactionsToCSV(
                filteredTransactions,
                accounts,
                categories,
                `verdant-ledger-${config.startDate}-to-${config.endDate}.csv`
              )
            }
            className="inline-flex items-center gap-2 px-4 min-h-[44px] rounded-xl text-sm font-semibold border cursor-pointer"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-strong)",
            }}
          >
            <FileSpreadsheet className="w-4 h-4" />
            Export CSV
          </button>

          <button
            type="button"
            disabled={downloading}
            onClick={handleDownloadPDF}
            className="inline-flex items-center gap-2 px-5 min-h-[44px] rounded-xl text-sm font-semibold text-white cursor-pointer disabled:opacity-65 shadow-sm"
            style={{ backgroundColor: "var(--brand-emerald)" }}
          >
            {downloading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Rendering Vector PDF…
              </>
            ) : downloadDone ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-[#E3BC6B]" />
                PDF Downloaded!
              </>
            ) : (
              <>
                <Download className="w-4 h-4 text-[#E3BC6B]" />
                Download Executive PDF
              </>
            )}
          </button>
        </div>
      </div>

      {pdfError && (
        <div
          role="alert"
          className="mb-5 rounded-xl px-4 py-3 text-sm"
          style={{
            backgroundColor: "var(--status-expense-soft)",
            color: "var(--status-expense)",
          }}
        >
          {pdfError}
        </div>
      )}

      {/* Split Studio Layout: Left Configurator, Right Live A4 Statement Preview */}
      <div className="grid xl:grid-cols-12 gap-6 items-start">
        {/* Configurator Panel */}
        <aside className="xl:col-span-4 space-y-5">
          <div className="ledger-card p-5 space-y-4">
            <h2 className="font-editorial text-lg font-semibold">1. Statement Period &amp; Scope</h2>

            {/* Preset Pills */}
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "this_month", label: "This Month" },
                  { id: "last_month", label: "Last Month" },
                  { id: "last_3_months", label: "Last 3 Months" },
                  { id: "indian_fy", label: "Indian FY" },
                  { id: "all_time", label: "All Time" },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p.id)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer"
                  style={{
                    backgroundColor:
                      preset === p.id ? "var(--brand-emerald)" : "var(--bg-surface-elevated)",
                    borderColor: preset === p.id ? "var(--brand-emerald)" : "var(--border-subtle)",
                    color: preset === p.id ? "#FFFFFF" : "var(--ink-primary)",
                  }}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <label htmlFor={`${baseId}-start`} className="text-xs font-medium">
                  From Date
                </label>
                <input
                  id={`${baseId}-start`}
                  type="date"
                  className="w-full"
                  value={config.startDate}
                  onChange={(e) => setConfig((c) => ({ ...c, startDate: e.target.value }))}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor={`${baseId}-end`} className="text-xs font-medium">
                  To Date
                </label>
                <input
                  id={`${baseId}-end`}
                  type="date"
                  className="w-full"
                  value={config.endDate}
                  onChange={(e) => setConfig((c) => ({ ...c, endDate: e.target.value }))}
                />
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor={`${baseId}-acc`} className="text-xs font-medium">
                Account Scope
              </label>
              <select
                id={`${baseId}-acc`}
                value={config.accountId}
                onChange={(e) => setConfig((c) => ({ ...c, accountId: e.target.value }))}
              >
                <option value="all">All Active Accounts</option>
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="ledger-card p-5 space-y-4">
            <h2 className="font-editorial text-lg font-semibold">2. Document Identity</h2>

            <div className="flex flex-col gap-1">
              <label htmlFor={`${baseId}-title`} className="text-xs font-medium">
                Statement Title
              </label>
              <input
                id={`${baseId}-title`}
                type="text"
                value={config.title}
                onChange={(e) => setConfig((c) => ({ ...c, title: e.target.value }))}
              />
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor={`${baseId}-holder`} className="text-xs font-medium">
                Prepared For
              </label>
              <input
                id={`${baseId}-holder`}
                type="text"
                value={config.preparedFor}
                onChange={(e) => setConfig((c) => ({ ...c, preparedFor: e.target.value }))}
              />
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor={`${baseId}-note`} className="text-xs font-medium">
                Executive Remarks (Optional)
              </label>
              <textarea
                id={`${baseId}-note`}
                rows={2}
                value={config.note}
                onChange={(e) => setConfig((c) => ({ ...c, note: e.target.value }))}
              />
            </div>
          </div>

          <div className="ledger-card p-5">
            <fieldset>
              <legend className="font-editorial text-lg font-semibold mb-3">
                3. Sections to Include
              </legend>
              <div className="space-y-2.5">
                {(
                  [
                    { key: "includeSummary", label: "Executive KPI Summary & Ratios" },
                    { key: "includeCashflowChart", label: "6-Month Vector Cashflow Chart" },
                    { key: "includeAccounts", label: "Account Portfolio & Balance Sheet" },
                    { key: "includeCategories", label: "Category Spending Breakdown" },
                    { key: "includeBudgets", label: "Monthly Budget Scorecard" },
                    { key: "includeGoals", label: "Savings Goals & Milestones" },
                    { key: "includeLoans", label: "Loans & EMI Obligations" },
                    { key: "includeTransactions", label: "Full Itemized Transaction Ledger" },
                  ] as const
                ).map((item) => {
                  const id = `${baseId}-sec-${item.key}`;
                  return (
                    <div key={item.key} className="flex items-center gap-2.5">
                      <input
                        id={id}
                        type="checkbox"
                        checked={config[item.key]}
                        onChange={(e) =>
                          setConfig((c) => ({ ...c, [item.key]: e.target.checked }))
                        }
                        className="w-4 h-4 min-h-0 rounded cursor-pointer"
                      />
                      <label htmlFor={id} className="text-sm cursor-pointer">
                        {item.label}
                      </label>
                    </div>
                  );
                })}
              </div>
            </fieldset>
          </div>
        </aside>

        {/* Live A4 Paper Dossier Preview */}
        <section aria-label="Live A4 Statement Preview" className="xl:col-span-8">
          <div className="flex items-center justify-between mb-3">
            <span
              className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider"
              style={{ color: "var(--ink-secondary)" }}
            >
              <FileText className="w-4 h-4" style={{ color: "var(--accent-gold)" }} />
              Live A4 Executive Dossier Preview
            </span>
            <span className="font-num text-xs" style={{ color: "var(--ink-muted)" }}>
              Ref: {referenceId} · {filteredTransactions.length} entries
            </span>
          </div>

          {/* Crisp light-paper A4 preview surface (always ivory/white paper like real PDF) */}
          <div
            className="rounded-2xl border shadow-xl overflow-hidden bg-white text-[#14201C] p-6 sm:p-8 space-y-6"
            style={{ borderColor: "var(--border-strong)" }}
          >
            {/* Masthead */}
            <div
              className="rounded-xl p-5 sm:p-6 text-white border-b-4"
              style={{
                backgroundColor: "#0E3B2D",
                borderBottomColor: "#B58931",
              }}
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.22em] text-[#E5C170] font-semibold flex items-center gap-1.5">
                    <Landmark className="w-3.5 h-3.5" />
                    Verdant Ledger · Private Statement
                  </p>
                  <h2 className="font-editorial text-2xl sm:text-3xl font-bold mt-1.5 text-white">
                    {config.title}
                  </h2>
                  <p className="text-xs text-[#C4D9D0] mt-1">{config.subtitle}</p>
                </div>

                <div
                  className="rounded-lg px-4 py-3 text-xs space-y-1 border min-w-[200px]"
                  style={{
                    backgroundColor: "rgba(255,255,255,0.08)",
                    borderColor: "rgba(229,193,112,0.35)",
                  }}
                >
                  <div className="flex justify-between gap-4">
                    <span className="text-[#A8C3B7]">Holder</span>
                    <span className="font-semibold text-white">{config.preparedFor}</span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span className="text-[#A8C3B7]">Period</span>
                    <span className="font-num font-semibold text-white">
                      {formatShortDate(config.startDate)} – {formatShortDate(config.endDate)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span className="text-[#A8C3B7]">Issued</span>
                    <span className="font-num font-semibold text-white">{generatedDate}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Preview Section 1: KPI Summary */}
            {config.includeSummary && (
              <div>
                <div className="flex items-center justify-between pb-1.5 mb-3 border-b border-[#E2DACB]">
                  <h3 className="font-editorial text-base font-bold text-[#0E3B2D]">
                    Executive Financial Summary
                  </h3>
                  <span className="text-[10px] uppercase tracking-widest text-[#73857E]">
                    Consolidated INR Position
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-3">
                  <div className="rounded-lg p-3.5 text-white" style={{ backgroundColor: "#0F4C3A" }}>
                    <p className="text-[10px] uppercase tracking-wider text-[#B9D6CA] font-semibold">
                      Net Worth
                    </p>
                    <p className="font-num text-[15px] sm:text-base font-bold mt-1 whitespace-nowrap">
                      {formatINR(netWorth.netWorth)}
                    </p>
                    <p className="text-[10px] text-[#D3E6DD] mt-1">
                      Assets {formatINRCompact(netWorth.assets)}
                    </p>
                  </div>
                  <div className="rounded-lg p-3.5 bg-[#FAF8F3] border border-[#E2DACB]">
                    <p className="text-[10px] uppercase tracking-wider text-[#4B5D56] font-semibold">
                      Period Inflow
                    </p>
                    <p className="font-num text-lg font-bold mt-1 text-[#0F6B4E]">
                      {formatINR(periodSummary.income)}
                    </p>
                    <p className="text-[10px] text-[#73857E] mt-1">Income credits</p>
                  </div>
                  <div className="rounded-lg p-3.5 bg-[#FAF8F3] border border-[#E2DACB]">
                    <p className="text-[10px] uppercase tracking-wider text-[#4B5D56] font-semibold">
                      Period Outflow
                    </p>
                    <p className="font-num text-lg font-bold mt-1 text-[#B23B3B]">
                      {formatINR(periodSummary.expense)}
                    </p>
                    <p className="text-[10px] text-[#73857E] mt-1">
                      {periodSummary.expenseRatio.toFixed(1)}% of inflow
                    </p>
                  </div>
                  <div className="rounded-lg p-3.5 bg-[#FAF8F3] border border-[#E2DACB]">
                    <p className="text-[10px] uppercase tracking-wider text-[#4B5D56] font-semibold">
                      Net Savings
                    </p>
                    <p className="font-num text-lg font-bold mt-1 text-[#B58931]">
                      {formatINR(periodSummary.netSavings)}
                    </p>
                    <p className="text-[10px] text-[#73857E] mt-1">
                      {periodSummary.savingsRate.toFixed(1)}% rate
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-lg bg-[#FAF3E4] border border-[#E5D3AC] px-4 py-2.5 text-xs">
                  <div>
                    <p className="text-[10px] uppercase text-[#7E6225] font-semibold">Daily Avg Spend</p>
                    <p className="font-num font-bold mt-0.5">
                      {formatINR(periodSummary.dailyAvgExpense)}/day
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase text-[#7E6225] font-semibold">Top Category</p>
                    <p className="font-bold mt-0.5 truncate">
                      {categoryBreakdown[0]?.name ?? "None"}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase text-[#7E6225] font-semibold">Entries</p>
                    <p className="font-num font-bold mt-0.5">{periodSummary.txCount}</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase text-[#7E6225] font-semibold">Accounts</p>
                    <p className="font-num font-bold mt-0.5">{scopedAccounts.length} active</p>
                  </div>
                </div>
              </div>
            )}

            {/* Preview Section 2: 6-Month Cash Flow Visual */}
            {config.includeCashflowChart && monthlyTrend.length > 0 && (
              <div>
                <div className="flex items-center justify-between pb-1.5 mb-3 border-b border-[#E2DACB]">
                  <h3 className="font-editorial text-base font-bold text-[#0E3B2D]">
                    6-Month Cash Flow Trajectory
                  </h3>
                  <div className="flex items-center gap-3 text-[11px] text-[#4B5D56]">
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-xs bg-[#1B6B54]" />
                      Income
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-xs bg-[#B58931]" />
                      Expense
                    </span>
                  </div>
                </div>

                <div className="rounded-lg bg-[#FAF8F3] border border-[#E2DACB] p-4">
                  <div className="grid grid-cols-6 gap-2 items-end h-32">
                    {monthlyTrend.map((pt) => {
                      const incPct = Math.max(4, (pt.income / maxTrendVal) * 100);
                      const expPct = Math.max(4, (pt.expense / maxTrendVal) * 100);
                      return (
                        <div key={pt.monthKey} className="flex flex-col items-center h-full justify-end">
                          <div className="flex items-end gap-1.5 h-24 w-full justify-center">
                            <div
                              title={`Income: ${formatINR(pt.income)}`}
                              className="w-4 rounded-t-xs bg-[#1B6B54]"
                              style={{ height: `${incPct}%` }}
                            />
                            <div
                              title={`Expense: ${formatINR(pt.expense)}`}
                              className="w-4 rounded-t-xs bg-[#B58931]"
                              style={{ height: `${expPct}%` }}
                            />
                          </div>
                          <span className="text-[10px] text-[#4B5D56] mt-2 font-medium">
                            {pt.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* Preview Section 3: Accounts Table */}
            {config.includeAccounts && (
              <div>
                <div className="flex items-center justify-between pb-1.5 mb-3 border-b border-[#E2DACB]">
                  <h3 className="font-editorial text-base font-bold text-[#0E3B2D]">
                    Account Portfolio &amp; Balances
                  </h3>
                  <span className="text-[10px] uppercase tracking-widest text-[#73857E]">
                    Live Balance Sheet
                  </span>
                </div>
                <div className="rounded-lg border border-[#E2DACB] overflow-hidden text-xs">
                  <div className="grid grid-cols-12 bg-[#0E3B2D] text-white px-3 py-2 font-semibold uppercase text-[10px] tracking-wider">
                    <span className="col-span-5">Account</span>
                    <span className="col-span-3">Type</span>
                    <span className="col-span-4 text-right">Current Balance</span>
                  </div>
                  {scopedAccounts.map((acc, idx) => (
                    <div
                      key={acc.id}
                      className={`grid grid-cols-12 px-3 py-2 border-t border-[#EFEAE0] ${
                        idx % 2 === 1 ? "bg-[#FAF8F3]" : ""
                      }`}
                    >
                      <div className="col-span-5">
                        <p className="font-semibold">{acc.name}</p>
                        <p className="text-[10px] text-[#73857E]">{acc.institution}</p>
                      </div>
                      <span className="col-span-3 text-[#4B5D56] self-center">
                        {ACCOUNT_TYPE_LABELS[acc.type] ?? acc.type}
                      </span>
                      <span
                        className={`col-span-4 text-right font-num font-bold self-center ${
                          acc.current_balance < 0 ? "text-[#B23B3B]" : "text-[#14201C]"
                        }`}
                      >
                        {formatINR(acc.current_balance, true)}
                      </span>
                    </div>
                  ))}
                  <div className="grid grid-cols-12 px-3 py-2 bg-[#EAF4F0] border-t border-[#E2DACB] font-bold text-[#0E3B2D]">
                    <span className="col-span-8">Consolidated Net Worth</span>
                    <span className="col-span-4 text-right font-num">
                      {formatINR(netWorth.netWorth, true)}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Preview Section 4: Category Breakdown */}
            {config.includeCategories && categoryBreakdown.length > 0 && (
              <div>
                <div className="flex items-center justify-between pb-1.5 mb-3 border-b border-[#E2DACB]">
                  <h3 className="font-editorial text-base font-bold text-[#0E3B2D]">
                    Expense Allocation by Category
                  </h3>
                  <span className="text-[10px] uppercase tracking-widest text-[#73857E]">
                    {categoryBreakdown.length} Categories
                  </span>
                </div>
                <div className="rounded-lg border border-[#E2DACB] px-4 py-2 divide-y divide-[#EFEAE0]">
                  {categoryBreakdown.slice(0, 6).map((cat) => (
                    <div key={cat.categoryId} className="py-2 flex items-center gap-3 text-xs">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: cat.color }}
                      />
                      <span className="w-36 truncate font-semibold">{cat.name}</span>
                      <div className="flex-1 h-2 bg-[#EBE5D9] rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.max(4, Math.min(100, cat.percentage))}%`,
                            backgroundColor: cat.color,
                          }}
                        />
                      </div>
                      <span className="font-num font-bold w-24 text-right">
                        {formatINR(cat.amount)}
                      </span>
                      <span className="font-num text-[11px] text-[#73857E] w-11 text-right">
                        {cat.percentage.toFixed(0)}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Preview Section 5: Budget Scorecard */}
            {config.includeBudgets && budgetStatuses.length > 0 && (
              <div>
                <div className="flex items-center justify-between pb-1.5 mb-3 border-b border-[#E2DACB]">
                  <h3 className="font-editorial text-base font-bold text-[#0E3B2D]">
                    Budget Adherence Scorecard
                  </h3>
                  <span className="text-[10px] uppercase tracking-widest text-[#73857E]">
                    {formatMonthLabel(budgetMonthKey)}
                  </span>
                </div>
                <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
                  {budgetStatuses.map((b) => (
                    <div
                      key={b.budget.id}
                      className="rounded-lg border border-[#E2DACB] bg-[#FAF8F3] px-3 py-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold truncate">{b.category?.name}</p>
                        <p className="font-num text-[11px] text-[#73857E]">
                          {formatINR(b.spent)} / {formatINR(b.budget.limit_amount)}
                        </p>
                      </div>
                      <span
                        className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full shrink-0"
                        style={{
                          backgroundColor:
                            b.status === "exceeded"
                              ? "#FCEEEE"
                              : b.status === "warning"
                              ? "#FAF3E4"
                              : "#EAF4F0",
                          color:
                            b.status === "exceeded"
                              ? "#B23B3B"
                              : b.status === "warning"
                              ? "#B58931"
                              : "#0F6B4E",
                        }}
                      >
                        {b.percentage.toFixed(0)}% ·{" "}
                        {b.status === "exceeded"
                          ? "Over"
                          : b.status === "warning"
                          ? "Near"
                          : "OK"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Preview Section 5B: Savings Goals Progress */}
            {config.includeGoals && goalProgress.length > 0 && (
              <div>
                <div className="flex items-center justify-between pb-1.5 mb-3 border-b border-[#E2DACB]">
                  <h3 className="font-editorial text-base font-bold text-[#0E3B2D]">
                    Savings Goals &amp; Milestones
                  </h3>
                  <span className="text-[10px] uppercase tracking-widest text-[#73857E]">
                    {goalProgress.length} Active Goals
                  </span>
                </div>
                <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
                  {goalProgress.map((g) => (
                    <div
                      key={g.goal.id}
                      className="rounded-lg border border-[#E2DACB] bg-[#FAF8F3] px-3 py-2.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold truncate">{g.goal.name}</span>
                        <span className="font-num font-bold text-[#0F6B4E]">
                          {g.percentage.toFixed(0)}%
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[#EBE5D9] overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${g.percentage}%`, backgroundColor: g.goal.color }}
                        />
                      </div>
                      <div className="flex justify-between text-[10px] text-[#73857E]">
                        <span className="font-num">
                          {formatINR(g.savedAmount)} / {formatINR(g.goal.target_amount)}
                        </span>
                        <span>
                          {g.status === "completed"
                            ? "Funded"
                            : g.requiredMonthly !== null
                            ? `${formatINR(g.requiredMonthly)}/mo`
                            : ""}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Preview Section 5C: Loans & EMI Obligations */}
            {config.includeLoans && loanSummaries.length > 0 && (
              <div>
                <div className="flex items-center justify-between pb-1.5 mb-3 border-b border-[#E2DACB]">
                  <h3 className="font-editorial text-base font-bold text-[#0E3B2D]">
                    Loans &amp; EMI Obligations
                  </h3>
                  <span className="text-[10px] uppercase tracking-widest text-[#73857E]">
                    Separate from Liquid Net Worth
                  </span>
                </div>
                <div className="rounded-lg border border-[#E2DACB] overflow-hidden text-xs">
                  <div className="grid grid-cols-12 bg-[#0E3B2D] text-white px-3 py-2 font-semibold uppercase text-[10px] tracking-wider">
                    <span className="col-span-5">Loan &amp; Lender</span>
                    <span className="col-span-2 text-right">Rate</span>
                    <span className="col-span-2 text-right">EMI/mo</span>
                    <span className="col-span-3 text-right">Remaining</span>
                  </div>
                  {loanSummaries.map((s, idx) => (
                    <div
                      key={s.loan.id}
                      className={`grid grid-cols-12 px-3 py-2 border-t border-[#EFEAE0] items-center ${
                        idx % 2 === 1 ? "bg-[#FAF8F3]" : ""
                      }`}
                    >
                      <div className="col-span-5 pr-2 truncate">
                        <p className="font-semibold truncate">{s.loan.name}</p>
                        <p className="text-[10px] text-[#73857E]">
                          {s.isFlexible
                            ? `${s.loan.lender || "Friend / Family"} · Flexible`
                            : `${s.loan.lender} · ${s.remainingMonths}m left`}
                        </p>
                      </div>
                      <span className="col-span-2 text-right font-num text-[#4B5D56]">
                        {s.loan.interest_rate}%
                      </span>
                      <span className="col-span-2 text-right font-num font-semibold">
                        {s.isFlexible ? "Flexible" : formatINR(s.monthlyEmi)}
                      </span>
                      <span className="col-span-3 text-right font-num font-bold text-[#B23B3B]">
                        {formatINR(s.remainingPrincipal)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Preview Section 6: Itemized Ledger Sample */}
            {config.includeTransactions && (
              <div>
                <div className="flex items-center justify-between pb-1.5 mb-3 border-b border-[#E2DACB]">
                  <h3 className="font-editorial text-base font-bold text-[#0E3B2D]">
                    Itemized Transaction Ledger
                  </h3>
                  <span className="text-[10px] uppercase tracking-widest text-[#73857E]">
                    Showing top {Math.min(10, filteredTransactions.length)} of{" "}
                    {filteredTransactions.length} (PDF includes all)
                  </span>
                </div>
                <div className="rounded-lg border border-[#E2DACB] overflow-hidden text-xs">
                  <div className="grid grid-cols-12 bg-[#0E3B2D] text-white px-3 py-2 font-semibold uppercase text-[10px] tracking-wider">
                    <span className="col-span-2">Date</span>
                    <span className="col-span-4">Merchant</span>
                    <span className="col-span-3">Category / Account</span>
                    <span className="col-span-3 text-right">Amount (₹)</span>
                  </div>
                  {filteredTransactions.slice(0, 10).map((tx, idx) => (
                    <div
                      key={tx.id}
                      className={`grid grid-cols-12 px-3 py-2 border-t border-[#EFEAE0] items-center ${
                        idx % 2 === 1 ? "bg-[#FAF8F3]" : ""
                      }`}
                    >
                      <span className="col-span-2 font-num text-[11px] text-[#4B5D56]">
                        {formatShortDate(tx.occurred_on)}
                      </span>
                      <div className="col-span-4 pr-2 truncate">
                        <p className="font-semibold truncate">{tx.merchant}</p>
                        {tx.notes && (
                          <p className="text-[10px] text-[#73857E] truncate">{tx.notes}</p>
                        )}
                      </div>
                      <div className="col-span-3 pr-2 truncate text-[11px] text-[#4B5D56]">
                        <p className="truncate">
                          {tx.type === "transfer"
                            ? "Transfer"
                            : catMap.get(tx.category_id ?? "")?.name ?? "Uncategorized"}
                        </p>
                        <p className="text-[10px] text-[#73857E] truncate">
                          {accMap.get(tx.account_id) ?? "Account"}
                        </p>
                      </div>
                      <span
                        className={`col-span-3 text-right font-num font-bold ${
                          tx.type === "income"
                            ? "text-[#0F6B4E]"
                            : tx.type === "transfer"
                            ? "text-[#356187]"
                            : "text-[#14201C]"
                        }`}
                      >
                        {tx.type === "income" ? "+" : tx.type === "expense" ? "−" : "↔ "}
                        {formatINR(tx.amount, true)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {config.note.trim() && (
              <div className="rounded-md bg-[#FAF8F3] border-l-4 border-[#B58931] px-4 py-3 text-xs">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#B58931]">
                  Statement Remarks
                </p>
                <p className="text-[#4B5D56] mt-1">{config.note}</p>
              </div>
            )}

            <div className="pt-3 border-t border-[#E2DACB] flex items-center justify-between text-[10px] text-[#73857E]">
              <span>Verdant Ledger · Private Statement ({referenceId}) · Confidential</span>
              <span>Vector A4 PDF ready</span>
            </div>
          </div>
        </section>
      </div>
    </AppShell>
  );
}

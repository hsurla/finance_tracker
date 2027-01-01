"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  FileText,
  Landmark,
  Plus,
  Repeat,
  TrendingUp,
  Wallet,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AppShell } from "@/components/AppShell";
import { TransactionModal } from "@/components/TransactionModal";
import { useFinance } from "@/context/FinanceContext";
import {
  computeBudgetStatuses,
  computeCategoryBreakdown,
  computeCreditCardMetrics,
  computeMonthSummary,
  computeMonthlyTrend,
  computeNetWorth,
  daysBetweenISO,
  isCreditLikeAccount,
} from "@/lib/analytics";
import {
  ACCOUNT_TYPE_LABELS,
  formatINR,
  formatINRCompact,
  formatMonthLabel,
  formatShortDate,
  getMonthKey,
  getTodayISO,
} from "@/lib/format";
import type { Transaction } from "@/types/finance";

function shiftMonthKey(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return getMonthKey(d);
}

export default function DashboardPage() {
  const {
    profile,
    accountsWithBalances,
    categories,
    transactions,
    budgets,
    recurringRules,
    logRecurringRuleNow,
  } = useFinance();
  const [selectedMonth, setSelectedMonth] = useState(() => getMonthKey());
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [loggingRuleId, setLoggingRuleId] = useState<string | null>(null);
  const [payCardPreset, setPayCardPreset] = useState<{
    sourceId?: string;
    destId: string;
    amount: number;
    merchant: string;
  } | null>(null);

  const todayISO = useMemo(() => getTodayISO(), []);
  const prevMonth = useMemo(() => shiftMonthKey(selectedMonth, -1), [selectedMonth]);

  const primaryBankAccount = useMemo(
    () =>
      accountsWithBalances.find((a) => !a.is_archived && a.type === "bank") ??
      accountsWithBalances.find((a) => !a.is_archived && !isCreditLikeAccount(a.type)),
    [accountsWithBalances]
  );

  const upcomingBills = useMemo(() => {
    return recurringRules
      .filter((r) => r.is_active && daysBetweenISO(todayISO, r.next_due_date) <= 14)
      .slice(0, 4);
  }, [recurringRules, todayISO]);

  const cardAlerts = useMemo(() => {
    return accountsWithBalances
      .filter((a) => !a.is_archived && isCreditLikeAccount(a.type))
      .map((a) => computeCreditCardMetrics(a, transactions))
      .filter(
        (m) =>
          m.dueUrgent ||
          (m.utilizationPct !== null && m.utilizationPct >= 30)
      );
  }, [accountsWithBalances, transactions]);

  const netWorthSummary = useMemo(
    () => computeNetWorth(accountsWithBalances),
    [accountsWithBalances]
  );

  const currentSummary = useMemo(
    () => computeMonthSummary(transactions, selectedMonth),
    [transactions, selectedMonth]
  );

  const prevSummary = useMemo(
    () => computeMonthSummary(transactions, prevMonth),
    [transactions, prevMonth]
  );

  const monthTransactions = useMemo(
    () => transactions.filter((t) => t.occurred_on.startsWith(selectedMonth)),
    [transactions, selectedMonth]
  );

  const categoryBreakdown = useMemo(
    () => computeCategoryBreakdown(monthTransactions, categories, "expense"),
    [monthTransactions, categories]
  );

  const monthlyTrend = useMemo(() => {
    const [y, m] = selectedMonth.split("-").map(Number);
    return computeMonthlyTrend(transactions, 6, new Date(y, m - 1, 1));
  }, [transactions, selectedMonth]);

  const budgetStatuses = useMemo(
    () => computeBudgetStatuses(budgets, transactions, categories, selectedMonth),
    [budgets, transactions, categories, selectedMonth]
  );

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const accMap = useMemo(
    () => new Map(accountsWithBalances.map((a) => [a.id, a])),
    [accountsWithBalances]
  );

  const savingsTarget = profile?.monthly_savings_target ?? 50000;
  const savingsTargetPct =
    savingsTarget > 0 ? Math.min(100, Math.max(0, (currentSummary.netSavings / savingsTarget) * 100)) : 0;

  const expenseDeltaPct =
    prevSummary.expense > 0
      ? ((currentSummary.expense - prevSummary.expense) / prevSummary.expense) * 100
      : null;

  const firstName = (profile?.full_name || "Member").split(" ")[0];

  return (
    <AppShell>
      {/* Editorial Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-7">
        <div>
          <p
            className="text-xs font-semibold uppercase tracking-[0.18em]"
            style={{ color: "var(--accent-gold)" }}
          >
            Personal Wealth Overview
          </p>
          <h1 className="font-editorial text-3xl sm:text-4xl font-semibold tracking-tight mt-1">
            Good day, {firstName}
          </h1>
          <p className="text-sm mt-1" style={{ color: "var(--ink-secondary)" }}>
            Consolidated balances, monthly cashflow, and budget health in Indian Rupees.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Month Switcher */}
          <div
            className="inline-flex items-center rounded-xl border p-1"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <button
              type="button"
              onClick={() => setSelectedMonth((m) => shiftMonthKey(m, -1))}
              aria-label="Previous month"
              className="p-2 rounded-lg hover:opacity-75 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-3 text-sm font-semibold min-w-[132px] text-center">
              {formatMonthLabel(selectedMonth)}
            </span>
            <button
              type="button"
              onClick={() => setSelectedMonth((m) => shiftMonthKey(m, 1))}
              aria-label="Next month"
              className="p-2 rounded-lg hover:opacity-75 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <Link
            href="/reports"
            className="inline-flex items-center gap-2 px-4 min-h-[42px] rounded-xl text-sm font-semibold border transition-colors hover:opacity-90"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-strong)",
              color: "var(--ink-primary)",
            }}
          >
            <FileText className="w-4 h-4" style={{ color: "var(--accent-gold)" }} />
            Executive PDF
          </Link>

          <button
            type="button"
            onClick={() => {
              setEditingTx(null);
              setTxModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 min-h-[42px] rounded-xl text-sm font-semibold text-white cursor-pointer"
            style={{ backgroundColor: "var(--brand-emerald)" }}
          >
            <Plus className="w-4 h-4" />
            New Entry
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <section aria-label="Financial highlights" className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        {/* Net Worth (Hero Emerald Card) */}
        <div
          className="rounded-2xl p-5 text-white relative overflow-hidden bg-ledger-grid"
          style={{ backgroundColor: "#0F4C3A" }}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-[0.14em] text-[#B7D3C7]">
              Total Net Worth
            </span>
            <Landmark className="w-4 h-4 text-[#E3BC6B]" />
          </div>
          <p className="font-num text-2xl sm:text-3xl font-semibold mt-3 tracking-tight">
            {formatINR(netWorthSummary.netWorth)}
          </p>
          <div className="mt-3 pt-3 border-t border-white/15 flex items-center justify-between gap-2 text-xs text-[#C6DDD3]">
            <span className="whitespace-nowrap">Assets {formatINRCompact(netWorthSummary.assets)}</span>
            <span className="whitespace-nowrap">Debt {formatINRCompact(netWorthSummary.liabilities)}</span>
          </div>
        </div>

        {/* Monthly Income */}
        <div className="ledger-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-[0.12em]" style={{ color: "var(--ink-secondary)" }}>
              Monthly Inflow
            </span>
            <span
              className="w-8 h-8 rounded-lg flex items-center justify-center"
              style={{
                backgroundColor: "var(--status-income-soft)",
                color: "var(--status-income)",
              }}
            >
              <ArrowDownLeft className="w-4 h-4" />
            </span>
          </div>
          <p className="font-num text-2xl sm:text-3xl font-semibold mt-3" style={{ color: "var(--status-income)" }}>
            {formatINR(currentSummary.income)}
          </p>
          <p className="text-xs mt-2.5" style={{ color: "var(--ink-muted)" }}>
            Prev month: <span className="font-num">{formatINR(prevSummary.income)}</span>
          </p>
        </div>

        {/* Monthly Expense */}
        <div className="ledger-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-[0.12em]" style={{ color: "var(--ink-secondary)" }}>
              Monthly Outflow
            </span>
            <span
              className="w-8 h-8 rounded-lg flex items-center justify-center"
              style={{
                backgroundColor: "var(--status-expense-soft)",
                color: "var(--status-expense)",
              }}
            >
              <ArrowUpRight className="w-4 h-4" />
            </span>
          </div>
          <p className="font-num text-2xl sm:text-3xl font-semibold mt-3" style={{ color: "var(--status-expense)" }}>
            {formatINR(currentSummary.expense)}
          </p>
          <p className="text-xs mt-2.5" style={{ color: "var(--ink-muted)" }}>
            {expenseDeltaPct !== null ? (
              <>
                <span
                  className="font-semibold"
                  style={{
                    color: expenseDeltaPct <= 0 ? "var(--status-income)" : "var(--status-expense)",
                  }}
                >
                  {expenseDeltaPct > 0 ? "+" : ""}
                  {expenseDeltaPct.toFixed(1)}%
                </span>{" "}
                vs last month
              </>
            ) : (
              "No prior month spend recorded"
            )}
          </p>
        </div>

        {/* Net Savings & Rate */}
        <div className="ledger-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-[0.12em]" style={{ color: "var(--ink-secondary)" }}>
              Net Savings
            </span>
            <span
              className="px-2 py-0.5 rounded-full text-xs font-num font-semibold"
              style={{
                backgroundColor: "var(--accent-gold-soft)",
                color: "var(--accent-gold)",
              }}
            >
              {currentSummary.savingsRate.toFixed(1)}% rate
            </span>
          </div>
          <p className="font-num text-2xl sm:text-3xl font-semibold mt-3">
            {formatINR(currentSummary.netSavings)}
          </p>
          <div className="mt-3">
            <div className="flex justify-between text-[11px] mb-1" style={{ color: "var(--ink-muted)" }}>
              <span>Goal: {formatINRCompact(savingsTarget)}</span>
              <span className="font-num">{Math.round(savingsTargetPct)}%</span>
            </div>
            <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: "var(--bg-muted)" }}>
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${savingsTargetPct}%`,
                  backgroundColor: "var(--accent-gold)",
                }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Analytics Charts */}
      <section className="grid lg:grid-cols-12 gap-5 mb-6">
        {/* 6-Month Cash Flow Bar Chart */}
        <div className="ledger-card p-6 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
            <div>
              <h2 className="font-editorial text-xl font-semibold">6-Month Cash Flow</h2>
              <p className="text-xs mt-0.5" style={{ color: "var(--ink-secondary)" }}>
                Monthly income vs. expenses ending {formatMonthLabel(selectedMonth)}
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs" style={{ color: "var(--ink-secondary)" }}>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs" style={{ backgroundColor: "#0F6B4E" }} />
                Income
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs" style={{ backgroundColor: "#C59B42" }} />
                Expense
              </span>
            </div>
          </div>

          <div className="h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyTrend} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: "var(--ink-secondary)", fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(v) => formatINRCompact(Number(v))}
                  tick={{ fill: "var(--ink-muted)", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: "var(--bg-muted)", opacity: 0.45 }}
                  contentStyle={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    borderRadius: "12px",
                    boxShadow: "var(--shadow-card)",
                    color: "var(--ink-primary)",
                    fontSize: "12px",
                  }}
                  formatter={(value: number, name: string) => [
                    formatINR(value),
                    name === "income" ? "Income" : "Expense",
                  ]}
                />
                <Bar dataKey="income" fill="#0F6B4E" radius={[6, 6, 0, 0]} maxBarSize={30} />
                <Bar dataKey="expense" fill="#C59B42" radius={[6, 6, 0, 0]} maxBarSize={30} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Category Breakdown Donut */}
        <div className="ledger-card p-6 lg:col-span-5 flex flex-col">
          <div className="mb-4">
            <h2 className="font-editorial text-xl font-semibold">Expense Composition</h2>
            <p className="text-xs mt-0.5" style={{ color: "var(--ink-secondary)" }}>
              Where your money went in {formatMonthLabel(selectedMonth)}
            </p>
          </div>

          {categoryBreakdown.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-10">
              <p className="text-sm font-medium" style={{ color: "var(--ink-secondary)" }}>
                No expenses recorded for this month yet.
              </p>
              <button
                type="button"
                onClick={() => {
                  setEditingTx(null);
                  setTxModalOpen(true);
                }}
                className="mt-3 text-xs font-semibold underline cursor-pointer"
                style={{ color: "var(--brand-emerald)" }}
              >
                + Add your first expense
              </button>
            </div>
          ) : (
            <div className="flex-1 grid sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-4 items-center">
              <div className="h-[190px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryBreakdown.slice(0, 6)}
                      dataKey="amount"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={80}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {categoryBreakdown.slice(0, 6).map((item) => (
                        <Cell key={item.categoryId} fill={item.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        borderRadius: "10px",
                        fontSize: "12px",
                      }}
                      formatter={(val: number) => formatINR(val)}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <ul className="space-y-2.5">
                {categoryBreakdown.slice(0, 5).map((item) => (
                  <li key={item.categoryId} className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="truncate font-medium">{item.name}</span>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="font-num font-semibold">{formatINR(item.amount)}</span>
                      <span className="ml-1.5 text-[11px]" style={{ color: "var(--ink-muted)" }}>
                        {item.percentage.toFixed(0)}%
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>

      {/* Accounts Portfolio Strip */}
      <section className="mb-6">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-editorial text-xl font-semibold">Accounts &amp; Wallets</h2>
          <Link
            href="/accounts"
            className="text-xs font-semibold hover:underline"
            style={{ color: "var(--brand-emerald)" }}
          >
            Manage all →
          </Link>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {accountsWithBalances
            .filter((a) => !a.is_archived)
            .map((acc) => {
              const Icon =
                acc.type === "credit_card"
                  ? CreditCard
                  : acc.type === "pay_later"
                  ? Clock
                  : acc.type === "investment"
                  ? TrendingUp
                  : acc.type === "bank"
                  ? Landmark
                  : Wallet;
              const cc = isCreditLikeAccount(acc.type)
                ? computeCreditCardMetrics(acc, transactions)
                : null;
              return (
                <div key={acc.id} className="ledger-card p-4 flex flex-col justify-between">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs uppercase tracking-wider font-semibold" style={{ color: "var(--ink-muted)" }}>
                        {ACCOUNT_TYPE_LABELS[acc.type] ?? acc.type}
                      </p>
                      <p className="text-sm font-semibold mt-0.5 truncate">{acc.name}</p>
                      <p className="text-xs truncate" style={{ color: "var(--ink-secondary)" }}>
                        {acc.institution || "Personal"}
                      </p>
                    </div>
                    <span
                      className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 text-white"
                      style={{ backgroundColor: acc.color }}
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                  </div>
                  <p
                    className="font-num text-xl font-semibold mt-4"
                    style={{
                      color:
                        acc.current_balance < 0 ? "var(--status-expense)" : "var(--ink-primary)",
                    }}
                  >
                    {formatINR(acc.current_balance)}
                  </p>
                  {cc && (cc.utilizationPct !== null || cc.daysUntilDue !== null) && (
                    <div className="mt-2 pt-2 border-t flex items-center justify-between gap-2 text-[11px]" style={{ borderColor: "var(--border-subtle)" }}>
                      {cc.utilizationPct !== null ? (
                        <span
                          className="font-num font-semibold"
                          style={{
                            color:
                              cc.utilizationStatus === "high"
                                ? "var(--status-expense)"
                                : cc.utilizationStatus === "warning"
                                ? "var(--accent-gold)"
                                : "var(--ink-muted)",
                          }}
                        >
                          {cc.utilizationPct.toFixed(0)}% used
                        </span>
                      ) : (
                        <span />
                      )}
                      {cc.daysUntilDue !== null && (
                        <span style={{ color: cc.dueUrgent ? "var(--status-expense)" : "var(--ink-muted)" }}>
                          {cc.daysUntilDue === 0 ? "Due today" : `Due in ${cc.daysUntilDue}d`}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
        </div>
      </section>

      {/* Upcoming Bills (TSK-53) & Credit Card Alerts (TSK-56) */}
      {(upcomingBills.length > 0 || cardAlerts.length > 0) && (
        <section className="grid lg:grid-cols-12 gap-5 mb-6">
          {upcomingBills.length > 0 && (
            <div className={`ledger-card p-5 ${cardAlerts.length > 0 ? "lg:col-span-7" : "lg:col-span-12"}`}>
              <div className="flex items-center justify-between mb-3.5">
                <div className="flex items-center gap-2">
                  <Repeat className="w-4 h-4" style={{ color: "var(--accent-gold)" }} />
                  <h2 className="font-editorial text-lg font-semibold">
                    Upcoming Bills &amp; Subscriptions
                  </h2>
                </div>
                <Link
                  href="/recurring"
                  className="text-xs font-semibold hover:underline"
                  style={{ color: "var(--brand-emerald)" }}
                >
                  All rules →
                </Link>
              </div>
              <div className="divide-y" style={{ borderColor: "var(--border-subtle)" }}>
                {upcomingBills.map((rule) => {
                  const diff = daysBetweenISO(todayISO, rule.next_due_date);
                  const badge =
                    diff < 0
                      ? `Overdue ${Math.abs(diff)}d`
                      : diff === 0
                      ? "Due today"
                      : `In ${diff}d`;
                  return (
                    <div
                      key={rule.id}
                      className="py-2.5 flex items-center justify-between gap-3"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{rule.title}</p>
                        <p className="text-xs flex items-center gap-2 mt-0.5" style={{ color: "var(--ink-secondary)" }}>
                          <span className="inline-flex items-center gap-1">
                            <CalendarClock className="w-3 h-3" style={{ color: "var(--accent-gold)" }} />
                            {badge} ({formatShortDate(rule.next_due_date)})
                          </span>
                        </p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-num text-sm font-semibold">
                          {formatINR(rule.amount)}
                        </span>
                        <button
                          type="button"
                          disabled={loggingRuleId === rule.id}
                          onClick={async () => {
                            setLoggingRuleId(rule.id);
                            try {
                              await logRecurringRuleNow(rule);
                            } finally {
                              setLoggingRuleId(null);
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer disabled:opacity-60"
                          style={{ backgroundColor: "var(--brand-emerald)" }}
                        >
                          {loggingRuleId === rule.id ? "Logging…" : "Log Entry"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {cardAlerts.length > 0 && (
            <div className={`ledger-card p-5 ${upcomingBills.length > 0 ? "lg:col-span-5" : "lg:col-span-12"}`}>
              <div className="flex items-center justify-between mb-3.5">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4" style={{ color: "var(--status-expense)" }} />
                  <h2 className="font-editorial text-lg font-semibold">
                    Credit &amp; Pay Later Alerts
                  </h2>
                </div>
                <Link
                  href="/accounts"
                  className="text-xs font-semibold hover:underline"
                  style={{ color: "var(--brand-emerald)" }}
                >
                  Details →
                </Link>
              </div>
              <div className="space-y-3">
                {cardAlerts.map((m) => (
                  <div
                    key={m.account.id}
                    className="rounded-xl p-3.5 border flex items-center justify-between gap-3"
                    style={{
                      backgroundColor: m.dueUrgent
                        ? "var(--status-expense-soft)"
                        : "var(--accent-gold-soft)",
                      borderColor: m.dueUrgent ? "var(--status-expense)" : "var(--accent-gold)",
                    }}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">{m.account.name}</p>
                      <p className="text-xs mt-0.5" style={{ color: "var(--ink-secondary)" }}>
                        Due:{" "}
                        <strong className="font-num">{formatINR(m.outstandingDebt)}</strong>
                        {m.utilizationPct !== null ? ` · ${m.utilizationPct.toFixed(0)}% limit` : ""}
                        {m.daysUntilDue !== null
                          ? ` · ${m.daysUntilDue === 0 ? "Due today" : `Due in ${m.daysUntilDue}d`}`
                          : ""}
                      </p>
                    </div>
                    {m.outstandingDebt > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setPayCardPreset({
                            sourceId: primaryBankAccount?.id,
                            destId: m.account.id,
                            amount: m.outstandingDebt,
                            merchant: `${m.account.name} Bill Payment`,
                          })
                        }
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white shrink-0 cursor-pointer"
                        style={{ backgroundColor: "var(--brand-emerald)" }}
                      >
                        Pay Bill
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Bottom Row: Budget Health & Recent Transactions */}
      <section className="grid lg:grid-cols-12 gap-5">
        {/* Budget Health */}
        <div className="ledger-card p-6 lg:col-span-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-editorial text-xl font-semibold">Budget Watch</h2>
              <p className="text-xs mt-0.5" style={{ color: "var(--ink-secondary)" }}>
                Active limits for {formatMonthLabel(selectedMonth)}
              </p>
            </div>
            <Link
              href="/budgets"
              className="text-xs font-semibold hover:underline"
              style={{ color: "var(--brand-emerald)" }}
            >
              Configure →
            </Link>
          </div>

          {budgetStatuses.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-sm" style={{ color: "var(--ink-secondary)" }}>
                No budgets set for this month.
              </p>
              <Link
                href="/budgets"
                className="inline-block mt-2 text-xs font-semibold underline"
                style={{ color: "var(--brand-emerald)" }}
              >
                Create monthly budgets →
              </Link>
            </div>
          ) : (
            <div className="space-y-4">
              {budgetStatuses.slice(0, 5).map((item) => {
                const barColor =
                  item.status === "exceeded"
                    ? "var(--status-expense)"
                    : item.status === "warning"
                    ? "var(--accent-gold)"
                    : "var(--brand-emerald)";
                return (
                  <div key={item.budget.id}>
                    <div className="flex items-center justify-between text-sm mb-1.5">
                      <span className="font-medium truncate">
                        {item.category?.name ?? "Category"}
                      </span>
                      <span className="font-num text-xs">
                        <strong>{formatINR(item.spent)}</strong>{" "}
                        <span style={{ color: "var(--ink-muted)" }}>
                          / {formatINR(item.budget.limit_amount)}
                        </span>
                      </span>
                    </div>
                    <div
                      className="h-2 rounded-full overflow-hidden"
                      style={{ backgroundColor: "var(--bg-muted)" }}
                    >
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${Math.min(100, item.percentage)}%`,
                          backgroundColor: barColor,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Recent Transactions */}
        <div className="ledger-card p-6 lg:col-span-7">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-editorial text-xl font-semibold">Recent Ledger Entries</h2>
              <p className="text-xs mt-0.5" style={{ color: "var(--ink-secondary)" }}>
                Click any entry to inspect or update
              </p>
            </div>
            <Link
              href="/transactions"
              className="text-xs font-semibold hover:underline"
              style={{ color: "var(--brand-emerald)" }}
            >
              View full ledger →
            </Link>
          </div>

          <div className="divide-y" style={{ borderColor: "var(--border-subtle)" }}>
            {transactions.slice(0, 6).map((tx) => {
              const cat = tx.category_id ? catMap.get(tx.category_id) : null;
              const acc = accMap.get(tx.account_id);
              const toAcc = tx.transfer_to_account_id
                ? accMap.get(tx.transfer_to_account_id)
                : null;
              return (
                <button
                  key={tx.id}
                  type="button"
                  onClick={() => {
                    setEditingTx(tx);
                    setTxModalOpen(true);
                  }}
                  className="w-full py-3 flex items-center justify-between gap-3 text-left hover:opacity-85 transition-opacity cursor-pointer"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor:
                          tx.type === "income"
                            ? "var(--status-income-soft)"
                            : tx.type === "expense"
                            ? "var(--status-expense-soft)"
                            : "var(--status-transfer-soft)",
                        color:
                          tx.type === "income"
                            ? "var(--status-income)"
                            : tx.type === "expense"
                            ? "var(--status-expense)"
                            : "var(--status-transfer)",
                      }}
                    >
                      {tx.type === "income" ? (
                        <ArrowDownLeft className="w-4 h-4" />
                      ) : tx.type === "expense" ? (
                        <ArrowUpRight className="w-4 h-4" />
                      ) : (
                        <ArrowLeftRight className="w-4 h-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">{tx.merchant}</p>
                      <p className="text-xs truncate" style={{ color: "var(--ink-secondary)" }}>
                        {tx.type === "transfer"
                          ? `${acc?.name ?? "Account"} → ${toAcc?.name ?? "Account"}`
                          : `${cat?.name ?? "Uncategorized"} · ${acc?.name ?? "Account"}`}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p
                      className="font-num text-sm font-semibold"
                      style={{
                        color:
                          tx.type === "income"
                            ? "var(--status-income)"
                            : tx.type === "expense"
                            ? "var(--ink-primary)"
                            : "var(--status-transfer)",
                      }}
                    >
                      {tx.type === "income" ? "+" : tx.type === "expense" ? "−" : ""}
                      {formatINR(tx.amount)}
                    </p>
                    <p className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
                      {formatShortDate(tx.occurred_on)}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <TransactionModal
        open={txModalOpen || Boolean(payCardPreset)}
        onClose={() => {
          setTxModalOpen(false);
          setEditingTx(null);
          setPayCardPreset(null);
        }}
        editing={editingTx}
        defaultType={payCardPreset ? "transfer" : "expense"}
        defaultAccountId={payCardPreset?.sourceId}
        defaultTransferToAccountId={payCardPreset?.destId}
        defaultAmount={payCardPreset?.amount}
        defaultMerchant={payCardPreset?.merchant}
      />
    </AppShell>
  );
}

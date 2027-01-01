"use client";

import React, { useId, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ModalDialog } from "@/components/ModalDialog";
import { useFinance } from "@/context/FinanceContext";
import { computeBudgetStatuses } from "@/lib/analytics";
import { formatINR, formatMonthLabel, getMonthKey } from "@/lib/format";

function shiftMonthKey(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split("-").map(Number);
  return getMonthKey(new Date(y, m - 1 + delta, 1));
}

export default function BudgetsPage() {
  const { categories, transactions, budgets, upsertBudget, deleteBudget } = useFinance();
  const [selectedMonth, setSelectedMonth] = useState(() => getMonthKey());
  const baseId = useId();

  const [modalOpen, setModalOpen] = useState(false);
  const [categoryId, setCategoryId] = useState("");
  const [limitAmount, setLimitAmount] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const expenseCategories = useMemo(
    () => categories.filter((c) => c.type === "expense"),
    [categories]
  );

  const statuses = useMemo(
    () => computeBudgetStatuses(budgets, transactions, categories, selectedMonth),
    [budgets, transactions, categories, selectedMonth]
  );

  const totals = useMemo(() => {
    const budgeted = statuses.reduce((acc, s) => acc + s.budget.limit_amount, 0);
    const spent = statuses.reduce((acc, s) => acc + s.spent, 0);
    const remaining = budgeted - spent;
    const pct = budgeted > 0 ? (spent / budgeted) * 100 : 0;
    return { budgeted, spent, remaining, pct };
  }, [statuses]);

  function openNew(presetCatId?: string, presetLimit?: number) {
    setError(null);
    setCategoryId(presetCatId || expenseCategories[0]?.id || "");
    setLimitAmount(presetLimit ? String(presetLimit) : "");
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = Number(limitAmount.replace(/,/g, "").trim());
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setError("Please enter a positive monthly limit in INR.");
      return;
    }
    if (!categoryId) {
      setError("Please choose an expense category.");
      return;
    }
    setSaving(true);
    try {
      await upsertBudget(categoryId, selectedMonth, Math.round(parsed * 100) / 100);
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save budget.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell>
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <p
            className="text-xs font-semibold uppercase tracking-[0.18em]"
            style={{ color: "var(--accent-gold)" }}
          >
            Spending Discipline
          </p>
          <h1 className="font-editorial text-3xl font-semibold mt-1">Monthly Budgets</h1>
          <p className="text-sm mt-1" style={{ color: "var(--ink-secondary)" }}>
            Set category caps and monitor real-time utilization before overspending occurs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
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

          <button
            type="button"
            onClick={() => openNew()}
            className="inline-flex items-center gap-1.5 px-4 min-h-[42px] rounded-xl text-sm font-semibold text-white cursor-pointer"
            style={{ backgroundColor: "var(--brand-emerald)" }}
          >
            <Plus className="w-4 h-4" />
            Set Category Budget
          </button>
        </div>
      </div>

      {/* Overall Monthly Cap Card */}
      <div className="ledger-card p-6 mb-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
          <div>
            <p className="text-xs uppercase tracking-[0.14em] font-semibold" style={{ color: "var(--ink-muted)" }}>
              Consolidated {formatMonthLabel(selectedMonth)} Budget
            </p>
            <div className="flex items-baseline gap-3 mt-1.5">
              <span className="font-num text-3xl font-semibold">{formatINR(totals.spent)}</span>
              <span className="text-sm" style={{ color: "var(--ink-secondary)" }}>
                spent of <strong className="font-num">{formatINR(totals.budgeted)}</strong> budgeted
              </span>
            </div>
          </div>

          <div className="text-left md:text-right">
            <p className="text-xs" style={{ color: "var(--ink-muted)" }}>
              {totals.remaining >= 0 ? "Remaining Room" : "Over Budget By"}
            </p>
            <p
              className="font-num text-2xl font-semibold mt-0.5"
              style={{
                color: totals.remaining >= 0 ? "var(--status-income)" : "var(--status-expense)",
              }}
            >
              {formatINR(Math.abs(totals.remaining))}
            </p>
          </div>
        </div>

        <div className="h-3 rounded-full overflow-hidden" style={{ backgroundColor: "var(--bg-muted)" }}>
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: `${Math.min(100, totals.pct)}%`,
              backgroundColor:
                totals.pct >= 100
                  ? "var(--status-expense)"
                  : totals.pct >= 80
                  ? "var(--accent-gold)"
                  : "var(--brand-emerald)",
            }}
          />
        </div>
        <div className="flex justify-between text-xs mt-2" style={{ color: "var(--ink-muted)" }}>
          <span>{statuses.length} categories tracked</span>
          <span className="font-num font-semibold">{totals.pct.toFixed(1)}% utilized</span>
        </div>
      </div>

      {/* Category Budget Cards */}
      {statuses.length === 0 ? (
        <div className="ledger-card p-12 text-center">
          <h2 className="font-editorial text-2xl font-semibold">
            No budgets configured for {formatMonthLabel(selectedMonth)}
          </h2>
          <p className="text-sm mt-2 max-w-md mx-auto" style={{ color: "var(--ink-secondary)" }}>
            Assign monthly spending caps to categories like Groceries, Dining, or Shopping to get
            live progress bars and budget scorecards in your PDF statements.
          </p>
          <button
            type="button"
            onClick={() => openNew()}
            className="mt-5 inline-flex items-center gap-1.5 px-5 min-h-[44px] rounded-xl text-sm font-semibold text-white cursor-pointer"
            style={{ backgroundColor: "var(--brand-emerald)" }}
          >
            <Plus className="w-4 h-4" />
            Add First Budget
          </button>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {statuses.map((item) => {
            const color =
              item.status === "exceeded"
                ? "var(--status-expense)"
                : item.status === "warning"
                ? "var(--accent-gold)"
                : "var(--brand-emerald)";
            const badgeBg =
              item.status === "exceeded"
                ? "var(--status-expense-soft)"
                : item.status === "warning"
                ? "var(--accent-gold-soft)"
                : "var(--status-income-soft)";

            return (
              <div key={item.budget.id} className="ledger-card p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: item.category?.color ?? "#0F4C3A" }}
                      />
                      <h3 className="font-semibold text-base truncate">
                        {item.category?.name ?? "Category"}
                      </h3>
                    </div>

                    <span
                      className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full shrink-0"
                      style={{ backgroundColor: badgeBg, color }}
                    >
                      {item.status === "healthy" ? (
                        <CheckCircle2 className="w-3 h-3" />
                      ) : (
                        <AlertTriangle className="w-3 h-3" />
                      )}
                      {item.status === "exceeded"
                        ? "Exceeded"
                        : item.status === "warning"
                        ? "Near Limit"
                        : "On Track"}
                    </span>
                  </div>

                  <div className="mt-4 flex items-baseline justify-between">
                    <span className="font-num text-2xl font-semibold">{formatINR(item.spent)}</span>
                    <span className="font-num text-xs" style={{ color: "var(--ink-muted)" }}>
                      of {formatINR(item.budget.limit_amount)}
                    </span>
                  </div>

                  <div
                    className="h-2.5 rounded-full overflow-hidden mt-3"
                    style={{ backgroundColor: "var(--bg-muted)" }}
                  >
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${Math.min(100, item.percentage)}%`,
                        backgroundColor: color,
                      }}
                    />
                  </div>
                </div>

                <div
                  className="flex items-center justify-between mt-4 pt-3 border-t text-xs"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <span style={{ color: "var(--ink-secondary)" }}>
                    {item.remaining >= 0 ? (
                      <>
                        <strong className="font-num">{formatINR(item.remaining)}</strong> left
                      </>
                    ) : (
                      <span style={{ color: "var(--status-expense)" }}>
                        <strong className="font-num">{formatINR(Math.abs(item.remaining))}</strong>{" "}
                        over
                      </span>
                    )}
                  </span>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openNew(item.budget.category_id, item.budget.limit_amount)}
                      aria-label={`Edit budget for ${item.category?.name}`}
                      className="p-1.5 rounded-lg hover:opacity-75 cursor-pointer"
                      style={{ color: "var(--ink-secondary)" }}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteBudget(item.budget.id)}
                      aria-label={`Remove budget for ${item.category?.name}`}
                      className="p-1.5 rounded-lg hover:opacity-75 cursor-pointer"
                      style={{ color: "var(--status-expense)" }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Set Monthly Budget"
        subtitle={`Configure a spending target for ${formatMonthLabel(selectedMonth)}.`}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${baseId}-cat`} className="text-sm font-medium">
              Expense Category <span aria-hidden="true">*</span>
            </label>
            <select
              id={`${baseId}-cat`}
              required
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              {expenseCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${baseId}-limit`} className="text-sm font-medium">
              Monthly Limit (₹ INR) <span aria-hidden="true">*</span>
            </label>
            <input
              id={`${baseId}-limit`}
              type="text"
              inputMode="decimal"
              required
              autoFocus
              className="font-num text-base font-semibold"
              placeholder="e.g. 12000"
              value={limitAmount}
              onChange={(e) => setLimitAmount(e.target.value)}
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

          <div className="flex justify-end gap-3 pt-3 border-t" style={{ borderColor: "var(--border-subtle)" }}>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 min-h-[42px] rounded-xl text-sm font-semibold border cursor-pointer"
              style={{ borderColor: "var(--border-strong)" }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 min-h-[42px] rounded-xl text-sm font-semibold text-white cursor-pointer"
              style={{ backgroundColor: "var(--brand-emerald)" }}
            >
              {saving ? "Saving…" : "Save Budget"}
            </button>
          </div>
        </form>
      </ModalDialog>
    </AppShell>
  );
}

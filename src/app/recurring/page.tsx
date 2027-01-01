"use client";

import React, { useEffect, useId, useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  Pause,
  Pencil,
  Play,
  Plus,
  Repeat,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ModalDialog } from "@/components/ModalDialog";
import { useFinance } from "@/context/FinanceContext";
import { daysBetweenISO } from "@/lib/analytics";
import { formatINR, formatShortDate, getTodayISO, PAYMENT_METHODS } from "@/lib/format";
import type { RecurringCadence, RecurringRule, TransactionType } from "@/types/finance";

const CADENCE_LABELS: Record<RecurringCadence, string> = {
  weekly: "Weekly",
  monthly: "Monthly",
  yearly: "Yearly",
};

function toMonthlyEquivalent(amount: number, cadence: RecurringCadence): number {
  if (cadence === "weekly") return amount * 4.333;
  if (cadence === "yearly") return amount / 12;
  return amount;
}

export default function RecurringPage() {
  const {
    accounts,
    categories,
    recurringRules,
    addRecurringRule,
    updateRecurringRule,
    deleteRecurringRule,
    logRecurringRuleNow,
  } = useFinance();

  const baseId = useId();
  const todayISO = useMemo(() => getTodayISO(), []);
  const [filter, setFilter] = useState<"all" | "due_soon" | "expense" | "income" | "transfer" | "paused">("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RecurringRule | null>(null);
  const [loggingId, setLoggingId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Form state
  const [title, setTitle] = useState("");
  const [type, setType] = useState<TransactionType>("expense");
  const [amount, setAmount] = useState("");
  const [cadence, setCadence] = useState<RecurringCadence>("monthly");
  const [nextDueDate, setNextDueDate] = useState(todayISO);
  const [accountId, setAccountId] = useState("");
  const [transferToId, setTransferToId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [paymentMethod, setPaymentMethod] = useState(PAYMENT_METHODS[5]);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeAccounts = useMemo(() => accounts.filter((a) => !a.is_archived), [accounts]);
  const accMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const scopedCategories = useMemo(
    () => categories.filter((c) => c.type === (type === "income" ? "income" : "expense")),
    [categories, type]
  );

  useEffect(() => {
    if (type === "transfer") return;
    if (!scopedCategories.some((c) => c.id === categoryId)) {
      setCategoryId(scopedCategories[0]?.id ?? "");
    }
  }, [type, scopedCategories, categoryId]);

  const summary = useMemo(() => {
    let monthlyOutflow = 0;
    let monthlyInflow = 0;
    let monthlyTransfer = 0;
    let dueSoonCount = 0;

    for (const r of recurringRules) {
      if (!r.is_active) continue;
      const eq = toMonthlyEquivalent(r.amount, r.cadence);
      if (r.type === "expense") monthlyOutflow += eq;
      else if (r.type === "income") monthlyInflow += eq;
      else monthlyTransfer += eq;

      const diff = daysBetweenISO(todayISO, r.next_due_date);
      if (diff <= 7) dueSoonCount++;
    }
    return { monthlyOutflow, monthlyInflow, monthlyTransfer, dueSoonCount };
  }, [recurringRules, todayISO]);

  const filteredRules = useMemo(() => {
    return recurringRules.filter((r) => {
      if (filter === "paused") return !r.is_active;
      if (!r.is_active && filter !== "all") return false;
      if (filter === "due_soon") return daysBetweenISO(todayISO, r.next_due_date) <= 14;
      if (filter === "expense" || filter === "income" || filter === "transfer") {
        return r.type === filter;
      }
      return true;
    });
  }, [recurringRules, filter, todayISO]);

  function openNew() {
    setEditing(null);
    setTitle("");
    setType("expense");
    setAmount("");
    setCadence("monthly");
    setNextDueDate(todayISO);
    const firstAcc = activeAccounts[0]?.id ?? "";
    const secondAcc = activeAccounts.find((a) => a.id !== firstAcc)?.id ?? "";
    setAccountId(firstAcc);
    setTransferToId(secondAcc);
    setCategoryId(categories.find((c) => c.type === "expense")?.id ?? "");
    setPaymentMethod(PAYMENT_METHODS[5]);
    setNotes("");
    setError(null);
    setModalOpen(true);
  }

  function openEdit(rule: RecurringRule) {
    setEditing(rule);
    setTitle(rule.title);
    setType(rule.type);
    setAmount(String(rule.amount));
    setCadence(rule.cadence);
    setNextDueDate(rule.next_due_date);
    setAccountId(rule.account_id);
    setTransferToId(rule.transfer_to_account_id ?? "");
    setCategoryId(rule.category_id ?? "");
    setPaymentMethod(rule.payment_method || PAYMENT_METHODS[5]);
    setNotes(rule.notes || "");
    setError(null);
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const parsedAmount = Number(amount.replace(/,/g, "").trim());
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError("Please enter a valid positive amount in INR.");
      return;
    }
    if (!accountId) {
      setError("Please select an account.");
      return;
    }
    if (type === "transfer" && (!transferToId || transferToId === accountId)) {
      setError("Please choose a different destination account for recurring transfers.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        type,
        account_id: accountId,
        transfer_to_account_id: type === "transfer" ? transferToId : null,
        category_id: type === "transfer" ? null : categoryId || null,
        amount: Math.round(parsedAmount * 100) / 100,
        cadence,
        next_due_date: nextDueDate,
        payment_method: paymentMethod,
        notes: notes.trim(),
        is_active: editing ? editing.is_active : true,
      };
      if (editing) {
        await updateRecurringRule(editing.id, payload);
      } else {
        await addRecurringRule(payload);
      }
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save recurring rule.");
    } finally {
      setSaving(false);
    }
  }

  async function handleLogNow(rule: RecurringRule) {
    setLoggingId(rule.id);
    try {
      await logRecurringRuleNow(rule);
      setToast(`Logged "${rule.title}" (${formatINR(rule.amount)}) and scheduled next occurrence.`);
      setTimeout(() => setToast(null), 4000);
    } finally {
      setLoggingId(null);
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
            Scheduled Commitments
          </p>
          <h1 className="font-editorial text-3xl font-semibold mt-1">
            Recurring &amp; Bill Reminders
          </h1>
          <p className="text-sm mt-1" style={{ color: "var(--ink-secondary)" }}>
            Track rent, salary, SIPs, EMIs, and subscriptions—and log due entries in one click.
          </p>
        </div>

        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-1.5 px-4 min-h-[42px] rounded-xl text-sm font-semibold text-white cursor-pointer self-start sm:self-auto"
          style={{ backgroundColor: "var(--brand-emerald)" }}
        >
          <Plus className="w-4 h-4" />
          New Recurring Rule
        </button>
      </div>

      {toast && (
        <div
          role="status"
          className="mb-5 rounded-xl px-4 py-3 text-sm font-medium flex items-center gap-2 border"
          style={{
            backgroundColor: "var(--status-income-soft)",
            borderColor: "var(--status-income)",
            color: "var(--status-income)",
          }}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {toast}
        </div>
      )}

      {/* Summary Strip */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="ledger-card p-5">
          <p className="text-xs uppercase tracking-wider font-semibold" style={{ color: "var(--ink-muted)" }}>
            Monthly Fixed Outflow
          </p>
          <p className="font-num text-2xl font-semibold mt-2" style={{ color: "var(--status-expense)" }}>
            {formatINR(summary.monthlyOutflow)}
          </p>
          <p className="text-xs mt-1" style={{ color: "var(--ink-muted)" }}>
            Rent, bills, EMIs &amp; subscriptions
          </p>
        </div>

        <div className="ledger-card p-5">
          <p className="text-xs uppercase tracking-wider font-semibold" style={{ color: "var(--ink-muted)" }}>
            Monthly Recurring Inflow
          </p>
          <p className="font-num text-2xl font-semibold mt-2" style={{ color: "var(--status-income)" }}>
            {formatINR(summary.monthlyInflow)}
          </p>
          <p className="text-xs mt-1" style={{ color: "var(--ink-muted)" }}>
            Salary &amp; predictable retainers
          </p>
        </div>

        <div className="ledger-card p-5">
          <p className="text-xs uppercase tracking-wider font-semibold" style={{ color: "var(--ink-muted)" }}>
            Automated SIP / Transfers
          </p>
          <p className="font-num text-2xl font-semibold mt-2" style={{ color: "var(--status-transfer)" }}>
            {formatINR(summary.monthlyTransfer)}
          </p>
          <p className="text-xs mt-1" style={{ color: "var(--ink-muted)" }}>
            Scheduled wealth moves / month
          </p>
        </div>

        <div className="ledger-card p-5">
          <p className="text-xs uppercase tracking-wider font-semibold" style={{ color: "var(--ink-muted)" }}>
            Due Within 7 Days
          </p>
          <p className="font-num text-2xl font-semibold mt-2" style={{ color: "var(--accent-gold)" }}>
            {summary.dueSoonCount}
          </p>
          <p className="text-xs mt-1" style={{ color: "var(--ink-muted)" }}>
            Ready for one-click posting
          </p>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2 mb-5">
        {(
          [
            { id: "all", label: "All Rules" },
            { id: "due_soon", label: "Due in 14 Days" },
            { id: "expense", label: "Bills & Subscriptions" },
            { id: "income", label: "Income" },
            { id: "transfer", label: "Transfers / SIPs" },
            { id: "paused", label: "Paused" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer"
            style={{
              backgroundColor:
                filter === tab.id ? "var(--brand-emerald)" : "var(--bg-surface)",
              borderColor:
                filter === tab.id ? "var(--brand-emerald)" : "var(--border-subtle)",
              color: filter === tab.id ? "#FFFFFF" : "var(--ink-primary)",
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Recurring Rules List */}
      {filteredRules.length === 0 ? (
        <div className="ledger-card p-12 text-center">
          <Repeat className="w-8 h-8 mx-auto mb-3" style={{ color: "var(--ink-muted)" }} />
          <h2 className="font-editorial text-2xl font-semibold">No recurring rules in this view</h2>
          <p className="text-sm mt-1.5 max-w-md mx-auto" style={{ color: "var(--ink-secondary)" }}>
            Add your rent, broadband, SIPs, subscriptions, or salary so you never miss a bill and
            can post monthly entries with one click.
          </p>
          <button
            type="button"
            onClick={openNew}
            className="mt-5 inline-flex items-center gap-1.5 px-5 min-h-[42px] rounded-xl text-sm font-semibold text-white cursor-pointer"
            style={{ backgroundColor: "var(--brand-emerald)" }}
          >
            <Plus className="w-4 h-4" />
            Create Recurring Rule
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredRules.map((rule) => {
            const acc = accMap.get(rule.account_id);
            const toAcc = rule.transfer_to_account_id
              ? accMap.get(rule.transfer_to_account_id)
              : null;
            const cat = rule.category_id ? catMap.get(rule.category_id) : null;
            const daysDelta = daysBetweenISO(todayISO, rule.next_due_date);

            const dueLabel =
              daysDelta < 0
                ? `Overdue by ${Math.abs(daysDelta)}d`
                : daysDelta === 0
                ? "Due Today"
                : daysDelta <= 7
                ? `Due in ${daysDelta}d`
                : formatShortDate(rule.next_due_date);

            const dueBadgeStyle =
              daysDelta < 0
                ? { backgroundColor: "var(--status-expense-soft)", color: "var(--status-expense)" }
                : daysDelta <= 7
                ? { backgroundColor: "var(--accent-gold-soft)", color: "var(--accent-gold)" }
                : { backgroundColor: "var(--bg-muted)", color: "var(--ink-secondary)" };

            return (
              <div
                key={rule.id}
                className="ledger-card p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                style={{ opacity: rule.is_active ? 1 : 0.65 }}
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <span
                    className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5"
                    style={{
                      backgroundColor:
                        rule.type === "income"
                          ? "var(--status-income-soft)"
                          : rule.type === "expense"
                          ? "var(--status-expense-soft)"
                          : "var(--status-transfer-soft)",
                      color:
                        rule.type === "income"
                          ? "var(--status-income)"
                          : rule.type === "expense"
                          ? "var(--status-expense)"
                          : "var(--status-transfer)",
                    }}
                  >
                    {rule.type === "income" ? (
                      <ArrowDownLeft className="w-4 h-4" />
                    ) : rule.type === "expense" ? (
                      <ArrowUpRight className="w-4 h-4" />
                    ) : (
                      <ArrowLeftRight className="w-4 h-4" />
                    )}
                  </span>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-sans font-semibold text-base truncate">{rule.title}</h2>
                      <span
                        className="text-[11px] font-semibold px-2 py-0.5 rounded-full"
                        style={{
                          backgroundColor: "var(--brand-emerald-soft)",
                          color: "var(--brand-emerald)",
                        }}
                      >
                        {CADENCE_LABELS[rule.cadence]}
                      </span>
                      {!rule.is_active && (
                        <span
                          className="text-[11px] font-semibold px-2 py-0.5 rounded-full"
                          style={{
                            backgroundColor: "var(--bg-muted)",
                            color: "var(--ink-muted)",
                          }}
                        >
                          Paused
                        </span>
                      )}
                    </div>
                    <p className="text-xs mt-1" style={{ color: "var(--ink-secondary)" }}>
                      {rule.type === "transfer"
                        ? `${acc?.name ?? "Source"} → ${toAcc?.name ?? "Destination"}`
                        : `${cat?.name ?? "Uncategorized"} · ${acc?.name ?? "Account"}`}{" "}
                      · {rule.payment_method}
                    </p>
                    {rule.notes && (
                      <p className="text-xs mt-0.5 truncate" style={{ color: "var(--ink-muted)" }}>
                        {rule.notes}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between md:justify-end gap-3 shrink-0">
                  <div className="text-left md:text-right">
                    <p
                      className="font-num text-lg font-semibold"
                      style={{
                        color:
                          rule.type === "income"
                            ? "var(--status-income)"
                            : rule.type === "transfer"
                            ? "var(--status-transfer)"
                            : "var(--ink-primary)",
                      }}
                    >
                      {rule.type === "income" ? "+" : rule.type === "expense" ? "−" : ""}
                      {formatINR(rule.amount)}
                    </p>
                    <span
                      className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full mt-1"
                      style={dueBadgeStyle}
                    >
                      <CalendarClock className="w-3 h-3" />
                      {dueLabel}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {rule.is_active && (
                      <button
                        type="button"
                        disabled={loggingId === rule.id}
                        onClick={() => handleLogNow(rule)}
                        className="px-3.5 min-h-[38px] rounded-xl text-xs font-semibold text-white cursor-pointer disabled:opacity-60"
                        style={{ backgroundColor: "var(--brand-emerald)" }}
                      >
                        {loggingId === rule.id ? "Logging…" : "Log Now"}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => updateRecurringRule(rule.id, { is_active: !rule.is_active })}
                      aria-label={rule.is_active ? `Pause ${rule.title}` : `Resume ${rule.title}`}
                      className="p-2 rounded-lg border cursor-pointer"
                      style={{ borderColor: "var(--border-subtle)", color: "var(--ink-secondary)" }}
                    >
                      {rule.is_active ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(rule)}
                      aria-label={`Edit ${rule.title}`}
                      className="p-2 rounded-lg hover:opacity-75 cursor-pointer"
                      style={{ color: "var(--ink-secondary)" }}
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteRecurringRule(rule.id)}
                      aria-label={`Delete ${rule.title}`}
                      className="p-2 rounded-lg hover:opacity-75 cursor-pointer"
                      style={{ color: "var(--status-expense)" }}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Recurring Rule Modal */}
      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit Recurring Rule" : "New Recurring Rule"}
        subtitle="Schedule recurring bills, subscriptions, SIPs, or salary credits."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <fieldset>
            <legend className="text-xs font-semibold uppercase tracking-wider mb-2" style={{ color: "var(--ink-secondary)" }}>
              Rule Type
            </legend>
            <div className="grid grid-cols-3 gap-2">
              {(["expense", "income", "transfer"] as const).map((opt) => {
                const id = `${baseId}-rtype-${opt}`;
                const checked = type === opt;
                return (
                  <div key={opt}>
                    <input
                      id={id}
                      type="radio"
                      name="rec_type"
                      value={opt}
                      checked={checked}
                      onChange={() => setType(opt)}
                      className="visually-hidden"
                    />
                    <label
                      htmlFor={id}
                      className="flex items-center justify-center py-2.5 rounded-xl border text-sm font-semibold capitalize cursor-pointer"
                      style={{
                        backgroundColor: checked ? "var(--brand-emerald)" : "var(--bg-surface-elevated)",
                        borderColor: checked ? "var(--brand-emerald)" : "var(--border-subtle)",
                        color: checked ? "#FFFFFF" : "var(--ink-primary)",
                      }}
                    >
                      {opt}
                    </label>
                  </div>
                );
              })}
            </div>
          </fieldset>

          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${baseId}-title`} className="text-sm font-medium">
              Title / Merchant <span aria-hidden="true">*</span>
            </label>
            <input
              id={`${baseId}-title`}
              type="text"
              required
              autoFocus
              placeholder="e.g. Apartment Rent, Netflix, Monthly SIP"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${baseId}-amt`} className="text-sm font-medium">
                Amount (₹) <span aria-hidden="true">*</span>
              </label>
              <input
                id={`${baseId}-amt`}
                type="text"
                inputMode="decimal"
                required
                className="font-num font-semibold"
                placeholder="2500"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${baseId}-cadence`} className="text-sm font-medium">
                Cadence
              </label>
              <select
                id={`${baseId}-cadence`}
                value={cadence}
                onChange={(e) => setCadence(e.target.value as RecurringCadence)}
              >
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${baseId}-due`} className="text-sm font-medium">
                Next Due Date <span aria-hidden="true">*</span>
              </label>
              <input
                id={`${baseId}-due`}
                type="date"
                required
                value={nextDueDate}
                onChange={(e) => setNextDueDate(e.target.value)}
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${baseId}-acc`} className="text-sm font-medium">
                {type === "transfer" ? "From Account" : "Account"}
              </label>
              <select
                id={`${baseId}-acc`}
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
              >
                {activeAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>

            {type === "transfer" ? (
              <div className="flex flex-col gap-1.5">
                <label htmlFor={`${baseId}-toacc`} className="text-sm font-medium">
                  To Account
                </label>
                <select
                  id={`${baseId}-toacc`}
                  value={transferToId}
                  onChange={(e) => setTransferToId(e.target.value)}
                >
                  {activeAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="flex flex-col gap-1.5">
                <label htmlFor={`${baseId}-cat`} className="text-sm font-medium">
                  Category
                </label>
                <select
                  id={`${baseId}-cat`}
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                >
                  {scopedCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${baseId}-pm`} className="text-sm font-medium">
                Payment Method
              </label>
              <select
                id={`${baseId}-pm`}
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
              >
                {PAYMENT_METHODS.map((pm) => (
                  <option key={pm} value={pm}>
                    {pm}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${baseId}-notes`} className="text-sm font-medium">
                Notes
              </label>
              <input
                id={`${baseId}-notes`}
                type="text"
                placeholder="Optional note or mandate ID"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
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
              {saving ? "Saving…" : editing ? "Save Rule" : "Create Rule"}
            </button>
          </div>
        </form>
      </ModalDialog>
    </AppShell>
  );
}

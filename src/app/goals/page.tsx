"use client";

import React, { useId, useMemo, useState } from "react";
import {
  Calendar,
  CheckCircle2,
  Landmark,
  Pencil,
  Plus,
  Sparkles,
  Target,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ModalDialog } from "@/components/ModalDialog";
import { useFinance } from "@/context/FinanceContext";
import { computeGoalProgress, isCreditLikeAccount } from "@/lib/analytics";
import { formatINR, formatShortDate } from "@/lib/format";
import type { SavingsGoal } from "@/types/finance";

const GOAL_COLORS = [
  { name: "Forest Emerald", hex: "#0F4C3A" },
  { name: "Deep Pine", hex: "#1B6B54" },
  { name: "Antique Gold", hex: "#B58931" },
  { name: "Slate Cobalt", hex: "#2E4F6E" },
  { name: "Terracotta", hex: "#A6633C" },
  { name: "Plum", hex: "#6E5A8A" },
];

export default function GoalsPage() {
  const { accountsWithBalances, goals, addGoal, updateGoal, deleteGoal, contributeToGoal } =
    useFinance();
  const baseId = useId();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SavingsGoal | null>(null);
  const [contribGoal, setContribGoal] = useState<SavingsGoal | null>(null);
  const [contribAmount, setContribAmount] = useState("");

  // Form state
  const [name, setName] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [currentAmount, setCurrentAmount] = useState("0");
  const [targetDate, setTargetDate] = useState("");
  const [linkedAccountId, setLinkedAccountId] = useState("");
  const [color, setColor] = useState(GOAL_COLORS[0].hex);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const goalItems = useMemo(
    () => computeGoalProgress(goals, accountsWithBalances),
    [goals, accountsWithBalances]
  );

  const summary = useMemo(() => {
    const totalTarget = goalItems.reduce((s, g) => s + g.goal.target_amount, 0);
    const totalSaved = goalItems.reduce((s, g) => s + g.savedAmount, 0);
    const totalMonthlyPace = goalItems.reduce((s, g) => s + (g.requiredMonthly ?? 0), 0);
    const completedCount = goalItems.filter((g) => g.status === "completed").length;
    const overallPct = totalTarget > 0 ? Math.min(100, (totalSaved / totalTarget) * 100) : 0;
    return { totalTarget, totalSaved, totalMonthlyPace, completedCount, overallPct };
  }, [goalItems]);

  function openNew() {
    setEditing(null);
    setName("");
    setTargetAmount("");
    setCurrentAmount("0");
    setTargetDate("");
    setLinkedAccountId("");
    setColor(GOAL_COLORS[0].hex);
    setNotes("");
    setError(null);
    setModalOpen(true);
  }

  function openEdit(goal: SavingsGoal) {
    setEditing(goal);
    setName(goal.name);
    setTargetAmount(String(goal.target_amount));
    setCurrentAmount(String(goal.current_amount));
    setTargetDate(goal.target_date ?? "");
    setLinkedAccountId(goal.linked_account_id ?? "");
    setColor(goal.color);
    setNotes(goal.notes || "");
    setError(null);
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const tAmt = Number(targetAmount.replace(/,/g, "").trim());
    const cAmt = Number(currentAmount.replace(/,/g, "").trim() || "0");
    if (!Number.isFinite(tAmt) || tAmt <= 0) {
      setError("Please enter a valid target amount in INR.");
      return;
    }
    if (!Number.isFinite(cAmt) || cAmt < 0) {
      setError("Saved amount cannot be negative.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        target_amount: Math.round(tAmt * 100) / 100,
        current_amount: Math.round(cAmt * 100) / 100,
        target_date: targetDate || null,
        linked_account_id: linkedAccountId || null,
        color,
        notes: notes.trim(),
      };
      if (editing) {
        await updateGoal(editing.id, payload);
      } else {
        await addGoal(payload);
      }
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save goal.");
    } finally {
      setSaving(false);
    }
  }

  async function handleContribute(e: React.FormEvent) {
    e.preventDefault();
    if (!contribGoal) return;
    const delta = Number(contribAmount.replace(/,/g, "").trim());
    if (!Number.isFinite(delta) || delta <= 0) return;
    await contributeToGoal(contribGoal.id, delta);
    setContribGoal(null);
    setContribAmount("");
  }

  return (
    <AppShell>
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <p
            className="text-xs font-semibold uppercase tracking-[0.18em]"
            style={{ color: "var(--accent-gold)" }}
          >
            Wealth Milestones
          </p>
          <h1 className="font-editorial text-3xl font-semibold mt-1">Savings Goals</h1>
          <p className="text-sm mt-1" style={{ color: "var(--ink-secondary)" }}>
            Plan emergency reserves, travel funds, and major milestones with required monthly saving
            pace.
          </p>
        </div>

        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-1.5 px-4 min-h-[42px] rounded-xl text-sm font-semibold text-white cursor-pointer self-start sm:self-auto"
          style={{ backgroundColor: "var(--brand-emerald)" }}
        >
          <Plus className="w-4 h-4" />
          New Savings Goal
        </button>
      </div>

      {/* Consolidated Goals Banner */}
      <div className="ledger-card p-6 mb-7">
        <div className="grid sm:grid-cols-3 gap-5 items-center">
          <div>
            <p className="text-xs uppercase tracking-[0.14em] font-semibold" style={{ color: "var(--ink-muted)" }}>
              Total Saved Toward Goals
            </p>
            <p className="font-num text-3xl font-semibold mt-1.5" style={{ color: "var(--status-income)" }}>
              {formatINR(summary.totalSaved)}
            </p>
            <p className="text-xs mt-1" style={{ color: "var(--ink-secondary)" }}>
              of <strong className="font-num">{formatINR(summary.totalTarget)}</strong> total target
            </p>
          </div>

          <div>
            <p className="text-xs uppercase tracking-[0.14em] font-semibold" style={{ color: "var(--ink-muted)" }}>
              Required Monthly Pace
            </p>
            <p className="font-num text-2xl font-semibold mt-1.5">
              {formatINR(summary.totalMonthlyPace)}
              <span className="text-xs font-normal ml-1" style={{ color: "var(--ink-muted)" }}>
                / mo
              </span>
            </p>
            <p className="text-xs mt-1" style={{ color: "var(--ink-secondary)" }}>
              {summary.completedCount} of {goalItems.length} milestones funded
            </p>
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <span style={{ color: "var(--ink-secondary)" }}>Overall Goal Funding</span>
              <span className="font-num font-semibold">{summary.overallPct.toFixed(1)}%</span>
            </div>
            <div className="h-3 rounded-full overflow-hidden" style={{ backgroundColor: "var(--bg-muted)" }}>
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${summary.overallPct}%`,
                  backgroundColor: "var(--brand-emerald)",
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Goal Cards Grid */}
      {goalItems.length === 0 ? (
        <div className="ledger-card p-12 text-center">
          <Target className="w-8 h-8 mx-auto mb-3" style={{ color: "var(--ink-muted)" }} />
          <h2 className="font-editorial text-2xl font-semibold">No savings goals yet</h2>
          <p className="text-sm mt-1.5 max-w-md mx-auto" style={{ color: "var(--ink-secondary)" }}>
            Set concrete INR targets with deadlines so Verdant Ledger can calculate your monthly
            savings pace and include milestones in your Executive PDF Statements.
          </p>
          <button
            type="button"
            onClick={openNew}
            className="mt-5 inline-flex items-center gap-1.5 px-5 min-h-[42px] rounded-xl text-sm font-semibold text-white cursor-pointer"
            style={{ backgroundColor: "var(--brand-emerald)" }}
          >
            <Plus className="w-4 h-4" />
            Create First Goal
          </button>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-5">
          {goalItems.map((item) => {
            const isComplete = item.status === "completed";
            return (
              <div key={item.goal.id} className="ledger-card overflow-hidden flex flex-col">
                <div className="h-2" style={{ backgroundColor: item.goal.color }} />
                <div className="p-5 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="font-editorial text-xl font-semibold truncate">
                            {item.goal.name}
                          </h2>
                          {isComplete && (
                            <span
                              className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full"
                              style={{
                                backgroundColor: "var(--status-income-soft)",
                                color: "var(--status-income)",
                              }}
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              Funded
                            </span>
                          )}
                        </div>
                        {item.goal.notes && (
                          <p className="text-xs mt-1" style={{ color: "var(--ink-secondary)" }}>
                            {item.goal.notes}
                          </p>
                        )}
                      </div>
                      <span className="font-num text-sm font-bold shrink-0" style={{ color: item.goal.color }}>
                        {item.percentage.toFixed(0)}%
                      </span>
                    </div>

                    <div className="mt-4 flex items-baseline justify-between gap-2">
                      <span className="font-num text-2xl font-semibold">
                        {formatINR(item.savedAmount)}
                      </span>
                      <span className="font-num text-xs" style={{ color: "var(--ink-muted)" }}>
                        Target {formatINR(item.goal.target_amount)}
                      </span>
                    </div>

                    <div
                      className="h-2.5 rounded-full overflow-hidden mt-2.5"
                      style={{ backgroundColor: "var(--bg-muted)" }}
                    >
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${item.percentage}%`,
                          backgroundColor: item.goal.color,
                        }}
                      />
                    </div>

                    <div className="mt-4 flex flex-wrap gap-3 text-xs" style={{ color: "var(--ink-secondary)" }}>
                      {item.goal.target_date && (
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5" style={{ color: "var(--accent-gold)" }} />
                          By {formatShortDate(item.goal.target_date)}
                          {item.monthsRemaining !== null && !isComplete
                            ? ` (${item.monthsRemaining} mo)`
                            : ""}
                        </span>
                      )}
                      {item.requiredMonthly !== null && item.requiredMonthly > 0 && (
                        <span className="inline-flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5" style={{ color: "var(--brand-emerald)" }} />
                          Save <strong className="font-num">{formatINR(item.requiredMonthly)}/mo</strong>
                        </span>
                      )}
                      {item.linkedAccountName && (
                        <span className="inline-flex items-center gap-1.5">
                          <Landmark className="w-3.5 h-3.5" style={{ color: "var(--ink-muted)" }} />
                          Linked: {item.linkedAccountName}
                        </span>
                      )}
                    </div>
                  </div>

                  <div
                    className="flex items-center justify-between gap-2 mt-5 pt-4 border-t"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setContribGoal(item.goal);
                        setContribAmount("");
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
                      style={{ backgroundColor: "var(--brand-emerald)" }}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Contribution
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(item.goal)}
                        aria-label={`Edit goal ${item.goal.name}`}
                        className="p-2 rounded-lg hover:opacity-75 cursor-pointer"
                        style={{ color: "var(--ink-secondary)" }}
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteGoal(item.goal.id)}
                        aria-label={`Delete goal ${item.goal.name}`}
                        className="p-2 rounded-lg hover:opacity-75 cursor-pointer"
                        style={{ color: "var(--status-expense)" }}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Goal Modal */}
      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit Savings Goal" : "Create Savings Goal"}
        subtitle="Track progress toward a milestone and calculate monthly saving pace."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${baseId}-gname`} className="text-sm font-medium">
              Goal Name <span aria-hidden="true">*</span>
            </label>
            <input
              id={`${baseId}-gname`}
              type="text"
              required
              autoFocus
              placeholder="e.g. Emergency Fund, Europe Trip, Home Downpayment"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${baseId}-target`} className="text-sm font-medium">
                Target Amount (₹) <span aria-hidden="true">*</span>
              </label>
              <input
                id={`${baseId}-target`}
                type="text"
                inputMode="decimal"
                required
                className="font-num font-semibold"
                placeholder="500000"
                value={targetAmount}
                onChange={(e) => setTargetAmount(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${baseId}-saved`} className="text-sm font-medium">
                Saved So Far (₹)
              </label>
              <input
                id={`${baseId}-saved`}
                type="text"
                inputMode="decimal"
                className="font-num"
                placeholder="0"
                value={currentAmount}
                onChange={(e) => setCurrentAmount(e.target.value)}
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${baseId}-date`} className="text-sm font-medium">
                Target Date
              </label>
              <input
                id={`${baseId}-date`}
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${baseId}-linked`} className="text-sm font-medium">
                Link Account (Optional)
              </label>
              <select
                id={`${baseId}-linked`}
                value={linkedAccountId}
                onChange={(e) => setLinkedAccountId(e.target.value)}
              >
                <option value="">Track manually</option>
                {accountsWithBalances
                  .filter((a) => !a.is_archived && !isCreditLikeAccount(a.type))
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({formatINR(a.current_balance)})
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${baseId}-notes`} className="text-sm font-medium">
              Notes
            </label>
            <input
              id={`${baseId}-notes`}
              type="text"
              placeholder="Optional plan or milestone details"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <fieldset>
            <legend className="text-sm font-medium mb-2">Milestone Color</legend>
            <div className="flex flex-wrap gap-2">
              {GOAL_COLORS.map((sw) => {
                const id = `${baseId}-gc-${sw.hex}`;
                const checked = color === sw.hex;
                return (
                  <div key={sw.hex}>
                    <input
                      id={id}
                      type="radio"
                      name="goal_color"
                      value={sw.hex}
                      checked={checked}
                      onChange={() => setColor(sw.hex)}
                      className="visually-hidden"
                    />
                    <label
                      htmlFor={id}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-medium cursor-pointer"
                      style={{
                        borderColor: checked ? sw.hex : "var(--border-subtle)",
                        backgroundColor: checked ? "var(--bg-muted)" : "var(--bg-surface)",
                      }}
                    >
                      <span className="w-3 h-3 rounded-full" style={{ backgroundColor: sw.hex }} />
                      {sw.name}
                    </label>
                  </div>
                );
              })}
            </div>
          </fieldset>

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
              {saving ? "Saving…" : editing ? "Save Goal" : "Create Goal"}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Quick Contribution Modal */}
      <ModalDialog
        open={Boolean(contribGoal)}
        onClose={() => setContribGoal(null)}
        title={`Add to ${contribGoal?.name ?? "Goal"}`}
        subtitle="Record an additional INR contribution toward this milestone."
        maxWidthClass="max-w-md"
      >
        {contribGoal && (
          <form onSubmit={handleContribute} className="space-y-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${baseId}-contrib`} className="text-sm font-medium">
                Contribution Amount (₹ INR) <span aria-hidden="true">*</span>
              </label>
              <input
                id={`${baseId}-contrib`}
                type="text"
                inputMode="decimal"
                required
                autoFocus
                className="font-num text-lg font-semibold"
                placeholder="e.g. 15000"
                value={contribAmount}
                onChange={(e) => setContribAmount(e.target.value)}
              />
            </div>

            <div className="flex flex-wrap gap-2">
              {[5000, 10000, 25000, 50000].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setContribAmount(String(preset))}
                  className="px-3 py-1.5 rounded-lg border text-xs font-num font-semibold cursor-pointer"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-surface-elevated)",
                  }}
                >
                  +{formatINR(preset)}
                </button>
              ))}
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t" style={{ borderColor: "var(--border-subtle)" }}>
              <button
                type="button"
                onClick={() => setContribGoal(null)}
                className="px-4 min-h-[42px] rounded-xl text-sm font-semibold border cursor-pointer"
                style={{ borderColor: "var(--border-strong)" }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 min-h-[42px] rounded-xl text-sm font-semibold text-white cursor-pointer"
                style={{ backgroundColor: "var(--brand-emerald)" }}
              >
                Record Contribution
              </button>
            </div>
          </form>
        )}
      </ModalDialog>
    </AppShell>
  );
}

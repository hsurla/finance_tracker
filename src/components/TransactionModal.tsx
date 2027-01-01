"use client";

import React, { useEffect, useId, useMemo, useState } from "react";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight } from "lucide-react";
import { ModalDialog } from "@/components/ModalDialog";
import { useFinance } from "@/context/FinanceContext";
import { formatINR, getTodayISO, PAYMENT_METHODS } from "@/lib/format";
import type { Transaction, TransactionType } from "@/types/finance";

interface TransactionModalProps {
  open: boolean;
  onClose: () => void;
  editing?: Transaction | null;
  defaultType?: TransactionType;
  defaultAccountId?: string;
  defaultTransferToAccountId?: string;
  defaultAmount?: number;
  defaultMerchant?: string;
}

export function TransactionModal({
  open,
  onClose,
  editing = null,
  defaultType = "expense",
  defaultAccountId,
  defaultTransferToAccountId,
  defaultAmount,
  defaultMerchant,
}: TransactionModalProps) {
  const { accountsWithBalances, categories, addTransaction, updateTransaction } = useFinance();
  const baseId = useId();

  const activeAccounts = useMemo(
    () => accountsWithBalances.filter((a) => !a.is_archived),
    [accountsWithBalances]
  );

  const [type, setType] = useState<TransactionType>(defaultType);
  const [amount, setAmount] = useState("");
  const [occurredOn, setOccurredOn] = useState(getTodayISO());
  const [merchant, setMerchant] = useState("");
  const [accountId, setAccountId] = useState("");
  const [transferToAccountId, setTransferToAccountId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [paymentMethod, setPaymentMethod] = useState(PAYMENT_METHODS[0]);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const filteredCategories = useMemo(
    () => categories.filter((c) => c.type === (type === "income" ? "income" : "expense")),
    [categories, type]
  );

  const selectedAccount = useMemo(
    () => activeAccounts.find((a) => a.id === accountId) ?? null,
    [activeAccounts, accountId]
  );

  const selectedToAccount = useMemo(
    () => activeAccounts.find((a) => a.id === transferToAccountId) ?? null,
    [activeAccounts, transferToAccountId]
  );

  const parsedPreviewAmount = useMemo(() => {
    const val = Number(amount.replace(/,/g, "").trim());
    return Number.isFinite(val) && val > 0 ? val : 0;
  }, [amount]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editing) {
      setType(editing.type);
      setAmount(String(editing.amount));
      setOccurredOn(editing.occurred_on);
      setMerchant(editing.merchant);
      setAccountId(editing.account_id);
      setTransferToAccountId(editing.transfer_to_account_id ?? "");
      setCategoryId(editing.category_id ?? "");
      setPaymentMethod(editing.payment_method || PAYMENT_METHODS[0]);
      setNotes(editing.notes || "");
    } else {
      setType(defaultType);
      setAmount(defaultAmount && defaultAmount > 0 ? String(defaultAmount) : "");
      setOccurredOn(getTodayISO());
      setMerchant(defaultMerchant ?? "");
      const firstAcc = defaultAccountId || activeAccounts[0]?.id || "";
      const secondAcc =
        defaultTransferToAccountId && defaultTransferToAccountId !== firstAcc
          ? defaultTransferToAccountId
          : activeAccounts.find((a) => a.id !== firstAcc)?.id || "";
      setAccountId(firstAcc);
      setTransferToAccountId(secondAcc);
      setPaymentMethod(PAYMENT_METHODS[0]);
      setNotes("");
    }
  }, [
    open,
    editing,
    defaultType,
    defaultAccountId,
    defaultTransferToAccountId,
    defaultAmount,
    defaultMerchant,
    activeAccounts,
  ]);

  // Keep category synced when switching income/expense
  useEffect(() => {
    if (type === "transfer") return;
    if (!filteredCategories.some((c) => c.id === categoryId)) {
      setCategoryId(filteredCategories[0]?.id ?? "");
    }
  }, [type, filteredCategories, categoryId]);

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
    if (type === "transfer") {
      if (!transferToAccountId) {
        setError("Please choose a destination account for the transfer.");
        return;
      }
      if (transferToAccountId === accountId) {
        setError("Source and destination accounts must be different.");
        return;
      }
    }

    setSaving(true);
    try {
      const payload = {
        type,
        amount: Math.round(parsedAmount * 100) / 100,
        occurred_on: occurredOn,
        merchant:
          merchant.trim() ||
          (type === "transfer" ? "Account Transfer" : type === "income" ? "Income Credit" : "Expense"),
        account_id: accountId,
        transfer_to_account_id: type === "transfer" ? transferToAccountId : null,
        category_id: type === "transfer" ? null : categoryId || null,
        payment_method: paymentMethod,
        notes: notes.trim(),
      };

      if (editing) {
        await updateTransaction(editing.id, payload);
      } else {
        await addTransaction(payload);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save transaction.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={editing ? "Edit Ledger Entry" : "Record Ledger Entry"}
      subtitle="Track income, expenses, or transfers between your accounts."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Native radio group for 3 mutually exclusive transaction types */}
        <fieldset>
          <legend className="text-xs font-semibold uppercase tracking-wider mb-2" style={{ color: "var(--ink-secondary)" }}>
            Entry Type
          </legend>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { value: "expense", label: "Expense", icon: ArrowUpRight },
                { value: "income", label: "Income", icon: ArrowDownLeft },
                { value: "transfer", label: "Transfer", icon: ArrowLeftRight },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const selected = type === opt.value;
              const id = `${baseId}-type-${opt.value}`;
              return (
                <div key={opt.value}>
                  <input
                    id={id}
                    type="radio"
                    name="tx_type"
                    value={opt.value}
                    checked={selected}
                    onChange={() => setType(opt.value)}
                    className="visually-hidden"
                  />
                  <label
                    htmlFor={id}
                    className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border text-sm font-semibold cursor-pointer transition-all"
                    style={{
                      backgroundColor: selected ? "var(--brand-emerald)" : "var(--bg-surface-elevated)",
                      borderColor: selected ? "var(--brand-emerald)" : "var(--border-subtle)",
                      color: selected ? "#FFFFFF" : "var(--ink-primary)",
                    }}
                  >
                    <Icon className="w-4 h-4" />
                    {opt.label}
                  </label>
                </div>
              );
            })}
          </div>
        </fieldset>

        <div className="grid sm:grid-cols-2 gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${baseId}-amount`} className="text-sm font-medium">
              Amount (₹ INR) <span aria-hidden="true">*</span>
            </label>
            <input
              id={`${baseId}-amount`}
              name="amount"
              type="text"
              inputMode="decimal"
              required
              autoFocus
              placeholder="e.g. 2,450"
              className="font-num text-base font-semibold"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${baseId}-date`} className="text-sm font-medium">
              Date <span aria-hidden="true">*</span>
            </label>
            <input
              id={`${baseId}-date`}
              name="occurred_on"
              type="date"
              required
              value={occurredOn}
              onChange={(e) => setOccurredOn(e.target.value)}
            />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${baseId}-merchant`} className="text-sm font-medium">
            {type === "transfer" ? "Transfer Description" : "Merchant / Payee"}{" "}
            <span aria-hidden="true">*</span>
          </label>
          <input
            id={`${baseId}-merchant`}
            name="merchant"
            type="text"
            required
            placeholder={
              type === "transfer"
                ? "e.g. Credit card bill settlement"
                : type === "income"
                ? "e.g. Monthly salary or client invoice"
                : "e.g. BigBasket, Swiggy, BESCOM"
            }
            value={merchant}
            onChange={(e) => setMerchant(e.target.value)}
          />
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${baseId}-account`} className="text-sm font-medium">
              {type === "transfer"
                ? "From Account"
                : type === "income"
                ? "Credit To Account"
                : "Paid From Account"}{" "}
              <span aria-hidden="true">*</span>
            </label>
            <select
              id={`${baseId}-account`}
              name="account_id"
              required
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
            >
              {activeAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} ({formatINR(acc.current_balance)})
                </option>
              ))}
            </select>
          </div>

          {type === "transfer" ? (
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${baseId}-to-account`} className="text-sm font-medium">
                To Account <span aria-hidden="true">*</span>
              </label>
              <select
                id={`${baseId}-to-account`}
                name="transfer_to_account_id"
                required
                value={transferToAccountId}
                onChange={(e) => setTransferToAccountId(e.target.value)}
              >
                {activeAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} ({formatINR(acc.current_balance)})
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${baseId}-category`} className="text-sm font-medium">
                Category <span aria-hidden="true">*</span>
              </label>
              <select
                id={`${baseId}-category`}
                name="category_id"
                required
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
              >
                {filteredCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Live Account Balance Preview */}
        {!editing && selectedAccount && parsedPreviewAmount > 0 && (
          <div
            className="rounded-xl px-3.5 py-2.5 text-xs border space-y-1"
            style={{
              backgroundColor: "var(--bg-surface-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="truncate font-medium" style={{ color: "var(--ink-secondary)" }}>
                {selectedAccount.name}
              </span>
              <span className="font-num font-semibold whitespace-nowrap">
                {formatINR(selectedAccount.current_balance)} →{" "}
                <span
                  style={{
                    color:
                      type === "income"
                        ? "var(--status-income)"
                        : "var(--ink-primary)",
                  }}
                >
                  {formatINR(
                    type === "income"
                      ? selectedAccount.current_balance + parsedPreviewAmount
                      : selectedAccount.current_balance - parsedPreviewAmount
                  )}
                </span>
              </span>
            </div>
            {type === "transfer" && selectedToAccount && selectedToAccount.id !== selectedAccount.id && (
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-medium" style={{ color: "var(--ink-secondary)" }}>
                  {selectedToAccount.name}
                </span>
                <span className="font-num font-semibold whitespace-nowrap">
                  {formatINR(selectedToAccount.current_balance)} →{" "}
                  <span style={{ color: "var(--status-income)" }}>
                    {formatINR(selectedToAccount.current_balance + parsedPreviewAmount)}
                  </span>
                </span>
              </div>
            )}
          </div>
        )}

        <div className="grid sm:grid-cols-2 gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${baseId}-method`} className="text-sm font-medium">
              Payment Method
            </label>
            <select
              id={`${baseId}-method`}
              name="payment_method"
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
              Notes (Optional)
            </label>
            <input
              id={`${baseId}-notes`}
              name="notes"
              type="text"
              placeholder="Reference, bill #, or context"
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

        <div className="flex items-center justify-end gap-3 pt-3 border-t" style={{ borderColor: "var(--border-subtle)" }}>
          <button
            type="button"
            onClick={onClose}
            className="px-4 min-h-[42px] rounded-xl text-sm font-semibold border cursor-pointer"
            style={{
              borderColor: "var(--border-strong)",
              backgroundColor: "var(--bg-surface-elevated)",
              color: "var(--ink-primary)",
            }}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-5 min-h-[42px] rounded-xl text-sm font-semibold text-white cursor-pointer disabled:opacity-60"
            style={{ backgroundColor: "var(--brand-emerald)" }}
          >
            {saving ? "Saving…" : editing ? "Save Changes" : "Save Entry"}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}

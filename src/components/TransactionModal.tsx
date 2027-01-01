"use client";

import React, { useEffect, useId, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Building2 } from "lucide-react";
import { ModalDialog } from "@/components/ModalDialog";
import { useFinance } from "@/context/FinanceContext";
import { isCreditLikeAccount } from "@/lib/analytics";
import { formatINR, formatINRCompact, getTodayISO, PAYMENT_METHODS } from "@/lib/format";
import { computeLoanSummary, simulateLoanPrepayment } from "@/lib/loans";
import type { AccountWithBalance, Transaction, TransactionType } from "@/types/finance";

function formatAccountOptionLabel(acc: AccountWithBalance): string {
  if (isCreditLikeAccount(acc.type)) {
    const due = acc.current_balance < 0 ? Math.abs(acc.current_balance) : 0;
    if (acc.credit_limit && acc.credit_limit > 0) {
      const avail = Math.max(0, acc.credit_limit - due);
      return `${acc.name} — Avail ${formatINR(avail)} (Due ${formatINR(due)})`;
    }
    return `${acc.name} (Due ${formatINR(due)})`;
  }
  return `${acc.name} (${formatINR(acc.current_balance)})`;
}

type EntryMode = TransactionType | "loan_payment";
type LoanPaymentKind = "emi" | "prepayment" | "full_closure";

interface TransactionModalProps {
  open: boolean;
  onClose: () => void;
  editing?: Transaction | null;
  defaultType?: EntryMode;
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
  const {
    accountsWithBalances,
    categories,
    loans,
    addTransaction,
    updateTransaction,
    logLoanEmiPayment,
    recordLoanPrepayment,
    closeLoanFull,
  } = useFinance();
  const baseId = useId();

  const activeAccounts = useMemo(
    () => accountsWithBalances.filter((a) => !a.is_archived),
    [accountsWithBalances]
  );

  const activeLoanSummaries = useMemo(
    () => loans.map((l) => computeLoanSummary(l)).filter((s) => !s.isPaidOff),
    [loans]
  );

  const [mode, setMode] = useState<EntryMode>(defaultType);
  const [loanPaymentKind, setLoanPaymentKind] = useState<LoanPaymentKind>("emi");
  const [loanId, setLoanId] = useState("");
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
    () => categories.filter((c) => c.type === (mode === "income" ? "income" : "expense")),
    [categories, mode]
  );

  const selectedAccount = useMemo(
    () => activeAccounts.find((a) => a.id === accountId) ?? null,
    [activeAccounts, accountId]
  );

  const selectedToAccount = useMemo(
    () => activeAccounts.find((a) => a.id === transferToAccountId) ?? null,
    [activeAccounts, transferToAccountId]
  );

  const selectedLoanSummary = useMemo(
    () => activeLoanSummaries.find((s) => s.loan.id === loanId) ?? null,
    [activeLoanSummaries, loanId]
  );

  const parsedPreviewAmount = useMemo(() => {
    const val = Number(amount.replace(/,/g, "").trim());
    return Number.isFinite(val) && val > 0 ? val : 0;
  }, [amount]);

  const loanPrepaySim = useMemo(() => {
    if (mode !== "loan_payment" || !selectedLoanSummary || parsedPreviewAmount <= 0) return null;
    if (loanPaymentKind === "prepayment") {
      return simulateLoanPrepayment(selectedLoanSummary.loan, parsedPreviewAmount);
    }
    return null;
  }, [mode, selectedLoanSummary, loanPaymentKind, parsedPreviewAmount]);

  const loanEmiAfterSummary = useMemo(() => {
    if (mode !== "loan_payment" || loanPaymentKind !== "emi" || !selectedLoanSummary) return null;
    return computeLoanSummary({
      ...selectedLoanSummary.loan,
      emis_paid: selectedLoanSummary.loan.emis_paid + 1,
    });
  }, [mode, loanPaymentKind, selectedLoanSummary]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editing) {
      setMode(editing.type);
      setAmount(String(editing.amount));
      setOccurredOn(editing.occurred_on);
      setMerchant(editing.merchant);
      setAccountId(editing.account_id);
      setTransferToAccountId(editing.transfer_to_account_id ?? "");
      setCategoryId(editing.category_id ?? "");
      setPaymentMethod(editing.payment_method || PAYMENT_METHODS[0]);
      setNotes(editing.notes || "");
    } else {
      setMode(defaultType);
      setLoanPaymentKind("emi");
      setLoanId(activeLoanSummaries[0]?.loan.id ?? "");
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
    activeLoanSummaries,
  ]);

  // Keep category synced when switching mode (pre-select 'Loans & EMIs' in loan_payment mode)
  useEffect(() => {
    if (mode === "transfer") return;
    if (mode === "loan_payment") {
      const loanCat = filteredCategories.find(
        (c) => c.name.toLowerCase().includes("loan") || c.name.toLowerCase().includes("emi")
      );
      if (loanCat) {
        setCategoryId(loanCat.id);
        return;
      }
    }
    if (!filteredCategories.some((c) => c.id === categoryId)) {
      setCategoryId(filteredCategories[0]?.id ?? "");
    }
  }, [mode, filteredCategories, categoryId]);

  // Auto-populate amount, linked account & merchant when picking a loan or EMI/Prepay/Closure kind
  useEffect(() => {
    if (mode !== "loan_payment" || !selectedLoanSummary) return;
    if (selectedLoanSummary.isFlexible && loanPaymentKind === "emi") {
      setLoanPaymentKind("prepayment");
      setAmount("");
      return;
    }
    if (selectedLoanSummary.loan.linked_account_id) {
      setAccountId(selectedLoanSummary.loan.linked_account_id);
    }
    if (selectedLoanSummary.isFlexible) {
      if (loanPaymentKind === "full_closure") {
        setAmount(String(selectedLoanSummary.remainingPrincipal));
        setMerchant(`${selectedLoanSummary.loan.name} — Full Settlement`);
      } else {
        setMerchant(`${selectedLoanSummary.loan.name} — Partial Repayment`);
      }
      setPaymentMethod("UPI");
      return;
    }
    if (loanPaymentKind === "emi") {
      setAmount(String(selectedLoanSummary.monthlyEmi));
      setMerchant(`${selectedLoanSummary.loan.name} — Monthly EMI`);
      setPaymentMethod(
        selectedLoanSummary.loan.loan_type === "friends_family" ? "UPI" : "Auto-Debit / NACH"
      );
    } else if (loanPaymentKind === "full_closure") {
      setAmount(String(selectedLoanSummary.remainingPrincipal));
      setMerchant(`${selectedLoanSummary.loan.name} — Full Loan Closure`);
      setPaymentMethod("Bank Transfer (NEFT/IMPS)");
    } else {
      setMerchant(`${selectedLoanSummary.loan.name} — Principal Prepayment`);
      setPaymentMethod("Bank Transfer (NEFT/IMPS)");
    }
  }, [mode, loanId, loanPaymentKind, selectedLoanSummary]);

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

    if (mode === "loan_payment") {
      if (!selectedLoanSummary) {
        setError("Please select an active loan account.");
        return;
      }
      setSaving(true);
      try {
        if (loanPaymentKind === "emi") {
          await logLoanEmiPayment(selectedLoanSummary.loan, {
            accountId,
            categoryId: categoryId || null,
            amount: parsedAmount,
            occurredOn,
            merchant,
            paymentMethod,
            notes,
          });
        } else if (loanPaymentKind === "full_closure") {
          await closeLoanFull(selectedLoanSummary.loan, parsedAmount, true, {
            accountId,
            categoryId: categoryId || null,
            occurredOn,
            merchant,
            paymentMethod,
            notes,
          });
        } else {
          await recordLoanPrepayment(selectedLoanSummary.loan, parsedAmount, true, {
            accountId,
            categoryId: categoryId || null,
            occurredOn,
            merchant,
            paymentMethod,
            notes,
          });
        }
        onClose();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not record loan payment.");
      } finally {
        setSaving(false);
      }
      return;
    }

    if (mode === "transfer") {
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
        type: mode,
        amount: Math.round(parsedAmount * 100) / 100,
        occurred_on: occurredOn,
        merchant:
          merchant.trim() ||
          (mode === "transfer" ? "Account Transfer" : mode === "income" ? "Income Credit" : "Expense"),
        account_id: accountId,
        transfer_to_account_id: mode === "transfer" ? transferToAccountId : null,
        category_id: mode === "transfer" ? null : categoryId || null,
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

  const modeOptions = editing
    ? ([
        { value: "expense", label: "Expense", icon: ArrowUpRight },
        { value: "income", label: "Income", icon: ArrowDownLeft },
        { value: "transfer", label: "Transfer", icon: ArrowLeftRight },
      ] as const)
    : ([
        { value: "expense", label: "Expense", icon: ArrowUpRight },
        { value: "income", label: "Income", icon: ArrowDownLeft },
        { value: "transfer", label: "Transfer", icon: ArrowLeftRight },
        { value: "loan_payment", label: "Loan EMI", icon: Building2 },
      ] as const);

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={editing ? "Edit Ledger Entry" : "Record Ledger Entry"}
      subtitle="Track income, expenses, account transfers, or loan EMI / prepayments."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Native radio group for mutually exclusive entry types */}
        <fieldset>
          <legend className="text-xs font-semibold uppercase tracking-wider mb-2" style={{ color: "var(--ink-secondary)" }}>
            Entry Type
          </legend>
          <div className={`grid gap-2 ${editing ? "grid-cols-3" : "grid-cols-2 sm:grid-cols-4"}`}>
            {modeOptions.map((opt) => {
              const Icon = opt.icon;
              const selected = mode === opt.value;
              const id = `${baseId}-type-${opt.value}`;
              return (
                <div key={opt.value}>
                  <input
                    id={id}
                    type="radio"
                    name="tx_type"
                    value={opt.value}
                    checked={selected}
                    onChange={() => setMode(opt.value)}
                    className="visually-hidden"
                  />
                  <label
                    htmlFor={id}
                    className="flex items-center justify-center gap-1.5 py-2.5 px-2.5 rounded-xl border text-xs sm:text-sm font-semibold cursor-pointer transition-all whitespace-nowrap"
                    style={{
                      backgroundColor: selected ? "var(--brand-emerald)" : "var(--bg-surface-elevated)",
                      borderColor: selected ? "var(--brand-emerald)" : "var(--border-subtle)",
                      color: selected ? "#FFFFFF" : "var(--ink-primary)",
                    }}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {opt.label}
                  </label>
                </div>
              );
            })}
          </div>
        </fieldset>

        {/* Loan Account Selection & Payment Kind when in Loan EMI mode */}
        {mode === "loan_payment" && (
          <div
            className="rounded-xl p-4 border space-y-3"
            style={{
              backgroundColor: "var(--bg-surface-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {activeLoanSummaries.length === 0 ? (
              <div className="text-xs space-y-2">
                <p style={{ color: "var(--ink-secondary)" }}>
                  You don&apos;t have any active loan accounts yet.
                </p>
                <Link
                  href="/loans"
                  onClick={onClose}
                  className="inline-block font-semibold underline"
                  style={{ color: "var(--brand-emerald)" }}
                >
                  Add a loan account in Loans &amp; EMIs →
                </Link>
              </div>
            ) : (
              <>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor={`${baseId}-loan`} className="text-sm font-medium">
                    Loan Account <span aria-hidden="true">*</span>
                  </label>
                  <select
                    id={`${baseId}-loan`}
                    required
                    value={loanId}
                    onChange={(e) => setLoanId(e.target.value)}
                  >
                    {activeLoanSummaries.map((s) => (
                      <option key={s.loan.id} value={s.loan.id}>
                        {s.isFlexible
                          ? `${s.loan.name} — Rem ${formatINRCompact(s.remainingPrincipal)} (0% Flexible)`
                          : `${s.loan.name} — Rem ${formatINRCompact(s.remainingPrincipal)} (EMI ${formatINR(s.monthlyEmi)})`}
                      </option>
                    ))}
                  </select>
                </div>

                <fieldset>
                  <legend className="text-xs font-semibold uppercase tracking-wider mb-1.5" style={{ color: "var(--ink-muted)" }}>
                    Loan Payment Type
                  </legend>
                  <div
                    className={`grid gap-2 ${
                      selectedLoanSummary?.isFlexible ? "grid-cols-2" : "grid-cols-3"
                    }`}
                  >
                    {(selectedLoanSummary?.isFlexible
                      ? ([
                          { value: "prepayment", label: "Partial Repayment" },
                          { value: "full_closure", label: "Full Settlement" },
                        ] as const)
                      : ([
                          { value: "emi", label: "Monthly EMI" },
                          { value: "prepayment", label: "Prepayment" },
                          { value: "full_closure", label: "Full Closure" },
                        ] as const)
                    ).map((k) => {
                      const id = `${baseId}-lkind-${k.value}`;
                      const checked = loanPaymentKind === k.value;
                      return (
                        <div key={k.value}>
                          <input
                            id={id}
                            type="radio"
                            name="loan_payment_kind"
                            value={k.value}
                            checked={checked}
                            onChange={() => setLoanPaymentKind(k.value)}
                            className="visually-hidden"
                          />
                          <label
                            htmlFor={id}
                            className="flex items-center justify-center py-2 px-3 rounded-lg border text-xs font-semibold cursor-pointer"
                            style={{
                              backgroundColor: checked
                                ? "var(--brand-emerald-soft)"
                                : "var(--bg-surface)",
                              borderColor: checked
                                ? "var(--brand-emerald)"
                                : "var(--border-subtle)",
                              color: checked ? "var(--brand-emerald)" : "var(--ink-primary)",
                            }}
                          >
                            {k.label}
                          </label>
                        </div>
                      );
                    })}
                  </div>
                </fieldset>
              </>
            )}
          </div>
        )}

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
            {mode === "transfer"
              ? "Transfer Description"
              : mode === "loan_payment"
              ? "Payment Description"
              : "Merchant / Payee"}{" "}
            <span aria-hidden="true">*</span>
          </label>
          <input
            id={`${baseId}-merchant`}
            name="merchant"
            type="text"
            required
            placeholder={
              mode === "transfer"
                ? "e.g. Credit card bill settlement"
                : mode === "loan_payment"
                ? "e.g. Home Loan Monthly EMI"
                : mode === "income"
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
              {mode === "transfer"
                ? "From Account"
                : mode === "income"
                ? "Credit To Account"
                : "Paid From Account"}{" "}
              <span aria-hidden="true">*</span>
            </label>
            <select
              id={`${baseId}-account`}
              name="account_id"
              required
              value={accountId}
              onChange={(e) => {
                const nextId = e.target.value;
                setAccountId(nextId);
                if (!editing && mode === "expense") {
                  const nextAcc = activeAccounts.find((a) => a.id === nextId);
                  if (nextAcc?.type === "pay_later") {
                    setPaymentMethod("Pay Later");
                  } else if (nextAcc?.type === "credit_card") {
                    setPaymentMethod("Credit Card");
                  } else if (paymentMethod === "Pay Later" || paymentMethod === "Credit Card") {
                    setPaymentMethod("UPI");
                  }
                }
              }}
            >
              {activeAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {formatAccountOptionLabel(acc)}
                </option>
              ))}
            </select>
          </div>

          {mode === "transfer" ? (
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
                    {formatAccountOptionLabel(acc)}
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

        {/* Guardrail when user selects a Pay Later / Credit Card account in Income mode */}
        {mode === "income" && selectedAccount && isCreditLikeAccount(selectedAccount.type) && (
          <div
            className="rounded-xl px-3.5 py-3 border text-xs space-y-2"
            style={{
              backgroundColor: "var(--accent-gold-soft)",
              borderColor: "var(--accent-gold)",
            }}
          >
            <p className="leading-snug" style={{ color: "var(--ink-primary)" }}>
              <strong>Paying off {selectedAccount.name}?</strong> Recording a bill payment as{" "}
              <strong>Income</strong> marks it as credited earnings (+₹) and won&apos;t deduct from
              your bank account. Use <strong>Transfer</strong> instead (unless this is an actual
              cashback or merchant refund).
            </p>
            <button
              type="button"
              onClick={() => {
                const bankAcc =
                  activeAccounts.find((a) => a.type === "bank") ??
                  activeAccounts.find((a) => !isCreditLikeAccount(a.type)) ??
                  activeAccounts.find((a) => a.id !== selectedAccount.id);
                setMode("transfer");
                if (bankAcc) setAccountId(bankAcc.id);
                setTransferToAccountId(selectedAccount.id);
                if (!merchant.trim()) {
                  setMerchant(`${selectedAccount.name} Bill Payment`);
                }
                if (paymentMethod === "Pay Later" || paymentMethod === "Credit Card") {
                  setPaymentMethod("UPI");
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer"
              style={{ backgroundColor: "var(--brand-emerald)" }}
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              Switch to Bill Payment Transfer
            </button>
          </div>
        )}

        {/* Live Account & Loan Balance Impact Preview */}
        {!editing && selectedAccount && parsedPreviewAmount > 0 && (
          <div
            className="rounded-xl px-3.5 py-2.5 text-xs border space-y-1.5"
            style={{
              backgroundColor: "var(--bg-surface-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {isCreditLikeAccount(selectedAccount.type) && mode === "expense" ? (
              (() => {
                const currentDue =
                  selectedAccount.current_balance < 0
                    ? Math.abs(selectedAccount.current_balance)
                    : 0;
                const nextDue = currentDue + parsedPreviewAmount;
                const limit =
                  selectedAccount.credit_limit && selectedAccount.credit_limit > 0
                    ? selectedAccount.credit_limit
                    : null;
                const currentAvail = limit !== null ? Math.max(0, limit - currentDue) : null;
                const nextAvail = limit !== null ? limit - nextDue : null;
                return (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium" style={{ color: "var(--ink-secondary)" }}>
                        {selectedAccount.name} (Due)
                      </span>
                      <span className="font-num font-semibold whitespace-nowrap">
                        {formatINR(currentDue)} →{" "}
                        <span style={{ color: "var(--status-expense)" }}>
                          {formatINR(nextDue)}
                        </span>
                      </span>
                    </div>
                    {limit !== null && currentAvail !== null && nextAvail !== null && (
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span style={{ color: "var(--ink-muted)" }}>Available Limit</span>
                        <span className="font-num font-semibold whitespace-nowrap">
                          {formatINR(currentAvail)} →{" "}
                          <span
                            style={{
                              color:
                                nextAvail < 0 ? "var(--status-expense)" : "var(--ink-primary)",
                            }}
                          >
                            {nextAvail < 0
                              ? `Over limit by ${formatINR(Math.abs(nextAvail))}`
                              : formatINR(nextAvail)}
                          </span>
                        </span>
                      </div>
                    )}
                  </>
                );
              })()
            ) : (
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-medium" style={{ color: "var(--ink-secondary)" }}>
                  {selectedAccount.name}
                </span>
                <span className="font-num font-semibold whitespace-nowrap">
                  {formatINR(selectedAccount.current_balance)} →{" "}
                  <span
                    style={{
                      color: mode === "income" ? "var(--status-income)" : "var(--ink-primary)",
                    }}
                  >
                    {formatINR(
                      mode === "income"
                        ? selectedAccount.current_balance + parsedPreviewAmount
                        : selectedAccount.current_balance - parsedPreviewAmount
                    )}
                  </span>
                </span>
              </div>
            )}

            {mode === "transfer" &&
              selectedToAccount &&
              selectedToAccount.id !== selectedAccount.id && (
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium" style={{ color: "var(--ink-secondary)" }}>
                    {selectedToAccount.name}
                    {isCreditLikeAccount(selectedToAccount.type) ? " (Due)" : ""}
                  </span>
                  {isCreditLikeAccount(selectedToAccount.type) ? (
                    (() => {
                      const prevDue =
                        selectedToAccount.current_balance < 0
                          ? Math.abs(selectedToAccount.current_balance)
                          : 0;
                      const nextDue = Math.max(0, prevDue - parsedPreviewAmount);
                      return (
                        <span className="font-num font-semibold whitespace-nowrap">
                          {formatINR(prevDue)} →{" "}
                          <span style={{ color: "var(--status-income)" }}>
                            {nextDue <= 0.01 ? "₹0 (Paid Off)" : formatINR(nextDue)}
                          </span>
                        </span>
                      );
                    })()
                  ) : (
                    <span className="font-num font-semibold whitespace-nowrap">
                      {formatINR(selectedToAccount.current_balance)} →{" "}
                      <span style={{ color: "var(--status-income)" }}>
                        {formatINR(selectedToAccount.current_balance + parsedPreviewAmount)}
                      </span>
                    </span>
                  )}
                </div>
              )}

            {mode === "loan_payment" && selectedLoanSummary && (
              <div
                className="pt-1.5 border-t space-y-1"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium" style={{ color: "var(--ink-secondary)" }}>
                    {selectedLoanSummary.loan.name} (Remaining Principal)
                  </span>
                  <span className="font-num font-semibold whitespace-nowrap">
                    {formatINR(selectedLoanSummary.remainingPrincipal)} →{" "}
                    <span style={{ color: "var(--status-income)" }}>
                      {loanPaymentKind === "full_closure"
                        ? "₹0 (Closed)"
                        : formatINR(
                            loanPaymentKind === "emi"
                              ? (loanEmiAfterSummary?.remainingPrincipal ??
                                  selectedLoanSummary.remainingPrincipal)
                              : Math.max(
                                  0,
                                  selectedLoanSummary.remainingPrincipal - parsedPreviewAmount
                                )
                          )}
                    </span>
                  </span>
                </div>
                {loanPaymentKind === "full_closure" && selectedLoanSummary.remainingInterest > 0 && (
                  <p className="text-[11px] font-medium" style={{ color: "var(--status-income)" }}>
                    Closes loan completely — saves ~
                    <strong className="font-num">
                      {formatINR(selectedLoanSummary.remainingInterest)}
                    </strong>{" "}
                    in future interest and eliminates{" "}
                    <strong className="font-num">{selectedLoanSummary.remainingMonths}</strong>{" "}
                    remaining EMI{selectedLoanSummary.remainingMonths === 1 ? "" : "s"}.
                  </p>
                )}
                {loanPrepaySim && loanPrepaySim.interestSaved > 0 && (
                  <p className="text-[11px] font-medium" style={{ color: "var(--status-income)" }}>
                    Saves ~<strong className="font-num">{formatINR(loanPrepaySim.interestSaved)}</strong>{" "}
                    in future interest and cuts{" "}
                    <strong className="font-num">{loanPrepaySim.monthsSaved}</strong> month
                    {loanPrepaySim.monthsSaved === 1 ? "" : "s"} off tenure.
                  </p>
                )}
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
            disabled={saving || (mode === "loan_payment" && activeLoanSummaries.length === 0)}
            className="px-5 min-h-[42px] rounded-xl text-sm font-semibold text-white cursor-pointer disabled:opacity-60"
            style={{ backgroundColor: "var(--brand-emerald)" }}
          >
            {saving
              ? "Saving…"
              : editing
              ? "Save Changes"
              : mode === "loan_payment"
              ? loanPaymentKind === "emi"
                ? "Log Loan EMI"
                : loanPaymentKind === "full_closure"
                ? selectedLoanSummary?.isFlexible
                  ? "Settle in Full"
                  : "Close Loan in Full"
                : selectedLoanSummary?.isFlexible
                ? "Record Repayment"
                : "Record Prepayment"
              : "Save Entry"}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}

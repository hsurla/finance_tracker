"use client";

import React, { useId, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  CalendarClock,
  Clock,
  CreditCard,
  Landmark,
  Pencil,
  Plus,
  Trash2,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ModalDialog } from "@/components/ModalDialog";
import { TransactionModal } from "@/components/TransactionModal";
import { useFinance } from "@/context/FinanceContext";
import { computeCreditCardMetrics, computeNetWorth, isCreditLikeAccount } from "@/lib/analytics";
import { ACCOUNT_TYPE_LABELS, formatINR, formatShortDate } from "@/lib/format";
import type { Account, AccountType } from "@/types/finance";

const ACCOUNT_SWATCHES = [
  { name: "Forest Emerald", hex: "#0F4C3A" },
  { name: "Deep Pine", hex: "#1B6B54" },
  { name: "Antique Gold", hex: "#B58931" },
  { name: "Slate Navy", hex: "#2E4F6E" },
  { name: "Burgundy", hex: "#7B3F3F" },
  { name: "Plum Slate", hex: "#5F4670" },
];

export default function AccountsPage() {
  const { accountsWithBalances, transactions, addAccount, updateAccount, deleteAccount } =
    useFinance();
  const baseId = useId();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Account | null>(null);
  const [deleting, setDeleting] = useState<Account | null>(null);

  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [transferSourceId, setTransferSourceId] = useState<string | undefined>(undefined);
  const [transferDestId, setTransferDestId] = useState<string | undefined>(undefined);
  const [transferAmount, setTransferAmount] = useState<number | undefined>(undefined);
  const [transferMerchant, setTransferMerchant] = useState<string | undefined>(undefined);

  // Form fields
  const [name, setName] = useState("");
  const [type, setType] = useState<AccountType>("bank");
  const [institution, setInstitution] = useState("");
  const [openingBalance, setOpeningBalance] = useState("0");
  const [color, setColor] = useState(ACCOUNT_SWATCHES[0].hex);
  const [creditLimit, setCreditLimit] = useState("");
  const [statementDay, setStatementDay] = useState("");
  const [dueDay, setDueDay] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const netWorth = useMemo(() => computeNetWorth(accountsWithBalances), [accountsWithBalances]);

  const primaryBankAccount = useMemo(
    () =>
      accountsWithBalances.find((a) => !a.is_archived && a.type === "bank") ??
      accountsWithBalances.find((a) => !a.is_archived && !isCreditLikeAccount(a.type)),
    [accountsWithBalances]
  );

  function openNew() {
    setEditing(null);
    setName("");
    setType("bank");
    setInstitution("");
    setOpeningBalance("0");
    setColor(ACCOUNT_SWATCHES[0].hex);
    setCreditLimit("");
    setStatementDay("");
    setDueDay("");
    setError(null);
    setModalOpen(true);
  }

  function openEdit(acc: Account) {
    setEditing(acc);
    setName(acc.name);
    setType(acc.type);
    setInstitution(acc.institution);
    setOpeningBalance(String(acc.opening_balance));
    setColor(acc.color);
    setCreditLimit(acc.credit_limit ? String(acc.credit_limit) : "");
    setStatementDay(acc.statement_day ? String(acc.statement_day) : "");
    setDueDay(acc.due_day ? String(acc.due_day) : "");
    setError(null);
    setModalOpen(true);
  }

  function openPayCardBill(cardAcc: Account, outstandingDebt: number) {
    setTransferSourceId(primaryBankAccount?.id ?? accountsWithBalances[0]?.id);
    setTransferDestId(cardAcc.id);
    setTransferAmount(outstandingDebt);
    setTransferMerchant(`${cardAcc.name} Bill Payment`);
    setTransferModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const parsedBal = Number(openingBalance.replace(/,/g, "").trim());
    if (!Number.isFinite(parsedBal)) {
      setError("Please enter a valid opening balance (use negative for unpaid card or Pay Later dues).");
      return;
    }

    let parsedLimit: number | null = null;
    let parsedStmtDay: number | null = null;
    let parsedDueDay: number | null = null;

    if (isCreditLikeAccount(type)) {
      if (creditLimit.trim()) {
        const val = Number(creditLimit.replace(/,/g, "").trim());
        if (!Number.isFinite(val) || val <= 0) {
          setError(
            type === "pay_later"
              ? "Pay Later limit must be a positive INR amount."
              : "Credit limit must be a positive INR amount."
          );
          return;
        }
        parsedLimit = Math.round(val * 100) / 100;
      }
      if (statementDay.trim()) {
        const d = Number(statementDay.trim());
        if (!Number.isInteger(d) || d < 1 || d > 31) {
          setError("Statement day must be a whole number between 1 and 31.");
          return;
        }
        parsedStmtDay = d;
      }
      if (dueDay.trim()) {
        const d = Number(dueDay.trim());
        if (!Number.isInteger(d) || d < 1 || d > 31) {
          setError("Payment due day must be a whole number between 1 and 31.");
          return;
        }
        parsedDueDay = d;
      }
    }

    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        type,
        institution: institution.trim(),
        opening_balance: Math.round(parsedBal * 100) / 100,
        color,
        credit_limit: parsedLimit,
        statement_day: parsedStmtDay,
        due_day: parsedDueDay,
      };
      if (editing) {
        await updateAccount(editing.id, payload);
      } else {
        await addAccount(payload);
      }
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save account.");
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
            Portfolio &amp; Liquidity
          </p>
          <h1 className="font-editorial text-3xl font-semibold mt-1">Accounts &amp; Wallets</h1>
          <p className="text-sm mt-1" style={{ color: "var(--ink-secondary)" }}>
            Track banks, UPI wallets, credit cards, Pay Later accounts, and liquid investments.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setTransferSourceId(accountsWithBalances[0]?.id);
              setTransferDestId(undefined);
              setTransferAmount(undefined);
              setTransferMerchant(undefined);
              setTransferModalOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 min-h-[42px] rounded-xl text-sm font-semibold border cursor-pointer"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-strong)",
            }}
          >
            <ArrowLeftRight className="w-4 h-4" />
            Transfer Funds
          </button>
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 px-4 min-h-[42px] rounded-xl text-sm font-semibold text-white cursor-pointer"
            style={{ backgroundColor: "var(--brand-emerald)" }}
          >
            <Plus className="w-4 h-4" />
            Add Account
          </button>
        </div>
      </div>

      {/* Balance Sheet Banner */}
      <div className="grid sm:grid-cols-3 gap-4 mb-7">
        <div
          className="rounded-2xl p-5 text-white bg-ledger-grid"
          style={{ backgroundColor: "#0F4C3A" }}
        >
          <p className="text-xs uppercase tracking-[0.14em] text-[#B7D3C7]">Net Worth</p>
          <p className="font-num text-3xl font-semibold mt-2">{formatINR(netWorth.netWorth)}</p>
          <p className="text-xs text-[#C6DDD3] mt-1.5">
            Across {accountsWithBalances.length} active accounts
          </p>
        </div>
        <div className="ledger-card p-5">
          <p className="text-xs uppercase tracking-[0.14em] font-semibold" style={{ color: "var(--ink-secondary)" }}>
            Total Assets
          </p>
          <p className="font-num text-3xl font-semibold mt-2" style={{ color: "var(--status-income)" }}>
            {formatINR(netWorth.assets)}
          </p>
          <p className="text-xs mt-1.5" style={{ color: "var(--ink-muted)" }}>
            Bank balances, UPI, cash &amp; investments
          </p>
        </div>
        <div className="ledger-card p-5">
          <p className="text-xs uppercase tracking-[0.14em] font-semibold" style={{ color: "var(--ink-secondary)" }}>
            Total Liabilities
          </p>
          <p className="font-num text-3xl font-semibold mt-2" style={{ color: "var(--status-expense)" }}>
            {formatINR(netWorth.liabilities)}
          </p>
          <p className="text-xs mt-1.5" style={{ color: "var(--ink-muted)" }}>
            Outstanding credit card, Pay Later dues &amp; overdrafts
          </p>
        </div>
      </div>

      {/* Account Cards Grid */}
      <div className="grid md:grid-cols-2 gap-5">
        {accountsWithBalances.map((acc) => {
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

          const ccMetrics = isCreditLikeAccount(acc.type)
            ? computeCreditCardMetrics(acc, transactions)
            : null;

          const utilColor =
            ccMetrics?.utilizationStatus === "high"
              ? "var(--status-expense)"
              : ccMetrics?.utilizationStatus === "warning"
              ? "var(--accent-gold)"
              : "var(--brand-emerald)";

          return (
            <div key={acc.id} className="ledger-card overflow-hidden flex flex-col">
              {/* Top colored header ribbon */}
              <div
                className="p-5 text-white flex items-start justify-between gap-4 relative"
                style={{ backgroundColor: acc.color }}
              >
                <div>
                  <span className="inline-block text-[11px] uppercase tracking-[0.16em] px-2.5 py-0.5 rounded-full bg-white/15">
                    {ACCOUNT_TYPE_LABELS[acc.type] ?? acc.type}
                  </span>
                  <h2 className="font-editorial text-2xl font-semibold mt-2">{acc.name}</h2>
                  <p className="text-xs text-white/80 mt-0.5">
                    {acc.institution || "Personal Account"}
                  </p>
                </div>
                <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5" />
                </div>
              </div>

              <div className="p-5 flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs uppercase tracking-wider font-semibold" style={{ color: "var(--ink-muted)" }}>
                        {acc.type === "pay_later"
                          ? "Outstanding Due"
                          : acc.type === "credit_card"
                          ? "Outstanding Balance"
                          : "Current Balance"}
                      </p>
                      <p
                        className="font-num text-3xl font-semibold mt-1"
                        style={{
                          color:
                            acc.current_balance < 0 ? "var(--status-expense)" : "var(--ink-primary)",
                        }}
                      >
                        {formatINR(acc.current_balance, true)}
                      </p>
                    </div>

                    {ccMetrics?.nextDueDateISO && ccMetrics.daysUntilDue !== null && (
                      <span
                        className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full shrink-0"
                        style={{
                          backgroundColor: ccMetrics.dueUrgent
                            ? "var(--status-expense-soft)"
                            : "var(--accent-gold-soft)",
                          color: ccMetrics.dueUrgent
                            ? "var(--status-expense)"
                            : "var(--accent-gold)",
                        }}
                      >
                        <CalendarClock className="w-3.5 h-3.5" />
                        {ccMetrics.daysUntilDue === 0
                          ? "Due Today"
                          : `Due in ${ccMetrics.daysUntilDue}d (${formatShortDate(ccMetrics.nextDueDateISO).slice(0, 6)})`}
                      </span>
                    )}
                  </div>

                  {/* TSK-56 Credit Card Utilization & Billing Cycle Details */}
                  {ccMetrics && (
                    <div
                      className="mt-4 p-3.5 rounded-xl border space-y-2.5"
                      style={{
                        backgroundColor: "var(--bg-surface-elevated)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      {ccMetrics.creditLimit !== null && ccMetrics.utilizationPct !== null ? (
                        <>
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium inline-flex items-center gap-1.5">
                              {acc.type === "pay_later" ? "Limit Utilization" : "Credit Utilization"}
                              {ccMetrics.utilizationPct >= 30 && (
                                <AlertTriangle
                                  className="w-3.5 h-3.5"
                                  style={{ color: utilColor }}
                                />
                              )}
                            </span>
                            <span className="font-num font-semibold" style={{ color: utilColor }}>
                              {ccMetrics.utilizationPct.toFixed(1)}% of{" "}
                              {formatINR(ccMetrics.creditLimit)}
                            </span>
                          </div>
                          <div
                            className="h-2 rounded-full overflow-hidden"
                            style={{ backgroundColor: "var(--bg-muted)" }}
                          >
                            <div
                              className="h-full rounded-full transition-all duration-500"
                              style={{
                                width: `${Math.min(100, ccMetrics.utilizationPct)}%`,
                                backgroundColor: utilColor,
                              }}
                            />
                          </div>
                          <div className="flex flex-wrap justify-between gap-2 text-[11px]" style={{ color: "var(--ink-secondary)" }}>
                            <span>
                              Available:{" "}
                              <strong className="font-num">
                                {formatINR(ccMetrics.availableCredit ?? 0)}
                              </strong>
                            </span>
                            <span>
                              Cycle Spend:{" "}
                              <strong className="font-num">
                                {formatINR(ccMetrics.cycleSpend)}
                              </strong>
                            </span>
                            {acc.statement_day && (
                              <span>Statement: Day {acc.statement_day}</span>
                            )}
                          </div>
                        </>
                      ) : (
                        <p className="text-xs" style={{ color: "var(--ink-secondary)" }}>
                          Edit this {acc.type === "pay_later" ? "Pay Later account" : "card"} to set
                          a <strong>{acc.type === "pay_later" ? "spending limit" : "credit limit"}</strong>,{" "}
                          <strong>statement day</strong>, and <strong>due day</strong> for
                          utilization warnings and payment countdowns.
                        </p>
                      )}
                    </div>
                  )}

                  <div
                    className="grid grid-cols-3 gap-3 mt-4 pt-4 border-t text-xs"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <div>
                      <p style={{ color: "var(--ink-muted)" }}>Opening</p>
                      <p className="font-num font-semibold mt-0.5">{formatINR(acc.opening_balance)}</p>
                    </div>
                    <div>
                      <p style={{ color: "var(--ink-muted)" }}>Total Inflow</p>
                      <p className="font-num font-semibold mt-0.5" style={{ color: "var(--status-income)" }}>
                        +{formatINR(acc.inflow)}
                      </p>
                    </div>
                    <div>
                      <p style={{ color: "var(--ink-muted)" }}>Total Outflow</p>
                      <p className="font-num font-semibold mt-0.5" style={{ color: "var(--status-expense)" }}>
                        −{formatINR(acc.outflow)}
                      </p>
                    </div>
                  </div>
                </div>

                <div
                  className="flex flex-wrap items-center justify-between gap-2 mt-5 pt-4 border-t"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <div className="flex items-center gap-2">
                    {ccMetrics && ccMetrics.outstandingDebt > 0 ? (
                      <button
                        type="button"
                        onClick={() => openPayCardBill(acc, ccMetrics.outstandingDebt)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2 rounded-lg text-white cursor-pointer"
                        style={{ backgroundColor: "var(--brand-emerald)" }}
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        {acc.type === "pay_later" ? "Pay Bill" : "Pay Card Bill"}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setTransferSourceId(acc.id);
                          setTransferDestId(undefined);
                          setTransferAmount(undefined);
                          setTransferMerchant(undefined);
                          setTransferModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-lg border cursor-pointer"
                        style={{
                          borderColor: "var(--border-strong)",
                          backgroundColor: "var(--bg-surface-elevated)",
                        }}
                      >
                        <ArrowLeftRight className="w-3.5 h-3.5" />
                        Transfer
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEdit(acc)}
                      className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-2 rounded-lg hover:opacity-75 cursor-pointer"
                      style={{ color: "var(--ink-secondary)" }}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleting(acc)}
                      className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-2 rounded-lg hover:opacity-75 cursor-pointer"
                      style={{ color: "var(--status-expense)" }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add / Edit Account Dialog */}
      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit Account" : "Add Financial Account"}
        subtitle="Balances update automatically as you record transactions and transfers."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${baseId}-name`} className="text-sm font-medium">
              Account Name <span aria-hidden="true">*</span>
            </label>
            <input
              id={`${baseId}-name`}
              type="text"
              required
              autoFocus
              placeholder={
                type === "pay_later"
                  ? "e.g. Amazon Pay Later, Flipkart Pay Later, Simpl"
                  : "e.g. HDFC Savings, Axis Magnus, Petty Cash"
              }
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${baseId}-type`} className="text-sm font-medium">
                Account Type
              </label>
              <select
                id={`${baseId}-type`}
                value={type}
                onChange={(e) => setType(e.target.value as AccountType)}
              >
                <option value="bank">Bank Account</option>
                <option value="upi_wallet">UPI &amp; Digital Wallet</option>
                <option value="cash">Cash Reserve</option>
                <option value="credit_card">Credit Card</option>
                <option value="pay_later">Pay Later / BNPL (Amazon, Flipkart)</option>
                <option value="investment">Investment &amp; FD</option>
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${baseId}-inst`} className="text-sm font-medium">
                {type === "pay_later" ? "Provider / Platform" : "Institution / Bank"}
              </label>
              <input
                id={`${baseId}-inst`}
                type="text"
                placeholder={
                  type === "pay_later"
                    ? "e.g. Amazon Pay, Flipkart, Simpl, LazyPay"
                    : "e.g. HDFC Bank, SBI, Zerodha"
                }
                value={institution}
                onChange={(e) => setInstitution(e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${baseId}-opening`} className="text-sm font-medium">
              Opening Balance (₹ INR) <span aria-hidden="true">*</span>
            </label>
            <input
              id={`${baseId}-opening`}
              type="text"
              inputMode="decimal"
              required
              className="font-num"
              placeholder="0"
              value={openingBalance}
              onChange={(e) => setOpeningBalance(e.target.value)}
            />
            <p className="text-xs" style={{ color: "var(--ink-muted)" }}>
              Tip: For a credit card or Pay Later account with an existing unpaid due, enter a
              negative number (e.g. <code>-2500</code>). Leave <code>0</code> if fully paid.
            </p>
          </div>

          {/* Credit Card / Pay Later Limit & Billing Cycle Fields */}
          {isCreditLikeAccount(type) && (
            <fieldset
              className="p-4 rounded-xl border space-y-3"
              style={{
                backgroundColor: "var(--bg-surface-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <legend className="text-xs font-semibold uppercase tracking-wider px-1" style={{ color: "var(--accent-gold)" }}>
                {type === "pay_later"
                  ? "Pay Later Limit & Billing Cycle"
                  : "Credit Card Limit & Billing Cycle"}
              </legend>
              <div className="grid sm:grid-cols-3 gap-3">
                <div className="flex flex-col gap-1">
                  <label htmlFor={`${baseId}-limit`} className="text-xs font-medium">
                    {type === "pay_later" ? "Pay Later Limit (₹)" : "Credit Limit (₹)"}
                  </label>
                  <input
                    id={`${baseId}-limit`}
                    type="text"
                    inputMode="decimal"
                    className="font-num"
                    placeholder={type === "pay_later" ? "20000" : "200000"}
                    value={creditLimit}
                    onChange={(e) => setCreditLimit(e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor={`${baseId}-stmt`} className="text-xs font-medium">
                    {type === "pay_later" ? "Bill Day (1–31)" : "Statement Day (1–31)"}
                  </label>
                  <input
                    id={`${baseId}-stmt`}
                    type="text"
                    inputMode="numeric"
                    className="font-num"
                    placeholder={type === "pay_later" ? "1" : "15"}
                    value={statementDay}
                    onChange={(e) => setStatementDay(e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor={`${baseId}-due`} className="text-xs font-medium">
                    Due Day (1–31)
                  </label>
                  <input
                    id={`${baseId}-due`}
                    type="text"
                    inputMode="numeric"
                    className="font-num"
                    placeholder="5"
                    value={dueDay}
                    onChange={(e) => setDueDay(e.target.value)}
                  />
                </div>
              </div>
            </fieldset>
          )}

          <fieldset>
            <legend className="text-sm font-medium mb-2">Card Accent Color</legend>
            <div className="flex flex-wrap gap-2.5">
              {ACCOUNT_SWATCHES.map((sw) => {
                const id = `${baseId}-sw-${sw.hex}`;
                const checked = color === sw.hex;
                return (
                  <div key={sw.hex}>
                    <input
                      id={id}
                      type="radio"
                      name="account_color"
                      value={sw.hex}
                      checked={checked}
                      onChange={() => setColor(sw.hex)}
                      className="visually-hidden"
                    />
                    <label
                      htmlFor={id}
                      title={sw.name}
                      className="flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-medium cursor-pointer"
                      style={{
                        borderColor: checked ? sw.hex : "var(--border-subtle)",
                        backgroundColor: checked ? "var(--bg-muted)" : "var(--bg-surface)",
                      }}
                    >
                      <span className="w-3.5 h-3.5 rounded-full" style={{ backgroundColor: sw.hex }} />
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
              {saving ? "Saving…" : editing ? "Save Account" : "Create Account"}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Delete Account Dialog */}
      <ModalDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title="Remove this account?"
        subtitle="Deleting an account also removes transactions directly tied to it."
        maxWidthClass="max-w-md"
      >
        {deleting && (
          <div>
            <p className="text-sm mb-5">
              Are you sure you want to remove <strong>{deleting.name}</strong>?
            </p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                autoFocus
                onClick={() => setDeleting(null)}
                className="px-4 min-h-[42px] rounded-xl text-sm font-semibold border cursor-pointer"
                style={{ borderColor: "var(--border-strong)" }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await deleteAccount(deleting.id);
                  setDeleting(null);
                }}
                className="px-4 min-h-[42px] rounded-xl text-sm font-semibold text-white cursor-pointer"
                style={{ backgroundColor: "var(--status-expense)" }}
              >
                Remove Account
              </button>
            </div>
          </div>
        )}
      </ModalDialog>

      <TransactionModal
        open={transferModalOpen}
        onClose={() => setTransferModalOpen(false)}
        defaultType="transfer"
        defaultAccountId={transferSourceId}
        defaultTransferToAccountId={transferDestId}
        defaultAmount={transferAmount}
        defaultMerchant={transferMerchant}
      />
    </AppShell>
  );
}

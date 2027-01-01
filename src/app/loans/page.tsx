"use client";

import React, { useId, useMemo, useState } from "react";
import {
  Building2,
  Calculator,
  CalendarClock,
  CheckCircle2,
  Handshake,
  Pencil,
  Percent,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ModalDialog } from "@/components/ModalDialog";
import { useFinance } from "@/context/FinanceContext";
import { formatINR, formatINRCompact, formatShortDate, getTodayISO } from "@/lib/format";
import {
  computeLoanSummary,
  computeMonthlyEmi,
  isFlexibleLoan,
  LOAN_TYPE_LABELS,
  simulateLoanPrepayment,
} from "@/lib/loans";
import type { Loan, LoanType } from "@/types/finance";

const LOAN_COLORS = [
  { name: "Forest Emerald", hex: "#0F4C3A" },
  { name: "Antique Gold", hex: "#B58931" },
  { name: "Slate Cobalt", hex: "#2E4F6E" },
  { name: "Burgundy", hex: "#7B3F3F" },
  { name: "Deep Pine", hex: "#1B6B54" },
  { name: "Plum Slate", hex: "#5F4670" },
];

export default function LoansPage() {
  const {
    accounts,
    loans,
    addLoan,
    updateLoan,
    deleteLoan,
    logLoanEmiPayment,
    recordLoanPrepayment,
    closeLoanFull,
  } = useFinance();
  const baseId = useId();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Loan | null>(null);
  const [deleting, setDeleting] = useState<Loan | null>(null);
  const [inspectLoanId, setInspectLoanId] = useState<string | null>(null);
  const [inspectTab, setInspectTab] = useState<"prepay" | "yearly" | "monthly">("prepay");
  const [simExtraAmount, setSimExtraAmount] = useState("100000");
  const [alsoLogExpense, setAlsoLogExpense] = useState(true);
  const [loggingId, setLoggingId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Loan form state
  const [name, setName] = useState("");
  const [lender, setLender] = useState("");
  const [loanType, setLoanType] = useState<LoanType>("home");
  const [repaymentStyle, setRepaymentStyle] = useState<"flexible" | "fixed">("flexible");
  const [principal, setPrincipal] = useState("");
  const [interestRate, setInterestRate] = useState("8.5");
  const [tenureMonths, setTenureMonths] = useState("120");
  const [startDate, setStartDate] = useState(getTodayISO());
  const [emiDay, setEmiDay] = useState("5");
  const [emisPaid, setEmisPaid] = useState("0");
  const [prepaymentsMade, setPrepaymentsMade] = useState("0");
  const [linkedAccountId, setLinkedAccountId] = useState("");
  const [color, setColor] = useState(LOAN_COLORS[0].hex);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isFriendsFamilyForm = loanType === "friends_family";
  const isFlexibleForm = isFriendsFamilyForm && repaymentStyle === "flexible";

  function handleLoanTypeChange(nextType: LoanType) {
    setLoanType(nextType);
    if (nextType === "friends_family") {
      setInterestRate("0");
      setRepaymentStyle("flexible");
      if (tenureMonths === "120" || tenureMonths === "1") {
        setTenureMonths("12");
      }
    } else if (loanType === "friends_family") {
      setInterestRate(nextType === "credit_emi" ? "0" : "8.5");
    }
  }

  const bankAccounts = useMemo(
    () => accounts.filter((a) => !a.is_archived && a.type !== "credit_card"),
    [accounts]
  );

  const summaries = useMemo(() => loans.map((l) => computeLoanSummary(l)), [loans]);

  const portfolio = useMemo(() => {
    const active = summaries.filter((s) => !s.isPaidOff);
    const activeEmiLoans = active.filter((s) => !s.isFlexible);
    const activeFlexibleLoans = active.filter((s) => s.isFlexible);
    const totalOriginal = summaries.reduce((acc, s) => acc + s.loan.principal_amount, 0);
    const totalRemaining = active.reduce((acc, s) => acc + s.remainingPrincipal, 0);
    const totalMonthlyEmi = active.reduce((acc, s) => acc + s.monthlyEmi, 0);
    const totalRemainingInterest = active.reduce((acc, s) => acc + s.remainingInterest, 0);
    const totalPrepaid = summaries.reduce((acc, s) => acc + s.loan.prepayments_made, 0);
    const repaidPct =
      totalOriginal > 0 ? Math.min(100, ((totalOriginal - totalRemaining) / totalOriginal) * 100) : 0;

    return {
      activeCount: active.length,
      activeEmiCount: activeEmiLoans.length,
      activeFlexibleCount: activeFlexibleLoans.length,
      closedCount: summaries.length - active.length,
      totalOriginal,
      totalRemaining,
      totalMonthlyEmi,
      totalRemainingInterest,
      totalPrepaid,
      repaidPct,
    };
  }, [summaries]);

  // Live preview EMI inside Add/Edit modal
  const livePreviewEmi = useMemo(() => {
    if (isFlexibleForm) return null;
    const p = Number(principal.replace(/,/g, "").trim());
    const r = isFriendsFamilyForm ? 0 : Number(interestRate.trim());
    const n = Number(tenureMonths.trim());
    if (!Number.isFinite(p) || p <= 0 || !Number.isFinite(n) || n <= 0 || !Number.isFinite(r) || r < 0) {
      return null;
    }
    const emi = computeMonthlyEmi(p, r, Math.round(n));
    const totalPay = emi * Math.round(n);
    const totalInt = Math.max(0, totalPay - p);
    return { emi, totalInt, totalPay };
  }, [isFlexibleForm, isFriendsFamilyForm, principal, interestRate, tenureMonths]);

  const liveFlexiblePreview = useMemo(() => {
    if (!isFlexibleForm) return null;
    const p = Number(principal.replace(/,/g, "").trim());
    const repaid = Number(prepaymentsMade.replace(/,/g, "").trim() || "0");
    if (!Number.isFinite(p) || p <= 0) return null;
    const cleanRepaid = Number.isFinite(repaid) && repaid > 0 ? Math.min(p, repaid) : 0;
    return {
      borrowed: p,
      repaid: cleanRepaid,
      remaining: Math.max(0, p - cleanRepaid),
    };
  }, [isFlexibleForm, principal, prepaymentsMade]);

  const inspectedSummary = useMemo(
    () => summaries.find((s) => s.loan.id === inspectLoanId) ?? null,
    [summaries, inspectLoanId]
  );

  const prepaymentSim = useMemo(() => {
    if (!inspectedSummary) return null;
    const extra = Number(simExtraAmount.replace(/,/g, "").trim());
    return simulateLoanPrepayment(
      inspectedSummary.loan,
      Number.isFinite(extra) && extra > 0 ? extra : 0
    );
  }, [inspectedSummary, simExtraAmount]);

  function openNew() {
    setEditing(null);
    setName("");
    setLender("");
    setLoanType("home");
    setRepaymentStyle("flexible");
    setPrincipal("");
    setInterestRate("8.5");
    setTenureMonths("120");
    setStartDate(getTodayISO());
    setEmiDay("5");
    setEmisPaid("0");
    setPrepaymentsMade("0");
    setLinkedAccountId(bankAccounts[0]?.id ?? "");
    setColor(LOAN_COLORS[0].hex);
    setNotes("");
    setError(null);
    setModalOpen(true);
  }

  function openEdit(loan: Loan) {
    setEditing(loan);
    setName(loan.name);
    setLender(loan.lender);
    setLoanType(loan.loan_type);
    setRepaymentStyle(isFlexibleLoan(loan) ? "flexible" : "fixed");
    setPrincipal(String(loan.principal_amount));
    setInterestRate(String(loan.interest_rate));
    setTenureMonths(String(loan.tenure_months));
    setStartDate(loan.start_date);
    setEmiDay(String(loan.emi_day));
    setEmisPaid(String(loan.emis_paid));
    setPrepaymentsMade(String(loan.prepayments_made));
    setLinkedAccountId(loan.linked_account_id ?? "");
    setColor(loan.color);
    setNotes(loan.notes || "");
    setError(null);
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const p = Number(principal.replace(/,/g, "").trim());
    const prepay = Number(prepaymentsMade.replace(/,/g, "").trim() || "0");

    if (!Number.isFinite(p) || p <= 0) {
      setError("Please enter a valid positive principal amount in INR.");
      return;
    }
    if (!Number.isFinite(prepay) || prepay < 0) {
      setError(
        isFlexibleForm ? "Amount repaid cannot be negative." : "Prepayments cannot be negative."
      );
      return;
    }

    let r = 0;
    let n = 1;
    let day = 1;
    let paid = 0;

    if (!isFlexibleForm) {
      r = isFriendsFamilyForm ? 0 : Number(interestRate.trim());
      n = Number(tenureMonths.trim());
      day = Number(emiDay.trim());
      paid = Number(emisPaid.trim() || "0");

      if (!Number.isFinite(r) || r < 0 || r > 100) {
        setError("Interest rate must be between 0% and 100% p.a.");
        return;
      }
      if (isFriendsFamilyForm) {
        if (!Number.isInteger(n) || n < 2 || n > 600) {
          setError("Fixed monthly split tenure must be between 2 and 600 months.");
          return;
        }
      } else if (!Number.isInteger(n) || n < 1 || n > 600) {
        setError("Tenure must be between 1 and 600 months.");
        return;
      }
      if (!Number.isInteger(day) || day < 1 || day > 31) {
        setError("EMI due day must be between 1 and 31.");
        return;
      }
      if (!Number.isInteger(paid) || paid < 0) {
        setError("EMIs paid must be 0 or greater.");
        return;
      }
    }

    setSaving(true);
    try {
      const cleanPrincipal = Math.round(p * 100) / 100;
      const cleanPrepay = Math.round(prepay * 100) / 100;
      const payload = {
        name: name.trim(),
        lender: lender.trim(),
        loan_type: loanType,
        principal_amount: cleanPrincipal,
        interest_rate: Math.round(r * 1000) / 1000,
        tenure_months: n,
        start_date: startDate,
        emi_day: day,
        emis_paid: paid,
        prepayments_made: cleanPrepay,
        linked_account_id: linkedAccountId || null,
        color,
        notes: notes.trim(),
        is_closed: editing ? editing.is_closed : isFlexibleForm && cleanPrepay >= cleanPrincipal,
      };
      if (editing) {
        await updateLoan(editing.id, payload);
      } else {
        await addLoan(payload);
      }
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save loan.");
    } finally {
      setSaving(false);
    }
  }

  async function handleLogEmi(loan: Loan, emiAmt: number) {
    setLoggingId(loan.id);
    try {
      await logLoanEmiPayment(loan);
      setToast(`Logged EMI #${loan.emis_paid + 1} (${formatINR(emiAmt)}) for ${loan.name}.`);
      setTimeout(() => setToast(null), 4000);
    } finally {
      setLoggingId(null);
    }
  }

  async function handleApplyPrepayment() {
    if (!inspectedSummary || !prepaymentSim || prepaymentSim.extraAmount <= 0) return;
    await recordLoanPrepayment(inspectedSummary.loan, prepaymentSim.extraAmount, alsoLogExpense);
    setToast(
      inspectedSummary.isFlexible
        ? `Recorded ${formatINR(prepaymentSim.extraAmount)} repayment toward ${inspectedSummary.loan.name}!`
        : `Recorded ${formatINR(prepaymentSim.extraAmount)} prepayment toward ${inspectedSummary.loan.name}!`
    );
    setTimeout(() => setToast(null), 4500);
    setInspectLoanId(null);
  }

  async function handleFullClosure() {
    if (!inspectedSummary || inspectedSummary.isPaidOff) return;
    await closeLoanFull(
      inspectedSummary.loan,
      inspectedSummary.remainingPrincipal,
      alsoLogExpense
    );
    setToast(
      inspectedSummary.isFlexible || inspectedSummary.remainingInterest <= 0
        ? `Settled ${inspectedSummary.loan.name} in full (${formatINR(inspectedSummary.remainingPrincipal)})!`
        : `Closed ${inspectedSummary.loan.name} in full (${formatINR(inspectedSummary.remainingPrincipal)}) — saved ${formatINR(inspectedSummary.remainingInterest)} in future interest!`
    );
    setTimeout(() => setToast(null), 5000);
    setInspectLoanId(null);
  }

  return (
    <AppShell>
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <p
            className="text-xs font-semibold uppercase tracking-[0.18em]"
            style={{ color: "var(--accent-gold)" }}
          >
            Debt &amp; Amortization Tracker
          </p>
          <h1 className="font-editorial text-3xl font-semibold mt-1">Loans &amp; EMIs</h1>
          <p className="text-sm mt-1" style={{ color: "var(--ink-secondary)" }}>
            Track principal, interest rates, reducing-balance schedules, and prepayment savings —
            kept separate from your liquid Net Worth.
          </p>
        </div>

        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-1.5 px-4 min-h-[42px] rounded-xl text-sm font-semibold text-white cursor-pointer self-start sm:self-auto"
          style={{ backgroundColor: "var(--brand-emerald)" }}
        >
          <Plus className="w-4 h-4" />
          Add Loan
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

      {/* Standalone Debt Summary KPIs */}
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-7">
        <div
          className="rounded-2xl p-5 text-white bg-ledger-grid"
          style={{ backgroundColor: "#0F4C3A" }}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase tracking-[0.14em] text-[#B7D3C7]">
              Remaining Principal
            </span>
            <Building2 className="w-4 h-4 text-[#E3BC6B]" />
          </div>
          <p className="font-num text-2xl sm:text-3xl font-semibold mt-2.5">
            {formatINR(portfolio.totalRemaining)}
          </p>
          <p className="text-xs text-[#C6DDD3] mt-2">
            {portfolio.repaidPct.toFixed(1)}% repaid of {formatINRCompact(portfolio.totalOriginal)}
          </p>
        </div>

        <div className="ledger-card p-5">
          <p className="text-xs uppercase tracking-wider font-semibold" style={{ color: "var(--ink-muted)" }}>
            Total Monthly EMIs
          </p>
          <p className="font-num text-2xl sm:text-3xl font-semibold mt-2.5" style={{ color: "var(--status-expense)" }}>
            {formatINR(portfolio.totalMonthlyEmi)}
          </p>
          <p className="text-xs mt-2" style={{ color: "var(--ink-muted)" }}>
            Across {portfolio.activeEmiCount} EMI loan{portfolio.activeEmiCount === 1 ? "" : "s"}
            {portfolio.activeFlexibleCount > 0
              ? ` · ${portfolio.activeFlexibleCount} flexible`
              : ""}
          </p>
        </div>

        <div className="ledger-card p-5">
          <p className="text-xs uppercase tracking-wider font-semibold" style={{ color: "var(--ink-muted)" }}>
            Interest Remaining
          </p>
          <p className="font-num text-2xl sm:text-3xl font-semibold mt-2.5" style={{ color: "var(--accent-gold)" }}>
            {formatINR(portfolio.totalRemainingInterest)}
          </p>
          <p className="text-xs mt-2" style={{ color: "var(--ink-muted)" }}>
            Use Prepay Simulator to cut this
          </p>
        </div>

        <div className="ledger-card p-5">
          <p className="text-xs uppercase tracking-wider font-semibold" style={{ color: "var(--ink-muted)" }}>
            Total Prepaid
          </p>
          <p className="font-num text-2xl sm:text-3xl font-semibold mt-2.5" style={{ color: "var(--status-income)" }}>
            {formatINR(portfolio.totalPrepaid)}
          </p>
          <p className="text-xs mt-2" style={{ color: "var(--ink-muted)" }}>
            {portfolio.closedCount} loan{portfolio.closedCount === 1 ? "" : "s"} fully closed
          </p>
        </div>
      </div>

      {/* Loans Grid */}
      {summaries.length === 0 ? (
        <div className="ledger-card p-12 text-center">
          <Building2 className="w-8 h-8 mx-auto mb-3" style={{ color: "var(--ink-muted)" }} />
          <h2 className="font-editorial text-2xl font-semibold">No loans tracked yet</h2>
          <p className="text-sm mt-1.5 max-w-md mx-auto" style={{ color: "var(--ink-secondary)" }}>
            Add Home, Car, Education, Personal, 0% Card EMI, or interest-free Friends &amp; Family
            loans to track repayments, amortization schedules, and payoff progress.
          </p>
          <button
            type="button"
            onClick={openNew}
            className="mt-5 inline-flex items-center gap-1.5 px-5 min-h-[42px] rounded-xl text-sm font-semibold text-white cursor-pointer"
            style={{ backgroundColor: "var(--brand-emerald)" }}
          >
            <Plus className="w-4 h-4" />
            Add First Loan
          </button>
        </div>
      ) : (
        <div className="grid lg:grid-cols-2 gap-5">
          {summaries.map((s) => (
            <div key={s.loan.id} className="ledger-card overflow-hidden flex flex-col">
              {/* Top Header Ribbon */}
              <div
                className="p-5 text-white flex items-start justify-between gap-4"
                style={{ backgroundColor: s.loan.color }}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] uppercase tracking-[0.14em] px-2.5 py-0.5 rounded-full bg-white/15">
                      {LOAN_TYPE_LABELS[s.loan.loan_type]}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-num font-semibold px-2.5 py-0.5 rounded-full bg-black/20 text-[#F4D992]">
                      {s.loan.loan_type === "friends_family" && s.loan.interest_rate === 0 ? (
                        <>
                          <Handshake className="w-3 h-3" />
                          0% Interest-Free
                        </>
                      ) : (
                        <>
                          <Percent className="w-3 h-3" />
                          {s.loan.interest_rate}% p.a.
                        </>
                      )}
                    </span>
                  </div>
                  <h2 className="font-editorial text-2xl font-semibold mt-2 truncate">
                    {s.loan.name}
                  </h2>
                  <p className="text-xs text-white/80 mt-0.5">
                    {s.isFlexible
                      ? `${s.loan.lender || "Friend / Family"} · Flexible repayment (no fixed EMI)`
                      : s.loan.loan_type === "friends_family"
                      ? `${s.loan.lender || "Friend / Family"} · ${s.loan.tenure_months} mo 0% split`
                      : `${s.loan.lender || "Lender"} · ${s.loan.tenure_months} mo tenure (${(
                          s.loan.tenure_months / 12
                        ).toFixed(1)} yrs)`}
                  </p>
                </div>

                {s.isPaidOff ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-1 rounded-full bg-emerald-400/20 text-emerald-100 shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Paid Off
                  </span>
                ) : s.isFlexible ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-white/15 text-white shrink-0">
                    <Handshake className="w-3.5 h-3.5 text-[#F4D992]" />
                    Flexible
                  </span>
                ) : s.nextEmiDateISO && s.daysUntilEmi !== null ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-white/15 text-white shrink-0">
                    <CalendarClock className="w-3.5 h-3.5 text-[#F4D992]" />
                    {s.daysUntilEmi === 0 ? "EMI Today" : `EMI in ${s.daysUntilEmi}d`}
                  </span>
                ) : null}
              </div>

              <div className="p-5 flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <div>
                      <p className="text-xs uppercase tracking-wider font-semibold" style={{ color: "var(--ink-muted)" }}>
                        Remaining Principal
                      </p>
                      <p className="font-num text-3xl font-semibold mt-1">
                        {formatINR(s.remainingPrincipal)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs uppercase tracking-wider font-semibold" style={{ color: "var(--ink-muted)" }}>
                        {s.isFlexible ? "Repayment" : "Monthly EMI"}
                      </p>
                      <p
                        className="font-num text-xl font-semibold mt-1"
                        style={{
                          color: s.isFlexible ? "var(--brand-emerald)" : "var(--status-expense)",
                        }}
                      >
                        {s.isFlexible ? "Flexible" : formatINR(s.monthlyEmi)}
                      </p>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="mt-4">
                    <div className="flex justify-between text-xs mb-1.5" style={{ color: "var(--ink-secondary)" }}>
                      {s.isFlexible ? (
                        <>
                          <span>
                            <strong className="font-num">{s.payoffProgressPct.toFixed(1)}%</strong>{" "}
                            repaid ({formatINRCompact(s.principalPaid)} of{" "}
                            {formatINRCompact(s.loan.principal_amount)})
                          </span>
                          <span className="font-num">
                            {s.isPaidOff ? "Settled" : "Pay anytime"}
                          </span>
                        </>
                      ) : (
                        <>
                          <span>
                            <strong className="font-num">{s.payoffProgressPct.toFixed(1)}%</strong>{" "}
                            principal cleared ({s.loan.emis_paid} EMIs paid)
                          </span>
                          <span className="font-num">
                            {s.remainingMonths > 0 ? `${s.remainingMonths} EMIs left` : "Complete"}
                          </span>
                        </>
                      )}
                    </div>
                    <div className="h-2.5 rounded-full overflow-hidden" style={{ backgroundColor: "var(--bg-muted)" }}>
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${s.payoffProgressPct}%`,
                          backgroundColor: s.loan.color,
                        }}
                      />
                    </div>
                  </div>

                  {/* Breakdown Grid */}
                  <div
                    className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4 pt-4 border-t text-xs"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    {s.isFlexible ? (
                      <>
                        <div>
                          <p style={{ color: "var(--ink-muted)" }}>Borrowed</p>
                          <p className="font-num font-semibold mt-0.5">
                            {formatINRCompact(s.loan.principal_amount)}
                          </p>
                        </div>
                        <div>
                          <p style={{ color: "var(--ink-muted)" }}>Repaid</p>
                          <p className="font-num font-semibold mt-0.5" style={{ color: "var(--status-income)" }}>
                            {formatINRCompact(s.principalPaid)}
                          </p>
                        </div>
                        <div>
                          <p style={{ color: "var(--ink-muted)" }}>Interest</p>
                          <p className="font-num font-semibold mt-0.5" style={{ color: "var(--status-income)" }}>
                            ₹0 (0%)
                          </p>
                        </div>
                        <div>
                          <p style={{ color: "var(--ink-muted)" }}>Borrowed On</p>
                          <p className="font-num font-semibold mt-0.5">
                            {formatShortDate(s.loan.start_date)}
                          </p>
                        </div>
                      </>
                    ) : (
                      <>
                        <div>
                          <p style={{ color: "var(--ink-muted)" }}>Principal Paid</p>
                          <p className="font-num font-semibold mt-0.5" style={{ color: "var(--status-income)" }}>
                            {formatINRCompact(s.principalPaid)}
                          </p>
                        </div>
                        <div>
                          <p style={{ color: "var(--ink-muted)" }}>Interest Paid</p>
                          <p className="font-num font-semibold mt-0.5">
                            {formatINRCompact(s.interestPaid)}
                          </p>
                        </div>
                        <div>
                          <p style={{ color: "var(--ink-muted)" }}>Interest Left</p>
                          <p className="font-num font-semibold mt-0.5" style={{ color: "var(--accent-gold)" }}>
                            {formatINRCompact(s.remainingInterest)}
                          </p>
                        </div>
                        <div>
                          <p style={{ color: "var(--ink-muted)" }}>Est. Payoff</p>
                          <p className="font-num font-semibold mt-0.5">
                            {s.estimatedPayoffDateISO
                              ? formatShortDate(s.estimatedPayoffDateISO).slice(3)
                              : "Closed"}
                          </p>
                        </div>
                      </>
                    )}
                  </div>

                  {s.loan.notes && (
                    <p className="text-xs mt-3 italic" style={{ color: "var(--ink-muted)" }}>
                      {s.loan.notes}
                    </p>
                  )}
                </div>

                {/* Actions */}
                <div
                  className="flex flex-wrap items-center justify-between gap-2 mt-5 pt-4 border-t"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    {s.isFlexible ? (
                      !s.isPaidOff && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setInspectLoanId(s.loan.id);
                              setInspectTab("prepay");
                              setSimExtraAmount(
                                String(Math.min(5000, Math.round(s.remainingPrincipal)))
                              );
                            }}
                            className="px-3.5 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
                            style={{ backgroundColor: "var(--brand-emerald)" }}
                          >
                            Record Repayment
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setInspectLoanId(s.loan.id);
                              setInspectTab("prepay");
                              setSimExtraAmount(String(s.remainingPrincipal));
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer"
                            style={{
                              borderColor: "var(--accent-gold)",
                              backgroundColor: "var(--accent-gold-soft)",
                              color: "var(--ink-primary)",
                            }}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" style={{ color: "var(--accent-gold)" }} />
                            Full Settlement
                          </button>
                        </>
                      )
                    ) : (
                      <>
                        {!s.isPaidOff && (
                          <button
                            type="button"
                            disabled={loggingId === s.loan.id}
                            onClick={() => handleLogEmi(s.loan, s.monthlyEmi)}
                            className="px-3.5 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer disabled:opacity-60"
                            style={{ backgroundColor: "var(--brand-emerald)" }}
                          >
                            {loggingId === s.loan.id ? "Logging…" : "Log Monthly EMI"}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setInspectLoanId(s.loan.id);
                            setInspectTab("prepay");
                            setSimExtraAmount("100000");
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer"
                          style={{
                            borderColor: "var(--border-strong)",
                            backgroundColor: "var(--bg-surface-elevated)",
                          }}
                        >
                          <Calculator className="w-3.5 h-3.5" style={{ color: "var(--accent-gold)" }} />
                          Schedule &amp; Prepay
                        </button>
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(s.loan)}
                      aria-label={`Edit ${s.loan.name}`}
                      className="p-2 rounded-lg hover:opacity-75 cursor-pointer"
                      style={{ color: "var(--ink-secondary)" }}
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleting(s.loan)}
                      aria-label={`Delete ${s.loan.name}`}
                      className="p-2 rounded-lg hover:opacity-75 cursor-pointer"
                      style={{ color: "var(--status-expense)" }}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Loan Modal */}
      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit Loan Details" : "Add Loan or EMI"}
        subtitle={
          isFriendsFamilyForm
            ? "Track money borrowed from friends or family at 0% interest — repay flexibly anytime or split monthly."
            : "Reducing-balance EMI, payoff timeline, and amortization schedule are calculated automatically."
        }
        maxWidthClass="!w-[min(95vw,660px)]"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${baseId}-lname`} className="text-sm font-medium">
                {isFriendsFamilyForm ? "Loan Title" : "Loan Name"} <span aria-hidden="true">*</span>
              </label>
              <input
                id={`${baseId}-lname`}
                type="text"
                required
                autoFocus
                placeholder={
                  isFriendsFamilyForm
                    ? "e.g. Borrowed from Rahul, Family Emergency"
                    : "e.g. HDFC Home Loan, Car Loan"
                }
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${baseId}-lender`} className="text-sm font-medium">
                {isFriendsFamilyForm ? "Person's Name (Friend / Family)" : "Bank / Lender"}
              </label>
              <input
                id={`${baseId}-lender`}
                type="text"
                placeholder={
                  isFriendsFamilyForm
                    ? "e.g. Rahul, Mom, Sister"
                    : "e.g. HDFC Bank, SBI, Axis"
                }
                value={lender}
                onChange={(e) => setLender(e.target.value)}
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${baseId}-ltype`} className="text-sm font-medium">
                Loan Type
              </label>
              <select
                id={`${baseId}-ltype`}
                value={loanType}
                onChange={(e) => handleLoanTypeChange(e.target.value as LoanType)}
              >
                {Object.entries(LOAN_TYPE_LABELS).map(([val, label]) => (
                  <option key={val} value={val}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${baseId}-prin`} className="text-sm font-medium">
                {isFriendsFamilyForm ? "Amount Borrowed (₹)" : "Principal (₹)"}{" "}
                <span aria-hidden="true">*</span>
              </label>
              <input
                id={`${baseId}-prin`}
                type="text"
                inputMode="decimal"
                required
                className="font-num font-semibold"
                placeholder={isFriendsFamilyForm ? "50000" : "4500000"}
                value={principal}
                onChange={(e) => setPrincipal(e.target.value)}
              />
            </div>

            {isFriendsFamilyForm ? (
              <div className="flex flex-col gap-1.5">
                <span className="text-sm font-medium">Interest Rate</span>
                <div
                  className="min-h-[42px] px-3 rounded-xl border flex items-center gap-1.5 text-xs font-semibold"
                  style={{
                    backgroundColor: "var(--brand-emerald-soft)",
                    borderColor: "var(--brand-emerald)",
                    color: "var(--brand-emerald)",
                  }}
                >
                  <Handshake className="w-3.5 h-3.5 shrink-0" />
                  0% Interest-Free
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-1.5">
                <label htmlFor={`${baseId}-rate`} className="text-sm font-medium">
                  Interest (% p.a.) <span aria-hidden="true">*</span>
                </label>
                <input
                  id={`${baseId}-rate`}
                  type="text"
                  inputMode="decimal"
                  required
                  className="font-num"
                  placeholder="8.55"
                  value={interestRate}
                  onChange={(e) => setInterestRate(e.target.value)}
                />
              </div>
            )}
          </div>

          {/* Friends & Family Repayment Style Toggle */}
          {isFriendsFamilyForm && (
            <fieldset>
              <legend className="text-sm font-medium mb-2">Repayment Schedule</legend>
              <div className="grid sm:grid-cols-2 gap-2.5">
                {(
                  [
                    {
                      value: "flexible",
                      title: "Flexible (Pay anytime)",
                      desc: "No fixed monthly EMI — pay back in parts or full whenever ready.",
                    },
                    {
                      value: "fixed",
                      title: "Fixed Monthly Split (0%)",
                      desc: "Split into equal monthly installments with zero interest.",
                    },
                  ] as const
                ).map((opt) => {
                  const id = `${baseId}-rstyle-${opt.value}`;
                  const checked = repaymentStyle === opt.value;
                  return (
                    <div key={opt.value}>
                      <input
                        id={id}
                        type="radio"
                        name="ff_repayment_style"
                        value={opt.value}
                        checked={checked}
                        onChange={() => setRepaymentStyle(opt.value)}
                        className="visually-hidden"
                      />
                      <label
                        htmlFor={id}
                        className="block p-3 rounded-xl border cursor-pointer transition-all"
                        style={{
                          backgroundColor: checked
                            ? "var(--brand-emerald-soft)"
                            : "var(--bg-surface-elevated)",
                          borderColor: checked ? "var(--brand-emerald)" : "var(--border-subtle)",
                        }}
                      >
                        <span
                          className="block text-xs font-semibold"
                          style={{
                            color: checked ? "var(--brand-emerald)" : "var(--ink-primary)",
                          }}
                        >
                          {opt.title}
                        </span>
                        <span
                          className="block text-[11px] mt-0.5 leading-snug"
                          style={{ color: "var(--ink-secondary)" }}
                        >
                          {opt.desc}
                        </span>
                      </label>
                    </div>
                  );
                })}
              </div>
            </fieldset>
          )}

          {isFlexibleForm ? (
            <>
              <div className="grid sm:grid-cols-3 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor={`${baseId}-start`} className="text-sm font-medium">
                    Borrowed Date <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id={`${baseId}-start`}
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor={`${baseId}-prepaid`} className="text-sm font-medium">
                    Already Repaid (₹)
                  </label>
                  <input
                    id={`${baseId}-prepaid`}
                    type="text"
                    inputMode="decimal"
                    className="font-num"
                    placeholder="0"
                    value={prepaymentsMade}
                    onChange={(e) => setPrepaymentsMade(e.target.value)}
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor={`${baseId}-acc`} className="text-sm font-medium">
                    Repayment Account
                  </label>
                  <select
                    id={`${baseId}-acc`}
                    value={linkedAccountId}
                    onChange={(e) => setLinkedAccountId(e.target.value)}
                  >
                    <option value="">None linked</option>
                    {bankAccounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {liveFlexiblePreview && (
                <div
                  className="rounded-xl p-3.5 border grid grid-cols-3 gap-3 text-xs"
                  style={{
                    backgroundColor: "var(--brand-emerald-soft)",
                    borderColor: "var(--brand-emerald)",
                  }}
                >
                  <div>
                    <p style={{ color: "var(--ink-secondary)" }}>Repayment Mode</p>
                    <p
                      className="text-sm font-bold mt-1"
                      style={{ color: "var(--brand-emerald)" }}
                    >
                      Flexible · 0%
                    </p>
                  </div>
                  <div>
                    <p style={{ color: "var(--ink-secondary)" }}>Remaining Balance</p>
                    <p className="font-num text-sm font-semibold mt-1">
                      {formatINR(liveFlexiblePreview.remaining)}
                    </p>
                  </div>
                  <div>
                    <p style={{ color: "var(--ink-secondary)" }}>Total Interest</p>
                    <p className="font-num text-sm font-semibold mt-1">₹0</p>
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              <div className="grid sm:grid-cols-3 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor={`${baseId}-ten`} className="text-sm font-medium">
                    Tenure (Months) <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id={`${baseId}-ten`}
                    type="text"
                    inputMode="numeric"
                    required
                    className="font-num"
                    placeholder={isFriendsFamilyForm ? "12" : "240"}
                    value={tenureMonths}
                    onChange={(e) => setTenureMonths(e.target.value)}
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor={`${baseId}-start`} className="text-sm font-medium">
                    Start Date <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id={`${baseId}-start`}
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor={`${baseId}-emiday`} className="text-sm font-medium">
                    {isFriendsFamilyForm ? "Monthly Pay Day (1–31)" : "EMI Day (1–31)"}
                  </label>
                  <input
                    id={`${baseId}-emiday`}
                    type="text"
                    inputMode="numeric"
                    className="font-num"
                    placeholder="5"
                    value={emiDay}
                    onChange={(e) => setEmiDay(e.target.value)}
                  />
                </div>
              </div>

              {/* Live EMI Calculation Preview */}
              {livePreviewEmi && (
                <div
                  className="rounded-xl p-3.5 border grid grid-cols-3 gap-3 text-xs"
                  style={{
                    backgroundColor: "var(--brand-emerald-soft)",
                    borderColor: "var(--brand-emerald)",
                  }}
                >
                  <div>
                    <p style={{ color: "var(--ink-secondary)" }}>
                      {isFriendsFamilyForm ? "Monthly Split" : "Calculated EMI"}
                    </p>
                    <p
                      className="font-num text-base font-bold mt-0.5"
                      style={{ color: "var(--brand-emerald)" }}
                    >
                      {formatINR(livePreviewEmi.emi)}/mo
                    </p>
                  </div>
                  <div>
                    <p style={{ color: "var(--ink-secondary)" }}>Total Interest</p>
                    <p className="font-num text-sm font-semibold mt-1">
                      {formatINRCompact(livePreviewEmi.totalInt)}
                    </p>
                  </div>
                  <div>
                    <p style={{ color: "var(--ink-secondary)" }}>Total Payable</p>
                    <p className="font-num text-sm font-semibold mt-1">
                      {formatINRCompact(livePreviewEmi.totalPay)}
                    </p>
                  </div>
                </div>
              )}

              <div className="grid sm:grid-cols-3 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor={`${baseId}-paid`} className="text-sm font-medium">
                    {isFriendsFamilyForm ? "Installments Paid" : "EMIs Already Paid"}
                  </label>
                  <input
                    id={`${baseId}-paid`}
                    type="text"
                    inputMode="numeric"
                    className="font-num"
                    value={emisPaid}
                    onChange={(e) => setEmisPaid(e.target.value)}
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor={`${baseId}-prepaid`} className="text-sm font-medium">
                    {isFriendsFamilyForm ? "Extra Repaid (₹)" : "Prepayments Made (₹)"}
                  </label>
                  <input
                    id={`${baseId}-prepaid`}
                    type="text"
                    inputMode="decimal"
                    className="font-num"
                    value={prepaymentsMade}
                    onChange={(e) => setPrepaymentsMade(e.target.value)}
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor={`${baseId}-acc`} className="text-sm font-medium">
                    {isFriendsFamilyForm ? "Repayment Account" : "EMI Debit Account"}
                  </label>
                  <select
                    id={`${baseId}-acc`}
                    value={linkedAccountId}
                    onChange={(e) => setLinkedAccountId(e.target.value)}
                  >
                    <option value="">None linked</option>
                    {bankAccounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </>
          )}

          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${baseId}-notes`} className="text-sm font-medium">
              Notes
            </label>
            <input
              id={`${baseId}-notes`}
              type="text"
              placeholder={
                isFriendsFamilyForm
                  ? "Reason, informal payback timeline, or UPI details"
                  : "Loan account #, floating rate terms, foreclosure rules"
              }
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <fieldset>
            <legend className="text-sm font-medium mb-2">Card Accent</legend>
            <div className="flex flex-wrap gap-2">
              {LOAN_COLORS.map((sw) => {
                const id = `${baseId}-lc-${sw.hex}`;
                const checked = color === sw.hex;
                return (
                  <div key={sw.hex}>
                    <input
                      id={id}
                      type="radio"
                      name="loan_color"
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
              {saving ? "Saving…" : editing ? "Save Loan" : "Add Loan"}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Schedule & Prepayment Simulator / Flexible Repayment Modal */}
      <ModalDialog
        open={Boolean(inspectedSummary)}
        onClose={() => setInspectLoanId(null)}
        title={inspectedSummary ? `${inspectedSummary.loan.name}` : "Loan Schedule"}
        subtitle={
          inspectedSummary
            ? inspectedSummary.isFlexible
              ? `${inspectedSummary.loan.lender || "Friend / Family"} · 0% Interest-Free · Flexible repayment`
              : `${inspectedSummary.loan.lender || "Loan"} · ${inspectedSummary.loan.interest_rate}% p.a. · EMI ${formatINR(inspectedSummary.monthlyEmi)}/mo`
            : undefined
        }
        maxWidthClass={inspectedSummary?.isFlexible ? "!w-[min(95vw,600px)]" : "!w-[min(96vw,840px)]"}
      >
        {inspectedSummary && inspectedSummary.isFlexible ? (
          <div className="space-y-5">
            <div className="grid grid-cols-3 gap-3">
              <div
                className="rounded-xl p-3.5 border"
                style={{
                  backgroundColor: "var(--bg-surface-elevated)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--ink-muted)" }}>
                  Borrowed
                </p>
                <p className="font-num text-lg font-bold mt-1">
                  {formatINR(inspectedSummary.loan.principal_amount)}
                </p>
              </div>
              <div
                className="rounded-xl p-3.5 border"
                style={{
                  backgroundColor: "var(--status-income-soft)",
                  borderColor: "var(--status-income)",
                }}
              >
                <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--status-income)" }}>
                  Already Repaid
                </p>
                <p className="font-num text-lg font-bold mt-1" style={{ color: "var(--status-income)" }}>
                  {formatINR(inspectedSummary.principalPaid)}
                </p>
              </div>
              <div
                className="rounded-xl p-3.5 border"
                style={{
                  backgroundColor: "var(--accent-gold-soft)",
                  borderColor: "var(--accent-gold)",
                }}
              >
                <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--accent-gold)" }}>
                  Remaining
                </p>
                <p className="font-num text-lg font-bold mt-1" style={{ color: "var(--accent-gold)" }}>
                  {formatINR(inspectedSummary.remainingPrincipal)}
                </p>
              </div>
            </div>

            {!inspectedSummary.isPaidOff && prepaymentSim && (
              <>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor={`${baseId}-sim`} className="text-sm font-medium">
                    How much are you repaying today? (₹ INR)
                  </label>
                  <input
                    id={`${baseId}-sim`}
                    type="text"
                    inputMode="decimal"
                    className="font-num text-lg font-semibold"
                    value={simExtraAmount}
                    onChange={(e) => setSimExtraAmount(e.target.value)}
                  />
                  <div className="flex flex-wrap gap-2 mt-1">
                    {[1000, 5000, 10000, 25000]
                      .filter((amt) => amt < inspectedSummary.remainingPrincipal)
                      .map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setSimExtraAmount(String(amt))}
                          className="px-3 py-1 rounded-lg border text-xs font-num font-semibold cursor-pointer"
                          style={{
                            borderColor: "var(--border-subtle)",
                            backgroundColor: "var(--bg-surface-elevated)",
                          }}
                        >
                          {formatINRCompact(amt)}
                        </button>
                      ))}
                    <button
                      type="button"
                      onClick={() => setSimExtraAmount(String(inspectedSummary.remainingPrincipal))}
                      className="px-3 py-1 rounded-lg border text-xs font-num font-semibold cursor-pointer"
                      style={{
                        borderColor: "var(--brand-emerald)",
                        backgroundColor: "var(--brand-emerald-soft)",
                        color: "var(--brand-emerald)",
                      }}
                    >
                      Full ({formatINRCompact(inspectedSummary.remainingPrincipal)})
                    </button>
                  </div>
                </div>

                {prepaymentSim.extraAmount > 0 && (
                  <div
                    className="rounded-xl px-4 py-3 border flex items-center justify-between text-xs"
                    style={{
                      backgroundColor: "var(--bg-surface-elevated)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <span style={{ color: "var(--ink-secondary)" }}>Remaining Balance After Repayment</span>
                    <span className="font-num font-bold">
                      {formatINR(inspectedSummary.remainingPrincipal)} →{" "}
                      <span style={{ color: "var(--status-income)" }}>
                        {Math.max(0, inspectedSummary.remainingPrincipal - prepaymentSim.extraAmount) <= 0.5
                          ? "₹0 (Settled!)"
                          : formatINR(
                              Math.max(
                                0,
                                inspectedSummary.remainingPrincipal - prepaymentSim.extraAmount
                              )
                            )}
                      </span>
                    </span>
                  </div>
                )}

                <div
                  className="pt-4 border-t flex flex-col gap-3"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <div className="flex items-center gap-2">
                    <input
                      id={`${baseId}-logexp`}
                      type="checkbox"
                      checked={alsoLogExpense}
                      onChange={(e) => setAlsoLogExpense(e.target.checked)}
                      className="w-4 h-4 min-h-0 cursor-pointer"
                    />
                    <label htmlFor={`${baseId}-logexp`} className="text-xs cursor-pointer">
                      Also record{" "}
                      {prepaymentSim.extraAmount > 0
                        ? formatINR(prepaymentSim.extraAmount)
                        : "repayment"}{" "}
                      as an expense under Loans &amp; EMIs from linked account
                    </label>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={prepaymentSim.extraAmount <= 0}
                      onClick={handleApplyPrepayment}
                      className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[40px] rounded-xl text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                      style={{ backgroundColor: "var(--brand-emerald)" }}
                    >
                      Record Repayment
                    </button>
                    <button
                      type="button"
                      onClick={handleFullClosure}
                      className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[40px] rounded-xl text-xs font-semibold border cursor-pointer"
                      style={{
                        borderColor: "var(--accent-gold)",
                        backgroundColor: "var(--accent-gold-soft)",
                        color: "var(--ink-primary)",
                      }}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" style={{ color: "var(--accent-gold)" }} />
                      Full Settlement ({formatINRCompact(inspectedSummary.remainingPrincipal)})
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        ) : inspectedSummary ? (
          <div className="space-y-5">
            {/* Tabs */}
            <div
              className="grid grid-cols-3 p-1 rounded-xl"
              style={{ backgroundColor: "var(--bg-muted)" }}
              role="tablist"
            >
              {(
                [
                  { id: "prepay", label: "Prepayment Simulator" },
                  { id: "yearly", label: "Yearly Schedule" },
                  { id: "monthly", label: "Monthly Schedule" },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={inspectTab === t.id}
                  onClick={() => setInspectTab(t.id)}
                  className="py-2 text-xs sm:text-sm font-semibold rounded-lg transition-all cursor-pointer"
                  style={{
                    backgroundColor: inspectTab === t.id ? "var(--bg-surface)" : "transparent",
                    color: inspectTab === t.id ? "var(--ink-primary)" : "var(--ink-secondary)",
                    boxShadow: inspectTab === t.id ? "var(--shadow-card)" : "none",
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {inspectTab === "prepay" && prepaymentSim && (
              <div className="space-y-4">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor={`${baseId}-sim`} className="text-sm font-medium">
                    What if you make a lump-sum prepayment today? (₹ INR)
                  </label>
                  <input
                    id={`${baseId}-sim`}
                    type="text"
                    inputMode="decimal"
                    className="font-num text-lg font-semibold"
                    value={simExtraAmount}
                    onChange={(e) => setSimExtraAmount(e.target.value)}
                  />
                  <div className="flex flex-wrap gap-2 mt-1">
                    {[50000, 100000, 250000, 500000].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setSimExtraAmount(String(amt))}
                        className="px-3 py-1 rounded-lg border text-xs font-num font-semibold cursor-pointer"
                        style={{
                          borderColor: "var(--border-subtle)",
                          backgroundColor: "var(--bg-surface-elevated)",
                        }}
                      >
                        +{formatINRCompact(amt)}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid sm:grid-cols-3 gap-3">
                  <div
                    className="rounded-xl p-4 border"
                    style={{
                      backgroundColor: "var(--status-income-soft)",
                      borderColor: "var(--status-income)",
                    }}
                  >
                    <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--status-income)" }}>
                      Interest Saved
                    </p>
                    <p className="font-num text-2xl font-bold mt-1" style={{ color: "var(--status-income)" }}>
                      {formatINR(prepaymentSim.interestSaved)}
                    </p>
                  </div>

                  <div
                    className="rounded-xl p-4 border"
                    style={{
                      backgroundColor: "var(--accent-gold-soft)",
                      borderColor: "var(--accent-gold)",
                    }}
                  >
                    <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--accent-gold)" }}>
                      Tenure Reduced
                    </p>
                    <p className="font-num text-2xl font-bold mt-1" style={{ color: "var(--accent-gold)" }}>
                      {prepaymentSim.monthsSaved} months
                    </p>
                  </div>

                  <div
                    className="rounded-xl p-4 border"
                    style={{
                      backgroundColor: "var(--bg-surface-elevated)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--ink-muted)" }}>
                      New Payoff Date
                    </p>
                    <p className="font-num text-xl font-bold mt-1.5">
                      {prepaymentSim.newPayoffDateISO
                        ? formatShortDate(prepaymentSim.newPayoffDateISO).slice(3)
                        : "Paid Off!"}
                    </p>
                  </div>
                </div>

                {!inspectedSummary.isPaidOff && prepaymentSim.extraAmount > 0 && (
                  <div
                    className="pt-4 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <div className="flex items-center gap-2">
                      <input
                        id={`${baseId}-logexp`}
                        type="checkbox"
                        checked={alsoLogExpense}
                        onChange={(e) => setAlsoLogExpense(e.target.checked)}
                        className="w-4 h-4 min-h-0 cursor-pointer"
                      />
                      <label htmlFor={`${baseId}-logexp`} className="text-xs cursor-pointer">
                        Also record {formatINR(prepaymentSim.extraAmount)} as an expense from linked
                        bank account
                      </label>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={handleApplyPrepayment}
                        className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[40px] rounded-xl text-xs font-semibold text-white cursor-pointer"
                        style={{ backgroundColor: "var(--brand-emerald)" }}
                      >
                        <Sparkles className="w-3.5 h-3.5 text-[#E3BC6B]" />
                        Record Prepayment
                      </button>
                      <button
                        type="button"
                        onClick={handleFullClosure}
                        className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[40px] rounded-xl text-xs font-semibold border cursor-pointer"
                        style={{
                          borderColor: "var(--accent-gold)",
                          backgroundColor: "var(--accent-gold-soft)",
                          color: "var(--ink-primary)",
                        }}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" style={{ color: "var(--accent-gold)" }} />
                        Full Closure ({formatINRCompact(inspectedSummary.remainingPrincipal)})
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {inspectTab === "yearly" && (
              <div
                className="max-h-[380px] overflow-auto rounded-xl border"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <table className="w-full text-xs border-collapse">
                  <thead style={{ backgroundColor: "var(--bg-muted)" }}>
                    <tr>
                      <th className="p-2.5 text-left">Year</th>
                      <th className="p-2.5 text-right">Opening Bal.</th>
                      <th className="p-2.5 text-right">Principal</th>
                      <th className="p-2.5 text-right">Interest</th>
                      <th className="p-2.5 text-right">Closing Bal.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: "var(--border-subtle)" }}>
                    {inspectedSummary.yearlySchedule.map((row) => (
                      <tr key={row.year}>
                        <td className="p-2.5 font-num font-semibold">{row.year}</td>
                        <td className="p-2.5 text-right font-num">{formatINR(row.openingBalance)}</td>
                        <td className="p-2.5 text-right font-num font-semibold" style={{ color: "var(--status-income)" }}>
                          {formatINR(row.principalPaid)}
                        </td>
                        <td className="p-2.5 text-right font-num" style={{ color: "var(--accent-gold)" }}>
                          {formatINR(row.interestPaid)}
                        </td>
                        <td className="p-2.5 text-right font-num font-semibold">
                          {formatINR(row.closingBalance)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {inspectTab === "monthly" && (
              <div
                className="max-h-[380px] overflow-auto rounded-xl border"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <table className="w-full text-xs border-collapse">
                  <thead style={{ backgroundColor: "var(--bg-muted)" }}>
                    <tr>
                      <th className="p-2.5 text-left">#</th>
                      <th className="p-2.5 text-left">Month</th>
                      <th className="p-2.5 text-right">EMI</th>
                      <th className="p-2.5 text-right">Principal</th>
                      <th className="p-2.5 text-right">Interest</th>
                      <th className="p-2.5 text-right">Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: "var(--border-subtle)" }}>
                    {inspectedSummary.schedule.map((row) => (
                      <tr
                        key={row.installmentNumber}
                        style={{
                          backgroundColor: row.isPaid ? "var(--status-income-soft)" : "transparent",
                        }}
                      >
                        <td className="p-2.5 font-num">
                          #{row.installmentNumber}
                          {row.isPaid && (
                            <span className="ml-1.5 text-[10px] font-bold" style={{ color: "var(--status-income)" }}>
                              PAID
                            </span>
                          )}
                        </td>
                        <td className="p-2.5 whitespace-nowrap">{row.monthLabel}</td>
                        <td className="p-2.5 text-right font-num">{formatINR(row.emi)}</td>
                        <td className="p-2.5 text-right font-num" style={{ color: "var(--status-income)" }}>
                          {formatINR(row.principalComponent)}
                        </td>
                        <td className="p-2.5 text-right font-num" style={{ color: "var(--accent-gold)" }}>
                          {formatINR(row.interestComponent)}
                        </td>
                        <td className="p-2.5 text-right font-num font-semibold">
                          {formatINR(row.closingBalance)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : null}
      </ModalDialog>

      {/* Delete Loan Confirmation */}
      <ModalDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title="Delete this loan record?"
        subtitle="Past EMI transactions already logged in your ledger will remain untouched."
        maxWidthClass="max-w-md"
      >
        {deleting && (
          <div>
            <p className="text-sm mb-5">
              Remove <strong>{deleting.name}</strong> ({deleting.lender || "Loan"}) from your loans
              tracker?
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
                  await deleteLoan(deleting.id);
                  setDeleting(null);
                }}
                className="px-4 min-h-[42px] rounded-xl text-sm font-semibold text-white cursor-pointer"
                style={{ backgroundColor: "var(--status-expense)" }}
              >
                Delete Loan
              </button>
            </div>
          </div>
        )}
      </ModalDialog>
    </AppShell>
  );
}

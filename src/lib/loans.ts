import type { Loan, LoanType } from "@/types/finance";

export const LOAN_TYPE_LABELS: Record<LoanType, string> = {
  home: "Home Loan",
  car: "Car / Vehicle Loan",
  personal: "Personal Loan",
  education: "Education Loan",
  gold: "Gold Loan",
  credit_emi: "No-Cost / Card EMI",
  friends_family: "Friends & Family (0%)",
  other: "Other Loan",
};

/**
 * Friends & Family loans stored with 0% interest and tenure <= 1 month represent
 * flexible pay-anytime borrowing with no fixed monthly EMI obligation.
 */
export function isFlexibleLoan(
  loan: Pick<Loan, "loan_type" | "interest_rate" | "tenure_months">
): boolean {
  return (
    loan.loan_type === "friends_family" &&
    loan.interest_rate <= 0 &&
    loan.tenure_months <= 1
  );
}

export interface LoanScheduleRow {
  installmentNumber: number;
  monthLabel: string;
  year: number;
  openingBalance: number;
  emi: number;
  principalComponent: number;
  interestComponent: number;
  closingBalance: number;
  isPaid: boolean;
}

export interface LoanYearlyRow {
  year: number;
  openingBalance: number;
  principalPaid: number;
  interestPaid: number;
  closingBalance: number;
}

export interface LoanSummary {
  loan: Loan;
  isFlexible: boolean;
  monthlyEmi: number;
  remainingPrincipal: number;
  principalPaid: number;
  interestPaid: number;
  remainingInterest: number;
  totalInterest: number;
  totalPayable: number;
  remainingMonths: number;
  payoffProgressPct: number;
  estimatedPayoffDateISO: string | null;
  nextEmiDateISO: string | null;
  daysUntilEmi: number | null;
  isPaidOff: boolean;
  schedule: LoanScheduleRow[];
  yearlySchedule: LoanYearlyRow[];
}

export interface PrepaymentSimulation {
  extraAmount: number;
  interestSaved: number;
  monthsSaved: number;
  newRemainingMonths: number;
  newRemainingInterest: number;
  newPayoffDateISO: string | null;
}

function formatISODate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate()
  ).padStart(2, "0")}`;
}

function addMonthsClamped(baseDate: Date, monthsToAdd: number, preferredDay: number): Date {
  const targetYear = baseDate.getFullYear();
  const targetMonth = baseDate.getMonth() + monthsToAdd;
  const normalized = new Date(targetYear, targetMonth, 1);
  const maxDay = new Date(normalized.getFullYear(), normalized.getMonth() + 1, 0).getDate();
  return new Date(normalized.getFullYear(), normalized.getMonth(), Math.min(preferredDay, maxDay));
}

function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return new Date();
  return new Date(y, m - 1, d);
}

/**
 * Standard reducing-balance monthly EMI calculation (supports 0% No-Cost EMIs).
 */
export function computeMonthlyEmi(
  principal: number,
  annualRatePct: number,
  tenureMonths: number
): number {
  if (principal <= 0 || tenureMonths <= 0) return 0;
  if (annualRatePct <= 0) {
    return Math.round((principal / tenureMonths) * 100) / 100;
  }
  const r = annualRatePct / 12 / 100;
  const factor = Math.pow(1 + r, tenureMonths);
  const emi = (principal * r * factor) / (factor - 1);
  return Math.round(emi * 100) / 100;
}

export function computeLoanSummary(loan: Loan, today: Date = new Date()): LoanSummary {
  if (isFlexibleLoan(loan)) {
    const principal = Math.max(0, loan.principal_amount);
    const repaidRaw = loan.is_closed
      ? principal
      : Math.min(principal, Math.max(0, loan.prepayments_made));
    const principalPaid = Math.round(repaidRaw * 100) / 100;
    const remainingPrincipal = loan.is_closed
      ? 0
      : Math.max(0, Math.round((principal - principalPaid) * 100) / 100);
    const isPaidOff = loan.is_closed || remainingPrincipal <= 0.5;
    const payoffProgressPct =
      principal > 0
        ? Math.min(100, Math.max(0, ((principal - remainingPrincipal) / principal) * 100))
        : 100;

    return {
      loan,
      isFlexible: true,
      monthlyEmi: 0,
      remainingPrincipal,
      principalPaid,
      interestPaid: 0,
      remainingInterest: 0,
      totalInterest: 0,
      totalPayable: Math.round(principal * 100) / 100,
      remainingMonths: 0,
      payoffProgressPct,
      estimatedPayoffDateISO: null,
      nextEmiDateISO: null,
      daysUntilEmi: null,
      isPaidOff,
      schedule: [],
      yearlySchedule: [],
    };
  }

  const monthlyEmi = computeMonthlyEmi(
    loan.principal_amount,
    loan.interest_rate,
    loan.tenure_months
  );
  const r = loan.interest_rate > 0 ? loan.interest_rate / 12 / 100 : 0;
  const startDate = parseISODate(loan.start_date);
  const emiDay = Math.min(31, Math.max(1, loan.emi_day || 5));

  let balance = loan.principal_amount;
  let principalPaid = 0;
  let interestPaid = 0;
  const schedule: LoanScheduleRow[] = [];

  // Phase 1: Simulate already-paid EMIs
  const paidSteps = Math.max(0, Math.min(loan.emis_paid, loan.tenure_months));
  for (let i = 1; i <= paidSteps && balance > 0.01; i++) {
    const instDate = addMonthsClamped(startDate, i, emiDay);
    const interest = balance * r;
    const rawPrincipal = Math.max(0, monthlyEmi - interest);
    const principalComp = Math.min(balance, rawPrincipal);
    const actualEmi = principalComp + interest;
    const closing = Math.max(0, balance - principalComp);

    principalPaid += principalComp;
    interestPaid += interest;

    schedule.push({
      installmentNumber: i,
      monthLabel: instDate.toLocaleDateString("en-IN", { month: "short", year: "numeric" }),
      year: instDate.getFullYear(),
      openingBalance: balance,
      emi: actualEmi,
      principalComponent: principalComp,
      interestComponent: interest,
      closingBalance: closing,
      isPaid: true,
    });

    balance = closing;
  }

  // Apply recorded prepayments directly to remaining principal
  if (loan.prepayments_made > 0 && balance > 0) {
    const appliedPrepay = Math.min(balance, loan.prepayments_made);
    balance = Math.max(0, balance - appliedPrepay);
    principalPaid += appliedPrepay;
  }

  const remainingPrincipal = loan.is_closed ? 0 : Math.round(balance * 100) / 100;

  // Phase 2: Simulate remaining installments from current remainingPrincipal
  let simBalance = remainingPrincipal;
  let remainingInterest = 0;
  let remainingMonths = 0;
  let lastInstallmentDate: Date | null = null;
  const maxFutureSteps = Math.max(loan.tenure_months + 24, 600);

  while (simBalance > 0.5 && remainingMonths < maxFutureSteps) {
    remainingMonths++;
    const installmentNumber = paidSteps + remainingMonths;
    const instDate = addMonthsClamped(startDate, installmentNumber, emiDay);
    lastInstallmentDate = instDate;

    const interest = simBalance * r;
    // Guard against negative amortization if EMI <= monthly interest
    const rawPrincipal = monthlyEmi > interest ? monthlyEmi - interest : simBalance;
    const principalComp = Math.min(simBalance, rawPrincipal);
    const actualEmi = principalComp + interest;
    const closing = Math.max(0, simBalance - principalComp);

    remainingInterest += interest;

    schedule.push({
      installmentNumber,
      monthLabel: instDate.toLocaleDateString("en-IN", { month: "short", year: "numeric" }),
      year: instDate.getFullYear(),
      openingBalance: simBalance,
      emi: actualEmi,
      principalComponent: principalComp,
      interestComponent: interest,
      closingBalance: closing,
      isPaid: false,
    });

    simBalance = closing;
  }

  // Aggregate yearly schedule
  const yearMap = new Map<number, LoanYearlyRow>();
  for (const row of schedule) {
    const existing = yearMap.get(row.year);
    if (!existing) {
      yearMap.set(row.year, {
        year: row.year,
        openingBalance: row.openingBalance,
        principalPaid: row.principalComponent,
        interestPaid: row.interestComponent,
        closingBalance: row.closingBalance,
      });
    } else {
      existing.principalPaid += row.principalComponent;
      existing.interestPaid += row.interestComponent;
      existing.closingBalance = row.closingBalance;
    }
  }
  const yearlySchedule = Array.from(yearMap.values());

  const isPaidOff = loan.is_closed || remainingPrincipal <= 0.5;
  const payoffProgressPct =
    loan.principal_amount > 0
      ? Math.min(
          100,
          Math.max(0, ((loan.principal_amount - remainingPrincipal) / loan.principal_amount) * 100)
        )
      : 100;

  // Next EMI date countdown
  let nextEmiDateISO: string | null = null;
  let daysUntilEmi: number | null = null;
  if (!isPaidOff) {
    const todayMidnight = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const maxDayThisMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
    const thisMonthEmi = new Date(
      today.getFullYear(),
      today.getMonth(),
      Math.min(emiDay, maxDayThisMonth)
    );
    const nextDate =
      thisMonthEmi >= todayMidnight
        ? thisMonthEmi
        : addMonthsClamped(new Date(today.getFullYear(), today.getMonth(), 1), 1, emiDay);

    nextEmiDateISO = formatISODate(nextDate);
    daysUntilEmi = Math.round(
      (Date.UTC(nextDate.getFullYear(), nextDate.getMonth(), nextDate.getDate()) -
        Date.UTC(todayMidnight.getFullYear(), todayMidnight.getMonth(), todayMidnight.getDate())) /
        (1000 * 60 * 60 * 24)
    );
  }

  const totalInterest = Math.round((interestPaid + remainingInterest) * 100) / 100;
  const totalPayable = Math.round((loan.principal_amount + totalInterest) * 100) / 100;

  return {
    loan,
    isFlexible: false,
    monthlyEmi,
    remainingPrincipal,
    principalPaid: Math.round(principalPaid * 100) / 100,
    interestPaid: Math.round(interestPaid * 100) / 100,
    remainingInterest: Math.round(remainingInterest * 100) / 100,
    totalInterest,
    totalPayable,
    remainingMonths: isPaidOff ? 0 : remainingMonths,
    payoffProgressPct,
    estimatedPayoffDateISO: lastInstallmentDate ? formatISODate(lastInstallmentDate) : null,
    nextEmiDateISO,
    daysUntilEmi,
    isPaidOff,
    schedule,
    yearlySchedule,
  };
}

/**
 * Simulates making an extra lump-sum prepayment today while keeping monthly EMI constant.
 */
export function simulateLoanPrepayment(
  loan: Loan,
  extraLumpSum: number,
  today: Date = new Date()
): PrepaymentSimulation {
  const baseline = computeLoanSummary(loan, today);
  const clampedExtra = Math.max(0, Math.min(extraLumpSum, baseline.remainingPrincipal));

  if (clampedExtra <= 0 || baseline.isPaidOff) {
    return {
      extraAmount: 0,
      interestSaved: 0,
      monthsSaved: 0,
      newRemainingMonths: baseline.remainingMonths,
      newRemainingInterest: baseline.remainingInterest,
      newPayoffDateISO: baseline.estimatedPayoffDateISO,
    };
  }

  const simulated = computeLoanSummary(
    {
      ...loan,
      prepayments_made: loan.prepayments_made + clampedExtra,
    },
    today
  );

  return {
    extraAmount: clampedExtra,
    interestSaved: Math.max(
      0,
      Math.round((baseline.remainingInterest - simulated.remainingInterest) * 100) / 100
    ),
    monthsSaved: Math.max(0, baseline.remainingMonths - simulated.remainingMonths),
    newRemainingMonths: simulated.remainingMonths,
    newRemainingInterest: simulated.remainingInterest,
    newPayoffDateISO: simulated.estimatedPayoffDateISO,
  };
}

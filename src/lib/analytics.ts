import type {
  Account,
  AccountType,
  AccountWithBalance,
  Budget,
  Category,
  RecurringCadence,
  SavingsGoal,
  Transaction,
} from "@/types/finance";
import { formatMonthShort, getRecentMonthKeys } from "./format";

export function isCreditLikeAccount(type: AccountType): boolean {
  return type === "credit_card" || type === "pay_later";
}

export function computeAccountsWithBalances(
  accounts: Account[],
  transactions: Transaction[]
): AccountWithBalance[] {
  const inflowMap = new Map<string, number>();
  const outflowMap = new Map<string, number>();

  for (const tx of transactions) {
    if (tx.type === "income") {
      inflowMap.set(tx.account_id, (inflowMap.get(tx.account_id) ?? 0) + tx.amount);
    } else if (tx.type === "expense") {
      outflowMap.set(tx.account_id, (outflowMap.get(tx.account_id) ?? 0) + tx.amount);
    } else if (tx.type === "transfer") {
      outflowMap.set(tx.account_id, (outflowMap.get(tx.account_id) ?? 0) + tx.amount);
      if (tx.transfer_to_account_id) {
        inflowMap.set(
          tx.transfer_to_account_id,
          (inflowMap.get(tx.transfer_to_account_id) ?? 0) + tx.amount
        );
      }
    }
  }

  return accounts.map((acc) => {
    const inflow = inflowMap.get(acc.id) ?? 0;
    const outflow = outflowMap.get(acc.id) ?? 0;
    const current_balance = acc.opening_balance + inflow - outflow;
    return {
      ...acc,
      inflow,
      outflow,
      current_balance,
    };
  });
}

export function computeNetWorth(accountsWithBalances: AccountWithBalance[]) {
  let assets = 0;
  let liabilities = 0;

  for (const acc of accountsWithBalances) {
    if (acc.is_archived) continue;
    if (isCreditLikeAccount(acc.type)) {
      if (acc.current_balance < 0) {
        liabilities += Math.abs(acc.current_balance);
      } else {
        assets += acc.current_balance;
      }
    } else {
      if (acc.current_balance >= 0) {
        assets += acc.current_balance;
      } else {
        liabilities += Math.abs(acc.current_balance);
      }
    }
  }

  return {
    assets,
    liabilities,
    netWorth: assets - liabilities,
  };
}

export function computeMonthSummary(transactions: Transaction[], monthKey: string) {
  let income = 0;
  let expense = 0;
  let transfers = 0;
  let count = 0;

  for (const tx of transactions) {
    if (!tx.occurred_on.startsWith(monthKey)) continue;
    count++;
    if (tx.type === "income") income += tx.amount;
    else if (tx.type === "expense") expense += tx.amount;
    else transfers += tx.amount;
  }

  const netSavings = income - expense;
  const savingsRate = income > 0 ? (netSavings / income) * 100 : 0;

  return { income, expense, transfers, netSavings, savingsRate, count };
}

export interface CategoryBreakdownItem {
  categoryId: string;
  name: string;
  color: string;
  amount: number;
  percentage: number;
  count: number;
}

export function computeCategoryBreakdown(
  transactions: Transaction[],
  categories: Category[],
  type: "expense" | "income" = "expense"
): CategoryBreakdownItem[] {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const totals = new Map<string, { amount: number; count: number }>();
  let grandTotal = 0;

  for (const tx of transactions) {
    if (tx.type !== type) continue;
    const key = tx.category_id ?? "uncategorized";
    const prev = totals.get(key) ?? { amount: 0, count: 0 };
    totals.set(key, { amount: prev.amount + tx.amount, count: prev.count + 1 });
    grandTotal += tx.amount;
  }

  return Array.from(totals.entries())
    .map(([categoryId, data]) => {
      const cat = catMap.get(categoryId);
      return {
        categoryId,
        name: cat?.name ?? "Uncategorized",
        color: cat?.color ?? "#64748B",
        amount: data.amount,
        percentage: grandTotal > 0 ? (data.amount / grandTotal) * 100 : 0,
        count: data.count,
      };
    })
    .sort((a, b) => b.amount - a.amount);
}

export interface MonthlyCashflowPoint {
  monthKey: string;
  label: string;
  income: number;
  expense: number;
  net: number;
}

export function computeMonthlyTrend(
  transactions: Transaction[],
  monthsCount = 6,
  anchorDate: Date = new Date()
): MonthlyCashflowPoint[] {
  const keys = getRecentMonthKeys(monthsCount, anchorDate);
  const buckets = new Map<string, { income: number; expense: number }>();
  for (const k of keys) {
    buckets.set(k, { income: 0, expense: 0 });
  }

  for (const tx of transactions) {
    const mk = tx.occurred_on.slice(0, 7);
    const b = buckets.get(mk);
    if (!b) continue;
    if (tx.type === "income") b.income += tx.amount;
    else if (tx.type === "expense") b.expense += tx.amount;
  }

  return keys.map((monthKey) => {
    const { income, expense } = buckets.get(monthKey) ?? { income: 0, expense: 0 };
    return {
      monthKey,
      label: formatMonthShort(monthKey),
      income,
      expense,
      net: income - expense,
    };
  });
}

export interface BudgetStatusItem {
  budget: Budget;
  category: Category | undefined;
  spent: number;
  remaining: number;
  percentage: number;
  status: "healthy" | "warning" | "exceeded";
}

export function computeBudgetStatuses(
  budgets: Budget[],
  transactions: Transaction[],
  categories: Category[],
  monthKey: string
): BudgetStatusItem[] {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const spentMap = new Map<string, number>();

  for (const tx of transactions) {
    if (tx.type !== "expense" || !tx.occurred_on.startsWith(monthKey)) continue;
    if (!tx.category_id) continue;
    spentMap.set(tx.category_id, (spentMap.get(tx.category_id) ?? 0) + tx.amount);
  }

  return budgets
    .filter((b) => b.month_key === monthKey)
    .map((budget) => {
      const spent = spentMap.get(budget.category_id) ?? 0;
      const remaining = budget.limit_amount - spent;
      const percentage = budget.limit_amount > 0 ? (spent / budget.limit_amount) * 100 : 0;
      const status: "healthy" | "warning" | "exceeded" =
        percentage >= 100 ? "exceeded" : percentage >= 80 ? "warning" : "healthy";
      return {
        budget,
        category: catMap.get(budget.category_id),
        spent,
        remaining,
        percentage,
        status,
      };
    })
    .sort((a, b) => b.percentage - a.percentage);
}

// --- TSK-53: Recurring cadence helpers ---

export function advanceDueDate(isoDate: string, cadence: RecurringCadence): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return isoDate;
  const date = new Date(y, m - 1, d);
  if (cadence === "weekly") {
    date.setDate(date.getDate() + 7);
  } else if (cadence === "monthly") {
    const targetMonth = m; // JS month is 0-indexed, so m is next month
    const maxDay = new Date(y, targetMonth + 1, 0).getDate();
    return formatISODateLocal(new Date(y, targetMonth, Math.min(d, maxDay)));
  } else if (cadence === "yearly") {
    const maxDay = new Date(y + 1, m, 0).getDate();
    return formatISODateLocal(new Date(y + 1, m - 1, Math.min(d, maxDay)));
  }
  return formatISODateLocal(date);
}

export function formatISODateLocal(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate()
  ).padStart(2, "0")}`;
}

export function daysBetweenISO(fromISO: string, toISO: string): number {
  const [y1, m1, d1] = fromISO.split("-").map(Number);
  const [y2, m2, d2] = toISO.split("-").map(Number);
  if (!y1 || !y2) return 0;
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / (1000 * 60 * 60 * 24));
}

// --- TSK-55: Savings Goals metrics ---

export interface GoalProgressItem {
  goal: SavingsGoal;
  linkedAccountName: string | null;
  savedAmount: number;
  remainingAmount: number;
  percentage: number;
  monthsRemaining: number | null;
  requiredMonthly: number | null;
  status: "completed" | "on_track" | "behind";
}

export function computeGoalProgress(
  goals: SavingsGoal[],
  accountsWithBalances: AccountWithBalance[],
  today: Date = new Date()
): GoalProgressItem[] {
  const accMap = new Map(accountsWithBalances.map((a) => [a.id, a]));

  return goals.map((goal) => {
    const linked = goal.linked_account_id ? accMap.get(goal.linked_account_id) : undefined;
    // If linked to an account, use current_amount if explicitly tracked > 0, or linked account positive balance
    const savedAmount = linked
      ? Math.max(goal.current_amount, Math.max(0, linked.current_balance))
      : goal.current_amount;

    const remainingAmount = Math.max(0, goal.target_amount - savedAmount);
    const percentage =
      goal.target_amount > 0 ? Math.min(100, (savedAmount / goal.target_amount) * 100) : 0;

    let monthsRemaining: number | null = null;
    let requiredMonthly: number | null = null;
    if (goal.target_date) {
      const [ty, tm, td] = goal.target_date.split("-").map(Number);
      if (ty && tm && td) {
        const diffDays = Math.max(
          0,
          Math.ceil(
            (new Date(ty, tm - 1, td).getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
          )
        );
        monthsRemaining = Math.max(1, Math.ceil(diffDays / 30.4375));
        requiredMonthly = remainingAmount > 0 ? remainingAmount / monthsRemaining : 0;
      }
    }

    const status: "completed" | "on_track" | "behind" =
      percentage >= 100
        ? "completed"
        : goal.target_date && new Date(goal.target_date).getTime() < today.getTime()
        ? "behind"
        : "on_track";

    return {
      goal,
      linkedAccountName: linked?.name ?? null,
      savedAmount,
      remainingAmount,
      percentage,
      monthsRemaining,
      requiredMonthly,
      status,
    };
  });
}

// --- TSK-56: Credit Card billing cycle, utilization & due date metrics ---

export interface CreditCardMetrics {
  account: AccountWithBalance;
  outstandingDebt: number;
  creditLimit: number | null;
  availableCredit: number | null;
  utilizationPct: number | null;
  utilizationStatus: "healthy" | "warning" | "high" | "unconfigured";
  cycleStartISO: string | null;
  cycleSpend: number;
  nextDueDateISO: string | null;
  daysUntilDue: number | null;
  dueUrgent: boolean;
}

function clampDayOfMonth(year: number, monthIndex: number, day: number): Date {
  const maxDay = new Date(year, monthIndex + 1, 0).getDate();
  return new Date(year, monthIndex, Math.min(day, maxDay));
}

export function computeCreditCardMetrics(
  account: AccountWithBalance,
  transactions: Transaction[],
  today: Date = new Date()
): CreditCardMetrics {
  const outstandingDebt = account.current_balance < 0 ? Math.abs(account.current_balance) : 0;
  const creditLimit = account.credit_limit && account.credit_limit > 0 ? account.credit_limit : null;
  const availableCredit = creditLimit !== null ? Math.max(0, creditLimit - outstandingDebt) : null;
  const utilizationPct = creditLimit !== null ? (outstandingDebt / creditLimit) * 100 : null;

  const utilizationStatus: CreditCardMetrics["utilizationStatus"] =
    utilizationPct === null
      ? "unconfigured"
      : utilizationPct >= 70
      ? "high"
      : utilizationPct >= 30
      ? "warning"
      : "healthy";

  const todayISO = formatISODateLocal(today);

  // Current billing cycle start date based on statement_day
  let cycleStartISO: string | null = null;
  let cycleSpend = 0;
  if (account.statement_day) {
    const thisMonthStmt = clampDayOfMonth(
      today.getFullYear(),
      today.getMonth(),
      account.statement_day
    );
    const startDate =
      today >= thisMonthStmt
        ? thisMonthStmt
        : clampDayOfMonth(today.getFullYear(), today.getMonth() - 1, account.statement_day);
    cycleStartISO = formatISODateLocal(startDate);

    for (const tx of transactions) {
      if (tx.account_id === account.id && tx.type === "expense" && tx.occurred_on >= cycleStartISO) {
        cycleSpend += tx.amount;
      }
    }
  } else {
    // Fallback to current calendar month spend on this card
    const monthPrefix = todayISO.slice(0, 7);
    for (const tx of transactions) {
      if (
        tx.account_id === account.id &&
        tx.type === "expense" &&
        tx.occurred_on.startsWith(monthPrefix)
      ) {
        cycleSpend += tx.amount;
      }
    }
  }

  // Next due date countdown
  let nextDueDateISO: string | null = null;
  let daysUntilDue: number | null = null;
  if (account.due_day) {
    const thisMonthDue = clampDayOfMonth(today.getFullYear(), today.getMonth(), account.due_day);
    const todayMidnight = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const nextDue =
      thisMonthDue >= todayMidnight
        ? thisMonthDue
        : clampDayOfMonth(today.getFullYear(), today.getMonth() + 1, account.due_day);
    nextDueDateISO = formatISODateLocal(nextDue);
    daysUntilDue = daysBetweenISO(todayISO, nextDueDateISO);
  }

  const dueUrgent =
    outstandingDebt > 0 && daysUntilDue !== null && daysUntilDue >= 0 && daysUntilDue <= 7;

  return {
    account,
    outstandingDebt,
    creditLimit,
    availableCredit,
    utilizationPct,
    utilizationStatus,
    cycleStartISO,
    cycleSpend,
    nextDueDateISO,
    daysUntilDue,
    dueUrgent,
  };
}

export type AccountType =
  | "bank"
  | "cash"
  | "credit_card"
  | "pay_later"
  | "upi_wallet"
  | "investment";

export type CategoryType = "income" | "expense";

export type TransactionType = "income" | "expense" | "transfer";

export type RecurringCadence = "weekly" | "monthly" | "yearly";

export type LoanType =
  | "home"
  | "car"
  | "personal"
  | "education"
  | "gold"
  | "credit_emi"
  | "friends_family"
  | "other";

export interface UserProfile {
  id: string;
  full_name: string;
  email: string;
  currency: "INR";
  monthly_savings_target: number;
  created_at: string;
}

export interface Account {
  id: string;
  user_id: string;
  name: string;
  type: AccountType;
  institution: string;
  opening_balance: number;
  color: string;
  is_archived: boolean;
  credit_limit?: number | null;
  statement_day?: number | null;
  due_day?: number | null;
  created_at: string;
}

export interface Category {
  id: string;
  user_id: string;
  name: string;
  type: CategoryType;
  icon: string;
  color: string;
  is_default: boolean;
}

export interface Transaction {
  id: string;
  user_id: string;
  account_id: string;
  transfer_to_account_id: string | null;
  category_id: string | null;
  type: TransactionType;
  amount: number;
  occurred_on: string; // YYYY-MM-DD
  merchant: string;
  notes: string;
  payment_method: string;
  created_at: string;
}

export interface Budget {
  id: string;
  user_id: string;
  category_id: string;
  month_key: string; // YYYY-MM
  limit_amount: number;
  created_at: string;
}

export interface RecurringRule {
  id: string;
  user_id: string;
  title: string;
  type: TransactionType;
  account_id: string;
  transfer_to_account_id: string | null;
  category_id: string | null;
  amount: number;
  cadence: RecurringCadence;
  next_due_date: string; // YYYY-MM-DD
  payment_method: string;
  notes: string;
  is_active: boolean;
  created_at: string;
}

export interface SavingsGoal {
  id: string;
  user_id: string;
  name: string;
  target_amount: number;
  current_amount: number;
  target_date: string | null; // YYYY-MM-DD
  linked_account_id: string | null;
  color: string;
  notes: string;
  created_at: string;
}

export interface Loan {
  id: string;
  user_id: string;
  name: string;
  lender: string;
  loan_type: LoanType;
  principal_amount: number;
  interest_rate: number; // Annual % p.a.
  tenure_months: number;
  start_date: string; // YYYY-MM-DD
  emi_day: number; // 1..31
  emis_paid: number;
  prepayments_made: number;
  linked_account_id: string | null;
  color: string;
  notes: string;
  is_closed: boolean;
  created_at: string;
}

export interface AccountWithBalance extends Account {
  current_balance: number;
  inflow: number;
  outflow: number;
}

export interface FinanceDataset {
  profile: UserProfile;
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  budgets: Budget[];
  recurringRules: RecurringRule[];
  goals: SavingsGoal[];
  loans: Loan[];
}

export interface ReportConfig {
  title: string;
  subtitle: string;
  preparedFor: string;
  note: string;
  startDate: string;
  endDate: string;
  accountId: string; // 'all' or account id
  includeSummary: boolean;
  includeCashflowChart: boolean;
  includeAccounts: boolean;
  includeCategories: boolean;
  includeBudgets: boolean;
  includeGoals: boolean;
  includeLoans: boolean;
  includeTransactions: boolean;
}

"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type {
  Account,
  AccountWithBalance,
  Budget,
  Category,
  FinanceDataset,
  Loan,
  RecurringRule,
  SavingsGoal,
  Transaction,
  UserProfile,
} from "@/types/finance";
import { advanceDueDate, computeAccountsWithBalances } from "@/lib/analytics";
import { createDemoDataset } from "@/lib/demo-data";
import { getTodayISO } from "@/lib/format";
import { computeLoanSummary } from "@/lib/loans";
import { getSupabaseBrowserClient, isSupabaseConfigured } from "@/lib/supabase/client";

const DEMO_STORAGE_KEY = "verdant_ledger_demo_v2";
const DEMO_ACTIVE_KEY = "verdant_ledger_demo_active";

export type AuthMode = "loading" | "unauthenticated" | "supabase" | "demo";

interface FinanceContextValue {
  mode: AuthMode;
  supabaseConfigured: boolean;
  loading: boolean;
  error: string | null;
  profile: UserProfile | null;
  accounts: Account[];
  accountsWithBalances: AccountWithBalance[];
  categories: Category[];
  transactions: Transaction[];
  budgets: Budget[];
  recurringRules: RecurringRule[];
  goals: SavingsGoal[];
  loans: Loan[];
  // Auth
  signIn: (email: string, password: string) => Promise<{ error?: string }>;
  signUp: (fullName: string, email: string, password: string) => Promise<{ error?: string; message?: string }>;
  requestPasswordReset: (email: string) => Promise<{ error?: string; message?: string }>;
  updatePassword: (newPassword: string) => Promise<{ error?: string; message?: string }>;
  signOut: () => Promise<void>;
  enterDemoMode: () => void;
  resetDemoData: () => void;
  refreshData: () => Promise<void>;
  // CRUD
  updateProfile: (patch: Partial<Pick<UserProfile, "full_name" | "monthly_savings_target">>) => Promise<void>;
  addAccount: (input: Omit<Account, "id" | "user_id" | "created_at" | "is_archived">) => Promise<void>;
  updateAccount: (id: string, patch: Partial<Account>) => Promise<void>;
  deleteAccount: (id: string) => Promise<void>;
  addCategory: (input: Omit<Category, "id" | "user_id" | "is_default">) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>;
  addTransaction: (input: Omit<Transaction, "id" | "user_id" | "created_at">) => Promise<void>;
  addTransactionsBulk: (inputs: Array<Omit<Transaction, "id" | "user_id" | "created_at">>) => Promise<number>;
  updateTransaction: (id: string, patch: Partial<Transaction>) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;
  upsertBudget: (categoryId: string, monthKey: string, limitAmount: number) => Promise<void>;
  deleteBudget: (id: string) => Promise<void>;
  // Recurring Rules (TSK-53)
  addRecurringRule: (input: Omit<RecurringRule, "id" | "user_id" | "created_at">) => Promise<void>;
  updateRecurringRule: (id: string, patch: Partial<RecurringRule>) => Promise<void>;
  deleteRecurringRule: (id: string) => Promise<void>;
  logRecurringRuleNow: (rule: RecurringRule) => Promise<void>;
  // Savings Goals (TSK-55)
  addGoal: (input: Omit<SavingsGoal, "id" | "user_id" | "created_at">) => Promise<void>;
  updateGoal: (id: string, patch: Partial<SavingsGoal>) => Promise<void>;
  deleteGoal: (id: string) => Promise<void>;
  contributeToGoal: (id: string, deltaAmount: number) => Promise<void>;
  // Loans & EMIs (TSK-65 / TSK-67)
  addLoan: (input: Omit<Loan, "id" | "user_id" | "created_at">) => Promise<void>;
  updateLoan: (id: string, patch: Partial<Loan>) => Promise<void>;
  deleteLoan: (id: string) => Promise<void>;
  logLoanEmiPayment: (
    loan: Loan,
    options?: {
      accountId?: string;
      categoryId?: string | null;
      amount?: number;
      occurredOn?: string;
      merchant?: string;
      paymentMethod?: string;
      notes?: string;
    }
  ) => Promise<void>;
  recordLoanPrepayment: (
    loan: Loan,
    extraAmount: number,
    alsoLogExpense: boolean,
    options?: {
      accountId?: string;
      categoryId?: string | null;
      occurredOn?: string;
      merchant?: string;
      paymentMethod?: string;
      notes?: string;
    }
  ) => Promise<void>;
  closeLoanFull: (
    loan: Loan,
    payoffAmount: number,
    alsoLogExpense: boolean,
    options?: {
      accountId?: string;
      categoryId?: string | null;
      occurredOn?: string;
      merchant?: string;
      paymentMethod?: string;
      notes?: string;
    }
  ) => Promise<void>;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

function makeLocalId(prefix: string): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function loadDemoFromStorage(): FinanceDataset {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<FinanceDataset>;
      if (parsed?.profile && Array.isArray(parsed.accounts) && Array.isArray(parsed.transactions)) {
        const fallback = createDemoDataset();
        return {
          profile: parsed.profile,
          accounts: parsed.accounts,
          categories: parsed.categories ?? fallback.categories,
          transactions: parsed.transactions,
          budgets: parsed.budgets ?? [],
          recurringRules: parsed.recurringRules ?? fallback.recurringRules,
          goals: parsed.goals ?? fallback.goals,
          loans: parsed.loans ?? fallback.loans,
        };
      }
    }
  } catch {
    // Fallback to fresh demo dataset
  }
  const fresh = createDemoDataset();
  try {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(fresh));
  } catch {
    // Ignore storage quota errors
  }
  return fresh;
}

function persistDemo(data: FinanceDataset) {
  try {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage errors
  }
}

export function FinanceProvider({ children }: { children: React.ReactNode }) {
  const supabaseConfigured = isSupabaseConfigured();
  const [mode, setMode] = useState<AuthMode>("loading");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [dataset, setDataset] = useState<FinanceDataset | null>(null);

  const loadSupabaseData = useCallback(async (userId: string, email: string, fullName?: string) => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    setLoading(true);
    setError(null);

    try {
      const [
        profileRes,
        accountsRes,
        categoriesRes,
        txRes,
        budgetsRes,
        recurringRes,
        goalsRes,
        loansRes,
      ] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
        supabase.from("accounts").select("*").order("created_at", { ascending: true }),
        supabase.from("categories").select("*").order("name", { ascending: true }),
        supabase
          .from("transactions")
          .select("*")
          .order("occurred_on", { ascending: false })
          .order("created_at", { ascending: false }),
        supabase.from("budgets").select("*").order("month_key", { ascending: false }),
        supabase.from("recurring_rules").select("*").order("next_due_date", { ascending: true }),
        supabase.from("goals").select("*").order("created_at", { ascending: true }),
        supabase.from("loans").select("*").order("created_at", { ascending: true }),
      ]);

      if (accountsRes.error) throw accountsRes.error;
      if (categoriesRes.error) throw categoriesRes.error;
      if (txRes.error) throw txRes.error;
      if (budgetsRes.error) throw budgetsRes.error;
      if (recurringRes.error) throw recurringRes.error;
      if (goalsRes.error) throw goalsRes.error;
      if (loansRes.error) throw loansRes.error;

      const profile: UserProfile = profileRes.data
        ? {
            id: profileRes.data.id,
            full_name: profileRes.data.full_name,
            email: profileRes.data.email,
            currency: "INR",
            monthly_savings_target: Number(profileRes.data.monthly_savings_target ?? 25000),
            created_at: profileRes.data.created_at,
          }
        : {
            id: userId,
            full_name: fullName || email.split("@")[0] || "Member",
            email,
            currency: "INR",
            monthly_savings_target: 25000,
            created_at: new Date().toISOString(),
          };

      setDataset({
        profile,
        accounts: (accountsRes.data ?? []).map((a) => ({
          ...a,
          opening_balance: Number(a.opening_balance),
          credit_limit: a.credit_limit != null ? Number(a.credit_limit) : null,
          statement_day: a.statement_day != null ? Number(a.statement_day) : null,
          due_day: a.due_day != null ? Number(a.due_day) : null,
        })),
        categories: categoriesRes.data ?? [],
        transactions: (txRes.data ?? []).map((t) => ({
          ...t,
          amount: Number(t.amount),
        })),
        budgets: (budgetsRes.data ?? []).map((b) => ({
          ...b,
          limit_amount: Number(b.limit_amount),
        })),
        recurringRules: (recurringRes.data ?? []).map((r) => ({
          ...r,
          amount: Number(r.amount),
        })),
        goals: (goalsRes.data ?? []).map((g) => ({
          ...g,
          target_amount: Number(g.target_amount),
          current_amount: Number(g.current_amount),
        })),
        loans: (loansRes.data ?? []).map((l) => ({
          ...l,
          principal_amount: Number(l.principal_amount),
          interest_rate: Number(l.interest_rate),
          tenure_months: Number(l.tenure_months),
          emi_day: Number(l.emi_day),
          emis_paid: Number(l.emis_paid),
          prepayments_made: Number(l.prepayments_made),
        })),
      });
      setMode("supabase");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load financial data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function bootstrap() {
      const demoFlag = (() => {
        try {
          return localStorage.getItem(DEMO_ACTIVE_KEY) === "1";
        } catch {
          return false;
        }
      })();

      if (!supabaseConfigured) {
        const demo = loadDemoFromStorage();
        if (active) {
          setDataset(demo);
          setMode("demo");
          setLoading(false);
        }
        return;
      }

      const supabase = getSupabaseBrowserClient();
      if (!supabase) return;

      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!active) return;

      if (session?.user) {
        await loadSupabaseData(
          session.user.id,
          session.user.email ?? "",
          session.user.user_metadata?.full_name
        );
      } else if (demoFlag) {
        setDataset(loadDemoFromStorage());
        setMode("demo");
        setLoading(false);
      } else {
        setDataset(null);
        setMode("unauthenticated");
        setLoading(false);
      }
    }

    bootstrap();

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      return () => {
        active = false;
      };
    }

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      if (session?.user) {
        try {
          localStorage.removeItem(DEMO_ACTIVE_KEY);
        } catch {
          // ignore
        }
        loadSupabaseData(
          session.user.id,
          session.user.email ?? "",
          session.user.user_metadata?.full_name
        );
      }
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [supabaseConfigured, loadSupabaseData]);

  const refreshData = useCallback(async () => {
    if (mode === "demo") {
      setDataset(loadDemoFromStorage());
      return;
    }
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (session?.user) {
      await loadSupabaseData(
        session.user.id,
        session.user.email ?? "",
        session.user.user_metadata?.full_name
      );
    }
  }, [mode, loadSupabaseData]);

  const enterDemoMode = useCallback(() => {
    try {
      localStorage.setItem(DEMO_ACTIVE_KEY, "1");
      document.cookie = "vl_demo=1; path=/; max-age=2592000; SameSite=Lax";
    } catch {
      // ignore
    }
    setDataset(loadDemoFromStorage());
    setMode("demo");
    setLoading(false);
  }, []);

  const resetDemoData = useCallback(() => {
    const fresh = createDemoDataset();
    persistDemo(fresh);
    setDataset(fresh);
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      return { error: "Supabase is not configured yet. Use Interactive Demo or add .env.local keys." };
    }
    const { error: authErr } = await supabase.auth.signInWithPassword({ email, password });
    if (authErr) return { error: authErr.message };
    return {};
  }, []);

  const signUp = useCallback(async (fullName: string, email: string, password: string) => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      return { error: "Supabase is not configured yet. Use Interactive Demo or add .env.local keys." };
    }
    const { data, error: authErr } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName },
      },
    });
    if (authErr) return { error: authErr.message };
    if (!data.session) {
      return {
        message: "Account created! Please check your email inbox to confirm your address before signing in.",
      };
    }
    return {};
  }, []);

  const requestPasswordReset = useCallback(async (email: string) => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      return { error: "Supabase is not configured yet. Add your Supabase keys in .env.local." };
    }
    const redirectTo =
      typeof window !== "undefined" ? `${window.location.origin}/reset-password` : undefined;
    const { error: authErr } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
    if (authErr) return { error: authErr.message };
    return {
      message:
        "Password recovery link sent! Check your email inbox and open the link to set a new password.",
    };
  }, []);

  const updatePassword = useCallback(async (newPassword: string) => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      return { error: "Password updates require an active Supabase account session." };
    }
    const { error: authErr } = await supabase.auth.updateUser({ password: newPassword });
    if (authErr) return { error: authErr.message };
    return { message: "Your password has been updated securely." };
  }, []);

  const signOut = useCallback(async () => {
    try {
      localStorage.removeItem(DEMO_ACTIVE_KEY);
      document.cookie = "vl_demo=; path=/; max-age=0; SameSite=Lax";
    } catch {
      // ignore
    }
    const supabase = getSupabaseBrowserClient();
    if (supabase && mode === "supabase") {
      await supabase.auth.signOut();
    }
    setDataset(null);
    setMode("unauthenticated");
  }, [mode]);

  const mutateDemo = useCallback((updater: (prev: FinanceDataset) => FinanceDataset) => {
    setDataset((prev) => {
      if (!prev) return prev;
      const next = updater(prev);
      persistDemo(next);
      return next;
    });
  }, []);

  const updateProfile = useCallback(
    async (patch: Partial<Pick<UserProfile, "full_name" | "monthly_savings_target">>) => {
      if (mode === "demo") {
        mutateDemo((prev) => ({
          ...prev,
          profile: { ...prev.profile, ...patch },
        }));
        return;
      }
      const supabase = getSupabaseBrowserClient();
      if (!supabase || !dataset?.profile) return;
      const { error: err } = await supabase
        .from("profiles")
        .update(patch)
        .eq("id", dataset.profile.id);
      if (err) throw err;
      setDataset((prev) => (prev ? { ...prev, profile: { ...prev.profile, ...patch } } : prev));
    },
    [mode, dataset?.profile, mutateDemo]
  );

  const addAccount = useCallback(
    async (input: Omit<Account, "id" | "user_id" | "created_at" | "is_archived">) => {
      if (mode === "demo") {
        const newAcc: Account = {
          ...input,
          id: makeLocalId("acc"),
          user_id: dataset?.profile.id ?? "demo-user-001",
          is_archived: false,
          created_at: new Date().toISOString(),
        };
        mutateDemo((prev) => ({ ...prev, accounts: [...prev.accounts, newAcc] }));
        return;
      }
      const supabase = getSupabaseBrowserClient();
      if (!supabase || !dataset?.profile) return;
      const { data, error: err } = await supabase
        .from("accounts")
        .insert({ ...input, user_id: dataset.profile.id })
        .select()
        .single();
      if (err) throw err;
      setDataset((prev) =>
        prev
          ? {
              ...prev,
              accounts: [
                ...prev.accounts,
                {
                  ...data,
                  opening_balance: Number(data.opening_balance),
                  credit_limit: data.credit_limit != null ? Number(data.credit_limit) : null,
                  statement_day: data.statement_day != null ? Number(data.statement_day) : null,
                  due_day: data.due_day != null ? Number(data.due_day) : null,
                },
              ],
            }
          : prev
      );
    },
    [mode, dataset?.profile, mutateDemo]
  );

  const updateAccount = useCallback(
    async (id: string, patch: Partial<Account>) => {
      if (mode === "demo") {
        mutateDemo((prev) => ({
          ...prev,
          accounts: prev.accounts.map((a) => (a.id === id ? { ...a, ...patch } : a)),
        }));
        return;
      }
      const supabase = getSupabaseBrowserClient();
      if (!supabase) return;
      const { error: err } = await supabase.from("accounts").update(patch).eq("id", id);
      if (err) throw err;
      setDataset((prev) =>
        prev
          ? {
              ...prev,
              accounts: prev.accounts.map((a) => (a.id === id ? { ...a, ...patch } : a)),
            }
          : prev
      );
    },
    [mode, mutateDemo]
  );

  const deleteAccount = useCallback(
    async (id: string) => {
      if (mode === "demo") {
        mutateDemo((prev) => ({
          ...prev,
          accounts: prev.accounts.filter((a) => a.id !== id),
          transactions: prev.transactions.filter((t) => t.account_id !== id),
          recurringRules: prev.recurringRules.filter((r) => r.account_id !== id),
        }));
        return;
      }
      const supabase = getSupabaseBrowserClient();
      if (!supabase) return;
      const { error: err } = await supabase.from("accounts").delete().eq("id", id);
      if (err) throw err;
      setDataset((prev) =>
        prev
          ? {
              ...prev,
              accounts: prev.accounts.filter((a) => a.id !== id),
              transactions: prev.transactions.filter((t) => t.account_id !== id),
              recurringRules: prev.recurringRules.filter((r) => r.account_id !== id),
            }
          : prev
      );
    },
    [mode, mutateDemo]
  );

  const addCategory = useCallback(
    async (input: Omit<Category, "id" | "user_id" | "is_default">) => {
      if (mode === "demo") {
        const newCat: Category = {
          ...input,
          id: makeLocalId("cat"),
          user_id: dataset?.profile.id ?? "demo-user-001",
          is_default: false,
        };
        mutateDemo((prev) => ({ ...prev, categories: [...prev.categories, newCat] }));
        return;
      }
      const supabase = getSupabaseBrowserClient();
      if (!supabase || !dataset?.profile) return;
      const { data, error: err } = await supabase
        .from("categories")
        .insert({ ...input, user_id: dataset.profile.id, is_default: false })
        .select()
        .single();
      if (err) throw err;
      setDataset((prev) => (prev ? { ...prev, categories: [...prev.categories, data] } : prev));
    },
    [mode, dataset?.profile, mutateDemo]
  );

  const deleteCategory = useCallback(
    async (id: string) => {
      if (mode === "demo") {
        mutateDemo((prev) => ({
          ...prev,
          categories: prev.categories.filter((c) => c.id !== id),
          budgets: prev.budgets.filter((b) => b.category_id !== id),
        }));
        return;
      }
      const supabase = getSupabaseBrowserClient();
      if (!supabase) return;
      const { error: err } = await supabase.from("categories").delete().eq("id", id);
      if (err) throw err;
      setDataset((prev) =>
        prev
          ? {
              ...prev,
              categories: prev.categories.filter((c) => c.id !== id),
              budgets: prev.budgets.filter((b) => b.category_id !== id),
            }
          : prev
      );
    },
    [mode, mutateDemo]
  );

  const addTransaction = useCallback(
    async (input: Omit<Transaction, "id" | "user_id" | "created_at">) => {
      if (mode === "demo") {
        const newTx: Transaction = {
          ...input,
          id: makeLocalId("tx"),
          user_id: dataset?.profile.id ?? "demo-user-001",
          created_at: new Date().toISOString(),
        };
        mutateDemo((prev) => ({
          ...prev,
          transactions: [newTx, ...prev.transactions].sort((a, b) =>
            b.occurred_on.localeCompare(a.occurred_on)
          ),
        }));
        return;
      }
      const supabase = getSupabaseBrowserClient();
      if (!supabase || !dataset?.profile) return;
      const { data, error: err } = await supabase
        .from("transactions")
        .insert({ ...input, user_id: dataset.profile.id })
        .select()
        .single();
      if (err) throw err;
      setDataset((prev) =>
        prev
          ? {
              ...prev,
              transactions: [{ ...data, amount: Number(data.amount) }, ...prev.transactions].sort(
                (a, b) => b.occurred_on.localeCompare(a.occurred_on)
              ),
            }
          : prev
      );
    },
    [mode, dataset?.profile, mutateDemo]
  );

  const addTransactionsBulk = useCallback(
    async (inputs: Array<Omit<Transaction, "id" | "user_id" | "created_at">>): Promise<number> => {
      if (inputs.length === 0) return 0;
      if (mode === "demo") {
        const nowIso = new Date().toISOString();
        const uid = dataset?.profile.id ?? "demo-user-001";
        const created: Transaction[] = inputs.map((item) => ({
          ...item,
          id: makeLocalId("tx"),
          user_id: uid,
          created_at: nowIso,
        }));
        mutateDemo((prev) => ({
          ...prev,
          transactions: [...created, ...prev.transactions].sort((a, b) =>
            b.occurred_on.localeCompare(a.occurred_on)
          ),
        }));
        return created.length;
      }
      const supabase = getSupabaseBrowserClient();
      if (!supabase || !dataset?.profile) return 0;
      const rows = inputs.map((item) => ({ ...item, user_id: dataset.profile.id }));
      const { data, error: err } = await supabase.from("transactions").insert(rows).select();
      if (err) throw err;
      const normalized = (data ?? []).map((t) => ({ ...t, amount: Number(t.amount) }));
      setDataset((prev) =>
        prev
          ? {
              ...prev,
              transactions: [...normalized, ...prev.transactions].sort((a, b) =>
                b.occurred_on.localeCompare(a.occurred_on)
              ),
            }
          : prev
      );
      return normalized.length;
    },
    [mode, dataset?.profile, mutateDemo]
  );

  const updateTransaction = useCallback(
    async (id: string, patch: Partial<Transaction>) => {
      if (mode === "demo") {
        mutateDemo((prev) => ({
          ...prev,
          transactions: prev.transactions
            .map((t) => (t.id === id ? { ...t, ...patch } : t))
            .sort((a, b) => b.occurred_on.localeCompare(a.occurred_on)),
        }));
        return;
      }
      const supabase = getSupabaseBrowserClient();
      if (!supabase) return;
      const { error: err } = await supabase.from("transactions").update(patch).eq("id", id);
      if (err) throw err;
      setDataset((prev) =>
        prev
          ? {
              ...prev,
              transactions: prev.transactions
                .map((t) => (t.id === id ? { ...t, ...patch } : t))
                .sort((a, b) => b.occurred_on.localeCompare(a.occurred_on)),
            }
          : prev
      );
    },
    [mode, mutateDemo]
  );

  const deleteTransaction = useCallback(
    async (id: string) => {
      if (mode === "demo") {
        mutateDemo((prev) => ({
          ...prev,
          transactions: prev.transactions.filter((t) => t.id !== id),
        }));
        return;
      }
      const supabase = getSupabaseBrowserClient();
      if (!supabase) return;
      const { error: err } = await supabase.from("transactions").delete().eq("id", id);
      if (err) throw err;
      setDataset((prev) =>
        prev
          ? {
              ...prev,
              transactions: prev.transactions.filter((t) => t.id !== id),
            }
          : prev
      );
    },
    [mode, mutateDemo]
  );

  const upsertBudget = useCallback(
    async (categoryId: string, monthKey: string, limitAmount: number) => {
      if (mode === "demo") {
        mutateDemo((prev) => {
          const existing = prev.budgets.find(
            (b) => b.category_id === categoryId && b.month_key === monthKey
          );
          if (existing) {
            return {
              ...prev,
              budgets: prev.budgets.map((b) =>
                b.id === existing.id ? { ...b, limit_amount: limitAmount } : b
              ),
            };
          }
          const created: Budget = {
            id: makeLocalId("bud"),
            user_id: prev.profile.id,
            category_id: categoryId,
            month_key: monthKey,
            limit_amount: limitAmount,
            created_at: new Date().toISOString(),
          };
          return { ...prev, budgets: [...prev.budgets, created] };
        });
        return;
      }
      const supabase = getSupabaseBrowserClient();
      if (!supabase || !dataset?.profile) return;
      const { data, error: err } = await supabase
        .from("budgets")
        .upsert(
          {
            user_id: dataset.profile.id,
            category_id: categoryId,
            month_key: monthKey,
            limit_amount: limitAmount,
          },
          { onConflict: "user_id,category_id,month_key" }
        )
        .select()
        .single();
      if (err) throw err;
      setDataset((prev) => {
        if (!prev) return prev;
        const normalized = { ...data, limit_amount: Number(data.limit_amount) };
        const exists = prev.budgets.some((b) => b.id === normalized.id);
        return {
          ...prev,
          budgets: exists
            ? prev.budgets.map((b) => (b.id === normalized.id ? normalized : b))
            : [...prev.budgets, normalized],
        };
      });
    },
    [mode, dataset?.profile, mutateDemo]
  );

  const deleteBudget = useCallback(
    async (id: string) => {
      if (mode === "demo") {
        mutateDemo((prev) => ({
          ...prev,
          budgets: prev.budgets.filter((b) => b.id !== id),
        }));
        return;
      }
      const supabase = getSupabaseBrowserClient();
      if (!supabase) return;
      const { error: err } = await supabase.from("budgets").delete().eq("id", id);
      if (err) throw err;
      setDataset((prev) =>
        prev ? { ...prev, budgets: prev.budgets.filter((b) => b.id !== id) } : prev
      );
    },
    [mode, mutateDemo]
  );

  // --- Recurring Rules CRUD (TSK-53) ---

  const addRecurringRule = useCallback(
    async (input: Omit<RecurringRule, "id" | "user_id" | "created_at">) => {
      if (mode === "demo") {
        const created: RecurringRule = {
          ...input,
          id: makeLocalId("rec"),
          user_id: dataset?.profile.id ?? "demo-user-001",
          created_at: new Date().toISOString(),
        };
        mutateDemo((prev) => ({
          ...prev,
          recurringRules: [...prev.recurringRules, created].sort((a, b) =>
            a.next_due_date.localeCompare(b.next_due_date)
          ),
        }));
        return;
      }
      const supabase = getSupabaseBrowserClient();
      if (!supabase || !dataset?.profile) return;
      const { data, error: err } = await supabase
        .from("recurring_rules")
        .insert({ ...input, user_id: dataset.profile.id })
        .select()
        .single();
      if (err) throw err;
      setDataset((prev) =>
        prev
          ? {
              ...prev,
              recurringRules: [
                ...prev.recurringRules,
                { ...data, amount: Number(data.amount) },
              ].sort((a, b) => a.next_due_date.localeCompare(b.next_due_date)),
            }
          : prev
      );
    },
    [mode, dataset?.profile, mutateDemo]
  );

  const updateRecurringRule = useCallback(
    async (id: string, patch: Partial<RecurringRule>) => {
      if (mode === "demo") {
        mutateDemo((prev) => ({
          ...prev,
          recurringRules: prev.recurringRules
            .map((r) => (r.id === id ? { ...r, ...patch } : r))
            .sort((a, b) => a.next_due_date.localeCompare(b.next_due_date)),
        }));
        return;
      }
      const supabase = getSupabaseBrowserClient();
      if (!supabase) return;
      const { error: err } = await supabase.from("recurring_rules").update(patch).eq("id", id);
      if (err) throw err;
      setDataset((prev) =>
        prev
          ? {
              ...prev,
              recurringRules: prev.recurringRules
                .map((r) => (r.id === id ? { ...r, ...patch } : r))
                .sort((a, b) => a.next_due_date.localeCompare(b.next_due_date)),
            }
          : prev
      );
    },
    [mode, mutateDemo]
  );

  const deleteRecurringRule = useCallback(
    async (id: string) => {
      if (mode === "demo") {
        mutateDemo((prev) => ({
          ...prev,
          recurringRules: prev.recurringRules.filter((r) => r.id !== id),
        }));
        return;
      }
      const supabase = getSupabaseBrowserClient();
      if (!supabase) return;
      const { error: err } = await supabase.from("recurring_rules").delete().eq("id", id);
      if (err) throw err;
      setDataset((prev) =>
        prev ? { ...prev, recurringRules: prev.recurringRules.filter((r) => r.id !== id) } : prev
      );
    },
    [mode, mutateDemo]
  );

  const logRecurringRuleNow = useCallback(
    async (rule: RecurringRule) => {
      await addTransaction({
        account_id: rule.account_id,
        transfer_to_account_id: rule.transfer_to_account_id,
        category_id: rule.category_id,
        type: rule.type,
        amount: rule.amount,
        occurred_on: rule.next_due_date,
        merchant: rule.title,
        notes: rule.notes ? `${rule.notes} (Recurring)` : "Logged from recurring schedule",
        payment_method: rule.payment_method,
      });
      const nextDate = advanceDueDate(rule.next_due_date, rule.cadence);
      await updateRecurringRule(rule.id, { next_due_date: nextDate });
    },
    [addTransaction, updateRecurringRule]
  );

  // --- Savings Goals CRUD (TSK-55) ---

  const addGoal = useCallback(
    async (input: Omit<SavingsGoal, "id" | "user_id" | "created_at">) => {
      if (mode === "demo") {
        const created: SavingsGoal = {
          ...input,
          id: makeLocalId("goal"),
          user_id: dataset?.profile.id ?? "demo-user-001",
          created_at: new Date().toISOString(),
        };
        mutateDemo((prev) => ({ ...prev, goals: [...prev.goals, created] }));
        return;
      }
      const supabase = getSupabaseBrowserClient();
      if (!supabase || !dataset?.profile) return;
      const { data, error: err } = await supabase
        .from("goals")
        .insert({ ...input, user_id: dataset.profile.id })
        .select()
        .single();
      if (err) throw err;
      setDataset((prev) =>
        prev
          ? {
              ...prev,
              goals: [
                ...prev.goals,
                {
                  ...data,
                  target_amount: Number(data.target_amount),
                  current_amount: Number(data.current_amount),
                },
              ],
            }
          : prev
      );
    },
    [mode, dataset?.profile, mutateDemo]
  );

  const updateGoal = useCallback(
    async (id: string, patch: Partial<SavingsGoal>) => {
      if (mode === "demo") {
        mutateDemo((prev) => ({
          ...prev,
          goals: prev.goals.map((g) => (g.id === id ? { ...g, ...patch } : g)),
        }));
        return;
      }
      const supabase = getSupabaseBrowserClient();
      if (!supabase) return;
      const { error: err } = await supabase.from("goals").update(patch).eq("id", id);
      if (err) throw err;
      setDataset((prev) =>
        prev
          ? {
              ...prev,
              goals: prev.goals.map((g) => (g.id === id ? { ...g, ...patch } : g)),
            }
          : prev
      );
    },
    [mode, mutateDemo]
  );

  const deleteGoal = useCallback(
    async (id: string) => {
      if (mode === "demo") {
        mutateDemo((prev) => ({
          ...prev,
          goals: prev.goals.filter((g) => g.id !== id),
        }));
        return;
      }
      const supabase = getSupabaseBrowserClient();
      if (!supabase) return;
      const { error: err } = await supabase.from("goals").delete().eq("id", id);
      if (err) throw err;
      setDataset((prev) =>
        prev ? { ...prev, goals: prev.goals.filter((g) => g.id !== id) } : prev
      );
    },
    [mode, mutateDemo]
  );

  const contributeToGoal = useCallback(
    async (id: string, deltaAmount: number) => {
      const target = dataset?.goals.find((g) => g.id === id);
      if (!target) return;
      const nextAmount = Math.max(0, Math.round((target.current_amount + deltaAmount) * 100) / 100);
      await updateGoal(id, { current_amount: nextAmount });
    },
    [dataset?.goals, updateGoal]
  );

  // --- Loans & EMIs CRUD (TSK-65) ---

  const addLoan = useCallback(
    async (input: Omit<Loan, "id" | "user_id" | "created_at">) => {
      if (mode === "demo") {
        const created: Loan = {
          ...input,
          id: makeLocalId("loan"),
          user_id: dataset?.profile.id ?? "demo-user-001",
          created_at: new Date().toISOString(),
        };
        mutateDemo((prev) => ({ ...prev, loans: [...prev.loans, created] }));
        return;
      }
      const supabase = getSupabaseBrowserClient();
      if (!supabase || !dataset?.profile) return;
      const { data, error: err } = await supabase
        .from("loans")
        .insert({ ...input, user_id: dataset.profile.id })
        .select()
        .single();
      if (err) throw err;
      setDataset((prev) =>
        prev
          ? {
              ...prev,
              loans: [
                ...prev.loans,
                {
                  ...data,
                  principal_amount: Number(data.principal_amount),
                  interest_rate: Number(data.interest_rate),
                  tenure_months: Number(data.tenure_months),
                  emi_day: Number(data.emi_day),
                  emis_paid: Number(data.emis_paid),
                  prepayments_made: Number(data.prepayments_made),
                },
              ],
            }
          : prev
      );
    },
    [mode, dataset?.profile, mutateDemo]
  );

  const updateLoan = useCallback(
    async (id: string, patch: Partial<Loan>) => {
      if (mode === "demo") {
        mutateDemo((prev) => ({
          ...prev,
          loans: prev.loans.map((l) => (l.id === id ? { ...l, ...patch } : l)),
        }));
        return;
      }
      const supabase = getSupabaseBrowserClient();
      if (!supabase) return;
      const { error: err } = await supabase.from("loans").update(patch).eq("id", id);
      if (err) throw err;
      setDataset((prev) =>
        prev
          ? {
              ...prev,
              loans: prev.loans.map((l) => (l.id === id ? { ...l, ...patch } : l)),
            }
          : prev
      );
    },
    [mode, mutateDemo]
  );

  const deleteLoan = useCallback(
    async (id: string) => {
      if (mode === "demo") {
        mutateDemo((prev) => ({
          ...prev,
          loans: prev.loans.filter((l) => l.id !== id),
        }));
        return;
      }
      const supabase = getSupabaseBrowserClient();
      if (!supabase) return;
      const { error: err } = await supabase.from("loans").delete().eq("id", id);
      if (err) throw err;
      setDataset((prev) =>
        prev ? { ...prev, loans: prev.loans.filter((l) => l.id !== id) } : prev
      );
    },
    [mode, mutateDemo]
  );

  const resolveOrCreateLoanCategoryId = useCallback(async (): Promise<string | null> => {
    const existing = dataset?.categories.find(
      (c) =>
        c.type === "expense" &&
        (c.name.toLowerCase().includes("loan") || c.name.toLowerCase().includes("emi"))
    );
    if (existing) return existing.id;

    if (mode === "demo") {
      const created: Category = {
        id: makeLocalId("cat"),
        user_id: dataset?.profile.id ?? "demo-user-001",
        name: "Loans & EMIs",
        type: "expense",
        icon: "building-2",
        color: "#7B3F3F",
        is_default: true,
      };
      mutateDemo((prev) => ({ ...prev, categories: [...prev.categories, created] }));
      return created.id;
    }

    const supabase = getSupabaseBrowserClient();
    if (!supabase || !dataset?.profile) return null;
    const { data, error: err } = await supabase
      .from("categories")
      .insert({
        user_id: dataset.profile.id,
        name: "Loans & EMIs",
        type: "expense",
        icon: "building-2",
        color: "#7B3F3F",
        is_default: true,
      })
      .select()
      .single();
    if (err || !data) return null;
    setDataset((prev) => (prev ? { ...prev, categories: [...prev.categories, data] } : prev));
    return data.id;
  }, [dataset?.categories, dataset?.profile, mode, mutateDemo]);

  const logLoanEmiPayment = useCallback(
    async (
      loan: Loan,
      options?: {
        accountId?: string;
        categoryId?: string | null;
        amount?: number;
        occurredOn?: string;
        merchant?: string;
        paymentMethod?: string;
        notes?: string;
      }
    ) => {
      const summary = computeLoanSummary(loan);
      const payAmount =
        options?.amount && options.amount > 0 ? options.amount : summary.monthlyEmi;
      if (summary.isPaidOff || payAmount <= 0) return;

      const payAccountId =
        options?.accountId ||
        loan.linked_account_id ||
        dataset?.accounts.find((a) => !a.is_archived && a.type === "bank")?.id ||
        dataset?.accounts.find((a) => !a.is_archived)?.id;

      const loanCatId = options?.categoryId ?? (await resolveOrCreateLoanCategoryId());

      if (payAccountId) {
        await addTransaction({
          account_id: payAccountId,
          transfer_to_account_id: null,
          category_id: loanCatId,
          type: "expense",
          amount: Math.round(payAmount * 100) / 100,
          occurred_on: options?.occurredOn || getTodayISO(),
          merchant: options?.merchant?.trim() || `${loan.name} — Monthly EMI`,
          notes:
            options?.notes?.trim() ||
            `${loan.lender || "Loan"} EMI #${loan.emis_paid + 1} (${loan.interest_rate}% p.a.)`,
          payment_method: options?.paymentMethod || "Auto-Debit / NACH",
        });
      }

      const nextEmisPaid = loan.emis_paid + 1;
      const afterSummary = computeLoanSummary({ ...loan, emis_paid: nextEmisPaid });
      await updateLoan(loan.id, {
        emis_paid: nextEmisPaid,
        is_closed: afterSummary.remainingPrincipal <= 0.5,
      });
    },
    [dataset?.accounts, resolveOrCreateLoanCategoryId, addTransaction, updateLoan]
  );

  const recordLoanPrepayment = useCallback(
    async (
      loan: Loan,
      extraAmount: number,
      alsoLogExpense: boolean,
      options?: {
        accountId?: string;
        categoryId?: string | null;
        occurredOn?: string;
        merchant?: string;
        paymentMethod?: string;
        notes?: string;
      }
    ) => {
      const cleanAmt = Math.max(0, Math.round(extraAmount * 100) / 100);
      if (cleanAmt <= 0) return;

      if (alsoLogExpense) {
        const payAccountId =
          options?.accountId ||
          loan.linked_account_id ||
          dataset?.accounts.find((a) => !a.is_archived && a.type === "bank")?.id ||
          dataset?.accounts.find((a) => !a.is_archived)?.id;
        const loanCatId = options?.categoryId ?? (await resolveOrCreateLoanCategoryId());
        if (payAccountId) {
          const isFriendly = loan.loan_type === "friends_family";
          await addTransaction({
            account_id: payAccountId,
            transfer_to_account_id: null,
            category_id: loanCatId,
            type: "expense",
            amount: cleanAmt,
            occurred_on: options?.occurredOn || getTodayISO(),
            merchant:
              options?.merchant?.trim() ||
              (isFriendly ? `${loan.name} — Repayment` : `${loan.name} — Principal Prepayment`),
            notes:
              options?.notes?.trim() ||
              (isFriendly
                ? `Repayment to ${loan.lender || "Friend / Family"}`
                : `Part-prepayment to ${loan.lender || "Lender"}`),
            payment_method:
              options?.paymentMethod || (isFriendly ? "UPI" : "Bank Transfer (NEFT/IMPS)"),
          });
        }
      }

      const nextPrepay = Math.round((loan.prepayments_made + cleanAmt) * 100) / 100;
      const afterSummary = computeLoanSummary({ ...loan, prepayments_made: nextPrepay });
      await updateLoan(loan.id, {
        prepayments_made: nextPrepay,
        is_closed: afterSummary.remainingPrincipal <= 0.5,
      });
    },
    [dataset?.accounts, resolveOrCreateLoanCategoryId, addTransaction, updateLoan]
  );

  const closeLoanFull = useCallback(
    async (
      loan: Loan,
      payoffAmount: number,
      alsoLogExpense: boolean,
      options?: {
        accountId?: string;
        categoryId?: string | null;
        occurredOn?: string;
        merchant?: string;
        paymentMethod?: string;
        notes?: string;
      }
    ) => {
      const currentSummary = computeLoanSummary(loan);
      const cleanPayoff = Math.max(
        0,
        Math.round((payoffAmount > 0 ? payoffAmount : currentSummary.remainingPrincipal) * 100) /
          100
      );

      if (alsoLogExpense && cleanPayoff > 0) {
        const payAccountId =
          options?.accountId ||
          loan.linked_account_id ||
          dataset?.accounts.find((a) => !a.is_archived && a.type === "bank")?.id ||
          dataset?.accounts.find((a) => !a.is_archived)?.id;
        const loanCatId = options?.categoryId ?? (await resolveOrCreateLoanCategoryId());
        if (payAccountId) {
          const isFriendly = loan.loan_type === "friends_family";
          await addTransaction({
            account_id: payAccountId,
            transfer_to_account_id: null,
            category_id: loanCatId,
            type: "expense",
            amount: cleanPayoff,
            occurred_on: options?.occurredOn || getTodayISO(),
            merchant:
              options?.merchant?.trim() ||
              (isFriendly ? `${loan.name} — Full Settlement` : `${loan.name} — Full Loan Closure`),
            notes:
              options?.notes?.trim() ||
              (isFriendly
                ? `Full settlement with ${loan.lender || "Friend / Family"}`
                : `Full foreclosure / closure with ${loan.lender || "Lender"}`),
            payment_method:
              options?.paymentMethod || (isFriendly ? "UPI" : "Bank Transfer (NEFT/IMPS)"),
          });
        }
      }

      const finalPrepay =
        Math.round((loan.prepayments_made + currentSummary.remainingPrincipal) * 100) / 100;
      await updateLoan(loan.id, {
        prepayments_made: finalPrepay,
        is_closed: true,
      });
    },
    [dataset?.accounts, resolveOrCreateLoanCategoryId, addTransaction, updateLoan]
  );

  const accounts = dataset?.accounts ?? [];
  const categories = dataset?.categories ?? [];
  const transactions = dataset?.transactions ?? [];
  const budgets = dataset?.budgets ?? [];
  const recurringRules = dataset?.recurringRules ?? [];
  const goals = dataset?.goals ?? [];
  const loans = dataset?.loans ?? [];

  const accountsWithBalances = useMemo(
    () => computeAccountsWithBalances(accounts, transactions),
    [accounts, transactions]
  );

  const value = useMemo<FinanceContextValue>(
    () => ({
      mode,
      supabaseConfigured,
      loading,
      error,
      profile: dataset?.profile ?? null,
      accounts,
      accountsWithBalances,
      categories,
      transactions,
      budgets,
      recurringRules,
      goals,
      loans,
      signIn,
      signUp,
      requestPasswordReset,
      updatePassword,
      signOut,
      enterDemoMode,
      resetDemoData,
      refreshData,
      updateProfile,
      addAccount,
      updateAccount,
      deleteAccount,
      addCategory,
      deleteCategory,
      addTransaction,
      addTransactionsBulk,
      updateTransaction,
      deleteTransaction,
      upsertBudget,
      deleteBudget,
      addRecurringRule,
      updateRecurringRule,
      deleteRecurringRule,
      logRecurringRuleNow,
      addGoal,
      updateGoal,
      deleteGoal,
      contributeToGoal,
      addLoan,
      updateLoan,
      deleteLoan,
      logLoanEmiPayment,
      recordLoanPrepayment,
      closeLoanFull,
    }),
    [
      mode,
      supabaseConfigured,
      loading,
      error,
      dataset?.profile,
      accounts,
      accountsWithBalances,
      categories,
      transactions,
      budgets,
      recurringRules,
      goals,
      loans,
      signIn,
      signUp,
      requestPasswordReset,
      updatePassword,
      signOut,
      enterDemoMode,
      resetDemoData,
      refreshData,
      updateProfile,
      addAccount,
      updateAccount,
      deleteAccount,
      addCategory,
      deleteCategory,
      addTransaction,
      addTransactionsBulk,
      updateTransaction,
      deleteTransaction,
      upsertBudget,
      deleteBudget,
      addRecurringRule,
      updateRecurringRule,
      deleteRecurringRule,
      logRecurringRuleNow,
      addGoal,
      updateGoal,
      deleteGoal,
      contributeToGoal,
      addLoan,
      updateLoan,
      deleteLoan,
      logLoanEmiPayment,
      recordLoanPrepayment,
      closeLoanFull,
    ]
  );

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
}

export function useFinance() {
  const ctx = useContext(FinanceContext);
  if (!ctx) throw new Error("useFinance must be used inside FinanceProvider");
  return ctx;
}

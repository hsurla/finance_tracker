import type { FinanceDataset } from "@/types/finance";
import { getMonthKey } from "./format";
import { formatISODateLocal } from "./analytics";

function dateInOffsetMonth(monthOffset: number, day: number): string {
  const now = new Date();
  const target = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
  const maxDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  const safeDay = Math.min(day, maxDay);
  return `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, "0")}-${String(
    safeDay
  ).padStart(2, "0")}`;
}

function dateOffsetDays(daysFromToday: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromToday);
  return formatISODateLocal(d);
}

export function createDemoDataset(): FinanceDataset {
  const userId = "demo-user-001";
  const nowIso = new Date().toISOString();
  const currentMonth = getMonthKey();
  const todayDay = new Date().getDate();
  // Pick a due day ~4 days from today so the credit card due countdown looks crisp & live
  const sampleDueDay = ((todayDay + 3) % 28) + 1;
  const sampleStmtDay = ((sampleDueDay + 12) % 28) + 1;

  const accounts = [
    {
      id: "acc-hdfc",
      user_id: userId,
      name: "HDFC Preferred Savings",
      type: "bank" as const,
      institution: "HDFC Bank",
      opening_balance: 245000,
      color: "#0F4C3A",
      is_archived: false,
      credit_limit: null,
      statement_day: null,
      due_day: null,
      created_at: nowIso,
    },
    {
      id: "acc-sbi",
      user_id: userId,
      name: "Emergency Reserve & FD",
      type: "investment" as const,
      institution: "SBI / Liquid Mutual Fund",
      opening_balance: 320000,
      color: "#1B6B54",
      is_archived: false,
      credit_limit: null,
      statement_day: null,
      due_day: null,
      created_at: nowIso,
    },
    {
      id: "acc-upi",
      user_id: userId,
      name: "Daily UPI & Cash",
      type: "upi_wallet" as const,
      institution: "GPay / Wallet",
      opening_balance: 18500,
      color: "#B58931",
      is_archived: false,
      credit_limit: null,
      statement_day: null,
      due_day: null,
      created_at: nowIso,
    },
    {
      id: "acc-icici-cc",
      user_id: userId,
      name: "ICICI Sapphiro Card",
      type: "credit_card" as const,
      institution: "ICICI Bank",
      opening_balance: -8400,
      color: "#7B3F3F",
      is_archived: false,
      credit_limit: 200000,
      statement_day: sampleStmtDay,
      due_day: sampleDueDay,
      created_at: nowIso,
    },
  ];

  const categories = [
    { id: "cat-salary", user_id: userId, name: "Salary", type: "income" as const, icon: "briefcase", color: "#0F6B4E", is_default: true },
    { id: "cat-freelance", user_id: userId, name: "Consulting & Bonus", type: "income" as const, icon: "sparkles", color: "#2B7A63", is_default: true },
    { id: "cat-dividends", user_id: userId, name: "Investments & Interest", type: "income" as const, icon: "trending-up", color: "#B58931", is_default: true },
    { id: "cat-rewards", user_id: userId, name: "Rewards & Cashback", type: "income" as const, icon: "gift", color: "#D99B26", is_default: true },
    { id: "cat-rent", user_id: userId, name: "Housing & Rent", type: "expense" as const, icon: "home", color: "#0F4C3A", is_default: true },
    { id: "cat-loans", user_id: userId, name: "Loans & EMIs", type: "expense" as const, icon: "building-2", color: "#7B3F3F", is_default: true },
    { id: "cat-groceries", user_id: userId, name: "Groceries & Essentials", type: "expense" as const, icon: "shopping-basket", color: "#2D6A4F", is_default: true },
    { id: "cat-dining", user_id: userId, name: "Dining & Coffee", type: "expense" as const, icon: "utensils", color: "#C59B42", is_default: true },
    { id: "cat-transport", user_id: userId, name: "Transport & Fuel", type: "expense" as const, icon: "car", color: "#3D6A8A", is_default: true },
    { id: "cat-utilities", user_id: userId, name: "Utilities & Broadband", type: "expense" as const, icon: "zap", color: "#6E5A8A", is_default: true },
    { id: "cat-health", user_id: userId, name: "Healthcare & Wellness", type: "expense" as const, icon: "heart-pulse", color: "#B85C5C", is_default: true },
    { id: "cat-shopping", user_id: userId, name: "Shopping & Lifestyle", type: "expense" as const, icon: "shopping-bag", color: "#A6633C", is_default: true },
    { id: "cat-subs", user_id: userId, name: "Subscriptions", type: "expense" as const, icon: "repeat", color: "#52796F", is_default: true },
    { id: "cat-travel", user_id: userId, name: "Travel & Leisure", type: "expense" as const, icon: "plane", color: "#2E7D7B", is_default: true },
  ];

  const transactions = [
    // Current month (offset 0)
    { id: "tx-01", user_id: userId, account_id: "acc-hdfc", transfer_to_account_id: null, category_id: "cat-salary", type: "income" as const, amount: 128000, occurred_on: dateInOffsetMonth(0, 1), merchant: "Monthly Payroll Credit", notes: "Net salary after TDS & PF", payment_method: "Bank Transfer (NEFT/IMPS)", created_at: nowIso },
    { id: "tx-02", user_id: userId, account_id: "acc-hdfc", transfer_to_account_id: null, category_id: "cat-rent", type: "expense" as const, amount: 26500, occurred_on: dateInOffsetMonth(0, 2), merchant: "Prestige Residency Rent", notes: "Monthly apartment lease + maintenance", payment_method: "Bank Transfer (NEFT/IMPS)", created_at: nowIso },
    { id: "tx-03", user_id: userId, account_id: "acc-hdfc", transfer_to_account_id: "acc-sbi", category_id: null, type: "transfer" as const, amount: 25000, occurred_on: dateInOffsetMonth(0, 3), merchant: "Monthly SIP & Reserve Transfer", notes: "Automated wealth transfer to SBI Liquid", payment_method: "Auto-Debit / NACH", created_at: nowIso },
    { id: "tx-04", user_id: userId, account_id: "acc-upi", transfer_to_account_id: null, category_id: "cat-groceries", type: "expense" as const, amount: 4680, occurred_on: dateInOffsetMonth(0, 4), merchant: "BigBasket & Organic Market", notes: "Weekly pantry restock & fresh produce", payment_method: "UPI", created_at: nowIso },
    { id: "tx-05", user_id: userId, account_id: "acc-icici-cc", transfer_to_account_id: null, category_id: "cat-utilities", type: "expense" as const, amount: 3420, occurred_on: dateInOffsetMonth(0, 5), merchant: "BESCOM Power & ACT Fibernet", notes: "Electricity + 300Mbps fiber bill", payment_method: "Credit Card", created_at: nowIso },
    { id: "tx-06", user_id: userId, account_id: "acc-upi", transfer_to_account_id: null, category_id: "cat-dining", type: "expense" as const, amount: 1850, occurred_on: dateInOffsetMonth(0, 6), merchant: "Third Wave Coffee & Dinner", notes: "Team catch-up & evening coffee", payment_method: "UPI", created_at: nowIso },
    { id: "tx-07", user_id: userId, account_id: "acc-hdfc", transfer_to_account_id: null, category_id: "cat-freelance", type: "income" as const, amount: 24500, occurred_on: dateInOffsetMonth(0, 7), merchant: "Product Advisory Retainer", notes: "Weekend architecture consultation", payment_method: "Bank Transfer (NEFT/IMPS)", created_at: nowIso },
    { id: "tx-08", user_id: userId, account_id: "acc-icici-cc", transfer_to_account_id: null, category_id: "cat-transport", type: "expense" as const, amount: 4100, occurred_on: dateInOffsetMonth(0, 8), merchant: "IndianOil Fuel & Uber Premier", notes: "Full tank + airport rides", payment_method: "Credit Card", created_at: nowIso },
    { id: "tx-09", user_id: userId, account_id: "acc-icici-cc", transfer_to_account_id: null, category_id: "cat-subs", type: "expense" as const, amount: 1999, occurred_on: dateInOffsetMonth(0, 9), merchant: "Apple One, Notion & YouTube", notes: "Monthly digital subscriptions", payment_method: "Credit Card", created_at: nowIso },
    { id: "tx-10", user_id: userId, account_id: "acc-upi", transfer_to_account_id: null, category_id: "cat-groceries", type: "expense" as const, amount: 3920, occurred_on: dateInOffsetMonth(0, 11), merchant: "Blinkit & Fresh Mart", notes: "Household groceries & dairy", payment_method: "UPI", created_at: nowIso },
    { id: "tx-11", user_id: userId, account_id: "acc-icici-cc", transfer_to_account_id: null, category_id: "cat-shopping", type: "expense" as const, amount: 7850, occurred_on: dateInOffsetMonth(0, 12), merchant: "Uniqlo & Westside", notes: "Workwear linen shirts & essentials", payment_method: "Credit Card", created_at: nowIso },
    { id: "tx-12", user_id: userId, account_id: "acc-upi", transfer_to_account_id: null, category_id: "cat-health", type: "expense" as const, amount: 2600, occurred_on: dateInOffsetMonth(0, 14), merchant: "Cult.fit & Apollo Pharmacy", notes: "Wellness renewal + vitamins", payment_method: "UPI", created_at: nowIso },
    { id: "tx-13", user_id: userId, account_id: "acc-icici-cc", transfer_to_account_id: null, category_id: "cat-dining", type: "expense" as const, amount: 3640, occurred_on: dateInOffsetMonth(0, 15), merchant: "Burma Burma Family Dinner", notes: "Weekend dinner celebration", payment_method: "Credit Card", created_at: nowIso },
    { id: "tx-14", user_id: userId, account_id: "acc-hdfc", transfer_to_account_id: "acc-icici-cc", category_id: null, type: "transfer" as const, amount: 15000, occurred_on: dateInOffsetMonth(0, 16), merchant: "ICICI Credit Card Settlement", notes: "Partial statement auto-settlement", payment_method: "Bank Transfer (NEFT/IMPS)", created_at: nowIso },
    { id: "tx-15", user_id: userId, account_id: "acc-sbi", transfer_to_account_id: null, category_id: "cat-dividends", type: "income" as const, amount: 4250, occurred_on: dateInOffsetMonth(0, 18), merchant: "Quarterly Dividend Payout", notes: "Nifty 50 & Sovereign Gold Bond interest", payment_method: "Bank Transfer (NEFT/IMPS)", created_at: nowIso },

    // Month -1
    { id: "tx-m1-1", user_id: userId, account_id: "acc-hdfc", transfer_to_account_id: null, category_id: "cat-salary", type: "income" as const, amount: 128000, occurred_on: dateInOffsetMonth(-1, 1), merchant: "Monthly Payroll Credit", notes: "Net salary credit", payment_method: "Bank Transfer (NEFT/IMPS)", created_at: nowIso },
    { id: "tx-m1-2", user_id: userId, account_id: "acc-hdfc", transfer_to_account_id: null, category_id: "cat-rent", type: "expense" as const, amount: 26500, occurred_on: dateInOffsetMonth(-1, 2), merchant: "Prestige Residency Rent", notes: "Monthly lease", payment_method: "Bank Transfer (NEFT/IMPS)", created_at: nowIso },
    { id: "tx-m1-3", user_id: userId, account_id: "acc-upi", transfer_to_account_id: null, category_id: "cat-groceries", type: "expense" as const, amount: 10200, occurred_on: dateInOffsetMonth(-1, 8), merchant: "BigBasket & Local Market", notes: "Monthly groceries", payment_method: "UPI", created_at: nowIso },
    { id: "tx-m1-4", user_id: userId, account_id: "acc-icici-cc", transfer_to_account_id: null, category_id: "cat-travel", type: "expense" as const, amount: 14800, occurred_on: dateInOffsetMonth(-1, 15), merchant: "IndiGo & Coorg Homestay", notes: "Long weekend getaway", payment_method: "Credit Card", created_at: nowIso },
    { id: "tx-m1-5", user_id: userId, account_id: "acc-upi", transfer_to_account_id: null, category_id: "cat-dining", type: "expense" as const, amount: 6400, occurred_on: dateInOffsetMonth(-1, 19), merchant: "Restaurants & Cafes", notes: "Dining out across the month", payment_method: "UPI", created_at: nowIso },
    { id: "tx-m1-6", user_id: userId, account_id: "acc-hdfc", transfer_to_account_id: null, category_id: "cat-utilities", type: "expense" as const, amount: 4200, occurred_on: dateInOffsetMonth(-1, 22), merchant: "Electricity, Gas & Fiber", notes: "Monthly utilities", payment_method: "Auto-Debit / NACH", created_at: nowIso },
    { id: "tx-m1-7", user_id: userId, account_id: "acc-hdfc", transfer_to_account_id: null, category_id: "cat-freelance", type: "income" as const, amount: 16000, occurred_on: dateInOffsetMonth(-1, 25), merchant: "Design System Audit", notes: "Client milestone payment", payment_method: "Bank Transfer (NEFT/IMPS)", created_at: nowIso },

    // Month -2
    { id: "tx-m2-1", user_id: userId, account_id: "acc-hdfc", transfer_to_account_id: null, category_id: "cat-salary", type: "income" as const, amount: 124000, occurred_on: dateInOffsetMonth(-2, 1), merchant: "Monthly Payroll Credit", notes: "Net salary credit", payment_method: "Bank Transfer (NEFT/IMPS)", created_at: nowIso },
    { id: "tx-m2-2", user_id: userId, account_id: "acc-hdfc", transfer_to_account_id: null, category_id: "cat-rent", type: "expense" as const, amount: 26500, occurred_on: dateInOffsetMonth(-2, 3), merchant: "Prestige Residency Rent", notes: "Monthly lease", payment_method: "Bank Transfer (NEFT/IMPS)", created_at: nowIso },
    { id: "tx-m2-3", user_id: userId, account_id: "acc-upi", transfer_to_account_id: null, category_id: "cat-groceries", type: "expense" as const, amount: 9600, occurred_on: dateInOffsetMonth(-2, 10), merchant: "Monthly Groceries", notes: "Supermarket & produce", payment_method: "UPI", created_at: nowIso },
    { id: "tx-m2-4", user_id: userId, account_id: "acc-icici-cc", transfer_to_account_id: null, category_id: "cat-shopping", type: "expense" as const, amount: 12400, occurred_on: dateInOffsetMonth(-2, 14), merchant: "Sony Audio & Amazon", notes: "Noise-canceling headphones", payment_method: "Credit Card", created_at: nowIso },
    { id: "tx-m2-5", user_id: userId, account_id: "acc-upi", transfer_to_account_id: null, category_id: "cat-transport", type: "expense" as const, amount: 5300, occurred_on: dateInOffsetMonth(-2, 20), merchant: "Fuel & Commute", notes: "Fuel + metro card", payment_method: "UPI", created_at: nowIso },
    { id: "tx-m2-6", user_id: userId, account_id: "acc-hdfc", transfer_to_account_id: null, category_id: "cat-utilities", type: "expense" as const, amount: 3900, occurred_on: dateInOffsetMonth(-2, 24), merchant: "Monthly Utility Bills", notes: "Power + internet", payment_method: "Auto-Debit / NACH", created_at: nowIso },

    // Month -3
    { id: "tx-m3-1", user_id: userId, account_id: "acc-hdfc", transfer_to_account_id: null, category_id: "cat-salary", type: "income" as const, amount: 124000, occurred_on: dateInOffsetMonth(-3, 1), merchant: "Monthly Payroll Credit", notes: "Net salary credit", payment_method: "Bank Transfer (NEFT/IMPS)", created_at: nowIso },
    { id: "tx-m3-2", user_id: userId, account_id: "acc-hdfc", transfer_to_account_id: null, category_id: "cat-dividends", type: "income" as const, amount: 9500, occurred_on: dateInOffsetMonth(-3, 12), merchant: "Annual Equity Dividend", notes: "Portfolio dividend credit", payment_method: "Bank Transfer (NEFT/IMPS)", created_at: nowIso },
    { id: "tx-m3-3", user_id: userId, account_id: "acc-hdfc", transfer_to_account_id: null, category_id: "cat-rent", type: "expense" as const, amount: 26500, occurred_on: dateInOffsetMonth(-3, 2), merchant: "Prestige Residency Rent", notes: "Monthly lease", payment_method: "Bank Transfer (NEFT/IMPS)", created_at: nowIso },
    { id: "tx-m3-4", user_id: userId, account_id: "acc-upi", transfer_to_account_id: null, category_id: "cat-groceries", type: "expense" as const, amount: 11200, occurred_on: dateInOffsetMonth(-3, 11), merchant: "Groceries & Home", notes: "Monthly household essentials", payment_method: "UPI", created_at: nowIso },
    { id: "tx-m3-5", user_id: userId, account_id: "acc-icici-cc", transfer_to_account_id: null, category_id: "cat-health", type: "expense" as const, amount: 8500, occurred_on: dateInOffsetMonth(-3, 17), merchant: "Annual Health Checkup", notes: "Preventive diagnostics", payment_method: "Credit Card", created_at: nowIso },
    { id: "tx-m3-6", user_id: userId, account_id: "acc-upi", transfer_to_account_id: null, category_id: "cat-dining", type: "expense" as const, amount: 7200, occurred_on: dateInOffsetMonth(-3, 21), merchant: "Dining & Hosting", notes: "Friends dinner + cafes", payment_method: "UPI", created_at: nowIso },

    // Month -4
    { id: "tx-m4-1", user_id: userId, account_id: "acc-hdfc", transfer_to_account_id: null, category_id: "cat-salary", type: "income" as const, amount: 124000, occurred_on: dateInOffsetMonth(-4, 1), merchant: "Monthly Payroll Credit", notes: "Net salary credit", payment_method: "Bank Transfer (NEFT/IMPS)", created_at: nowIso },
    { id: "tx-m4-2", user_id: userId, account_id: "acc-hdfc", transfer_to_account_id: null, category_id: "cat-rent", type: "expense" as const, amount: 26500, occurred_on: dateInOffsetMonth(-4, 2), merchant: "Prestige Residency Rent", notes: "Monthly lease", payment_method: "Bank Transfer (NEFT/IMPS)", created_at: nowIso },
    { id: "tx-m4-3", user_id: userId, account_id: "acc-upi", transfer_to_account_id: null, category_id: "cat-groceries", type: "expense" as const, amount: 9800, occurred_on: dateInOffsetMonth(-4, 9), merchant: "Groceries & Market", notes: "Monthly groceries", payment_method: "UPI", created_at: nowIso },
    { id: "tx-m4-4", user_id: userId, account_id: "acc-icici-cc", transfer_to_account_id: null, category_id: "cat-shopping", type: "expense" as const, amount: 16500, occurred_on: dateInOffsetMonth(-4, 16), merchant: "Festive Gifting & Home Decor", notes: "Family gifts", payment_method: "Credit Card", created_at: nowIso },
    { id: "tx-m4-5", user_id: userId, account_id: "acc-upi", transfer_to_account_id: null, category_id: "cat-utilities", type: "expense" as const, amount: 4600, occurred_on: dateInOffsetMonth(-4, 23), merchant: "Utilities & Broadband", notes: "Electricity + fiber", payment_method: "UPI", created_at: nowIso },

    // Month -5
    { id: "tx-m5-1", user_id: userId, account_id: "acc-hdfc", transfer_to_account_id: null, category_id: "cat-salary", type: "income" as const, amount: 120000, occurred_on: dateInOffsetMonth(-5, 1), merchant: "Monthly Payroll Credit", notes: "Net salary credit", payment_method: "Bank Transfer (NEFT/IMPS)", created_at: nowIso },
    { id: "tx-m5-2", user_id: userId, account_id: "acc-hdfc", transfer_to_account_id: null, category_id: "cat-freelance", type: "income" as const, amount: 18000, occurred_on: dateInOffsetMonth(-5, 14), merchant: "Technical Workshop", notes: "Guest session fee", payment_method: "Bank Transfer (NEFT/IMPS)", created_at: nowIso },
    { id: "tx-m5-3", user_id: userId, account_id: "acc-hdfc", transfer_to_account_id: null, category_id: "cat-rent", type: "expense" as const, amount: 26500, occurred_on: dateInOffsetMonth(-5, 2), merchant: "Prestige Residency Rent", notes: "Monthly lease", payment_method: "Bank Transfer (NEFT/IMPS)", created_at: nowIso },
    { id: "tx-m5-4", user_id: userId, account_id: "acc-upi", transfer_to_account_id: null, category_id: "cat-groceries", type: "expense" as const, amount: 10500, occurred_on: dateInOffsetMonth(-5, 12), merchant: "Groceries & Essentials", notes: "Monthly groceries", payment_method: "UPI", created_at: nowIso },
    { id: "tx-m5-5", user_id: userId, account_id: "acc-icici-cc", transfer_to_account_id: null, category_id: "cat-dining", type: "expense" as const, amount: 8900, occurred_on: dateInOffsetMonth(-5, 19), merchant: "Dining & Gatherings", notes: "Weekend dining", payment_method: "Credit Card", created_at: nowIso },
    { id: "tx-m5-6", user_id: userId, account_id: "acc-upi", transfer_to_account_id: null, category_id: "cat-transport", type: "expense" as const, amount: 5200, occurred_on: dateInOffsetMonth(-5, 24), merchant: "Fuel & Cabs", notes: "City commute", payment_method: "UPI", created_at: nowIso },
  ];

  const budgets = [
    { id: "bud-1", user_id: userId, category_id: "cat-rent", month_key: currentMonth, limit_amount: 27000, created_at: nowIso },
    { id: "bud-2", user_id: userId, category_id: "cat-groceries", month_key: currentMonth, limit_amount: 11000, created_at: nowIso },
    { id: "bud-3", user_id: userId, category_id: "cat-dining", month_key: currentMonth, limit_amount: 6000, created_at: nowIso },
    { id: "bud-4", user_id: userId, category_id: "cat-shopping", month_key: currentMonth, limit_amount: 7500, created_at: nowIso },
    { id: "bud-5", user_id: userId, category_id: "cat-transport", month_key: currentMonth, limit_amount: 5500, created_at: nowIso },
    { id: "bud-6", user_id: userId, category_id: "cat-utilities", month_key: currentMonth, limit_amount: 4500, created_at: nowIso },
  ];

  const recurringRules = [
    {
      id: "rec-1",
      user_id: userId,
      title: "ACT Fibernet & BESCOM Power",
      type: "expense" as const,
      account_id: "acc-icici-cc",
      transfer_to_account_id: null,
      category_id: "cat-utilities",
      amount: 3450,
      cadence: "monthly" as const,
      next_due_date: dateOffsetDays(2),
      payment_method: "Credit Card",
      notes: "Monthly broadband & power bill",
      is_active: true,
      created_at: nowIso,
    },
    {
      id: "rec-2",
      user_id: userId,
      title: "Apple One, Notion & YouTube Premium",
      type: "expense" as const,
      account_id: "acc-icici-cc",
      transfer_to_account_id: null,
      category_id: "cat-subs",
      amount: 1999,
      cadence: "monthly" as const,
      next_due_date: dateOffsetDays(5),
      payment_method: "Credit Card",
      notes: "Digital subscriptions bundle",
      is_active: true,
      created_at: nowIso,
    },
    {
      id: "rec-3",
      user_id: userId,
      title: "Prestige Residency Rent",
      type: "expense" as const,
      account_id: "acc-hdfc",
      transfer_to_account_id: null,
      category_id: "cat-rent",
      amount: 26500,
      cadence: "monthly" as const,
      next_due_date: dateInOffsetMonth(1, 2),
      payment_method: "Bank Transfer (NEFT/IMPS)",
      notes: "Monthly apartment lease",
      is_active: true,
      created_at: nowIso,
    },
    {
      id: "rec-4",
      user_id: userId,
      title: "Monthly SIP & Emergency Transfer",
      type: "transfer" as const,
      account_id: "acc-hdfc",
      transfer_to_account_id: "acc-sbi",
      category_id: null,
      amount: 25000,
      cadence: "monthly" as const,
      next_due_date: dateInOffsetMonth(1, 3),
      payment_method: "Auto-Debit / NACH",
      notes: "Automated Nifty 50 + Liquid reserve SIP",
      is_active: true,
      created_at: nowIso,
    },
    {
      id: "rec-5",
      user_id: userId,
      title: "Monthly Payroll Credit",
      type: "income" as const,
      account_id: "acc-hdfc",
      transfer_to_account_id: null,
      category_id: "cat-salary",
      amount: 128000,
      cadence: "monthly" as const,
      next_due_date: dateInOffsetMonth(1, 1),
      payment_method: "Bank Transfer (NEFT/IMPS)",
      notes: "Net salary after TDS & PF",
      is_active: true,
      created_at: nowIso,
    },
  ];

  const goals = [
    {
      id: "goal-1",
      user_id: userId,
      name: "6-Month Emergency Reserve",
      target_amount: 500000,
      current_amount: 349250,
      target_date: dateInOffsetMonth(8, 1),
      linked_account_id: "acc-sbi",
      color: "#0F4C3A",
      notes: "Liquid fund buffer covering 6 months of core expenses",
      created_at: nowIso,
    },
    {
      id: "goal-2",
      user_id: userId,
      name: "Japan Autumn Travel Fund",
      target_amount: 240000,
      current_amount: 135000,
      target_date: dateInOffsetMonth(10, 15),
      linked_account_id: null,
      color: "#B58931",
      notes: "Flights, JR Pass, Kyoto & Tokyo stay for two",
      created_at: nowIso,
    },
    {
      id: "goal-3",
      user_id: userId,
      name: "Home Downpayment Corpus",
      target_amount: 1500000,
      current_amount: 620000,
      target_date: dateInOffsetMonth(24, 1),
      linked_account_id: null,
      color: "#2E4F6E",
      notes: "20% downpayment + registration reserve",
      created_at: nowIso,
    },
    {
      id: "goal-4",
      user_id: userId,
      name: "Studio Workstation Upgrade",
      target_amount: 165000,
      current_amount: 165000,
      target_date: dateInOffsetMonth(1, 15),
      linked_account_id: null,
      color: "#1B6B54",
      notes: "Fully funded — ready to purchase",
      created_at: nowIso,
    },
  ];

  const loans = [
    {
      id: "loan-home-1",
      user_id: userId,
      name: "Prestige Apartment Home Loan",
      lender: "HDFC Bank",
      loan_type: "home" as const,
      principal_amount: 4500000,
      interest_rate: 8.55,
      tenure_months: 240,
      start_date: dateInOffsetMonth(-28, 5),
      emi_day: 5,
      emis_paid: 28,
      prepayments_made: 150000,
      linked_account_id: "acc-hdfc",
      color: "#0F4C3A",
      notes: "Floating repo-linked home loan; annual prepayment target ₹1.5L",
      is_closed: false,
      created_at: nowIso,
    },
    {
      id: "loan-car-1",
      user_id: userId,
      name: "Honda Elevate Car Loan",
      lender: "SBI Auto Finance",
      loan_type: "car" as const,
      principal_amount: 950000,
      interest_rate: 9.1,
      tenure_months: 60,
      start_date: dateInOffsetMonth(-18, 10),
      emi_day: 10,
      emis_paid: 18,
      prepayments_made: 0,
      linked_account_id: "acc-hdfc",
      color: "#B58931",
      notes: "Zero foreclosure penalty after 24 months",
      is_closed: false,
      created_at: nowIso,
    },
  ];

  return {
    profile: {
      id: userId,
      full_name: "Aarav Sharma",
      email: "aarav.sharma@verdant.demo",
      currency: "INR",
      monthly_savings_target: 60000,
      created_at: nowIso,
    },
    accounts,
    categories,
    transactions,
    budgets,
    recurringRules,
    goals,
    loans,
  };
}

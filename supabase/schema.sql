-- Verdant Ledger — Supabase PostgreSQL Schema, RLS & Signup Trigger
-- Hardened per Supabase Postgres & Security best practices.

create extension if not exists "pgcrypto";
create schema if not exists private;

-- 1. Profiles table (1:1 with auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default 'Member',
  email text not null,
  currency text not null default 'INR',
  monthly_savings_target numeric(14, 2) not null default 25000,
  created_at timestamptz not null default now()
);

-- 2. Financial Accounts / Wallets
create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  type text not null check (type in ('bank', 'cash', 'credit_card', 'pay_later', 'upi_wallet', 'investment')),
  institution text not null default '',
  opening_balance numeric(14, 2) not null default 0,
  color text not null default '#0F4C3A',
  is_archived boolean not null default false,
  credit_limit numeric(14, 2) check (credit_limit is null or credit_limit > 0),
  statement_day smallint check (statement_day is null or (statement_day >= 1 and statement_day <= 31)),
  due_day smallint check (due_day is null or (due_day >= 1 and due_day <= 31)),
  created_at timestamptz not null default now()
);

-- 3. Categories (Income & Expense)
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  type text not null check (type in ('income', 'expense')),
  icon text not null default 'tag',
  color text not null default '#0F4C3A',
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

-- 4. Transactions (Income, Expense, and Account Transfers)
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid not null references public.accounts(id) on delete cascade,
  transfer_to_account_id uuid references public.accounts(id) on delete set null,
  category_id uuid references public.categories(id) on delete set null,
  type text not null check (type in ('income', 'expense', 'transfer')),
  amount numeric(14, 2) not null check (amount > 0),
  occurred_on date not null default current_date,
  merchant text not null,
  notes text not null default '',
  payment_method text not null default 'UPI',
  created_at timestamptz not null default now()
);

-- 5. Monthly Category Budgets
create table if not exists public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete cascade,
  month_key text not null, -- Format: YYYY-MM
  limit_amount numeric(14, 2) not null check (limit_amount > 0),
  created_at timestamptz not null default now(),
  unique (user_id, category_id, month_key)
);

-- Indexes for RLS predicates, date sorting, and foreign keys
create index if not exists idx_accounts_user on public.accounts(user_id);
create index if not exists idx_categories_user on public.categories(user_id);
create index if not exists idx_transactions_user_date on public.transactions(user_id, occurred_on desc);
create index if not exists idx_transactions_account on public.transactions(account_id);
create index if not exists idx_transactions_transfer_to on public.transactions(transfer_to_account_id)
  where transfer_to_account_id is not null;
create index if not exists idx_transactions_category on public.transactions(category_id)
  where category_id is not null;
create index if not exists idx_budgets_user_month on public.budgets(user_id, month_key);
create index if not exists idx_budgets_category on public.budgets(category_id);

-- Explicit Data API role grants (authenticated only; revoke anon)
revoke all on public.profiles, public.accounts, public.categories, public.transactions, public.budgets from anon;
grant select, insert, update, delete on public.profiles, public.accounts, public.categories, public.transactions, public.budgets to authenticated;

-- Enable Row Level Security (RLS) on every public table
alter table public.profiles enable row level security;
alter table public.accounts enable row level security;
alter table public.categories enable row level security;
alter table public.transactions enable row level security;
alter table public.budgets enable row level security;

-- Profiles RLS policies (TO authenticated + initPlan wrapped auth.uid())
drop policy if exists "Users view own profile" on public.profiles;
create policy "Users view own profile" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "Users insert own profile" on public.profiles;
create policy "Users insert own profile" on public.profiles
  for insert to authenticated
  with check ((select auth.uid()) = id);

drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Accounts RLS policies
drop policy if exists "Users manage own accounts" on public.accounts;
create policy "Users select own accounts" on public.accounts
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users insert own accounts" on public.accounts
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users update own accounts" on public.accounts
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users delete own accounts" on public.accounts
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Categories RLS policies
drop policy if exists "Users manage own categories" on public.categories;
create policy "Users select own categories" on public.categories
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users insert own categories" on public.categories
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users update own categories" on public.categories
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users delete own categories" on public.categories
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Transactions RLS policies
drop policy if exists "Users manage own transactions" on public.transactions;
create policy "Users select own transactions" on public.transactions
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users insert own transactions" on public.transactions
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users update own transactions" on public.transactions
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users delete own transactions" on public.transactions
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Budgets RLS policies
drop policy if exists "Users manage own budgets" on public.budgets;
create policy "Users select own budgets" on public.budgets
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users insert own budgets" on public.budgets
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users update own budgets" on public.budgets
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users delete own budgets" on public.budgets
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Auto-seed starter profile, default categories, and starter accounts on new user signup
-- Stored in non-exposed private schema with empty search_path for security
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, email, currency, monthly_savings_target)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1)),
    new.email,
    'INR',
    25000
  )
  on conflict (id) do nothing;

  insert into public.accounts (user_id, name, type, institution, opening_balance, color)
  values
    (new.id, 'Primary Savings Account', 'bank', 'HDFC Bank', 0, '#0F4C3A'),
    (new.id, 'Daily UPI & Cash', 'upi_wallet', 'UPI / Cash', 0, '#B58931');

  insert into public.categories (user_id, name, type, icon, color, is_default)
  values
    (new.id, 'Salary', 'income', 'briefcase', '#0F6B4E', true),
    (new.id, 'Freelance & Consulting', 'income', 'sparkles', '#2B7A63', true),
    (new.id, 'Investments & Dividends', 'income', 'trending-up', '#B58931', true),
    (new.id, 'Rewards & Cashback', 'income', 'gift', '#D99B26', true),
    (new.id, 'Housing & Rent', 'expense', 'home', '#1B4D3E', true),
    (new.id, 'Loans & EMIs', 'expense', 'building-2', '#7B3F3F', true),
    (new.id, 'Groceries & Essentials', 'expense', 'shopping-basket', '#2D6A4F', true),
    (new.id, 'Dining & Coffee', 'expense', 'utensils', '#C59B42', true),
    (new.id, 'Transport & Fuel', 'expense', 'car', '#4A6FA5', true),
    (new.id, 'Utilities & Bills', 'expense', 'zap', '#7C5E99', true),
    (new.id, 'Healthcare & Wellness', 'expense', 'heart-pulse', '#B85C5C', true),
    (new.id, 'Shopping & Lifestyle', 'expense', 'shopping-bag', '#A6633C', true),
    (new.id, 'Subscriptions', 'expense', 'repeat', '#52796F', true),
    (new.id, 'Travel & Leisure', 'expense', 'plane', '#3D7A8A', true);

  return new;
end;
$$;

revoke all on function private.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure private.handle_new_user();

-- 6. Recurring Rules (Subscriptions, Bills, Salary, EMIs)
create table if not exists public.recurring_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  type text not null check (type in ('income', 'expense', 'transfer')),
  account_id uuid not null references public.accounts(id) on delete cascade,
  transfer_to_account_id uuid references public.accounts(id) on delete set null,
  category_id uuid references public.categories(id) on delete set null,
  amount numeric(14, 2) not null check (amount > 0),
  cadence text not null check (cadence in ('weekly', 'monthly', 'yearly')),
  next_due_date date not null,
  payment_method text not null default 'Auto-Debit / NACH',
  notes text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_recurring_user_due on public.recurring_rules(user_id, next_due_date);
create index if not exists idx_recurring_account on public.recurring_rules(account_id);
create index if not exists idx_recurring_transfer_to on public.recurring_rules(transfer_to_account_id)
  where transfer_to_account_id is not null;
create index if not exists idx_recurring_category on public.recurring_rules(category_id)
  where category_id is not null;

revoke all on public.recurring_rules from anon;
grant select, insert, update, delete on public.recurring_rules to authenticated;
alter table public.recurring_rules enable row level security;

create policy "Users select own recurring_rules" on public.recurring_rules
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users insert own recurring_rules" on public.recurring_rules
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users update own recurring_rules" on public.recurring_rules
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users delete own recurring_rules" on public.recurring_rules
  for delete to authenticated using ((select auth.uid()) = user_id);

-- 7. Savings Goals & Target Milestones
create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  target_amount numeric(14, 2) not null check (target_amount > 0),
  current_amount numeric(14, 2) not null default 0 check (current_amount >= 0),
  target_date date,
  linked_account_id uuid references public.accounts(id) on delete set null,
  color text not null default '#0F4C3A',
  notes text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_goals_user on public.goals(user_id);
create index if not exists idx_goals_linked_account on public.goals(linked_account_id)
  where linked_account_id is not null;

revoke all on public.goals from anon;
grant select, insert, update, delete on public.goals to authenticated;
alter table public.goals enable row level security;

create policy "Users select own goals" on public.goals
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users insert own goals" on public.goals
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users update own goals" on public.goals
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users delete own goals" on public.goals
  for delete to authenticated using ((select auth.uid()) = user_id);

-- 8. Loans & EMIs (Separate from liquid net worth)
create table if not exists public.loans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  lender text not null default '',
  loan_type text not null check (loan_type in ('home', 'car', 'personal', 'education', 'gold', 'credit_emi', 'friends_family', 'other')),
  principal_amount numeric(14, 2) not null check (principal_amount > 0),
  interest_rate numeric(6, 3) not null default 0 check (interest_rate >= 0 and interest_rate <= 100),
  tenure_months integer not null check (tenure_months > 0 and tenure_months <= 600),
  start_date date not null default current_date,
  emi_day smallint not null default 5 check (emi_day >= 1 and emi_day <= 31),
  emis_paid integer not null default 0 check (emis_paid >= 0),
  prepayments_made numeric(14, 2) not null default 0 check (prepayments_made >= 0),
  linked_account_id uuid references public.accounts(id) on delete set null,
  color text not null default '#0F4C3A',
  notes text not null default '',
  is_closed boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_loans_user on public.loans(user_id);
create index if not exists idx_loans_linked_account on public.loans(linked_account_id)
  where linked_account_id is not null;

revoke all on public.loans from anon;
grant select, insert, update, delete on public.loans to authenticated;
alter table public.loans enable row level security;

create policy "Users select own loans" on public.loans
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users insert own loans" on public.loans
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users update own loans" on public.loans
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users delete own loans" on public.loans
  for delete to authenticated using ((select auth.uid()) = user_id);

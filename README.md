# Verdant Ledger

A refined personal finance tracking web application built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Recharts**, **@react-pdf/renderer**, and **Supabase** — ready for free hosting on **Vercel + Supabase** for 5–10+ private user accounts.

## Key Features
- **Isolated Multi-User Accounts (Supabase Auth + RLS):** Every member signs up with their own credentials and only sees their own private accounts, categories, transactions, and budgets.
- **Editorial Emerald & Warm Ivory Design System:** Refined light & dark mode (`System / Light / Dark` with zero-FOUC `<meta name="color-scheme">` handling), tabular INR (`₹`) typography, and responsive mobile-first layouts.
- **Multi-Account Portfolio & Transfers:** Track Bank Accounts, UPI Wallets, Cash Reserves, Credit Cards, and Investments with automatic balance calculation and inter-account transfers.
- **Interactive Analytics & Budgets:** 6-month income vs. expense charts, category spending donuts, monthly budget utilization bars with warning states, and instant search/filtering.
- **Executive PDF Statement Studio & CSV Export:** Generate crisp A4 vector PDF statements featuring custom Noto Sans/Serif typography with full `₹` (Indian Rupee) glyph support, vector SVG cashflow charts, balance sheets, category allocation bars, budget scorecards, and multi-page itemized ledgers.
- **Instant Interactive Demo Mode:** Explore all features locally right away before connecting Supabase.

---

## Local Development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Without Supabase keys configured, the app launches in **Interactive Demo Mode** with realistic INR sample data saved in `localStorage`.

---

## Connecting Supabase (Free Tier)

1. Create a free project at [supabase.com](https://supabase.com).
2. In your Supabase dashboard, go to **SQL Editor**, paste the entire contents of [`supabase/schema.sql`](./supabase/schema.sql), and click **Run**.
   - This creates `profiles`, `accounts`, `categories`, `transactions`, and `budgets`, enables **Row Level Security (RLS)** on every table, and installs a signup trigger that seeds starter accounts and Indian personal finance categories automatically for each new user.
3. Copy `.env.example` to `.env.local` and fill in your credentials from **Project Settings → API**:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
   ```
4. Restart `npm run dev`. Users can now sign up and sign in to their own private cloud-synced ledgers!

---

## Deploying to Vercel (Free Tier)

1. Push this repository to GitHub.
2. Import the repository at [vercel.com/new](https://vercel.com/new).
3. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` under **Environment Variables**.
4. Click **Deploy** — your finance tracker will be live with HTTPS and automatic deployments on every push.

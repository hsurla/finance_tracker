"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CheckCircle2,
  Download,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { CsvImportModal } from "@/components/CsvImportModal";
import { ModalDialog } from "@/components/ModalDialog";
import { TransactionModal } from "@/components/TransactionModal";
import { useFinance } from "@/context/FinanceContext";
import { isCreditLikeAccount } from "@/lib/analytics";
import { exportTransactionsToCSV } from "@/lib/csv";
import { formatINR, formatShortDate } from "@/lib/format";
import type { Transaction } from "@/types/finance";

export default function TransactionsPage() {
  const { accounts, categories, transactions, deleteTransaction } = useFinance();

  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "income" | "expense" | "transfer">("all");
  const [accountFilter, setAccountFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [monthFilter, setMonthFilter] = useState("all");

  const [txModalOpen, setTxModalOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [deletingTx, setDeletingTx] = useState<Transaction | null>(null);

  const accMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    for (const tx of transactions) set.add(tx.occurred_on.slice(0, 7));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [transactions]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (typeFilter !== "all" && tx.type !== typeFilter) return false;
      if (
        accountFilter !== "all" &&
        tx.account_id !== accountFilter &&
        tx.transfer_to_account_id !== accountFilter
      ) {
        return false;
      }
      if (categoryFilter !== "all" && tx.category_id !== categoryFilter) return false;
      if (monthFilter !== "all" && !tx.occurred_on.startsWith(monthFilter)) return false;
      if (q) {
        const catName = catMap.get(tx.category_id ?? "")?.name.toLowerCase() ?? "";
        const accName = accMap.get(tx.account_id)?.name.toLowerCase() ?? "";
        const hay = `${tx.merchant} ${tx.notes} ${tx.payment_method} ${catName} ${accName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [transactions, query, typeFilter, accountFilter, categoryFilter, monthFilter, accMap, catMap]);

  const summary = useMemo(() => {
    let inflow = 0;
    let outflow = 0;
    for (const tx of filtered) {
      if (tx.type === "income") inflow += tx.amount;
      else if (tx.type === "expense") outflow += tx.amount;
    }
    return { inflow, outflow, net: inflow - outflow };
  }, [filtered]);

  return (
    <AppShell>
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <p
            className="text-xs font-semibold uppercase tracking-[0.18em]"
            style={{ color: "var(--accent-gold)" }}
          >
            Complete Financial Journal
          </p>
          <h1 className="font-editorial text-3xl font-semibold mt-1">Transactions Ledger</h1>
          <p className="text-sm mt-1" style={{ color: "var(--ink-secondary)" }}>
            Search, filter, audit, and export every rupee across your accounts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="inline-flex items-center gap-2 px-4 min-h-[42px] rounded-xl text-sm font-semibold border cursor-pointer"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-strong)",
              color: "var(--ink-primary)",
            }}
          >
            <Upload className="w-4 h-4" style={{ color: "var(--accent-gold)" }} />
            Import CSV
          </button>
          <button
            type="button"
            onClick={() =>
              exportTransactionsToCSV(
                filtered,
                accounts,
                categories,
                `verdant-ledger-${monthFilter === "all" ? "all" : monthFilter}.csv`
              )
            }
            className="inline-flex items-center gap-2 px-4 min-h-[42px] rounded-xl text-sm font-semibold border cursor-pointer"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-strong)",
              color: "var(--ink-primary)",
            }}
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingTx(null);
              setTxModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 min-h-[42px] rounded-xl text-sm font-semibold text-white cursor-pointer"
            style={{ backgroundColor: "var(--brand-emerald)" }}
          >
            <Plus className="w-4 h-4" />
            Record Entry
          </button>
        </div>
      </div>

      {importNotice && (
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
          {importNotice}
        </div>
      )}

      {/* Filtered Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        <div className="ledger-card px-4 py-3.5">
          <p className="text-[11px] uppercase tracking-wider font-semibold" style={{ color: "var(--ink-muted)" }}>
            Matching Entries
          </p>
          <p className="font-num text-xl font-semibold mt-1">{filtered.length}</p>
        </div>
        <div className="ledger-card px-4 py-3.5">
          <p className="text-[11px] uppercase tracking-wider font-semibold" style={{ color: "var(--ink-muted)" }}>
            Filtered Inflow
          </p>
          <p className="font-num text-xl font-semibold mt-1" style={{ color: "var(--status-income)" }}>
            {formatINR(summary.inflow)}
          </p>
        </div>
        <div className="ledger-card px-4 py-3.5">
          <p className="text-[11px] uppercase tracking-wider font-semibold" style={{ color: "var(--ink-muted)" }}>
            Filtered Outflow
          </p>
          <p className="font-num text-xl font-semibold mt-1" style={{ color: "var(--status-expense)" }}>
            {formatINR(summary.outflow)}
          </p>
        </div>
        <div className="ledger-card px-4 py-3.5">
          <p className="text-[11px] uppercase tracking-wider font-semibold" style={{ color: "var(--ink-muted)" }}>
            Net Flow
          </p>
          <p className="font-num text-xl font-semibold mt-1">
            {summary.net >= 0 ? "+" : ""}
            {formatINR(summary.net)}
          </p>
        </div>
      </div>

      {/* Semantic <search> Filter Bar */}
      <search className="ledger-card p-4 mb-5">
        <form
          onSubmit={(e) => e.preventDefault()}
          className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3"
          aria-label="Filter transactions"
        >
          <div className="relative lg:col-span-1">
            <label htmlFor="tx-search" className="visually-hidden">
              Search merchant or notes
            </label>
            <Search
              className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: "var(--ink-muted)" }}
            />
            <input
              id="tx-search"
              type="search"
              placeholder="Search merchant, notes…"
              className="w-full pl-9"
              autoCorrect="off"
              spellCheck={false}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="tx-filter-type" className="visually-hidden">
              Filter by type
            </label>
            <select
              id="tx-filter-type"
              className="w-full"
              value={typeFilter}
              onChange={(e) =>
                setTypeFilter(e.target.value as "all" | "income" | "expense" | "transfer")
              }
            >
              <option value="all">All Types</option>
              <option value="expense">Expenses Only</option>
              <option value="income">Income Only</option>
              <option value="transfer">Transfers Only</option>
            </select>
          </div>

          <div>
            <label htmlFor="tx-filter-account" className="visually-hidden">
              Filter by account
            </label>
            <select
              id="tx-filter-account"
              className="w-full"
              value={accountFilter}
              onChange={(e) => setAccountFilter(e.target.value)}
            >
              <option value="all">All Accounts</option>
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="tx-filter-category" className="visually-hidden">
              Filter by category
            </label>
            <select
              id="tx-filter-category"
              className="w-full"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <option value="all">All Categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="tx-filter-month" className="visually-hidden">
              Filter by month
            </label>
            <select
              id="tx-filter-month"
              className="w-full"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
            >
              <option value="all">All Months</option>
              {availableMonths.map((mk) => (
                <option key={mk} value={mk}>
                  {mk}
                </option>
              ))}
            </select>
          </div>
        </form>
      </search>

      {/* Responsive Semantic Table */}
      <div className="ledger-card overflow-hidden">
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="ledger-table-caption"
          className="table-wrapper max-h-[640px]"
        >
          <table className="vl-table">
            <caption id="ledger-table-caption" className="visually-hidden">
              Filtered financial transactions ledger
            </caption>
            <thead>
              <tr>
                <th>Merchant &amp; Notes</th>
                <th>Date</th>
                <th>Category</th>
                <th>Account</th>
                <th className="text-right">Amount</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-12" style={{ color: "var(--ink-secondary)" }}>
                    No matching transactions found. Try adjusting filters or add a new entry.
                  </td>
                </tr>
              ) : (
                filtered.map((tx) => {
                  const cat = tx.category_id ? catMap.get(tx.category_id) : null;
                  const acc = accMap.get(tx.account_id);
                  const toAcc = tx.transfer_to_account_id
                    ? accMap.get(tx.transfer_to_account_id)
                    : null;
                  return (
                    <tr key={tx.id}>
                      <th scope="row" className="font-normal">
                        <div className="flex items-center gap-3">
                          <span
                            className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                            style={{
                              backgroundColor:
                                tx.type === "income"
                                  ? "var(--status-income-soft)"
                                  : tx.type === "expense"
                                  ? "var(--status-expense-soft)"
                                  : "var(--status-transfer-soft)",
                              color:
                                tx.type === "income"
                                  ? "var(--status-income)"
                                  : tx.type === "expense"
                                  ? "var(--status-expense)"
                                  : "var(--status-transfer)",
                            }}
                          >
                            {tx.type === "income" ? (
                              <ArrowDownLeft className="w-4 h-4" />
                            ) : tx.type === "expense" ? (
                              <ArrowUpRight className="w-4 h-4" />
                            ) : (
                              <ArrowLeftRight className="w-4 h-4" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold normal-case tracking-normal" style={{ color: "var(--ink-primary)" }}>
                              {tx.merchant}
                            </p>
                            {tx.notes && (
                              <p className="text-xs normal-case tracking-normal truncate max-w-xs" style={{ color: "var(--ink-muted)" }}>
                                {tx.notes}
                              </p>
                            )}
                          </div>
                        </div>
                      </th>
                      <td data-label="Date" className="font-num text-xs whitespace-nowrap" style={{ color: "var(--ink-secondary)" }}>
                        {formatShortDate(tx.occurred_on)}
                      </td>
                      <td data-label="Category" className="text-sm">
                        {tx.type === "transfer" ? (
                          <span
                            className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full"
                            style={{
                              backgroundColor:
                                toAcc && isCreditLikeAccount(toAcc.type)
                                  ? "var(--accent-gold-soft)"
                                  : "var(--status-transfer-soft)",
                              color:
                                toAcc && isCreditLikeAccount(toAcc.type)
                                  ? "var(--accent-gold)"
                                  : "var(--status-transfer)",
                            }}
                          >
                            {toAcc && isCreditLikeAccount(toAcc.type)
                              ? "Bill Payment"
                              : "Account Transfer"}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-2 text-xs font-medium">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: cat?.color ?? "#64748B" }}
                            />
                            {cat?.name ?? "Uncategorized"}
                          </span>
                        )}
                      </td>
                      <td data-label="Account" className="text-xs" style={{ color: "var(--ink-secondary)" }}>
                        <div>
                          <p className="font-medium" style={{ color: "var(--ink-primary)" }}>
                            {tx.type === "transfer"
                              ? `${acc?.name ?? "Source"} → ${toAcc?.name ?? "Dest"}`
                              : acc?.name ?? "Unknown"}
                          </p>
                          <p style={{ color: "var(--ink-muted)" }}>{tx.payment_method}</p>
                        </div>
                      </td>
                      <td
                        data-label="Amount"
                        className="font-num text-sm font-semibold text-right whitespace-nowrap"
                        style={{
                          color:
                            tx.type === "income"
                              ? "var(--status-income)"
                              : tx.type === "expense"
                              ? "var(--ink-primary)"
                              : "var(--status-transfer)",
                        }}
                      >
                        {tx.type === "income" ? "+" : tx.type === "expense" ? "−" : ""}
                        {formatINR(tx.amount, true)}
                      </td>
                      <td data-label="Actions" className="text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTx(tx);
                              setTxModalOpen(true);
                            }}
                            aria-label={`Edit ${tx.merchant}`}
                            className="p-2 rounded-lg hover:opacity-75 cursor-pointer"
                            style={{ color: "var(--ink-secondary)" }}
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingTx(tx)}
                            aria-label={`Delete ${tx.merchant}`}
                            className="p-2 rounded-lg hover:opacity-75 cursor-pointer"
                            style={{ color: "var(--status-expense)" }}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <CsvImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={(count) => {
          setImportNotice(`Imported ${count} new transaction${count === 1 ? "" : "s"} from CSV.`);
          setTimeout(() => setImportNotice(null), 4500);
        }}
      />

      <TransactionModal
        open={txModalOpen}
        onClose={() => {
          setTxModalOpen(false);
          setEditingTx(null);
        }}
        editing={editingTx}
      />

      {/* Safe Delete Confirmation Dialog (autofocus on Cancel per modern web guidance) */}
      <ModalDialog
        open={Boolean(deletingTx)}
        onClose={() => setDeletingTx(null)}
        title="Delete ledger entry?"
        subtitle="This will permanently remove the transaction and recalculate account balances."
        maxWidthClass="max-w-md"
      >
        {deletingTx && (
          <div>
            <div
              className="rounded-xl p-4 mb-5 border"
              style={{
                backgroundColor: "var(--bg-surface-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <p className="font-semibold text-sm">{deletingTx.merchant}</p>
              <p className="font-num text-lg font-semibold mt-1">
                {formatINR(deletingTx.amount, true)}
              </p>
              <p className="text-xs mt-0.5" style={{ color: "var(--ink-muted)" }}>
                {formatShortDate(deletingTx.occurred_on)}
              </p>
            </div>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                autoFocus
                onClick={() => setDeletingTx(null)}
                className="px-4 min-h-[42px] rounded-xl text-sm font-semibold border cursor-pointer"
                style={{
                  borderColor: "var(--border-strong)",
                  backgroundColor: "var(--bg-surface-elevated)",
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await deleteTransaction(deletingTx.id);
                  setDeletingTx(null);
                }}
                className="px-4 min-h-[42px] rounded-xl text-sm font-semibold text-white cursor-pointer"
                style={{ backgroundColor: "var(--status-expense)" }}
              >
                Delete Entry
              </button>
            </div>
          </div>
        )}
      </ModalDialog>
    </AppShell>
  );
}

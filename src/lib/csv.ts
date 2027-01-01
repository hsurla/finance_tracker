import type { Account, Category, Transaction } from "@/types/finance";

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = value == null ? "" : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportTransactionsToCSV(
  transactions: Transaction[],
  accounts: Account[],
  categories: Category[],
  filename = "verdant-ledger-statement.csv"
) {
  const accMap = new Map(accounts.map((a) => [a.id, a.name]));
  const catMap = new Map(categories.map((c) => [c.id, c.name]));

  const headers = [
    "Date",
    "Type",
    "Merchant / Description",
    "Category",
    "Account",
    "Transfer Destination",
    "Payment Method",
    "Amount (INR)",
    "Signed Flow (INR)",
    "Notes",
  ];

  const rows = transactions.map((tx) => {
    const signed =
      tx.type === "income" ? tx.amount : tx.type === "expense" ? -tx.amount : 0;
    return [
      tx.occurred_on,
      tx.type.toUpperCase(),
      tx.merchant,
      tx.type === "transfer" ? "Account Transfer" : catMap.get(tx.category_id ?? "") ?? "Uncategorized",
      accMap.get(tx.account_id) ?? "Unknown Account",
      tx.transfer_to_account_id ? accMap.get(tx.transfer_to_account_id) ?? "" : "",
      tx.payment_method || "",
      tx.amount.toFixed(2),
      signed.toFixed(2),
      tx.notes || "",
    ]
      .map(escapeCsvCell)
      .join(",");
  });

  // Prefix UTF-8 BOM so Microsoft Excel & Google Sheets open ₹ and UTF-8 characters properly
  const csvContent = "\uFEFF" + [headers.join(","), ...rows].join("\r\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

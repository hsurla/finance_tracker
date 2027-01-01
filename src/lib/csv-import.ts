import type { Category, Transaction } from "@/types/finance";

export type BankPresetId = "auto" | "hdfc" | "icici" | "sbi" | "generic";

export interface CsvColumnMapping {
  dateCol: number;
  descriptionCol: number;
  debitCol: number; // -1 if using single signed amount column
  creditCol: number; // -1 if using single signed amount column
  amountCol: number; // -1 if using separate debit/credit columns
}

export interface ParsedCsvRow {
  rowIndex: number;
  occurred_on: string; // YYYY-MM-DD
  merchant: string;
  type: "income" | "expense";
  amount: number;
  category_id: string | null;
  payment_method: string;
  notes: string;
  isDuplicate: boolean;
  duplicateReason: string | null;
  selected: boolean;
}

/**
 * RFC-4180 aware CSV parser that handles quoted commas, escaped quotes, and bank metadata preamble rows.
 */
export function parseRawCsv(text: string): string[][] {
  const cleaned = text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (inQuotes) {
      if (ch === '"') {
        if (cleaned[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        row.push(field.trim());
        field = "";
      } else if (ch === "\n") {
        row.push(field.trim());
        if (row.some((c) => c.length > 0)) {
          rows.push(row);
        }
        row = [];
        field = "";
      } else {
        field += ch;
      }
    }
  }
  row.push(field.trim());
  if (row.some((c) => c.length > 0)) {
    rows.push(row);
  }
  return rows;
}

/**
 * Finds the actual header row (Indian bank CSVs often have 2-10 metadata lines before the table header).
 */
export function detectHeaderRowIndex(rows: string[][]): number {
  const headerKeywords = [
    "date",
    "narration",
    "description",
    "particulars",
    "remarks",
    "withdrawal",
    "deposit",
    "debit",
    "credit",
    "amount",
  ];
  for (let i = 0; i < Math.min(rows.length, 20); i++) {
    const joined = rows[i].map((c) => c.toLowerCase()).join(" | ");
    const hits = headerKeywords.filter((kw) => joined.includes(kw)).length;
    if (hits >= 2 && rows[i].length >= 3) {
      return i;
    }
  }
  return 0;
}

export function detectBankPreset(headers: string[]): BankPresetId {
  const lower = headers.map((h) => h.toLowerCase());
  const joined = lower.join(" ");
  if (joined.includes("narration") && joined.includes("withdrawal amt")) return "hdfc";
  if (joined.includes("transaction remarks") && joined.includes("withdrawal amount")) return "icici";
  if (joined.includes("txn date") && joined.includes("debit")) return "sbi";
  return "generic";
}

export function inferColumnMapping(
  headers: string[],
  preset: BankPresetId = "auto"
): CsvColumnMapping {
  const lower = headers.map((h) => h.toLowerCase());
  const findCol = (patterns: string[]) =>
    lower.findIndex((h) => patterns.some((p) => h.includes(p)));

  const resolved = preset === "auto" ? detectBankPreset(headers) : preset;

  if (resolved === "hdfc") {
    const dateCol = findCol(["date"]);
    const descriptionCol = findCol(["narration", "description"]);
    const debitCol = findCol(["withdrawal", "debit"]);
    const creditCol = findCol(["deposit", "credit"]);
    return {
      dateCol: dateCol >= 0 ? dateCol : 0,
      descriptionCol: descriptionCol >= 0 ? descriptionCol : 1,
      debitCol,
      creditCol,
      amountCol: debitCol < 0 && creditCol < 0 ? findCol(["amount"]) : -1,
    };
  }

  if (resolved === "icici") {
    const dateCol = findCol(["transaction date", "value date", "date"]);
    const descriptionCol = findCol(["transaction remarks", "remarks", "description"]);
    const debitCol = findCol(["withdrawal", "debit"]);
    const creditCol = findCol(["deposit", "credit"]);
    return {
      dateCol: dateCol >= 0 ? dateCol : 0,
      descriptionCol: descriptionCol >= 0 ? descriptionCol : 1,
      debitCol,
      creditCol,
      amountCol: debitCol < 0 && creditCol < 0 ? findCol(["amount"]) : -1,
    };
  }

  if (resolved === "sbi") {
    const dateCol = findCol(["txn date", "value date", "date"]);
    const descriptionCol = findCol(["description", "particulars", "narration"]);
    const debitCol = findCol(["debit", "withdrawal"]);
    const creditCol = findCol(["credit", "deposit"]);
    return {
      dateCol: dateCol >= 0 ? dateCol : 0,
      descriptionCol: descriptionCol >= 0 ? descriptionCol : 1,
      debitCol,
      creditCol,
      amountCol: debitCol < 0 && creditCol < 0 ? findCol(["amount"]) : -1,
    };
  }

  const dateCol = findCol(["date", "txn"]);
  const descriptionCol = findCol(["merchant", "description", "narration", "particulars", "remarks"]);
  const debitCol = findCol(["debit", "withdrawal", "outflow", "dr"]);
  const creditCol = findCol(["credit", "deposit", "inflow", "cr"]);
  const amountCol = debitCol < 0 && creditCol < 0 ? findCol(["amount", "inr", "value"]) : -1;

  return {
    dateCol: dateCol >= 0 ? dateCol : 0,
    descriptionCol: descriptionCol >= 0 ? descriptionCol : Math.min(1, headers.length - 1),
    debitCol,
    creditCol,
    amountCol,
  };
}

const MONTHS_MAP: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  sept: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

export function parseFlexibleIndianDate(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;

  // YYYY-MM-DD
  let m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (m) {
    return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY or DD/MM/YY
  m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/);
  if (m) {
    const day = Number(m[1]);
    const month = Number(m[2]);
    let year = Number(m[3]);
    if (year < 100) year += 2000;
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }

  // DD-MMM-YYYY or DD MMM YYYY (e.g., 05-Dec-2026 or 5 Dec 26)
  m = s.match(/^(\d{1,2})[-\s]([A-Za-z]{3,4})[-\s](\d{2,4})/);
  if (m) {
    const day = Number(m[1]);
    const month = MONTHS_MAP[m[2].toLowerCase()];
    let year = Number(m[3]);
    if (year < 100) year += 2000;
    if (month && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }

  return null;
}

function parseCurrencyNumber(raw: string): number {
  if (!raw) return 0;
  const cleaned = raw
    .replace(/[₹,\s]/g, "")
    .replace(/INR/gi, "")
    .replace(/CR$/i, "")
    .replace(/DR$/i, "");
  const val = Number(cleaned);
  return Number.isFinite(val) ? val : 0;
}

const KEYWORD_CATEGORY_RULES: Array<{
  type: "income" | "expense";
  keywords: string[];
  categoryMatch: string[];
}> = [
  { type: "income", keywords: ["salary", "payroll", "neft-sal", "monthly pay"], categoryMatch: ["salary"] },
  { type: "income", keywords: ["dividend", "interest", "int.pd", "sbint", "fd int"], categoryMatch: ["investment", "dividend"] },
  { type: "income", keywords: ["freelance", "consulting", "advisory", "retainer", "invoice"], categoryMatch: ["freelance", "consulting"] },
  { type: "expense", keywords: ["swiggy", "zomato", "starbucks", "third wave", "cafe", "coffee", "restaurant", "dining", "burger", "pizza", "domino"], categoryMatch: ["dining", "coffee", "food"] },
  { type: "expense", keywords: ["bigbasket", "blinkit", "zepto", "instamart", "dmart", "supermarket", "grocery", "groceries", "fresh mart", "reliance fresh"], categoryMatch: ["grocer"] },
  { type: "expense", keywords: ["uber", "ola", "rapido", "indianoil", "hpcl", "bpcl", "petrol", "fuel", "metro", "fastag", "shell"], categoryMatch: ["transport", "fuel"] },
  { type: "expense", keywords: ["bescom", "electricity", "power", "act fibernet", "airtel", "jio", "broadband", "gas", "water bill", "tata power"], categoryMatch: ["utilit", "bill"] },
  { type: "expense", keywords: ["netflix", "spotify", "apple", "youtube", "notion", "prime", "hotstar", "icloud", "chatgpt", "claude"], categoryMatch: ["subscription"] },
  { type: "expense", keywords: ["apollo", "pharmacy", "medplus", "1mg", "pharmeasy", "hospital", "clinic", "cult.fit", "gym", "diagnostic"], categoryMatch: ["health", "wellness"] },
  { type: "expense", keywords: ["indigo", "air india", "vistara", "irctc", "makemytrip", "airbnb", "hotel", "resort", "homestay", "goibibo"], categoryMatch: ["travel", "leisure"] },
  { type: "expense", keywords: ["amazon", "flipkart", "myntra", "uniqlo", "westside", "zara", "nykaa", "croma", "decathlon"], categoryMatch: ["shopping", "lifestyle"] },
  { type: "expense", keywords: ["rent", "nobroker", "lease", "maintenance", "society"], categoryMatch: ["housing", "rent"] },
  { type: "expense", keywords: ["emi", "loan", "foreclosure", "prepayment", "bajaj finserv", "home loan", "car loan"], categoryMatch: ["loan", "emi"] },
];

export function autoClassifyCategory(
  merchant: string,
  type: "income" | "expense",
  categories: Category[]
): string | null {
  const hay = merchant.toLowerCase();
  const scoped = categories.filter((c) => c.type === type);

  for (const rule of KEYWORD_CATEGORY_RULES) {
    if (rule.type !== type) continue;
    if (rule.keywords.some((kw) => hay.includes(kw))) {
      const matched = scoped.find((c) =>
        rule.categoryMatch.some((m) => c.name.toLowerCase().includes(m))
      );
      if (matched) return matched.id;
    }
  }

  return scoped[0]?.id ?? null;
}

function inferPaymentMethod(description: string): string {
  const lower = description.toLowerCase();
  if (lower.includes("upi") || lower.includes("gpay") || lower.includes("phonepe") || lower.includes("paytm")) {
    return "UPI";
  }
  if (lower.includes("neft") || lower.includes("imps") || lower.includes("rtgs")) {
    return "Bank Transfer (NEFT/IMPS)";
  }
  if (lower.includes("nach") || lower.includes("ecs") || lower.includes("auto")) {
    return "Auto-Debit / NACH";
  }
  if (lower.includes("pos") || lower.includes("card")) {
    return "Debit Card";
  }
  return "Bank Transfer (NEFT/IMPS)";
}

function normalizeMerchantKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 24);
}

export function buildImportPreview(
  dataRows: string[][],
  mapping: CsvColumnMapping,
  accountId: string,
  existingTransactions: Transaction[],
  categories: Category[]
): ParsedCsvRow[] {
  // Build fast lookup sets for duplicate detection
  const exactFingerprints = new Set<string>();
  const dateAmountAccountSet = new Set<string>();

  for (const tx of existingTransactions) {
    const norm = normalizeMerchantKey(tx.merchant);
    exactFingerprints.add(`${tx.occurred_on}|${tx.type}|${tx.amount.toFixed(2)}|${norm}`);
    dateAmountAccountSet.add(
      `${tx.account_id}|${tx.occurred_on}|${tx.type}|${tx.amount.toFixed(2)}`
    );
  }

  const seenInBatch = new Set<string>();
  const parsed: ParsedCsvRow[] = [];

  dataRows.forEach((cols, idx) => {
    const rawDate = cols[mapping.dateCol] ?? "";
    const occurred_on = parseFlexibleIndianDate(rawDate);
    if (!occurred_on) return;

    const rawDesc = (cols[mapping.descriptionCol] ?? "").trim();
    if (!rawDesc) return;

    let type: "income" | "expense" = "expense";
    let amount = 0;

    if (mapping.amountCol >= 0) {
      const rawAmt = cols[mapping.amountCol] ?? "";
      const val = parseCurrencyNumber(rawAmt);
      if (val === 0) return;
      if (/\bCR\b/i.test(rawAmt) || val > 0) {
        // In generic signed CSVs, negative is expense and positive is income
        if (val < 0 || /\bDR\b/i.test(rawAmt)) {
          type = "expense";
          amount = Math.abs(val);
        } else {
          type = "income";
          amount = Math.abs(val);
        }
      } else {
        type = "expense";
        amount = Math.abs(val);
      }
    } else {
      const debit = mapping.debitCol >= 0 ? Math.abs(parseCurrencyNumber(cols[mapping.debitCol] ?? "")) : 0;
      const credit = mapping.creditCol >= 0 ? Math.abs(parseCurrencyNumber(cols[mapping.creditCol] ?? "")) : 0;
      if (debit > 0) {
        type = "expense";
        amount = debit;
      } else if (credit > 0) {
        type = "income";
        amount = credit;
      } else {
        return;
      }
    }

    amount = Math.round(amount * 100) / 100;
    const normMerchant = normalizeMerchantKey(rawDesc);
    const exactFp = `${occurred_on}|${type}|${amount.toFixed(2)}|${normMerchant}`;
    const looseFp = `${accountId}|${occurred_on}|${type}|${amount.toFixed(2)}`;

    let isDuplicate = false;
    let duplicateReason: string | null = null;

    if (exactFingerprints.has(exactFp)) {
      isDuplicate = true;
      duplicateReason = "Exact match already exists in ledger";
    } else if (dateAmountAccountSet.has(looseFp)) {
      isDuplicate = true;
      duplicateReason = "Same date, amount & account already exists";
    } else if (seenInBatch.has(exactFp)) {
      isDuplicate = true;
      duplicateReason = "Duplicate row inside this CSV file";
    }

    seenInBatch.add(exactFp);

    parsed.push({
      rowIndex: idx,
      occurred_on,
      merchant: rawDesc.slice(0, 120),
      type,
      amount,
      category_id: autoClassifyCategory(rawDesc, type, categories),
      payment_method: inferPaymentMethod(rawDesc),
      notes: "Imported via CSV statement",
      isDuplicate,
      duplicateReason,
      selected: !isDuplicate,
    });
  });

  return parsed;
}

export const SAMPLE_HDFC_CSV = `Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance
02/12/2026,UPI-SWIGGY-ORDER88412-HDFC,00004312,02/12/2026,645.00,,244355.00
03/12/2026,UPI-BLINKIT GROCERIES-BLR,00004319,03/12/2026,1420.50,,242934.50
04/12/2026,UPI-UBER INDIA TRIP,00004325,04/12/2026,385.00,,242549.50
05/12/2026,NEFT-FREELANCE DESIGN MILESTONE,NEFT88210,05/12/2026,,18500.00,261049.50
06/12/2026,AUTO-DEBIT NETFLIX INDIA,NACH9921,06/12/2026,649.00,,260400.50
07/12/2026,POS-APOLLO PHARMACY BLR,POS4412,07/12/2026,890.00,,259510.50
`;

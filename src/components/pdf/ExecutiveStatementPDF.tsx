import React from "react";
import {
  Document,
  Font,
  G,
  Line,
  Page,
  Rect,
  StyleSheet,
  Svg,
  Text,
  View,
} from "@react-pdf/renderer";
import type {
  AccountWithBalance,
  Category,
  ReportConfig,
  Transaction,
} from "@/types/finance";
import type {
  BudgetStatusItem,
  CategoryBreakdownItem,
  GoalProgressItem,
  MonthlyCashflowPoint,
} from "@/lib/analytics";
import type { LoanSummary } from "@/lib/loans";
import { LOAN_TYPE_LABELS } from "@/lib/loans";
import { ACCOUNT_TYPE_LABELS, formatINR, formatINRCompact, formatShortDate } from "@/lib/format";

let fontsRegistered = false;

export function registerPdfFonts(origin: string) {
  if (fontsRegistered) return;
  fontsRegistered = true;

  Font.register({
    family: "NotoSans",
    fonts: [
      { src: `${origin}/fonts/NotoSans-400.ttf`, fontWeight: 400 },
      { src: `${origin}/fonts/NotoSans-500.ttf`, fontWeight: 500 },
      { src: `${origin}/fonts/NotoSans-600.ttf`, fontWeight: 600 },
      { src: `${origin}/fonts/NotoSans-700.ttf`, fontWeight: 700 },
    ],
  });

  Font.register({
    family: "NotoSerif",
    fonts: [
      { src: `${origin}/fonts/NotoSerif-600.ttf`, fontWeight: 600 },
      { src: `${origin}/fonts/NotoSerif-700.ttf`, fontWeight: 700 },
    ],
  });

  // Prevent awkward mid-word hyphenation in statement titles and ledger descriptions
  Font.registerHyphenationCallback((word) => [word]);
}

const COLORS = {
  emeraldDark: "#0E3B2D",
  emerald: "#0F4C3A",
  emeraldMid: "#1B6B54",
  emeraldSoft: "#EAF4F0",
  gold: "#B58931",
  goldLight: "#E5C170",
  goldSoft: "#FAF3E4",
  ivory: "#FAF8F3",
  border: "#E2DACB",
  borderLight: "#EFEAE0",
  ink: "#14201C",
  inkSecondary: "#4B5D56",
  inkMuted: "#73857E",
  income: "#0F6B4E",
  expense: "#B23B3B",
  expenseSoft: "#FCEEEE",
  transfer: "#356187",
  white: "#FFFFFF",
};

const styles = StyleSheet.create({
  page: {
    fontFamily: "NotoSans",
    fontSize: 8.5,
    color: COLORS.ink,
    backgroundColor: COLORS.white,
    paddingTop: 34,
    paddingBottom: 46,
    paddingHorizontal: 34,
  },
  // Masthead banner on Page 1
  masthead: {
    backgroundColor: COLORS.emeraldDark,
    borderRadius: 10,
    paddingVertical: 20,
    paddingHorizontal: 22,
    marginBottom: 16,
    borderBottomWidth: 3,
    borderBottomColor: COLORS.gold,
  },
  mastheadTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  brandKicker: {
    fontSize: 7,
    letterSpacing: 2,
    textTransform: "uppercase",
    color: COLORS.goldLight,
    fontWeight: 600,
    marginBottom: 4,
  },
  brandTitle: {
    fontFamily: "NotoSerif",
    fontSize: 20,
    fontWeight: 700,
    color: COLORS.white,
    lineHeight: 1.15,
  },
  brandSubtitle: {
    fontSize: 8.5,
    color: "#C4D9D0",
    marginTop: 4,
  },
  metaBox: {
    backgroundColor: "rgba(255,255,255,0.08)",
    borderRadius: 6,
    paddingVertical: 8,
    paddingHorizontal: 11,
    minWidth: 196,
    borderWidth: 0.75,
    borderColor: "rgba(229,193,112,0.35)",
  },
  metaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 10,
    marginBottom: 2.5,
  },
  metaLabel: {
    fontSize: 6.8,
    color: "#A8C3B7",
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  metaValue: {
    fontSize: 7.4,
    color: COLORS.white,
    fontWeight: 600,
  },
  // Section Heading
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 14,
    marginBottom: 8,
    paddingBottom: 4,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  sectionTitle: {
    fontFamily: "NotoSerif",
    fontSize: 11.5,
    fontWeight: 700,
    color: COLORS.emeraldDark,
  },
  sectionMeta: {
    fontSize: 7.2,
    color: COLORS.inkMuted,
    textTransform: "uppercase",
    letterSpacing: 0.8,
  },
  // KPI Grid
  kpiRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 8,
  },
  kpiCard: {
    flex: 1,
    borderRadius: 7,
    paddingVertical: 10,
    paddingHorizontal: 11,
    backgroundColor: COLORS.ivory,
    borderWidth: 0.8,
    borderColor: COLORS.border,
  },
  kpiCardPrimary: {
    flex: 1,
    borderRadius: 7,
    paddingVertical: 10,
    paddingHorizontal: 11,
    backgroundColor: COLORS.emerald,
  },
  kpiLabel: {
    fontSize: 6.8,
    textTransform: "uppercase",
    letterSpacing: 0.8,
    color: COLORS.inkSecondary,
    fontWeight: 600,
  },
  kpiLabelLight: {
    fontSize: 6.8,
    textTransform: "uppercase",
    letterSpacing: 0.8,
    color: "#B9D6CA",
    fontWeight: 600,
  },
  kpiValue: {
    fontSize: 13.5,
    fontWeight: 700,
    marginTop: 4,
    color: COLORS.ink,
  },
  kpiValueLight: {
    fontSize: 13.5,
    fontWeight: 700,
    marginTop: 4,
    color: COLORS.white,
  },
  kpiFoot: {
    fontSize: 6.8,
    color: COLORS.inkMuted,
    marginTop: 3,
  },
  kpiFootLight: {
    fontSize: 6.8,
    color: "#D3E6DD",
    marginTop: 3,
  },
  // Insights Strip
  insightsStrip: {
    flexDirection: "row",
    backgroundColor: COLORS.goldSoft,
    borderRadius: 6,
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderWidth: 0.75,
    borderColor: "#E5D3AC",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  insightItem: {
    flex: 1,
  },
  insightLabel: {
    fontSize: 6.5,
    textTransform: "uppercase",
    letterSpacing: 0.6,
    color: "#7E6225",
    fontWeight: 600,
  },
  insightValue: {
    fontSize: 8.4,
    fontWeight: 700,
    color: COLORS.ink,
    marginTop: 1.5,
  },
  // Chart Card
  chartCard: {
    backgroundColor: COLORS.ivory,
    borderRadius: 8,
    borderWidth: 0.8,
    borderColor: COLORS.border,
    padding: 12,
  },
  chartLegendRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 14,
    marginBottom: 6,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  legendSwatch: {
    width: 7,
    height: 7,
    borderRadius: 1.5,
  },
  legendText: {
    fontSize: 7.2,
    color: COLORS.inkSecondary,
  },
  // Generic Table
  table: {
    borderWidth: 0.8,
    borderColor: COLORS.border,
    borderRadius: 7,
    overflow: "hidden",
  },
  tableHeadRow: {
    flexDirection: "row",
    backgroundColor: COLORS.emeraldDark,
    paddingVertical: 6.5,
    paddingHorizontal: 9,
  },
  tableHeadCell: {
    fontSize: 6.8,
    fontWeight: 600,
    color: COLORS.white,
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  tableRow: {
    flexDirection: "row",
    paddingVertical: 6,
    paddingHorizontal: 9,
    borderTopWidth: 0.6,
    borderTopColor: COLORS.borderLight,
    alignItems: "center",
  },
  tableRowAlt: {
    backgroundColor: COLORS.ivory,
  },
  tableFootRow: {
    flexDirection: "row",
    paddingVertical: 7,
    paddingHorizontal: 9,
    backgroundColor: COLORS.emeraldSoft,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  // Category Bars
  catRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 5,
    borderBottomWidth: 0.5,
    borderBottomColor: COLORS.borderLight,
  },
  catDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    marginRight: 7,
  },
  catNameCol: {
    width: "30%",
  },
  catBarWrap: {
    flex: 1,
    height: 7,
    backgroundColor: "#EBE5D9",
    borderRadius: 4,
    overflow: "hidden",
    marginHorizontal: 10,
  },
  catBarFill: {
    height: 7,
    borderRadius: 4,
  },
  catAmountCol: {
    width: "24%",
    textAlign: "right",
  },
  // Badge
  badge: {
    fontSize: 6.5,
    fontWeight: 700,
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 8,
    textTransform: "uppercase",
  },
  // Executive Note Box
  noteBox: {
    marginTop: 14,
    backgroundColor: COLORS.ivory,
    borderLeftWidth: 3,
    borderLeftColor: COLORS.gold,
    borderRadius: 4,
    padding: 10,
  },
  noteLabel: {
    fontSize: 7,
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: 0.8,
    color: COLORS.gold,
    marginBottom: 3,
  },
  noteText: {
    fontSize: 8.2,
    color: COLORS.inkSecondary,
    lineHeight: 1.45,
  },
  // Fixed Running Footer
  footer: {
    position: "absolute",
    bottom: 18,
    left: 34,
    right: 34,
    borderTopWidth: 0.75,
    borderTopColor: COLORS.border,
    paddingTop: 6,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  footerText: {
    fontSize: 6.8,
    color: COLORS.inkMuted,
  },
});

export interface ExecutiveStatementProps {
  config: ReportConfig;
  referenceId: string;
  generatedDate: string;
  netWorth: { assets: number; liabilities: number; netWorth: number };
  periodSummary: {
    income: number;
    expense: number;
    netSavings: number;
    savingsRate: number;
    dailyAvgExpense: number;
    expenseRatio: number;
    txCount: number;
  };
  monthlyTrend: MonthlyCashflowPoint[];
  accountsWithBalances: AccountWithBalance[];
  categoryBreakdown: CategoryBreakdownItem[];
  budgetStatuses: BudgetStatusItem[];
  goalProgress: GoalProgressItem[];
  loanSummaries: LoanSummary[];
  transactions: Transaction[];
  categories: Category[];
}

export function ExecutiveStatementPDF({
  config,
  referenceId,
  generatedDate,
  netWorth,
  periodSummary,
  monthlyTrend,
  accountsWithBalances,
  categoryBreakdown,
  budgetStatuses,
  goalProgress,
  loanSummaries,
  transactions,
  categories,
}: ExecutiveStatementProps) {
  const accMap = new Map(accountsWithBalances.map((a) => [a.id, a.name]));
  const catMap = new Map(categories.map((c) => [c.id, c]));

  // Vector SVG Chart Dimensions
  const chartW = 495;
  const chartH = 122;
  const padLeft = 46;
  const padRight = 10;
  const padTop = 10;
  const padBottom = 22;
  const plotW = chartW - padLeft - padRight;
  const plotH = chartH - padTop - padBottom;
  const maxVal = Math.max(
    1000,
    ...monthlyTrend.flatMap((pt) => [pt.income, pt.expense])
  );
  const groupW = monthlyTrend.length > 0 ? plotW / monthlyTrend.length : plotW;
  const barW = Math.min(18, groupW * 0.28);

  const topExpenseCat = categoryBreakdown[0]?.name ?? "None";

  return (
    <Document
      title={config.title}
      author={config.preparedFor}
      subject="Verdant Ledger Personal Financial Statement"
      creator="Verdant Ledger"
    >
      <Page size="A4" style={styles.page}>
        {/* Masthead */}
        <View style={styles.masthead}>
          <View style={styles.mastheadTopRow}>
            <View style={{ maxWidth: "60%" }}>
              <Text style={styles.brandKicker}>VERDANT LEDGER · PRIVATE STATEMENT</Text>
              <Text style={styles.brandTitle}>{config.title}</Text>
              <Text style={styles.brandSubtitle}>{config.subtitle}</Text>
            </View>
            <View style={styles.metaBox}>
              <View style={styles.metaRow}>
                <Text style={styles.metaLabel}>Account Holder</Text>
                <Text style={styles.metaValue}>{config.preparedFor}</Text>
              </View>
              <View style={styles.metaRow}>
                <Text style={styles.metaLabel}>Period</Text>
                <Text style={styles.metaValue}>
                  {formatShortDate(config.startDate)} – {formatShortDate(config.endDate)}
                </Text>
              </View>
              <View style={styles.metaRow}>
                <Text style={styles.metaLabel}>Reference</Text>
                <Text style={styles.metaValue}>{referenceId}</Text>
              </View>
              <View style={[styles.metaRow, { marginBottom: 0 }]}>
                <Text style={styles.metaLabel}>Issued / Currency</Text>
                <Text style={styles.metaValue}>{generatedDate} · INR (₹)</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Section 1: Executive Summary */}
        {config.includeSummary && (
          <View wrap={false}>
            <View style={[styles.sectionHeader, { marginTop: 4 }]}>
              <Text style={styles.sectionTitle}>Executive Financial Summary</Text>
              <Text style={styles.sectionMeta}>Consolidated INR Position</Text>
            </View>

            <View style={styles.kpiRow}>
              <View style={styles.kpiCardPrimary}>
                <Text style={styles.kpiLabelLight}>Total Net Worth</Text>
                <Text style={styles.kpiValueLight}>{formatINR(netWorth.netWorth)}</Text>
                <Text style={styles.kpiFootLight}>
                  Assets {formatINRCompact(netWorth.assets)} · Debt {formatINRCompact(netWorth.liabilities)}
                </Text>
              </View>

              <View style={styles.kpiCard}>
                <Text style={styles.kpiLabel}>Period Inflow</Text>
                <Text style={[styles.kpiValue, { color: COLORS.income }]}>
                  {formatINR(periodSummary.income)}
                </Text>
                <Text style={styles.kpiFoot}>Verified income credits</Text>
              </View>

              <View style={styles.kpiCard}>
                <Text style={styles.kpiLabel}>Period Outflow</Text>
                <Text style={[styles.kpiValue, { color: COLORS.expense }]}>
                  {formatINR(periodSummary.expense)}
                </Text>
                <Text style={styles.kpiFoot}>
                  {periodSummary.expenseRatio.toFixed(1)}% of inflow spent
                </Text>
              </View>

              <View style={styles.kpiCard}>
                <Text style={styles.kpiLabel}>Net Savings</Text>
                <Text style={[styles.kpiValue, { color: COLORS.gold }]}>
                  {formatINR(periodSummary.netSavings)}
                </Text>
                <Text style={styles.kpiFoot}>
                  {periodSummary.savingsRate.toFixed(1)}% savings rate
                </Text>
              </View>
            </View>

            <View style={styles.insightsStrip}>
              <View style={styles.insightItem}>
                <Text style={styles.insightLabel}>Daily Avg Spend</Text>
                <Text style={styles.insightValue}>{formatINR(periodSummary.dailyAvgExpense)} / day</Text>
              </View>
              <View style={styles.insightItem}>
                <Text style={styles.insightLabel}>Top Expense Driver</Text>
                <Text style={styles.insightValue}>{topExpenseCat}</Text>
              </View>
              <View style={styles.insightItem}>
                <Text style={styles.insightLabel}>Recorded Entries</Text>
                <Text style={styles.insightValue}>{periodSummary.txCount} transactions</Text>
              </View>
              <View style={styles.insightItem}>
                <Text style={styles.insightLabel}>Active Accounts</Text>
                <Text style={styles.insightValue}>{accountsWithBalances.length} wallets</Text>
              </View>
            </View>
          </View>
        )}

        {/* Section 2: 6-Month Cash Flow Vector Chart */}
        {config.includeCashflowChart && monthlyTrend.length > 0 && (
          <View wrap={false}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>6-Month Cash Flow Trajectory</Text>
              <Text style={styles.sectionMeta}>Income vs. Expense Comparison</Text>
            </View>
            <View style={styles.chartCard}>
              <View style={styles.chartLegendRow}>
                <View style={styles.legendItem}>
                  <View style={[styles.legendSwatch, { backgroundColor: COLORS.emeraldMid }]} />
                  <Text style={styles.legendText}>Monthly Income</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendSwatch, { backgroundColor: COLORS.gold }]} />
                  <Text style={styles.legendText}>Monthly Expense</Text>
                </View>
              </View>

              <Svg width={chartW} height={chartH}>
                {[0, 0.25, 0.5, 0.75, 1].map((tick, idx) => {
                  const y = padTop + plotH * (1 - tick);
                  const val = maxVal * tick;
                  return (
                    <G key={idx}>
                      <Line
                        x1={padLeft}
                        y1={y}
                        x2={chartW - padRight}
                        y2={y}
                        stroke="#DFD7C8"
                        strokeWidth={0.6}
                      />
                      <Text
                        x={padLeft - 5}
                        y={y + 2.5}
                        textAnchor="end"
                        style={{ fontSize: 6.5, fill: COLORS.inkMuted, fontFamily: "NotoSans" }}
                      >
                        {formatINRCompact(val)}
                      </Text>
                    </G>
                  );
                })}

                {monthlyTrend.map((pt, i) => {
                  const cx = padLeft + groupW * i + groupW / 2;
                  const incH = (pt.income / maxVal) * plotH;
                  const expH = (pt.expense / maxVal) * plotH;
                  return (
                    <G key={pt.monthKey}>
                      <Rect
                        x={cx - barW - 2}
                        y={padTop + plotH - incH}
                        width={barW}
                        height={Math.max(1, incH)}
                        rx={2}
                        fill={COLORS.emeraldMid}
                      />
                      <Rect
                        x={cx + 2}
                        y={padTop + plotH - expH}
                        width={barW}
                        height={Math.max(1, expH)}
                        rx={2}
                        fill={COLORS.gold}
                      />
                      <Text
                        x={cx}
                        y={chartH - 6}
                        textAnchor="middle"
                        style={{ fontSize: 7, fill: COLORS.inkSecondary, fontFamily: "NotoSans" }}
                      >
                        {pt.label}
                      </Text>
                    </G>
                  );
                })}
              </Svg>
            </View>
          </View>
        )}

        {/* Section 3: Account Portfolio & Balance Sheet */}
        {config.includeAccounts && (
          <View wrap={false}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Account Portfolio &amp; Balances</Text>
              <Text style={styles.sectionMeta}>Live Balance Sheet</Text>
            </View>
            <View style={styles.table}>
              <View style={styles.tableHeadRow}>
                <Text style={[styles.tableHeadCell, { width: "30%" }]}>Account</Text>
                <Text style={[styles.tableHeadCell, { width: "20%" }]}>Type</Text>
                <Text style={[styles.tableHeadCell, { width: "16%", textAlign: "right" }]}>
                  Inflows
                </Text>
                <Text style={[styles.tableHeadCell, { width: "16%", textAlign: "right" }]}>
                  Outflows
                </Text>
                <Text style={[styles.tableHeadCell, { width: "18%", textAlign: "right" }]}>
                  Current Balance
                </Text>
              </View>

              {accountsWithBalances.map((acc, idx) => (
                <View
                  key={acc.id}
                  style={[styles.tableRow, idx % 2 === 1 ? styles.tableRowAlt : {}]}
                >
                  <View style={{ width: "30%" }}>
                    <Text style={{ fontWeight: 600, fontSize: 8.2 }}>{acc.name}</Text>
                    <Text style={{ fontSize: 6.8, color: COLORS.inkMuted }}>
                      {acc.institution || "Personal"}
                    </Text>
                  </View>
                  <Text style={{ width: "20%", fontSize: 7.6, color: COLORS.inkSecondary }}>
                    {ACCOUNT_TYPE_LABELS[acc.type] ?? acc.type}
                  </Text>
                  <Text
                    style={{
                      width: "16%",
                      textAlign: "right",
                      fontSize: 7.8,
                      color: COLORS.income,
                    }}
                  >
                    +{formatINR(acc.inflow)}
                  </Text>
                  <Text
                    style={{
                      width: "16%",
                      textAlign: "right",
                      fontSize: 7.8,
                      color: COLORS.expense,
                    }}
                  >
                    −{formatINR(acc.outflow)}
                  </Text>
                  <Text
                    style={{
                      width: "18%",
                      textAlign: "right",
                      fontSize: 8.2,
                      fontWeight: 700,
                      color: acc.current_balance < 0 ? COLORS.expense : COLORS.ink,
                    }}
                  >
                    {formatINR(acc.current_balance, true)}
                  </Text>
                </View>
              ))}

              <View style={styles.tableFootRow}>
                <Text style={{ width: "50%", fontWeight: 700, fontSize: 8.3, color: COLORS.emeraldDark }}>
                  Consolidated Net Worth
                </Text>
                <Text style={{ width: "32%", textAlign: "right", fontSize: 7.5, color: COLORS.inkSecondary }}>
                  Assets {formatINR(netWorth.assets)}
                </Text>
                <Text
                  style={{
                    width: "18%",
                    textAlign: "right",
                    fontWeight: 700,
                    fontSize: 8.8,
                    color: COLORS.emeraldDark,
                  }}
                >
                  {formatINR(netWorth.netWorth, true)}
                </Text>
              </View>
            </View>
          </View>
        )}

        {/* Section 4: Spending Breakdown by Category */}
        {config.includeCategories && categoryBreakdown.length > 0 && (
          <View wrap={false}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Expense Allocation by Category</Text>
              <Text style={styles.sectionMeta}>{categoryBreakdown.length} Active Categories</Text>
            </View>
            <View
              style={{
                borderWidth: 0.8,
                borderColor: COLORS.border,
                borderRadius: 7,
                paddingHorizontal: 11,
                paddingVertical: 4,
              }}
            >
              {categoryBreakdown.slice(0, 8).map((cat) => (
                <View key={cat.categoryId} style={styles.catRow}>
                  <View style={[styles.catDot, { backgroundColor: cat.color }]} />
                  <View style={styles.catNameCol}>
                    <Text style={{ fontSize: 8.2, fontWeight: 600 }}>{cat.name}</Text>
                    <Text style={{ fontSize: 6.7, color: COLORS.inkMuted }}>
                      {cat.count} {cat.count === 1 ? "entry" : "entries"}
                    </Text>
                  </View>
                  <View style={styles.catBarWrap}>
                    <View
                      style={[
                        styles.catBarFill,
                        {
                          width: `${Math.max(3, Math.min(100, cat.percentage))}%`,
                          backgroundColor: cat.color,
                        },
                      ]}
                    />
                  </View>
                  <View style={styles.catAmountCol}>
                    <Text style={{ fontSize: 8.2, fontWeight: 700 }}>{formatINR(cat.amount)}</Text>
                    <Text style={{ fontSize: 6.8, color: COLORS.inkMuted }}>
                      {cat.percentage.toFixed(1)}% share
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Section 5: Budget Adherence Scorecard */}
        {config.includeBudgets && budgetStatuses.length > 0 && (
          <View wrap={false}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Budget Adherence Scorecard</Text>
              <Text style={styles.sectionMeta}>Target vs. Actual Spend</Text>
            </View>
            <View style={styles.table}>
              <View style={styles.tableHeadRow}>
                <Text style={[styles.tableHeadCell, { width: "32%" }]}>Category</Text>
                <Text style={[styles.tableHeadCell, { width: "18%", textAlign: "right" }]}>
                  Budget Limit
                </Text>
                <Text style={[styles.tableHeadCell, { width: "18%", textAlign: "right" }]}>
                  Actual Spent
                </Text>
                <Text style={[styles.tableHeadCell, { width: "16%", textAlign: "right" }]}>
                  Utilization
                </Text>
                <Text style={[styles.tableHeadCell, { width: "16%", textAlign: "right" }]}>
                  Status
                </Text>
              </View>
              {budgetStatuses.map((b, idx) => {
                const bg =
                  b.status === "exceeded"
                    ? COLORS.expenseSoft
                    : b.status === "warning"
                    ? COLORS.goldSoft
                    : COLORS.emeraldSoft;
                const fg =
                  b.status === "exceeded"
                    ? COLORS.expense
                    : b.status === "warning"
                    ? COLORS.gold
                    : COLORS.income;
                return (
                  <View
                    key={b.budget.id}
                    style={[styles.tableRow, idx % 2 === 1 ? styles.tableRowAlt : {}]}
                  >
                    <Text style={{ width: "32%", fontWeight: 600, fontSize: 8.1 }}>
                      {b.category?.name ?? "Category"}
                    </Text>
                    <Text style={{ width: "18%", textAlign: "right", fontSize: 7.9 }}>
                      {formatINR(b.budget.limit_amount)}
                    </Text>
                    <Text style={{ width: "18%", textAlign: "right", fontSize: 7.9, fontWeight: 600 }}>
                      {formatINR(b.spent)}
                    </Text>
                    <Text style={{ width: "16%", textAlign: "right", fontSize: 7.9 }}>
                      {b.percentage.toFixed(0)}%
                    </Text>
                    <View style={{ width: "16%", alignItems: "flex-end" }}>
                      <Text style={[styles.badge, { backgroundColor: bg, color: fg }]}>
                        {b.status === "exceeded"
                          ? "Exceeded"
                          : b.status === "warning"
                          ? "Near Limit"
                          : "On Track"}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        )}

        {/* Section 5B: Savings Goals Progress (TSK-55) */}
        {config.includeGoals && goalProgress.length > 0 && (
          <View wrap={false}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Savings Goals &amp; Milestones</Text>
              <Text style={styles.sectionMeta}>{goalProgress.length} Active Milestones</Text>
            </View>
            <View style={styles.table}>
              <View style={styles.tableHeadRow}>
                <Text style={[styles.tableHeadCell, { width: "30%" }]}>Goal Milestone</Text>
                <Text style={[styles.tableHeadCell, { width: "17%", textAlign: "right" }]}>
                  Saved
                </Text>
                <Text style={[styles.tableHeadCell, { width: "17%", textAlign: "right" }]}>
                  Target
                </Text>
                <Text style={[styles.tableHeadCell, { width: "18%", textAlign: "right" }]}>
                  Monthly Pace
                </Text>
                <Text style={[styles.tableHeadCell, { width: "18%", textAlign: "right" }]}>
                  Progress
                </Text>
              </View>
              {goalProgress.map((g, idx) => (
                <View
                  key={g.goal.id}
                  style={[styles.tableRow, idx % 2 === 1 ? styles.tableRowAlt : {}]}
                >
                  <View style={{ width: "30%" }}>
                    <Text style={{ fontWeight: 600, fontSize: 8.1 }}>{g.goal.name}</Text>
                    {g.goal.target_date ? (
                      <Text style={{ fontSize: 6.7, color: COLORS.inkMuted }}>
                        Target: {formatShortDate(g.goal.target_date)}
                      </Text>
                    ) : null}
                  </View>
                  <Text style={{ width: "17%", textAlign: "right", fontSize: 7.9, fontWeight: 600, color: COLORS.income }}>
                    {formatINR(g.savedAmount)}
                  </Text>
                  <Text style={{ width: "17%", textAlign: "right", fontSize: 7.9 }}>
                    {formatINR(g.goal.target_amount)}
                  </Text>
                  <Text style={{ width: "18%", textAlign: "right", fontSize: 7.8, color: COLORS.inkSecondary }}>
                    {g.status === "completed"
                      ? "Funded"
                      : g.requiredMonthly !== null
                      ? `${formatINR(g.requiredMonthly)}/mo`
                      : "-"}
                  </Text>
                  <View style={{ width: "18%", alignItems: "flex-end" }}>
                    <Text
                      style={[
                        styles.badge,
                        {
                          backgroundColor:
                            g.status === "completed" ? COLORS.emeraldSoft : COLORS.goldSoft,
                          color: g.status === "completed" ? COLORS.income : COLORS.gold,
                        },
                      ]}
                    >
                      {g.percentage.toFixed(0)}%
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Section 5C: Active Loans & EMI Schedule (TSK-65, separate from liquid net worth) */}
        {config.includeLoans && loanSummaries.length > 0 && (
          <View wrap={false}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Loans &amp; EMI Obligations</Text>
              <Text style={styles.sectionMeta}>Tracked Separately from Liquid Net Worth</Text>
            </View>
            <View style={styles.table}>
              <View style={styles.tableHeadRow}>
                <Text style={[styles.tableHeadCell, { width: "30%" }]}>Loan &amp; Lender</Text>
                <Text style={[styles.tableHeadCell, { width: "16%", textAlign: "right" }]}>
                  Rate / Left
                </Text>
                <Text style={[styles.tableHeadCell, { width: "18%", textAlign: "right" }]}>
                  Monthly EMI
                </Text>
                <Text style={[styles.tableHeadCell, { width: "20%", textAlign: "right" }]}>
                  Remaining Prin.
                </Text>
                <Text style={[styles.tableHeadCell, { width: "16%", textAlign: "right" }]}>
                  Repaid
                </Text>
              </View>
              {loanSummaries.map((s, idx) => (
                <View
                  key={s.loan.id}
                  style={[styles.tableRow, idx % 2 === 1 ? styles.tableRowAlt : {}]}
                >
                  <View style={{ width: "30%" }}>
                    <Text style={{ fontWeight: 600, fontSize: 8.1 }}>{s.loan.name}</Text>
                    <Text style={{ fontSize: 6.7, color: COLORS.inkMuted }}>
                      {s.loan.lender || LOAN_TYPE_LABELS[s.loan.loan_type]}
                    </Text>
                  </View>
                  <Text style={{ width: "16%", textAlign: "right", fontSize: 7.7, color: COLORS.inkSecondary }}>
                    {s.isFlexible ? "0% · Flex" : `${s.loan.interest_rate}% · ${s.remainingMonths}m`}
                  </Text>
                  <Text style={{ width: "18%", textAlign: "right", fontSize: 7.9, fontWeight: 600 }}>
                    {s.isFlexible ? "Flexible" : formatINR(s.monthlyEmi)}
                  </Text>
                  <Text style={{ width: "20%", textAlign: "right", fontSize: 8, fontWeight: 700, color: COLORS.expense }}>
                    {formatINR(s.remainingPrincipal)}
                  </Text>
                  <View style={{ width: "16%", alignItems: "flex-end" }}>
                    <Text
                      style={[
                        styles.badge,
                        {
                          backgroundColor: s.isPaidOff ? COLORS.emeraldSoft : COLORS.goldSoft,
                          color: s.isPaidOff ? COLORS.income : COLORS.gold,
                        },
                      ]}
                    >
                      {s.payoffProgressPct.toFixed(0)}%
                    </Text>
                  </View>
                </View>
              ))}
              <View style={styles.tableFootRow}>
                <Text style={{ width: "46%", fontWeight: 700, fontSize: 8.1, color: COLORS.emeraldDark }}>
                  Total Active EMI &amp; Remaining Principal
                </Text>
                <Text style={{ width: "18%", textAlign: "right", fontWeight: 700, fontSize: 8.1, color: COLORS.ink }}>
                  {formatINR(
                    loanSummaries.filter((l) => !l.isPaidOff).reduce((a, b) => a + b.monthlyEmi, 0)
                  )}
                  /mo
                </Text>
                <Text style={{ width: "20%", textAlign: "right", fontWeight: 700, fontSize: 8.4, color: COLORS.expense }}>
                  {formatINR(
                    loanSummaries
                      .filter((l) => !l.isPaidOff)
                      .reduce((a, b) => a + b.remainingPrincipal, 0)
                  )}
                </Text>
                <Text style={{ width: "16%" }} />
              </View>
            </View>
          </View>
        )}

        {/* Section 6: Chronological Transaction Ledger */}
        {config.includeTransactions && (
          <View>
            <View style={styles.sectionHeader} wrap={false}>
              <Text style={styles.sectionTitle}>Itemized Transaction Ledger</Text>
              <Text style={styles.sectionMeta}>{transactions.length} Entries in Statement</Text>
            </View>
            <View style={styles.table}>
              <View style={styles.tableHeadRow} fixed>
                <Text style={[styles.tableHeadCell, { width: "14%" }]}>Date</Text>
                <Text style={[styles.tableHeadCell, { width: "34%" }]}>Merchant &amp; Notes</Text>
                <Text style={[styles.tableHeadCell, { width: "18%" }]}>Category</Text>
                <Text style={[styles.tableHeadCell, { width: "18%" }]}>Account</Text>
                <Text style={[styles.tableHeadCell, { width: "16%", textAlign: "right" }]}>
                  Amount (₹)
                </Text>
              </View>

              {transactions.length === 0 ? (
                <View style={styles.tableRow}>
                  <Text style={{ fontSize: 8, color: COLORS.inkMuted }}>
                    No transactions recorded within the selected period.
                  </Text>
                </View>
              ) : (
                transactions.map((tx, idx) => {
                  const cat = tx.category_id ? catMap.get(tx.category_id) : null;
                  const accName = accMap.get(tx.account_id) ?? "Account";
                  const destName = tx.transfer_to_account_id
                    ? accMap.get(tx.transfer_to_account_id)
                    : null;
                  const amountColor =
                    tx.type === "income"
                      ? COLORS.income
                      : tx.type === "transfer"
                      ? COLORS.transfer
                      : COLORS.ink;
                  const prefix =
                    tx.type === "income" ? "+" : tx.type === "expense" ? "-" : "";

                  return (
                    <View
                      key={tx.id}
                      wrap={false}
                      style={[styles.tableRow, idx % 2 === 1 ? styles.tableRowAlt : {}]}
                    >
                      <Text style={{ width: "14%", fontSize: 7.4, color: COLORS.inkSecondary }}>
                        {formatShortDate(tx.occurred_on)}
                      </Text>
                      <View style={{ width: "34%", paddingRight: 6 }}>
                        <Text style={{ fontSize: 8, fontWeight: 600 }}>{tx.merchant}</Text>
                        {tx.notes ? (
                          <Text style={{ fontSize: 6.6, color: COLORS.inkMuted }}>{tx.notes}</Text>
                        ) : null}
                      </View>
                      <Text style={{ width: "18%", fontSize: 7.4, color: COLORS.inkSecondary }}>
                        {tx.type === "transfer" ? "Transfer" : cat?.name ?? "Uncategorized"}
                      </Text>
                      <Text style={{ width: "18%", fontSize: 7.2, color: COLORS.inkSecondary }}>
                        {tx.type === "transfer" && destName
                          ? `${accName} to ${destName}`
                          : accName}
                      </Text>
                      <Text
                        style={{
                          width: "16%",
                          textAlign: "right",
                          fontSize: 8,
                          fontWeight: 700,
                          color: amountColor,
                        }}
                      >
                        {prefix}
                        {formatINR(tx.amount, true)}
                      </Text>
                    </View>
                  );
                })
              )}
            </View>
          </View>
        )}

        {/* Executive Note */}
        {config.note.trim() ? (
          <View style={styles.noteBox} wrap={false}>
            <Text style={styles.noteLabel}>Statement Remarks &amp; Notes</Text>
            <Text style={styles.noteText}>{config.note.trim()}</Text>
          </View>
        ) : null}

        {/* Fixed Running Footer on Every Page */}
        <View style={styles.footer} fixed>
          <Text style={styles.footerText}>
            Verdant Ledger · Private Statement ({referenceId}) · Confidential
          </Text>
          <Text
            style={styles.footerText}
            render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`}
          />
        </View>
      </Page>
    </Document>
  );
}

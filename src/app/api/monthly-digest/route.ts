import { createClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { formatINR, formatMonthLabel, getMonthDateBounds, getMonthKey } from "@/lib/format";

export const dynamic = "force-dynamic";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildDigestHtml(params: {
  name: string;
  monthLabel: string;
  income: number;
  expense: number;
  netSavings: number;
  savingsRate: number;
  txCount: number;
  topCategory: string;
  appUrl: string;
}) {
  const safeName = escapeHtml(params.name);
  const safeMonth = escapeHtml(params.monthLabel);
  const safeTopCat = escapeHtml(params.topCategory);

  return `
  <div style="background:#F7F4EE;padding:32px 16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#13201C;">
    <div style="max-width:580px;margin:0 auto;background:#FFFFFF;border:1px solid #E5DDD0;border-radius:16px;overflow:hidden;">
      <div style="background:#0E3B2D;padding:28px 28px 24px;border-bottom:4px solid #B58931;color:#FFFFFF;">
        <p style="margin:0;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#E3BC6B;font-weight:600;">
          Verdant Ledger &middot; Monthly Cashflow Digest
        </p>
        <h1 style="margin:8px 0 4px;font-family:Georgia,serif;font-size:26px;font-weight:700;color:#FFFFFF;">
          ${safeMonth} Summary
        </h1>
        <p style="margin:0;font-size:13px;color:#C4D9D0;">
          Prepared privately for ${safeName}
        </p>
      </div>

      <div style="padding:26px 28px;">
        <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;border-spacing:8px;">
          <tr>
            <td style="background:#FAF8F3;border:1px solid #E5DDD0;border-radius:10px;padding:14px;width:50%;">
              <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.8px;color:#4C5F58;font-weight:600;">Total Inflow</div>
              <div style="font-size:20px;font-weight:700;color:#0F6B4E;margin-top:6px;">${formatINR(params.income)}</div>
            </td>
            <td style="background:#FAF8F3;border:1px solid #E5DDD0;border-radius:10px;padding:14px;width:50%;">
              <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.8px;color:#4C5F58;font-weight:600;">Total Outflow</div>
              <div style="font-size:20px;font-weight:700;color:#B23B3B;margin-top:6px;">${formatINR(params.expense)}</div>
            </td>
          </tr>
          <tr>
            <td style="background:#0F4C3A;border-radius:10px;padding:14px;color:#FFFFFF;">
              <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.8px;color:#B7D3C7;font-weight:600;">Net Savings</div>
              <div style="font-size:20px;font-weight:700;color:#FFFFFF;margin-top:6px;">${formatINR(params.netSavings)}</div>
            </td>
            <td style="background:#FAF3E4;border:1px solid #E5D3AC;border-radius:10px;padding:14px;">
              <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.8px;color:#7E6225;font-weight:600;">Savings Rate</div>
              <div style="font-size:20px;font-weight:700;color:#B58931;margin-top:6px;">${params.savingsRate.toFixed(1)}%</div>
            </td>
          </tr>
        </table>

        <p style="margin:18px 0 6px;font-size:13px;line-height:1.6;color:#4C5F58;">
          You recorded <strong>${params.txCount} transactions</strong> in ${safeMonth}. Your top expense category was <strong>${safeTopCat}</strong>.
        </p>

        <div style="margin-top:22px;">
          <a href="${params.appUrl}/reports" style="display:inline-block;background:#0F4C3A;color:#FFFFFF;text-decoration:none;font-size:13px;font-weight:600;padding:12px 20px;border-radius:10px;">
            Download Executive PDF Statement &rarr;
          </a>
        </div>
      </div>

      <div style="padding:14px 28px;border-top:1px solid #EFEAE0;font-size:11px;color:#74857E;">
        Sent automatically by Verdant Ledger on the 1st of the month.
      </div>
    </div>
  </div>`;
}

/**
 * TSK-60: Monthly Cashflow & Savings-Rate Email Digest via Resend (Free Tier)
 * Scheduled on the 1st of every month via Vercel Cron (vercel.json).
 */
export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    const authHeader = request.headers.get("authorization");
    if (authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }
  } else if (process.env.NODE_ENV === "production") {
    return NextResponse.json(
      { ok: false, error: "CRON_SECRET must be set in production to trigger monthly digests." },
      { status: 500 }
    );
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const resendApiKey = process.env.RESEND_API_KEY;
  const fromEmail = process.env.RESEND_FROM_EMAIL || "Verdant Ledger <onboarding@resend.dev>";
  const appUrl =
    process.env.NEXT_PUBLIC_SITE_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000");

  if (!supabaseUrl || !serviceRoleKey || !resendApiKey) {
    return NextResponse.json({
      ok: true,
      skipped: true,
      reason:
        "Configure SUPABASE_SERVICE_ROLE_KEY and RESEND_API_KEY in Vercel Environment Variables to enable automated monthly email digests.",
    });
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Summarize the previous calendar month
  const now = new Date();
  const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prevMonthKey = getMonthKey(prevMonthDate);
  const prevMonthLabel = formatMonthLabel(prevMonthKey);
  const { start, end } = getMonthDateBounds(prevMonthKey);

  const [profilesRes, txRes, catsRes] = await Promise.all([
    supabaseAdmin.from("profiles").select("id, full_name, email"),
    supabaseAdmin
      .from("transactions")
      .select("user_id, type, amount, category_id")
      .gte("occurred_on", start)
      .lte("occurred_on", end),
    supabaseAdmin.from("categories").select("id, name"),
  ]);

  if (profilesRes.error || txRes.error || catsRes.error) {
    return NextResponse.json(
      {
        ok: false,
        error:
          profilesRes.error?.message || txRes.error?.message || catsRes.error?.message,
      },
      { status: 500 }
    );
  }

  const catNameMap = new Map((catsRes.data ?? []).map((c) => [c.id, c.name]));
  const results: Array<{ email: string; sent: boolean; error?: string }> = [];

  for (const profile of profilesRes.data ?? []) {
    if (!profile.email) continue;
    const userTx = (txRes.data ?? []).filter((t) => t.user_id === profile.id);
    if (userTx.length === 0) continue;

    let income = 0;
    let expense = 0;
    const catTotals = new Map<string, number>();

    for (const tx of userTx) {
      const amt = Number(tx.amount);
      if (tx.type === "income") {
        income += amt;
      } else if (tx.type === "expense") {
        expense += amt;
        const cname = (tx.category_id && catNameMap.get(tx.category_id)) || "Uncategorized";
        catTotals.set(cname, (catTotals.get(cname) ?? 0) + amt);
      }
    }

    const netSavings = income - expense;
    const savingsRate = income > 0 ? (netSavings / income) * 100 : 0;
    const topCategory =
      Array.from(catTotals.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "None";

    const html = buildDigestHtml({
      name: profile.full_name || "Member",
      monthLabel: prevMonthLabel,
      income,
      expense,
      netSavings,
      savingsRate,
      txCount: userTx.length,
      topCategory,
      appUrl,
    });

    const emailRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [profile.email],
        subject: `Your ${prevMonthLabel} Cashflow Digest — Verdant Ledger`,
        html,
      }),
    });

    if (emailRes.ok) {
      results.push({ email: profile.email, sent: true });
    } else {
      results.push({
        email: profile.email,
        sent: false,
        error: await emailRes.text(),
      });
    }
  }

  return NextResponse.json({
    ok: true,
    month: prevMonthKey,
    processed: results.length,
    sent: results.filter((r) => r.sent).length,
    results,
  });
}

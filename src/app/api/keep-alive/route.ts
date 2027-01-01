import { NextResponse, type NextRequest } from "next/server";

export const dynamic = "force-dynamic";

/**
 * TSK-60: Supabase Free-Tier Keep-Alive Endpoint
 * Triggered every 5 days via Vercel Cron (vercel.json) so Supabase does not auto-pause after 7 days of inactivity.
 */
export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    const authHeader = request.headers.get("authorization");
    if (authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey || supabaseUrl.includes("your-project-ref")) {
    return NextResponse.json({
      ok: true,
      skipped: true,
      reason: "Supabase environment variables are not configured.",
      timestamp: new Date().toISOString(),
    });
  }

  try {
    // Ping both GoTrue Auth health and PostgREST so Postgres registers real activity
    const [authRes, restRes] = await Promise.all([
      fetch(`${supabaseUrl}/auth/v1/health`, {
        headers: { apikey: supabaseKey },
        cache: "no-store",
      }),
      fetch(`${supabaseUrl}/rest/v1/profiles?select=id&limit=1`, {
        method: "HEAD",
        headers: { apikey: supabaseKey },
        cache: "no-store",
      }),
    ]);

    return NextResponse.json({
      ok: authRes.ok,
      authStatus: authRes.status,
      restStatus: restRes.status,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to ping Supabase",
        timestamp: new Date().toISOString(),
      },
      { status: 502 }
    );
  }
}

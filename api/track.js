export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    return res.status(200).json({ ok: true, mode: "unconfigured_db" });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    if (!body.id) {
      return res.status(400).json({ error: "Missing session id" });
    }

    const row = {
      session_id: String(body.id).slice(0, 100),
      updated_at: new Date().toISOString(),
      entry_hour: Number.isFinite(body.hour) ? body.hour : new Date().getHours(),
      utm_source: body.utm_source || "direto",
      utm_campaign: body.utm_campaign || "direto",
      utm_medium: body.utm_medium || "direto",
      utm_content: body.utm_content || "direto",
      utm_term: body.utm_term || "direto",
      fbclid: body.fbclid || "",
      variant: body.variant || "A",
      max_page: Number(body.maxPage) || 1,
      visited_pages: Array.isArray(body.visitedPages) ? body.visitedPages : [1],
      dwell_by_page: body.dwellByPage || {},
      answers: body.answers || {},
    };

    if (body.checkoutClicked === true) {
      row.checkout_clicked = true;
    }

    const headers = {
      "Content-Type": "application/json",
      apikey: supabaseKey,
      Prefer: "resolution=merge-duplicates,return=minimal",
    };
    if (!supabaseKey.startsWith("sb_")) {
      headers.Authorization = `Bearer ${supabaseKey}`;
    }

    const r = await fetch(`${supabaseUrl.replace(/\/$/, "")}/rest/v1/quiz_sessions?on_conflict=session_id`, {
      method: "POST",
      headers,
      body: JSON.stringify(row),
    });

    if (!r.ok) {
      const errTxt = await r.text();
      return res.status(500).json({ error: errTxt });
    }

    return res.status(200).json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const expectedPin = process.env.ADMIN_PIN || "2026";
  const providedPin = req.headers["x-admin-pin"] || req.query?.pin || "";

  if (String(providedPin) !== String(expectedPin)) {
    return res.status(401).json({ error: "PIN incorreto" });
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    return res.status(200).json({
      configured: false,
      sessions: [],
      message: "Conecte SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY nas Environment Variables da Vercel para ativar dados reais.",
    });
  }

  try {
    const days = parseInt(req.query?.days || "30", 10);
    let filterQuery = "select=*&order=created_at.desc&limit=2000";
    if (Number.isFinite(days) && days > 0 && days < 3650) {
      const since = new Date(Date.now() - days * 86400 * 1000).toISOString();
      filterQuery += `&created_at=gte.${encodeURIComponent(since)}`;
    }

    const headers = { apikey: supabaseKey };
    if (!supabaseKey.startsWith("sb_")) {
      headers.Authorization = `Bearer ${supabaseKey}`;
    }

    const r = await fetch(`${supabaseUrl.replace(/\/$/, "")}/rest/v1/quiz_sessions?${filterQuery}`, {
      headers,
    });

    if (!r.ok) {
      const txt = await r.text();
      return res.status(500).json({ error: txt });
    }

    const rows = await r.json();
    const sessions = rows.map((row) => ({
      id: row.session_id,
      startedAt: row.created_at,
      updatedAt: row.updated_at,
      hour: row.entry_hour,
      utm_source: row.utm_source,
      utm_campaign: row.utm_campaign,
      utm_medium: row.utm_medium,
      utm_content: row.utm_content,
      utm_term: row.utm_term,
      variant: row.variant,
      maxPage: row.max_page,
      visitedPages: row.visited_pages || [],
      dwellByPage: row.dwell_by_page || {},
      checkoutClicked: !!row.checkout_clicked,
      purchased: !!row.purchased,
      purchaseValue: Number(row.purchase_value || 0),
      answers: row.answers || {},
    }));

    return res.status(200).json({ configured: true, sessions });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}

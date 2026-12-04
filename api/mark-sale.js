import { getSupabaseConfig, getExpectedAdminPin } from "./_supabase.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const expectedPin = getExpectedAdminPin();
  const providedPin = String(req.headers["x-admin-pin"] || "").trim();
  if (providedPin !== expectedPin) {
    return res.status(401).json({ error: "PIN incorreto" });
  }

  const { supabaseUrl, supabaseKey, headers } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) {
    return res.status(400).json({ error: "Supabase não configurado" });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    const sessionId = String(body.sessionId || "").trim();
    const purchased = body.purchased !== false;
    const value = Number(body.value || 47);

    if (!sessionId) {
      return res.status(400).json({ error: "Missing sessionId" });
    }

    const r = await fetch(`${supabaseUrl}/rest/v1/quiz_sessions?session_id=eq.${encodeURIComponent(sessionId)}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({
        checkout_clicked: true,
        purchased,
        purchase_value: purchased ? value : 0,
        updated_at: new Date().toISOString(),
      }),
    });

    if (!r.ok) {
      return res.status(500).json({ error: await r.text() });
    }

    return res.status(200).json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}

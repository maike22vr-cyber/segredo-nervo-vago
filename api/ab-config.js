import { getSupabaseConfig, getExpectedAdminPin } from "./_supabase.js";

const CONFIG_SESSION_ID = "__ab_router_config_v3__";
const DEFAULT_WEIGHTS = { A: 70, B: 30, C: 0, D: 0, E: 0 };

function normalizeWeights(raw) {
  const keys = ["A", "B", "C", "D", "E"];
  const out = {};
  let sum = 0;
  for (const k of keys) {
    const v = Math.max(0, Math.min(1000, Number(raw?.[k] ?? 0) || 0));
    out[k] = v;
    sum += v;
  }
  if (sum <= 0) return { ...DEFAULT_WEIGHTS };
  return out;
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");

  const { supabaseUrl, supabaseKey, headers } = getSupabaseConfig();

  if (req.method === "GET") {
    if (!supabaseUrl || !supabaseKey) {
      return res.status(200).json({ weights: DEFAULT_WEIGHTS, source: "default" });
    }
    try {
      const r = await fetch(
        `${supabaseUrl}/rest/v1/quiz_sessions?session_id=eq.${CONFIG_SESSION_ID}&select=answers,updated_at&limit=1`,
        { headers }
      );
      if (!r.ok) {
        return res.status(200).json({ weights: DEFAULT_WEIGHTS, source: "fallback" });
      }
      const rows = await r.json();
      const saved = rows?.[0]?.answers?.weights;
      return res.status(200).json({
        weights: saved ? normalizeWeights(saved) : DEFAULT_WEIGHTS,
        updatedAt: rows?.[0]?.updated_at || null,
        source: saved ? "supabase" : "default",
      });
    } catch {
      return res.status(200).json({ weights: DEFAULT_WEIGHTS, source: "fallback" });
    }
  }

  if (req.method === "POST") {
    const expectedPin = getExpectedAdminPin();
    const providedPin = String(req.headers["x-admin-pin"] || "").trim();
    if (providedPin !== expectedPin) {
      return res.status(401).json({ error: "PIN incorreto" });
    }
    if (!supabaseUrl || !supabaseKey) {
      return res.status(500).json({ error: "Supabase não configurado na Vercel" });
    }

    try {
      const rawBody = Buffer.isBuffer(req.body) ? req.body.toString("utf8") : req.body;
      const body = typeof rawBody === "string" ? JSON.parse(rawBody || "{}") : rawBody || {};
      const weights = normalizeWeights(body.weights || {});

      const row = {
        session_id: CONFIG_SESSION_ID,
        updated_at: new Date().toISOString(),
        entry_hour: 0,
        utm_source: "diagnostico",
        utm_campaign: "ab_router_config",
        utm_medium: "system",
        utm_content: "weights",
        utm_term: "internal",
        variant: "CFG",
        max_page: 1,
        visited_pages: [1],
        dwell_by_page: {},
        answers: { weights },
      };

      const r = await fetch(`${supabaseUrl}/rest/v1/quiz_sessions?on_conflict=session_id`, {
        method: "POST",
        headers: {
          ...headers,
          Prefer: "resolution=merge-duplicates,return=minimal",
        },
        body: JSON.stringify(row),
      });

      if (!r.ok) {
        const txt = await r.text();
        return res.status(500).json({ error: txt });
      }

      return res.status(200).json({ ok: true, weights });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }

  return res.status(405).json({ error: "Method not allowed" });
}

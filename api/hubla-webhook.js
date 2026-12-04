import { getSupabaseConfig } from "./_supabase.js";

function deepFind(obj, keys) {
  if (!obj || typeof obj !== "object") return null;
  for (const k of keys) {
    if (obj[k] !== undefined && obj[k] !== null && obj[k] !== "") return obj[k];
  }
  for (const val of Object.values(obj)) {
    if (val && typeof val === "object") {
      const found = deepFind(val, keys);
      if (found !== null) return found;
    }
  }
  return null;
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(200).json({ ok: true, info: "Webhook Hubla ativo. Envie eventos POST da Hubla para esta URL." });
  }

  const { supabaseUrl, supabaseKey, headers } = getSupabaseConfig();
  if (!supabaseUrl || !supabaseKey) {
    return res.status(200).json({ ok: true, skipped: "DB not configured" });
  }

  try {
    const payload = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    const eventType = String(payload.type || payload.event || payload.status || "").toLowerCase();
    const innerStatus = String(deepFind(payload, ["status", "paymentStatus", "invoiceStatus"]) || "").toLowerCase();

    const isIgnored =
      eventType.includes("pending") ||
      eventType.includes("created") ||
      eventType.includes("expired") ||
      eventType.includes("refund") ||
      eventType.includes("canceled") ||
      innerStatus === "pending" ||
      innerStatus === "canceled";

    const isPaid =
      !isIgnored &&
      (eventType.includes("payment_succeeded") ||
        eventType.includes("paid") ||
        eventType.includes("approved") ||
        eventType.includes("completed") ||
        eventType.includes("newsale") ||
        eventType.includes("sale") ||
        eventType.includes("purchase") ||
        innerStatus === "paid" ||
        innerStatus === "approved" ||
        innerStatus === "completed");

    if (!isPaid) {
      return res.status(200).json({ ok: true, ignored_event: eventType || innerStatus });
    }

    const sck = deepFind(payload, ["sck", "session_id", "sessionId"]);
    const buyerFirstName = String(deepFind(payload, ["firstName", "first_name", "name", "customerName"]) || "").trim().split(/\s+/)[0].toLowerCase();
    const utmCampaign = deepFind(payload, ["utm_campaign", "utmCampaign"]) || "hubla_direto";
    const utmMedium = deepFind(payload, ["utm_medium", "utmMedium"]) || "hubla_direto";
    const utmContent = deepFind(payload, ["utm_content", "utmContent", "src"]) || "hubla_direto";
    const utmTerm = deepFind(payload, ["utm_term", "utmTerm"]) || "";
    const invoiceId = String(deepFind(payload, ["invoiceId", "id", "transaction_id"]) || "hubla-" + Date.now());

    const rawAmount = Number(deepFind(payload, ["totalAmountCents", "amountCents", "amount", "value", "total"]) || 47);
    const amountBRL = rawAmount >= 500 ? Number((rawAmount / 100).toFixed(2)) : rawAmount;

    // 1) Tentativa exata via sck (session_id)
    if (sck) {
      const checkRes = await fetch(`${supabaseUrl}/rest/v1/quiz_sessions?session_id=eq.${encodeURIComponent(sck)}&select=session_id`, { headers });
      const found = await checkRes.json();
      if (Array.isArray(found) && found.length > 0) {
        await fetch(`${supabaseUrl}/rest/v1/quiz_sessions?session_id=eq.${encodeURIComponent(sck)}`, {
          method: "PATCH",
          headers,
          body: JSON.stringify({
            checkout_clicked: true,
            purchased: true,
            purchase_value: amountBRL,
            hubla_invoice_id: invoiceId,
            updated_at: new Date().toISOString(),
          }),
        });
        return res.status(200).json({ ok: true, matched: "sck", session_id: sck, value: amountBRL });
      }
    }

    // 2) Se a Hubla não devolveu sck, busca a sessão recente (últimas 12h) que clicou no checkout
    const since12h = new Date(Date.now() - 12 * 3600 * 1000).toISOString();
    const recentRes = await fetch(
      `${supabaseUrl}/rest/v1/quiz_sessions?purchased=eq.false&created_at=gte.${encodeURIComponent(since12h)}&order=updated_at.desc&limit=40`,
      { headers }
    );
    const recentList = await recentRes.json();
    if (Array.isArray(recentList) && recentList.length > 0) {
      const candidate =
        recentList.find((r) => buyerFirstName && String(r.answers?.name || "").trim().toLowerCase().startsWith(buyerFirstName)) ||
        recentList.find((r) => r.checkout_clicked && utmContent !== "hubla_direto" && r.utm_content === utmContent) ||
        recentList.find((r) => r.checkout_clicked);

      if (candidate) {
        await fetch(`${supabaseUrl}/rest/v1/quiz_sessions?session_id=eq.${encodeURIComponent(candidate.session_id)}`, {
          method: "PATCH",
          headers,
          body: JSON.stringify({
            checkout_clicked: true,
            purchased: true,
            purchase_value: amountBRL,
            hubla_invoice_id: invoiceId,
            updated_at: new Date().toISOString(),
          }),
        });
        return res.status(200).json({ ok: true, matched: "recent_checkout_session", session_id: candidate.session_id, value: amountBRL });
      }
    }

    // 3) Fallback: cria registro de venda atribuído às UTMs
    await fetch(`${supabaseUrl}/rest/v1/quiz_sessions?on_conflict=session_id`, {
      method: "POST",
      headers: { ...headers, Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({
        session_id: sck || `hubla-${invoiceId}`,
        entry_hour: new Date().getHours(),
        utm_source: "meta",
        utm_campaign: utmCampaign,
        utm_medium: utmMedium,
        utm_content: utmContent,
        utm_term: utmTerm,
        max_page: 28,
        checkout_clicked: true,
        purchased: true,
        purchase_value: amountBRL,
        hubla_invoice_id: invoiceId,
      }),
    });

    return res.status(200).json({ ok: true, matched: "fallback_utm", value: amountBRL });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}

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

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseKey) {
    return res.status(200).json({ ok: true, skipped: "DB not configured" });
  }

  try {
    const payload = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    const eventType = String(payload.type || payload.event || payload.status || "").toLowerCase();

    const isPaid =
      eventType.includes("payment_succeeded") ||
      eventType.includes("paid") ||
      eventType.includes("approved") ||
      eventType.includes("sale") ||
      eventType.includes("purchase") ||
      String(deepFind(payload, ["status", "paymentStatus"]) || "").toLowerCase() === "paid";

    if (!isPaid) {
      return res.status(200).json({ ok: true, ignored_event: eventType });
    }

    const sck = deepFind(payload, ["sck", "session_id", "sessionId"]);
    const utmCampaign = deepFind(payload, ["utm_campaign", "utmCampaign"]) || "hubla_direto";
    const utmMedium = deepFind(payload, ["utm_medium", "utmMedium"]) || "hubla_direto";
    const utmContent = deepFind(payload, ["utm_content", "utmContent", "src"]) || "hubla_direto";
    const utmTerm = deepFind(payload, ["utm_term", "utmTerm"]) || "";
    const invoiceId = String(deepFind(payload, ["invoiceId", "id", "transaction_id"]) || "hubla-" + Date.now());

    const rawAmount = Number(deepFind(payload, ["totalAmountCents", "amountCents", "amount", "value", "total"]) || 47);
    const amountBRL = rawAmount >= 500 ? Number((rawAmount / 100).toFixed(2)) : rawAmount;

    const baseUrl = supabaseUrl.replace(/\/$/, "");
    const headers = {
      "Content-Type": "application/json",
      apikey: supabaseKey,
    };
    if (!supabaseKey.startsWith("sb_")) {
      headers.Authorization = `Bearer ${supabaseKey}`;
    }

    if (sck) {
      const checkRes = await fetch(`${baseUrl}/rest/v1/quiz_sessions?session_id=eq.${encodeURIComponent(sck)}&select=session_id`, { headers });
      const found = await checkRes.json();
      if (Array.isArray(found) && found.length > 0) {
        await fetch(`${baseUrl}/rest/v1/quiz_sessions?session_id=eq.${encodeURIComponent(sck)}`, {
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

    // Fallback: associa à sessão recente com clique no checkout e mesmo utm_content ou cria registro atribuído
    await fetch(`${baseUrl}/rest/v1/quiz_sessions?on_conflict=session_id`, {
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

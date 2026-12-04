export function getSupabaseConfig() {
  const rawUrl = String(process.env.SUPABASE_URL || "");
  const urlMatch = rawUrl.match(/https:\/\/[a-z0-9-]+\.supabase\.co/i);
  const supabaseUrl = urlMatch ? urlMatch[0] : rawUrl.trim().replace(/\/$/, "");

  let rawKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || "").trim();
  if (rawKey.includes("=")) {
    const secretMatch = rawKey.match(/(sb_secret_[A-Za-z0-9_-]+|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+|sb_publishable_[A-Za-z0-9_-]+)/);
    if (secretMatch) rawKey = secretMatch[1];
  }
  rawKey = rawKey.replace(/^["']|["']$/g, "").trim();

  const headers = {
    "Content-Type": "application/json",
    apikey: rawKey,
  };
  if (rawKey && !rawKey.startsWith("sb_")) {
    headers.Authorization = `Bearer ${rawKey}`;
  }

  return { supabaseUrl, supabaseKey: rawKey, headers };
}

export function getExpectedAdminPin() {
  let raw = String(process.env.ADMIN_PIN || "2026").trim();
  if (raw.toUpperCase().startsWith("ADMIN_PIN=")) {
    raw = raw.slice("ADMIN_PIN=".length).trim();
  }
  return raw.replace(/^["']|["']$/g, "").trim();
}

// MandateCheck API — audit log (backed by Cloudflare KV via Worker).
//
// GET /api/audit?limit=50 -> 200 { entries: [...] } newest first.
// Entries are minimal (time, event, verdict, action, amount, currency,
// short nonce). If storage is not configured this returns 501 honestly
// instead of fake data.
function send(res, status, body) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.statusCode = status;
  return res.end(JSON.stringify(body));
}

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") { res.statusCode = 204; return res.end(); }
  if (req.method !== "GET") {
    return send(res, 405, { error: "method_not_allowed", allowed: ["GET"] });
  }
  const base = process.env.MANDATE_STORE_URL;
  const key = process.env.MANDATE_STORE_KEY;
  if (!base || !key) {
    return send(res, 501, {
      error: "storage_not_configured",
      message: "Audit storage is not configured on this deployment."
    });
  }
  let limit = 50;
  try {
    const u = new URL(req.url, "http://localhost");
    const n = parseInt(u.searchParams.get("limit") || "50", 10);
    if (isFinite(n)) limit = Math.min(100, Math.max(1, n));
  } catch (e) { /* keep default */ }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const r = await fetch(base + "/audit?limit=" + limit, {
      headers: { "x-store-key": key, "User-Agent": "MandateCheck/1.0" },
      signal: ctrl.signal
    });
    if (!r.ok) {
      return send(res, 502, { error: "store_unavailable", message: "Audit store returned HTTP " + r.status + "." });
    }
    const data = await r.json().catch(() => null);
    if (!data || !Array.isArray(data.entries)) {
      return send(res, 502, { error: "store_unavailable", message: "Audit store returned an unexpected response." });
    }
    return send(res, 200, { entries: data.entries, count: data.entries.length });
  } catch (e) {
    return send(res, 502, { error: "store_unavailable", message: "Could not reach the audit store." });
  } finally {
    clearTimeout(timer);
  }
};

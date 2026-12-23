// MandateCheck API — create a mandate, get an HMAC-SHA256 signed token.
//
// POST /api/mandates
//   { "agent": "ShoppingBot", "action": "payment", "maxAmount": 500,
//     "currency": "INR", "expiryHours": 24 }
// -> 201 { token, mandate: {agent, action, maxAmount, currency, iat, exp, nonce},
//          expiresAt, stored }
//
// Token format: base64url(payloadJson) + "." + base64url(HMAC-SHA256(payloadB64))
// Secret: MANDATE_SECRET env var (never in code). The mandate record is also
// written to the registry store (Cloudflare KV via Worker) when configured,
// which enables revocation checks and audit. Token verification itself is
// stateless and does not depend on the store.
const crypto = require("crypto");

const buckets = new Map(); // ip -> [timestamps] (best-effort, per instance)
function rateLimited(ip, limit, windowMs) {
  const now = Date.now();
  const arr = (buckets.get(ip) || []).filter((t) => now - t < windowMs);
  arr.push(now);
  buckets.set(ip, arr);
  if (buckets.size > 5000) buckets.clear();
  return arr.length > limit;
}

function send(res, status, body) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.statusCode = status;
  return res.end(JSON.stringify(body));
}

function cors(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
}

async function store(path, method, body) {
  const base = process.env.MANDATE_STORE_URL;
  const key = process.env.MANDATE_STORE_KEY;
  if (!base || !key) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 3000);
  try {
    const r = await fetch(base + path, {
      method,
      headers: { "Content-Type": "application/json", "x-store-key": key, "User-Agent": "MandateCheck/1.0" },
      body: body ? JSON.stringify(body) : undefined,
      signal: ctrl.signal
    });
    if (!r.ok) return null;
    return await r.json().catch(() => ({}));
  } catch (e) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

module.exports = async (req, res) => {
  cors(res);
  if (req.method === "OPTIONS") { res.statusCode = 204; return res.end(); }
  if (req.method !== "POST") {
    return send(res, 405, { error: "method_not_allowed", allowed: ["POST"] });
  }
  const ip = (req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "unknown";
  if (rateLimited(ip, 30, 60000)) {
    res.setHeader("Retry-After", "60");
    return send(res, 429, { error: "rate_limited", message: "Too many mandate creations. Try again in a minute." });
  }
  const secret = process.env.MANDATE_SECRET;
  if (!secret) {
    return send(res, 500, { error: "server_misconfigured", message: "MANDATE_SECRET is not set on the server." });
  }

  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch (e) { body = null; } }
  if (!body || typeof body !== "object") {
    return send(res, 400, { error: "invalid_json", message: "Send a JSON body." });
  }

  const agent = typeof body.agent === "string" ? body.agent.trim() : "";
  const action = typeof body.action === "string" ? body.action.trim().toLowerCase() : "";
  const maxAmount = body.maxAmount != null ? body.maxAmount : body.max_amount;
  const currency = (typeof body.currency === "string" && body.currency.trim()
    ? body.currency.trim().toUpperCase() : "INR");
  const expiryHours = body.expiryHours != null ? body.expiryHours
    : (body.expiry_hours != null ? body.expiry_hours : 24);

  if (agent.length < 1 || agent.length > 80) {
    return send(res, 400, { error: "invalid_agent", message: "agent must be a string of 1-80 characters." });
  }
  if (!/^[a-z0-9_-]{1,40}$/.test(action)) {
    return send(res, 400, { error: "invalid_action", message: "action must match ^[a-z0-9_-]{1,40}$ (e.g. \"payment\")." });
  }
  if (typeof maxAmount !== "number" || !isFinite(maxAmount) || maxAmount <= 0 || maxAmount > 1e9) {
    return send(res, 400, { error: "invalid_max_amount", message: "maxAmount must be a number > 0 and <= 1000000000." });
  }
  if (!/^[A-Z]{3}$/.test(currency)) {
    return send(res, 400, { error: "invalid_currency", message: "currency must be a 3-letter code (e.g. \"INR\")." });
  }
  if (typeof expiryHours !== "number" || !isFinite(expiryHours) || expiryHours <= 0 || expiryHours > 24 * 365) {
    return send(res, 400, { error: "invalid_expiry", message: "expiryHours must be a number > 0 and <= 8760." });
  }

  const iat = Math.floor(Date.now() / 1000);
  const exp = iat + Math.round(expiryHours * 3600);
  const nonce = crypto.randomBytes(12).toString("base64url");
  const payload = { agent, action, maxAmount, currency, iat, exp, nonce };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(payloadB64).digest("base64url");
  const token = payloadB64 + "." + sig;

  const record = { ...payload, revoked: false, createdAt: new Date(iat * 1000).toISOString() };
  const storedRes = await store("/mandates", "POST", { nonce, record });
  await store("/audit", "POST", {
    entry: {
      time: new Date().toISOString(), event: "mandate_created",
      nonce: nonce.slice(0, 8), agent, action, maxAmount, currency
    }
  });

  return send(res, 201, {
    token,
    mandate: payload,
    expiresAt: new Date(exp * 1000).toISOString(),
    stored: !!storedRes,
    storage: process.env.MANDATE_STORE_URL ? "cloudflare-kv" : "stateless-only"
  });
};

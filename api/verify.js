// MandateCheck API — verify a signed mandate token against a requested action.
//
// POST /api/verify
//   { "token": "<base64url(payload)>.<base64url(hmac-sha256)>",
//     "action": "payment", "amount": 350, "currency": "INR" }
// -> 200 { verdict: "ALLOWED" | "BLOCKED", reason, code, mandate? }
//
// Checks, in order: token format -> HMAC signature (timing-safe) -> expiry ->
// action match -> currency match -> amount within maxAmount -> registry
// revocation (when the Cloudflare KV store is configured). A tampered token
// fails the signature check and is always BLOCKED. Every verdict is written
// to the audit log when storage is configured.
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
  if (rateLimited(ip, 120, 60000)) {
    res.setHeader("Retry-After", "60");
    return send(res, 429, { error: "rate_limited", message: "Too many verification requests. Try again in a minute." });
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
  const token = typeof body.token === "string" ? body.token.trim() : "";
  const action = typeof body.action === "string" ? body.action.trim().toLowerCase() : "";
  const amount = body.amount;
  const currency = typeof body.currency === "string" && body.currency.trim()
    ? body.currency.trim().toUpperCase() : null;

  if (!token) return send(res, 400, { error: "missing_token", message: "token (string) is required." });
  if (token.length > 4096) return send(res, 400, { error: "invalid_token", message: "token is too long." });
  if (!action) return send(res, 400, { error: "missing_action", message: "action (string) is required." });
  if (typeof amount !== "number" || !isFinite(amount) || amount < 0) {
    return send(res, 400, { error: "invalid_amount", message: "amount must be a number >= 0." });
  }
  if (currency !== null && !/^[A-Z]{3}$/.test(currency)) {
    return send(res, 400, { error: "invalid_currency", message: "currency must be a 3-letter code (e.g. \"INR\")." });
  }

  let payload = null;
  let verdict = "BLOCKED";
  let code = "invalid_token";
  let reason = "Token is malformed.";

  const parts = token.split(".");
  if (parts.length === 2 && parts[0] && parts[1]) {
    const expected = crypto.createHmac("sha256", secret).update(parts[0]).digest();
    let given = null;
    try { given = Buffer.from(parts[1], "base64url"); } catch (e) { given = null; }
    const sigOk = !!given && given.length === expected.length &&
      crypto.timingSafeEqual(given, expected);
    if (!sigOk) {
      code = "bad_signature";
      reason = "Signature check failed. The token was tampered with or not issued by MandateCheck.";
    } else {
      try {
        payload = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
      } catch (e) {
        payload = null;
      }
      if (!payload || typeof payload !== "object" ||
          typeof payload.agent !== "string" || typeof payload.action !== "string" ||
          typeof payload.currency !== "string" || !/^[A-Z]{3}$/.test(payload.currency) ||
          typeof payload.exp !== "number" || !isFinite(payload.exp) ||
          typeof payload.maxAmount !== "number" || !isFinite(payload.maxAmount) || payload.maxAmount < 0) {
        code = "invalid_payload";
        reason = "Token payload is invalid.";
        payload = null;
      } else if (Math.floor(Date.now() / 1000) > payload.exp) {
        code = "expired";
        reason = "Mandate expired at " + new Date(payload.exp * 1000).toISOString() + ".";
      } else if (payload.action !== action) {
        code = "action_mismatch";
        reason = "Mandate only allows \"" + payload.action + "\", not \"" + action + "\".";
      } else if (currency !== null && payload.currency !== currency) {
        code = "currency_mismatch";
        reason = "Mandate is in " + payload.currency + ", not " + currency + ".";
      } else if (amount > payload.maxAmount) {
        code = "over_limit";
        reason = amount + " " + payload.currency + " exceeds the mandate limit of " +
          payload.maxAmount + " " + payload.currency + " per action.";
      } else {
        verdict = "ALLOWED";
        code = "within_mandate";
        reason = payload.agent + " may perform \"" + payload.action + "\" up to " +
          payload.maxAmount + " " + payload.currency + " until " +
          new Date(payload.exp * 1000).toISOString() + ". This " + amount + " " +
          payload.currency + " action is within scope.";
      }
    }
  }

  // Registry revocation check (only meaningful for a validly signed token).
  let registry = process.env.MANDATE_STORE_URL ? "unavailable" : "stateless-only";
  if (payload && payload.nonce && process.env.MANDATE_STORE_URL) {
    const rec = await store("/mandates/" + encodeURIComponent(payload.nonce), "GET");
    if (rec && typeof rec === "object" && "revoked" in rec) {
      registry = "checked";
      if (rec.revoked && verdict === "ALLOWED") {
        verdict = "BLOCKED";
        code = "revoked";
        reason = "This mandate was revoked by its owner.";
      }
    } else if (rec && rec.error === "not_found") {
      registry = "checked";
    }
  }

  await store("/audit", "POST", {
    entry: {
      time: new Date().toISOString(), event: "verify", verdict, code,
      nonce: payload && payload.nonce ? String(payload.nonce).slice(0, 8) : null,
      action, amount, currency: currency || (payload ? payload.currency : null)
    }
  });

  return send(res, 200, {
    verdict,
    code,
    reason,
    registry,
    mandate: payload ? {
      agent: payload.agent, action: payload.action,
      maxAmount: payload.maxAmount, currency: payload.currency,
      expiresAt: new Date(payload.exp * 1000).toISOString()
    } : null
  });
};

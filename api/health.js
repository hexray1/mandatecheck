// MandateCheck API — health check.
// Real serverless endpoint. Storage (mandate registry + audit) runs on
// Cloudflare KV via a Worker when MANDATE_STORE_URL / MANDATE_STORE_KEY are
// configured; signed-token verification works statelessly either way.
module.exports = (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") { res.statusCode = 204; return res.end(); }
  if (req.method !== "GET") {
    res.statusCode = 405;
    return res.end(JSON.stringify({ error: "method_not_allowed", allowed: ["GET"] }));
  }
  res.statusCode = 200;
  return res.end(JSON.stringify({
    status: "ok",
    service: "mandatecheck",
    version: "1.0.0",
    time: new Date().toISOString(),
    storage: process.env.MANDATE_STORE_URL ? "cloudflare-kv" : "stateless-only",
    endpoints: {
      health: "GET /api/health",
      createMandate: "POST /api/mandates",
      verify: "POST /api/verify",
      audit: "GET /api/audit"
    }
  }));
};

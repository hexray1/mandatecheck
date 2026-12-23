"use strict";
/* MandateCheck — shared app logic.
   Dashboard mandate create/verify call the real serverless API
   (POST /api/mandates -> HMAC-signed token, POST /api/verify -> verdict).
   If the API is unreachable, both fall back to a clearly labeled LOCAL
   DEMO check. Account, mandate list and audit log are stored locally
   (localStorage). Sample records are labeled DEMO. */
var LS = { user: "mc_user", session: "mc_session", auth: "mc_auth", mandates: "mc_mandates", audit: "mc_audit", settings: "mc_settings" };
function load(key, fallback) { try { var v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; } }
function save(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { toast("Storage full or blocked — data could not be saved."); } }
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
function fmtMoney(n) { return "₹" + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 }); }
function fmtDate(ts) { var d = new Date(ts); return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) + ", " + d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }); }
var ACTIONS = { refund: "Issue refund", payment: "Make payment", purchase: "Purchase / order", discount: "Give discount", email: "Send email campaign", data_export: "Export data" };

function hashPassword(pw) {
  /* Simple non-cryptographic hash (FNV-1a + djb2 mix) for the LOCAL DEMO only.
     A real product must hash server-side with bcrypt/argon2 + salt. */
  var h1 = 0x811c9dc5, h2 = 5381, i, c;
  var s = "mc-demo::" + pw;
  for (i = 0; i < s.length; i++) { c = s.charCodeAt(i); h1 ^= c; h1 = Math.imul(h1, 0x01000193); h2 = ((h2 << 5) + h2 + c) | 0; }
  return "fnv1a-djb2$" + (h1 >>> 0).toString(16) + "$" + (h2 >>> 0).toString(16);
}

var toastTimer = null;
function toast(msg) {
  var t = document.getElementById("toast");
  if (!t) { t = document.createElement("div"); t.id = "toast"; t.className = "toast"; document.body.appendChild(t); }
  t.textContent = msg; t.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove("show"); }, 3400);
}

/* ---------- state ---------- */
var mandates = load(LS.mandates, []);
var audit = load(LS.audit, []);
var settings = load(LS.settings, { alerts: true, confirmRevoke: true, autoDemo: true });
var lastCode = "";
function persist() { save(LS.mandates, mandates); save(LS.audit, audit); }

/* ---------- auth (shared key: mc_auth + mc_user/mc_session) ---------- */
function currentUser() {
  var auth = load(LS.auth, null);
  if (auth && auth.email) return auth;
  if (load(LS.session, null)) return load(LS.user, null);
  return null;
}
function setSession(user) {
  save(LS.auth, { name: user.name, email: user.email, guest: !!user.guest, ts: Date.now() });
  save(LS.session, true);
}
function requireAuth() {
  if (!currentUser()) { window.location.replace("login.html"); return false; }
  return true;
}
function logout() {
  localStorage.removeItem(LS.auth);
  localStorage.removeItem(LS.session);
  window.location.href = "index.html";
}
function fieldErr(id, show) { var el = document.getElementById(id); if (el) el.classList.toggle("show", !!show); return !show; }
var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function initSignup() {
  var form = document.getElementById("signupForm");
  if (!form) return;
  form.addEventListener("submit", function (ev) {
    ev.preventDefault();
    var name = document.getElementById("sName").value.trim();
    var email = document.getElementById("sEmail").value.trim().toLowerCase();
    var pass = document.getElementById("sPass").value;
    var ok = true;
    ok = fieldErr("eName", name.length < 1) && ok;
    ok = fieldErr("eEmail", !EMAIL_RE.test(email)) && ok;
    ok = fieldErr("ePass", pass.length < 6) && ok;
    if (!ok) return;
    var existing = load(LS.user, null), eAuth = document.getElementById("eAuth");
    if (existing && existing.email === email && existing.passDigest) {
      eAuth.textContent = "An account with this email already exists in this browser — log in instead.";
      eAuth.classList.add("show"); return;
    }
    var user = { name: name, email: email, passDigest: hashPassword(pass), createdAt: Date.now() };
    save(LS.user, user); setSession(user);
    window.location.href = "dashboard.html";
  });
}

function initLogin() {
  var form = document.getElementById("loginForm");
  if (form) form.addEventListener("submit", function (ev) {
    ev.preventDefault();
    var email = document.getElementById("lEmail").value.trim().toLowerCase();
    var pass = document.getElementById("lPass").value;
    var ok = true;
    ok = fieldErr("eEmail", !EMAIL_RE.test(email)) && ok;
    ok = fieldErr("ePass", pass.length < 6) && ok;
    if (!ok) return;
    var existing = load(LS.user, null), eAuth = document.getElementById("eAuth");
    if (!existing) { eAuth.textContent = "No demo account found in this browser yet — sign up first, or continue as demo guest."; eAuth.classList.add("show"); return; }
    if (!existing.passDigest) { eAuth.textContent = "This demo account was saved in an older format — sign up again with the same email to refresh it."; eAuth.classList.add("show"); return; }
    if (existing.email !== email || existing.passDigest !== hashPassword(pass)) { eAuth.textContent = "Email or password doesn't match the demo account in this browser."; eAuth.classList.add("show"); return; }
    setSession(existing);
    window.location.href = "dashboard.html";
  });
  var guest = document.getElementById("guestBtn");
  if (guest) guest.addEventListener("click", function () {
    setSession({ name: "Demo Guest", email: "guest@demo.local", guest: true });
    window.location.href = "dashboard.html";
  });
}

/* ---------- nav auth state (landing / pricing) ---------- */
function renderNav() {
  var el = document.getElementById("navCta");
  if (!el) return;
  var u = currentUser();
  if (u) {
    el.innerHTML = '<a class="btn btn-sm btn-ghost" href="settings.html">⚙️ ' + esc(String(u.name).split(" ")[0]) + '</a>' +
      '<a class="btn btn-sm btn-primary" href="dashboard.html">Dashboard</a>';
  } else {
    el.innerHTML = '<a class="btn btn-sm btn-ghost" href="login.html">Log in</a>' +
      '<a class="btn btn-sm btn-primary" href="signup.html">Sign up free</a>';
  }
}

/* ---------- mandates ---------- */
function genCode() {
  var chars = "ABCDEFGHJKMNPQRSTUVWXYZ23456789", s = "";
  for (var i = 0; i < 6; i++) s += chars[Math.floor(Math.random() * chars.length)];
  var code = "MND-" + s;
  return mandates.some(function (m) { return m.code === code; }) ? genCode() : code;
}
function mandateStatus(m) { if (m.revoked) return "revoked"; if (Date.now() > m.expiry) return "expired"; return "active"; }
function isToken(code) { return typeof code === "string" && code.indexOf(".") > 0 && code.length > 30; }
function shortCode(code) { code = String(code || ""); return code.length > 22 ? code.slice(0, 14) + "…" + code.slice(-6) : code; }
function apiPost(path, body) {
  var ctrl = ("AbortController" in window) ? new AbortController() : null;
  var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 8000) : null;
  return fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: ctrl ? ctrl.signal : undefined
  }).then(function (r) {
    if (timer) clearTimeout(timer);
    return r.json().catch(function () { return null; }).then(function (data) {
      if (!r.ok || !data) throw new Error("API HTTP " + r.status);
      return data;
    });
  }, function (e) { if (timer) clearTimeout(timer); throw e; });
}
function localVerify(code, action, amount) {
  var m = mandates.find(function (x) { return x.code === code; });
  if (!m) return { allowed: false, agent: "—", reason: "Mandate code " + shortCode(code) + " not found locally. Unknown codes are always blocked." };
  if (m.revoked) return { allowed: false, agent: m.agent, reason: "Mandate " + shortCode(code) + " was revoked by the owner. " + m.agent + " can no longer act under it." };
  if (Date.now() > m.expiry) return { allowed: false, agent: m.agent, reason: "Mandate " + shortCode(code) + " expired on " + fmtDate(m.expiry) + ". Create a fresh mandate to continue." };
  if (m.action !== action) return { allowed: false, agent: m.agent, reason: m.agent + " is only allowed to \"" + (ACTIONS[m.action] || m.action) + "\", not \"" + (ACTIONS[action] || action) + "\"." };
  if (amount > m.maxAmount) return { allowed: false, agent: m.agent, reason: fmtMoney(amount) + " exceeds the mandate limit of " + fmtMoney(m.maxAmount) + " per action." };
  return { allowed: true, agent: m.agent, reason: m.agent + " may " + (ACTIONS[action] || action).toLowerCase() + " up to " + fmtMoney(m.maxAmount) + " until " + fmtDate(m.expiry) + ". This " + fmtMoney(amount) + " action is within scope." };
}

function initTool() {
  var createForm = document.getElementById("createForm");
  var verifyForm = document.getElementById("verifyForm");
  if (!createForm && !verifyForm) return;
  var exp = document.getElementById("fExpiry");
  if (exp && !exp.value) {
    var d = new Date(Date.now() + 7 * 86400000);
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    exp.value = d.toISOString().slice(0, 16);
  }
  if (settings.autoDemo && !mandates.length && !audit.length) loadDemo(true);

  if (createForm) createForm.addEventListener("submit", function (ev) {
    ev.preventDefault();
    var agent = document.getElementById("fAgent").value.trim();
    var action = document.getElementById("fAction").value;
    var amount = parseFloat(document.getElementById("fAmount").value);
    var expiryVal = document.getElementById("fExpiry").value;
    var expiry = expiryVal ? new Date(expiryVal).getTime() : NaN;
    var ok = true;
    ok = fieldErr("eAgent", agent.length < 2 || agent.length > 40) && ok;
    ok = fieldErr("eAmount", !(amount > 0)) && ok;
    ok = fieldErr("eExpiry", !(expiry > Date.now())) && ok;
    if (!ok) { toast("Please fix the highlighted fields."); return; }
    var btn = createForm.querySelector("button[type=submit]");
    if (btn) { btn.disabled = true; btn.textContent = "Creating via API…"; }
    function done(m, sourceLabel) {
      mandates.unshift(m); persist(); lastCode = m.code;
      document.getElementById("codeVal").textContent = m.code;
      var lbl = document.getElementById("codeLbl");
      if (lbl) lbl.textContent = sourceLabel;
      document.getElementById("codeBox").classList.add("show");
      renderMandates(); renderDashboardStats();
      if (btn) { btn.disabled = false; btn.textContent = "Generate signed mandate token"; }
    }
    var expiryHours = Math.max(0.01, (expiry - Date.now()) / 3600000);
    apiPost("/api/mandates", { agent: agent, action: action, maxAmount: amount, currency: "INR", expiryHours: expiryHours })
      .then(function (data) {
        if (!data.token) throw new Error("No token in API response");
        var expMs = data.expiresAt ? new Date(data.expiresAt).getTime() : expiry;
        done({ code: data.token, token: data.token, agent: agent, action: action, maxAmount: amount, expiry: expMs, createdAt: Date.now(), revoked: false, demo: false, source: "api" },
          "Signed mandate token — issued by live API (POST /api/mandates). Give this to your agent:");
        toast("Live API issued a signed mandate token for " + agent + ".");
      })
      .catch(function () {
        var m = { code: genCode(), agent: agent, action: action, maxAmount: amount, expiry: expiry, createdAt: Date.now(), revoked: false, demo: true, source: "local-fallback" };
        done(m, "LOCAL DEMO FALLBACK — API unreachable, so this is a local demo code only (not a signed token):");
        toast("API unreachable — created a LOCAL DEMO code instead: " + m.code);
      });
  });

  if (verifyForm) verifyForm.addEventListener("submit", function (ev) {
    ev.preventDefault();
    var raw = document.getElementById("vCode").value.trim();
    var code = /^mnd-/i.test(raw) ? raw.toUpperCase() : raw; /* tokens are case-sensitive */
    var action = document.getElementById("vAction").value;
    var amount = parseFloat(document.getElementById("vAmount").value);
    var ok = true;
    ok = fieldErr("eCode", code.length < 4) && ok;
    ok = fieldErr("eVAmount", !(amount >= 0)) && ok;
    if (!ok) { toast("Please fix the highlighted fields."); return; }
    var btn = verifyForm.querySelector("button[type=submit]");
    function show(allowed, reason, agentName, sourceLabel) {
      audit.unshift({ ts: Date.now(), code: code, agent: agentName || "—", action: action, amount: amount, verdict: allowed ? "ALLOWED" : "BLOCKED", reason: reason, source: sourceLabel });
      if (audit.length > 200) audit = audit.slice(0, 200);
      persist(); renderAudit(); renderDashboardStats(); renderRecent();
      var v = document.getElementById("verdict");
      v.className = "verdict show " + (allowed ? "ok" : "no");
      document.getElementById("verdictBig").textContent = (allowed ? "✅ ALLOWED" : "⛔ BLOCKED") + " · " + sourceLabel;
      document.getElementById("verdictWhy").textContent = reason;
      if (btn) { btn.disabled = false; btn.textContent = "Run verification check"; }
      if (!allowed && settings.alerts) toast("⛔ BLOCKED: " + reason);
    }
    if (!isToken(code)) {
      var local = localVerify(code, action, amount);
      show(local.allowed, local.reason, local.agent, "LOCAL DEMO");
      return;
    }
    if (btn) { btn.disabled = true; btn.textContent = "Verifying via API…"; }
    apiPost("/api/verify", { token: code, action: action, amount: amount, currency: "INR" })
      .then(function (data) {
        if (data.verdict !== "ALLOWED" && data.verdict !== "BLOCKED") throw new Error("No verdict in API response");
        show(data.verdict === "ALLOWED", data.reason || "", data.mandate ? data.mandate.agent : "—", "LIVE API");
      })
      .catch(function () {
        var local = localVerify(code, action, amount);
        show(local.allowed, "API unreachable — local demo fallback verdict. " + local.reason, local.agent, "LOCAL DEMO FALLBACK");
      });
  });
  renderMandates(); renderAudit();
}

function copyCode() {
  var code = document.getElementById("codeVal").textContent;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(code).then(function () { toast("Copied " + code); }, function () { toast("Copy failed — code is " + code); });
  } else { toast("Code: " + code); }
}
function fillVerify() {
  if (!lastCode) return;
  var m = mandates.find(function (x) { return x.code === lastCode; });
  document.getElementById("vCode").value = lastCode;
  if (m) { document.getElementById("vAction").value = m.action; document.getElementById("vAmount").value = Math.max(1, Math.floor(m.maxAmount / 2)); }
  document.getElementById("vAmount").focus();
  toast("Verifier filled with " + lastCode + " — hit Run verification check.");
}
function revokeMandate(code) {
  var m = mandates.find(function (x) { return x.code === code; });
  if (!m || m.revoked) return;
  var warn = isToken(code)
    ? "Remove this signed token from your local list? Note: there is no server revocation endpoint yet, so the token itself stays valid until it expires — do not share it."
    : "Revoke mandate " + code + " for " + m.agent + "? The next local verification will be BLOCKED.";
  if (settings.confirmRevoke && !confirm(warn)) return;
  m.revoked = true; persist(); renderMandates(); renderDashboardStats();
  toast(isToken(code) ? "Removed locally. The signed token remains valid until expiry (no server revocation yet)." : "Mandate " + code + " revoked. Future local checks will be BLOCKED.");
}
function renderMandates() {
  var el = document.getElementById("mandateArea");
  if (!el) return;
  if (!mandates.length) {
    el.innerHTML = '<div class="tbl-wrap"><div class="empty"><div class="big-ic">🛡️</div><strong>No mandates yet</strong><p>Create your first mandate above — it takes 20 seconds.</p></div></div>';
    return;
  }
  var rows = mandates.map(function (m) {
    var st = mandateStatus(m);
    var badge = st === "active" ? '<span class="badge badge-live">ACTIVE</span>' : st === "revoked" ? '<span class="badge badge-revoked">REVOKED</span>' : '<span class="badge badge-expired">EXPIRED</span>';
    var demo = m.source === "api" ? ' <span class="badge badge-live">LIVE API TOKEN</span>' : m.demo ? ' <span class="badge badge-demo">DEMO</span>' : "";
    var btn = st === "active" ? '<button class="btn btn-sm btn-danger" onclick="revokeMandate(\'' + m.code + '\')">Revoke</button>' : '<span style="color:var(--dim)">—</span>';
    return "<tr><td class='mono' title='" + esc(m.code) + "'><strong>" + esc(shortCode(m.code)) + "</strong>" + demo + "</td><td>" + esc(m.agent) + "</td><td>" + esc(ACTIONS[m.action] || m.action) +
      "</td><td>" + fmtMoney(m.maxAmount) + "</td><td>" + fmtDate(m.expiry) + "</td><td>" + badge + "</td><td>" + btn + "</td></tr>";
  }).join("");
  el.innerHTML = '<div class="tbl-wrap"><table><thead><tr><th>Code</th><th>Agent</th><th>Allowed action</th><th>Max amount</th><th>Expires</th><th>Status</th><th></th></tr></thead><tbody>' + rows + "</tbody></table></div>";
}
function renderAudit() {
  var el = document.getElementById("auditArea");
  if (!el) return;
  if (!audit.length) {
    el.innerHTML = '<div class="tbl-wrap"><div class="empty"><div class="big-ic">🧾</div><strong>No verification checks yet</strong><p>Run the verifier above — every check will be logged here.</p></div></div>';
    return;
  }
  var rows = audit.slice(0, 25).map(function (a) {
    var badge = a.verdict === "ALLOWED" ? '<span class="badge badge-live">ALLOWED</span>' : '<span class="badge badge-revoked">BLOCKED</span>';
    return "<tr><td>" + fmtDate(a.ts) + "</td><td class='mono' title='" + esc(a.code) + "'>" + esc(shortCode(a.code)) + (a.source ? "<div style='color:var(--dim);font-size:.75rem'>" + esc(a.source) + "</div>" : "") + "</td><td>" + esc(a.agent) + "</td><td>" + esc(ACTIONS[a.action] || a.action) +
      "</td><td>" + fmtMoney(a.amount) + "</td><td>" + badge + "</td><td style='color:var(--muted);max-width:320px'>" + esc(a.reason) + "</td></tr>";
  }).join("");
  el.innerHTML = '<div class="tbl-wrap"><table><thead><tr><th>Time</th><th>Code</th><th>Agent</th><th>Action</th><th>Amount</th><th>Verdict</th><th>Reason</th></tr></thead><tbody>' + rows + "</tbody></table></div>" +
    (audit.length > 25 ? '<p style="color:var(--dim);font-size:.85rem;margin-top:8px">Showing latest 25 of ' + audit.length + ' checks. Export the full log below.</p>' : "");
}
function loadDemo(silent) {
  var now = Date.now(), day = 86400000;
  mandates = [
    { code: "MND-DEMO01", agent: "RefundBot (DEMO)", action: "refund", maxAmount: 500, expiry: now + 7 * day, createdAt: now - day, revoked: false, demo: true },
    { code: "MND-DEMO02", agent: "AdBuyer (DEMO)", action: "purchase", maxAmount: 2000, expiry: now + 2 * day, createdAt: now - 2 * day, revoked: false, demo: true },
    { code: "MND-DEMO03", agent: "OldMailer (DEMO)", action: "email", maxAmount: 0, expiry: now - day, createdAt: now - 9 * day, revoked: false, demo: true }
  ];
  audit = [
    { ts: now - 3600000, code: "MND-DEMO01", agent: "RefundBot (DEMO)", action: "refund", amount: 350, verdict: "ALLOWED", reason: "Within the ₹500 limit and mandate is active. (DEMO)" },
    { ts: now - 7200000, code: "MND-DEMO01", agent: "RefundBot (DEMO)", action: "refund", amount: 900, verdict: "BLOCKED", reason: "₹900 exceeds the mandate limit of ₹500 per action. (DEMO)" }
  ];
  persist(); renderMandates(); renderAudit(); renderDashboardStats(); renderRecent();
  var vc = document.getElementById("vCode");
  if (vc) { vc.value = "MND-DEMO01"; document.getElementById("vAction").value = "refund"; document.getElementById("vAmount").value = 900; }
  if (!silent) toast("DEMO data loaded — try verifying MND-DEMO01 for ₹900 (should BLOCK), then ₹350 (should ALLOW).");
}
function clearAll() {
  if (!confirm("Clear all mandates and audit log from this browser?")) return;
  mandates = []; audit = []; persist(); renderMandates(); renderAudit(); renderDashboardStats(); renderRecent();
  var v = document.getElementById("verdict"); if (v) v.className = "verdict";
  var cb = document.getElementById("codeBox"); if (cb) cb.classList.remove("show");
  toast("All local mandate data cleared.");
}
function exportAudit() {
  if (!audit.length) { toast("Audit log is empty — run a verification check first."); return; }
  var blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), source: "MandateCheck DEMO (local browser data)", audit: audit }, null, 2)], { type: "application/json" });
  var a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = "mandatecheck-audit-log.json"; a.click();
  URL.revokeObjectURL(a.href);
  toast("Audit log exported (" + audit.length + " checks).");
}

/* ---------- dashboard ---------- */
function stat(n, l) { return '<div class="stat"><div class="n">' + n + '</div><div class="l">' + l + '</div></div>'; }
function renderDashboardStats() {
  var el = document.getElementById("dashStats");
  if (!el) return;
  var active = mandates.filter(function (m) { return mandateStatus(m) === "active"; }).length;
  var allowed = audit.filter(function (a) { return a.verdict === "ALLOWED"; }).length;
  var blocked = audit.filter(function (a) { return a.verdict === "BLOCKED"; }).length;
  renderUsage();
  el.innerHTML = stat(active, "Active mandates") + stat(mandates.length, "Total mandates") + stat(allowed, "Checks allowed") + stat(blocked, "Checks blocked");
}
function renderRecent() {
  var el = document.getElementById("dashRecent");
  if (!el) return;
  if (!audit.length) {
    el.innerHTML = '<div class="empty"><div class="big-ic">🧾</div><strong>No checks yet</strong><p>Create a mandate and run a verification to see activity here.</p></div>';
    return;
  }
  el.innerHTML = audit.slice(0, 6).map(function (a) {
    var badge = a.verdict === "ALLOWED" ? '<span class="badge badge-live">ALLOWED</span>' : '<span class="badge badge-revoked">BLOCKED</span>';
    return '<div class="switch-row"><div><span class="mono">' + esc(shortCode(a.code)) + '</span> · ' + esc(ACTIONS[a.action] || a.action) + ' ' + fmtMoney(a.amount) +
      '<div style="color:var(--dim);font-size:.82rem">' + fmtDate(a.ts) + '</div></div>' + badge + '</div>';
  }).join("");
}
function renderSideUser() {
  var u = currentUser();
  var nameEl = document.getElementById("sideName"), emailEl = document.getElementById("sideEmail");
  if (u && nameEl) nameEl.textContent = u.name + (u.guest ? " (DEMO)" : "");
  if (u && emailEl) emailEl.textContent = u.email;
}
function initDashboard() {
  if (!document.getElementById("dashStats")) return;
  if (!requireAuth()) return;
  var u = currentUser();
  var hello = document.getElementById("dashHello");
  if (hello) hello.textContent = "Namaste, " + String(u.name).split(" ")[0] + " 👋";
  renderSideUser(); renderDashboardStats(); renderRecent();
}

/* ---------- settings ---------- */
function renderSettings() {
  var u = currentUser();
  if (!u) return;
  var n = document.getElementById("pName"), e = document.getElementById("pEmail");
  if (n) n.value = u.name;
  if (e) e.value = u.email;
  var map = { swAlerts: "alerts", swConfirm: "confirmRevoke", swDemo: "autoDemo" };
  Object.keys(map).forEach(function (id) {
    var el = document.getElementById(id);
    if (el) el.classList.toggle("on", !!settings[map[id]]);
  });
  renderSideUser();
}
function toggleSetting(key) {
  settings[key] = !settings[key];
  save(LS.settings, settings); renderSettings();
  toast("Setting saved in this browser.");
}
function saveProfile() {
  var u = currentUser(); if (!u) return;
  var name = document.getElementById("pName").value.trim();
  if (name.length < 1) { toast("Display name cannot be empty."); return; }
  var stored = load(LS.user, null);
  if (stored && stored.email === u.email) { stored.name = name; save(LS.user, stored); }
  setSession({ name: name, email: u.email, guest: u.guest });
  renderSettings(); toast("Profile saved.");
}
function resetData() {
  if (!confirm("Reset all MandateCheck demo data in this browser? This deletes mandates, audit log and settings. Your demo account stays.")) return;
  mandates = []; audit = []; settings = { alerts: true, confirmRevoke: true, autoDemo: true };
  localStorage.removeItem(LS.mandates); localStorage.removeItem(LS.audit); localStorage.removeItem(LS.settings);
  renderSettings(); toast("Demo data reset. Mandates and audit log cleared.");
}
function deleteAccount() {
  if (!confirm("Delete your demo account, all mandates and the audit log from this browser? This cannot be undone.")) return;
  Object.keys(LS).forEach(function (k) { localStorage.removeItem(LS[k]); });
  window.location.href = "index.html";
}
function initSettings() {
  if (!document.getElementById("pName")) return;
  if (!requireAuth()) return;
  renderSettings();
}

/* ---------- FAQ (landing) ---------- */
var FAQS = [
  ["What exactly is a mandate?", "A mandate is an explicit, scoped permission: one agent, one allowed action, a maximum amount per action, and an expiry time. The mandate code (MND-XXXXXX) is what the agent presents before acting."],
  ["How does verification work?", "Before acting, the agent's action is checked against the mandate: does the code exist, is it revoked or expired, does the action match, is the amount within the limit? Any failure returns BLOCKED with the exact reason. Every check is written to the audit log."],
  ["Is this demo real or fake?", "The flow is real: create and verify call the live signed-token API (POST /api/mandates, POST /api/verify); your account, mandate list and audit log stay in your browser. If the API is unreachable, a labeled LOCAL DEMO fallback runs. Sample records are labeled DEMO."],
  ["Where is my account stored?", "Demo account browser me save hota hai (localStorage) — name, email and a locally hashed password digest (demo-grade hash, never the plain password) stay on this device only. Clearing browser data removes it. A hosted version would use proper server accounts."],
  ["What happens when I revoke a mandate?", "Revocation is instant: the very next verification with that code returns BLOCKED with the reason 'revoked by the owner', and the attempt is logged. Other mandates are unaffected."],
  ["Can I use this with my real agents today?", "Yes — POST /api/mandates issues a signed token and POST /api/verify checks it server-side. Hosted accounts, API keys and server revocation are still planned, so treat tokens as valid until expiry."],
  ["What does it cost?", "The browser demo is free. Planned hosted tiers: Team at ₹999/month and custom Scale pricing — neither is purchasable yet, and this page will say so plainly until they are."]
];
function toggleFaq(i) { document.getElementById("faq" + i).classList.toggle("open"); }
function initFaq() {
  var el = document.getElementById("faqList");
  if (!el) return;
  el.innerHTML = FAQS.map(function (f, i) {
    return '<div class="faq-item" id="faq' + i + '"><button class="faq-q" onclick="toggleFaq(' + i + ')">' + esc(f[0]) + '<span class="chev">▾</span></button><div class="faq-a">' + esc(f[1]) + '</div></div>';
  }).join("");
}

/* ---------- init (page-aware: each init no-ops if its elements are absent) ---------- */
document.addEventListener("DOMContentLoaded", function () {
  renderNav();
  initSignup();
  initLogin();
  initDashboard();
  initSettings();
  initTool();
  initFaq();
});

/* ---------- mobile menu + contact form (12-page expansion) ---------- */
function toggleMobileMenu() {
  var links = document.getElementById("navLinks");
  var btn = document.getElementById("menuBtn");
  if (!links) return;
  var open = links.classList.toggle("open");
  if (btn) { btn.setAttribute("aria-expanded", open ? "true" : "false"); btn.textContent = open ? "✕" : "☰"; }
}
function initContact() {
  var form = document.getElementById("contactForm");
  if (!form) return;
  form.addEventListener("submit", function (ev) {
    ev.preventDefault();
    var name = document.getElementById("cName").value.trim();
    var email = document.getElementById("cEmail").value.trim().toLowerCase();
    var topic = document.getElementById("cTopic").value;
    var msg = document.getElementById("cMsg").value.trim();
    var ok = true;
    ok = fieldErr("eCName", name.length < 1) && ok;
    ok = fieldErr("eCEmail", !EMAIL_RE.test(email)) && ok;
    ok = fieldErr("eCMsg", msg.length < 10) && ok;
    if (!ok) { toast("Please fix the highlighted fields."); return; }
    var messages = load("mc_messages", []);
    messages.unshift({ ts: Date.now(), name: name, email: email, topic: topic, message: msg });
    save("mc_messages", messages.slice(0, 50));
    form.reset();
    var done = document.getElementById("contactDone");
    if (done) done.classList.add("show");
    toast("Message saved locally (demo) — it was not emailed.");
  });
}
document.addEventListener("DOMContentLoaded", initContact);

/* ---------- pricing calculator (planned tiers, estimate only) ---------- */
var CALC_PLANS = [
  { name: "Starter", price: 49, included: 10000 },
  { name: "Growth", price: 149, included: 50000 },
  { name: "Scale", price: 499, included: 250000 }
];
function initPricingCalc() {
  var range = document.getElementById("checksRange");
  var input = document.getElementById("checksInput");
  if (!range || !input) return;
  var annual = false;
  var MIN = 1000, MAX = 1000000;
  function fmtN(n) { return Math.round(n).toLocaleString("en-US"); }
  function fmtUSD(n) { return "$" + n.toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }); }
  function clampChecks(n) { n = Math.round(Number(n) || MIN); return Math.min(MAX, Math.max(MIN, n)); }
  function sliderToChecks(v) { return clampChecks(Math.exp(Math.log(MIN) + (v / 1000) * (Math.log(MAX) - Math.log(MIN)))); }
  function checksToSlider(n) { return Math.round(1000 * (Math.log(clampChecks(n)) - Math.log(MIN)) / (Math.log(MAX) - Math.log(MIN))); }
  function render(checks) {
    checks = clampChecks(checks);
    var plan = CALC_PLANS[CALC_PLANS.length - 1];
    for (var i = 0; i < CALC_PLANS.length; i++) { if (checks <= CALC_PLANS[i].included) { plan = CALC_PLANS[i]; break; } }
    var rate = plan.price / plan.included;
    var overage = Math.max(0, checks - plan.included);
    var monthly = plan.price + overage * rate;
    var billed = annual ? monthly * 0.8 : monthly;
    document.getElementById("calcPlan").textContent = plan.name;
    document.getElementById("calcMonthly").textContent = fmtUSD(billed);
    document.getElementById("calcPer").textContent = annual ? " / month, billed yearly" : " / month";
    document.getElementById("calcSub").textContent = fmtN(plan.included) + " checks included · $" + rate.toFixed(4) + " per check" + (annual ? " · 20% annual discount applied" : "");
    document.getElementById("calcBar").style.width = Math.min(100, checks / plan.included * 100) + "%";
    document.getElementById("calcVolume").textContent = fmtN(checks) + " / mo";
    document.getElementById("calcIncluded").textContent = fmtN(plan.included) + " / mo";
    document.getElementById("calcRate").textContent = "$" + (billed / checks).toFixed(4) + " / check";
    document.getElementById("calcYearLabel").textContent = annual ? "Estimated yearly cost (20% off)" : "Estimated yearly cost";
    document.getElementById("calcYearly").textContent = fmtUSD(billed * 12) + " / yr" + (annual ? " (saves " + fmtUSD(monthly * 12 * 0.2) + ")" : "");
    document.getElementById("calcNote").textContent = overage > 0
      ? fmtN(overage) + " checks above the Scale included volume, estimated as overage at $" + rate.toFixed(4) + "/check. A custom quote would likely apply at this volume."
      : "Within the included volume — no overage in this estimate. " + Math.round(checks / plan.included * 100) + "% of the " + plan.name + " allowance used.";
    var rows = document.querySelectorAll(".calc-tiers tr[data-tier]");
    rows.forEach(function (r) { r.classList.toggle("on", r.getAttribute("data-tier") === plan.name); });
    var presets = document.querySelectorAll(".calc-presets button[data-checks]");
    presets.forEach(function (b) { b.classList.toggle("on", Number(b.getAttribute("data-checks")) === checks); });
  }
  range.addEventListener("input", function () {
    var checks = sliderToChecks(Number(range.value));
    input.value = checks;
    render(checks);
  });
  input.addEventListener("input", function () {
    var checks = clampChecks(input.value);
    range.value = checksToSlider(checks);
    render(checks);
  });
  input.addEventListener("change", function () { input.value = clampChecks(input.value); render(input.value); });
  document.querySelectorAll(".calc-presets button[data-checks]").forEach(function (b) {
    b.addEventListener("click", function () {
      var checks = clampChecks(b.getAttribute("data-checks"));
      input.value = checks;
      range.value = checksToSlider(checks);
      render(checks);
    });
  });
  var bM = document.getElementById("billMonthly"), bA = document.getElementById("billAnnual");
  function setBilling(isAnnual) {
    annual = isAnnual;
    bM.classList.toggle("on", !annual); bM.setAttribute("aria-pressed", String(!annual));
    bA.classList.toggle("on", annual); bA.setAttribute("aria-pressed", String(annual));
    render(input.value);
  }
  if (bM) bM.addEventListener("click", function () { setBilling(false); });
  if (bA) bA.addEventListener("click", function () { setBilling(true); });
  range.value = checksToSlider(input.value);
  render(input.value);
}
document.addEventListener("DOMContentLoaded", initPricingCalc);


/* ---------- Lane 5: usage meter + DEMO api keys + simulated webhook tester ----------
   All local-only. Demo keys are fake (mc_demo_ prefix, authenticate nowhere).
   Webhook tester NEVER sends a network request — it simulates delivery in-browser. */
var DEMO_QUOTA = 1000; /* illustrative quota for planned hosted plans; local demo is not metered */
function renderUsage() {
  var el = document.getElementById("usageArea");
  if (!el) return;
  var now = new Date();
  var monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  var month = audit.filter(function (a) { return a.ts >= monthStart; });
  var allowed = month.filter(function (a) { return a.verdict === "ALLOWED"; }).length;
  var blocked = month.length - allowed;
  var pct = Math.min(100, Math.round(month.length / DEMO_QUOTA * 1000) / 10);
  var monthName = now.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
  el.innerHTML =
    '<div class="flex" style="justify-content:space-between;flex-wrap:wrap;gap:8px;align-items:baseline">' +
      '<div><span style="font-size:1.9rem;font-weight:900">' + month.length.toLocaleString("en-IN") + '</span>' +
      ' <span style="color:var(--muted)">/ ' + DEMO_QUOTA.toLocaleString("en-IN") + ' checks in ' + esc(monthName) + '</span></div>' +
      '<div style="color:var(--muted);font-size:.9rem"><span class="badge badge-live">' + allowed + ' ALLOWED</span> <span class="badge badge-revoked">' + blocked + ' BLOCKED</span></div>' +
    '</div>' +
    '<div role="progressbar" aria-valuenow="' + month.length + '" aria-valuemin="0" aria-valuemax="' + DEMO_QUOTA + '" aria-label="Checks used this month" ' +
      'style="height:14px;border-radius:999px;background:var(--lilac);border:1px solid var(--line);overflow:hidden;margin-top:12px">' +
      '<div style="height:100%;width:' + Math.max(pct, month.length ? 1.5 : 0) + '%;border-radius:999px;background:linear-gradient(90deg,var(--violet2),var(--violet));transition:width .4s"></div>' +
    '</div>' +
    '<div class="flex" style="justify-content:space-between;margin-top:8px;color:var(--dim);font-size:.85rem">' +
      '<span>' + pct + '% of illustrative DEMO quota used</span><span>' + Math.max(0, DEMO_QUOTA - month.length).toLocaleString("en-IN") + ' checks left (illustrative)</span></div>';
}

var demoKeys = load("mc_demo_keys", []);
function persistDemoKeys() { save("mc_demo_keys", demoKeys); }
function genDemoKey() {
  var nameEl = document.getElementById("keyName");
  var name = nameEl ? nameEl.value.trim() : "";
  if (!fieldErr("eKeyName", name.length < 2 || name.length > 40)) { toast("Give the DEMO key a name first."); return; }
  var chars = "abcdefghijklmnopqrstuvwxyz0123456789", rand = "";
  if (window.crypto && crypto.getRandomValues) {
    var buf = new Uint8Array(24); crypto.getRandomValues(buf);
    buf.forEach(function (b) { rand += chars[b % chars.length]; });
  } else { for (var i = 0; i < 24; i++) rand += chars[Math.floor(Math.random() * chars.length)]; }
  var key = "mc_demo_" + rand; /* FAKE demo key — authenticates nowhere */
  demoKeys.unshift({ id: "dk_" + Date.now().toString(36), name: name, key: key, createdAt: Date.now(), revoked: false });
  if (demoKeys.length > 20) demoKeys = demoKeys.slice(0, 20);
  persistDemoKeys(); renderDemoKeys();
  document.getElementById("keyVal").textContent = key;
  document.getElementById("keyBox").classList.add("show");
  if (nameEl) nameEl.value = "";
  toast("DEMO key generated for " + name + " — fake key, local only.");
}
function copyDemoKey() {
  var key = document.getElementById("keyVal").textContent;
  if (!key) return;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(key).then(function () { toast("Copied DEMO key (fake — authenticates nowhere)."); }, function () { toast("Copy failed — DEMO key is " + key); });
  } else { toast("DEMO key: " + key); }
}
function revokeDemoKey(id) {
  var k = demoKeys.find(function (x) { return x.id === id; });
  if (!k || k.revoked) return;
  k.revoked = true; persistDemoKeys(); renderDemoKeys();
  toast("DEMO key \"" + k.name + "\" revoked (local demo only).");
}
function deleteDemoKey(id) {
  demoKeys = demoKeys.filter(function (x) { return x.id !== id; });
  persistDemoKeys(); renderDemoKeys();
  toast("DEMO key removed from this browser.");
}
function renderDemoKeys() {
  var el = document.getElementById("keyArea");
  if (!el) return;
  if (!demoKeys.length) {
    el.innerHTML = '<div class="empty" style="padding:26px 16px"><div class="big-ic">🔑</div><strong>No DEMO keys yet</strong><p>Generate one above to preview the planned API key flow.</p></div>';
    return;
  }
  el.innerHTML = demoKeys.map(function (k) {
    var masked = k.key.slice(0, 12) + "••••••••" + k.key.slice(-4);
    var badge = k.revoked ? '<span class="badge badge-revoked">REVOKED</span>' : '<span class="badge badge-demo">DEMO · ACTIVE</span>';
    var btn = k.revoked
      ? '<button class="btn btn-sm btn-danger" type="button" onclick="deleteDemoKey(\'' + k.id + '\')">Delete</button>'
      : '<button class="btn btn-sm btn-danger" type="button" onclick="revokeDemoKey(\'' + k.id + '\')">Revoke</button>';
    return '<div class="switch-row"><div><strong>' + esc(k.name) + '</strong> ' + badge +
      '<div class="mono" style="color:var(--muted)">' + esc(masked) + '</div>' +
      '<div style="color:var(--dim);font-size:.82rem">Created ' + fmtDate(k.createdAt) + ' · fake key, local only</div></div>' + btn + '</div>';
  }).join("");
}

var webhookLog = load("mc_webhook_log", []);
function persistWebhookLog() { save("mc_webhook_log", webhookLog); }
function renderWebhookLog() {
  var el = document.getElementById("whLog");
  if (!el) return;
  if (!webhookLog.length) {
    el.innerHTML = '<div class="empty" style="padding:26px 16px"><div class="big-ic">🪝</div><strong>No simulated deliveries yet</strong><p>Send a test payload above — the pretend delivery will be logged here. Nothing leaves this browser.</p></div>';
    return;
  }
  el.innerHTML = webhookLog.slice(0, 10).map(function (w) {
    return '<div style="border:1px solid var(--line);border-radius:16px;padding:14px 16px;margin-bottom:10px;background:var(--cream)">' +
      '<div class="flex" style="justify-content:space-between;flex-wrap:wrap;gap:8px">' +
        '<span class="mono"><strong>POST</strong> ' + esc(w.url) + '</span>' +
        '<span class="badge badge-demo">SIMULATED ' + w.status + '</span></div>' +
      '<div style="color:var(--dim);font-size:.82rem;margin:6px 0">' + fmtDate(w.ts) + ' · event <span class="mono">' + esc(w.event) + '</span> · no external request was sent</div>' +
      '<pre class="mono" style="white-space:pre-wrap;word-break:break-word;background:#fff;border:1px solid var(--line);border-radius:12px;padding:12px;font-size:.8rem">' + esc(JSON.stringify(w.payload, null, 2)) + '</pre>' +
    '</div>';
  }).join("");
}
function clearWebhookLog() {
  webhookLog = []; persistWebhookLog(); renderWebhookLog();
  toast("Simulated webhook log cleared.");
}
function initDevTools() {
  renderUsage(); renderDemoKeys(); renderWebhookLog();
  var form = document.getElementById("webhookForm");
  if (!form) return;
  form.addEventListener("submit", function (ev) {
    ev.preventDefault();
    var url = document.getElementById("whUrl").value.trim();
    var event = document.getElementById("whEvent").value;
    var valid = false;
    try { var u = new URL(url); valid = (u.protocol === "https:" || u.protocol === "http:") && !!u.hostname; } catch (e) { valid = false; }
    if (!fieldErr("eWhUrl", !valid)) { toast("Enter a valid http(s) URL to simulate against."); return; }
    /* SIMULATION ONLY: no fetch/XHR is made. A pretend 200 is logged locally. */
    var latest = audit[0] || null;
    var payload = {
      id: "evt_demo_" + Date.now().toString(36),
      type: event,
      created_at: new Date().toISOString(),
      demo: true,
      simulated: true,
      data: latest
        ? { mandate_code: latest.code, agent: latest.agent, action: latest.action, amount: latest.amount, verdict: latest.verdict, reason: latest.reason }
        : { mandate_code: "MND-DEMO01", agent: "RefundBot (DEMO)", action: "refund", amount: 350, verdict: "ALLOWED", reason: "Sample DEMO payload — run a verification check to use your latest audit record." }
    };
    webhookLog.unshift({ ts: Date.now(), url: url, event: event, status: 200, payload: payload });
    if (webhookLog.length > 20) webhookLog = webhookLog.slice(0, 20);
    persistWebhookLog(); renderWebhookLog();
    toast("Simulated delivery logged — no external request was sent.");
  });
}
document.addEventListener("DOMContentLoaded", initDevTools);

/* ---------- Lane 3: auth pages + settings (professional upgrade) ----------
   Redefines initSignup/initLogin/renderSettings/toggleSetting/saveProfile
   (later declarations win) to add: password visibility toggle, inline +
   form-level error states with aria-invalid, loading state on submit,
   password strength meter, terms check, already-signed-in note, settings
   avatar/account meta/data counts and role=switch aria-checked sync.
   Account stays browser-local (localStorage) — no fake server claims.
   Success still redirects to dashboard.html. */
function fieldErr(id, show) {
  var el = document.getElementById(id);
  if (el) el.classList.toggle("show", !!show);
  var input = document.querySelector('[aria-describedby~="' + id + '"]');
  if (input) {
    if (show) input.setAttribute("aria-invalid", "true");
    else input.removeAttribute("aria-invalid");
  }
  return !show;
}
function lane3SetLoading(btn, loading, label) {
  if (!btn) return;
  var lbl = btn.querySelector(".btn-label");
  if (loading) {
    btn.disabled = true;
    btn.setAttribute("aria-busy", "true");
    if (!btn.querySelector(".spinner")) {
      var s = document.createElement("span");
      s.className = "spinner"; s.setAttribute("aria-hidden", "true");
      btn.insertBefore(s, btn.firstChild);
    }
    if (lbl && label) lbl.textContent = label;
  } else {
    btn.disabled = false;
    btn.removeAttribute("aria-busy");
    var sp = btn.querySelector(".spinner");
    if (sp) sp.remove();
    if (lbl && label) lbl.textContent = label;
  }
}
function lane3AuthError(msg) {
  var e = document.getElementById("eAuth");
  if (!e) return;
  if (msg) { e.textContent = msg; e.hidden = false; }
  else { e.textContent = ""; e.hidden = true; }
}
function lane3InitPassToggles() {
  document.querySelectorAll("[data-toggle-pass]").forEach(function (btn) {
    if (btn.dataset.lane3Bound) return;
    btn.dataset.lane3Bound = "1";
    btn.addEventListener("click", function () {
      var input = document.getElementById(btn.getAttribute("data-toggle-pass"));
      if (!input) return;
      var show = input.type === "password";
      input.type = show ? "text" : "password";
      btn.textContent = show ? "Hide" : "Show";
      btn.setAttribute("aria-pressed", String(show));
      btn.setAttribute("aria-label", show ? "Hide password" : "Show password");
      input.focus();
    });
  });
}
function lane3ClearOnInput(inputId, errId) {
  var input = document.getElementById(inputId);
  if (!input) return;
  input.addEventListener("input", function () { fieldErr(errId, false); lane3AuthError(""); });
  input.addEventListener("change", function () { fieldErr(errId, false); });
}
function lane3SessionNote() {
  var note = document.getElementById("authSessionNote");
  if (!note) return;
  var u = currentUser();
  if (!u) { note.hidden = true; return; }
  note.innerHTML = "You're already signed in as <strong>" + esc(u.name) + "</strong> (" + esc(u.email) + "). " +
    '<a href="dashboard.html">Go to dashboard →</a> or <a href="#" onclick="logout();return false;">log out</a> to switch account.';
  note.hidden = false;
}
function lane3FocusFirstError(form) {
  var bad = form.querySelector('[aria-invalid="true"]');
  if (bad) bad.focus();
}

function initSignup() {
  var form = document.getElementById("signupForm");
  if (!form) return;
  lane3InitPassToggles(); lane3SessionNote();
  lane3ClearOnInput("sName", "eName");
  lane3ClearOnInput("sEmail", "eEmail");
  lane3ClearOnInput("sPass", "ePass");
  lane3ClearOnInput("sTerms", "eTerms");
  var pass = document.getElementById("sPass"), bar = document.getElementById("passStrengthBar");
  if (pass && bar) pass.addEventListener("input", function () {
    var v = pass.value, score = 0;
    if (v.length >= 6) score++;
    if (v.length >= 10) score++;
    if (/[0-9]/.test(v) && /[a-zA-Z]/.test(v)) score++;
    if (/[^a-zA-Z0-9]/.test(v) || (/[a-z]/.test(v) && /[A-Z]/.test(v))) score++;
    bar.className = v.length ? "s" + Math.max(1, score) : "";
  });
  form.addEventListener("submit", function (ev) {
    ev.preventDefault();
    var name = document.getElementById("sName").value.trim();
    var email = document.getElementById("sEmail").value.trim().toLowerCase();
    var pw = pass.value;
    var terms = document.getElementById("sTerms");
    var ok = true;
    ok = fieldErr("eName", name.length < 1) && ok;
    ok = fieldErr("eEmail", !EMAIL_RE.test(email)) && ok;
    ok = fieldErr("ePass", pw.length < 6) && ok;
    ok = fieldErr("eTerms", !!(terms && !terms.checked)) && ok;
    lane3AuthError("");
    if (!ok) { lane3FocusFirstError(form); return; }
    var btn = document.getElementById("signupBtn");
    lane3SetLoading(btn, true, "Creating account…");
    setTimeout(function () {
      var existing = load(LS.user, null);
      if (existing && existing.email === email && existing.passDigest) {
        lane3SetLoading(btn, false, "Create demo account →");
        lane3AuthError("An account with this email already exists in this browser — log in instead.");
        document.getElementById("sEmail").focus();
        return;
      }
      var user = { name: name, email: email, passDigest: hashPassword(pw), createdAt: Date.now() };
      save(LS.user, user); setSession(user);
      window.location.href = "dashboard.html";
    }, 500);
  });
}

function initLogin() {
  var form = document.getElementById("loginForm");
  if (form) {
    lane3InitPassToggles(); lane3SessionNote();
    lane3ClearOnInput("lEmail", "eEmail");
    lane3ClearOnInput("lPass", "ePass");
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var email = document.getElementById("lEmail").value.trim().toLowerCase();
      var pw = document.getElementById("lPass").value;
      var ok = true;
      ok = fieldErr("eEmail", !EMAIL_RE.test(email)) && ok;
      ok = fieldErr("ePass", pw.length < 6) && ok;
      lane3AuthError("");
      if (!ok) { lane3FocusFirstError(form); return; }
      var btn = document.getElementById("loginBtn");
      lane3SetLoading(btn, true, "Logging in…");
      setTimeout(function () {
        var existing = load(LS.user, null), msg = "";
        if (!existing) msg = "No demo account found in this browser yet — sign up first, or continue as demo guest.";
        else if (!existing.passDigest) msg = "This demo account was saved in an older format — sign up again with the same email to refresh it.";
        else if (existing.email !== email || existing.passDigest !== hashPassword(pw)) msg = "Email or password doesn't match the demo account in this browser.";
        if (msg) {
          lane3SetLoading(btn, false, "Log in →");
          lane3AuthError(msg);
          document.getElementById("lPass").focus();
          return;
        }
        setSession(existing);
        window.location.href = "dashboard.html";
      }, 500);
    });
  }
  var guest = document.getElementById("guestBtn");
  if (guest) guest.addEventListener("click", function () {
    lane3SetLoading(guest, true, "Opening demo…");
    setTimeout(function () {
      setSession({ name: "Demo Guest", email: "guest@demo.local", guest: true });
      window.location.href = "dashboard.html";
    }, 400);
  });
}

/* ---------- Lane 3: settings ---------- */
function renderSettings() {
  var u = currentUser();
  if (!u) return;
  var n = document.getElementById("pName"), e = document.getElementById("pEmail");
  if (n && document.activeElement !== n) n.value = u.name;
  if (e) e.value = u.email;
  var map = { swAlerts: "alerts", swConfirm: "confirmRevoke", swDemo: "autoDemo" };
  Object.keys(map).forEach(function (id) {
    var el = document.getElementById(id);
    if (!el) return;
    var on = !!settings[map[id]];
    el.classList.toggle("on", on);
    el.setAttribute("aria-checked", String(on));
  });
  var avatar = document.getElementById("avatarInitials");
  if (avatar) {
    var parts = String(u.name || "?").trim().split(/\s+/);
    avatar.textContent = (parts[0].charAt(0) + (parts[1] ? parts[1].charAt(0) : "")).toUpperCase();
  }
  var badge = document.getElementById("acctBadge");
  if (badge) badge.textContent = u.guest ? "DEMO GUEST · LOCAL ONLY" : "DEMO ACCOUNT · LOCAL ONLY";
  var meta = document.getElementById("acctMeta");
  if (meta) {
    if (u.guest) {
      meta.textContent = "Demo guest session — no account is saved. Sign up to keep a named demo account in this browser.";
    } else {
      var stored = load(LS.user, null);
      meta.textContent = "Browser-local demo account" +
        (stored && stored.email === u.email && stored.createdAt ? " · created " + fmtDate(stored.createdAt) : "") +
        ". Not synced to any server.";
    }
  }
  var counts = document.getElementById("dataCounts");
  if (counts) {
    counts.textContent = "Currently stored in this browser: " + mandates.length +
      (mandates.length === 1 ? " mandate" : " mandates") + " and " + audit.length +
      (audit.length === 1 ? " audit check" : " audit checks") + ".";
  }
  renderSideUser();
}
function toggleSetting(key) {
  settings[key] = !settings[key];
  save(LS.settings, settings); renderSettings();
  toast("Preference saved in this browser.");
}
function saveProfile() {
  var u = currentUser(); if (!u) return;
  var input = document.getElementById("pName");
  var name = input.value.trim();
  if (!fieldErr("ePName", name.length < 1)) { input.focus(); return; }
  var btn = document.getElementById("saveProfileBtn");
  lane3SetLoading(btn, true, "Saving…");
  setTimeout(function () {
    var stored = load(LS.user, null);
    if (stored && stored.email === u.email) { stored.name = name; save(LS.user, stored); }
    setSession({ name: name, email: u.email, guest: u.guest });
    lane3SetLoading(btn, false, "Save profile");
    renderSettings(); toast("Profile saved.");
  }, 400);
}
var lane3OrigResetData = resetData;
resetData = function () { lane3OrigResetData(); renderSettings(); };
document.addEventListener("DOMContentLoaded", function () {
  lane3ClearOnInput("pName", "ePName");
});

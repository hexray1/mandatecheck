"use strict";
/* MandateCheck — shared app logic (multi-page demo).
   Everything runs locally in the browser (localStorage, same origin
   across index/signup/login/dashboard/pricing/settings pages).
   No server, no data leaves the device. Sample records are labeled DEMO. */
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
    var m = { code: genCode(), agent: agent, action: action, maxAmount: amount, expiry: expiry, createdAt: Date.now(), revoked: false, demo: false };
    mandates.unshift(m); persist(); lastCode = m.code;
    document.getElementById("codeVal").textContent = m.code;
    document.getElementById("codeBox").classList.add("show");
    renderMandates(); renderDashboardStats();
    toast("Mandate created for " + agent + ": " + m.code);
  });

  if (verifyForm) verifyForm.addEventListener("submit", function (ev) {
    ev.preventDefault();
    var code = document.getElementById("vCode").value.trim().toUpperCase();
    var action = document.getElementById("vAction").value;
    var amount = parseFloat(document.getElementById("vAmount").value);
    var ok = true;
    ok = fieldErr("eCode", code.length < 4) && ok;
    ok = fieldErr("eVAmount", !(amount >= 0)) && ok;
    if (!ok) { toast("Please fix the highlighted fields."); return; }
    var m = mandates.find(function (x) { return x.code === code; });
    var allowed = false, reason = "";
    if (!m) { reason = "Mandate code " + code + " not found. Unknown codes are always blocked."; }
    else if (m.revoked) { reason = "Mandate " + code + " was revoked by the owner. " + m.agent + " can no longer act under it."; }
    else if (Date.now() > m.expiry) { reason = "Mandate " + code + " expired on " + fmtDate(m.expiry) + ". Create a fresh mandate to continue."; }
    else if (m.action !== action) { reason = m.agent + " is only allowed to \"" + (ACTIONS[m.action] || m.action) + "\", not \"" + (ACTIONS[action] || action) + "\"."; }
    else if (amount > m.maxAmount) { reason = fmtMoney(amount) + " exceeds the mandate limit of " + fmtMoney(m.maxAmount) + " per action."; }
    else { allowed = true; reason = m.agent + " may " + (ACTIONS[action] || action).toLowerCase() + " up to " + fmtMoney(m.maxAmount) + " until " + fmtDate(m.expiry) + ". This " + fmtMoney(amount) + " action is within scope."; }
    audit.unshift({ ts: Date.now(), code: code, agent: m ? m.agent : "—", action: action, amount: amount, verdict: allowed ? "ALLOWED" : "BLOCKED", reason: reason });
    if (audit.length > 200) audit = audit.slice(0, 200);
    persist(); renderAudit(); renderDashboardStats(); renderRecent();
    var v = document.getElementById("verdict");
    v.className = "verdict show " + (allowed ? "ok" : "no");
    document.getElementById("verdictBig").textContent = allowed ? "✅ ALLOWED" : "⛔ BLOCKED";
    document.getElementById("verdictWhy").textContent = reason;
    if (!allowed && settings.alerts) toast("⛔ BLOCKED: " + reason);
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
  if (settings.confirmRevoke && !confirm("Revoke mandate " + code + " for " + m.agent + "? The next verification will be BLOCKED.")) return;
  m.revoked = true; persist(); renderMandates(); renderDashboardStats();
  toast("Mandate " + code + " revoked. Future checks will be BLOCKED.");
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
    var demo = m.demo ? ' <span class="badge badge-demo">DEMO</span>' : "";
    var btn = st === "active" ? '<button class="btn btn-sm btn-danger" onclick="revokeMandate(\'' + m.code + '\')">Revoke</button>' : '<span style="color:var(--dim)">—</span>';
    return "<tr><td class='mono'><strong>" + esc(m.code) + "</strong>" + demo + "</td><td>" + esc(m.agent) + "</td><td>" + esc(ACTIONS[m.action] || m.action) +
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
    return "<tr><td>" + fmtDate(a.ts) + "</td><td class='mono'>" + esc(a.code) + "</td><td>" + esc(a.agent) + "</td><td>" + esc(ACTIONS[a.action] || a.action) +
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
    return '<div class="switch-row"><div><span class="mono">' + esc(a.code) + '</span> · ' + esc(ACTIONS[a.action] || a.action) + ' ' + fmtMoney(a.amount) +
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
  ["Is this demo real or fake?", "The flow is real and fully working — create, verify, revoke, audit — but it runs 100% in your browser using localStorage. There is no server and no data leaves your device. Sample records are clearly labeled DEMO."],
  ["Where is my account stored?", "Demo account browser me save hota hai (localStorage) — name, email and a locally hashed password digest (demo-grade hash, never the plain password) stay on this device only. Clearing browser data removes it. A hosted version would use proper server accounts."],
  ["What happens when I revoke a mandate?", "Revocation is instant: the very next verification with that code returns BLOCKED with the reason 'revoked by the owner', and the attempt is logged. Other mandates are unaffected."],
  ["Can I use this with my real agents today?", "You can use the demo to design your permission model. For production enforcement you need the planned hosted API (Team plan) so checks happen server-side where an agent cannot bypass them."],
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

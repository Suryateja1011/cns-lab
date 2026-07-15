/**
 * popup.js — HoneyVault Chrome Extension Popup
 * Handles all UI state: setup, unlock, vault view, add entry, settings.
 */
import { vaultExists, loadVault, saveVault, logAudit } from "./honey_encryption.js";

// ── App State ────────────────────────────────────────────────────────────────
const state = {
  view:     "loading",   // loading | setup | lock | vault
  tab:      "vault",     // vault | add | settings
  isReal:   null,
  entries:  [],
  master:   "",
  search:   "",
  toast:    null,
};

// ── Root ─────────────────────────────────────────────────────────────────────
const $app = document.getElementById("app");

function render() {
  if (state.view === "loading") { $app.innerHTML = renderLoading(); return; }
  if (state.view === "setup")   { $app.innerHTML = renderSetup();   bindSetup();  return; }
  if (state.view === "lock")    { $app.innerHTML = renderLock();    bindLock();   return; }
  if (state.view === "vault")   { $app.innerHTML = renderVault();   bindVault();  return; }
}

// ── Loading ──────────────────────────────────────────────────────────────────
function renderLoading() {
  return `<div style="display:flex;align-items:center;justify-content:center;height:520px;">
    <div class="spinner"></div>
  </div>`;
}

// ── Setup View ────────────────────────────────────────────────────────────────
function renderSetup() {
  return `
  ${navbar("🍯 HoneyVault", "")}
  <div class="content" style="display:flex;flex-direction:column;align-items:center;padding-top:20px;">
    <div class="lock-icon-wrap">🍯</div>
    <div class="lock-title">Create Your Vault</div>
    <div class="lock-sub">Choose a strong master password.<br/>HoneyVault uses Honey Encryption — wrong passwords generate realistic fake vaults.</div>
    <div class="lock-form">
      <div id="setup-err"></div>
      <div class="form-group">
        <label class="form-label">Master Password</label>
        <input id="setup-pwd1" type="password" class="form-input" placeholder="Min. 8 characters" autocomplete="new-password" />
      </div>
      <div class="form-group">
        <label class="form-label">Confirm Password</label>
        <input id="setup-pwd2" type="password" class="form-input" placeholder="Repeat password" autocomplete="new-password" />
      </div>
      <button id="setup-btn" class="btn btn-purple btn-full mt-2">Create Vault →</button>
      <div class="mt-2" style="font-size:0.72rem;color:var(--muted);text-align:center;line-height:1.6;">
        ⚠ Every wrong password will decrypt to a believable fake vault.
      </div>
    </div>
  </div>`;
}

function bindSetup() {
  document.getElementById("setup-btn").addEventListener("click", async () => {
    const pwd1 = document.getElementById("setup-pwd1").value.trim();
    const pwd2 = document.getElementById("setup-pwd2").value.trim();
    const err  = document.getElementById("setup-err");
    err.innerHTML = "";
    if (pwd1.length < 8) { err.innerHTML = `<div class="alert alert-red">Password must be at least 8 characters.</div>`; return; }
    if (pwd1 !== pwd2)   { err.innerHTML = `<div class="alert alert-red">Passwords do not match.</div>`; return; }
    document.getElementById("setup-btn").disabled = true;
    document.getElementById("setup-btn").innerHTML = `<div class="spinner"></div> Creating…`;
    await saveVault([], pwd1);
    await logAudit("VAULT_CREATED", "Empty vault");
    state.master  = pwd1;
    state.entries = [];
    state.isReal  = true;
    state.view    = "vault";
    state.tab     = "vault";
    render();
  });
  document.getElementById("setup-pwd2").addEventListener("keydown", e => {
    if (e.key === "Enter") document.getElementById("setup-btn").click();
  });
}

// ── Lock View ────────────────────────────────────────────────────────────────
function renderLock() {
  return `
  ${navbar("🍯 HoneyVault", "")}
  <div class="content" style="display:flex;flex-direction:column;align-items:center;padding-top:20px;">
    <div class="lock-icon-wrap">🔐</div>
    <div class="lock-title">Unlock Vault</div>
    <div class="lock-sub">Enter your master password.<br/>Wrong passwords display a decoy vault — never an error.</div>
    <div class="lock-form">
      <div id="lock-err"></div>
      <div class="form-group">
        <label class="form-label">Master Password</label>
        <input id="lock-pwd" type="password" class="form-input" placeholder="Enter master password" autofocus autocomplete="current-password" />
      </div>
      <button id="lock-btn" class="btn btn-purple btn-full mt-2">Unlock →</button>
    </div>
    <div style="margin-top:14px;padding:10px 14px;background:rgba(234,179,8,0.08);border:1px solid rgba(234,179,8,0.2);border-radius:8px;font-size:0.72rem;color:var(--yellow);line-height:1.6;max-width:280px;text-align:center;">
      ⚠ <strong>Honey Encryption Active</strong><br/>Wrong passwords return realistic fake vaults, not errors.
    </div>
  </div>`;
}

function bindLock() {
  document.getElementById("lock-btn").addEventListener("click", doUnlock);
  document.getElementById("lock-pwd").addEventListener("keydown", e => {
    if (e.key === "Enter") doUnlock();
  });
  // Auto-focus
  setTimeout(() => document.getElementById("lock-pwd")?.focus(), 50);
}

async function doUnlock() {
  const pwd = document.getElementById("lock-pwd").value;
  const err = document.getElementById("lock-err");
  err.innerHTML = "";
  if (!pwd) { err.innerHTML = `<div class="alert alert-red">Please enter your master password.</div>`; return; }
  const btn = document.getElementById("lock-btn");
  btn.disabled = true;
  btn.innerHTML = `<div class="spinner"></div> Decrypting…`;

  const result = await loadVault(pwd);
  state.master  = pwd;
  state.entries = result.entries;
  state.isReal  = result.isReal;
  state.view    = "vault";
  state.tab     = "vault";
  await logAudit(result.isReal ? "VAULT_UNLOCKED" : "DECOY_UNLOCKED", `pwd=${pwd}`);
  render();
}

// ── Vault View ────────────────────────────────────────────────────────────────
function renderVault() {
  const sessionBadge = state.isReal
    ? `<span class="navbar-badge badge-real">● Real</span>`
    : `<span class="navbar-badge badge-decoy">● Decoy</span>`;

  const lockBtn = `<button id="nav-lock" class="btn btn-ghost btn-sm" style="font-size:0.7rem;padding:4px 8px;">Lock</button>`;

  return `
  ${navbar("🍯 HoneyVault", `<div style="display:flex;gap:8px;align-items:center;">${sessionBadge}${lockBtn}</div>`)}
  ${renderTabs()}
  <div class="content" id="tab-content">
    ${state.tab === "vault"    ? renderVaultTab()    : ""}
    ${state.tab === "add"      ? renderAddTab()      : ""}
    ${state.tab === "settings" ? renderSettingsTab() : ""}
  </div>
  ${state.toast ? `<div class="toast">${state.toast}</div>` : ""}`;
}

function renderVaultTab() {
  const filtered = state.entries.filter(e =>
    e.site?.toLowerCase().includes(state.search) ||
    e.username?.toLowerCase().includes(state.search)
  );

  return `
  ${!state.isReal ? `<div class="decoy-banner">🎭 <strong>Decoy Mode:</strong> Wrong password used. All entries below are fake — the real vault is untouched.</div>` : ""}
  <div class="search-wrap">
    <span class="search-icon">🔍</span>
    <input id="search" class="form-input" placeholder="Search by site or username…" value="${escHtml(state.search)}" />
  </div>
  ${filtered.length === 0
    ? `<div class="empty"><div class="empty-icon">🔒</div>${state.entries.length === 0 ? "No entries yet.<br/>Go to <strong>+ Add</strong> to create one." : "No matches found."}</div>`
    : filtered.map(e => entryCard(e)).join("")
  }`;
}

function entryCard(e) {
  const passHidden = `•`.repeat(Math.min(e.password?.length || 8, 12));
  return `
  <div class="entry-item">
    <div class="entry-site">${escHtml(e.site || "—")}</div>
    <div class="entry-user mono">${escHtml(e.username || "—")}</div>
    <div class="entry-pass mono">${passHidden}</div>
    <div class="entry-actions">
      <button class="btn btn-ghost btn-sm copy-user" data-val="${escHtml(e.username)}">👤 Copy User</button>
      <button class="btn btn-ghost btn-sm copy-pass" data-val="${escHtml(e.password)}">🔑 Copy Pass</button>
      ${state.isReal ? `<button class="btn btn-ghost btn-sm autofill-btn" data-user="${escHtml(e.username)}" data-pass="${escHtml(e.password)}">⚡ Fill</button>` : ""}
    </div>
  </div>`;
}

function renderAddTab() {
  return `
  <div class="card">
    <div style="font-weight:700;font-size:0.9rem;margin-bottom:12px;">➕ Add Credential</div>
    ${!state.isReal ? `<div class="alert alert-yellow">⚠ Decoy session — entries will not be saved.</div>` : ""}
    <div id="add-err"></div>
    <div class="form-group">
      <label class="form-label">Site / App</label>
      <input id="add-site" class="form-input" placeholder="e.g. github.com" />
    </div>
    <div class="form-group">
      <label class="form-label">Username / Email</label>
      <input id="add-user" class="form-input" placeholder="e.g. john@example.com" />
    </div>
    <div class="form-group">
      <label class="form-label">Password</label>
      <div style="display:flex;gap:6px;">
        <input id="add-pass" class="form-input" type="password" placeholder="Enter password" style="flex:1;" />
        <button id="gen-pass" class="btn btn-ghost btn-sm" title="Generate password">⚙</button>
      </div>
    </div>
    <div class="form-group">
      <label class="form-label">Notes (optional)</label>
      <input id="add-notes" class="form-input" placeholder="e.g. Personal account" />
    </div>
    <button id="add-btn" class="btn btn-purple btn-full mt-2" ${!state.isReal ? "disabled" : ""}>Save Entry</button>
  </div>`;
}

function renderSettingsTab() {
  return `
  <div class="card">
    <div style="font-weight:700;font-size:0.9rem;margin-bottom:12px;">⚙ Settings</div>
    <div class="setting-row">
      <div>
        <div class="setting-label">Master Password</div>
        <div class="setting-sub">Re-encrypt vault with a new password</div>
      </div>
      <button id="change-pwd-btn" class="btn btn-ghost btn-sm">Change</button>
    </div>
    <div class="setting-row">
      <div>
        <div class="setting-label">Export Vault</div>
        <div class="setting-sub">Download encrypted vault as JSON</div>
      </div>
      <button id="export-btn" class="btn btn-ghost btn-sm" ${!state.isReal ? "disabled" : ""}>Export</button>
    </div>
    <div class="setting-row">
      <div>
        <div class="setting-label">Audit Log</div>
        <div class="setting-sub">View recent unlock activity</div>
      </div>
      <button id="audit-btn" class="btn btn-ghost btn-sm">View</button>
    </div>
    <div class="setting-row">
      <div>
        <div class="setting-label" style="color:var(--red);">Delete Vault</div>
        <div class="setting-sub">Permanently removes all data</div>
      </div>
      <button id="delete-btn" class="btn btn-red btn-sm">Delete</button>
    </div>
  </div>
  <div class="card" style="font-size:0.75rem;color:var(--muted);line-height:1.7;">
    <div style="font-weight:700;color:var(--purple);margin-bottom:6px;">🧬 How DTE Works</div>
    <p>Every password — right or wrong — decrypts the vault using <strong style="color:var(--text);">AES-256-CTR</strong>.
    The correct key reveals the magic header <code style="color:var(--purple);">HNYV</code> and your real credentials.
    A wrong key produces random bytes, which the DTE maps into a believable fake vault.
    The attacker cannot tell the difference without testing each credential online.</p>
  </div>`;
}

function renderTabs() {
  const tabs = [
    { id: "vault",    label: "🔐 Vault"    },
    { id: "add",      label: "➕ Add"      },
    { id: "settings", label: "⚙ Settings" },
  ];
  return `<div class="tabs">${tabs.map(t =>
    `<button class="tab ${state.tab === t.id ? "active" : ""}" data-tab="${t.id}">${t.label}</button>`
  ).join("")}</div>`;
}

// ── Vault event bindings ──────────────────────────────────────────────────────
function bindVault() {
  // Nav lock
  document.getElementById("nav-lock")?.addEventListener("click", () => {
    state.master = ""; state.entries = []; state.isReal = null; state.view = "lock";
    render();
  });

  // Tabs
  document.querySelectorAll(".tab").forEach(btn => {
    btn.addEventListener("click", () => {
      state.tab = btn.dataset.tab; render();
    });
  });

  // Search
  document.getElementById("search")?.addEventListener("input", e => {
    state.search = e.target.value.toLowerCase(); renderTabContent();
  });

  // Copy buttons
  document.querySelectorAll(".copy-user,.copy-pass").forEach(btn => {
    btn.addEventListener("click", () => copyToClipboard(btn.dataset.val, "Copied!"));
  });

  // Autofill buttons
  document.querySelectorAll(".autofill-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      chrome.tabs.query({ active: true, currentWindow: true }, tabs => {
        if (!tabs[0]) return;
        chrome.scripting.executeScript({
          target: { tabId: tabs[0].id },
          func: (user, pass) => {
            const uField = document.querySelector('input[type="email"],input[name*="user"],input[name*="login"],input[id*="user"],input[id*="email"]');
            const pField = document.querySelector('input[type="password"]');
            if (uField) { uField.value = user; uField.dispatchEvent(new Event("input", {bubbles:true})); }
            if (pField) { pField.value = pass; pField.dispatchEvent(new Event("input", {bubbles:true})); }
          },
          args: [btn.dataset.user, btn.dataset.pass],
        });
        showToast("⚡ Auto-filled!");
      });
    });
  });

  // Add form
  document.getElementById("add-btn")?.addEventListener("click", async () => {
    const site  = document.getElementById("add-site").value.trim();
    const user  = document.getElementById("add-user").value.trim();
    const pass  = document.getElementById("add-pass").value;
    const notes = document.getElementById("add-notes").value.trim();
    const err   = document.getElementById("add-err");
    err.innerHTML = "";
    if (!site || !user || !pass) {
      err.innerHTML = `<div class="alert alert-red">Site, username and password are required.</div>`; return;
    }
    if (state.entries.length >= 10) {
      err.innerHTML = `<div class="alert alert-red">Vault is limited to 10 entries in this PoC.</div>`; return;
    }
    const btn = document.getElementById("add-btn");
    btn.disabled = true; btn.textContent = "Saving…";
    const newEntry = {
      id: state.entries.length + 1, site, username: user, password: pass,
      notes: notes || "Personal account", created: new Date().toISOString().slice(0, 10), canary: "",
    };
    state.entries.push(newEntry);
    await saveVault(state.entries, state.master);
    state.tab = "vault"; showToast("✓ Entry saved!"); render();
  });

  // Generate password
  document.getElementById("gen-pass")?.addEventListener("click", () => {
    const chars = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$%";
    const pwd   = Array.from(crypto.getRandomValues(new Uint8Array(16)))
                       .map(b => chars[b % chars.length]).join("");
    const input = document.getElementById("add-pass");
    input.type  = "text"; input.value = pwd;
    setTimeout(() => { input.type = "password"; }, 2000);
    showToast("🔑 Password generated!");
  });

  // Settings
  document.getElementById("export-btn")?.addEventListener("click", async () => {
    const d    = await chrome.storage.local.get("vault");
    const json = JSON.stringify(d.vault, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement("a");
    a.href = url; a.download = "honeyvault_backup.json"; a.click();
    URL.revokeObjectURL(url);
  });

  document.getElementById("audit-btn")?.addEventListener("click", async () => {
    const d   = await chrome.storage.local.get(["auditLog","canaryHits"]);
    const log = (d.auditLog || []).slice(0, 5);
    alert("Recent activity:\n" + (log.length ? log.map(l => `${l.ts.slice(0,16)} — ${l.action}`).join("\n") : "No entries yet."));
  });

  document.getElementById("change-pwd-btn")?.addEventListener("click", async () => {
    const newPwd = prompt("Enter new master password (min. 8 chars):");
    if (!newPwd || newPwd.length < 8) { alert("Password too short."); return; }
    await saveVault(state.entries, newPwd);
    state.master = newPwd;
    await logAudit("PASSWORD_CHANGED", "");
    showToast("🔑 Password changed!");
  });

  document.getElementById("delete-btn")?.addEventListener("click", async () => {
    if (!confirm("Delete vault? This cannot be undone.")) return;
    await chrome.storage.local.clear();
    state.view = "setup"; state.master = ""; state.entries = []; render();
  });
}

function renderTabContent() {
  const tc = document.getElementById("tab-content");
  if (tc && state.tab === "vault") tc.innerHTML = renderVaultTab();
  bindVaultTabEvents();
}

function bindVaultTabEvents() {
  document.getElementById("search")?.addEventListener("input", e => {
    state.search = e.target.value.toLowerCase(); renderTabContent();
  });
  document.querySelectorAll(".copy-user,.copy-pass").forEach(btn => {
    btn.addEventListener("click", () => copyToClipboard(btn.dataset.val, "Copied!"));
  });
}

// ── Shared helpers ────────────────────────────────────────────────────────────
function navbar(brand, right) {
  return `<nav class="navbar">
    <div class="navbar-brand">
      <div class="navbar-icon">🍯</div>
      <span>Honey<span style="color:var(--purple)">Vault</span></span>
    </div>
    <div>${right}</div>
  </nav>`;
}

function escHtml(s) {
  return String(s ?? "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
}

function copyToClipboard(text, msg = "Copied!") {
  navigator.clipboard.writeText(text).then(() => showToast(msg));
}

let toastTimer;
function showToast(msg) {
  state.toast = msg;
  clearTimeout(toastTimer);
  // Just update toast element if it exists, avoid full re-render
  let el = document.querySelector(".toast");
  if (!el) {
    el = document.createElement("div");
    el.className = "toast";
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.style.display = "block";
  toastTimer = setTimeout(() => { if (el) el.style.display = "none"; state.toast = null; }, 1800);
}

// ── Boot ─────────────────────────────────────────────────────────────────────
(async () => {
  const exists = await vaultExists();
  state.view = exists ? "lock" : "setup";
  render();
})();

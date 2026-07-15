/**
 * content.js — HoneyVault Autofill Content Script
 * Injected into every page. Listens for AUTOFILL messages from the popup.
 */

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type !== "AUTOFILL") return;

  const { username, password } = msg;

  // Find username/email field
  const userSelectors = [
    'input[type="email"]',
    'input[name*="email" i]', 'input[id*="email" i]',
    'input[name*="user" i]',  'input[id*="user" i]',
    'input[name*="login" i]', 'input[id*="login" i]',
    'input[autocomplete="username"]',
    'input[autocomplete="email"]',
  ];

  // Find password field
  const passSelectors = [
    'input[type="password"]',
    'input[autocomplete="current-password"]',
    'input[autocomplete="new-password"]',
  ];

  let uField = null;
  for (const sel of userSelectors) {
    uField = document.querySelector(sel);
    if (uField) break;
  }

  let pField = null;
  for (const sel of passSelectors) {
    pField = document.querySelector(sel);
    if (pField) break;
  }

  function fillAndDispatch(el, val) {
    if (!el) return;
    el.focus();
    el.value = val;
    el.dispatchEvent(new Event("input",  { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  fillAndDispatch(uField, username);
  fillAndDispatch(pField, password);
});

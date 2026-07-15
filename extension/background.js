/**
 * background.js — HoneyVault Service Worker
 * Handles: auto-lock timer, canary hit logging, badge updates.
 */

const AUTO_LOCK_MINUTES = 5;

// Set extension badge when installed
chrome.runtime.onInstalled.addListener(() => {
  chrome.action.setBadgeBackgroundColor({ color: "#7c6ff7" });
  console.log("HoneyVault installed.");
});

// Listen for messages from popup
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === "SET_BADGE") {
    chrome.action.setBadgeText({ text: msg.text || "" });
    chrome.action.setBadgeBackgroundColor({ color: msg.color || "#7c6ff7" });
    sendResponse({ ok: true });
  }

  if (msg.type === "LOG_CANARY") {
    chrome.storage.local.get("canaryHits", d => {
      const hits = d.canaryHits || [];
      hits.unshift({ ts: new Date().toISOString(), ...msg.data });
      chrome.storage.local.set({ canaryHits: hits.slice(0, 200) });
    });
    sendResponse({ ok: true });
  }

  if (msg.type === "PING") {
    sendResponse({ alive: true });
  }

  return true; // keep message channel open for async responses
});

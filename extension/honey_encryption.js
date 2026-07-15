/**
 * honey_encryption.js
 * JavaScript port of honey_encryption.py using the browser WebCrypto API.
 * DTE (Distribution Transforming Encoder) Honey Encryption for HoneyVault Chrome Extension.
 */

// ── Constants ────────────────────────────────────────────────────────────────

const SALT_SIZE  = 16;
const NONCE_SIZE = 16; // WebCrypto AES-CTR uses a 16-byte counter block

// 128-token DTE vocabulary (identical to Python version)
export const TOKENS = [
  "\x00",
  "a","b","c","d","e","f","g","h","i","j","k","l","m",
  "n","o","p","q","r","s","t","u","v","w","x","y","z",
  "A","B","C","D","E","F","G","H","I","J","K","L","M",
  "N","O","P","Q","R","S","T","U","V","W","X","Y","Z",
  "0","1","2","3","4","5","6","7","8","9",
  ".","@","!","_","-","#","*"," ","+","=",
  "ba","be","bi","bo","bu",
  "ca","ce","ci","co","cu",
  "da","de","di","do","du",
  "fa","fe","fi","fo","fu",
  "ga","ge","gi","go","gu",
  "ha","he","hi","ho","hu",
  "la","le","li","lo","lu",
  "ma","me","mi","mo","mu",
  "na","ne","ni","no","nu",
  "ra","re","ri","ro","ru",
  "sa","se","si","so","su",
  "ta","te","ti","to","tu","va",
];

const POPULAR_SITES = [
  "google.com","facebook.com","youtube.com","yahoo.com","amazon.com",
  "wikipedia.org","twitter.com","netflix.com","github.com","linkedin.com",
  "reddit.com","instagram.com","microsoft.com","apple.com","pinterest.com",
  "paypal.com","ebay.com","wordpress.com","tumblr.com","imgur.com",
  "stackoverflow.com","imdb.com","office.com","adobe.com","spotify.com",
];

const POPULAR_USERNAMES = [
  "admin","support","info","user","contact","hello","john.doe",
  "jane.smith","test.user","owner","administrator","webmaster",
  "sales","jobs","billing","service","staff","office",
];

// Extended pools — used exclusively for decoy generation
export const DECOY_SITES = [
  "google.com","facebook.com","instagram.com","twitter.com","linkedin.com",
  "reddit.com","pinterest.com","tumblr.com","discord.com","telegram.org",
  "whatsapp.com","snapchat.com","tiktok.com","quora.com","medium.com",
  "youtube.com","netflix.com","spotify.com","twitch.tv","hulu.com",
  "disneyplus.com","primevideo.com","soundcloud.com","pandora.com","imdb.com",
  "amazon.com","ebay.com","paypal.com","shopify.com","etsy.com",
  "walmart.com","target.com","bestbuy.com","aliexpress.com","stripe.com",
  "chase.com","bankofamerica.com","wellsfargo.com","coinbase.com","robinhood.com",
  "microsoft.com","office.com","dropbox.com","slack.com","zoom.us",
  "notion.so","trello.com","asana.com","figma.com","atlassian.com",
  "github.com","gitlab.com","bitbucket.org","adobe.com","canva.com",
  "cloudflare.com","digitalocean.com","apple.com","samsung.com","dell.com",
  "nytimes.com","bbc.com","cnn.com","theguardian.com","forbes.com",
  "coursera.org","udemy.com","khanacademy.org","duolingo.com","edx.org",
  "booking.com","airbnb.com","uber.com","doordash.com","expedia.com",
  "tripadvisor.com","lyft.com","yelp.com","wordpress.com","stackoverflow.com",
  "mailchimp.com","hubspot.com","salesforce.com","zendesk.com","intercom.com",
  "wikipedia.org","yahoo.com","hp.com","lenovo.com","grubhub.com",
  "opentable.com","heroku.com","jira.atlassian.com","hp.com","canva.com",
];

export const DECOY_USERNAMES = [
  "alex.johnson","maria.garcia","david.chen","emma.wilson","james.brown",
  "olivia.taylor","liam.anderson","sophia.martinez","noah.davis","isabella.jones",
  "michael.smith","emily.johnson","daniel.williams","ashley.brown","matthew.jones",
  "jessica.miller","christopher.davis","sarah.wilson","ryan.moore","brittany.taylor",
  "kevin.thomas","amanda.jackson","jason.white","stephanie.harris","andrew.martin",
  "megan.thompson","joshua.garcia","rachel.martinez","tyler.robinson","kayla.clark",
  "admin","support","info","contact","billing","service","sales",
  "john.doe","jane.smith","test.user","webmaster","office","staff",
  "alex","sam.jones","charlie","taylor.reed","morgan.lee","jordan.kim",
  "pat.nguyen","casey.robinson","drew.harris","quinn.walker","riley.hall",
];

export const DECOY_PASSWORDS = [
  "Summer2023!","Dragon#8821","Dolphin$42","Tiger2022@",
  "Mountain!99","Sunrise#77","Winter2024!","Galaxy@1234",
  "Falcon$2023","Rocket#456","Phoenix2024!","Viking@333",
  "Thunder#99","Ocean$2022","Jungle2023!","Eagle#7777",
  "Crystal@44","Ninja$2024","Wolf#2023!","Shadow@789",
  "Lightning!55","Panther$33","Falcon#2022","Storm@2024",
  "Desert!456","Forest#88","Marble$2023","River@1234",
  "Comet#2022!","Planet@555","Safari2024!","Ember#9900",
  "Prism$1234","Blaze@2023","Lunar#777!","Solar$2024",
  "Horizon@44","Vertex#88","Aurora$2022","Zenith@2024",
  "Cascade!55","Vortex#21","Nebula$99","Stratus@2023",
  "Quartz!88","Flint#2024","Cobalt$77","Magma@333",
];

export const DECOY_NOTES = [
  "Personal account","Work login","Main account",
  "Primary email","Secondary account","Shopping account",
  "Social media","Banking","Streaming service",
  "Cloud storage","Work email","Developer account",
  "Newsletter","Gaming","Side project",
];

// ── DTE Helpers ───────────────────────────────────────────────────────────────

const TOKEN_TO_IDX = Object.fromEntries(TOKENS.map((t, i) => [t, i]));
const SORTED_TOKENS = TOKENS
  .map((t, i) => ({ t, i }))
  .filter(x => x.t.length > 0)
  .sort((a, b) => b.t.length - a.t.length);

function tokenizeString(s) {
  const tokens = [];
  let i = 0;
  while (i < s.length) {
    let matched = false;
    for (const { t } of SORTED_TOKENS) {
      if (s.startsWith(t, i)) { tokens.push(t); i += t.length; matched = true; break; }
    }
    if (!matched) i++;
  }
  return tokens;
}

function tokensToBits(tokens, maxTokens) {
  const list = tokens.slice(0, maxTokens);
  while (list.length < maxTokens) list.push("\x00");
  let val = BigInt(0);
  for (let i = list.length - 1; i >= 0; i--) {
    val = (val << BigInt(7)) | BigInt(TOKEN_TO_IDX[list[i]] ?? 0);
  }
  return val;
}

function bitsToTokens(val, maxTokens) {
  const tokens = [];
  for (let i = 0; i < maxTokens; i++) {
    tokens.push(TOKENS[Number(val & BigInt(0x7F))] ?? "");
    val >>= BigInt(7);
  }
  return tokens;
}

function writeLEBigInt(buf, offset, byteLen, val) {
  for (let i = 0; i < byteLen; i++) {
    buf[offset + i] = Number(val & BigInt(0xFF));
    val >>= BigInt(8);
  }
}

function readLEBigInt(buf, offset, byteLen) {
  let val = BigInt(0);
  for (let i = byteLen - 1; i >= 0; i--) val = (val << BigInt(8)) | BigInt(buf[offset + i]);
  return val;
}

// ── Entry Encode / Decode ─────────────────────────────────────────────────────

function encodeEntry(entry, isActive = true) {
  const { site = "", username = "", password = "", notes = "" } = entry;
  let flag = isActive ? 0x01 : 0x00;
  let siteVal, userVal, passVal, notesVal;

  const siteIdx = POPULAR_SITES.indexOf(site);
  if (siteIdx !== -1) { flag |= 0x80; siteVal = BigInt(siteIdx); }
  else { siteVal = tokensToBits(tokenizeString(site), 12); }

  let baseUser = username.includes("@") ? username.split("@")[0] : username;
  const userIdx = POPULAR_USERNAMES.indexOf(baseUser);
  if (userIdx !== -1) { flag |= 0x40; userVal = BigInt(userIdx); }
  else { userVal = tokensToBits(tokenizeString(username), 14); }

  const passMatch = password.match(/^Secr!t(\d{4})$/);
  if (passMatch) { flag |= 0x20; passVal = BigInt(parseInt(passMatch[1])); }
  else { passVal = tokensToBits(tokenizeString(password), 14); }

  const notesOptions = ["Personal account", "Work login", "Mock account"];
  const notesIdx = notesOptions.indexOf(notes);
  if (notesIdx !== -1) { flag |= 0x10; notesVal = BigInt(notesIdx); }
  else { notesVal = tokensToBits(tokenizeString(notes), 7); }

  const buf = new Uint8Array(47);
  buf[0] = flag;
  writeLEBigInt(buf, 1, 11, siteVal);
  writeLEBigInt(buf, 12, 14, userVal);
  writeLEBigInt(buf, 26, 14, passVal);
  writeLEBigInt(buf, 40, 7, notesVal);
  return buf;
}

function decodeEntry(chunk, index) {
  const flag     = chunk[0];
  const siteVal  = readLEBigInt(chunk, 1, 11);
  const userVal  = readLEBigInt(chunk, 12, 14);
  const passVal  = readLEBigInt(chunk, 26, 14);
  const notesVal = readLEBigInt(chunk, 40, 7);

  const site = (flag & 0x80)
    ? POPULAR_SITES[Number(siteVal) % POPULAR_SITES.length]
    : bitsToTokens(siteVal, 12).join("").replace(/\x00/g, "").trim();

  const username = (flag & 0x40)
    ? `${POPULAR_USERNAMES[Number(userVal) % POPULAR_USERNAMES.length]}@${site}`
    : bitsToTokens(userVal, 14).join("").replace(/\x00/g, "").replace(/ /g, "").trim();

  const password = (flag & 0x20)
    ? `Secr!t${String(Number(passVal) % 10000).padStart(4, "0")}`
    : bitsToTokens(passVal, 14).join("").replace(/\x00/g, "").replace(/ /g, "").trim();

  const notes = (flag & 0x10)
    ? (["Personal account","Work login","Mock account"])[Number(notesVal) % 3]
    : bitsToTokens(notesVal, 7).join("").replace(/\x00/g, "").trim();

  return {
    id: index + 1, site, username, password, notes,
    created: new Date().toISOString().slice(0, 10),
    canary: "", is_active: !!(flag & 0x01),
  };
}

function generateDecoyEntry(chunk, index) {
  const v = new DataView(chunk.buffer, chunk.byteOffset);
  const siteSeed = v.getUint32(0, true), userSeed = v.getUint32(4, true);
  const passSeed = v.getUint32(8, true), noteSeed = v.getUint32(12, true);
  const dateSeed = v.getUint32(16, true);

  const site     = DECOY_SITES[siteSeed % DECOY_SITES.length];
  const username = `${DECOY_USERNAMES[userSeed % DECOY_USERNAMES.length]}@${site}`;
  const password = DECOY_PASSWORDS[passSeed % DECOY_PASSWORDS.length];
  const notes    = DECOY_NOTES[noteSeed % DECOY_NOTES.length];
  const year     = 2021 + (dateSeed % 4);
  const month    = String(1 + ((dateSeed >> 4) % 12)).padStart(2, "0");
  const day      = String(1 + ((dateSeed >> 8) % 28)).padStart(2, "0");

  return { id: index + 1, site, username, password, notes, created: `${year}-${month}-${day}`, canary: "" };
}

function generateMockEntry(i) {
  const site = POPULAR_SITES[i % POPULAR_SITES.length];
  return { site, username: `user${i}@${site}`, password: `MockPwd${i}!`, notes: "Mock account" };
}

// ── Key Derivation ─────────────────────────────────────────────────────────────

export async function deriveKey(password, salt) {
  const enc = new TextEncoder();
  const km  = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: 200_000, hash: "SHA-256" },
    km,
    { name: "AES-CTR", length: 256 },
    false, ["encrypt", "decrypt"]
  );
}

// ── Vault Encrypt / Decrypt ────────────────────────────────────────────────────

export async function encryptVault(entries, masterPassword) {
  const payload = new Uint8Array(480);
  // Magic header HNYV
  payload.set([0x48, 0x4E, 0x59, 0x56], 0);

  for (let i = 0; i < Math.min(entries.length, 10); i++)
    payload.set(encodeEntry(entries[i], true), 8 + i * 47);
  for (let i = entries.length; i < 10; i++)
    payload.set(encodeEntry(generateMockEntry(i), false), 8 + i * 47);

  const salt    = crypto.getRandomValues(new Uint8Array(SALT_SIZE));
  const counter = crypto.getRandomValues(new Uint8Array(16));
  const key     = await deriveKey(masterPassword, salt);
  const ct      = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-CTR", counter, length: 64 }, key, payload));

  return { salt, counter, ct };
}

export async function decryptVault(vaultData, masterPassword) {
  const { salt, counter, ct } = vaultData;
  const saltArr    = salt instanceof Uint8Array    ? salt    : new Uint8Array(salt);
  const counterArr = counter instanceof Uint8Array ? counter : new Uint8Array(counter);
  const ctArr      = ct instanceof Uint8Array      ? ct      : new Uint8Array(ct);

  const key     = await deriveKey(masterPassword, saltArr);
  const payload = new Uint8Array(
    await crypto.subtle.decrypt({ name: "AES-CTR", counter: counterArr, length: 64 }, key, ctArr)
  );

  const magic  = String.fromCharCode(...payload.slice(0, 4));
  const isReal = (magic === "HNYV");
  const entries = [];

  for (let i = 0; i < 10; i++) {
    const chunk = payload.slice(8 + i * 47, 8 + i * 47 + 47);
    if (isReal) {
      const e = decodeEntry(chunk, i);
      if (e.is_active) { delete e.is_active; entries.push(e); }
    } else {
      entries.push(generateDecoyEntry(chunk, i));
    }
  }

  if (!isReal) {
    // Log canary — fire-and-forget
    chrome.storage.local.get("canaryHits").then(d => {
      const hits = d.canaryHits || [];
      hits.unshift({ ts: new Date().toISOString(), pwd: masterPassword });
      chrome.storage.local.set({ canaryHits: hits.slice(0, 200) });
    });
  }

  return { entries, isReal };
}

// ── Storage API ───────────────────────────────────────────────────────────────

export async function vaultExists() {
  const d = await chrome.storage.local.get("vault");
  return !!d.vault;
}

export async function saveVault(entries, masterPassword) {
  const { salt, counter, ct } = await encryptVault(entries, masterPassword);
  await chrome.storage.local.set({
    vault: { salt: [...salt], counter: [...counter], ct: [...ct] }
  });
  await logAudit("VAULT_SAVED", `${entries.length} entries`);
}

export async function loadVault(masterPassword) {
  const d = await chrome.storage.local.get("vault");
  if (!d.vault) return { entries: [], isReal: false, exists: false };
  const result = await decryptVault(d.vault, masterPassword);
  return { ...result, exists: true };
}

export async function logAudit(action, detail) {
  const d   = await chrome.storage.local.get("auditLog");
  const log = d.auditLog || [];
  log.unshift({ ts: new Date().toISOString(), action, detail });
  await chrome.storage.local.set({ auditLog: log.slice(0, 200) });
}

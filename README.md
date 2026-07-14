# HoneyVault

## Technical Summary

HoneyVault is a proof-of-concept password vault that demonstrates **Honey Encryption with a custom Distribution Transforming Encoder (DTE)** to protect against offline brute-force attacks. It consists of a Python Flask backend and a React/Vite frontend.

### Core idea

- The real vault is encrypted with AES-256-CTR using a key derived from the master password via PBKDF2 (200,000 iterations).
- There are no padding bytes or MAC tags stored on disk, so every key decrypts to a valid 480-byte block — no padding failure signals.
- A custom DTE maps the decrypted bytes back into plausible, human-readable credentials (site names, usernames, passwords).
- If the wrong password is used, the DTE outputs 10 realistic-looking **decoy credentials**. The attacker cannot distinguish them from real data without verifying each credential online.
- If the correct password is used, the DTE decodes the actual stored credentials.
- Decoy entries embed a hidden canary URL to detect and log attacker interactions.

---

## Problem statement

Password managers are commonly targeted because they store high-value credentials in one place. Most vaults expose a clear **cryptographic failure signal** (padding error, MAC mismatch) when a wrong master password is used, which lets GPU-accelerated cracking tools discard wrong guesses in milliseconds.

This project addresses:

- visible cryptographic error signals that help attackers filter wrong keys
- no protection for offline attackers who brute-force the raw encrypted file
- lack of deception or canary-based detection of unauthorised access attempts
- no audit trail for forensic analysis of attack attempts

---

## How this project improves password manager policy

HoneyVault removes the attacker's offline advantage by eliminating decryptable error signals:

- any password — right or wrong — decrypts the vault successfully (AES-CTR has no padding)
- the DTE maps the decrypted bytes into realistic but fake credentials for wrong passwords
- the attacker is forced from offline (fast, anonymous) to online verification (slow, detectable, rate-limited)
- canary URLs embedded in decoy entries trigger server-side logging on attacker interaction
- the real vault remains safe and unmodified regardless of how many wrong guesses are made

---

## Research gaps addressed and remaining limitations

HoneyVault is a demo implementation and highlights current research gaps:

- real-world password managers rarely adopt honey encryption because it requires careful UX design and threat modeling
- realistic decoy generation is hard to calibrate; fake vaults must look plausible without leaking their decoy nature
- metadata leaks, timing side channels, and session handling remain open risks in production deployments
- this PoC uses a simplified 128-token syllable vocabulary; a production DTE would require formal entropy modeling against real-world password distributions

---

## Architecture

```
Browser (React) ↔ Flask API ↔ Encrypted vault file + SQLite metadata
```

- `frontend/` — React single-page application built with Vite
- `backend/` — Flask REST API, DTE encryption logic, vault persistence, logging
- `backend/honeyvault.enc` — fixed-size 504-byte encrypted vault on disk
- `backend/honeyvault.db` — SQLite database storing canary hits, audit logs, and vault metadata

---

## Technical stack

| Layer | Technologies |
|---|---|
| Backend | Python 3, Flask, Flask-CORS |
| Encryption | PyCryptodome — PBKDF2-SHA256, AES-256-CTR |
| DTE | Custom 128-token phoneme/character vocabulary |
| Storage | Fixed-size binary vault file + SQLite |
| Frontend | React 18, Vite, Axios |

---

## Honey Encryption & DTE Theory

Honey Encryption is a class of encryption schemes where decryption with an incorrect key still produces **plausible plaintext** rather than random garbage or a cryptographic error.

### Why it matters

- Attackers cannot distinguish between a correct key and a wrong key using automated tools.
- Wrong keys return realistic-looking decoy vaults instead of error messages.
- Decoy vaults can contain hidden canaries to detect and log attacker exploration.

### How HoneyVault implements DTE

1. The vault is encrypted with **AES-256-CTR** (no padding, no authentication tag).
2. During decryption, any key always successfully decrypts the 480-byte ciphertext block.
3. The 480-byte payload is passed to the **bidirectional DTE decoder**.
4. If decrypted with the **correct key**, the `HNYV` magic header is present — the payload decodes into the user's real entries.
5. If decrypted with an **incorrect key**, random bytes are decoded by the DTE into 10 plausible but fake credentials.
6. The attacker sees **zero cryptographic failure signals** — the cracking tool cannot automatically filter bad guesses.

---

## Encryption & DTE details

- **Key derivation:** `PBKDF2(password, salt, dkLen=32, count=200_000)`
- **Cipher:** `AES.new(key, AES.MODE_CTR, nonce=nonce)`
- **File layout on disk:** `[16B salt][8B nonce][480B CTR-encrypted payload]` — always exactly **504 bytes**

### DTE vocabulary & tokenization

- **Token vocabulary:** 128 tokens — 72 individual alphanumeric/symbol characters + 56 readable syllables (e.g. `ba`, `de`, `ko`, `lu`, `ra`).
- **Greedy tokenizer:** Strings are greedily encoded into tokens, longest match first.
- **Bit packing:** Tokens are indexed (0–127, fitting in 7 bits) and packed into fixed-width integers for each field.
- **Fixed 10-slot layout:** The vault always stores exactly 10 credential slots. Unused slots are padded with inactive mock entries at encrypt time, ensuring the file is always 504 bytes regardless of how many real entries exist.
- **Magic header:** `HNYV` occupies bytes 0–3 of the payload. Its presence reveals a real session to the frontend UI. In a production system this header would be removed to prevent offline key filtering.

### Decoy field sanitizers

When a wrong key is used, the DTE maps random bytes into tokens that can include symbols and spaces. Three field-specific sanitizers in `honey_encryption.py` clean up each decoy field before display:

| Field | Sanitizer rule |
|---|---|
| **Site** | Strips `=`, `+`, `#`, `*`, spaces. Forces a `.com/.net/.org` TLD suffix. Lowercased. |
| **Username** | Strips `=`, `+`, `#`, `*`, spaces. Appends `@site` if no `@` is present. Lowercased. |
| **Password** | Strips only null bytes and spaces — symbols like `!`, `@`, `#` are preserved since real passwords use them. |

Real vault entries bypass all sanitizers — they decode directly via their flag shortcut paths.

---

## Offline Brute-Force Protection

| Scheme | Wrong key behaviour | Attacker outcome |
|---|---|---|
| **Classic AES-CBC** | Immediate padding error | Discards guess in < 1ms. Cracks vault in seconds with GPU. |
| **DTE Honey Encryption** | Decrypts to 10 valid-looking credentials | Cannot filter — must verify online (slow, detectable, rate-limited). |

---

## API Endpoints

### Vault management
| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/vault/create` | Create vault (max 10 slots, auto-pads with mock entries) |
| `POST` | `/api/vault/unlock` | Unlock vault — returns real or decoy entries, always HTTP 200 |
| `GET` | `/api/vault/entries` | Return entries for the current session |
| `POST` | `/api/vault/add` | Add an entry (real session only, up to 10-slot limit) |
| `POST` | `/api/vault/lock` | Clear the session |

### Simulation & demo
| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/demo/attack` | Online demo: try a single password, log canary if decoy |
| `POST` | `/api/demo/offline-attack` | Run a full wordlist against AES-CBC and DTE (bulk mode) |
| `POST` | `/api/demo/offline-attack/guess` | Run a single password guess for Step-by-Step mode |

### Logging & metadata
| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/canary/hits` | Return all logged canary events |
| `GET` | `/api/audit/log` | Return the full audit log |
| `GET` | `/api/vault/meta` | Return vault metadata |
| `GET` | `/canary` | 1x1 GIF beacon that logs the hit |

---

## Offline Attack Simulator

### CLI script (standalone, no server required)
```bash
cd backend
python offline_attack_simulation.py
```
Runs two phases entirely offline against the raw `honeyvault.enc` file:
- **Phase 1 — Classic AES-CBC:** Builds a demo vault in memory. Every wrong password causes an immediate padding error. Attacker immediately filters the guess.
- **Phase 2 — DTE Honey Encryption:** Attacks the real vault file. Every password guess decrypts successfully and produces plausible decoy credentials.

### In-app interactive simulator
Navigate to **`http://localhost:5173/offline-attack`** (💻 Offline Attack in the navbar).

Two modes:

- **Normal Mode** — automatically runs all wordlist passwords, animating each result to a terminal-style log.
- **Step-by-Step Mode** — shows one password attempt at a time. Each step renders a side-by-side `AttemptCard` (AES result vs Honey Encryption result), an `AttackProgress` bar, and a `ReasoningPanel` explaining the attacker's logic.

At the end, a `SummaryCard` displays total attempts, AES failures, decoy vaults generated, and average response time.

---

## Demo passwords

| Purpose | Password |
|---|---|
| Real vault (correct key) | `MasterPassword123!` |
| Brute-force presets | `password`, `admin123`, `dragon`, `letmein`, `qwerty` |

---

## Setup and run

1. Install backend dependencies:
```bash
cd backend
pip install -r requirements.txt
```

2. Start the backend API:
```bash
python app.py
```

3. Start the frontend:
```bash
cd frontend
npm install
npm run dev
```

4. Open the browser at `http://localhost:5173`.

---

## Project file summary

| File | Purpose |
|---|---|
| `backend/app.py` | Flask API — all routes including single-guess and bulk offline attack endpoints |
| `backend/honey_encryption.py` | AES-256-CTR encryption, DTE encoder/decoder, decoy field sanitizers |
| `backend/vault.py` | Vault save/load filesystem wrapper |
| `backend/database.py` | SQLite — canary hits, audit log, vault metadata |
| `backend/offline_attack_simulation.py` | Standalone offline attack CLI (Phase 1 AES-CBC vs Phase 2 DTE) |
| `backend/test.py` | DTE round-trip unit tests |
| `frontend/src/pages/OfflineAttack.jsx` | Interactive offline attack page (Normal + Step-by-Step modes) |
| `frontend/src/pages/Demo.jsx` | Live online brute-force demo using `/api/demo/attack` |
| `frontend/src/pages/Unlock.jsx` | Vault unlock form |
| `frontend/src/pages/Vault.jsx` | Vault entry viewer |
| `frontend/src/pages/CanaryLog.jsx` | Canary and audit log viewer |
| `frontend/src/components/Navbar.jsx` | Navigation bar with Real/Decoy session badge |
| `frontend/src/context/VaultContext.jsx` | Global session state provider |

---

## Security notes

- **Zero-Knowledge Recommendation:** This PoC performs decryption server-side inside Flask. A production implementation must use client-side decryption (WebCrypto API) so the server never sees the master password or plaintext credentials.
- **Magic Header:** The `HNYV` header lets an offline attacker verify the correct key. In a production DTE system this would be removed entirely.
- **DTE Scope:** Real-world DTE requires formal entropy modeling against actual password distributions. This PoC uses a simplified token vocabulary to demonstrate the mechanics.
- **Canary Beacons:** Decoy entries embed a unique `http://localhost:5000/canary?ref=<seed>` URL. Any interaction with this URL is logged server-side.




- attacker confidence after a wrong password
- visible error messages for invalid unlock attempts
- lack of deception or canary-based detection
- no protection for offline attackers who can brute-force encrypted vault files

## How this project improves password manager policy

HoneyVault enhances a password manager policy by introducing deception and threshold-based response handling:

- it avoids immediately revealing that a wrong password was used
- it returns a realistic fake vault only after a controlled number of failed unlock attempts
- it embeds a canary to detect when attackers interact with decoy data
- it preserves the real vault even if the wrong password is guessed repeatedly

This supports the policy goal of reducing attacker feedback and increasing the uncertainty of brute-force attempts. It also shows how password manager security can move beyond strict denial and toward adaptive deception.

## Research gaps addressed and remaining limitations

HoneyVault is a demo implementation built on Honey Encryption concepts, but it also highlights current research gaps:

- real-world password managers rarely adopt honey encryption because it requires careful UX design and threat modeling
- realistic decoy generation is hard to calibrate; fake vaults must look plausible without leaking their decoy nature
- threshold policies are sensitive and must balance user experience against attacker deception
- metadata leaks, timing side channels, and session handling remain open risks in practical deployments

This project helps fill a gap by showing a concrete threshold-based policy and log-driven deception model, while still leaving room for more formal evaluation, usability studies, and integration into production-grade manager architectures.

## Architecture

```
Browser (React) ↔ Flask API ↔ Encrypted vault file + SQLite metadata
```

- `frontend/` contains the React single-page application built with Vite.
- `backend/` contains the Flask REST API, encryption logic, vault persistence, and logging.
- `backend/honeyvault.enc` stores the encrypted vault.
- `backend/honeyvault.db` stores canary hits, audit logs, and vault metadata.

## Technical stack

- Backend: Python, Flask, Flask-CORS
- Encryption: PyCryptodome, PBKDF2-SHA256, AES-256-CBC
- Fake data: Faker + deterministic seed generation
- Storage: encrypted binary vault file and SQLite database
- Frontend: React, Vite, Axios

## Honey Encryption Theory

Honey Encryption is a class of encryption schemes where decryption with an incorrect key still produces plausible plaintext, rather than a random failure.

### Why it matters

- Attackers cannot easily distinguish between a correct guess and a wrong guess.
- Wrong guesses return realistic-looking decoy content, which helps hide the existence of the real secret.
- Decoy content can contain hidden canaries that notify the owner if an attacker uses a wrong password.

### How HoneyVault implements it

1. The vault is encrypted with AES-256-CTR (Counter Mode) which does not require padding. No integrity signatures or MAC tags are stored on disk.
2. During decryption, the code always successfully decrypts the ciphertext into a 480-byte payload. There are no padding or tag checks to fail.
3. The payload is passed to a bidirectional Distribution Transforming Encoder (DTE) decoder.
4. If decrypted with the correct key, the payload decodes into the real entries.
5. If decrypted with an incorrect key, the resulting random bytes are parsed by the DTE, which translates them into 10 highly realistic decoy credentials using a custom 128-token phoneme dictionary (syllables + alphanumeric characters). 
6. Since the DTE outputs readable text rather than random binary noise, the attacker's offline brute-force attempts yield zero cryptographic failures.

## Encryption & DTE details

- **Key derivation:** `PBKDF2(password, salt, dkLen=32, count=200_000)`
- **Cipher:** `AES.new(key, AES.MODE_CTR, nonce=nonce)`
- **File layout:** `[16B salt][8B nonce][480B payload]` (Fixed at exactly 504 bytes on disk)

### DTE Encoding & Tokenization
* **Vocabulary:** A custom list of 128 tokens containing standard characters plus 56 readable syllables (e.g. `ba`, `de`, `ko`).
* **Greedy Tokenizer:** Strings are converted to list tokens. Decrypting random data maps to these tokens, naturally forming readable pseudo-words (e.g. `hadugo.com` or `xalego`).
* **Fixed Layout:** The vault always stores exactly 10 credential slots. When the user creates a vault with fewer than 10 entries, the system automatically pads the remaining slots with inactive mock entries.
* **Metadata Check:** A magic header `HNYV` is encoded at the start of the payload. If present, it reveals to the frontend that the session is `Real`; otherwise, it's a `Decoy`. (Note: In production HE systems, this magic check would be removed to prevent offline key verification, but it is included here for the UI status badge).

## Offline Brute-Force Protection

Unlike classical encryption (which fails padding or MAC validation instantly on a wrong key), HoneyVault prevents offline brute-forcing:
* **The Attacker is Blinded:** Every candidate key returns a valid-looking decrypted vault list. 
* **Zero Cryptographic Errors:** Crackers (like Hashcat) cannot automatically filter correct guesses from decoys.
* **Online Cost Penalty:** The attacker is forced to manually test the decrypted credentials online on real web portals (which is slow, triggers rate-limits, CAPTCHAs, and owner canaries).

## Backend flow

### Vault creation

Endpoint: `POST /api/vault/create`
- Enforces a maximum limit of 10 slots.
- Encrypts entries using `save_vault()`, automatically padding unused slots with mock entries.
- Initializes vault metadata and logs the creation.

### Unlocking

Endpoint: `POST /api/vault/unlock`
- Decrypts the 504-byte `honeyvault.enc` using the derived key.
- If the correct key is used, logs in as a `Real` session and displays active user entries.
- If an incorrect key is used, logs in as a `Decoy` session, logs a canary hit, and returns 10 plausible decoy entries. Both return an HTTP 200 OK status to eliminate online side-channels.

### Vault session APIs
- `GET /api/vault/entries` returns current session entries.
- `POST /api/vault/add` adds a new entry (up to the 10-slot limit) only when the real vault is unlocked.
- `POST /api/vault/lock` clears the session.

---

## Setup and run

1. Install backend dependencies:
```bash
cd backend
pip install -r requirements.txt
```

2. Start the backend API:
```bash
python app.py
```

3. Start the frontend:
```bash
cd frontend
npm install
npm run dev
```

4. Open the browser at `http://localhost:5173`.

---

## Project file summary

- `backend/app.py` — Flask API, session handling, simulated brute-force demo routes
- `backend/vault.py` — vault save/load filesystem wrapper
- `backend/honey_encryption.py` — core AES-CTR encryption and bidirectional DTE token encoder/decoder
- `backend/offline_attack_simulation.py` — standalone Python script simulating offline brute force (comparing classic AES-CBC vs DTE)
- `frontend/src/pages/OfflineAttack.jsx` — interactive React page with custom wordlist testing and terminal log output
- `frontend/src/pages/Demo.jsx` — live API-level brute force simulator
- `backend/database.py` — SQLite logging, metadata, canary, and audit storage

## Security notes
- **Zero-Knowledge Recommendation:** This PoC performs decryption server-side. Production managers must use client-side (WebCrypto API) Zero-Knowledge decryption.
- **DTE Limitations:** Real-world DTE requires extensive entropy modeling. This PoC uses a simplified token/syllable mapping to demonstrate the mechanics.
- **Canary Beacon:**Decoy entries contain canary URLs. Interaction with these URLs triggers backend logging.


# HoneyVault

## Technical Summary

HoneyVault is a proof-of-concept password vault that demonstrates Honey Encryption and decoy data protection for wrong password attempts. The project consists of a Python Flask backend and a React/Vite frontend.

### Core idea

- The real vault is encrypted with AES-256-CBC using a key derived from the master password.
- If the wrong password is entered, the system does not fail outright.
- Instead, HoneyVault returns a deterministic fake vault that looks realistic and contains a hidden canary URL.
- This provides plausible deniability and can detect attackers who explore decoy data.

## Problem statement

Password managers are commonly targeted by attackers because they store high-value credentials in one place. Most authenticators and vaults expose a clear failure signal when a wrong master password is entered, which can help attackers identify valid guesses and stop them from triggering decoy protections.

Current password manager policies often assume that password verification alone is enough, but this leaves a gap around:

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

1. The vault is encrypted normally with AES-256-CBC.
2. During decryption, the code attempts to decrypt using the derived key.
3. If decryption succeeds, the real entry list is returned.
4. If decryption fails, a deterministic decoy vault is generated based on the provided password.
5. The same incorrect password always returns the same fake vault.

## Encryption & decryption details

- Key derivation: `PBKDF2(password, salt, dkLen=32, count=200_000)`
- Cipher: `AES.new(key, AES.MODE_CBC, iv)`
- File layout: `[16B salt][16B IV][ciphertext]`

### Real decryption

- Decrypts, unpads, and parses JSON.
- Returns the real `entries` list and `is_real=True`.

### Fake decryption

- On any decryption failure, the wrong password is hashed with MD5 and reduced to a 31-bit seed.
- This seed is used with `Faker` and deterministic random generation.
- The fake vault includes realistic-looking entries and one canary URL in the first entry.
- Returns the generated fake entries and `is_real=False`.

## Decoy threshold protection

To avoid returning fake data immediately on every wrong password, HoneyVault includes a threshold for unlock attempts:

- First 2 wrong password attempts return a standard `Incorrect password` error.
- On the 3rd wrong password attempt and beyond, the system returns the fake vault.

This behavior is implemented in `backend/app.py` with:

- `WRONG_PASSWORD_THRESHOLD = 2`
- Session tracking of `failed_unlock_attempts`
- `401` response for early wrong attempts
- Decoy vault return after threshold exceeded

## Backend flow

### Vault creation

Endpoint: `POST /api/vault/create`

- Validates master password length.
- Encrypts provided entries using `save_vault()`.
- Initializes vault metadata in SQLite.
- Logs action and unlocks session.

### Unlocking

Endpoint: `POST /api/vault/unlock`

- Loads `honeyvault.enc` and attempts decryption.
- If correct password, returns real entries and marks session real.
- If wrong password:
  - increments failed count
  - returns `401` for first 2 attempts
  - after threshold, returns decoy vault and logs a canary hit

### Vault session APIs

- `GET /api/vault/entries` returns current session entries.
- `POST /api/vault/add` adds a new entry only when the real vault is unlocked.
- `POST /api/vault/lock` clears the session.
- `GET /api/vault/status` returns vault and session state.

### Logging and metadata

- `backend/database.py` provides:
  - `canary_hits` table
  - `audit_log` table
  - `vault_meta` table
- Actions and canary events are logged for later review.

## Fake vault and canary details

- Fake vault entries are generated by `backend/honey_encryption.py`.
- The fake model uses realistic sites, usernames, and passwords.
- A hidden canary URL is embedded in the first fake entry.
- If an attacker clicks the canary, the backend logs the event via `/canary`.

## Frontend behavior

- The React UI exposes unlock, vault, demo, and canary log pages.
- On successful unlock, the session receives either real or fake entries.
- The vault UI indicates whether the current session is `Real` or `Decoy`.
- Wrong passwords are initially rejected until the threshold is exceeded.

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

## Project file summary

- `backend/app.py` — Flask API, unlock logic, session handling, threshold policy
- `backend/vault.py` — vault save/load wrapper
- `backend/honey_encryption.py` — encryption and honey encryption fake decoding
- `backend/database.py` — SQLite logging, metadata, canary and audit storage
- `frontend/src/pages/Unlock.jsx` — unlock form and password submission
- `frontend/src/context/VaultContext.jsx` — session state provider

## Security notes

- The project is a demo, not production-ready.
- Real deployments should use HTTPS, secure cookies, stronger session management, and hardened key storage.
- The Honey Encryption design helps protect against password guessing and attacker discovery.

---

For frontend template details, see `frontend/README.md`.

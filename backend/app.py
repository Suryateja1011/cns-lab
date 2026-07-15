"""
app.py
HoneyVault Flask REST API
"""

import os, datetime
from flask import Flask, request, jsonify, session, Response
from flask_cors import CORS
from vault import save_vault, load_vault, vault_exists
from database import (
    init_db, log_canary_hit, get_canary_hits,
    log_action, get_audit_log,
    create_vault_meta, update_vault_meta, get_vault_meta
)

app = Flask(__name__)
# Use a stable secret key so session cookies survive server restarts.
# os.urandom(24) would generate a NEW key on every restart, invalidating all
# active sessions and causing users to appear "logged out" mid-session.
app.secret_key = os.environ.get('HONEYVAULT_SECRET', 'hv-stable-session-key-change-in-production-2026')
CORS(app, supports_credentials=True, origins=["http://localhost:5173"])

# Unlock policy: only show honey vault decoy after this many wrong unlock attempts
WRONG_PASSWORD_THRESHOLD = 2

# ── Vault routes ──────────────────────────────────────────────────────────────

@app.post('/api/vault/create')
def create_vault():
    d               = request.json
    master_password = d.get('master_password', '')
    entries         = d.get('entries', [])

    if not master_password or len(master_password) < 8:
        return jsonify(error="Master password must be at least 8 characters."), 400
    if len(entries) > 10:
        return jsonify(error="During the PoC, the vault is limited to exactly 10 slots."), 400
    if vault_exists():
        return jsonify(error="Vault already exists. Use /api/vault/unlock."), 400

    save_vault(entries, master_password)
    create_vault_meta()                                          # ← new
    log_action('VAULT_CREATED', f"{len(entries)} entries", request.remote_addr)  # ← new
    session['unlocked']        = True
    session['is_real']         = True
    session['entries']         = entries
    session['master_password'] = master_password
    return jsonify(status='created', entries=len(entries))
@app.get('/api/vault/raw')
def vault_raw():
    """Return hex preview of encrypted vault file for demo purposes."""
    if not vault_exists():
        return jsonify(error="No vault found."), 404

    with open('honeyvault.enc', 'rb') as f:
        data = f.read()

    # Convert first 128 bytes to readable hex dump
    preview_bytes = data[:128]
    hex_lines = []
    for i in range(0, len(preview_bytes), 16):
        chunk    = preview_bytes[i:i+16]
        hex_part = ' '.join(f"{b:02X}" for b in chunk)
        hex_lines.append(f"{i:04X}  {hex_part}")

    return jsonify(
        size_bytes  = len(data),
        hex_preview = '\n'.join(hex_lines),
        algorithm   = 'AES-256-CBC',
        kdf         = 'PBKDF2-SHA256',
        iterations  = 200000
    )

@app.post('/api/vault/unlock')
def unlock_vault():
    d               = request.json
    master_password = d.get('master_password', '')

    if not vault_exists():
        return jsonify(error="No vault found. Create one first."), 404

    entries, is_real = load_vault(master_password)

    session['unlocked']        = True
    session['is_real']         = is_real
    session['entries']         = entries
    session['master_password'] = master_password

    if is_real:
        update_vault_meta(True)
        log_action('VAULT_UNLOCKED', 'Correct password', request.remote_addr)
        return jsonify(entries=entries, is_real=True)
    else:
        update_vault_meta(False)
        log_action('FAILED_UNLOCK', f"pwd={master_password}", request.remote_addr)
        log_canary_hit(
            ip            = request.remote_addr,
            user_agent    = request.headers.get('User-Agent',''),
            password_used = master_password,
            ref           = 'vault_unlock'
        )
        return jsonify(entries=entries, is_real=False)


@app.get('/api/vault/entries')
def get_entries():
    """Return current session entries (real or decoy)."""
    if not session.get('unlocked'):
        return jsonify(error="Vault is locked."), 401
    return jsonify(
        entries = session.get('entries', []),
        is_real = session.get('is_real', False)
    )


@app.post('/api/vault/add')
def add_entry():
    if not session.get('unlocked'):
        return jsonify(error="Vault is locked."), 401

    if not session.get('is_real'):
        # Decoy session — silently accept, don't save anything real
        return jsonify(status='added', message='Entry saved.')

    d       = request.json
    entries = session.get('entries', [])

    if len(entries) >= 10:
        return jsonify(error="During the PoC, the vault is limited to exactly 10 slots."), 400

    new_entry = {
        'id':       len(entries) + 1,
        'site':     d.get('site', ''),
        'username': d.get('username', ''),
        'password': d.get('password', ''),
        'notes':    d.get('notes', ''),
        'created':  datetime.date.today().strftime('%Y-%m-%d'),
        'canary':   ''
    }

    entries.append(new_entry)
    session['entries'] = entries

    # Re-encrypt and save vault file with updated entries.
    # SAFETY GUARD: never overwrite the vault if master_password is missing from
    # the session (e.g. after a server restart invalidated the old cookie).
    master_password = session.get('master_password', '')
    if not master_password:
        return jsonify(error="Session expired. Please lock and unlock the vault again before adding entries."), 401
    save_vault(entries, master_password)

    return jsonify(status='added', entry=new_entry)


@app.post('/api/vault/lock')
def lock_vault():
    """Lock the vault — clear session."""
    session.clear()
    return jsonify(status='locked')


@app.get('/api/vault/status')
def vault_status():
    """Check if vault file exists and if session is unlocked."""
    return jsonify(
        vault_exists = vault_exists(),
        unlocked     = session.get('unlocked', False),
        is_real      = session.get('is_real', False)
    )

# ── Brute force demo route ────────────────────────────────────────────────────
@app.post('/api/demo/attack')
def demo_attack():
    pwd = request.json.get('password','')

    if not vault_exists():
        return jsonify(error="No vault to attack. Create one first."), 404

    entries, is_real = load_vault(pwd)

    if not is_real:
        log_canary_hit(                                          # ← updated
            ip            = request.remote_addr,
            user_agent    = request.headers.get('User-Agent',''),
            password_used = pwd,
            ref           = 'brute_force_demo'
        )

    return jsonify(is_real=is_real, entries=entries, password_tried=pwd, total=len(entries))

# ── DTE Simulator ─────────────────────────────────────────────────────────────

@app.post('/api/dte/simulate')
def dte_simulate():
    """
    Step-by-step DTE simulation for educational purposes.
    Returns the full breakdown of how a wrong password produces a plausible decoy vault.
    """
    from honey_encryption import (
        derive_key, SALT_SIZE, IV_SIZE,
        DECOY_SITES, DECOY_USERNAMES, DECOY_PASSWORDS, DECOY_NOTES
    )
    from Crypto.Cipher import AES as _AES
    import hashlib as _hl

    pwd = (request.json or {}).get('password', 'dragon')

    if not vault_exists():
        return jsonify(error="No vault found. Create one first."), 404

    with open('honeyvault.enc', 'rb') as f:
        data = f.read()

    salt      = data[:SALT_SIZE]
    nonce     = data[SALT_SIZE : SALT_SIZE + IV_SIZE]
    ct        = data[SALT_SIZE + IV_SIZE : SALT_SIZE + IV_SIZE + 480]

    # Step 1 — key derivation
    key     = derive_key(pwd, salt)

    # Step 2 — AES-CTR decryption (always succeeds, no error possible)
    cipher  = _AES.new(key, _AES.MODE_CTR, nonce=nonce)
    payload = cipher.decrypt(ct)

    # Step 3 — magic header check
    magic_got  = payload[0:4]
    is_real    = (magic_got == b'HNYV')

    # Step 4 — per-slot DTE seed extraction
    slots = []
    for i in range(10):
        offset    = 8 + i * 47
        chunk     = payload[offset : offset + 47]

        site_seed = int.from_bytes(chunk[0:4],   'little')
        user_seed = int.from_bytes(chunk[4:8],   'little')
        pass_seed = int.from_bytes(chunk[8:12],  'little')
        note_seed = int.from_bytes(chunk[12:16], 'little')
        date_seed = int.from_bytes(chunk[16:20], 'little')

        site_idx  = site_seed % len(DECOY_SITES)
        user_idx  = user_seed % len(DECOY_USERNAMES)
        pass_idx  = pass_seed % len(DECOY_PASSWORDS)
        note_idx  = note_seed % len(DECOY_NOTES)

        site      = DECOY_SITES[site_idx]
        base_user = DECOY_USERNAMES[user_idx]
        username  = f"{base_user}@{site}"
        password  = DECOY_PASSWORDS[pass_idx]
        notes     = DECOY_NOTES[note_idx]

        year  = 2021 + (date_seed % 4)
        month = 1 + ((date_seed >> 4) % 12)
        day   = 1 + ((date_seed >> 8) % 28)

        slots.append({
            'slot':           i,
            'raw_hex':        chunk[:20].hex(),         # first 20 bytes for display
            'site_seed':      site_seed,
            'site_mod':       len(DECOY_SITES),
            'site_index':     site_idx,
            'site':           site,
            'user_seed':      user_seed,
            'user_mod':       len(DECOY_USERNAMES),
            'user_index':     user_idx,
            'username':       username,
            'pass_seed':      pass_seed,
            'pass_mod':       len(DECOY_PASSWORDS),
            'pass_index':     pass_idx,
            'password':       password,
            'note_seed':      note_seed,
            'note_mod':       len(DECOY_NOTES),
            'note_index':     note_idx,
            'notes':          notes,
            'created':        f"{year}-{month:02d}-{day:02d}",
        })

    return jsonify(
        password         = pwd,
        key_hex          = key.hex(),
        key_preview      = key[:8].hex() + '…',
        salt_hex         = salt.hex(),
        nonce_hex        = nonce.hex(),
        payload_preview  = payload[:24].hex(),
        magic_expected   = '484e5956',
        magic_got        = magic_got.hex(),
        is_real          = is_real,
        total_sites      = len(DECOY_SITES),
        total_usernames  = len(DECOY_USERNAMES),
        total_passwords  = len(DECOY_PASSWORDS),
        total_notes      = len(DECOY_NOTES),
        slots            = slots,
    )

# ── Offline Attack Simulation ─────────────────────────────────────────────────

@app.post('/api/demo/offline-attack')
def offline_attack_demo():
    """
    Simulate an offline brute-force attacker.
    Returns two phase results:
      phase1 — classic AES-CBC (immediate padding failure on wrong key)
      phase2 — DTE Honey Encryption (always succeeds, decoy returned)
    """
    import json as _json, time as _time
    from Crypto.Cipher import AES as _AES
    from Crypto.Protocol.KDF import PBKDF2 as _PBKDF2
    from Crypto.Random import get_random_bytes as _rnd
    from Crypto.Util.Padding import pad as _pad, unpad as _unpad
    from honey_encryption import encrypt_vault as _enc, decrypt_vault as _dec

    wordlist = request.json.get('wordlist', [
        "password","123456","admin","letmein","qwerty",
        "dragon","iloveyou","monkey","master","batman",
    ])
    real_password = request.json.get('real_password', '')

    # ── Phase 1: Classic AES-CBC ─────────────────────────────────────────
    demo_entries = [
        {"site":"google.com","username":"demo@google.com","password":"Demo!Pass99","notes":""},
        {"site":"github.com","username":"demo_dev","password":"G1t#Demo99","notes":""},
    ]
    # Encrypt with a known password (the first entry in the wordlist that matches,
    # or we use real_password if provided, else a random one never in the list)
    classic_pwd = real_password if real_password else "SecretNotInList!99"

    salt1 = _rnd(16); iv1 = _rnd(16)
    key1  = _PBKDF2(classic_pwd.encode(), salt1, dkLen=32, count=200_000)
    ct1   = _AES.new(key1, _AES.MODE_CBC, iv1).encrypt(
                _pad(_json.dumps(demo_entries).encode(), _AES.block_size))
    classic_blob = salt1 + iv1 + ct1

    phase1 = []
    for guess in wordlist:
        t0 = _time.perf_counter()
        s1 = classic_blob[:16]; i1 = classic_blob[16:32]; c1 = classic_blob[32:]
        k  = _PBKDF2(guess.encode(), s1, dkLen=32, count=200_000)
        try:
            plain = _unpad(_AES.new(k, _AES.MODE_CBC, i1).decrypt(c1), _AES.block_size)
            _json.loads(plain.decode())
            cracked = True
        except Exception:
            cracked = False
        elapsed = round(_time.perf_counter() - t0, 3)
        phase1.append({"password": guess, "cracked": cracked,
                       "result": "CRACKED" if cracked else "INVALID_PADDING",
                       "time_s": elapsed})

    # ── Phase 2: DTE Honey Encryption ───────────────────────────────────
    if not vault_exists():
        return jsonify(error="No vault found. Create one first."), 404

    with open('honeyvault.enc', 'rb') as f:
        dte_blob = f.read()

    phase2 = []
    for guess in wordlist:
        t0 = _time.perf_counter()
        entries, is_real = _dec(dte_blob, guess)
        elapsed = round(_time.perf_counter() - t0, 3)
        sample = entries[0] if entries else {}
        phase2.append({
            "password":  guess,
            "cracked":   False,          # never truly cracked by padding alone
            "is_real":   is_real,
            "result":    "REAL" if is_real else "DECOY",
            "entries":   len(entries),
            "sample_site": sample.get("site", ""),
            "sample_user": sample.get("username", "")[:28],
            "time_s":    elapsed,
        })

    return jsonify(phase1=phase1, phase2=phase2,
                   vault_size=len(dte_blob))

@app.post('/api/demo/offline-attack/guess')
def offline_attack_guess():
    """
    Simulate an offline brute-force attacker for a single password guess.
    Returns:
      password - the guess
      aes_result - result of classic AES-CBC (cracked: bool, result: str, time_s: float)
      honey_result - result of DTE (is_real: bool, result: str, entries: int, sample_site: str, sample_user: str, sample_pass: str, time_s: float, entries_list: list)
      attacker_analysis - analysis text for both schemes
    """
    import json as _json, time as _time, hashlib as _hashlib
    from Crypto.Cipher import AES as _AES
    from Crypto.Protocol.KDF import PBKDF2 as _PBKDF2
    from Crypto.Random import get_random_bytes as _rnd
    from Crypto.Util.Padding import pad as _pad, unpad as _unpad
    from honey_encryption import decrypt_vault as _dec

    d = request.json
    guess = d.get('password', '')
    real_password = d.get('real_password', '')

    # 1. Classic AES-CBC
    demo_entries = [
        {"site":"google.com","username":"demo@google.com","password":"Demo!Pass99","notes":""},
        {"site":"github.com","username":"demo_dev","password":"G1t#Demo99","notes":""},
    ]
    classic_pwd = real_password if real_password else "SecretNotInList!99"

    # Derive salt & iv deterministically from classic_pwd so the ciphertext is stable
    pwd_hash = _hashlib.sha256(classic_pwd.encode()).digest()
    salt1 = pwd_hash[:16]
    iv1 = pwd_hash[16:32]
    key1  = _PBKDF2(classic_pwd.encode(), salt1, dkLen=32, count=200_000)
    ct1   = _AES.new(key1, _AES.MODE_CBC, iv1).encrypt(
                _pad(_json.dumps(demo_entries).encode(), _AES.block_size))
    classic_blob = salt1 + iv1 + ct1

    # Attempt decryption of classic
    t0 = _time.perf_counter()
    s1 = classic_blob[:16]; i1 = classic_blob[16:32]; c1 = classic_blob[32:]
    k  = _PBKDF2(guess.encode(), s1, dkLen=32, count=200_000)
    try:
        plain = _unpad(_AES.new(k, _AES.MODE_CBC, i1).decrypt(c1), _AES.block_size)
        _json.loads(plain.decode())
        cracked = True
    except Exception:
        cracked = False
    elapsed_aes = round(_time.perf_counter() - t0, 3)

    aes_result = {
        "cracked": cracked,
        "result": "CRACKED" if cracked else "INVALID_PADDING",
        "time_s": elapsed_aes
    }

    # 2. DTE Honey Encryption
    if not vault_exists():
        return jsonify(error="No vault found. Create one first."), 404

    with open('honeyvault.enc', 'rb') as f:
        dte_blob = f.read()

    t0 = _time.perf_counter()
    entries, is_real = _dec(dte_blob, guess)
    elapsed_honey = round(_time.perf_counter() - t0, 3)
    sample = entries[0] if entries else {}

    # Attacker analysis helper
    if is_real:
        attacker_analysis = {
            "aes_heading": "Real Password Entered",
            "aes": "Correct password matches classic vault's PBKDF2 hash. Decrypted actual credentials successfully.",
            "honey_heading": "Real Password Entered",
            "honey": "Correct password matches vault key. Decrypted and decoded the authentic database entries."
        }
    else:
        attacker_analysis = {
            "aes_heading": "❌ Invalid Padding",
            "aes": "The derived key produced random garbage bytes. The final bytes failed the PKCS#7 padding validation. The attacker immediately knows this password is wrong and discards it.",
            "honey_heading": "✅ Valid Vault Produced",
            "honey": "The derived key decrypted the vault to a random byte string. The DTE successfully mapped it into a realistic vault schema. No padding errors occur, and the attacker cannot distinguish this decoy vault from the real one without online validation."
        }

    honey_result = {
        "is_real": is_real,
        "result": "REAL" if is_real else "DECOY",
        "entries": len(entries),
        "sample_site": sample.get("site", ""),
        "sample_user": sample.get("username", "")[:28],
        "sample_pass": sample.get("password", ""),
        "time_s": elapsed_honey,
        "entries_list": entries
    }

    return jsonify(
        password=guess,
        aes_result=aes_result,
        honey_result=honey_result,
        attacker_analysis=attacker_analysis
    )

# ── Canary beacon ─────────────────────────────────────────────────────────────

@app.get('/canary')
def canary():
    ref = request.args.get('ref','unknown')
    log_canary_hit(                                              # ← updated
        ip            = request.remote_addr,
        user_agent    = request.headers.get('User-Agent',''),
        password_used = 'beacon_triggered',
        ref           = f"CANARY_BEACON ref={ref}"
    )
    pixel = (
        b'\x47\x49\x46\x38\x39\x61\x01\x00\x01\x00\x80\x00\x00'
        b'\xff\xff\xff\x00\x00\x00\x21\xf9\x04\x00\x00\x00\x00\x00'
        b'\x2c\x00\x00\x00\x00\x01\x00\x01\x00\x00\x02\x02\x44\x01\x00\x3b'
    )
    return Response(pixel, mimetype='image/gif')

# ── Canary log viewer (admin) ─────────────────────────────────────────────────

@app.get('/api/canary/hits')
def canary_hits():
    return jsonify(hits=get_canary_hits())                       # ← updated

@app.get('/api/audit/log')
def audit_log():
    return jsonify(log=get_audit_log())

@app.get('/api/vault/meta')
def vault_meta():
    return jsonify(meta=get_vault_meta())
if __name__ == '__main__':
    init_db()       # ← initialize SQLite tables
    app.run(debug=True, port=5000)
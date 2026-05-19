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
app.secret_key = os.urandom(24)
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

    if is_real:
        update_vault_meta(True)
        session['failed_unlock_attempts'] = 0
        session['unlocked']        = True
        session['is_real']         = True
        session['entries']         = entries
        session['master_password'] = master_password
        log_action('VAULT_UNLOCKED', 'Correct password', request.remote_addr)
        return jsonify(entries=entries, is_real=True)

    # Wrong password path
    failed_attempts = session.get('failed_unlock_attempts', 0) + 1
    session['failed_unlock_attempts'] = failed_attempts
    update_vault_meta(False)
    log_action('FAILED_UNLOCK', f"pwd={master_password}", request.remote_addr)

    if failed_attempts <= WRONG_PASSWORD_THRESHOLD:
        return jsonify(error="Incorrect password."), 401

    # After threshold, show the decoy vault and log the honey hit
    session['unlocked']        = True
    session['is_real']         = False
    session['entries']         = entries
    session['master_password'] = master_password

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

    # ← Re-encrypt and save vault file with updated entries
    master_password = session.get('master_password', '')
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
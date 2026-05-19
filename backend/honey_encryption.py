"""
honey_encryption.py
Core AES-256 + Honey Encryption logic for HoneyVault.

Encrypt:  master_password → PBKDF2 key → AES-CBC(real vault JSON)
Decrypt:  any password →
            correct  → real vault entries
            wrong    → DTE generates realistic fake entries
"""

import json, hashlib, random
from Crypto.Cipher import AES
from Crypto.Protocol.KDF import PBKDF2
from Crypto.Random import get_random_bytes
from Crypto.Util.Padding import pad, unpad
from faker import Faker

fake = Faker()

SALT_SIZE = 16
KEY_SIZE  = 32   # AES-256
IV_SIZE   = 16

# ── Key derivation ────────────────────────────────────────────────────────────

def derive_key(password: str, salt: bytes) -> bytes:
    """PBKDF2-SHA256 with 200,000 iterations (OWASP 2023 recommendation)."""
    return PBKDF2(password.encode(), salt, dkLen=KEY_SIZE, count=200_000)

# ── DTE — Distribution Transforming Encoder ───────────────────────────────────

# Real-world password patterns per site category
# Format: (min_len, max_len, use_symbols, use_digits)
SITE_PATTERNS = {
    'email':   ('gmail.com','yahoo.com','outlook.com','hotmail.com','protonmail.com'),
    'social':  ('facebook.com','instagram.com','twitter.com','linkedin.com','reddit.com'),
    'banking': ('hdfcbank.com','sbi.co.in','icicibank.com','axisbank.com','kotak.com'),
    'work':    ('github.com','gitlab.com','jira.atlassian.com','slack.com','notion.so'),
    'shopping':('amazon.in','flipkart.com','myntra.com','swiggy.com','zomato.com'),
}

def _generate_fake_password(seed: int, site: str) -> str:
    """
    Generate a realistic password that matches the typical
    password policy for that category of site.
    Uses seed so same wrong password always gives same fake vault.
    """
    random.seed(seed)
    length = random.randint(10, 18)
    chars  = 'abcdefghijklmnopqrstuvwxyz'
    upper  = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
    digits = '0123456789'
    syms   = '!@#$%^&*'

    # Build password that satisfies most site policies
    pwd = [
        random.choice(upper),
        random.choice(digits),
        random.choice(syms),
    ]
    all_chars = chars + upper + digits + syms
    pwd += [random.choice(all_chars) for _ in range(length - 3)]
    random.shuffle(pwd)
    return ''.join(pwd)

def generate_decoy_vault(seed_int: int, count: int = 10) -> list:
    """
    Generate a complete realistic-looking fake vault.
    Deterministic — same seed always produces same fake vault.
    This is the DTE decode function.
    """
    Faker.seed(seed_int)
    random.seed(seed_int)

    entries = []
    all_sites = [s for sites in SITE_PATTERNS.values() for s in sites]

    for i in range(count):
        site     = random.choice(all_sites)
        username = fake.email() if random.random() > 0.3 else fake.user_name()
        password = _generate_fake_password(seed_int + i, site)
        entries.append({
            'id':       i + 1,
            'site':     site,
            'username': username,
            'password': password,
            'notes':    random.choice(['', '', '', 'Personal account', 'Work login']),
            'created':  fake.date_between(start_date='-3y', end_date='-1m').strftime('%Y-%m-%d'),
            # Canary URL embedded in one decoy entry
            'canary':   f"http://localhost:5000/canary?ref={seed_int + i}&src=vault" if i == 0 else ''
        })
    return entries

# ── Encrypt / Decrypt ─────────────────────────────────────────────────────────

def encrypt_vault(entries: list, master_password: str) -> bytes:
    """
    Encrypts the real vault entries with AES-256-CBC.
    Layout: [16B salt][16B IV][ciphertext]
    """
    salt = get_random_bytes(SALT_SIZE)
    iv   = get_random_bytes(IV_SIZE)
    key  = derive_key(master_password, salt)

    cipher     = AES.new(key, AES.MODE_CBC, iv)
    ciphertext = cipher.encrypt(pad(
        json.dumps(entries).encode('utf-8'),
        AES.block_size
    ))
    return salt + iv + ciphertext


def decrypt_vault(data: bytes, master_password: str) -> tuple:
    """
    Returns (entries, is_real).

    Correct password → real entries, True
    Wrong password   → deterministic decoy entries, False
                       (never raises an exception — this is the key property)
    """
    salt       = data[:SALT_SIZE]
    iv         = data[SALT_SIZE : SALT_SIZE + IV_SIZE]
    ciphertext = data[SALT_SIZE + IV_SIZE:]
    key        = derive_key(master_password, salt)

    try:
        cipher  = AES.new(key, AES.MODE_CBC, iv)
        plain   = unpad(cipher.decrypt(ciphertext), AES.block_size)
        entries = json.loads(plain.decode('utf-8'))
        return entries, True                       # ✅ real vault

    except Exception:
        # Wrong password — generate deterministic decoy
        seed = int(hashlib.md5(master_password.encode()).hexdigest(), 16) % (2 ** 31)
        return generate_decoy_vault(seed), False   # 🎭 fake vault
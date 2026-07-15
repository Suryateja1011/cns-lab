"""Diagnostic script to check if the vault was created with the expected password."""
from vault import vault_exists
from honey_encryption import derive_key, SALT_SIZE, IV_SIZE
from Crypto.Cipher import AES

if not vault_exists():
    print("NO VAULT FILE EXISTS")
else:
    with open('honeyvault.enc', 'rb') as f:
        data = f.read()

    print("Vault size:", len(data), "bytes (expected: 504)")
    print("First 4 bytes (raw):", data[:4])

    salt  = data[:SALT_SIZE]
    nonce = data[SALT_SIZE : SALT_SIZE + IV_SIZE]
    ct    = data[SALT_SIZE + IV_SIZE : SALT_SIZE + IV_SIZE + 480]

    test_passwords = [
        'MasterPassword123!',
        'CorrectHorse@99',
        'password',
        'admin',
        'test',
    ]

    for pwd in test_passwords:
        key    = derive_key(pwd, salt)
        cipher = AES.new(key, AES.MODE_CTR, nonce=nonce)
        payload = cipher.decrypt(ct)
        magic = payload[0:4]
        is_real = (magic == b'HNYV')
        print(f"  pwd={repr(pwd):30s}  magic={magic!r}  is_real={is_real}")

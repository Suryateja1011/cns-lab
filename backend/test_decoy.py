"""Check what a decoy vault looks like for several wrong passwords."""
from honey_encryption import decrypt_vault

with open('honeyvault.enc', 'rb') as f:
    data = f.read()

for pwd in ['dragon', 'password', 'admin123']:
    entries, is_real = decrypt_vault(data, pwd)
    print(f"\n=== Password: {repr(pwd)} | is_real={is_real} ===")
    for e in entries[:5]:
        print(f"  {e['site']:30s}  {e['username']:40s}  {e['password']:20s}  [{e['notes']}]  {e['created']}")

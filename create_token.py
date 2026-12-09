import hashlib
import os
import secrets
import psycopg2

DATABASE_URL = os.environ.get("DATABASE_URL")
if not DATABASE_URL:
    raise RuntimeError("Set DATABASE_URL before running create_token.py")

conn = psycopg2.connect(DATABASE_URL)
cur = conn.cursor()

token = os.environ.get("MLOPS_BOOTSTRAP_KEY") or f"mlops_live_{secrets.token_urlsafe(24)}"
key_hash = hashlib.sha256(token.encode()).hexdigest()

cur.execute(
    "INSERT INTO api_keys (id, name, key_hash, role, approval_status) VALUES (%s, %s, %s, %s, %s) ON CONFLICT DO NOTHING",
    (f"key_{secrets.token_hex(6)}", os.environ.get("MLOPS_ADMIN_EMAIL", "admin@mlopsde.me"), key_hash, "admin", "approved"),
)
conn.commit()
print("Issued key (save once):", token)

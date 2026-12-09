import os
import requests

API_URL = os.environ.get("MLOPS_API_URL", "http://localhost:8000/v1").rstrip("/")
email = os.environ.get("MLOPS_EMAIL", "")
password = os.environ.get("MLOPS_PASSWORD", "")
if not email or not password:
    raise RuntimeError("Set MLOPS_EMAIL and MLOPS_PASSWORD environment variables.")

res = requests.post(f"{API_URL}/auth/login", json={"email": email, "password": password}, timeout=10)
if res.status_code == 200:
    print("Login succeeded.")
else:
    print("Login failed:", res.status_code, res.text)

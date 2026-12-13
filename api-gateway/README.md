# API Gateway

This FastAPI application is the only backend service exposed to the browser.
It forwards Auth + User, Tuition, Payment, Account, Transaction, Notification,
and OTP API paths to their corresponding services. Internal service endpoints
are deliberately not exposed through it.

Run locally from this directory after starting the seven services:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
$env:AUTH_SERVICE_URL = "http://127.0.0.1:8001"
$env:TUITION_SERVICE_URL = "http://127.0.0.1:8002"
$env:PAYMENT_SERVICE_URL = "http://127.0.0.1:8003"
$env:ACCOUNT_SERVICE_URL = "http://127.0.0.1:8004"
$env:TRANSACTION_SERVICE_URL = "http://127.0.0.1:8005"
$env:NOTIFICATION_SERVICE_URL = "http://127.0.0.1:8006"
$env:OTP_SERVICE_URL = "http://127.0.0.1:8007"
uvicorn main:app --app-dir app --host 127.0.0.1 --port 8000
```

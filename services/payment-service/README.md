# Payment Service

Owns payment records and logs in `PAYMENT_DB_NAME`. It orchestrates OTP
consumption, tuition reservation/finalization, Account debits, Transaction
recording, and payment-success notifications through internal HTTP APIs.

This service does not own account balances, transaction history, OTP state, or
email delivery. It processes payments internally and does not redirect to an
external payment provider.

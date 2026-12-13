# Tuition Service

Owns tuition fees, fee status, and payment reservations. Its database is
selected by `TUITION_DB_NAME`. It calls Auth Service for student lookups and
exposes payment reservation endpoints only for authenticated internal service
requests.

The service uses the Python packages in this directory's `requirements.txt`
and the code under `app/`. Docker builds only this service's application into
its container image.

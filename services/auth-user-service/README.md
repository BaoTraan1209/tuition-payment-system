# Auth + User Service

Owns student accounts, profiles, authentication, and JWT creation. Its database
is selected by `AUTH_DB_NAME`. Only the API Gateway exposes public Auth routes;
the internal user lookup routes require `INTERNAL_SERVICE_TOKEN`.

The service uses the Python packages in this directory's `requirements.txt`
and the code under `app/`. Docker builds only this service's application into
its container image.

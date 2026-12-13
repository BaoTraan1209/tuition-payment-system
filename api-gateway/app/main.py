import os
import time
from contextlib import asynccontextmanager

import httpx
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response


SERVICE_ROUTES = (
    (
        ("/api/auth", "/api/user", "/api/users"),
        "AUTH_SERVICE_URL",
        "http://127.0.0.1:8001",
    ),
    (("/api/tuition-fees", "/tuitions"), "TUITION_SERVICE_URL", "http://127.0.0.1:8002"),
    (("/api/payment/otp",), "OTP_SERVICE_URL", "http://127.0.0.1:8007"),
    (
        ("/api/payment", "/api/payments"),
        "PAYMENT_SERVICE_URL",
        "http://127.0.0.1:8003",
    ),
    (("/api/accounts", "/accounts"), "ACCOUNT_SERVICE_URL", "http://127.0.0.1:8004"),
    (
        ("/api/transactions", "/transactions"),
        "TRANSACTION_SERVICE_URL",
        "http://127.0.0.1:8005",
    ),
    (("/api/notifications",), "NOTIFICATION_SERVICE_URL", "http://127.0.0.1:8006"),
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    async with httpx.AsyncClient(timeout=15.0) as client:
        app.state.http_client = client
        yield


app = FastAPI(title="iBanking API Gateway", lifespan=lifespan)


@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException):
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "code": exc.status_code,
            "success": False,
            "data": {},
            "msg": exc.detail,
            "time": int(time.time()),
        },
        headers=exc.headers,
    )


app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


def _service_base_url(path: str) -> str:
    if path.startswith("/internal/"):
        raise HTTPException(status_code=404, detail="Not found")
    for prefixes, env_name, default_url in SERVICE_ROUTES:
        if any(path == prefix or path.startswith(f"{prefix}/") for prefix in prefixes):
            return os.getenv(env_name, default_url).rstrip("/")
    raise HTTPException(status_code=404, detail="API route not found")


@app.get("/health", tags=["Health"])
def health_check():
    return {"success": True, "service": "api-gateway"}


@app.api_route(
    "/{path:path}",
    methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
)
async def proxy_request(path: str, request: Request):
    base_url = _service_base_url(f"/{path}")
    url = f"{base_url}/{path}"
    if request.url.query:
        url = f"{url}?{request.url.query}"

    excluded_headers = {
        "connection",
        "content-encoding",
        "content-length",
        "host",
        "transfer-encoding",
    }
    headers = {
        name: value
        for name, value in request.headers.items()
        if name.lower() not in excluded_headers
    }

    try:
        upstream = await request.app.state.http_client.request(
            request.method,
            url,
            content=await request.body(),
            headers=headers,
        )
    except httpx.RequestError as exc:
        raise HTTPException(
            status_code=503,
            detail="Backend service is unavailable",
        ) from exc

    response_headers = {
        name: value
        for name, value in upstream.headers.items()
        if name.lower() not in excluded_headers
    }
    return Response(
        content=upstream.content,
        status_code=upstream.status_code,
        headers=response_headers,
    )

import os
import uuid

import httpx
from fastapi import HTTPException


def _headers() -> dict[str, str]:
    token = os.getenv("INTERNAL_SERVICE_TOKEN")
    if not token:
        raise RuntimeError("INTERNAL_SERVICE_TOKEN is not configured")
    return {"X-Internal-Service-Token": token}


def _request_json(method: str, url: str, payload: dict | None = None) -> dict:
    try:
        response = httpx.request(
            method,
            url,
            json=payload,
            headers=_headers(),
            timeout=5.0,
        )
        response.raise_for_status()
    except httpx.HTTPStatusError as exc:
        try:
            detail = exc.response.json().get("detail", "Internal service request failed")
        except ValueError:
            detail = "Internal service request failed"
        raise HTTPException(status_code=exc.response.status_code, detail=detail) from exc
    except httpx.RequestError as exc:
        raise HTTPException(
            status_code=503,
            detail="Required internal service is unavailable",
        ) from exc
    return response.json()


def get_user(user_id: str) -> dict:
    base_url = os.getenv("AUTH_SERVICE_URL", "http://127.0.0.1:8001")
    return _request_json("GET", f"{base_url}/internal/users/{user_id}")


def get_tuition_fee(tuition_fee_id: int) -> dict:
    base_url = os.getenv("TUITION_SERVICE_URL", "http://127.0.0.1:8002")
    return _request_json(
        "GET",
        f"{base_url}/internal/tuition-fees/{tuition_fee_id}",
    )


def notify_otp(user_id: str, otp: str, expires_in: int) -> dict:
    base_url = os.getenv("NOTIFICATION_SERVICE_URL", "http://127.0.0.1:8006")
    return _request_json(
        "POST",
        f"{base_url}/internal/notifications/otp",
        {
            "message_id": f"otp:{uuid.uuid4()}",
            "user_id": user_id,
            "otp": otp,
            "expires_in": expires_in,
        },
    )

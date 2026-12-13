import os

import httpx
from fastapi import HTTPException


def get_user(user_id: str) -> dict:
    token = os.getenv("INTERNAL_SERVICE_TOKEN")
    if not token:
        raise RuntimeError("INTERNAL_SERVICE_TOKEN is not configured")

    base_url = os.getenv("AUTH_SERVICE_URL", "http://127.0.0.1:8001")
    try:
        response = httpx.get(
            f"{base_url}/internal/users/{user_id}",
            headers={"X-Internal-Service-Token": token},
            timeout=5.0,
        )
        response.raise_for_status()
    except httpx.HTTPStatusError as exc:
        try:
            detail = exc.response.json().get("detail", "User lookup failed")
        except ValueError:
            detail = "User lookup failed"
        raise HTTPException(status_code=exc.response.status_code, detail=detail) from exc
    except httpx.RequestError as exc:
        raise HTTPException(
            status_code=503,
            detail="Auth service is unavailable",
        ) from exc

    return response.json()

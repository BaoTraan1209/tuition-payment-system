import os

import httpx
from fastapi import HTTPException


def _internal_headers() -> dict[str, str]:
    token = os.getenv("INTERNAL_SERVICE_TOKEN")
    if not token:
        raise RuntimeError("INTERNAL_SERVICE_TOKEN is not configured")
    return {"X-Internal-Service-Token": token}


def _get_internal_json(url: str, *, params: dict | None = None) -> dict:
    try:
        response = httpx.get(
            url,
            params=params,
            headers=_internal_headers(),
            timeout=5.0,
        )
        response.raise_for_status()
    except httpx.HTTPStatusError as exc:
        detail = exc.response.json().get("detail", "Internal service request failed")
        raise HTTPException(
            status_code=exc.response.status_code,
            detail=detail,
        ) from exc
    except httpx.RequestError as exc:
        raise HTTPException(
            status_code=503,
            detail="Required internal service is unavailable",
        ) from exc

    return response.json()


def _post_internal_json(url: str, payload: dict) -> dict:
    try:
        response = httpx.post(
            url,
            json=payload,
            headers=_internal_headers(),
            timeout=5.0,
        )
        response.raise_for_status()
    except httpx.HTTPStatusError as exc:
        detail = exc.response.json().get("detail", "Internal service request failed")
        raise HTTPException(
            status_code=exc.response.status_code,
            detail=detail,
        ) from exc
    except httpx.RequestError as exc:
        raise HTTPException(
            status_code=503,
            detail="Required internal service is unavailable",
        ) from exc

    return response.json()


def get_user(user_id: str) -> dict:
    base_url = os.getenv("AUTH_SERVICE_URL", "http://127.0.0.1:8001")
    return _get_internal_json(f"{base_url}/internal/users/{user_id}")


def get_user_by_mssv(mssv: str) -> dict:
    base_url = os.getenv("AUTH_SERVICE_URL", "http://127.0.0.1:8001")
    return _get_internal_json(
        f"{base_url}/internal/users/by-mssv/{mssv}",
    )


def get_users_by_ids(user_ids: list[str]) -> list[dict]:
    base_url = os.getenv("AUTH_SERVICE_URL", "http://127.0.0.1:8001")
    return _get_internal_json(
        f"{base_url}/internal/users",
        params={"ids": ",".join(user_ids)},
    )["users"]


def get_tuition_fee(tuition_fee_id: int) -> dict:
    base_url = os.getenv("TUITION_SERVICE_URL", "http://127.0.0.1:8002")
    return _get_internal_json(
        f"{base_url}/internal/tuition-fees/{tuition_fee_id}",
    )


def mark_tuition_fee_paid(
    tuition_fee_id: int,
    user_id: str,
    order_id: str,
) -> dict:
    base_url = os.getenv("TUITION_SERVICE_URL", "http://127.0.0.1:8002")
    return _post_internal_json(
        f"{base_url}/internal/tuition-fees/{tuition_fee_id}/paid",
        {"user_id": user_id, "order_id": order_id},
    )


def reserve_tuition_fee(
    tuition_fee_id: int,
    user_id: str,
    order_id: str,
) -> dict:
    base_url = os.getenv("TUITION_SERVICE_URL", "http://127.0.0.1:8002")
    return _post_internal_json(
        f"{base_url}/internal/tuition-fees/{tuition_fee_id}/reserve",
        {"user_id": user_id, "order_id": order_id},
    )


def release_tuition_fee(
    tuition_fee_id: int,
    user_id: str,
    order_id: str,
) -> dict:
    base_url = os.getenv("TUITION_SERVICE_URL", "http://127.0.0.1:8002")
    return _post_internal_json(
        f"{base_url}/internal/tuition-fees/{tuition_fee_id}/release",
        {"user_id": user_id, "order_id": order_id},
    )

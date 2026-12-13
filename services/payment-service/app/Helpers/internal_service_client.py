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


def consume_payment_otp(
    user_id: str,
    tuition_fee_id: int,
    otp: str,
    order_id: str,
) -> dict:
    base_url = os.getenv("OTP_SERVICE_URL", "http://127.0.0.1:8007")
    return _post_internal_json(
        f"{base_url}/internal/otp/consume",
        {
            "user_id": user_id,
            "tuition_fee_id": tuition_fee_id,
            "otp": otp,
            "order_id": order_id,
        },
    )


def debit_account(
    user_id: str,
    order_id: str,
    amount: int,
) -> dict:
    base_url = os.getenv("ACCOUNT_SERVICE_URL", "http://127.0.0.1:8004")
    return _post_internal_json(
        f"{base_url}/internal/accounts/debit",
        {
            "user_id": user_id,
            "order_id": order_id,
            "amount": amount,
        },
    )


def record_transaction(payload: dict) -> dict:
    base_url = os.getenv("TRANSACTION_SERVICE_URL", "http://127.0.0.1:8005")
    return _post_internal_json(
        f"{base_url}/internal/transactions",
        payload,
    )


def send_payment_notification(payload: dict) -> dict:
    base_url = os.getenv("NOTIFICATION_SERVICE_URL", "http://127.0.0.1:8006")
    return _post_internal_json(
        f"{base_url}/internal/notifications/payment-success",
        payload,
    )

import logging
import os
import secrets

from fastapi import APIRouter, Depends, Header, HTTPException, Query
from pydantic import BaseModel, Field

from Helpers.internal_service_client import get_tuition_fee, get_user
from Helpers.response_helper import send_success_response
from Security.auth_dependency import get_current_user
from Services.otp_service import OTPService

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/payment/otp", tags=["Payment OTP"])
internal_router = APIRouter(prefix="/internal/otp", tags=["Internal OTP"])
otp_service = OTPService()


class VerifyOTPRequest(BaseModel):
    tuition_fee_id: int = Field(gt=0)
    otp: str = Field(pattern=r"^\d{6}$")


class ConsumeOTPRequest(VerifyOTPRequest):
    user_id: str
    order_id: str = Field(min_length=1, max_length=100)


def verify_internal_token(
    token: str | None = Header(default=None, alias="X-Internal-Service-Token"),
) -> None:
    expected = os.getenv("INTERNAL_SERVICE_TOKEN")
    if not expected or not token or not secrets.compare_digest(token, expected):
        raise HTTPException(status_code=401, detail="Invalid internal service token")


@router.post("/send")
def send_payment_otp(
    tuition_fee_id: int = Query(gt=0),
    current_user=Depends(get_current_user),
):
    fee = get_tuition_fee(tuition_fee_id)
    if str(fee["user_id"]) != str(current_user.id):
        raise HTTPException(status_code=404, detail="Tuition fee not found.")
    if fee["status"] not in ("UNPAID", "PROCESSING"):
        raise HTTPException(status_code=409, detail="Tuition fee is not payable.")

    user = get_user(str(current_user.id))
    if not user.get("email"):
        raise HTTPException(status_code=400, detail="User email not found.")

    try:
        result = otp_service.send_otp(str(current_user.id), tuition_fee_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("Error while sending payment OTP")
        raise HTTPException(
            status_code=502,
            detail="Failed to send OTP notification",
        ) from exc

    return send_success_response(
        data={"expires_in": result["expires_in"]},
        msg=result["msg"],
    )


@router.post("/verify")
def verify_payment_otp(
    request: VerifyOTPRequest,
    current_user=Depends(get_current_user),
):
    try:
        result = otp_service.verify_otp(
            str(current_user.id),
            request.tuition_fee_id,
            request.otp,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return send_success_response(
        data={"verified": result["verified"]},
        msg=result["msg"],
    )


@internal_router.post("/consume", dependencies=[Depends(verify_internal_token)])
def consume_payment_otp(request: ConsumeOTPRequest):
    try:
        otp_service.consume_otp(
            request.user_id,
            request.tuition_fee_id,
            request.otp,
            request.order_id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"consumed": True}

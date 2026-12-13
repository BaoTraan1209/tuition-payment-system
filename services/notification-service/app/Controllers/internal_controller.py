import os
import secrets

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from config.db import get_db
from Helpers.email_helper import send_otp_email, send_payment_success_email
from Helpers.internal_service_client import get_user
from Models.notification import Notification

router = APIRouter(
    prefix="/internal/notifications",
    tags=["Internal notifications"],
)


def verify_internal_token(
    token: str | None = Header(default=None, alias="X-Internal-Service-Token"),
) -> None:
    expected = os.getenv("INTERNAL_SERVICE_TOKEN")
    if not expected or not token or not secrets.compare_digest(token, expected):
        raise HTTPException(status_code=401, detail="Invalid internal service token")


class OTPNotificationRequest(BaseModel):
    message_id: str = Field(min_length=1, max_length=160)
    user_id: str
    otp: str = Field(pattern=r"^\d{6}$")
    expires_in: int = Field(gt=0)


class PaymentNotificationRequest(BaseModel):
    message_id: str = Field(min_length=1, max_length=160)
    user_id: str
    payment_id: int = Field(gt=0)
    order_id: str = Field(min_length=1, max_length=100)
    tuition_fee_id: int = Field(gt=0)
    amount: int = Field(gt=0)
    paid_at: str


def _notification_record(
    db: Session,
    *,
    message_id: str,
    user_id: str,
    event_type: str,
    recipient: str,
) -> Notification:
    record = (
        db.query(Notification)
        .filter(Notification.message_id == message_id)
        .first()
    )
    if record:
        if record.user_id != user_id or record.event_type != event_type:
            raise HTTPException(
                status_code=409,
                detail="Notification id is already used for a different event",
            )
        if record.status == "SENT":
            return record
        record.recipient = recipient
        record.status = "PENDING"
    else:
        record = Notification(
            message_id=message_id,
            user_id=user_id,
            event_type=event_type,
            recipient=recipient,
            status="PENDING",
        )
        db.add(record)
    db.commit()
    db.refresh(record)
    return record


def _send(
    db: Session,
    *,
    message_id: str,
    user_id: str,
    event_type: str,
    send_message,
) -> dict:
    user = get_user(user_id)
    recipient = user.get("email")
    if not recipient:
        raise HTTPException(status_code=400, detail="User email not found")

    record = _notification_record(
        db,
        message_id=message_id,
        user_id=user_id,
        event_type=event_type,
        recipient=recipient,
    )
    if record.status == "SENT":
        return {"id": record.id, "status": record.status}

    if not send_message(recipient, user):
        record.status = "FAILED"
        db.commit()
        raise HTTPException(status_code=502, detail="Notification delivery failed")

    record.status = "SENT"
    db.commit()
    return {"id": record.id, "status": record.status}


@router.post("/otp", dependencies=[Depends(verify_internal_token)])
def send_otp_notification(
    data: OTPNotificationRequest,
    db: Session = Depends(get_db),
):
    minutes = max(1, (data.expires_in + 59) // 60)
    return _send(
        db,
        message_id=data.message_id,
        user_id=data.user_id,
        event_type="OTP",
        send_message=lambda email, _: send_otp_email(
            email,
            data.otp,
            expire_minutes=minutes,
        ),
    )


@router.post("/payment-success", dependencies=[Depends(verify_internal_token)])
def send_payment_notification(
    data: PaymentNotificationRequest,
    db: Session = Depends(get_db),
):
    return _send(
        db,
        message_id=data.message_id,
        user_id=data.user_id,
        event_type="PAYMENT_SUCCESS",
        send_message=lambda email, user: send_payment_success_email(
            to_email=email,
            fullname=user.get("fullname", "Student"),
            payment_id=data.payment_id,
            order_id=data.order_id,
            tuition_fee_id=data.tuition_fee_id,
            amount=data.amount,
            transaction_no=data.order_id,
            paid_at=data.paid_at,
        ),
    )

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from config.db import get_db
from Security.auth_dependency import get_current_user
from Services.payment_service import PaymentService
from Helpers.response_helper import send_success_response

from schemas.payment_schema import (
    CreatePaymentRequest,
    CreatePaymentResponse
)


router = APIRouter(prefix="/api/payment", tags=["Payment"])


@router.post("/create")
def create_payment(
    data: CreatePaymentRequest,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    payment_service = PaymentService(db)
    result = payment_service.create_payment(
        user_id=str(current_user.id),
        tuition_fee_id=data.tuition_fee_id,
        otp=data.otp,
        idempotency_key=data.idempotency_key,
    )

    response_data = CreatePaymentResponse(
        id=result["id"],
        order_id=result["order_id"],
        amount=result["amount"],
        status=result["status"],
        created_at=result["created_at"],
    )
    return send_success_response(
        data=response_data.model_dump(),
        msg="Payment processed successfully"
    )


@router.get("/history")
def get_payment_history(
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    result = PaymentService(db).get_payment_history(
        user_id=str(current_user.id)
    )


    return send_success_response(
        data=result,
        msg="Payment history retrieved successfully"
    )


@router.get("/status/{order_id}")
def get_payment_status(
    order_id: str,
    current_user=Depends(get_current_user),
    db: Session = Depends(get_db)
):
    result = PaymentService(db).get_payment_status(
        order_id=order_id,
        user_id=str(current_user.id)
    )


    return send_success_response(
        data=result,
        msg="Payment status retrieved successfully"
    )



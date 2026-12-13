import os
import secrets

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from config.db import get_db
from Enums.tuition_fee_status_enum import TuitionFeeStatusEnum
from Models.tuition_fee import TuitionFee

router = APIRouter(prefix="/internal/tuition-fees", tags=["Internal tuition fees"])


def verify_internal_token(
    token: str | None = Header(default=None, alias="X-Internal-Service-Token"),
) -> None:
    expected = os.getenv("INTERNAL_SERVICE_TOKEN")
    if not expected or not token or not secrets.compare_digest(token, expected):
        raise HTTPException(status_code=401, detail="Invalid internal service token")


class MarkTuitionFeePaidRequest(BaseModel):
    user_id: str
    order_id: str


@router.get("/{tuition_fee_id}", dependencies=[Depends(verify_internal_token)])
def get_internal_tuition_fee(
    tuition_fee_id: int,
    db: Session = Depends(get_db),
):
    fee = db.query(TuitionFee).filter(TuitionFee.id == tuition_fee_id).first()
    if not fee:
        raise HTTPException(status_code=404, detail="Tuition fee not found")
    return {
        "id": fee.id,
        "user_id": fee.user_id,
        "amount": fee.amount,
        "status": fee.status,
    }


@router.post(
    "/{tuition_fee_id}/reserve",
    dependencies=[Depends(verify_internal_token)],
)
def reserve_internal_tuition_fee(
    tuition_fee_id: int,
    data: MarkTuitionFeePaidRequest,
    db: Session = Depends(get_db),
):
    fee = (
        db.query(TuitionFee)
        .filter(TuitionFee.id == tuition_fee_id)
        .with_for_update()
        .first()
    )
    if not fee or str(fee.user_id) != data.user_id:
        raise HTTPException(status_code=404, detail="Tuition fee not found")
    if fee.status == TuitionFeeStatusEnum.PROCESSING.value:
        if fee.payment_order_id == data.order_id:
            return {"status": fee.status, "order_id": data.order_id}
        raise HTTPException(status_code=409, detail="Tuition fee is being paid")
    if fee.status != TuitionFeeStatusEnum.UNPAID.value:
        raise HTTPException(status_code=409, detail="Tuition fee is not payable")

    fee.status = TuitionFeeStatusEnum.PROCESSING.value
    fee.payment_order_id = data.order_id
    db.commit()
    return {"status": fee.status, "order_id": data.order_id}


@router.post(
    "/{tuition_fee_id}/paid",
    dependencies=[Depends(verify_internal_token)],
)
def mark_internal_tuition_fee_paid(
    tuition_fee_id: int,
    data: MarkTuitionFeePaidRequest,
    db: Session = Depends(get_db),
):
    fee = (
        db.query(TuitionFee)
        .filter(TuitionFee.id == tuition_fee_id)
        .with_for_update()
        .first()
    )
    if not fee or str(fee.user_id) != data.user_id:
        raise HTTPException(status_code=404, detail="Tuition fee not found")
    if fee.status == TuitionFeeStatusEnum.PAID.value:
        if fee.payment_order_id == data.order_id:
            return {"status": fee.status, "order_id": data.order_id}
        raise HTTPException(status_code=409, detail="Tuition fee has already been paid")
    if (
        fee.status != TuitionFeeStatusEnum.PROCESSING.value
        or fee.payment_order_id != data.order_id
    ):
        raise HTTPException(status_code=409, detail="Tuition fee is not payable")

    fee.status = TuitionFeeStatusEnum.PAID.value
    db.commit()
    return {"status": fee.status, "order_id": data.order_id}


@router.post(
    "/{tuition_fee_id}/release",
    dependencies=[Depends(verify_internal_token)],
)
def release_internal_tuition_fee(
    tuition_fee_id: int,
    data: MarkTuitionFeePaidRequest,
    db: Session = Depends(get_db),
):
    fee = (
        db.query(TuitionFee)
        .filter(TuitionFee.id == tuition_fee_id)
        .with_for_update()
        .first()
    )
    if not fee or str(fee.user_id) != data.user_id:
        raise HTTPException(status_code=404, detail="Tuition fee not found")
    if fee.status == TuitionFeeStatusEnum.UNPAID.value:
        return {"status": fee.status, "order_id": data.order_id}
    if (
        fee.status != TuitionFeeStatusEnum.PROCESSING.value
        or fee.payment_order_id != data.order_id
    ):
        raise HTTPException(status_code=409, detail="Tuition fee reservation cannot be released")

    fee.status = TuitionFeeStatusEnum.UNPAID.value
    fee.payment_order_id = None
    db.commit()
    return {"status": fee.status, "order_id": data.order_id}

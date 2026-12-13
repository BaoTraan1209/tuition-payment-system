import os
import secrets

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from config.db import get_db
from Models.bank_transaction import BankTransaction

router = APIRouter(prefix="/internal/transactions", tags=["Internal transactions"])


def verify_internal_token(
    token: str | None = Header(default=None, alias="X-Internal-Service-Token"),
) -> None:
    expected = os.getenv("INTERNAL_SERVICE_TOKEN")
    if not expected or not token or not secrets.compare_digest(token, expected):
        raise HTTPException(status_code=401, detail="Invalid internal service token")


class CreateTransactionRequest(BaseModel):
    order_id: str = Field(min_length=1, max_length=100)
    payment_id: int = Field(gt=0)
    user_id: str
    account_id: int = Field(gt=0)
    amount: int = Field(gt=0)
    balance_before: int = Field(ge=0)
    balance_after: int = Field(ge=0)
    description: str | None = Field(default=None, max_length=255)


@router.post("", dependencies=[Depends(verify_internal_token)])
def create_transaction(
    data: CreateTransactionRequest,
    db: Session = Depends(get_db),
):
    transaction = (
        db.query(BankTransaction)
        .filter(BankTransaction.order_id == data.order_id)
        .first()
    )
    if transaction:
        expected = (
            transaction.payment_id,
            transaction.user_id,
            transaction.amount,
            transaction.balance_before,
            transaction.balance_after,
        )
        submitted = (
            data.payment_id,
            data.user_id,
            data.amount,
            data.balance_before,
            data.balance_after,
        )
        if expected != submitted:
            raise HTTPException(
                status_code=409,
                detail="Payment order transaction does not match the existing record",
            )
        return {"id": transaction.id, "order_id": transaction.order_id}

    transaction = BankTransaction(
        order_id=data.order_id,
        payment_id=data.payment_id,
        user_id=data.user_id,
        account_id=data.account_id,
        amount=data.amount,
        balance_before=data.balance_before,
        balance_after=data.balance_after,
        description=data.description,
    )
    db.add(transaction)
    db.commit()
    db.refresh(transaction)
    return {"id": transaction.id, "order_id": transaction.order_id}

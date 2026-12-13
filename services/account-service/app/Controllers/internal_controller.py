import os
import secrets

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from config.db import get_db
from Models.account_debit import AccountDebit
from Models.bank_account import BankAccount

router = APIRouter(prefix="/internal/accounts", tags=["Internal accounts"])


def verify_internal_token(
    token: str | None = Header(default=None, alias="X-Internal-Service-Token"),
) -> None:
    expected = os.getenv("INTERNAL_SERVICE_TOKEN")
    if not expected or not token or not secrets.compare_digest(token, expected):
        raise HTTPException(status_code=401, detail="Invalid internal service token")


class DebitAccountRequest(BaseModel):
    user_id: str
    order_id: str = Field(min_length=1, max_length=100)
    amount: int = Field(gt=0)


@router.post("/debit", dependencies=[Depends(verify_internal_token)])
def debit_account(data: DebitAccountRequest, db: Session = Depends(get_db)):
    account = (
        db.query(BankAccount)
        .filter(BankAccount.user_id == data.user_id)
        .with_for_update()
        .first()
    )
    if not account:
        raise HTTPException(status_code=404, detail="Payment account not found")

    existing = (
        db.query(AccountDebit)
        .filter(AccountDebit.order_id == data.order_id)
        .first()
    )
    if existing:
        if existing.user_id != data.user_id or existing.amount != data.amount:
            raise HTTPException(
                status_code=409,
                detail="Payment order debit does not match the existing record",
            )
        return {
            "order_id": existing.order_id,
            "account_id": existing.bank_account_id,
            "amount": existing.amount,
            "balance_before": existing.balance_before,
            "balance_after": existing.balance_after,
        }

    if account.balance < data.amount:
        raise HTTPException(
            status_code=402,
            detail="Insufficient account balance",
        )

    balance_before = account.balance
    account.balance -= data.amount
    debit = AccountDebit(
        bank_account_id=account.id,
        order_id=data.order_id,
        user_id=data.user_id,
        amount=data.amount,
        balance_before=balance_before,
        balance_after=account.balance,
    )
    db.add(debit)
    db.commit()
    db.refresh(debit)
    return {
        "order_id": debit.order_id,
        "account_id": debit.bank_account_id,
        "amount": debit.amount,
        "balance_before": debit.balance_before,
        "balance_after": debit.balance_after,
    }

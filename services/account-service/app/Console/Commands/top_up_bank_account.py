import argparse
import uuid

from sqlalchemy.orm import Session

from config.db import SessionLocal
from Helpers.internal_service_client import get_user
from Models.account_credit import AccountCredit
from Models.bank_account import BankAccount


def top_up_account(
    db: Session,
    user_id: str,
    amount: int,
    reference_id: str,
) -> dict:
    existing = (
        db.query(AccountCredit)
        .filter(AccountCredit.reference_id == reference_id)
        .first()
    )
    if existing:
        if existing.user_id != user_id or existing.amount != amount:
            raise ValueError(
                "Reference ID already belongs to a different top-up"
            )
        return {
            "reference_id": existing.reference_id,
            "balance_before": existing.balance_before,
            "balance_after": existing.balance_after,
            "duplicated": True,
        }

    account = (
        db.query(BankAccount)
        .filter(BankAccount.user_id == user_id)
        .with_for_update()
        .first()
    )
    if not account:
        raise ValueError("Payment account not found")

    balance_before = account.balance
    account.balance += amount
    credit = AccountCredit(
        bank_account_id=account.id,
        reference_id=reference_id,
        user_id=user_id,
        amount=amount,
        balance_before=balance_before,
        balance_after=account.balance,
    )
    db.add(credit)
    db.commit()
    db.refresh(credit)
    return {
        "reference_id": credit.reference_id,
        "balance_before": credit.balance_before,
        "balance_after": credit.balance_after,
        "duplicated": False,
    }


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Add funds to an existing internal payment account."
    )
    parser.add_argument("--user-id", required=True)
    parser.add_argument("--amount", required=True, type=int)
    parser.add_argument(
        "--reference-id",
        help="Unique reference for idempotent top-ups; defaults to a UUID.",
    )
    args = parser.parse_args()

    if args.amount <= 0:
        parser.error("--amount must be greater than zero")

    reference_id = args.reference_id or uuid.uuid4().hex
    if not reference_id.strip() or len(reference_id) > 100:
        parser.error("--reference-id must contain 1 to 100 characters")

    user = get_user(args.user_id)
    db = SessionLocal()
    try:
        result = top_up_account(
            db,
            str(user["id"]),
            args.amount,
            reference_id,
        )
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()

    action = "already processed" if result["duplicated"] else "Top-up completed"
    print(
        f"{action} for {user['id']} "
        f"(reference: {result['reference_id']}). "
        f"Balance: {result['balance_before']:,} -> "
        f"{result['balance_after']:,} VND."
    )


if __name__ == "__main__":
    main()

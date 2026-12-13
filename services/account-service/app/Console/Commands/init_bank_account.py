import argparse

from config.db import SessionLocal
from Helpers.internal_service_client import get_user
from Models.bank_account import BankAccount


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Create an internal payment account for a student."
    )
    parser.add_argument("--user-id", required=True)
    parser.add_argument("--opening-balance", required=True, type=int)
    args = parser.parse_args()

    if args.opening_balance < 0:
        parser.error("--opening-balance must be zero or greater")

    user = get_user(args.user_id)
    db = SessionLocal()
    try:
        account = (
            db.query(BankAccount)
            .filter(BankAccount.user_id == user["id"])
            .first()
        )
        if account:
            parser.error("A payment account already exists for this user")

        account = BankAccount(
            user_id=user["id"],
            balance=args.opening_balance,
        )
        db.add(account)
        db.commit()
        print(
            f"Created payment account for {user['id']} "
            f"with opening balance {account.balance:,} VND."
        )
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    main()

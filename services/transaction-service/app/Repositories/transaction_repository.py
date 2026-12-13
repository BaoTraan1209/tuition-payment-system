from sqlalchemy.orm import Session

from Models.bank_transaction import BankTransaction


class TransactionRepository:
    def __init__(self, db: Session):
        self.db = db

    def find_by_order_id(self, order_id: str) -> BankTransaction | None:
        return (
            self.db.query(BankTransaction)
            .filter(BankTransaction.order_id == order_id)
            .first()
        )

    def find_by_user_id(self, user_id: str) -> list[BankTransaction]:
        return (
            self.db.query(BankTransaction)
            .filter(BankTransaction.user_id == user_id)
            .order_by(BankTransaction.created_at.desc())
            .all()
        )

    def save(self, transaction: BankTransaction) -> None:
        self.db.add(transaction)
        self.db.commit()
        self.db.refresh(transaction)

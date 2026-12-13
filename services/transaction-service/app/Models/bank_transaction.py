from sqlalchemy import Column, DateTime, Integer, String, func

from config.db import Base


class BankTransaction(Base):
    __tablename__ = "bank_transactions"

    id = Column(Integer, primary_key=True, autoincrement=True)
    order_id = Column(String(100), unique=True, nullable=False)
    payment_id = Column(Integer, nullable=False)
    user_id = Column(String(36), nullable=False, index=True)
    account_id = Column(Integer, nullable=False)
    amount = Column(Integer, nullable=False)
    balance_before = Column(Integer, nullable=False)
    balance_after = Column(Integer, nullable=False)
    transaction_type = Column(String(20), nullable=False, default="DEBIT")
    status = Column(String(20), nullable=False, default="SUCCESS")
    description = Column(String(255), nullable=True)
    created_at = Column(DateTime, server_default=func.now(), nullable=False)

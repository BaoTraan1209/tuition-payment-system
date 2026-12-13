from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, func

from config.db import Base


class AccountDebit(Base):
    __tablename__ = "account_debits"

    id = Column(Integer, primary_key=True, autoincrement=True)
    bank_account_id = Column(
        Integer,
        ForeignKey("bank_accounts.id"),
        nullable=False,
    )
    order_id = Column(String(100), unique=True, nullable=False)
    user_id = Column(String(36), nullable=False)
    amount = Column(Integer, nullable=False)
    balance_before = Column(Integer, nullable=False)
    balance_after = Column(Integer, nullable=False)
    created_at = Column(DateTime, server_default=func.now(), nullable=False)

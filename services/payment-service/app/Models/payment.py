from sqlalchemy import Boolean, Column, Integer, String, DateTime, func

from config.db import Base
from Enums.payment_status_enum import PaymentStatusEnum


class Payment(Base):
    __tablename__ = "payments"

    id = Column(Integer, primary_key=True, autoincrement=True)

    order_id = Column(String(100), unique=True, nullable=False)

    user_id = Column(String(36), nullable=False)

    tuition_fee_id = Column(Integer, nullable=False)

    idempotency_key = Column(String(100), unique=True, nullable=True)

    amount = Column(Integer, nullable=False)

    tuition_reserved = Column(Boolean, default=False, nullable=False)
    otp_consumed = Column(Boolean, default=False, nullable=False)
    account_debited = Column(Boolean, default=False, nullable=False)
    transaction_recorded = Column(Boolean, default=False, nullable=False)
    account_id = Column(Integer, nullable=True)
    balance_before = Column(Integer, nullable=True)
    balance_after = Column(Integer, nullable=True)

    status = Column(
        String(20),
        default=PaymentStatusEnum.PENDING.value,
        nullable=False
    )

    created_at = Column(
        DateTime,
        server_default=func.now(),
        nullable=False
    )

    updated_at = Column(
        DateTime,
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False
    )
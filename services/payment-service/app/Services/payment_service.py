import logging
import uuid

from datetime import datetime

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from Enums.payment_event_enum import PaymentEventEnum
from Enums.payment_status_enum import PaymentStatusEnum
from Helpers.internal_service_client import (
    consume_payment_otp,
    debit_account,
    get_tuition_fee,
    mark_tuition_fee_paid,
    record_transaction,
    release_tuition_fee,
    reserve_tuition_fee,
    send_payment_notification,
)
from Models.payment import Payment
from Models.payment_log import PaymentLog
from Repositories.payment_log_repository import PaymentLogRepository
from Repositories.payment_repository import PaymentRepository

logger = logging.getLogger(__name__)


class PaymentService:
    def __init__(self, db: Session):
        self.db = db
        self.payment_repository = PaymentRepository(db)
        self.payment_log_repository = PaymentLogRepository(db)

    def create_payment(
        self,
        user_id: str,
        tuition_fee_id: int,
        otp: str,
        idempotency_key: str | None = None,
    ) -> dict:
        payment = None
        if idempotency_key:
            payment = (
                self.db.query(Payment)
                .filter(Payment.idempotency_key == idempotency_key)
                .first()
            )
            if payment and str(payment.user_id) != user_id:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Idempotency key has already been used",
                )
            if payment and payment.tuition_fee_id != tuition_fee_id:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Idempotency key was already used for another tuition fee",
                )

        if payment is None:
            payment = self.payment_repository.find_pending_by_tuition_fee_id(
                tuition_fee_id,
            )
            if payment:
                if str(payment.user_id) != user_id:
                    raise HTTPException(
                        status_code=status.HTTP_404_NOT_FOUND,
                        detail="Tuition fee not found",
                    )
                if idempotency_key:
                    payment.idempotency_key = idempotency_key
                    self.db.commit()
                    self.db.refresh(payment)

        if payment is None:
            fee = get_tuition_fee(tuition_fee_id)
            if str(fee["user_id"]) != user_id:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Tuition fee not found",
                )
            if fee["status"] == "PAID":
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="This tuition fee has already been paid",
                )
            if fee["status"] != "UNPAID":
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Tuition fee is not available for payment",
                )

            payment = Payment(
                order_id=uuid.uuid4().hex,
                user_id=user_id,
                tuition_fee_id=tuition_fee_id,
                amount=int(fee["amount"]),
                status=PaymentStatusEnum.PENDING.value,
                idempotency_key=idempotency_key,
            )
            self.payment_repository.save(payment)
            self.db.commit()
            self.db.refresh(payment)
            self._log(
                payment,
                PaymentEventEnum.CREATED.value,
                "Payment transaction created",
            )

        if payment.status == PaymentStatusEnum.PENDING.value:
            self._continue_payment(payment, otp)
        return self._payment_response(payment)

    def _continue_payment(self, payment: Payment, otp: str | None) -> bool:
        if payment.status != PaymentStatusEnum.PENDING.value:
            return payment.status == PaymentStatusEnum.SUCCESS.value

        if not payment.tuition_reserved:
            try:
                reserve_tuition_fee(
                    tuition_fee_id=payment.tuition_fee_id,
                    user_id=str(payment.user_id),
                    order_id=payment.order_id,
                )
            except HTTPException as exc:
                if exc.status_code in (404, 409):
                    self._fail_payment(payment, exc.detail)
                raise
            payment.tuition_reserved = True
            self.db.commit()
            self.db.refresh(payment)

        if not payment.otp_consumed:
            if not otp:
                return False
            consume_payment_otp(
                user_id=str(payment.user_id),
                tuition_fee_id=payment.tuition_fee_id,
                otp=otp,
                order_id=payment.order_id,
            )
            payment.otp_consumed = True
            self.db.commit()
            self.db.refresh(payment)

        if not payment.account_debited:
            try:
                debit = debit_account(
                    user_id=str(payment.user_id),
                    order_id=payment.order_id,
                    amount=payment.amount,
                )
            except HTTPException as exc:
                if exc.status_code in (402, 404):
                    release_tuition_fee(
                        payment.tuition_fee_id,
                        str(payment.user_id),
                        payment.order_id,
                    )
                    self._fail_payment(payment, exc.detail)
                raise
            payment.account_id = debit["account_id"]
            payment.balance_before = debit["balance_before"]
            payment.balance_after = debit["balance_after"]
            payment.account_debited = True
            self.db.commit()
            self.db.refresh(payment)
            self._log(
                payment,
                PaymentEventEnum.PROCESSING.value,
                "Account debited; recording transaction",
            )

        if not payment.transaction_recorded:
            record_transaction(
                {
                    "order_id": payment.order_id,
                    "payment_id": payment.id,
                    "user_id": str(payment.user_id),
                    "account_id": payment.account_id,
                    "amount": payment.amount,
                    "balance_before": payment.balance_before,
                    "balance_after": payment.balance_after,
                    "description": f"Tuition payment {payment.order_id}",
                }
            )
            payment.transaction_recorded = True
            self.db.commit()
            self.db.refresh(payment)

        mark_tuition_fee_paid(
            tuition_fee_id=payment.tuition_fee_id,
            user_id=str(payment.user_id),
            order_id=payment.order_id,
        )
        payment.status = PaymentStatusEnum.SUCCESS.value
        self._log(
            payment,
            PaymentEventEnum.PAYMENT_SUCCESS.value,
            "Payment completed successfully",
        )
        self.db.refresh(payment)
        self._send_receipt(payment)
        return True

    def _fail_payment(self, payment: Payment, message: str) -> None:
        payment.status = PaymentStatusEnum.FAILED.value
        self._log(payment, PaymentEventEnum.PAYMENT_FAILED.value, str(message))
        self.db.refresh(payment)

    def _log(self, payment: Payment, event: str, message: str) -> None:
        self.payment_log_repository.save(
            PaymentLog(
                payment_id=payment.id,
                event=event,
                message=message,
            )
        )

    def _send_receipt(self, payment: Payment) -> None:
        try:
            send_payment_notification(
                {
                    "message_id": f"payment-success:{payment.order_id}",
                    "user_id": str(payment.user_id),
                    "payment_id": payment.id,
                    "order_id": payment.order_id,
                    "tuition_fee_id": payment.tuition_fee_id,
                    "amount": payment.amount,
                    "paid_at": datetime.now().strftime("%d/%m/%Y %H:%M:%S"),
                }
            )
        except (HTTPException, RuntimeError, ValueError):
            logger.exception(
                "Payment succeeded but its notification could not be sent: %s",
                payment.order_id,
            )

    @staticmethod
    def _payment_response(payment: Payment) -> dict:
        return {
            "id": payment.id,
            "order_id": payment.order_id,
            "tuition_fee_id": payment.tuition_fee_id,
            "amount": payment.amount,
            "status": payment.status,
            "created_at": payment.created_at.isoformat() if payment.created_at else None,
        }

    def get_payment_history(self, user_id: str) -> list[dict]:
        return [
            self._payment_response(payment)
            for payment in self.payment_repository.find_by_user_id(user_id)
        ]

    def get_payment_status(self, order_id: str, user_id: str) -> dict:
        payment = self.payment_repository.find_by_order_id(order_id)
        if not payment or str(payment.user_id) != str(user_id):
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Payment not found",
            )
        if (
            payment.status == PaymentStatusEnum.PENDING.value
            and payment.otp_consumed
        ):
            self._continue_payment(payment, None)
            self.db.refresh(payment)
        return self._payment_response(payment)

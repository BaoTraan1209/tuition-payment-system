import sys
import types
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker


APP_PATH = Path(__file__).resolve().parents[1] / "app"
sys.path.insert(0, str(APP_PATH))

config_db = types.ModuleType("config.db")
config_db.Base = declarative_base()
config_db.engine = create_engine("sqlite:///:memory:")
config_db.SessionLocal = sessionmaker(bind=config_db.engine)
sys.modules["config.db"] = config_db

from Models.payment import Payment  # noqa: E402
from Models.payment_log import PaymentLog  # noqa: E402
from Services.payment_service import PaymentService  # noqa: E402
import Services.payment_service as payment_module  # noqa: E402


class PaymentSagaTests(unittest.TestCase):
    def setUp(self):
        config_db.Base.metadata.create_all(config_db.engine)
        self.db = config_db.SessionLocal()

    def tearDown(self):
        self.db.close()
        config_db.Base.metadata.drop_all(config_db.engine)

    def test_invalid_otp_retry_completes_without_duplicate_debit(self):
        with (
            patch.object(
                payment_module,
                "get_tuition_fee",
                return_value={
                    "id": 9,
                    "user_id": "student-1",
                    "amount": 1000,
                    "status": "UNPAID",
                },
            ) as get_fee,
            patch.object(payment_module, "reserve_tuition_fee") as reserve,
            patch.object(
                payment_module,
                "consume_payment_otp",
                side_effect=[
                    HTTPException(status_code=400, detail="Invalid OTP"),
                    {"consumed": True},
                ],
            ) as consume_otp,
            patch.object(
                payment_module,
                "debit_account",
                return_value={
                    "account_id": 2,
                    "balance_before": 5000,
                    "balance_after": 4000,
                },
            ) as debit,
            patch.object(payment_module, "record_transaction") as record,
            patch.object(payment_module, "mark_tuition_fee_paid") as mark_paid,
            patch.object(payment_module, "send_payment_notification") as notify,
        ):
            service = PaymentService(self.db)
            with self.assertRaises(HTTPException):
                service.create_payment("student-1", 9, "000000", "key-1")

            payment = service.create_payment("student-1", 9, "123456", "key-1")
            retried_payment = service.create_payment(
                "student-1",
                9,
                "000000",
                "key-1",
            )

        self.assertEqual(payment["status"], "SUCCESS")
        self.assertEqual(retried_payment["status"], "SUCCESS")
        get_fee.assert_called_once()
        reserve.assert_called_once()
        self.assertEqual(consume_otp.call_count, 2)
        debit.assert_called_once()
        record.assert_called_once()
        mark_paid.assert_called_once()
        notify.assert_called_once()
        self.assertEqual(self.db.query(Payment).count(), 1)
        self.assertEqual(
            self.db.query(PaymentLog)
            .filter(PaymentLog.event == "PAYMENT_SUCCESS")
            .count(),
            1,
        )


if __name__ == "__main__":
    unittest.main()

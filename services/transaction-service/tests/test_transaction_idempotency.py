import sys
import types
import unittest
from pathlib import Path

from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker


APP_PATH = Path(__file__).resolve().parents[1] / "app"
sys.path.insert(0, str(APP_PATH))

config_db = types.ModuleType("config.db")
config_db.Base = declarative_base()
config_db.engine = create_engine("sqlite:///:memory:")
config_db.SessionLocal = sessionmaker(bind=config_db.engine)
config_db.get_db = lambda: None
sys.modules["config.db"] = config_db

from Controllers.internal_controller import (  # noqa: E402
    CreateTransactionRequest,
    create_transaction,
)
from Models.bank_transaction import BankTransaction  # noqa: E402


class TransactionIdempotencyTests(unittest.TestCase):
    def setUp(self):
        config_db.Base.metadata.create_all(config_db.engine)
        self.db = config_db.SessionLocal()

    def tearDown(self):
        self.db.close()
        config_db.Base.metadata.drop_all(config_db.engine)

    def test_duplicate_order_is_stored_once_and_payload_must_match(self):
        request = CreateTransactionRequest(
            order_id="order-1",
            payment_id=1,
            user_id="student-1",
            account_id=2,
            amount=100,
            balance_before=1000,
            balance_after=900,
        )
        first = create_transaction(request, self.db)
        retry = create_transaction(request, self.db)

        self.assertEqual(first, retry)
        self.assertEqual(self.db.query(BankTransaction).count(), 1)

        with self.assertRaises(HTTPException) as error:
            create_transaction(
                CreateTransactionRequest(
                    order_id="order-1",
                    payment_id=1,
                    user_id="student-1",
                    account_id=2,
                    amount=200,
                    balance_before=1000,
                    balance_after=800,
                ),
                self.db,
            )
        self.assertEqual(error.exception.status_code, 409)


if __name__ == "__main__":
    unittest.main()

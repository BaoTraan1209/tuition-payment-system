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
    DebitAccountRequest,
    debit_account,
)
from Console.Commands.top_up_bank_account import top_up_account  # noqa: E402
from Models.account_credit import AccountCredit  # noqa: E402
from Models.account_debit import AccountDebit  # noqa: E402
from Models.bank_account import BankAccount  # noqa: E402


class AccountDebitTests(unittest.TestCase):
    def setUp(self):
        config_db.Base.metadata.create_all(config_db.engine)
        self.db = config_db.SessionLocal()
        self.db.add(BankAccount(user_id="student-1", balance=1000))
        self.db.commit()

    def tearDown(self):
        self.db.close()
        config_db.Base.metadata.drop_all(config_db.engine)

    def test_debit_is_idempotent_and_rejects_insufficient_balance(self):
        request = DebitAccountRequest(
            user_id="student-1",
            order_id="order-1",
            amount=100,
        )
        first = debit_account(request, self.db)
        retry = debit_account(request, self.db)

        self.assertEqual(first, retry)
        self.assertEqual(self.db.query(BankAccount).one().balance, 900)
        self.assertEqual(self.db.query(AccountDebit).count(), 1)

        with self.assertRaises(HTTPException) as error:
            debit_account(
                DebitAccountRequest(
                    user_id="student-1",
                    order_id="order-2",
                    amount=2000,
                ),
                self.db,
            )
        self.assertEqual(error.exception.status_code, 402)

    def test_top_up_is_idempotent_and_records_balance_changes(self):
        first = top_up_account(
            self.db,
            "student-1",
            500,
            "top-up-1",
        )
        retry = top_up_account(
            self.db,
            "student-1",
            500,
            "top-up-1",
        )

        self.assertFalse(first["duplicated"])
        self.assertTrue(retry["duplicated"])
        self.assertEqual(first["balance_before"], 1000)
        self.assertEqual(first["balance_after"], 1500)
        self.assertEqual(self.db.query(BankAccount).one().balance, 1500)
        self.assertEqual(self.db.query(AccountCredit).count(), 1)

        with self.assertRaisesRegex(ValueError, "different top-up"):
            top_up_account(
                self.db,
                "student-1",
                600,
                "top-up-1",
            )


if __name__ == "__main__":
    unittest.main()

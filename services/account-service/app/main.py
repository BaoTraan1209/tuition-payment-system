import os
from contextlib import asynccontextmanager

os.environ["SERVICE_NAME"] = "account"

from fastapi import FastAPI

from config.db import Base, engine
from Controllers.account_controller import router as account_router
from Controllers.internal_controller import router as internal_account_router
from Models.account_credit import AccountCredit
from Models.account_debit import AccountDebit
from Models.bank_account import BankAccount


@asynccontextmanager
async def lifespan(_: FastAPI):
    if os.getenv("AUTO_CREATE_SCHEMA", "false").lower() == "true":
        Base.metadata.create_all(
            bind=engine,
            tables=[
                BankAccount.__table__,
                AccountCredit.__table__,
                AccountDebit.__table__,
            ],
        )
    yield


app = FastAPI(title="iBanking Account Service", lifespan=lifespan)
app.include_router(account_router)
app.include_router(internal_account_router)


@app.get("/health", tags=["Health"])
def health_check():
    return {"success": True, "service": "account"}

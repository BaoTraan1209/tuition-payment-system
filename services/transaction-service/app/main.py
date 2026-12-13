import os
from contextlib import asynccontextmanager

os.environ["SERVICE_NAME"] = "transaction"

from fastapi import FastAPI

from config.db import Base, engine
from Controllers.internal_controller import router as internal_transaction_router
from Controllers.transaction_controller import router as transaction_router
from Models.bank_transaction import BankTransaction


@asynccontextmanager
async def lifespan(_: FastAPI):
    if os.getenv("AUTO_CREATE_SCHEMA", "false").lower() == "true":
        Base.metadata.create_all(bind=engine, tables=[BankTransaction.__table__])
    yield


app = FastAPI(title="iBanking Transaction Service", lifespan=lifespan)
app.include_router(transaction_router)
app.include_router(internal_transaction_router)


@app.get("/health", tags=["Health"])
def health_check():
    return {"success": True, "service": "transaction"}

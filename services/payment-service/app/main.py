import os
from contextlib import asynccontextmanager

os.environ["SERVICE_NAME"] = "payment"

from fastapi import FastAPI

from config.db import Base, engine
from Controllers.payment_controller import router as payment_router
from Models.payment import Payment
from Models.payment_log import PaymentLog


@asynccontextmanager
async def lifespan(_: FastAPI):
    if os.getenv("AUTO_CREATE_SCHEMA", "false").lower() == "true":
        Base.metadata.create_all(
            bind=engine,
            tables=[
                Payment.__table__,
                PaymentLog.__table__,
            ],
        )
    yield


app = FastAPI(title="iBanking Payment Service", lifespan=lifespan)
app.include_router(payment_router)


@app.get("/health", tags=["Health"])
def health_check():
    return {"success": True, "service": "payment"}

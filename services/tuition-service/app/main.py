import os
from contextlib import asynccontextmanager

os.environ["SERVICE_NAME"] = "tuition"

from fastapi import FastAPI

from config.db import Base, engine
from Controllers.tuition_fee_controller import router as tuition_fee_router
from Controllers.internal_controller import router as internal_tuition_router
from Models.tuition_fee import TuitionFee


@asynccontextmanager
async def lifespan(_: FastAPI):
    if os.getenv("AUTO_CREATE_SCHEMA", "false").lower() == "true":
        Base.metadata.create_all(bind=engine, tables=[TuitionFee.__table__])
    yield


app = FastAPI(title="iBanking Tuition Service", lifespan=lifespan)
app.include_router(tuition_fee_router)
app.include_router(internal_tuition_router)


@app.get("/health", tags=["Health"])
def health_check():
    return {"success": True, "service": "tuition"}

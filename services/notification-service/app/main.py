import os
from contextlib import asynccontextmanager

os.environ["SERVICE_NAME"] = "notification"

from fastapi import FastAPI

from config.db import Base, engine
from Controllers.internal_controller import router as internal_notification_router
from Controllers.notification_controller import router as notification_router
from Models.notification import Notification


@asynccontextmanager
async def lifespan(_: FastAPI):
    if os.getenv("AUTO_CREATE_SCHEMA", "false").lower() == "true":
        Base.metadata.create_all(bind=engine, tables=[Notification.__table__])
    yield


app = FastAPI(title="iBanking Notification Service", lifespan=lifespan)
app.include_router(notification_router)
app.include_router(internal_notification_router)


@app.get("/health", tags=["Health"])
def health_check():
    return {"success": True, "service": "notification"}

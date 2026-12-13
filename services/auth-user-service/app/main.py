import os
from contextlib import asynccontextmanager

os.environ["SERVICE_NAME"] = "auth"

from fastapi import FastAPI

from config.db import Base, engine
from Controllers.auth_controller import router as auth_router
from Controllers.user_controller import router as user_router
from Controllers.internal_controller import router as internal_user_router
from Models.user import User


@asynccontextmanager
async def lifespan(_: FastAPI):
    if os.getenv("AUTO_CREATE_SCHEMA", "false").lower() == "true":
        Base.metadata.create_all(bind=engine, tables=[User.__table__])
    yield


app = FastAPI(title="iBanking Auth + User Service", lifespan=lifespan)
app.include_router(auth_router)
app.include_router(user_router)
app.include_router(internal_user_router)


@app.get("/health", tags=["Health"])
def health_check():
    return {"success": True, "service": "auth"}

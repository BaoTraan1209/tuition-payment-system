import os
import secrets

from fastapi import APIRouter, Depends, Header, HTTPException
from sqlalchemy.orm import Session

from config.db import get_db
from Models.user import User

router = APIRouter(prefix="/internal/users", tags=["Internal users"])


def verify_internal_token(
    token: str | None = Header(default=None, alias="X-Internal-Service-Token"),
) -> None:
    expected = os.getenv("INTERNAL_SERVICE_TOKEN")
    if not expected or not token or not secrets.compare_digest(token, expected):
        raise HTTPException(status_code=401, detail="Invalid internal service token")


def _serialize_user(user: User) -> dict:
    return {
        "id": str(user.id),
        "fullname": user.fullname,
        "mssv": user.mssv,
        "email": user.email,
    }


@router.get("/{user_id}", dependencies=[Depends(verify_internal_token)])
def get_internal_user(user_id: str, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return _serialize_user(user)


@router.get("/by-mssv/{mssv}", dependencies=[Depends(verify_internal_token)])
def get_internal_user_by_mssv(mssv: str, db: Session = Depends(get_db)):
    user = (
        db.query(User)
        .filter(User.mssv == mssv.strip().upper())
        .first()
    )
    if not user:
        raise HTTPException(status_code=404, detail="Student not found")
    return _serialize_user(user)


@router.get("", dependencies=[Depends(verify_internal_token)])
def get_internal_users(ids: str = "", db: Session = Depends(get_db)):
    user_ids = [value for value in ids.split(",") if value]
    if not user_ids:
        return {"users": []}
    users = db.query(User).filter(User.id.in_(user_ids)).all()
    return {"users": [_serialize_user(user) for user in users]}

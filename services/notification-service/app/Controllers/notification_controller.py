from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from config.db import get_db
from Helpers.response_helper import send_success_response
from Models.notification import Notification
from Security.auth_dependency import get_current_user

router = APIRouter(prefix="/api/notifications", tags=["Notifications"])


@router.get("/me")
def get_my_notifications(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    notifications = (
        db.query(Notification)
        .filter(Notification.user_id == str(current_user.id))
        .order_by(Notification.created_at.desc())
        .all()
    )
    data = [
        {
            "id": item.id,
            "event_type": item.event_type,
            "status": item.status,
            "created_at": item.created_at.isoformat(),
        }
        for item in notifications
    ]
    return send_success_response(data=data, msg="Notifications retrieved successfully")

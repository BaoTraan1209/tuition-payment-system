from sqlalchemy import Column, DateTime, Integer, String, func

from config.db import Base


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, autoincrement=True)
    message_id = Column(String(160), unique=True, nullable=False)
    user_id = Column(String(36), nullable=False, index=True)
    event_type = Column(String(40), nullable=False)
    recipient = Column(String(255), nullable=False)
    status = Column(String(20), nullable=False, default="PENDING")
    created_at = Column(DateTime, server_default=func.now(), nullable=False)

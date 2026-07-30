from motor.motor_asyncio import AsyncIOMotorDatabase
from fastapi import Request
from models import AuditLog
import uuid
from datetime import datetime, timezone
from typing import Optional

async def log_audit(db: AsyncIOMotorDatabase, user_id: Optional[str], action: str, details: str, request: Request = None):
    ip_address = None
    if request:
        ip_address = request.client.host if request.client else None
    
    audit_log = AuditLog(
        id=str(uuid.uuid4()),
        user_id=user_id,
        action=action,
        details=details,
        ip_address=ip_address,
        timestamp=datetime.now(timezone.utc)
    )
    
    doc = audit_log.model_dump()
    doc['timestamp'] = doc['timestamp'].isoformat()
    await db.audit_logs.insert_one(doc)

async def create_notification(db: AsyncIOMotorDatabase, user_id: str, type: str, message: str):
    from models import Notification
    notification = Notification(
        id=str(uuid.uuid4()),
        user_id=user_id,
        type=type,
        message=message
    )
    
    doc = notification.model_dump()
    doc['created_at'] = doc['created_at'].isoformat()
    await db.notifications.insert_one(doc)

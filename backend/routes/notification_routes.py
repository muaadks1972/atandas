from fastapi import APIRouter, Request
from models import Notification
from routes.auth_routes import get_current_user
from typing import List
from datetime import datetime

router = APIRouter(prefix="/notifications", tags=["notifications"])

@router.get("", response_model=List[Notification])
async def get_notifications(
    request: Request
):
    db = request.state.db
    user = await get_current_user(request)
    
    notifications = await db.notifications.find(
        {"user_id": user.id},
        {"_id": 0}
    ).sort("created_at", -1).limit(50).to_list(50)
    
    for notif in notifications:
        if isinstance(notif['created_at'], str):
            notif['created_at'] = datetime.fromisoformat(notif['created_at'])
    
    return [Notification(**n) for n in notifications]

@router.patch("/{notification_id}/read")
async def mark_as_read(
    notification_id: str,
    request: Request
):
    db = request.state.db
    user = await get_current_user(request)
    
    await db.notifications.update_one(
        {"id": notification_id, "user_id": user.id},
        {"$set": {"is_read": True}}
    )
    
    return {"message": "تم تحديث الإشعار"}

@router.get("/unread-count")
async def get_unread_count(
    request: Request
):
    db = request.state.db
    user = await get_current_user(request)
    
    count = await db.notifications.count_documents({
        "user_id": user.id,
        "is_read": False
    })
    
    return {"unread_count": count}

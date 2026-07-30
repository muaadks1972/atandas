from fastapi import APIRouter, Request, HTTPException
from routes.auth_routes import get_current_user
from models import UserRole
from typing import Optional
from datetime import datetime

router = APIRouter(prefix="/audit-logs", tags=["audit"])

@router.get("")
async def get_audit_logs(
    request: Request,
    user_id: Optional[str] = None,
    action: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 200
):
    db = request.state.db
    user = await get_current_user(request)
    if user.role not in (UserRole.ADMIN, UserRole.SENIOR_MANAGEMENT):
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية عرض سجل التدقيق")
    
    query = {}
    if user_id:
        query["user_id"] = user_id
    if action:
        query["action"] = {"$regex": action, "$options": "i"}
    if search:
        query["$or"] = [
            {"action": {"$regex": search, "$options": "i"}},
            {"details": {"$regex": search, "$options": "i"}}
        ]
    if date_from or date_to:
        ts_query = {}
        if date_from:
            ts_query["$gte"] = date_from
        if date_to:
            ts_query["$lte"] = date_to + "T23:59:59"
        query["timestamp"] = ts_query
    
    logs = await db.audit_logs.find(query, {"_id": 0}).sort("timestamp", -1).limit(limit).to_list(limit)
    
    # Enrich with user names
    for log in logs:
        if log.get("user_id"):
            u = await db.users.find_one({"id": log["user_id"]}, {"_id": 0, "full_name": 1, "email": 1})
            log["user_name"] = u["full_name"] if u else "مستخدم محذوف"
            log["user_email"] = u["email"] if u else ""
        else:
            log["user_name"] = "زائر"
            log["user_email"] = ""
    
    return {"total": len(logs), "logs": logs}

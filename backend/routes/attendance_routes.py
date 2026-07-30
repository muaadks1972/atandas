from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel
from routes.auth_routes import get_current_user
from models import UserRole
from utils import log_audit
from datetime import datetime, timezone
import uuid
from typing import Optional

router = APIRouter(prefix="/attendance", tags=["attendance"])

class CheckOutRequest(BaseModel):
    notes: Optional[str] = None


async def register_checkout(db, user_id: str, notes: Optional[str] = None, source: str = "يدوي") -> Optional[str]:
    """Create or update today's attendance record with a check-out time.
    Returns the ISO timestamp if a new check-out was recorded, else None.
    Called from leave_routes when a leave request is submitted (source='طلب_إجازة').
    """
    today = datetime.now(timezone.utc).date().isoformat()
    now = datetime.now(timezone.utc).isoformat()
    existing = await db.attendance.find_one({"employee_id": user_id, "date": today}, {"_id": 0})
    if existing and existing.get("check_out"):
        return None
    if existing:
        await db.attendance.update_one(
            {"id": existing["id"]},
            {"$set": {"check_out": now, "check_out_notes": notes, "check_out_source": source}}
        )
    else:
        record = {
            "id": str(uuid.uuid4()),
            "employee_id": user_id,
            "date": today,
            "check_in": None,
            "check_out": now,
            "check_in_notes": None,
            "check_out_notes": notes,
            "check_out_source": source,
            "verified_by_fingerprint": False,
            "created_at": now
        }
        await db.attendance.insert_one(record)
    return now


@router.post("/check-out")
async def check_out(data: CheckOutRequest, request: Request):
    db = request.state.db
    user = await get_current_user(request)

    today = datetime.now(timezone.utc).date().isoformat()
    existing = await db.attendance.find_one({"employee_id": user.id, "date": today}, {"_id": 0})
    if existing and existing.get("check_out"):
        raise HTTPException(status_code=400, detail=f"تم تسجيل الانصراف مسبقاً في {existing['check_out']}")

    now = await register_checkout(db, user.id, data.notes, source="يدوي")
    await log_audit(db, user.id, "تسجيل_انصراف", f"وقت الانصراف: {now}", request)
    return {"message": "تم تسجيل الانصراف بنجاح", "check_out": now}


@router.get("/my")
async def get_my_attendance(request: Request, limit: int = 30):
    db = request.state.db
    user = await get_current_user(request)
    records = await db.attendance.find({"employee_id": user.id}, {"_id": 0}).sort("date", -1).limit(limit).to_list(limit)
    return records


@router.get("/today")
async def get_today(request: Request):
    db = request.state.db
    user = await get_current_user(request)
    today = datetime.now(timezone.utc).date().isoformat()
    record = await db.attendance.find_one({"employee_id": user.id, "date": today}, {"_id": 0})
    return record or {"date": today, "check_in": None, "check_out": None}


@router.get("")
async def get_all_attendance(request: Request, employee_id: Optional[str] = None, date_filter: Optional[str] = None, limit: int = 100):
    db = request.state.db
    user = await get_current_user(request)
    if user.role not in (UserRole.ADMIN, UserRole.SENIOR_MANAGEMENT, UserRole.DEPARTMENT_MANAGER, UserRole.SECTION_MANAGER):
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية عرض الحضور")

    query = {}
    if employee_id:
        query["employee_id"] = employee_id
    if date_filter:
        query["date"] = date_filter

    records = await db.attendance.find(query, {"_id": 0}).sort("date", -1).limit(limit).to_list(limit)
    for r in records:
        emp = await db.users.find_one({"id": r["employee_id"]}, {"_id": 0, "full_name": 1, "employee_number": 1})
        r["employee_name"] = emp["full_name"] if emp else "غير معروف"
        r["employee_number"] = emp["employee_number"] if emp else ""
    return records

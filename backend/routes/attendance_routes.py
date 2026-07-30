from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel
from routes.auth_routes import get_current_user
from models import UserRole
from utils import log_audit
from datetime import datetime, timezone, date
import uuid
from typing import Optional, List

router = APIRouter(prefix="/attendance", tags=["attendance"])

class CheckInRequest(BaseModel):
    notes: Optional[str] = None

class CheckOutRequest(BaseModel):
    notes: Optional[str] = None

@router.post("/check-in")
async def check_in(data: CheckInRequest, request: Request):
    db = request.state.db
    user = await get_current_user(request)
    
    today = datetime.now(timezone.utc).date().isoformat()
    existing = await db.attendance.find_one({"employee_id": user.id, "date": today}, {"_id": 0})
    if existing and existing.get("check_in"):
        raise HTTPException(status_code=400, detail=f"تم تسجيل الحضور مسبقاً اليوم في {existing['check_in']}")
    
    now = datetime.now(timezone.utc).isoformat()
    record = {
        "id": str(uuid.uuid4()),
        "employee_id": user.id,
        "date": today,
        "check_in": now,
        "check_out": None,
        "check_in_notes": data.notes,
        "check_out_notes": None,
        "verified_by_fingerprint": False,
        "created_at": now
    }
    await db.attendance.insert_one(record)
    await log_audit(db, user.id, "تسجيل_حضور", f"وقت الحضور: {now}", request)
    return {"message": "تم تسجيل الحضور بنجاح", "check_in": now}

@router.post("/check-out")
async def check_out(data: CheckOutRequest, request: Request):
    db = request.state.db
    user = await get_current_user(request)
    
    today = datetime.now(timezone.utc).date().isoformat()
    record = await db.attendance.find_one({"employee_id": user.id, "date": today}, {"_id": 0})
    if not record:
        raise HTTPException(status_code=400, detail="يجب تسجيل الحضور أولاً")
    if record.get("check_out"):
        raise HTTPException(status_code=400, detail=f"تم تسجيل الانصراف مسبقاً في {record['check_out']}")
    
    now = datetime.now(timezone.utc).isoformat()
    await db.attendance.update_one(
        {"id": record["id"]},
        {"$set": {"check_out": now, "check_out_notes": data.notes}}
    )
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

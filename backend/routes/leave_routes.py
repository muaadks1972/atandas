from fastapi import APIRouter, HTTPException, Request, UploadFile, File
from pydantic import BaseModel
from models import LeaveRequestCreate, LeaveRequestResponse, ApprovalRequest, LeaveStatus, UserRole
from routes.auth_routes import get_current_user
from routes.attendance_routes import register_checkout
from utils import log_audit, create_notification, ensure_monthly_credit
import uuid
from datetime import datetime, timezone
from typing import List, Optional
import os
import shutil
from pathlib import Path

router = APIRouter(prefix="/leave-requests", tags=["leave-requests"])

UPLOAD_DIR = Path("/app/uploads")
UPLOAD_DIR.mkdir(exist_ok=True)

EARLY_DEPARTURE_TYPE = "مغادرة_مبكرة"
DEFAULT_HOURS_PER_LEAVE_DAY = 7


async def _get_hours_per_leave_day(db) -> float:
    settings = await db.settings.find_one({"id": "app_settings"}, {"_id": 0}) or {}
    try:
        val = float(settings.get("hours_per_leave_day") or DEFAULT_HOURS_PER_LEAVE_DAY)
        if val <= 0:
            return DEFAULT_HOURS_PER_LEAVE_DAY
        return val
    except (TypeError, ValueError):
        return DEFAULT_HOURS_PER_LEAVE_DAY


async def _apply_early_departure_deduction(db, employee_id: str, ym: str):
    """Recompute early-departure day deductions for one employee for a given YYYY-MM.
    Sums approved early-departure hours in the month, deducts floor(total_hours / threshold)
    days from annual balance (compared to what was already deducted for this month).
    Threshold is read from app settings (hours_per_leave_day, default 7).
    Idempotent; safe to call after every approval or rejection touching the month.
    """
    hours_per_day = await _get_hours_per_leave_day(db)
    state_key = f"{employee_id}:{ym}"
    state_doc = await db.early_departure_state.find_one({"key": state_key}, {"_id": 0}) or {}
    previously_deducted = int(state_doc.get("deducted_days", 0))

    # Sum approved hours for this employee in this month
    cursor = db.leave_requests.find(
        {
            "employee_id": employee_id,
            "leave_type": EARLY_DEPARTURE_TYPE,
            "status": LeaveStatus.APPROVED_FINAL.value,
            "start_date": {"$regex": f"^{ym}"},
        },
        {"_id": 0, "hours": 1},
    )
    total_hours = 0.0
    async for r in cursor:
        try:
            total_hours += float(r.get("hours") or 0)
        except (TypeError, ValueError):
            continue

    target_days = int(total_hours // hours_per_day)
    diff = target_days - previously_deducted

    if diff > 0:
        await ensure_monthly_credit(db, employee_id)
        fresh = await db.users.find_one({"id": employee_id}, {"_id": 0})
        current = (fresh.get("leave_balances") or {}).get("annual", 0) if fresh else 0
        new_balance = max(0, current - diff)
        await db.users.update_one({"id": employee_id}, {"$set": {"leave_balances.annual": new_balance}})
    elif diff < 0:
        # refund because approved hours dropped (rejection/cancel)
        refund = -diff
        fresh = await db.users.find_one({"id": employee_id}, {"_id": 0})
        current = (fresh.get("leave_balances") or {}).get("annual", 0) if fresh else 0
        await db.users.update_one({"id": employee_id}, {"$set": {"leave_balances.annual": current + refund}})

    await db.early_departure_state.update_one(
        {"key": state_key},
        {"$set": {"key": state_key, "employee_id": employee_id, "ym": ym, "deducted_days": target_days, "last_total_hours": total_hours, "hours_per_day": hours_per_day}},
        upsert=True,
    )

    return {"total_hours": total_hours, "target_days": target_days, "previously_deducted": previously_deducted, "hours_per_day": hours_per_day}


@router.get("/early-departure-summary")
async def early_departure_summary(request: Request, month: Optional[str] = None):
    """Return current user's early-departure summary for a month.
    month = 'YYYY-MM' (defaults to current month)."""
    db = request.state.db
    user = await get_current_user(request)
    ym = month or datetime.now(timezone.utc).strftime("%Y-%m")
    hours_per_day = await _get_hours_per_leave_day(db)

    cursor = db.leave_requests.find(
        {
            "employee_id": user.id,
            "leave_type": EARLY_DEPARTURE_TYPE,
            "start_date": {"$regex": f"^{ym}"},
        },
        {"_id": 0, "hours": 1, "status": 1, "start_date": 1},
    )
    approved_hours = 0.0
    pending_hours = 0.0
    approved_count = 0
    pending_count = 0
    async for r in cursor:
        h = float(r.get("hours") or 0)
        if r.get("status") == LeaveStatus.APPROVED_FINAL.value:
            approved_hours += h
            approved_count += 1
        elif r.get("status") in (LeaveStatus.PENDING.value, LeaveStatus.APPROVED_MANAGER.value, LeaveStatus.APPROVED_DEPARTMENT.value):
            pending_hours += h
            pending_count += 1

    deducted_days = int(approved_hours // hours_per_day)
    remainder_hours = round(approved_hours - deducted_days * hours_per_day, 2)
    hours_until_next_day = round(hours_per_day - remainder_hours, 2)
    return {
        "month": ym,
        "hours_per_leave_day": hours_per_day,
        "approved_hours": round(approved_hours, 2),
        "pending_hours": round(pending_hours, 2),
        "approved_count": approved_count,
        "pending_count": pending_count,
        "deducted_days": deducted_days,
        "remainder_hours": remainder_hours,
        "hours_until_next_day": hours_until_next_day,
    }


# --- Admin-office submit-for-employees ---
SUBMIT_FOR_ROLES = (
    UserRole.SECTION_ADMIN,
    UserRole.DEPARTMENT_ADMIN,
    UserRole.SENIOR_MANAGEMENT,
    UserRole.ADMIN,
)


class SubmitForRequest(BaseModel):
    employee_ids: list
    leave_type: str
    start_date: str
    end_date: str
    days_count: int
    hours: Optional[float] = None
    reason: Optional[str] = None
    order_number: Optional[str] = None
    destination: Optional[str] = None


@router.post("/submit-for")
async def submit_leave_for_employees(data: SubmitForRequest, request: Request):
    """Admin-office endpoint (section/department admin offices) — submits a PENDING
    leave request on behalf of one or many employees. Routed to the DEPARTMENT MANAGER
    for approval (section-manager stage is skipped).
    """
    db = request.state.db
    user = await get_current_user(request)
    if user.role not in SUBMIT_FOR_ROLES:
        raise HTTPException(status_code=403, detail="هذه العملية متاحة للمكاتب الإدارية فقط")

    if not data.employee_ids:
        raise HTTPException(status_code=400, detail="اختر موظفاً واحداً على الأقل")

    hours_value = None
    if data.leave_type == EARLY_DEPARTURE_TYPE:
        if data.hours is None or data.hours <= 0 or data.hours > 8:
            raise HTTPException(status_code=400, detail="عدد ساعات المغادرة المبكرة يجب أن يكون بين 0.5 و 8")
        hours_value = float(data.hours)

    now_iso = datetime.now(timezone.utc).isoformat()
    created_ids = []
    failed = []

    for emp_id in data.employee_ids:
        try:
            employee = await db.users.find_one({"id": emp_id}, {"_id": 0})
            if not employee:
                failed.append({"employee_id": emp_id, "detail": "الموظف غير موجود"})
                continue

            leave_request_id = str(uuid.uuid4())
            leave_request = {
                "id": leave_request_id,
                "employee_id": emp_id,
                "leave_type": data.leave_type,
                "start_date": data.start_date,
                "end_date": data.end_date,
                "days_count": data.days_count,
                "hours": hours_value,
                "reason": data.reason,
                "order_number": data.order_number,
                "destination": data.destination,
                "attachment_url": None,
                "status": LeaveStatus.PENDING.value,
                "approved_by": None,
                "rejection_reason": None,
                "created_at": now_iso,
                "updated_at": now_iso,
                "submitted_by": user.id,
                "submitted_by_role": user.role.value,
                "routing": "department_manager",  # skip section-manager stage
            }
            await db.leave_requests.insert_one(leave_request)
            created_ids.append(leave_request_id)

            # Notify the employee
            await create_notification(
                db, emp_id, "طلب_مقدم_بالنيابة",
                f"قدّم مكتب {user.role.value.replace('_', ' ')} طلب إجازة نيابةً عنك: {data.leave_type} من {data.start_date} إلى {data.end_date}"
            )

            # Notify the department manager(s) of the employee's department (if known)
            if employee.get("department_id"):
                dept_mgrs = await db.users.find(
                    {"role": UserRole.DEPARTMENT_MANAGER.value, "department_id": employee["department_id"]},
                    {"_id": 0, "id": 1}
                ).to_list(None)
                for m in dept_mgrs:
                    await create_notification(
                        db, m["id"], "طلب_للمراجعة",
                        f"طلب إجازة بحاجة لمراجعتك من {user.full_name}: {employee['full_name']} - {data.days_count} يوم"
                    )
        except Exception as e:
            failed.append({"employee_id": emp_id, "detail": str(e)})

    await log_audit(
        db, user.id, "تقديم_إجازة_بالنيابة",
        f"تقديم {len(created_ids)} طلب إجازة لموظفين (نوع: {data.leave_type})",
        request
    )
    return {
        "message": f"تم تقديم {len(created_ids)} من {len(data.employee_ids)} طلب",
        "created_ids": created_ids,
        "failed": failed,
    }


@router.post("", response_model=LeaveRequestResponse)
async def create_leave_request(
    request: Request,
    leave_data: LeaveRequestCreate
):
    db = request.state.db
    user = await get_current_user(request)
    
    leave_request_id = str(uuid.uuid4())

    # All leave requests go directly to PENDING. Attachment is optional for every type.
    initial_status = LeaveStatus.PENDING.value

    # Early departure requests use hours instead of a full day
    hours_value = None
    if leave_data.leave_type == "مغادرة_مبكرة":
        if leave_data.hours is None or leave_data.hours <= 0:
            raise HTTPException(status_code=400, detail="يجب تحديد عدد ساعات المغادرة المبكرة")
        if leave_data.hours > 8:
            raise HTTPException(status_code=400, detail="عدد الساعات يجب أن لا يتجاوز 8")
        hours_value = float(leave_data.hours)

    leave_request = {
        "id": leave_request_id,
        "employee_id": user.id,
        "leave_type": leave_data.leave_type,
        "start_date": leave_data.start_date,
        "end_date": leave_data.end_date,
        "days_count": leave_data.days_count,
        "hours": hours_value,
        "reason": leave_data.reason,
        "order_number": leave_data.order_number,
        "destination": leave_data.destination,
        "attachment_url": None,
        "status": initial_status,
        "approved_by": None,
        "rejection_reason": None,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "updated_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.leave_requests.insert_one(leave_request)
    
    await log_audit(db, user.id, "طلب_إجازة_جديد", f"نوع: {leave_data.leave_type}, من {leave_data.start_date} إلى {leave_data.end_date}", request)

    # Auto-register check-out at the same moment the request is sent to the manager
    await register_checkout(db, user.id, notes=f"انصراف تلقائي عند تقديم طلب إجازة ({leave_data.leave_type})", source="طلب_إجازة")

    # Notify direct manager
    if user.direct_manager_id:
        await create_notification(
            db,
            user.direct_manager_id,
            "طلب_إجازة_جديد",
            f"طلب إجازة جديد من {user.full_name} - {leave_data.leave_type}"
        )
    
    return LeaveRequestResponse(
        id=leave_request["id"],
        employee_id=leave_request["employee_id"],
        employee_name=user.full_name,
        leave_type=leave_data.leave_type,
        start_date=leave_request["start_date"],
        end_date=leave_request["end_date"],
        days_count=leave_request["days_count"],
        hours=leave_request.get("hours"),
        reason=leave_request["reason"],
        order_number=leave_request.get("order_number"),
        destination=leave_request.get("destination"),
        status=initial_status,
        approved_by=None,
        approver_name=None,
        rejection_reason=None,
        created_at=datetime.fromisoformat(leave_request["created_at"]),
        updated_at=datetime.fromisoformat(leave_request["updated_at"])
    )

@router.post("/{request_id}/upload")
async def upload_attachment(
    request_id: str,
    request: Request,
    file: UploadFile
):
    db = request.state.db
    user = await get_current_user(request)
    
    leave_req = await db.leave_requests.find_one({"id": request_id, "employee_id": user.id}, {"_id": 0})
    if not leave_req:
        raise HTTPException(status_code=404, detail="الطلب غير موجود")
    
    # Validate file type
    allowed_extensions = {'.pdf', '.png', '.jpg', '.jpeg', '.webp'}
    file_ext = os.path.splitext(file.filename)[1].lower()
    if file_ext not in allowed_extensions:
        raise HTTPException(status_code=400, detail="نوع الملف غير مسموح. يُسمح فقط: PDF, PNG, JPG")
    
    file_name = f"{request_id}{file_ext}"
    file_path = UPLOAD_DIR / file_name
    
    # Read with size limit (5MB)
    contents = await file.read()
    if len(contents) > 5 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="حجم الملف يتجاوز 5 ميجابايت")
    
    with open(file_path, "wb") as buffer:
        buffer.write(contents)
    
    # If this was pending_attachment (official duty), promote to PENDING and notify manager
    update_fields = {"attachment_url": f"/api/uploads/{file_name}"}
    if leave_req.get("status") == LeaveStatus.PENDING_ATTACHMENT.value:
        update_fields["status"] = LeaveStatus.PENDING.value
        update_fields["updated_at"] = datetime.now(timezone.utc).isoformat()

        # Auto check-out at the moment the request effectively reaches the manager
        await register_checkout(db, user.id, notes="انصراف تلقائي عند إرسال طلب واجب رسمي", source="طلب_إجازة")

        if user.direct_manager_id:
            await create_notification(
                db,
                user.direct_manager_id,
                "طلب_إجازة_جديد",
                f"طلب واجب رسمي جديد من {user.full_name}"
            )
    
    await db.leave_requests.update_one({"id": request_id}, {"$set": update_fields})
    
    return {"message": "تم رفع المرفق بنجاح", "file_url": f"/api/uploads/{file_name}"}

@router.get("", response_model=List[LeaveRequestResponse])
async def get_leave_requests(
    request: Request,
    status: Optional[str] = None
):
    db = request.state.db
    user = await get_current_user(request)
    
    query = {}
    
    if user.role == UserRole.EMPLOYEE:
        query["employee_id"] = user.id
    elif user.role in (UserRole.SECTION_MANAGER, UserRole.SECTION_ADMIN):
        section_employees = await db.users.find({"section_id": user.section_id}, {"_id": 0, "id": 1}).to_list(None) if user.section_id else []
        employee_ids = [emp["id"] for emp in section_employees]
        query["employee_id"] = {"$in": employee_ids}
    elif user.role in (UserRole.DEPARTMENT_MANAGER, UserRole.DEPARTMENT_ADMIN):
        dept_employees = await db.users.find({"department_id": user.department_id}, {"_id": 0, "id": 1}).to_list(None) if user.department_id else []
        employee_ids = [emp["id"] for emp in dept_employees]
        query["employee_id"] = {"$in": employee_ids}
    elif user.role in (UserRole.SENIOR_MANAGEMENT, UserRole.ADMIN):
        pass

    if status:
        query["status"] = status
    
    requests = await db.leave_requests.find(query, {"_id": 0}).sort("created_at", -1).to_list(None)
    
    result = []
    for req in requests:
        emp = await db.users.find_one({"id": req["employee_id"]}, {"_id": 0, "full_name": 1, "department_id": 1, "section_id": 1})
        approver_name = None
        if req.get("approved_by"):
            approver = await db.users.find_one({"id": req["approved_by"]}, {"_id": 0, "full_name": 1})
            approver_name = approver["full_name"] if approver else None

        submitted_by_name = None
        if req.get("submitted_by"):
            sub = await db.users.find_one({"id": req["submitted_by"]}, {"_id": 0, "full_name": 1})
            submitted_by_name = sub["full_name"] if sub else None

        # Enrich with section manager + department manager names
        section_mgr_name = None
        dept_mgr_name = None
        if emp:
            if emp.get("section_id"):
                sec = await db.sections.find_one({"id": emp["section_id"]}, {"_id": 0, "manager_id": 1})
                if sec and sec.get("manager_id"):
                    smu = await db.users.find_one({"id": sec["manager_id"]}, {"_id": 0, "full_name": 1})
                    if smu:
                        section_mgr_name = smu["full_name"]
                if not section_mgr_name:
                    fallback = await db.users.find_one(
                        {"role": UserRole.SECTION_MANAGER.value, "section_id": emp["section_id"]},
                        {"_id": 0, "full_name": 1}
                    )
                    if fallback:
                        section_mgr_name = fallback["full_name"]
            if emp.get("department_id"):
                dept = await db.departments.find_one({"id": emp["department_id"]}, {"_id": 0, "manager_id": 1})
                if dept and dept.get("manager_id"):
                    dmu = await db.users.find_one({"id": dept["manager_id"]}, {"_id": 0, "full_name": 1})
                    if dmu:
                        dept_mgr_name = dmu["full_name"]
                if not dept_mgr_name:
                    fallback = await db.users.find_one(
                        {"role": UserRole.DEPARTMENT_MANAGER.value, "department_id": emp["department_id"]},
                        {"_id": 0, "full_name": 1}
                    )
                    if fallback:
                        dept_mgr_name = fallback["full_name"]

        result.append(LeaveRequestResponse(
            id=req["id"],
            employee_id=req["employee_id"],
            employee_name=emp["full_name"] if emp else "غير معروف",
            leave_type=req["leave_type"],
            start_date=req["start_date"],
            end_date=req["end_date"],
            days_count=req["days_count"],
            hours=req.get("hours"),
            reason=req["reason"],
            order_number=req.get("order_number"),
            destination=req.get("destination"),
            attachment_url=req.get("attachment_url"),
            status=req["status"],
            submitted_by=req.get("submitted_by"),
            submitted_by_name=submitted_by_name,
            submitted_by_role=req.get("submitted_by_role"),
            approvals=req.get("approvals") or [],
            section_manager_name=section_mgr_name,
            department_manager_name=dept_mgr_name,
            approved_by=req.get("approved_by"),
            approver_name=approver_name,
            rejection_reason=req.get("rejection_reason"),
            created_at=datetime.fromisoformat(req["created_at"]),
            updated_at=datetime.fromisoformat(req["updated_at"])
        ))
    
    return result

@router.post("/{request_id}/approve")
async def approve_or_reject_request(
    request_id: str,
    approval_data: ApprovalRequest,
    request: Request
):
    db = request.state.db
    user = await get_current_user(request)
    
    if user.role == UserRole.EMPLOYEE:
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية الموافقة")
    
    leave_req = await db.leave_requests.find_one({"id": request_id}, {"_id": 0})
    if not leave_req:
        raise HTTPException(status_code=404, detail="الطلب غير موجود")
    
    if leave_req.get("status") in (LeaveStatus.APPROVED_FINAL.value, LeaveStatus.REJECTED.value):
        raise HTTPException(status_code=400, detail="تم البت في هذا الطلب مسبقاً")
    
    employee = await db.users.find_one({"id": leave_req["employee_id"]}, {"_id": 0})
    if not employee:
        raise HTTPException(status_code=404, detail="الموظف غير موجود")
    
    days = leave_req["days_count"]
    current_status = leave_req.get("status")
    
    if approval_data.approved:
        # Multi-level approval logic based on role + days
        # <=7 days: section manager only  
        # 8-14 days: section manager -> department manager
        # >14 days: section -> department -> senior management
        # ADMIN/SENIOR can final-approve directly
        
        if user.role in (UserRole.ADMIN, UserRole.SENIOR_MANAGEMENT):
            new_status = LeaveStatus.APPROVED_FINAL.value
        else:
            # Read per-unit approval settings (dept + section)
            dept_settings = {}
            section_settings = {}
            if employee.get("department_id"):
                dept_doc = await db.departments.find_one({"id": employee["department_id"]}, {"_id": 0, "skip_section_stage": 1, "skip_senior_stage": 1}) or {}
                dept_settings = {"skip_section_stage": dept_doc.get("skip_section_stage", False), "skip_senior_stage": dept_doc.get("skip_senior_stage", False)}
            if employee.get("section_id"):
                sec_doc = await db.sections.find_one({"id": employee["section_id"]}, {"_id": 0, "skip_section_stage": 1, "skip_senior_stage": 1}) or {}
                section_settings = {"skip_section_stage": sec_doc.get("skip_section_stage", False), "skip_senior_stage": sec_doc.get("skip_senior_stage", False)}
            # Effective flags: section overrides dept when present
            eff_skip_senior = section_settings.get("skip_senior_stage") if section_settings else dept_settings.get("skip_senior_stage", False)

            if user.role == UserRole.SECTION_MANAGER:
                if current_status != LeaveStatus.PENDING.value:
                    raise HTTPException(status_code=400, detail="ليس دورك في هذه المرحلة")
                if days <= 7 or eff_skip_senior:
                    new_status = LeaveStatus.APPROVED_FINAL.value
                else:
                    new_status = LeaveStatus.APPROVED_MANAGER.value
            elif user.role == UserRole.DEPARTMENT_MANAGER:
                if current_status not in (LeaveStatus.PENDING.value, LeaveStatus.APPROVED_MANAGER.value):
                    raise HTTPException(status_code=400, detail="ليس دورك في هذه المرحلة")
                if days <= 14 or eff_skip_senior:
                    new_status = LeaveStatus.APPROVED_FINAL.value
                else:
                    new_status = LeaveStatus.APPROVED_DEPARTMENT.value
            else:
                raise HTTPException(status_code=403, detail="ليس لديك صلاحية الموافقة")
        
        # If final, deduct balance only if this leave type deducts from balance
        if new_status == LeaveStatus.APPROVED_FINAL.value:
            settings = await db.settings.find_one({"id": "app_settings"}, {"_id": 0}) or {}
            leave_types = settings.get("leave_types", [])
            type_def = next((t for t in leave_types if t.get("name") == leave_req["leave_type"]), None)
            deducts = type_def.get("deducts_from_balance", True) if type_def else True
            if deducts:
                # Ensure balance has been credited monthly, then deduct from annual pool
                await ensure_monthly_credit(db, employee["id"])
                fresh = await db.users.find_one({"id": employee["id"]}, {"_id": 0})
                current = (fresh.get("leave_balances") or {}).get("annual", 0)
                new_balance = current - days
                await db.users.update_one(
                    {"id": employee["id"]},
                    {"$set": {"leave_balances.annual": max(0, new_balance)}}
                )
            await create_notification(
                db, leave_req["employee_id"], "موافقة_إجازة",
                f"✅ الموافقة النهائية من {user.full_name} ({user.role.value.replace('_',' ')}) على طلبك من {leave_req['start_date']} إلى {leave_req['end_date']}"
            )
        else:
            # Intermediate approval - notify employee of THIS approver + notify next-level approver
            next_role_msg = "رئيس القسم" if new_status == LeaveStatus.APPROVED_MANAGER.value else "الإدارة العليا"
            await create_notification(
                db, leave_req["employee_id"], "موافقة_إجازة_مرحلية",
                f"✅ وافق {user.full_name} ({user.role.value.replace('_',' ')}) على طلبك، وأُحيل إلى {next_role_msg}"
            )
            # Notify next-level managers
            next_role = UserRole.DEPARTMENT_MANAGER if new_status == LeaveStatus.APPROVED_MANAGER.value else UserRole.SENIOR_MANAGEMENT
            next_managers = await db.users.find({"role": next_role.value}, {"_id": 0, "id": 1}).to_list(None)
            for mgr in next_managers:
                await create_notification(
                    db, mgr["id"], "طلب_للمراجعة",
                    f"طلب إجازة يحتاج مراجعتك: {employee['full_name']} - {days} يوم"
                )
        
        await log_audit(db, user.id, "موافقة_إجازة", f"الموافقة على طلب إجازة للموظف {employee['full_name']} (حالة جديدة: {new_status})", request)
    else:
        new_status = LeaveStatus.REJECTED.value
        await create_notification(
            db, leave_req["employee_id"], "رفض_إجازة",
            f"تم رفض طلب إجازتك. السبب: {approval_data.rejection_reason or 'غير محدد'}"
        )
        await log_audit(db, user.id, "رفض_إجازة", f"رفض طلب إجازة للموظف {employee['full_name']}", request)
    
    await db.leave_requests.update_one(
        {"id": request_id},
        {
            "$set": {
                "status": new_status,
                "approved_by": user.id,
                "rejection_reason": approval_data.rejection_reason,
                "updated_at": datetime.now(timezone.utc).isoformat()
            },
            "$push": {
                "approvals": {
                    "by": user.id,
                    "by_name": user.full_name,
                    "role": user.role.value,
                    "action": "approve" if approval_data.approved else "reject",
                    "new_status": new_status,
                    "note": approval_data.rejection_reason,
                    "at": datetime.now(timezone.utc).isoformat(),
                }
            }
        }
    )

    # Recompute early-departure hours -> days deduction when finalizing an early-departure request
    if leave_req["leave_type"] == EARLY_DEPARTURE_TYPE and new_status in (
        LeaveStatus.APPROVED_FINAL.value, LeaveStatus.REJECTED.value
    ):
        ym = (leave_req.get("start_date") or "")[:7]
        if ym:
            await _apply_early_departure_deduction(db, leave_req["employee_id"], ym)
    
    return {"message": "تم تحديث حالة الطلب بنجاح", "status": new_status}


class ExtendRequest(BaseModel):
    new_end_date: str
    additional_days: int
    reason: str

class CancelRequest(BaseModel):
    reason: Optional[str] = None

class OnBehalfLeaveRequest(BaseModel):
    employee_id: str
    leave_type: str
    start_date: str
    end_date: str
    days_count: int
    reason: str
    order_number: Optional[str] = None
    destination: Optional[str] = None

@router.post("/{request_id}/extend")
async def extend_leave(request_id: str, data: ExtendRequest, request: Request):
    db = request.state.db
    user = await get_current_user(request)
    
    leave_req = await db.leave_requests.find_one({"id": request_id, "employee_id": user.id}, {"_id": 0})
    if not leave_req:
        raise HTTPException(status_code=404, detail="الطلب غير موجود")
    if leave_req["status"] != LeaveStatus.APPROVED_FINAL.value:
        raise HTTPException(status_code=400, detail="لا يمكن تمديد إجازة غير معتمدة")
    
    # Create a new leave request for the extension (goes through approval)
    new_id = str(uuid.uuid4())
    original_end = leave_req["end_date"]
    now = datetime.now(timezone.utc).isoformat()
    ext_request = {
        "id": new_id,
        "employee_id": user.id,
        "leave_type": leave_req["leave_type"],
        "start_date": original_end,
        "end_date": data.new_end_date,
        "days_count": data.additional_days,
        "reason": f"تمديد إجازة سابقة - {data.reason}",
        "order_number": None,
        "destination": None,
        "attachment_url": None,
        "status": LeaveStatus.PENDING.value,
        "approved_by": None,
        "rejection_reason": None,
        "created_at": now,
        "updated_at": now,
        "is_extension_of": request_id
    }
    await db.leave_requests.insert_one(ext_request)
    await log_audit(db, user.id, "طلب_تمديد", f"تمديد إجازة {request_id} بـ {data.additional_days} يوم", request)
    
    if user.direct_manager_id:
        await create_notification(db, user.direct_manager_id, "طلب_تمديد", f"طلب تمديد إجازة من {user.full_name}")
    
    return {"message": "تم تقديم طلب التمديد", "new_request_id": new_id}

@router.post("/{request_id}/cancel")
async def cancel_leave(request_id: str, data: CancelRequest, request: Request):
    db = request.state.db
    user = await get_current_user(request)
    
    leave_req = await db.leave_requests.find_one({"id": request_id, "employee_id": user.id}, {"_id": 0})
    if not leave_req:
        raise HTTPException(status_code=404, detail="الطلب غير موجود")
    if leave_req["status"] not in (LeaveStatus.APPROVED_FINAL.value, LeaveStatus.PENDING.value, LeaveStatus.APPROVED_MANAGER.value, LeaveStatus.APPROVED_DEPARTMENT.value):
        raise HTTPException(status_code=400, detail="لا يمكن قطع هذا الطلب")
    
    # Refund the leave balance if it was already deducted
    if leave_req["status"] == LeaveStatus.APPROVED_FINAL.value:
        settings = await db.settings.find_one({"id": "app_settings"}, {"_id": 0}) or {}
        leave_types = settings.get("leave_types", [])
        type_def = next((t for t in leave_types if t.get("name") == leave_req["leave_type"]), None)
        deducts = type_def.get("deducts_from_balance", True) if type_def else True
        if deducts:
            employee = await db.users.find_one({"id": user.id}, {"_id": 0})
            current = (employee.get("leave_balances") or {}).get("annual", 0) if employee else 0
            new_balance = current + leave_req["days_count"]
            await db.users.update_one({"id": user.id}, {"$set": {"leave_balances.annual": new_balance}})
    
    await db.leave_requests.update_one(
        {"id": request_id},
        {
            "$set": {
                "status": LeaveStatus.CANCELLED.value,
                "rejection_reason": f"قطع بواسطة الموظف: {data.reason or 'العودة المبكرة'}",
                "updated_at": datetime.now(timezone.utc).isoformat()
            },
            "$push": {
                "approvals": {
                    "by": user.id,
                    "by_name": user.full_name,
                    "role": user.role.value,
                    "action": "cancel",
                    "new_status": LeaveStatus.CANCELLED.value,
                    "note": data.reason,
                    "at": datetime.now(timezone.utc).isoformat(),
                }
            }
        }
    )
    await log_audit(db, user.id, "قطع_إجازة", f"قطع طلب {request_id}", request)

    # Recompute early-departure deductions when cancelling an early-departure request
    if leave_req["leave_type"] == EARLY_DEPARTURE_TYPE:
        ym = (leave_req.get("start_date") or "")[:7]
        if ym:
            await _apply_early_departure_deduction(db, user.id, ym)
    
    # Notify manager
    if user.direct_manager_id:
        await create_notification(db, user.direct_manager_id, "قطع_إجازة", f"{user.full_name} قطع إجازته وعاد للعمل")
    
    return {"message": "تم قطع الإجازة بنجاح"}

@router.post("/on-behalf")
async def create_on_behalf(data: OnBehalfLeaveRequest, request: Request):
    db = request.state.db
    user = await get_current_user(request)
    
    if user.role not in (UserRole.SECTION_MANAGER, UserRole.DEPARTMENT_MANAGER, UserRole.SENIOR_MANAGEMENT, UserRole.ADMIN):
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية تقديم طلب نيابة عن موظف")
    
    employee = await db.users.find_one({"id": data.employee_id}, {"_id": 0})
    if not employee:
        raise HTTPException(status_code=404, detail="الموظف غير موجود")
    
    now = datetime.now(timezone.utc).isoformat()
    leave_request_id = str(uuid.uuid4())
    leave_request = {
        "id": leave_request_id,
        "employee_id": data.employee_id,
        "leave_type": data.leave_type,
        "start_date": data.start_date,
        "end_date": data.end_date,
        "days_count": data.days_count,
        "reason": data.reason,
        "order_number": data.order_number,
        "destination": data.destination,
        "attachment_url": None,
        "status": LeaveStatus.APPROVED_FINAL.value,  # Manager creates & auto-approves
        "approved_by": user.id,
        "rejection_reason": None,
        "created_at": now,
        "updated_at": now,
        "created_on_behalf_by": user.id
    }
    await db.leave_requests.insert_one(leave_request)
    
    # Deduct balance only if this type deducts from balance
    settings = await db.settings.find_one({"id": "app_settings"}, {"_id": 0}) or {}
    leave_types = settings.get("leave_types", [])
    type_def = next((t for t in leave_types if t.get("name") == data.leave_type), None)
    deducts = type_def.get("deducts_from_balance", True) if type_def else True
    if deducts:
        await ensure_monthly_credit(db, data.employee_id)
        fresh = await db.users.find_one({"id": data.employee_id}, {"_id": 0})
        current = (fresh.get("leave_balances") or {}).get("annual", 0)
        new_balance = current - data.days_count
        await db.users.update_one(
            {"id": data.employee_id},
            {"$set": {"leave_balances.annual": max(0, new_balance)}}
        )
    
    await create_notification(
        db, data.employee_id, "إجازة_نيابة",
        f"تم إضافة إجازة لك نيابة عنك من قبل {user.full_name}: {data.start_date} إلى {data.end_date}"
    )
    await log_audit(db, user.id, "إضافة_إجازة_نيابة", f"إضافة إجازة نيابة عن الموظف {employee['full_name']}", request)
    
    return {"message": "تم إضافة الإجازة نيابة عن الموظف بنجاح", "request_id": leave_request_id}



class BulkApprovalRequest(BaseModel):
    request_ids: list
    approved: bool
    rejection_reason: Optional[str] = None


@router.post("/bulk-approve")
async def bulk_approve_or_reject(data: BulkApprovalRequest, request: Request):
    """Approve or reject multiple leave requests in one shot.
    Iterates each id through the same logic as the single approve endpoint,
    collecting per-item success/error so the UI can show a summary."""
    db = request.state.db
    user = await get_current_user(request)
    if user.role == UserRole.EMPLOYEE:
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية")

    if not data.request_ids:
        raise HTTPException(status_code=400, detail="لا توجد طلبات")
    if not data.approved and not (data.rejection_reason or "").strip():
        raise HTTPException(status_code=400, detail="سبب الرفض مطلوب")

    results = {"success": [], "failed": []}
    single_body = ApprovalRequest(approved=data.approved, rejection_reason=data.rejection_reason)
    for rid in data.request_ids:
        try:
            res = await approve_or_reject_request(rid, single_body, request)
            results["success"].append({"id": rid, "status": res.get("status")})
        except HTTPException as e:
            results["failed"].append({"id": rid, "detail": e.detail})
        except Exception as e:
            results["failed"].append({"id": rid, "detail": str(e)})
    return {
        "message": f"تمت معالجة {len(results['success'])} من {len(data.request_ids)} طلب",
        "results": results,
    }


@router.get("/balance-history")
async def balance_history(request: Request, year: Optional[int] = None):
    """Return current user's balance-affecting events for a year.
    Derived from: approved leave_requests (that deduct from balance) + early-departure
    monthly deductions from db.early_departure_state.
    """
    db = request.state.db
    user = await get_current_user(request)
    yr = year or datetime.now(timezone.utc).year
    year_prefix = f"{yr}-"

    # Read leave types config to know which types deduct
    settings = await db.settings.find_one({"id": "app_settings"}, {"_id": 0}) or {}
    leave_types = settings.get("leave_types", [])
    deducts_map = {t.get("name"): t.get("deducts_from_balance", True) for t in leave_types}

    events = []

    # Approved regular leave requests that deducted from balance (skip early departure)
    async for r in db.leave_requests.find(
        {
            "employee_id": user.id,
            "status": LeaveStatus.APPROVED_FINAL.value,
            "start_date": {"$regex": f"^{year_prefix}"},
        },
        {"_id": 0}
    ):
        ltype = r.get("leave_type")
        if ltype == EARLY_DEPARTURE_TYPE:
            continue
        deducts = deducts_map.get(ltype, True)
        if not deducts:
            continue
        days = int(r.get("days_count") or 0)
        if days <= 0:
            continue
        events.append({
            "date": r.get("start_date"),
            "type": "leave",
            "leave_type": ltype,
            "days_deducted": days,
            "reason": f"إجازة معتمدة: {ltype.replace('_', ' ')} ({r.get('start_date')} → {r.get('end_date')})",
            "detail": r.get("reason") or "",
        })

    # Early-departure monthly deductions
    async for s in db.early_departure_state.find(
        {"employee_id": user.id, "ym": {"$regex": f"^{year_prefix}"}},
        {"_id": 0}
    ):
        days = int(s.get("deducted_days") or 0)
        if days <= 0:
            continue
        events.append({
            "date": f"{s.get('ym')}-01",
            "type": "early_departure",
            "leave_type": "مغادرة_مبكرة",
            "days_deducted": days,
            "reason": f"خصم شهر {s.get('ym')}: {round(s.get('last_total_hours', 0), 2)} ساعة مغادرة مبكرة",
            "detail": f"القاعدة المطبقة: كل {s.get('hours_per_day', 7)} ساعات = يوم",
        })

    events.sort(key=lambda e: e["date"], reverse=True)
    total = sum(e["days_deducted"] for e in events)
    fresh = await db.users.find_one({"id": user.id}, {"_id": 0, "leave_balances": 1})
    current_balance = (fresh.get("leave_balances") or {}).get("annual", 0) if fresh else 0
    return {
        "year": yr,
        "total_deducted": total,
        "current_balance": current_balance,
        "events": events,
    }

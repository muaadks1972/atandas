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

    leave_request = {
        "id": leave_request_id,
        "employee_id": user.id,
        "leave_type": leave_data.leave_type,
        "start_date": leave_data.start_date,
        "end_date": leave_data.end_date,
        "days_count": leave_data.days_count,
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
    update_fields = {"attachment_url": f"/uploads/{file_name}"}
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
    
    return {"message": "تم رفع المرفق بنجاح", "file_url": f"/uploads/{file_name}"}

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
    elif user.role == UserRole.SECTION_MANAGER:
        section_employees = await db.users.find({"section_id": user.section_id}, {"_id": 0, "id": 1}).to_list(None)
        employee_ids = [emp["id"] for emp in section_employees]
        query["employee_id"] = {"$in": employee_ids}
    elif user.role == UserRole.DEPARTMENT_MANAGER:
        dept_employees = await db.users.find({"department_id": user.department_id}, {"_id": 0, "id": 1}).to_list(None)
        employee_ids = [emp["id"] for emp in dept_employees]
        query["employee_id"] = {"$in": employee_ids}
    elif user.role in (UserRole.SENIOR_MANAGEMENT, UserRole.ADMIN):
        pass

    if status:
        query["status"] = status
    
    requests = await db.leave_requests.find(query, {"_id": 0}).sort("created_at", -1).to_list(None)
    
    result = []
    for req in requests:
        emp = await db.users.find_one({"id": req["employee_id"]}, {"_id": 0, "full_name": 1})
        approver_name = None
        if req.get("approved_by"):
            approver = await db.users.find_one({"id": req["approved_by"]}, {"_id": 0, "full_name": 1})
            approver_name = approver["full_name"] if approver else None
        
        result.append(LeaveRequestResponse(
            id=req["id"],
            employee_id=req["employee_id"],
            employee_name=emp["full_name"] if emp else "غير معروف",
            leave_type=req["leave_type"],
            start_date=req["start_date"],
            end_date=req["end_date"],
            days_count=req["days_count"],
            reason=req["reason"],
            order_number=req.get("order_number"),
            destination=req.get("destination"),
            attachment_url=req.get("attachment_url"),
            status=req["status"],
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
        elif user.role == UserRole.SECTION_MANAGER:
            if current_status != LeaveStatus.PENDING.value:
                raise HTTPException(status_code=400, detail="ليس دورك في هذه المرحلة")
            if days <= 7:
                new_status = LeaveStatus.APPROVED_FINAL.value
            else:
                new_status = LeaveStatus.APPROVED_MANAGER.value
        elif user.role == UserRole.DEPARTMENT_MANAGER:
            if current_status not in (LeaveStatus.PENDING.value, LeaveStatus.APPROVED_MANAGER.value):
                raise HTTPException(status_code=400, detail="ليس دورك في هذه المرحلة")
            if days <= 14:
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
            }
        }
    )
    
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
        {"$set": {
            "status": LeaveStatus.CANCELLED.value,
            "rejection_reason": f"قطع بواسطة الموظف: {data.reason or 'العودة المبكرة'}",
            "updated_at": datetime.now(timezone.utc).isoformat()
        }}
    )
    await log_audit(db, user.id, "قطع_إجازة", f"قطع طلب {request_id}", request)
    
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

from fastapi import APIRouter, HTTPException, Request, UploadFile, File
from models import LeaveRequestCreate, LeaveRequestResponse, ApprovalRequest, LeaveStatus, UserRole
from routes.auth_routes import get_current_user
from utils import log_audit, create_notification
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
    
    # Official duty requires attachment - start as PENDING_ATTACHMENT
    is_official_duty = leave_data.leave_type.value == "واجب_رسمي"
    initial_status = LeaveStatus.PENDING_ATTACHMENT.value if is_official_duty else LeaveStatus.PENDING.value
    
    leave_request = {
        "id": leave_request_id,
        "employee_id": user.id,
        "leave_type": leave_data.leave_type.value,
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
    
    await log_audit(db, user.id, "طلب_إجازة_جديد", f"نوع: {leave_data.leave_type.value}, من {leave_data.start_date} إلى {leave_data.end_date}", request)
    
    # Only notify manager if the request is ready for review (not waiting for attachment)
    if user.direct_manager_id and not is_official_duty:
        await create_notification(
            db,
            user.direct_manager_id,
            "طلب_إجازة_جديد",
            f"طلب إجازة جديد من {user.full_name} - {leave_data.leave_type.value}"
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
        # Hide pending_attachment (not yet ready) from managers
        query["status"] = {"$ne": LeaveStatus.PENDING_ATTACHMENT.value}
    elif user.role == UserRole.DEPARTMENT_MANAGER:
        dept_employees = await db.users.find({"department_id": user.department_id}, {"_id": 0, "id": 1}).to_list(None)
        employee_ids = [emp["id"] for emp in dept_employees]
        query["employee_id"] = {"$in": employee_ids}
        query["status"] = {"$ne": LeaveStatus.PENDING_ATTACHMENT.value}
    elif user.role in (UserRole.SENIOR_MANAGEMENT, UserRole.ADMIN):
        query["status"] = {"$ne": LeaveStatus.PENDING_ATTACHMENT.value}
    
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
    
    if leave_req.get("status") == LeaveStatus.PENDING_ATTACHMENT.value:
        raise HTTPException(status_code=400, detail="الطلب بانتظار رفع المرفق من الموظف")
    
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
        
        # If final, deduct balance and notify employee
        if new_status == LeaveStatus.APPROVED_FINAL.value:
            leave_type_key = {"سنوية": "annual", "مرضية": "sick", "طارئة": "emergency"}.get(leave_req["leave_type"])
            if leave_type_key:
                new_balance = employee["leave_balances"][leave_type_key] - days
                await db.users.update_one(
                    {"id": employee["id"]},
                    {"$set": {f"leave_balances.{leave_type_key}": max(0, new_balance)}}
                )
            await create_notification(
                db, leave_req["employee_id"], "موافقة_إجازة",
                f"تمت الموافقة النهائية على طلب إجازتك من {leave_req['start_date']} إلى {leave_req['end_date']}"
            )
        else:
            # Notify next-level approver
            next_role_msg = "رئيس القسم" if new_status == LeaveStatus.APPROVED_MANAGER.value else "الإدارة العليا"
            await create_notification(
                db, leave_req["employee_id"], "تصعيد_إجازة",
                f"تمت الموافقة الأولية على طلبك، بانتظار موافقة {next_role_msg}"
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

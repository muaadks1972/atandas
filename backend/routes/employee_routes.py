from fastapi import APIRouter, HTTPException, Request, UploadFile, File
from pydantic import BaseModel
from models import UserCreate, UserResponse, UserRole, User
from routes.auth_routes import get_current_user
from auth import get_password_hash
from utils import log_audit, create_notification
from datetime import datetime, timezone
import uuid
import csv
import io
import re
from typing import List, Optional

router = APIRouter(prefix="/employees", tags=["employees"])


async def _next_employee_number(db) -> str:
    """Generate next unused 5-digit employee number (00001, 00002, ...). Non-editable, unique."""
    docs = await db.users.find({}, {"_id": 0, "employee_number": 1}).to_list(None)
    max_n = 0
    for d in docs:
        s = str(d.get("employee_number") or "")
        m = re.search(r"(\d+)$", s)
        if m:
            n = int(m.group(1))
            if n > max_n:
                max_n = n
    return f"{max_n + 1:05d}"


@router.post("", response_model=UserResponse)
async def create_employee(
    user_data: UserCreate,
    request: Request
):
    db = request.state.db
    admin = await get_current_user(request)
    if admin.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية إضافة موظفين")
    
    existing = await db.users.find_one({"username": user_data.username}, {"_id": 0})
    if existing:
        raise HTTPException(status_code=400, detail="اسم المستخدم مستخدم بالفعل")

    # Employee number is ALWAYS auto-generated. Any client-supplied value is ignored.
    employee_number = await _next_employee_number(db)

    user = User(
        id=str(uuid.uuid4()),
        full_name=user_data.full_name,
        employee_number=employee_number,
        username=user_data.username,
        email=user_data.email,
        password_hash=get_password_hash(user_data.password),
        plain_password=user_data.password,
        role=user_data.role,
        department_id=user_data.department_id,
        section_id=user_data.section_id,
        direct_manager_id=user_data.direct_manager_id,
        work_type=user_data.work_type,
        leave_balances={"annual": user_data.initial_annual_balance, "sick": 0, "emergency": 0},
        balance_last_credit=datetime.now(timezone.utc).isoformat()
    )
    
    doc = user.model_dump()
    doc['created_at'] = doc['created_at'].isoformat()
    await db.users.insert_one(doc)
    
    await log_audit(db, admin.id, "إضافة_موظف", f"إضافة موظف جديد: {user.full_name} (رصيد ابتدائي: {user_data.initial_annual_balance} يوم)", request)
    
    return UserResponse(
        id=user.id,
        full_name=user.full_name,
        employee_number=user.employee_number,
        username=user.username,
        email=user.email,
        plain_password=user.plain_password,
        role=user.role,
        department_id=user.department_id,
        section_id=user.section_id,
        direct_manager_id=user.direct_manager_id,
        work_type=user.work_type,
        leave_balances=user.leave_balances,
        balance_last_credit=user.balance_last_credit,
        is_active=user.is_active
    )

@router.get("", response_model=List[UserResponse])
async def get_employees(
    request: Request
):
    db = request.state.db
    user = await get_current_user(request)

    allowed_roles = {
        UserRole.ADMIN,
        UserRole.SENIOR_MANAGEMENT,
        UserRole.DEPARTMENT_MANAGER,
        UserRole.SECTION_MANAGER,
        UserRole.DEPARTMENT_ADMIN,
        UserRole.SECTION_ADMIN,
    }
    if user.role not in allowed_roles:
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية عرض الموظفين")

    projection = {"_id": 0, "password_hash": 0}
    # Only admin sees plain_password; hide from everyone else
    if user.role != UserRole.ADMIN:
        projection["plain_password"] = 0

    # Scope for non-super roles
    query = {}
    if user.role in (UserRole.DEPARTMENT_ADMIN, UserRole.DEPARTMENT_MANAGER):
        if user.department_id:
            query["department_id"] = user.department_id
    elif user.role in (UserRole.SECTION_ADMIN, UserRole.SECTION_MANAGER):
        if user.section_id:
            query["section_id"] = user.section_id
        elif user.department_id:
            query["department_id"] = user.department_id

    employees = await db.users.find(query, projection).to_list(None)
    return [UserResponse(**emp) for emp in employees]

@router.post("/bulk-import")
async def bulk_import_employees(
    file: UploadFile,
    request: Request
):
    db = request.state.db
    admin = await get_current_user(request)
    if admin.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية الاستيراد الجماعي")
    
    if not file.filename.endswith('.csv'):
        raise HTTPException(status_code=400, detail="يجب أن يكون الملف بصيغة CSV")
    
    content = await file.read()
    decoded = content.decode('utf-8-sig')
    csv_reader = csv.DictReader(io.StringIO(decoded))
    
    imported = 0
    errors = []
    
    for row in csv_reader:
        try:
            username_val = (row.get('username') or row.get('email') or '').strip()
            if not username_val:
                errors.append("صف بدون اسم مستخدم")
                continue
            existing = await db.users.find_one({"username": username_val}, {"_id": 0})
            if existing:
                errors.append(f"اسم المستخدم {username_val} موجود مسبقاً")
                continue

            employee_number = await _next_employee_number(db)
            user = User(
                id=str(uuid.uuid4()),
                full_name=row['full_name'],
                employee_number=employee_number,
                username=username_val,
                email=row.get('email') or None,
                password_hash=get_password_hash(row.get('password', '123456')),
                plain_password=row.get('password', '123456'),
                role=UserRole(row.get('role', 'موظف')),
                department_id=row.get('department_id'),
                section_id=row.get('section_id'),
                direct_manager_id=row.get('direct_manager_id'),
                work_type=row.get('work_type', 'صباحي')
            )
            
            doc = user.model_dump()
            doc['created_at'] = doc['created_at'].isoformat()
            await db.users.insert_one(doc)
            imported += 1
            
        except Exception as e:
            errors.append(f"خطأ في الصف {row.get('username') or row.get('email', 'غير معروف')}: {str(e)}")
    
    await log_audit(db, admin.id, "استيراد_جماعي", f"تم استيراد {imported} موظف", request)
    
    return {
        "message": f"تم استيراد {imported} موظف بنجاح",
        "imported_count": imported,
        "errors": errors
    }

class EmployeeTransfer(BaseModel):
    new_department_id: Optional[str] = None
    new_section_id: Optional[str] = None
    reset_direct_manager: bool = True


@router.patch("/{employee_id}/transfer")
async def transfer_employee(
    employee_id: str,
    data: EmployeeTransfer,
    request: Request,
):
    """Transfer an employee to another department or independent section.
    All records tied to `employee_id` (leaves, attendance, notifications, audit) follow automatically.
    - `new_department_id` + `new_section_id` are optional. Provide at least one (or explicitly `null` for none).
    - Validates that a chosen section belongs to the chosen department, or is independent when no department is chosen.
    - By default clears `direct_manager_id` because the old manager is usually no longer applicable.
    """
    db = request.state.db
    admin = await get_current_user(request)
    if admin.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية نقل الموظفين")

    employee = await db.users.find_one({"id": employee_id}, {"_id": 0})
    if not employee:
        raise HTTPException(status_code=404, detail="الموظف غير موجود")

    new_dept_id = data.new_department_id or None
    new_section_id = data.new_section_id or None

    if not new_dept_id and not new_section_id:
        raise HTTPException(status_code=400, detail="اختر القسم أو الشعبة الراسية للوجهة الجديدة")

    if new_dept_id:
        dept = await db.departments.find_one({"id": new_dept_id}, {"_id": 0})
        if not dept:
            raise HTTPException(status_code=404, detail="القسم الجديد غير موجود")
    if new_section_id:
        section = await db.sections.find_one({"id": new_section_id}, {"_id": 0})
        if not section:
            raise HTTPException(status_code=404, detail="الشعبة الجديدة غير موجودة")
        section_dept = section.get("department_id") or None
        if new_dept_id and section_dept and section_dept != new_dept_id:
            raise HTTPException(status_code=400, detail="الشعبة المختارة لا تتبع القسم الجديد")
        if new_dept_id and not section_dept:
            raise HTTPException(status_code=400, detail="الشعبة الراسية لا تتبع أي قسم — أزل القسم لنقل الموظف إليها")
        if not new_dept_id and section_dept:
            # Section belongs to a department but caller didn't send it — auto-fill it
            new_dept_id = section_dept

    src_dept = employee.get("department_id")
    src_section = employee.get("section_id")
    if src_dept == new_dept_id and src_section == new_section_id:
        raise HTTPException(status_code=400, detail="الموظف موجود بالفعل في هذه الوجهة")

    update_fields = {
        "department_id": new_dept_id,
        "section_id": new_section_id,
    }
    if data.reset_direct_manager:
        update_fields["direct_manager_id"] = None

    await db.users.update_one({"id": employee_id}, {"$set": update_fields})

    # Resolve the new direct manager of the destination unit (if any)
    new_manager = None
    if new_dept_id:
        new_manager = await db.users.find_one(
            {"role": UserRole.DEPARTMENT_MANAGER.value, "department_id": new_dept_id, "is_active": True},
            {"_id": 0, "id": 1, "full_name": 1},
        )
    if not new_manager and new_section_id:
        new_manager = await db.users.find_one(
            {"role": UserRole.SECTION_MANAGER.value, "section_id": new_section_id, "is_active": True},
            {"_id": 0, "id": 1, "full_name": 1},
        )
    # Link the transferred employee to that manager for approvals
    if new_manager and data.reset_direct_manager:
        await db.users.update_one(
            {"id": employee_id}, {"$set": {"direct_manager_id": new_manager["id"]}}
        )

    # Human-readable audit trail with old & new unit names
    async def _unit_label(dept_id, section_id):
        parts = []
        if dept_id:
            d = await db.departments.find_one({"id": dept_id}, {"_id": 0, "name_ar": 1})
            parts.append(f"قسم: {(d or {}).get('name_ar', dept_id)}")
        if section_id:
            s = await db.sections.find_one({"id": section_id}, {"_id": 0, "name_ar": 1})
            parts.append(f"شعبة: {(s or {}).get('name_ar', section_id)}")
        return " / ".join(parts) if parts else "بدون وحدة"

    src_label = await _unit_label(src_dept, src_section)
    dst_label = await _unit_label(new_dept_id, new_section_id)
    await log_audit(
        db, admin.id, "نقل_موظف",
        f"نقل الموظف {employee['full_name']} من ({src_label}) إلى ({dst_label})", request,
    )

    # Welcome notification for the employee
    manager_line = f" - مسؤولك المباشر: {new_manager['full_name']}" if new_manager else " - لم يُحدَّد مسؤول مباشر بعد"
    welcome_msg = f"مرحباً بك في وجهتك الجديدة: {dst_label}.{manager_line}. سيتم توجيه طلباتك القادمة إليه."
    await create_notification(db, employee_id, "نقل_موظف", welcome_msg)

    # Also inform the new manager so they know someone joined their team
    if new_manager:
        await create_notification(
            db, new_manager["id"], "انضمام_موظف",
            f"انضم إلى فريقك: {employee['full_name']} (رقم: {employee.get('employee_number','')}). ستستقبل طلباته للموافقة.",
        )

    updated = await db.users.find_one({"id": employee_id}, {"_id": 0})
    return {
        "message": "تم نقل الموظف بنجاح",
        "from": {"department_id": src_dept, "section_id": src_section, "label": src_label},
        "to": {"department_id": new_dept_id, "section_id": new_section_id, "label": dst_label},
        "employee": {
            "id": updated["id"],
            "full_name": updated["full_name"],
            "department_id": updated.get("department_id"),
            "section_id": updated.get("section_id"),
            "direct_manager_id": updated.get("direct_manager_id"),
        },
    }


class EmployeeUpdate(BaseModel):
    full_name: Optional[str] = None
    username: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    job_title: Optional[str] = None
    role: Optional[UserRole] = None
    work_type: Optional[str] = None
    department_id: Optional[str] = None
    section_id: Optional[str] = None
    direct_manager_id: Optional[str] = None
    is_active: Optional[bool] = None
    annual_balance: Optional[int] = None
    sick_balance: Optional[int] = None
    emergency_balance: Optional[int] = None


@router.patch("/{employee_id}", response_model=UserResponse)
async def update_employee(employee_id: str, data: EmployeeUpdate, request: Request):
    db = request.state.db
    admin = await get_current_user(request)
    if admin.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية تعديل بيانات الموظفين")

    employee = await db.users.find_one({"id": employee_id}, {"_id": 0})
    if not employee:
        raise HTTPException(status_code=404, detail="الموظف غير موجود")

    update_fields = {}
    # Simple string / enum fields
    if data.full_name is not None and data.full_name.strip():
        update_fields["full_name"] = data.full_name.strip()
    if data.username is not None and data.username.strip():
        new_username = data.username.strip()
        if new_username != employee.get("username"):
            dup = await db.users.find_one({"username": new_username, "id": {"$ne": employee_id}}, {"_id": 0})
            if dup:
                raise HTTPException(status_code=400, detail="اسم المستخدم مستخدم بالفعل")
            update_fields["username"] = new_username
    if data.email is not None:
        # empty string clears the email
        update_fields["email"] = data.email.strip() or None
    if data.phone is not None:
        update_fields["phone"] = data.phone.strip() or None
    if data.job_title is not None:
        update_fields["job_title"] = data.job_title.strip() or None
    if data.role is not None:
        update_fields["role"] = data.role.value if hasattr(data.role, "value") else data.role
    if data.work_type is not None:
        update_fields["work_type"] = data.work_type
    if data.department_id is not None:
        update_fields["department_id"] = data.department_id or None
    if data.section_id is not None:
        update_fields["section_id"] = data.section_id or None
    if data.direct_manager_id is not None:
        update_fields["direct_manager_id"] = data.direct_manager_id or None
    if data.is_active is not None:
        update_fields["is_active"] = bool(data.is_active)
    if data.annual_balance is not None:
        update_fields["leave_balances.annual"] = max(0, int(data.annual_balance))
    if data.sick_balance is not None:
        update_fields["leave_balances.sick"] = max(0, int(data.sick_balance))
    if data.emergency_balance is not None:
        update_fields["leave_balances.emergency"] = max(0, int(data.emergency_balance))

    if not update_fields:
        raise HTTPException(status_code=400, detail="لا يوجد تحديث")

    await db.users.update_one({"id": employee_id}, {"$set": update_fields})
    await log_audit(db, admin.id, "تعديل_موظف", f"تعديل بيانات الموظف {employee['full_name']}: {list(update_fields.keys())}", request)

    updated = await db.users.find_one({"id": employee_id}, {"_id": 0})
    return UserResponse(**updated)


@router.delete("/{employee_id}")
async def delete_employee(employee_id: str, request: Request):
    db = request.state.db
    admin = await get_current_user(request)
    if admin.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية حذف الموظفين")
    if employee_id == admin.id:
        raise HTTPException(status_code=400, detail="لا يمكنك حذف حسابك")
    employee = await db.users.find_one({"id": employee_id}, {"_id": 0})
    if not employee:
        raise HTTPException(status_code=404, detail="الموظف غير موجود")
    await db.users.delete_one({"id": employee_id})
    await log_audit(db, admin.id, "حذف_موظف", f"حذف الموظف {employee['full_name']}", request)
    return {"message": "تم حذف الموظف بنجاح"}



class BalanceUpdate(BaseModel):
    annual: Optional[int] = None
    sick: Optional[int] = None
    emergency: Optional[int] = None


@router.patch("/{employee_id}/balance")
async def update_balance(employee_id: str, data: BalanceUpdate, request: Request):
    db = request.state.db
    admin = await get_current_user(request)
    if admin.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية")

    employee = await db.users.find_one({"id": employee_id}, {"_id": 0})
    if not employee:
        raise HTTPException(status_code=404, detail="الموظف غير موجود")

    update = {}
    if data.annual is not None:
        update["leave_balances.annual"] = max(0, data.annual)
    if data.sick is not None:
        update["leave_balances.sick"] = max(0, data.sick)
    if data.emergency is not None:
        update["leave_balances.emergency"] = max(0, data.emergency)

    if not update:
        raise HTTPException(status_code=400, detail="لا يوجد تحديث")

    await db.users.update_one({"id": employee_id}, {"$set": update})
    await log_audit(db, admin.id, "تحديث_رصيد", f"تحديث رصيد الموظف {employee['full_name']}: {update}", request)
    return {"message": "تم تحديث الرصيد بنجاح"}


class PasswordReset(BaseModel):
    new_password: str


@router.post("/{employee_id}/reset-password")
async def reset_employee_password(employee_id: str, data: PasswordReset, request: Request):
    db = request.state.db
    actor = await get_current_user(request)

    if len(data.new_password) < 6:
        raise HTTPException(status_code=400, detail="كلمة المرور يجب أن تكون 6 أحرف على الأقل")

    employee = await db.users.find_one({"id": employee_id}, {"_id": 0})
    if not employee:
        raise HTTPException(status_code=404, detail="الموظف غير موجود")

    # Permission scoping:
    # - Admin: any employee
    # - Department Manager: only employees within the same department
    # - Independent Section Head (رئيس_شعبة whose section has no department_id): only employees in that section
    allowed = False
    if actor.role == UserRole.ADMIN:
        allowed = True
    elif actor.role == UserRole.DEPARTMENT_MANAGER:
        if actor.department_id and employee.get("department_id") == actor.department_id:
            allowed = True
    elif actor.role == UserRole.SECTION_MANAGER:
        if actor.section_id:
            section = await db.sections.find_one({"id": actor.section_id}, {"_id": 0})
            is_independent = bool(section) and not section.get("department_id")
            if is_independent and employee.get("section_id") == actor.section_id:
                allowed = True

    if not allowed:
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية إعادة تعيين كلمة مرور هذا الموظف")

    await db.users.update_one(
        {"id": employee_id},
        {"$set": {
            "password_hash": get_password_hash(data.new_password),
            "plain_password": data.new_password
        }}
    )
    await log_audit(db, actor.id, "إعادة_تعيين_كلمة_مرور", f"للموظف: {employee['full_name']}", request)
    return {"message": "تم تعيين كلمة المرور بنجاح"}

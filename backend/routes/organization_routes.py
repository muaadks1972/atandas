from fastapi import APIRouter, HTTPException, Request
from models import DepartmentCreate, SectionCreate, Department, Section, UserRole
from routes.auth_routes import get_current_user
from utils import log_audit
import uuid
from datetime import datetime, timezone
from typing import List, Optional

router = APIRouter(prefix="/organization", tags=["organization"])

@router.post("/departments", response_model=Department)
async def create_department(dept_data: DepartmentCreate, request: Request):
    db = request.state.db
    admin = await get_current_user(request)
    if admin.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية إضافة أقسام")
    
    department = Department(
        id=str(uuid.uuid4()),
        name_ar=dept_data.name_ar,
        manager_id=dept_data.manager_id
    )
    doc = department.model_dump()
    doc['created_at'] = doc['created_at'].isoformat()
    await db.departments.insert_one(doc)
    await log_audit(db, admin.id, "إضافة_قسم", f"إضافة قسم: {dept_data.name_ar}", request)
    return department

@router.get("/departments", response_model=List[Department])
async def get_departments(request: Request):
    db = request.state.db
    await get_current_user(request)
    departments = await db.departments.find({}, {"_id": 0}).to_list(None)
    for dept in departments:
        if isinstance(dept.get('created_at'), str):
            dept['created_at'] = datetime.fromisoformat(dept['created_at'])
    return [Department(**d) for d in departments]

@router.delete("/departments/{dept_id}")
async def delete_department(dept_id: str, request: Request):
    db = request.state.db
    admin = await get_current_user(request)
    if admin.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية حذف الأقسام")
    
    # Safe delete: prevent deletion if employees still assigned
    employees_count = await db.users.count_documents({"department_id": dept_id, "is_active": True})
    if employees_count > 0:
        raise HTTPException(
            status_code=400,
            detail=f"لا يمكن حذف هذا القسم لوجود {employees_count} موظف مرتبط به. يرجى نقلهم أولاً."
        )
    
    # Check for sections still linked
    sections_count = await db.sections.count_documents({"department_id": dept_id})
    if sections_count > 0:
        raise HTTPException(
            status_code=400,
            detail=f"لا يمكن حذف هذا القسم لوجود {sections_count} شعبة مرتبطة به. يرجى نقلها أو حذفها أولاً."
        )
    
    result = await db.departments.delete_one({"id": dept_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="القسم غير موجود")
    await log_audit(db, admin.id, "حذف_قسم", "حذف قسم", request)
    return {"message": "تم الحذف بنجاح"}

@router.post("/sections", response_model=Section)
async def create_section(section_data: SectionCreate, request: Request):
    db = request.state.db
    admin = await get_current_user(request)
    if admin.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية إضافة شعب")
    
    section = Section(
        id=str(uuid.uuid4()),
        name_ar=section_data.name_ar,
        department_id=section_data.department_id,
        manager_id=section_data.manager_id
    )
    doc = section.model_dump()
    doc['created_at'] = doc['created_at'].isoformat()
    await db.sections.insert_one(doc)
    await log_audit(db, admin.id, "إضافة_شعبة", f"إضافة شعبة: {section_data.name_ar}", request)
    return section

@router.get("/sections", response_model=List[Section])
async def get_sections(request: Request, department_id: Optional[str] = None):
    db = request.state.db
    await get_current_user(request)
    query = {}
    if department_id == "independent":
        query["department_id"] = None
    elif department_id:
        query["department_id"] = department_id
    sections = await db.sections.find(query, {"_id": 0}).to_list(None)
    for section in sections:
        if isinstance(section.get('created_at'), str):
            section['created_at'] = datetime.fromisoformat(section['created_at'])
    return [Section(**s) for s in sections]

@router.delete("/sections/{section_id}")
async def delete_section(section_id: str, request: Request):
    db = request.state.db
    admin = await get_current_user(request)
    if admin.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية حذف الشعب")
    result = await db.sections.delete_one({"id": section_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="الشعبة غير موجودة")
    await log_audit(db, admin.id, "حذف_شعبة", "حذف شعبة", request)
    return {"message": "تم الحذف بنجاح"}

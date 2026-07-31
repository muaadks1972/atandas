from fastapi import APIRouter, HTTPException, Request
from models import DepartmentCreate, SectionCreate, Department, Section, UserRole
from pydantic import BaseModel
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
        manager_id=dept_data.manager_id,
        skip_section_stage=dept_data.skip_section_stage,
        skip_senior_stage=dept_data.skip_senior_stage,
    )
    doc = department.model_dump()
    doc['created_at'] = doc['created_at'].isoformat()
    await db.departments.insert_one(doc)
    await log_audit(db, admin.id, "إضافة_قسم", f"إضافة قسم: {dept_data.name_ar}", request)
    return department


class OrgApprovalSettings(BaseModel):
    skip_section_stage: Optional[bool] = None
    skip_senior_stage: Optional[bool] = None
    manager_id: Optional[str] = None


@router.patch("/departments/{dept_id}/settings")
async def update_department_settings(dept_id: str, data: OrgApprovalSettings, request: Request):
    db = request.state.db
    admin = await get_current_user(request)
    if admin.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية")
    update = {k: v for k, v in data.model_dump().items() if v is not None}
    if not update:
        raise HTTPException(status_code=400, detail="لا يوجد تحديث")
    res = await db.departments.update_one({"id": dept_id}, {"$set": update})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="القسم غير موجود")
    await log_audit(db, admin.id, "تحديث_إعدادات_قسم", f"دور: {list(update.keys())}", request)
    return {"message": "تم الحفظ", **update}


@router.patch("/sections/{section_id}/settings")
async def update_section_settings(section_id: str, data: OrgApprovalSettings, request: Request):
    db = request.state.db
    admin = await get_current_user(request)
    if admin.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية")
    update = {k: v for k, v in data.model_dump().items() if v is not None}
    if not update:
        raise HTTPException(status_code=400, detail="لا يوجد تحديث")
    res = await db.sections.update_one({"id": section_id}, {"$set": update})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="الشعبة غير موجودة")
    await log_audit(db, admin.id, "تحديث_إعدادات_شعبة", f"دور: {list(update.keys())}", request)
    return {"message": "تم الحفظ", **update}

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
        manager_id=section_data.manager_id,
        skip_section_stage=section_data.skip_section_stage,
        skip_senior_stage=section_data.skip_senior_stage,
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


# ============================================================
# Excel import of organizational structure
# Sheet "Departments" columns: name_ar
# Sheet "Sections" columns: name_ar, department_name (blank = independent)
# ============================================================

from fastapi import UploadFile, File
from fastapi.responses import StreamingResponse
import io as _io
from openpyxl import load_workbook, Workbook
from openpyxl.styles import Font, PatternFill


@router.get("/import/template")
async def get_import_template(request: Request):
    """Download a blank Excel template for admins to fill in."""
    admin = await get_current_user(request)
    if admin.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية")

    wb = Workbook()
    wb.remove(wb.active)
    header_fill = PatternFill("solid", fgColor="005B96")
    header_font = Font(color="FFFFFF", bold=True)

    d = wb.create_sheet("Departments")
    d.sheet_view.rightToLeft = True
    for i, h in enumerate(["name_ar"], 1):
        c = d.cell(row=1, column=i, value=h); c.fill = header_fill; c.font = header_font
    d.cell(row=2, column=1, value="قسم العمليات")
    d.cell(row=3, column=1, value="قسم الموارد البشرية")
    d.column_dimensions["A"].width = 40

    s = wb.create_sheet("Sections")
    s.sheet_view.rightToLeft = True
    for i, h in enumerate(["name_ar", "department_name"], 1):
        c = s.cell(row=1, column=i, value=h); c.fill = header_fill; c.font = header_font
    s.cell(row=2, column=1, value="شعبة التدريب"); s.cell(row=2, column=2, value="قسم الموارد البشرية")
    s.cell(row=3, column=1, value="شعبة المتابعة"); s.cell(row=3, column=2, value="")
    for col in ("A", "B"):
        s.column_dimensions[col].width = 35

    out = _io.BytesIO(); wb.save(out); out.seek(0)
    return StreamingResponse(
        out,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=organization_template.xlsx"}
    )


@router.post("/import")
async def import_organization(file: UploadFile = File(...), request: Request = None):
    """Import departments + sections from an Excel workbook. Admin only.
    - Sheet 'Departments' with column name_ar
    - Sheet 'Sections' with columns name_ar, department_name (blank = independent)
    Departments/sections whose name already exists are skipped.
    """
    db = request.state.db
    admin = await get_current_user(request)
    if admin.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية")

    if not file.filename.lower().endswith((".xlsx", ".xls")):
        raise HTTPException(status_code=400, detail="يجب أن يكون الملف بصيغة Excel (.xlsx)")

    raw = await file.read()
    try:
        wb = load_workbook(_io.BytesIO(raw), data_only=True)
    except Exception:
        raise HTTPException(status_code=400, detail="ملف Excel غير صالح")

    created_depts = 0
    created_sections = 0
    skipped = []
    dept_name_to_id = {d["name_ar"]: d["id"] for d in await db.departments.find({}, {"_id": 0, "id": 1, "name_ar": 1}).to_list(None)}

    # Departments sheet
    if "Departments" in wb.sheetnames:
        ws = wb["Departments"]
        for row in ws.iter_rows(min_row=2, values_only=True):
            if not row or not row[0]:
                continue
            name = str(row[0]).strip()
            if not name:
                continue
            if name in dept_name_to_id:
                skipped.append(f"قسم موجود: {name}")
                continue
            dept_id = str(uuid.uuid4())
            await db.departments.insert_one({
                "id": dept_id,
                "name_ar": name,
                "manager_id": None,
                "created_at": datetime.now(timezone.utc).isoformat()
            })
            dept_name_to_id[name] = dept_id
            created_depts += 1

    # Sections sheet
    if "Sections" in wb.sheetnames:
        ws = wb["Sections"]
        existing_sections = {s["name_ar"] for s in await db.sections.find({}, {"_id": 0, "name_ar": 1}).to_list(None)}
        for row in ws.iter_rows(min_row=2, values_only=True):
            if not row or not row[0]:
                continue
            name = str(row[0]).strip()
            dept_name = str(row[1]).strip() if len(row) > 1 and row[1] else ""
            if not name:
                continue
            if name in existing_sections:
                skipped.append(f"شعبة موجودة: {name}")
                continue
            dept_id = dept_name_to_id.get(dept_name) if dept_name else None
            if dept_name and not dept_id:
                skipped.append(f"شعبة '{name}' مرتبطة بقسم غير موجود: {dept_name}")
                continue
            await db.sections.insert_one({
                "id": str(uuid.uuid4()),
                "name_ar": name,
                "department_id": dept_id,
                "manager_id": None,
                "created_at": datetime.now(timezone.utc).isoformat()
            })
            existing_sections.add(name)
            created_sections += 1

    await log_audit(db, admin.id, "استيراد_هيكل_تنظيمي", f"أقسام: {created_depts}, شعب: {created_sections}", request)
    return {
        "message": "تم استيراد الهيكل التنظيمي",
        "departments_created": created_depts,
        "sections_created": created_sections,
        "skipped": skipped
    }

"""Excel/CSV bulk-import for employees.

Endpoints exposed under /api/employees/import:
    GET  /template.xlsx       — download a ready-to-fill Arabic Excel template
    POST /preview             — parse + validate an uploaded .xlsx/.csv and return a preview
    POST /commit              — persist the validated rows returned by /preview

The parser accepts Arabic column headers (canonical spelling) plus a few common
English aliases so integrators can use either form without editing the file.
"""
from fastapi import APIRouter, HTTPException, Request, UploadFile, File
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from typing import Any, Dict, List, Optional
from models import User, UserRole, WorkType, LeaveBalances
from routes.auth_routes import get_current_user
from auth import get_password_hash
from utils import log_audit
from datetime import datetime, timezone
import io
import re
import csv
import uuid

from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side

router = APIRouter(prefix="/employees/import", tags=["employees-import"])

# Canonical Arabic column headers (also used in the downloadable template).
ARABIC_COLUMNS = [
    "اسم الموظف",           # 0 full_name  (required)
    "رقم الموظف",           # 1 employee_number (optional — auto if blank)
    "اسم المستخدم",         # 2 username (required)
    "كلمة المرور",           # 3 password (required)
    "القسم",                # 4 department name (optional)
    "الشعبة",               # 5 section name (optional)
    "المسمى الوظيفي",       # 6 job_title (optional)
    "نوع الدوام",           # 7 work_type (صباحي / خفر)
    "المسؤول المباشر",      # 8 direct manager (username OR employee number)
    "الدور في النظام",      # 9 role
    "رقم الهاتف",           # 10 phone
    "البريد الإلكتروني",     # 11 email
    "رصيد الإجازات السنوية",  # 12 initial annual balance (integer)
]

# Aliases users may write instead of the canonical header (case-insensitive).
COLUMN_ALIASES = {
    "full_name": "اسم الموظف",
    "name": "اسم الموظف",
    "employee_number": "رقم الموظف",
    "employee_no": "رقم الموظف",
    "username": "اسم المستخدم",
    "password": "كلمة المرور",
    "department": "القسم",
    "section": "الشعبة",
    "job_title": "المسمى الوظيفي",
    "work_type": "نوع الدوام",
    "manager": "المسؤول المباشر",
    "direct_manager": "المسؤول المباشر",
    "role": "الدور في النظام",
    "phone": "رقم الهاتف",
    "mobile": "رقم الهاتف",
    "email": "البريد الإلكتروني",
    "annual_balance": "رصيد الإجازات السنوية",
    "initial_annual_balance": "رصيد الإجازات السنوية",
}

VALID_ROLES = {r.value for r in UserRole}
VALID_WORK_TYPES = {w.value for w in WorkType}


def _normalize_key(k: Any) -> str:
    s = str(k or "").strip()
    return COLUMN_ALIASES.get(s.lower(), s)


def _cell(row: Dict[str, Any], key: str) -> str:
    v = row.get(key)
    if v is None:
        return ""
    return str(v).strip()


async def _lookup_department_id(db, name: str) -> Optional[str]:
    if not name:
        return None
    doc = await db.departments.find_one({"name_ar": name}, {"_id": 0, "id": 1})
    return doc["id"] if doc else None


async def _lookup_section_id(db, name: str, department_id: Optional[str]) -> Optional[str]:
    if not name:
        return None
    query = {"name_ar": name}
    if department_id:
        query["department_id"] = department_id
    doc = await db.sections.find_one(query, {"_id": 0, "id": 1})
    if doc:
        return doc["id"]
    # Fallback: try without dept filter (independent section)
    doc = await db.sections.find_one({"name_ar": name}, {"_id": 0, "id": 1})
    return doc["id"] if doc else None


async def _lookup_manager_id(db, ref: str) -> Optional[str]:
    if not ref:
        return None
    # Try by username first, then by employee_number.
    doc = await db.users.find_one({"username": ref}, {"_id": 0, "id": 1})
    if doc:
        return doc["id"]
    doc = await db.users.find_one({"employee_number": ref}, {"_id": 0, "id": 1})
    return doc["id"] if doc else None


def _pad_employee_number(s: str) -> str:
    m = re.match(r"^(\d+)$", (s or "").strip())
    return m.group(1).zfill(5) if m else ""


# ─────────────────────────────────────────────────────────────────────────────
# GET /template.xlsx  — Ready-to-fill Arabic Excel template
# ─────────────────────────────────────────────────────────────────────────────
@router.get("/template.xlsx")
async def download_template(request: Request):
    admin = await get_current_user(request)
    if admin.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية")

    wb = Workbook()
    ws = wb.active
    ws.title = "الموظفون"
    ws.sheet_view.rightToLeft = True

    # Header row
    header_font = Font(bold=True, color="FFFFFF", size=12, name="Tajawal")
    header_fill = PatternFill(start_color="005B96", end_color="005B96", fill_type="solid")
    border = Border(*(Side(border_style="thin", color="D0D7DE"),) * 4)
    for col_idx, name in enumerate(ARABIC_COLUMNS, start=1):
        cell = ws.cell(row=1, column=col_idx, value=name)
        cell.font = header_font
        cell.fill = header_fill
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        cell.border = border
        ws.column_dimensions[cell.column_letter].width = 22

    # Two sample rows to guide users
    samples = [
        ["أحمد محمد علي", "", "ahmed.ali", "Pass@123", "قسم QA", "شعبة الاختبار",
         "مهندس اختبار", "صباحي", "qa_mgr", "موظف", "07901234567", "ahmed@gcaan.iq", 30],
        ["فاطمة حسن", "", "fatima.h", "Pass@123", "", "شعبة تدقيق",
         "مدقق أول", "خفر", "", "إدارية_شعبة", "", "fatima@gcaan.iq", 20],
    ]
    for r_idx, row in enumerate(samples, start=2):
        for c_idx, val in enumerate(row, start=1):
            cell = ws.cell(row=r_idx, column=c_idx, value=val)
            cell.alignment = Alignment(horizontal="right", vertical="center")
            cell.border = border
    ws.row_dimensions[1].height = 34

    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": 'attachment; filename="employees_template.xlsx"'},
    )


# ─────────────────────────────────────────────────────────────────────────────
# Shared parsing helpers
# ─────────────────────────────────────────────────────────────────────────────
def _parse_xlsx(content: bytes) -> List[Dict[str, str]]:
    wb = load_workbook(io.BytesIO(content), data_only=True)
    ws = wb.active
    rows_iter = ws.iter_rows(values_only=True)
    headers_raw = next(rows_iter, None) or []
    headers = [_normalize_key(h) for h in headers_raw]
    result: List[Dict[str, str]] = []
    for row_vals in rows_iter:
        if not row_vals or all(v is None or str(v).strip() == "" for v in row_vals):
            continue
        row_dict = {}
        for h, v in zip(headers, row_vals):
            if not h:
                continue
            row_dict[h] = "" if v is None else str(v).strip()
        result.append(row_dict)
    return result


def _parse_csv(content: bytes) -> List[Dict[str, str]]:
    text = content.decode("utf-8-sig")
    reader = csv.reader(io.StringIO(text))
    rows = list(reader)
    if not rows:
        return []
    headers = [_normalize_key(h) for h in rows[0]]
    result = []
    for row_vals in rows[1:]:
        if not any((v or "").strip() for v in row_vals):
            continue
        row_dict = {}
        for h, v in zip(headers, row_vals):
            if not h:
                continue
            row_dict[h] = (v or "").strip()
        result.append(row_dict)
    return result


async def _validate_rows(db, parsed: List[Dict[str, str]]) -> Dict[str, Any]:
    """Validate parsed rows and return preview shape.
    - Checks required fields, valid role/work_type, duplicate employee_number/username within file,
      and existing employee_number/username in the DB.
    - Resolves department/section/manager references to IDs for later commit.
    """
    existing_users = await db.users.find({}, {"_id": 0, "username": 1, "employee_number": 1}).to_list(None)
    existing_usernames = {u["username"] for u in existing_users if u.get("username")}
    existing_numbers = {u["employee_number"] for u in existing_users if u.get("employee_number")}

    seen_usernames_in_file = set()
    seen_numbers_in_file = set()
    result_rows: List[Dict[str, Any]] = []

    for idx, row in enumerate(parsed, start=1):
        errors: List[str] = []
        warnings: List[str] = []
        full_name = _cell(row, "اسم الموظف")
        emp_no_raw = _cell(row, "رقم الموظف")
        username = _cell(row, "اسم المستخدم")
        password = _cell(row, "كلمة المرور")
        dept_name = _cell(row, "القسم")
        section_name = _cell(row, "الشعبة")
        job_title = _cell(row, "المسمى الوظيفي")
        work_type = _cell(row, "نوع الدوام") or "صباحي"
        manager_ref = _cell(row, "المسؤول المباشر")
        role = _cell(row, "الدور في النظام") or "موظف"
        phone = _cell(row, "رقم الهاتف")
        email = _cell(row, "البريد الإلكتروني")
        annual_raw = _cell(row, "رصيد الإجازات السنوية")

        if not full_name:
            errors.append("اسم الموظف مطلوب")
        if not username:
            errors.append("اسم المستخدم مطلوب")
        if not password:
            errors.append("كلمة المرور مطلوبة")

        if role and role not in VALID_ROLES:
            errors.append(f"الدور '{role}' غير معروف")
        if work_type and work_type not in VALID_WORK_TYPES:
            errors.append(f"نوع الدوام '{work_type}' غير معروف — استخدم 'صباحي' أو 'خفر'")

        # Employee number
        emp_no = ""
        if emp_no_raw:
            emp_no = _pad_employee_number(emp_no_raw)
            if not emp_no:
                errors.append("رقم الموظف يجب أن يكون رقمياً")
            elif emp_no in existing_numbers:
                errors.append(f"رقم الموظف {emp_no} موجود مسبقاً في قاعدة البيانات")
            elif emp_no in seen_numbers_in_file:
                errors.append(f"رقم الموظف {emp_no} مكرر داخل الملف")
            else:
                seen_numbers_in_file.add(emp_no)

        # Username uniqueness
        if username:
            if username in existing_usernames:
                errors.append(f"اسم المستخدم '{username}' موجود مسبقاً")
            elif username in seen_usernames_in_file:
                errors.append(f"اسم المستخدم '{username}' مكرر داخل الملف")
            else:
                seen_usernames_in_file.add(username)

        # Annual balance
        annual = 0
        if annual_raw:
            try:
                annual = int(float(annual_raw))
                if annual < 0:
                    warnings.append("رصيد الإجازات السالب سيُضبط على 0")
                    annual = 0
            except (TypeError, ValueError):
                warnings.append("رصيد الإجازات ليس رقماً — سيُضبط على 0")
                annual = 0

        # Reference lookups
        dept_id = await _lookup_department_id(db, dept_name) if dept_name else None
        if dept_name and not dept_id:
            errors.append(f"القسم '{dept_name}' غير موجود — أنشئه أولاً من الهيكل التنظيمي")

        section_id = await _lookup_section_id(db, section_name, dept_id) if section_name else None
        if section_name and not section_id:
            errors.append(f"الشعبة '{section_name}' غير موجودة")

        manager_id = await _lookup_manager_id(db, manager_ref) if manager_ref else None
        if manager_ref and not manager_id:
            warnings.append(f"المسؤول المباشر '{manager_ref}' لم يُعثر عليه — سيتم تجاهله")

        row_data = {
            "row_number": idx,
            "full_name": full_name,
            "employee_number": emp_no,
            "username": username,
            "password": password,
            "department_id": dept_id,
            "department_name": dept_name,
            "section_id": section_id,
            "section_name": section_name,
            "job_title": job_title,
            "work_type": work_type,
            "direct_manager_id": manager_id,
            "manager_ref": manager_ref,
            "role": role,
            "phone": phone,
            "email": email,
            "annual_balance": annual,
            "errors": errors,
            "warnings": warnings,
        }
        result_rows.append(row_data)

    valid_count = sum(1 for r in result_rows if not r["errors"])
    return {
        "total": len(result_rows),
        "valid": valid_count,
        "invalid": len(result_rows) - valid_count,
        "rows": result_rows,
    }


# ─────────────────────────────────────────────────────────────────────────────
# POST /preview  — parse + validate, no writes
# ─────────────────────────────────────────────────────────────────────────────
@router.post("/preview")
async def preview_import(request: Request, file: UploadFile = File(...)):
    db = request.state.db
    admin = await get_current_user(request)
    if admin.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية الاستيراد الجماعي")

    fname = (file.filename or "").lower()
    content = await file.read()
    if fname.endswith(".xlsx"):
        parsed = _parse_xlsx(content)
    elif fname.endswith(".csv"):
        parsed = _parse_csv(content)
    else:
        raise HTTPException(status_code=400, detail="الصيغ المدعومة: xlsx أو csv")

    if not parsed:
        raise HTTPException(status_code=400, detail="الملف فارغ")

    preview = await _validate_rows(db, parsed)
    return preview


# ─────────────────────────────────────────────────────────────────────────────
# POST /commit  — persist validated rows
# ─────────────────────────────────────────────────────────────────────────────
class CommitRow(BaseModel):
    full_name: str
    employee_number: Optional[str] = None
    username: str
    password: str
    department_id: Optional[str] = None
    section_id: Optional[str] = None
    job_title: Optional[str] = None
    work_type: str = "صباحي"
    direct_manager_id: Optional[str] = None
    role: str = "موظف"
    phone: Optional[str] = None
    email: Optional[str] = None
    annual_balance: int = 0


class CommitPayload(BaseModel):
    rows: List[CommitRow]


async def _next_employee_number(db) -> str:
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


@router.post("/commit")
async def commit_import(payload: CommitPayload, request: Request):
    db = request.state.db
    admin = await get_current_user(request)
    if admin.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية الاستيراد الجماعي")

    imported = 0
    errors: List[str] = []
    for r in payload.rows:
        try:
            emp_no = r.employee_number or await _next_employee_number(db)
            balances = LeaveBalances(annual=int(r.annual_balance or 0))
            user = User(
                id=str(uuid.uuid4()),
                full_name=r.full_name,
                employee_number=emp_no,
                username=r.username,
                email=r.email or None,
                phone=r.phone or None,
                job_title=r.job_title or None,
                password_hash=get_password_hash(r.password),
                plain_password=r.password,
                role=UserRole(r.role),
                department_id=r.department_id or None,
                section_id=r.section_id or None,
                direct_manager_id=r.direct_manager_id or None,
                work_type=WorkType(r.work_type),
                leave_balances=balances,
            )
            doc = user.model_dump()
            doc["created_at"] = doc["created_at"].isoformat()
            await db.users.insert_one(doc)
            imported += 1
        except Exception as e:
            errors.append(f"{r.username}: {str(e)}")

    await log_audit(db, admin.id, "استيراد_جماعي_Excel", f"تم استيراد {imported} موظف", request)
    return {
        "message": f"تم استيراد {imported} موظف بنجاح",
        "imported_count": imported,
        "errors": errors,
    }

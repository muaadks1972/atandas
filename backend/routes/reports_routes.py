from fastapi import APIRouter, Request, HTTPException
from fastapi.responses import StreamingResponse
from routes.auth_routes import get_current_user
from models import UserRole
from utils import log_audit
from typing import Optional
from datetime import datetime
import io
import csv
import os
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
import arabic_reshaper
from bidi.algorithm import get_display

router = APIRouter(prefix="/reports", tags=["reports"])

REPORT_ROLES = [
    UserRole.ADMIN,
    UserRole.SENIOR_MANAGEMENT,
    UserRole.DEPARTMENT_MANAGER,
    UserRole.SECTION_MANAGER,
    UserRole.DEPARTMENT_ADMIN,
    UserRole.SECTION_ADMIN,
]


async def _scope_employee_ids(db, user):
    """Return the list of employee ids the caller may include in reports.
    - ADMIN / SENIOR_MANAGEMENT: None (no filter -> all)
    - DEPARTMENT_MANAGER / DEPARTMENT_ADMIN: employees of their department
    - SECTION_MANAGER / SECTION_ADMIN: employees of their section (fallback to department)
    """
    if user.role in (UserRole.ADMIN, UserRole.SENIOR_MANAGEMENT):
        return None
    query = {}
    if user.role in (UserRole.DEPARTMENT_MANAGER, UserRole.DEPARTMENT_ADMIN) and user.department_id:
        query["department_id"] = user.department_id
    elif user.role in (UserRole.SECTION_MANAGER, UserRole.SECTION_ADMIN):
        if user.section_id:
            query["section_id"] = user.section_id
        elif user.department_id:
            query["department_id"] = user.department_id
        else:
            return []
    else:
        return []
    docs = await db.users.find(query, {"_id": 0, "id": 1}).to_list(None)
    return [d["id"] for d in docs]


async def _load_org_lookups(db):
    """Return (depts_by_id, sections_by_id) maps for fast unit-name resolution."""
    depts = {d["id"]: d for d in await db.departments.find({}, {"_id": 0}).to_list(None)}
    sections = {s["id"]: s for s in await db.sections.find({}, {"_id": 0}).to_list(None)}
    return depts, sections


def _unit_name_for(emp: dict, depts: dict, sections: dict) -> str:
    """Return the unit label for an employee: department name if in a department,
    else independent-section name if in an independent section, else 'بدون وحدة'."""
    if not emp:
        return "—"
    dep_id = emp.get("department_id")
    if dep_id and dep_id in depts:
        return depts[dep_id].get("name_ar") or "—"
    sec_id = emp.get("section_id")
    if sec_id and sec_id in sections:
        sec = sections[sec_id]
        # Prefer department name if section is under a department (safety net)
        if sec.get("department_id") and sec["department_id"] in depts:
            return depts[sec["department_id"]].get("name_ar") or sec.get("name_ar") or "—"
        return sec.get("name_ar") or "—"
    return "بدون وحدة"

async def _filter_leaves(db, employee_id, start_date, end_date, status, scoped_ids=None):
    query = {}
    if employee_id:
        query["employee_id"] = employee_id
    elif scoped_ids is not None:
        query["employee_id"] = {"$in": scoped_ids}
    if status:
        query["status"] = status
    if start_date:
        query["start_date"] = {"$gte": start_date}
    if end_date:
        query["end_date"] = {"$lte": end_date}
    # Exclude non-leave types from leave reports (business rule):
    # واجب_رسمي: official duty, is not a leave and must not be aggregated with leaves.
    # مغادرة_مبكرة: tracked separately in early-departures reports.
    query["leave_type"] = {"$nin": ["واجب_رسمي", "مغادرة_مبكرة"]}

    depts, sections = await _load_org_lookups(db)
    leaves = await db.leave_requests.find(query, {"_id": 0}).sort("created_at", -1).to_list(None)
    for leave in leaves:
        emp = await db.users.find_one(
            {"id": leave["employee_id"]},
            {"_id": 0, "full_name": 1, "employee_number": 1, "department_id": 1, "section_id": 1},
        )
        leave["employee_name"] = emp["full_name"] if emp else "غير معروف"
        leave["employee_number"] = emp.get("employee_number", "") if emp else ""
        leave["unit_name"] = _unit_name_for(emp, depts, sections)
    return leaves

@router.get("/leaves")
async def get_leaves_report(
    request: Request,
    employee_id: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    status: Optional[str] = None
):
    db = request.state.db
    user = await get_current_user(request)
    if user.role not in REPORT_ROLES:
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية عرض التقارير")
    scoped_ids = await _scope_employee_ids(db, user)
    leaves = await _filter_leaves(db, employee_id, start_date, end_date, status, scoped_ids)
    return {"total": len(leaves), "leaves": leaves}

@router.get("/leaves/export/csv")
async def export_csv(request: Request, employee_id: Optional[str] = None, start_date: Optional[str] = None, end_date: Optional[str] = None, status: Optional[str] = None):
    db = request.state.db
    user = await get_current_user(request)
    if user.role not in REPORT_ROLES:
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية")
    scoped_ids = await _scope_employee_ids(db, user)
    leaves = await _filter_leaves(db, employee_id, start_date, end_date, status, scoped_ids)
    
    output = io.StringIO()
    output.write('\ufeff')
    writer = csv.writer(output)
    writer.writerow(["ت", "الرقم الوظيفي", "اسم الموظف", "القسم/الشعبة", "نوع الإجازة", "من", "إلى", "عدد الأيام", "الحالة", "السبب"])
    for idx, leave in enumerate(leaves, 1):
        writer.writerow([
            idx,
            leave.get("employee_number", ""), leave.get("employee_name", ""),
            leave.get("unit_name", ""),
            leave.get("leave_type", ""), leave.get("start_date", ""),
            leave.get("end_date", ""), leave.get("days_count", 0),
            leave.get("status", ""), leave.get("reason", "")
        ])
    output.seek(0)
    return StreamingResponse(
        io.BytesIO(output.getvalue().encode('utf-8-sig')),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f"attachment; filename=leaves_{datetime.now().strftime('%Y%m%d')}.csv"}
    )

@router.get("/leaves/export/excel")
async def export_excel(request: Request, employee_id: Optional[str] = None, start_date: Optional[str] = None, end_date: Optional[str] = None, status: Optional[str] = None):
    db = request.state.db
    user = await get_current_user(request)
    if user.role not in REPORT_ROLES:
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية")
    leaves = await _filter_leaves(db, employee_id, start_date, end_date, status)
    
    wb = Workbook()
    ws = wb.active
    ws.title = "تقرير الإجازات"
    ws.sheet_view.rightToLeft = True
    
    headers = ["ت", "الرقم الوظيفي", "اسم الموظف", "القسم/الشعبة", "نوع الإجازة", "من", "إلى", "عدد الأيام", "الحالة", "السبب"]
    header_font = Font(bold=True, color="FFFFFF", size=12)
    header_fill = PatternFill(start_color="005B96", end_color="005B96", fill_type="solid")
    center = Alignment(horizontal="center", vertical="center")
    
    for col_idx, header in enumerate(headers, 1):
        cell = ws.cell(row=1, column=col_idx, value=header)
        cell.font = header_font
        cell.fill = header_fill
        cell.alignment = center
    
    for row_idx, leave in enumerate(leaves, 2):
        ws.cell(row=row_idx, column=1, value=row_idx - 1)
        ws.cell(row=row_idx, column=2, value=leave.get("employee_number", ""))
        ws.cell(row=row_idx, column=3, value=leave.get("employee_name", ""))
        ws.cell(row=row_idx, column=4, value=leave.get("unit_name", ""))
        ws.cell(row=row_idx, column=5, value=leave.get("leave_type", ""))
        ws.cell(row=row_idx, column=6, value=leave.get("start_date", ""))
        ws.cell(row=row_idx, column=7, value=leave.get("end_date", ""))
        ws.cell(row=row_idx, column=8, value=leave.get("days_count", 0))
        ws.cell(row=row_idx, column=9, value=leave.get("status", ""))
        ws.cell(row=row_idx, column=10, value=leave.get("reason", ""))
    
    for col in ws.columns:
        max_len = max((len(str(c.value)) for c in col if c.value), default=15)
        ws.column_dimensions[col[0].column_letter].width = min(max_len + 4, 40)
    
    output = io.BytesIO()
    wb.save(output)
    output.seek(0)
    return StreamingResponse(
        output,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f"attachment; filename=leaves_{datetime.now().strftime('%Y%m%d')}.xlsx"}
    )

def _ar(text):
    if not text:
        return ""
    try:
        return get_display(arabic_reshaper.reshape(str(text)))
    except Exception:
        return str(text)


def _register_arabic_font():
    amiri_path = "/app/backend/fonts/Amiri-Regular.ttf"
    amiri_bold_path = "/app/backend/fonts/Amiri-Bold.ttf"
    font_name = "Helvetica"
    bold_font = "Helvetica-Bold"
    if os.path.exists(amiri_path):
        try:
            pdfmetrics.registerFont(TTFont("Amiri", amiri_path))
            font_name = "Amiri"
            if os.path.exists(amiri_bold_path):
                pdfmetrics.registerFont(TTFont("Amiri-Bold", amiri_bold_path))
                bold_font = "Amiri-Bold"
            else:
                bold_font = "Amiri"
        except Exception:
            pass
    return font_name, bold_font


async def _resolve_logo_path(db) -> Optional[str]:
    settings = await db.settings.find_one({"id": "app_settings"}, {"_id": 0}) or {}
    logo_url = settings.get("logo_url", "/logo.jpg")
    # Uploaded logos live in /app/uploads; default lives in /app/frontend/public
    if logo_url.startswith("/uploads/"):
        p = os.path.join("/app", logo_url.lstrip("/"))
    else:
        p = os.path.join("/app/frontend/public", logo_url.lstrip("/"))
    return p if os.path.exists(p) else None


async def _draw_header(c, width, height, db, font_name, bold_font, title: str, subtitle_lines: list):
    """Draw the company logo + name + report title. Returns the y position below the header."""
    settings = await db.settings.find_one({"id": "app_settings"}, {"_id": 0}) or {}
    company_name = settings.get("company_name", "الشركة العامة لإدارة المطارات والملاحة الجوية")

    logo_path = await _resolve_logo_path(db)
    top = height - 30

    # Logo on the top-left corner (RTL: right for Arabic, but logo usually on the outer edge)
    if logo_path:
        try:
            c.drawImage(logo_path, 40, top - 70, width=70, height=70, preserveAspectRatio=True, mask='auto')
        except Exception:
            pass

    # Company name (right side)
    c.setFillColorRGB(0, 0.36, 0.59)
    c.setFont(bold_font, 15)
    c.drawRightString(width - 40, top - 15, _ar(company_name))
    # Report title
    c.setFillColorRGB(0.12, 0.16, 0.22)
    c.setFont(bold_font, 18)
    c.drawRightString(width - 40, top - 42, _ar(title))
    # Subtitle lines
    c.setFillColorRGB(0.29, 0.33, 0.4)
    c.setFont(font_name, 10)
    sy = top - 62
    for line in subtitle_lines:
        c.drawRightString(width - 40, sy, _ar(line))
        sy -= 15

    # Divider line
    c.setStrokeColorRGB(0, 0.36, 0.59)
    c.setLineWidth(1.2)
    divider_y = top - 82
    c.line(40, divider_y, width - 40, divider_y)
    c.setFillColorRGB(0, 0, 0)  # reset
    return divider_y - 20

@router.get("/attendance/monthly")
async def monthly_attendance(request: Request, month: Optional[str] = None):
    db = request.state.db
    user = await get_current_user(request)
    if user.role not in REPORT_ROLES:
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية")
    # month format: YYYY-MM. Default: current month
    if not month:
        month = datetime.now().strftime("%Y-%m")
    prefix = month
    scoped_ids = await _scope_employee_ids(db, user)
    depts, sections = await _load_org_lookups(db)
    att_query = {"date": {"$regex": f"^{prefix}"}}
    if scoped_ids is not None:
        att_query["employee_id"] = {"$in": scoped_ids}
    records = await db.attendance.find(att_query, {"_id": 0}).sort("date", 1).to_list(None)
    # Enrich with employee info
    employees = {}
    for r in records:
        eid = r["employee_id"]
        if eid not in employees:
            emp = await db.users.find_one({"id": eid}, {"_id": 0, "full_name": 1, "employee_number": 1, "department_id": 1, "section_id": 1})
            employees[eid] = emp or {}
        r["employee_name"] = employees[eid].get("full_name", "غير معروف")
        r["employee_number"] = employees[eid].get("employee_number", "")
    # Group per employee
    grouped = {}
    for r in records:
        eid = r["employee_id"]
        if eid not in grouped:
            grouped[eid] = {
                "employee_id": eid,
                "employee_name": r["employee_name"],
                "employee_number": r["employee_number"],
                "unit_name": _unit_name_for(employees.get(eid), depts, sections),
                "auto_count": 0,
                "manual_count": 0,
                "total_days": 0,
                "records": []
            }
        grouped[eid]["records"].append({
            "date": r["date"],
            "check_out": r.get("check_out"),
            "source": r.get("check_out_source"),
            "notes": r.get("check_out_notes"),
        })
        grouped[eid]["total_days"] += 1
        if r.get("check_out_source") == "طلب_إجازة":
            grouped[eid]["auto_count"] += 1
        else:
            grouped[eid]["manual_count"] += 1
    return {"month": month, "groups": list(grouped.values()), "total_records": len(records)}


@router.get("/attendance/monthly/pdf")
async def monthly_attendance_pdf(request: Request, month: Optional[str] = None):
    db = request.state.db
    user = await get_current_user(request)
    if user.role not in REPORT_ROLES:
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية")
    if not month:
        month = datetime.now().strftime("%Y-%m")
    # Reuse aggregation
    data = await monthly_attendance(request, month)

    font_name, bold_font = _register_arabic_font()

    output = io.BytesIO()
    c = canvas.Canvas(output, pagesize=A4)
    width, height = A4

    y = await _draw_header(
        c, width, height, db, font_name, bold_font,
        title=f"تقرير الحضور الشهري - {month}",
        subtitle_lines=[
            f"تاريخ الإصدار: {datetime.now().strftime('%Y-%m-%d %H:%M')}",
            f"إجمالي السجلات: {data['total_records']}"
        ]
    )

    for idx, grp in enumerate(data["groups"], 1):
        if y < 100:
            c.showPage()
            y = await _draw_header(
                c, width, height, db, font_name, bold_font,
                title=f"تقرير الحضور الشهري - {month}",
                subtitle_lines=[]
            )
        # Employee header
        c.setFillColorRGB(0, 0.36, 0.59)
        c.rect(30, y - 5, width - 60, 26, fill=True, stroke=False)
        c.setFillColorRGB(1, 1, 1)
        c.setFont(bold_font, 12)
        c.drawRightString(width - 40, y + 5, _ar(f"{idx}. {grp['employee_name']} (رقم: {grp['employee_number']}) - {grp.get('unit_name','')}"))
        c.setFont(font_name, 9)
        c.drawString(50, y + 5, _ar(f"يدوي: {grp['manual_count']} | تلقائي: {grp['auto_count']} | الإجمالي: {grp['total_days']}"))
        c.setFillColorRGB(0, 0, 0)
        y -= 30
        c.setFont(font_name, 10)
        for rec in grp["records"]:
            if y < 60:
                c.showPage()
                y = height - 60
                c.setFont(font_name, 10)
            src = "تلقائي - طلب إجازة" if rec.get("source") == "طلب_إجازة" else "يدوي"
            checkout_time = rec["check_out"][11:19] if rec.get("check_out") else "—"
            c.drawRightString(width - 60, y, _ar(rec["date"]))
            c.drawRightString(width - 180, y, checkout_time)
            c.drawRightString(width - 300, y, _ar(src))
            y -= 16
        y -= 10

    c.save()
    output.seek(0)
    return StreamingResponse(
        output,
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename=attendance_{month}.pdf"}
    )

@router.get("/leaves/export/pdf")
async def export_pdf(request: Request, employee_id: Optional[str] = None, start_date: Optional[str] = None, end_date: Optional[str] = None, status: Optional[str] = None):
    db = request.state.db
    user = await get_current_user(request)
    if user.role not in REPORT_ROLES:
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية")
    leaves = await _filter_leaves(db, employee_id, start_date, end_date, status)

    font_name, bold_font = _register_arabic_font()

    output = io.BytesIO()
    c = canvas.Canvas(output, pagesize=A4)
    width, height = A4

    y = await _draw_header(
        c, width, height, db, font_name, bold_font,
        title="تقرير الإجازات",
        subtitle_lines=[
            f"تاريخ الإصدار: {datetime.now().strftime('%Y-%m-%d %H:%M')}",
            f"إجمالي الطلبات: {len(leaves)}"
        ]
    )

    c.setFillColorRGB(0, 0.36, 0.59)
    c.rect(30, y - 5, width - 60, 22, fill=True, stroke=False)
    c.setFillColorRGB(1, 1, 1)
    c.setFont(font_name, 10)

    headers = ["الحالة", "الأيام", "إلى", "من", "النوع", "القسم/الشعبة", "الموظف", "ت"]
    x_positions = [55, 105, 160, 235, 305, 375, 470, 540]
    for x_pos, h in zip(x_positions, headers):
        c.drawString(x_pos, y + 3, _ar(h))

    c.setFillColorRGB(0, 0, 0)
    y -= 25
    for idx, leave in enumerate(leaves, 1):
        if y < 60:
            c.showPage()
            y = await _draw_header(
                c, width, height, db, font_name, bold_font,
                title="تقرير الإجازات",
                subtitle_lines=[]
            )
            c.setFont(font_name, 10)
        c.drawString(55, y, _ar(str(leave.get("status", "")).replace("_", " ")))
        c.drawString(105, y, str(leave.get("days_count", 0)))
        c.drawString(160, y, leave.get("end_date", ""))
        c.drawString(235, y, leave.get("start_date", ""))
        c.drawString(305, y, _ar(str(leave.get("leave_type", "")).replace("_", " ")))
        c.drawString(375, y, _ar((leave.get("unit_name") or "")[:14]))
        c.drawString(470, y, _ar(leave.get("employee_name", "")[:20]))
        c.drawString(540, y, str(idx))
        y -= 20

    c.save()
    output.seek(0)
    return StreamingResponse(
        output,
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename=leaves_{datetime.now().strftime('%Y%m%d')}.pdf"}
    )


# ============================================================
# NEW REPORTS: department leaves, early departures, export-all, backup/restore
# ============================================================

async def _leaves_by_department(db, month: Optional[str], scoped_ids=None):
    """Aggregate leaves grouped by unit (department, or independent section) for the given month (YYYY-MM)."""
    if not month:
        month = datetime.now().strftime("%Y-%m")
    prefix = month
    leave_query = {
        "start_date": {"$regex": f"^{prefix}"},
        # واجب_رسمي is not a leave and مغادرة_مبكرة is tracked separately.
        "leave_type": {"$nin": ["واجب_رسمي", "مغادرة_مبكرة"]},
    }
    if scoped_ids is not None:
        leave_query["employee_id"] = {"$in": scoped_ids}
    leaves = await db.leave_requests.find(
        leave_query,
        {"_id": 0}
    ).sort("start_date", 1).to_list(None)

    # Load lookup for users + departments + sections
    users = {u["id"]: u for u in await db.users.find({}, {"_id": 0}).to_list(None)}
    depts, sections = await _load_org_lookups(db)

    grouped = {}
    NO_UNIT = "__no_unit__"
    for l in leaves:
        emp = users.get(l["employee_id"])
        if not emp:
            continue
        # Determine unit key: department, or independent section, or "no unit"
        unit_key = None
        unit_name = None
        dep_id = emp.get("department_id")
        sec_id = emp.get("section_id")
        if dep_id and dep_id in depts:
            unit_key = f"dept:{dep_id}"
            unit_name = depts[dep_id].get("name_ar", "—")
        elif sec_id and sec_id in sections and not sections[sec_id].get("department_id"):
            unit_key = f"sec:{sec_id}"
            unit_name = sections[sec_id].get("name_ar", "—")
        else:
            unit_key = NO_UNIT
            unit_name = "بدون وحدة"

        if unit_key not in grouped:
            grouped[unit_key] = {
                "department_id": dep_id if unit_key.startswith("dept:") else None,
                "section_id": sec_id if unit_key.startswith("sec:") else None,
                "department_name": unit_name,
                "total_leaves": 0,
                "types_breakdown": {},
                "employees": {}
            }
        g = grouped[unit_key]
        g["total_leaves"] += 1
        t = l["leave_type"]
        g["types_breakdown"][t] = g["types_breakdown"].get(t, 0) + 1
        if emp["id"] not in g["employees"]:
            g["employees"][emp["id"]] = {
                "employee_id": emp["id"],
                "employee_name": emp["full_name"],
                "employee_number": emp.get("employee_number", ""),
                "leaves_count": 0,
                "total_days": 0,
                "requests": []
            }
        e = g["employees"][emp["id"]]
        e["leaves_count"] += 1
        e["total_days"] += l.get("days_count", 0)
        e["requests"].append({
            "id": l["id"], "leave_type": l["leave_type"],
            "start_date": l["start_date"], "end_date": l["end_date"],
            "days_count": l.get("days_count", 0), "status": l.get("status")
        })

    for g in grouped.values():
        g["employees"] = list(g["employees"].values())
    return {"month": month, "groups": list(grouped.values()), "total_records": len(leaves)}


@router.get("/leaves/by-department")
async def leaves_by_department(request: Request, month: Optional[str] = None):
    db = request.state.db
    user = await get_current_user(request)
    if user.role not in REPORT_ROLES:
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية")
    scoped_ids = await _scope_employee_ids(db, user)
    return await _leaves_by_department(db, month, scoped_ids)


@router.get("/leaves/by-department/pdf")
async def leaves_by_department_pdf(request: Request, month: Optional[str] = None):
    db = request.state.db
    user = await get_current_user(request)
    if user.role not in REPORT_ROLES:
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية")
    scoped_ids = await _scope_employee_ids(db, user)
    data = await _leaves_by_department(db, month, scoped_ids)
    if not month:
        month = data["month"]

    font_name, bold_font = _register_arabic_font()
    output = io.BytesIO()
    c = canvas.Canvas(output, pagesize=A4)
    width, height = A4

    y = await _draw_header(c, width, height, db, font_name, bold_font,
        title=f"تقرير إجازات الأقسام - {month}",
        subtitle_lines=[
            f"تاريخ الإصدار: {datetime.now().strftime('%Y-%m-%d %H:%M')}",
            f"إجمالي الطلبات: {data['total_records']}"
        ])

    for grp in data["groups"]:
        if y < 120:
            c.showPage()
            y = await _draw_header(c, width, height, db, font_name, bold_font,
                title=f"تقرير إجازات الأقسام - {month}", subtitle_lines=[])
        c.setFillColorRGB(0, 0.36, 0.59)
        c.rect(30, y - 5, width - 60, 26, fill=True, stroke=False)
        c.setFillColorRGB(1, 1, 1)
        c.setFont(bold_font, 12)
        c.drawRightString(width - 40, y + 5, _ar(f"القسم/الشعبة: {grp['department_name']}"))
        c.setFont(font_name, 9)
        types_summary = " | ".join([f"{t.replace('_',' ')}: {n}" for t, n in grp["types_breakdown"].items()])
        c.drawString(50, y + 5, _ar(f"إجمالي: {grp['total_leaves']} | {types_summary}"))
        c.setFillColorRGB(0, 0, 0)
        y -= 30
        c.setFont(font_name, 10)
        for idx, emp in enumerate(grp["employees"], 1):
            if y < 60:
                c.showPage()
                y = height - 60
                c.setFont(font_name, 10)
            c.setFillColorRGB(0.94, 0.96, 1)
            c.rect(30, y - 3, width - 60, 18, fill=True, stroke=False)
            c.setFillColorRGB(0, 0, 0)
            c.drawRightString(width - 40, y + 2, _ar(f"{idx}. {emp['employee_name']} (رقم: {emp['employee_number']})"))
            c.drawString(50, y + 2, _ar(f"عدد الطلبات: {emp['leaves_count']} - مجموع الأيام: {emp['total_days']}"))
            y -= 20
            for r in emp["requests"]:
                if y < 60:
                    c.showPage()
                    y = height - 60
                c.drawRightString(width - 60, y, _ar(f"{r['leave_type'].replace('_',' ')} - {r['start_date']} → {r['end_date']}"))
                c.drawString(60, y, _ar(f"{r['days_count']} يوم - {(r['status'] or '').replace('_',' ')}"))
                y -= 15
            y -= 6
        y -= 10

    c.save()
    output.seek(0)
    return StreamingResponse(output, media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename=leaves_by_department_{month}.pdf"})


@router.get("/early-departures")
async def early_departures(request: Request, start_date: Optional[str] = None, end_date: Optional[str] = None):
    db = request.state.db
    user = await get_current_user(request)
    if user.role not in REPORT_ROLES:
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية")
    query = {"leave_type": "مغادرة_مبكرة"}
    scoped_ids = await _scope_employee_ids(db, user)
    if scoped_ids is not None:
        query["employee_id"] = {"$in": scoped_ids}
    if start_date:
        query["start_date"] = {"$gte": start_date}
    if end_date:
        query["end_date"] = {"$lte": end_date}
    records = await db.leave_requests.find(query, {"_id": 0}).sort("created_at", -1).to_list(None)
    depts, sections = await _load_org_lookups(db)
    for r in records:
        emp = await db.users.find_one({"id": r["employee_id"]}, {"_id": 0, "full_name": 1, "employee_number": 1, "department_id": 1, "section_id": 1})
        r["employee_name"] = emp["full_name"] if emp else "غير معروف"
        r["employee_number"] = emp.get("employee_number", "") if emp else ""
        r["department_name"] = _unit_name_for(emp, depts, sections)
        r["unit_name"] = r["department_name"]
    return {"total": len(records), "records": records}


@router.get("/early-departures/pdf")
async def early_departures_pdf(request: Request, start_date: Optional[str] = None, end_date: Optional[str] = None):
    db = request.state.db
    user = await get_current_user(request)
    if user.role not in REPORT_ROLES:
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية")
    data = await early_departures(request, start_date, end_date)

    font_name, bold_font = _register_arabic_font()
    output = io.BytesIO()
    c = canvas.Canvas(output, pagesize=A4)
    width, height = A4

    period_label = ""
    if start_date or end_date:
        period_label = f"من {start_date or '—'} إلى {end_date or '—'}"

    y = await _draw_header(c, width, height, db, font_name, bold_font,
        title="تقرير المغادرات المبكرة (الزمنيات)",
        subtitle_lines=[
            f"تاريخ الإصدار: {datetime.now().strftime('%Y-%m-%d %H:%M')}",
            f"إجمالي السجلات: {data['total']}",
            period_label
        ] if period_label else [
            f"تاريخ الإصدار: {datetime.now().strftime('%Y-%m-%d %H:%M')}",
            f"إجمالي السجلات: {data['total']}"
        ])

    c.setFillColorRGB(0, 0.36, 0.59)
    c.rect(30, y - 5, width - 60, 22, fill=True, stroke=False)
    c.setFillColorRGB(1, 1, 1)
    c.setFont(font_name, 10)
    headers = ["الحالة", "وقت المغادرة", "التاريخ", "القسم/الشعبة", "الموظف", "ت"]
    x_positions = [55, 135, 225, 320, 425, 540]
    for x, h in zip(x_positions, headers):
        c.drawString(x, y + 3, _ar(h))
    c.setFillColorRGB(0, 0, 0)
    y -= 25

    for idx, r in enumerate(data["records"], 1):
        if y < 60:
            c.showPage()
            y = height - 60
            c.setFont(font_name, 10)
        try:
            t = r["created_at"][11:19]
        except Exception:
            t = ""
        c.drawString(55, y, _ar((r.get("status") or "").replace("_", " ")))
        c.drawString(135, y, t)
        c.drawString(225, y, r.get("start_date", ""))
        c.drawString(320, y, _ar((r.get("department_name") or "")[:16]))
        c.drawString(425, y, _ar(r.get("employee_name", "")[:20]))
        c.drawString(540, y, str(idx))
        y -= 18

    c.save()
    output.seek(0)
    return StreamingResponse(output, media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename=early_departures_{datetime.now().strftime('%Y%m%d')}.pdf"})


async def _get_hours_per_leave_day_for_report(db) -> float:
    settings = await db.settings.find_one({"id": "app_settings"}, {"_id": 0}) or {}
    try:
        val = float(settings.get("hours_per_leave_day") or 7)
        return val if val > 0 else 7.0
    except (TypeError, ValueError):
        return 7.0


@router.get("/early-departures/monthly")
async def early_departures_monthly(request: Request, month: Optional[str] = None):
    """Monthly summary: per-employee total early-departure hours + deducted days."""
    db = request.state.db
    user = await get_current_user(request)
    if user.role not in REPORT_ROLES:
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية")
    ym = month or datetime.now().strftime("%Y-%m")
    hours_per_day = await _get_hours_per_leave_day_for_report(db)

    scoped_ids = await _scope_employee_ids(db, user)
    ed_query = {"leave_type": "مغادرة_مبكرة", "start_date": {"$regex": f"^{ym}"}}
    if scoped_ids is not None:
        ed_query["employee_id"] = {"$in": scoped_ids}
    records = await db.leave_requests.find(
        ed_query,
        {"_id": 0}
    ).sort("start_date", 1).to_list(None)

    depts, sections = await _load_org_lookups(db)

    # Group by employee
    by_employee = {}
    for r in records:
        emp_id = r["employee_id"]
        if emp_id not in by_employee:
            emp = await db.users.find_one({"id": emp_id}, {"_id": 0, "full_name": 1, "employee_number": 1, "department_id": 1, "section_id": 1})
            by_employee[emp_id] = {
                "employee_id": emp_id,
                "employee_name": emp["full_name"] if emp else "غير معروف",
                "employee_number": emp.get("employee_number", "") if emp else "",
                "department_name": _unit_name_for(emp, depts, sections),
                "approved_hours": 0.0,
                "pending_hours": 0.0,
                "total_requests": 0,
                "approved_requests": 0,
                "requests": [],
            }
        g = by_employee[emp_id]
        h = float(r.get("hours") or 0)
        status = r.get("status") or ""
        if status == "موافقة_نهائية":
            g["approved_hours"] += h
            g["approved_requests"] += 1
        elif status in ("قيد_الانتظار", "موافقة_المدير", "موافقة_القسم"):
            g["pending_hours"] += h
        g["total_requests"] += 1
        g["requests"].append({
            "start_date": r.get("start_date"),
            "created_at": r.get("created_at"),
            "hours": h,
            "reason": r.get("reason"),
            "status": status,
        })

    groups = []
    total_approved_hours = 0.0
    total_deducted_days = 0
    for g in by_employee.values():
        g["approved_hours"] = round(g["approved_hours"], 2)
        g["pending_hours"] = round(g["pending_hours"], 2)
        g["deducted_days"] = int(g["approved_hours"] // hours_per_day)
        total_approved_hours += g["approved_hours"]
        total_deducted_days += g["deducted_days"]
        groups.append(g)

    groups.sort(key=lambda x: (-x["approved_hours"], x["employee_name"]))
    return {
        "month": ym,
        "hours_per_leave_day": hours_per_day,
        "total_employees": len(groups),
        "total_records": len(records),
        "total_approved_hours": round(total_approved_hours, 2),
        "total_deducted_days": total_deducted_days,
        "groups": groups,
    }


@router.get("/early-departures/monthly/pdf")
async def early_departures_monthly_pdf(request: Request, month: Optional[str] = None):
    db = request.state.db
    user = await get_current_user(request)
    if user.role not in REPORT_ROLES:
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية")
    data = await early_departures_monthly(request, month)
    ym = data["month"]
    hours_per_day = data["hours_per_leave_day"]

    font_name, bold_font = _register_arabic_font()
    output = io.BytesIO()
    c = canvas.Canvas(output, pagesize=A4)
    width, height = A4

    y = await _draw_header(
        c, width, height, db, font_name, bold_font,
        title="التقرير الشهري للمغادرات المبكرة",
        subtitle_lines=[
            f"الشهر: {ym}",
            f"القاعدة: كل {hours_per_day:g} ساعات = يوم واحد من الرصيد",
            f"عدد الموظفين: {data['total_employees']} - إجمالي الساعات المعتمدة: {data['total_approved_hours']:g} - إجمالي الأيام المخصومة: {data['total_deducted_days']}",
            f"تاريخ الإصدار: {datetime.now().strftime('%Y-%m-%d %H:%M')}",
        ],
    )

    # Table header ribbon
    c.setFillColorRGB(0, 0.36, 0.59)
    c.rect(30, y - 5, width - 60, 22, fill=True, stroke=False)
    c.setFillColorRGB(1, 1, 1)
    c.setFont(bold_font, 10)
    header_row = ["أيام مخصومة", "ساعات معتمدة", "طلبات معتمدة", "إجمالي الطلبات", "القسم/الشعبة", "الرقم", "الموظف", "ت"]
    header_x = [40, 115, 190, 260, 335, 435, 490, 560]
    for x, h in zip(header_x, header_row):
        c.drawString(x, y + 3, _ar(h))
    c.setFillColorRGB(0, 0, 0)
    y -= 25

    c.setFont(font_name, 10)
    for idx, g in enumerate(data["groups"], 1):
        if y < 90:
            c.showPage()
            y = height - 60
            c.setFont(font_name, 10)
        c.drawString(40, y, str(g["deducted_days"]))
        c.drawString(115, y, f"{g['approved_hours']:g}")
        c.drawString(190, y, str(g["approved_requests"]))
        c.drawString(260, y, str(g["total_requests"]))
        c.drawString(335, y, _ar((g.get("department_name") or "")[:15]))
        c.drawString(435, y, str(g["employee_number"]))
        c.drawString(490, y, _ar(g["employee_name"][:18]))
        c.drawString(560, y, str(idx))
        y -= 18

    c.save()
    output.seek(0)
    return StreamingResponse(output, media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename=early_departures_monthly_{ym}.pdf"})


@router.get("/export-all")
async def export_all_excel(request: Request):
    """Export system data into one multi-sheet .xlsx file.

    Scoping:
    - ADMIN / SENIOR_MANAGEMENT: full export (all users, all leaves, all attendance, all departments/sections, audit log).
    - DEPARTMENT_MANAGER: only employees in their department + related leaves & attendance + their department. No audit log.
    - Independent SECTION_MANAGER (section has no department_id): only employees in their section + related leaves & attendance + their section. No audit log.
    - Others: 403.
    """
    db = request.state.db
    user = await get_current_user(request)

    allowed = False
    is_full = False
    scoped_ids: Optional[list] = None
    scope_dept_id: Optional[str] = None
    scope_section_id: Optional[str] = None

    if user.role in (UserRole.ADMIN, UserRole.SENIOR_MANAGEMENT):
        allowed = True
        is_full = True
    elif user.role == UserRole.DEPARTMENT_MANAGER and user.department_id:
        allowed = True
        scope_dept_id = user.department_id
        docs = await db.users.find({"department_id": scope_dept_id}, {"_id": 0, "id": 1}).to_list(None)
        scoped_ids = [d["id"] for d in docs]
    elif user.role == UserRole.SECTION_MANAGER and user.section_id:
        section = await db.sections.find_one({"id": user.section_id}, {"_id": 0})
        if section and not section.get("department_id"):
            allowed = True
            scope_section_id = user.section_id
            docs = await db.users.find({"section_id": scope_section_id}, {"_id": 0, "id": 1}).to_list(None)
            scoped_ids = [d["id"] for d in docs]

    if not allowed:
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية تصدير البيانات")

    wb = Workbook()
    wb.remove(wb.active)
    header_fill = PatternFill("solid", fgColor="005B96")
    header_font = Font(color="FFFFFF", bold=True)

    async def _write_sheet(name, rows, columns):
        ws = wb.create_sheet(title=name[:31])
        ws.sheet_view.rightToLeft = True
        for c_idx, col in enumerate(columns, 1):
            cell = ws.cell(row=1, column=c_idx, value=col)
            cell.fill = header_fill
            cell.font = header_font
            cell.alignment = Alignment(horizontal="center")
        for r_idx, row in enumerate(rows, 2):
            for c_idx, col in enumerate(columns, 1):
                val = row.get(col)
                if isinstance(val, (dict, list)):
                    val = str(val)
                ws.cell(row=r_idx, column=c_idx, value=val)
        for col_cells in ws.columns:
            length = max((len(str(c.value or "")) for c in col_cells), default=10)
            ws.column_dimensions[col_cells[0].column_letter].width = min(40, length + 2)

    # Users
    user_query = {} if is_full else {"id": {"$in": scoped_ids or []}}
    users_data = await db.users.find(user_query, {"_id": 0, "password_hash": 0}).to_list(None)
    depts_map, sections_map = await _load_org_lookups(db)
    for idx, u in enumerate(users_data, 1):
        b = u.get("leave_balances") or {}
        u["balance_annual"] = b.get("annual", 0)
        u["seq"] = idx
        u["unit_name"] = _unit_name_for(u, depts_map, sections_map)
    await _write_sheet("الموظفون", users_data, ["seq", "id", "full_name", "employee_number", "unit_name", "email", "role", "work_type", "department_id", "section_id", "direct_manager_id", "balance_annual", "balance_last_credit", "is_active", "created_at"])

    users_by_id = {u["id"]: u for u in users_data}

    # Leaves
    leaves_query = {} if is_full else {"employee_id": {"$in": scoped_ids or []}}
    leaves_data = await db.leave_requests.find(leaves_query, {"_id": 0}).to_list(None)
    for idx, l in enumerate(leaves_data, 1):
        l["seq"] = idx
        emp = users_by_id.get(l.get("employee_id"), {})
        l["employee_name"] = emp.get("full_name", "")
        l["unit_name"] = emp.get("unit_name", "")
    await _write_sheet("الإجازات", leaves_data, ["seq", "id", "employee_name", "unit_name", "leave_type", "start_date", "end_date", "days_count", "reason", "status", "approved_by", "attachment_url", "created_at", "updated_at"])

    # Attendance
    att_query = {} if is_full else {"employee_id": {"$in": scoped_ids or []}}
    attendance_data = await db.attendance.find(att_query, {"_id": 0}).to_list(None)
    for idx, a in enumerate(attendance_data, 1):
        a["seq"] = idx
        emp = users_by_id.get(a.get("employee_id"), {})
        a["employee_name"] = emp.get("full_name", "")
        a["unit_name"] = emp.get("unit_name", "")
    await _write_sheet("الحضور", attendance_data, ["seq", "id", "employee_name", "unit_name", "date", "check_out", "check_out_source", "check_out_notes", "verified_by_fingerprint", "created_at"])

    # Departments
    if is_full:
        depts_data = await db.departments.find({}, {"_id": 0}).to_list(None)
    elif scope_dept_id:
        depts_data = await db.departments.find({"id": scope_dept_id}, {"_id": 0}).to_list(None)
    else:
        depts_data = []
    await _write_sheet("الأقسام", depts_data, ["id", "name_ar", "manager_id", "created_at"])

    # Sections
    if is_full:
        sections_data = await db.sections.find({}, {"_id": 0}).to_list(None)
    elif scope_dept_id:
        sections_data = await db.sections.find({"department_id": scope_dept_id}, {"_id": 0}).to_list(None)
    elif scope_section_id:
        sections_data = await db.sections.find({"id": scope_section_id}, {"_id": 0}).to_list(None)
    else:
        sections_data = []
    await _write_sheet("الشعب", sections_data, ["id", "name_ar", "department_id", "manager_id", "created_at"])

    # Audit log — full export only (privileged)
    if is_full:
        audit_data = await db.audit_logs.find({}, {"_id": 0}).sort("timestamp", -1).limit(2000).to_list(2000)
        for a in audit_data:
            a["user_name"] = users_by_id.get(a.get("user_id"), {}).get("full_name", "")
        await _write_sheet("سجل التدقيق", audit_data, ["id", "user_name", "action", "details", "ip_address", "timestamp"])

    out = io.BytesIO()
    wb.save(out)
    out.seek(0)
    scope_label = "الكل" if is_full else (f"قسم:{scope_dept_id}" if scope_dept_id else f"شعبة:{scope_section_id}")
    await log_audit(db, user.id, "تصدير_كل_البيانات", f"النطاق: {scope_label} | إجمالي: {len(users_data)+len(leaves_data)+len(attendance_data)} سجل", request)
    return StreamingResponse(out, media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f"attachment; filename=system_export_{datetime.now().strftime('%Y%m%d_%H%M')}.xlsx"})


# ============================================================
# BACKUP / RESTORE (Admin only)
# ============================================================

BACKUP_COLLECTIONS = ["users", "leave_requests", "attendance", "departments", "sections", "audit_logs", "notifications", "settings", "otps"]

@router.get("/backup")
async def download_backup(request: Request):
    """Full JSON backup of the database. Admin only.
    The browser will let the user choose the save location via the download dialog.
    """
    db = request.state.db
    user = await get_current_user(request)
    if user.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية")
    import json
    dump = {"version": "1.0", "generated_at": datetime.now().isoformat(), "collections": {}}
    for coll in BACKUP_COLLECTIONS:
        docs = await db[coll].find({}, {"_id": 0}).to_list(None)
        dump["collections"][coll] = docs
    payload = json.dumps(dump, ensure_ascii=False, default=str, indent=2).encode("utf-8")
    await log_audit(db, user.id, "نسخة_احتياطية", f"عدد المجموعات: {len(BACKUP_COLLECTIONS)}", request)
    return StreamingResponse(
        io.BytesIO(payload),
        media_type="application/json",
        headers={"Content-Disposition": f"attachment; filename=gcaan_backup_{datetime.now().strftime('%Y%m%d_%H%M%S')}.json"}
    )


@router.post("/restore")
async def upload_restore(request: Request):
    """Restore from a JSON backup previously downloaded by download_backup.
    Body: multipart/form-data with 'file' field (backup .json). Admin only.
    Behavior: For each collection in the backup, DROPS the current collection and inserts backup docs.
    """
    import json
    from fastapi import UploadFile

    db = request.state.db
    user = await get_current_user(request)
    if user.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية")

    form = await request.form()
    up: UploadFile = form.get("file")
    if not up:
        raise HTTPException(status_code=400, detail="لم يتم إرفاق ملف")
    raw = await up.read()
    try:
        dump = json.loads(raw.decode("utf-8"))
    except Exception:
        raise HTTPException(status_code=400, detail="ملف النسخة الاحتياطية غير صالح (JSON)")
    if "collections" not in dump:
        raise HTTPException(status_code=400, detail="بنية النسخة الاحتياطية غير صحيحة")

    restored = {}
    for coll, docs in dump["collections"].items():
        if coll not in BACKUP_COLLECTIONS:
            continue
        await db[coll].delete_many({})
        if docs:
            await db[coll].insert_many(docs)
        restored[coll] = len(docs)

    await log_audit(db, user.id, "استرجاع_نسخة_احتياطية", f"مستعاد: {restored}", request)
    return {"message": "تم الاسترجاع بنجاح", "restored": restored}

from fastapi import APIRouter, Request, HTTPException
from fastapi.responses import StreamingResponse
from routes.auth_routes import get_current_user
from models import UserRole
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

REPORT_ROLES = [UserRole.ADMIN, UserRole.SENIOR_MANAGEMENT, UserRole.DEPARTMENT_MANAGER, UserRole.SECTION_MANAGER]

async def _filter_leaves(db, employee_id, start_date, end_date, status):
    query = {}
    if employee_id:
        query["employee_id"] = employee_id
    if status:
        query["status"] = status
    if start_date:
        query["start_date"] = {"$gte": start_date}
    if end_date:
        query["end_date"] = {"$lte": end_date}
    
    leaves = await db.leave_requests.find(query, {"_id": 0}).sort("created_at", -1).to_list(None)
    for leave in leaves:
        emp = await db.users.find_one({"id": leave["employee_id"]}, {"_id": 0, "full_name": 1, "employee_number": 1})
        leave["employee_name"] = emp["full_name"] if emp else "غير معروف"
        leave["employee_number"] = emp["employee_number"] if emp else ""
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
    leaves = await _filter_leaves(db, employee_id, start_date, end_date, status)
    return {"total": len(leaves), "leaves": leaves}

@router.get("/leaves/export/csv")
async def export_csv(request: Request, employee_id: Optional[str] = None, start_date: Optional[str] = None, end_date: Optional[str] = None, status: Optional[str] = None):
    db = request.state.db
    user = await get_current_user(request)
    if user.role not in REPORT_ROLES:
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية")
    leaves = await _filter_leaves(db, employee_id, start_date, end_date, status)
    
    output = io.StringIO()
    output.write('\ufeff')
    writer = csv.writer(output)
    writer.writerow(["الرقم الوظيفي", "اسم الموظف", "نوع الإجازة", "من", "إلى", "عدد الأيام", "الحالة", "السبب"])
    for leave in leaves:
        writer.writerow([
            leave.get("employee_number", ""), leave.get("employee_name", ""),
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
    
    headers = ["الرقم الوظيفي", "اسم الموظف", "نوع الإجازة", "من", "إلى", "عدد الأيام", "الحالة", "السبب"]
    header_font = Font(bold=True, color="FFFFFF", size=12)
    header_fill = PatternFill(start_color="005B96", end_color="005B96", fill_type="solid")
    center = Alignment(horizontal="center", vertical="center")
    
    for col_idx, header in enumerate(headers, 1):
        cell = ws.cell(row=1, column=col_idx, value=header)
        cell.font = header_font
        cell.fill = header_fill
        cell.alignment = center
    
    for row_idx, leave in enumerate(leaves, 2):
        ws.cell(row=row_idx, column=1, value=leave.get("employee_number", ""))
        ws.cell(row=row_idx, column=2, value=leave.get("employee_name", ""))
        ws.cell(row=row_idx, column=3, value=leave.get("leave_type", ""))
        ws.cell(row=row_idx, column=4, value=leave.get("start_date", ""))
        ws.cell(row=row_idx, column=5, value=leave.get("end_date", ""))
        ws.cell(row=row_idx, column=6, value=leave.get("days_count", 0))
        ws.cell(row=row_idx, column=7, value=leave.get("status", ""))
        ws.cell(row=row_idx, column=8, value=leave.get("reason", ""))
    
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
    records = await db.attendance.find({"date": {"$regex": f"^{prefix}"}}, {"_id": 0}).sort("date", 1).to_list(None)
    # Enrich with employee info
    employees = {}
    for r in records:
        eid = r["employee_id"]
        if eid not in employees:
            emp = await db.users.find_one({"id": eid}, {"_id": 0, "full_name": 1, "employee_number": 1, "department_id": 1})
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

    for grp in data["groups"]:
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
        c.drawRightString(width - 40, y + 5, _ar(f"{grp['employee_name']} (رقم: {grp['employee_number']})"))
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

    headers = ["الحالة", "الأيام", "إلى", "من", "النوع", "الموظف"]
    x_positions = [70, 130, 200, 285, 370, 470]
    for x_pos, h in zip(x_positions, headers):
        c.drawString(x_pos, y + 3, _ar(h))

    c.setFillColorRGB(0, 0, 0)
    y -= 25
    for leave in leaves:
        if y < 60:
            c.showPage()
            y = await _draw_header(
                c, width, height, db, font_name, bold_font,
                title="تقرير الإجازات",
                subtitle_lines=[]
            )
            c.setFont(font_name, 10)
        c.drawString(70, y, _ar(str(leave.get("status", "")).replace("_", " ")))
        c.drawString(130, y, str(leave.get("days_count", 0)))
        c.drawString(200, y, leave.get("end_date", ""))
        c.drawString(285, y, leave.get("start_date", ""))
        c.drawString(370, y, _ar(str(leave.get("leave_type", "")).replace("_", " ")))
        c.drawString(470, y, _ar(leave.get("employee_name", "")[:25]))
        y -= 20

    c.save()
    output.seek(0)
    return StreamingResponse(
        output,
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename=leaves_{datetime.now().strftime('%Y%m%d')}.pdf"}
    )

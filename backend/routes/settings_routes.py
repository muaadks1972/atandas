from fastapi import APIRouter, HTTPException, Request, UploadFile, File
from pydantic import BaseModel
from routes.auth_routes import get_current_user
from models import UserRole
from utils import log_audit
import os
from pathlib import Path
from typing import Optional

router = APIRouter(prefix="/settings", tags=["settings"])

UPLOAD_DIR = Path("/app/uploads")
UPLOAD_DIR.mkdir(exist_ok=True)

class ColorSettings(BaseModel):
    primary_color: Optional[str] = None
    secondary_color: Optional[str] = None
    company_name: Optional[str] = None


class GeneralSettings(BaseModel):
    hours_per_leave_day: Optional[float] = None

class LeaveTypeItem(BaseModel):
    name: str
    label: Optional[str] = None
    requires_attachment: bool = False
    deducts_from_balance: bool = True

DEFAULT_LEAVE_TYPES = [
    {"name": "سنوية", "label": "إجازة سنوية", "requires_attachment": False, "deducts_from_balance": True, "is_default": True},
    {"name": "مرضية", "label": "إجازة مرضية", "requires_attachment": False, "deducts_from_balance": True, "is_default": True},
    {"name": "طارئة", "label": "إجازة طارئة", "requires_attachment": False, "deducts_from_balance": True, "is_default": True},
    {"name": "واجب_رسمي", "label": "واجب رسمي", "requires_attachment": False, "deducts_from_balance": False, "is_default": True},
    {"name": "بدون_راتب", "label": "إجازة بدون راتب", "requires_attachment": False, "deducts_from_balance": False, "is_default": True},
]

DEFAULT_SETTINGS = {
    "id": "app_settings",
    "logo_url": "/logo.jpg",
    "primary_color": "#005B96",
    "secondary_color": "#D4AF37",
    "company_name": "الشركة العامة لإدارة المطارات والملاحة الجوية",
    "leave_types": DEFAULT_LEAVE_TYPES,
    "hours_per_leave_day": 7,
}


async def _get_or_init_settings(db):
    settings = await db.settings.find_one({"id": "app_settings"}, {"_id": 0})
    if not settings:
        return DEFAULT_SETTINGS
    if not settings.get("leave_types"):
        settings["leave_types"] = DEFAULT_LEAVE_TYPES
    if settings.get("hours_per_leave_day") is None:
        settings["hours_per_leave_day"] = 7
    return settings


@router.get("")
async def get_settings(request: Request):
    db = request.state.db
    return await _get_or_init_settings(db)


@router.post("/logo")
async def upload_logo(request: Request, file: UploadFile = File(...)):
    db = request.state.db
    admin = await get_current_user(request)
    if admin.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية")

    allowed = {'.png', '.jpg', '.jpeg', '.webp', '.svg'}
    ext = os.path.splitext(file.filename)[1].lower()
    if ext not in allowed:
        raise HTTPException(status_code=400, detail="نوع الصورة غير مسموح")

    contents = await file.read()
    if len(contents) > 3 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="حجم الملف يتجاوز 3 ميجابايت")

    logo_path = UPLOAD_DIR / f"company_logo{ext}"
    with open(logo_path, "wb") as f:
        f.write(contents)

    logo_url = f"/uploads/company_logo{ext}"
    await db.settings.update_one({"id": "app_settings"}, {"$set": {"logo_url": logo_url}}, upsert=True)
    await log_audit(db, admin.id, "تحديث_الشعار", "تم رفع شعار جديد", request)
    return {"message": "تم رفع الشعار بنجاح", "logo_url": logo_url}


@router.put("/colors")
async def update_colors(data: ColorSettings, request: Request):
    db = request.state.db
    admin = await get_current_user(request)
    if admin.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية")

    update = {}
    if data.primary_color:
        update["primary_color"] = data.primary_color
    if data.secondary_color:
        update["secondary_color"] = data.secondary_color
    if data.company_name:
        update["company_name"] = data.company_name

    if update:
        await db.settings.update_one({"id": "app_settings"}, {"$set": update}, upsert=True)
        await log_audit(db, admin.id, "تحديث_إعدادات", f"تحديث: {list(update.keys())}", request)

    return {"message": "تم التحديث بنجاح"}


@router.post("/reset-logo")
async def reset_logo(request: Request):
    db = request.state.db
    admin = await get_current_user(request)
    if admin.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية")
    await db.settings.update_one({"id": "app_settings"}, {"$set": {"logo_url": "/logo.jpg"}}, upsert=True)
    return {"message": "تمت الاستعادة", "logo_url": "/logo.jpg"}


@router.put("/general")
async def update_general_settings(data: GeneralSettings, request: Request):
    db = request.state.db
    admin = await get_current_user(request)
    if admin.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية")

    update = {}
    if data.hours_per_leave_day is not None:
        h = float(data.hours_per_leave_day)
        if h < 1 or h > 24:
            raise HTTPException(status_code=400, detail="عدد الساعات لكل يوم إجازة يجب أن يكون بين 1 و 24")
        update["hours_per_leave_day"] = h

    if not update:
        raise HTTPException(status_code=400, detail="لا يوجد تحديث")

    await db.settings.update_one({"id": "app_settings"}, {"$set": update}, upsert=True)
    await log_audit(db, admin.id, "تحديث_إعدادات_عامة", f"تحديث: {list(update.keys())}", request)
    return {"message": "تم التحديث بنجاح", **update}


# --- Leave types management ---

@router.get("/leave-types")
async def list_leave_types(request: Request):
    db = request.state.db
    settings = await _get_or_init_settings(db)
    return settings.get("leave_types", DEFAULT_LEAVE_TYPES)


@router.post("/leave-types")
async def add_leave_type(item: LeaveTypeItem, request: Request):
    db = request.state.db
    admin = await get_current_user(request)
    if admin.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية")

    name = item.name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="اسم النوع مطلوب")

    settings = await _get_or_init_settings(db)
    types = settings.get("leave_types", []) or []
    if any(t["name"] == name for t in types):
        raise HTTPException(status_code=400, detail="هذا النوع موجود مسبقاً")

    new_item = {
        "name": name,
        "label": (item.label or name).strip(),
        "requires_attachment": bool(item.requires_attachment),
        "deducts_from_balance": bool(item.deducts_from_balance),
        "is_default": False,
    }
    types.append(new_item)
    await db.settings.update_one({"id": "app_settings"}, {"$set": {"leave_types": types}}, upsert=True)
    await log_audit(db, admin.id, "إضافة_نوع_إجازة", f"نوع جديد: {name}", request)
    return {"message": "تم إضافة النوع بنجاح", "leave_types": types}


@router.delete("/leave-types/{name}")
async def delete_leave_type(name: str, request: Request):
    db = request.state.db
    admin = await get_current_user(request)
    if admin.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية")

    settings = await _get_or_init_settings(db)
    types = settings.get("leave_types", []) or []
    target = next((t for t in types if t["name"] == name), None)
    if not target:
        raise HTTPException(status_code=404, detail="النوع غير موجود")
    if target.get("is_default"):
        raise HTTPException(status_code=400, detail="لا يمكن حذف الأنواع الافتراضية")

    # Prevent deletion if leave requests reference it
    used = await db.leave_requests.count_documents({"leave_type": name})
    if used:
        raise HTTPException(status_code=400, detail=f"لا يمكن الحذف: هناك {used} طلب مرتبط بهذا النوع")

    new_types = [t for t in types if t["name"] != name]
    await db.settings.update_one({"id": "app_settings"}, {"$set": {"leave_types": new_types}}, upsert=True)
    await log_audit(db, admin.id, "حذف_نوع_إجازة", f"نوع محذوف: {name}", request)
    return {"message": "تم الحذف بنجاح", "leave_types": new_types}

from fastapi import APIRouter, HTTPException, Request, UploadFile, File
from pydantic import BaseModel
from routes.auth_routes import get_current_user
from models import UserRole
from utils import log_audit
import os
import shutil
from pathlib import Path
from typing import Optional

router = APIRouter(prefix="/settings", tags=["settings"])

UPLOAD_DIR = Path("/app/uploads")
UPLOAD_DIR.mkdir(exist_ok=True)

class ColorSettings(BaseModel):
    primary_color: Optional[str] = None
    secondary_color: Optional[str] = None
    company_name: Optional[str] = None

DEFAULT_SETTINGS = {
    "id": "app_settings",
    "logo_url": "/logo.jpg",
    "primary_color": "#005B96",
    "secondary_color": "#D4AF37",
    "company_name": "الشركة العامة لإدارة المطارات والملاحة الجوية"
}

@router.get("")
async def get_settings(request: Request):
    db = request.state.db
    settings = await db.settings.find_one({"id": "app_settings"}, {"_id": 0})
    return settings or DEFAULT_SETTINGS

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
    await db.settings.update_one(
        {"id": "app_settings"},
        {"$set": {"logo_url": logo_url}},
        upsert=True
    )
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

from fastapi import APIRouter, HTTPException, Depends, Request
from models import LoginRequest, LoginResponse, UserResponse, User
from auth import verify_password, create_access_token, decode_token
from utils import log_audit
import os

router = APIRouter(prefix="/auth", tags=["auth"])

async def get_current_user(request: Request) -> User:
    db = request.state.db
    auth_header = request.headers.get("Authorization")
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="المصادقة مطلوبة")
    
    token = auth_header.split(" ")[1]
    payload = decode_token(token)
    
    if not payload:
        raise HTTPException(status_code=401, detail="رمز غير صالح أو منتهي الصلاحية")
    
    user_id = payload.get("sub")
    user_doc = await db.users.find_one({"id": user_id}, {"_id": 0})
    
    if not user_doc:
        raise HTTPException(status_code=401, detail="المستخدم غير موجود")
    
    return User(**user_doc)

@router.post("/login", response_model=LoginResponse)
async def login(login_data: LoginRequest, request: Request):
    db = request.state.db
    user_doc = await db.users.find_one({"email": login_data.email}, {"_id": 0})
    
    if not user_doc:
        await log_audit(db, None, "محاولة_تسجيل_دخول_فاشلة", f"البريد: {login_data.email}", request)
        raise HTTPException(status_code=401, detail="البريد الإلكتروني أو كلمة المرور غير صحيحة")
    
    user = User(**user_doc)
    
    if not verify_password(login_data.password, user.password_hash):
        await log_audit(db, user.id, "محاولة_تسجيل_دخول_فاشلة", f"كلمة مرور خاطئة", request)
        raise HTTPException(status_code=401, detail="البريد الإلكتروني أو كلمة المرور غير صحيحة")
    
    if not user.is_active:
        raise HTTPException(status_code=403, detail="الحساب غير نشط")
    
    token = create_access_token({"sub": user.id, "role": user.role.value})
    
    await log_audit(db, user.id, "تسجيل_دخول", f"تسجيل دخول ناجح", request)
    
    user_response = UserResponse(
        id=user.id,
        full_name=user.full_name,
        employee_number=user.employee_number,
        email=user.email,
        role=user.role,
        department_id=user.department_id,
        section_id=user.section_id,
        direct_manager_id=user.direct_manager_id,
        work_type=user.work_type,
        leave_balances=user.leave_balances,
        is_active=user.is_active
    )
    
    return LoginResponse(token=token, user=user_response)

@router.get("/me", response_model=UserResponse)
async def get_me(request: Request):
    user = await get_current_user(request)
    return UserResponse(
        id=user.id,
        full_name=user.full_name,
        employee_number=user.employee_number,
        email=user.email,
        role=user.role,
        department_id=user.department_id,
        section_id=user.section_id,
        direct_manager_id=user.direct_manager_id,
        work_type=user.work_type,
        leave_balances=user.leave_balances,
        is_active=user.is_active
    )

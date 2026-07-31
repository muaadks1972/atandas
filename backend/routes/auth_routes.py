from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel
from models import LoginRequest, LoginResponse, UserResponse, User, UserRole
from auth import verify_password, get_password_hash, create_access_token, decode_token
from utils import log_audit, create_otp_record, verify_otp, ADMIN_OTP_EMAIL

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


def _user_response(user: User) -> UserResponse:
    return UserResponse(
        id=user.id, full_name=user.full_name, employee_number=user.employee_number,
        username=user.username, email=user.email,
        role=user.role, department_id=user.department_id, section_id=user.section_id,
        direct_manager_id=user.direct_manager_id, work_type=user.work_type,
        leave_balances=user.leave_balances,
        balance_last_credit=user.balance_last_credit,
        is_active=user.is_active,
    )


@router.post("/login", response_model=LoginResponse)
async def login(login_data: LoginRequest, request: Request):
    db = request.state.db
    # Accept username; for backward-compat also match if user typed their old email
    query = {"$or": [{"username": login_data.username}, {"email": login_data.username}]}
    user_doc = await db.users.find_one(query, {"_id": 0})
    if not user_doc:
        await log_audit(db, None, "محاولة_تسجيل_دخول_فاشلة", f"المستخدم: {login_data.username}", request)
        raise HTTPException(status_code=401, detail="اسم المستخدم أو كلمة المرور غير صحيحة")
    user = User(**user_doc)
    if not verify_password(login_data.password, user.password_hash):
        await log_audit(db, user.id, "محاولة_تسجيل_دخول_فاشلة", "كلمة مرور خاطئة", request)
        raise HTTPException(status_code=401, detail="اسم المستخدم أو كلمة المرور غير صحيحة")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="الحساب غير نشط")

    from utils import ensure_monthly_credit
    await ensure_monthly_credit(db, user.id)
    user_doc = await db.users.find_one({"id": user.id}, {"_id": 0})
    user = User(**user_doc)

    token = create_access_token({"sub": user.id, "role": user.role.value})
    await log_audit(db, user.id, "تسجيل_دخول", "تسجيل دخول ناجح", request)
    return LoginResponse(token=token, user=_user_response(user))


@router.get("/me", response_model=UserResponse)
async def get_me(request: Request):
    from utils import ensure_monthly_credit
    db = request.state.db
    user = await get_current_user(request)
    await ensure_monthly_credit(db, user.id)
    user_doc = await db.users.find_one({"id": user.id}, {"_id": 0})
    user = User(**user_doc)
    return _user_response(user)


# --- Password change ---

class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str
    otp_code: str | None = None


class RequestPasswordOTPResponse(BaseModel):
    sent: bool
    mocked: bool
    recipient: str
    dev_code: str | None = None


def _needs_password_otp(user: User) -> bool:
    return user.role == UserRole.ADMIN


def _resolve_otp_recipient(user: User) -> str:
    # System admin always uses the fixed operational email
    if user.role == UserRole.ADMIN:
        return ADMIN_OTP_EMAIL
    return user.email


@router.post("/password/otp", response_model=RequestPasswordOTPResponse)
async def request_password_otp(request: Request):
    """Only admin needs OTP for password change. Employees don't call this."""
    db = request.state.db
    user = await get_current_user(request)
    if not _needs_password_otp(user):
        raise HTTPException(status_code=400, detail="لا يتطلب حسابك رمز تحقق لتغيير كلمة المرور")
    recipient = _resolve_otp_recipient(user)
    delivery = await create_otp_record(db, user.id, "password_change", recipient)
    await log_audit(db, user.id, "طلب_رمز_OTP", f"تغيير كلمة المرور - إلى: {recipient}", request)
    return RequestPasswordOTPResponse(
        sent=delivery.get("sent", False),
        mocked=delivery.get("mocked", False),
        recipient=recipient,
        dev_code=delivery.get("dev_code"),
    )


@router.post("/password/change")
async def change_password(data: ChangePasswordRequest, request: Request):
    db = request.state.db
    user = await get_current_user(request)

    if not verify_password(data.current_password, user.password_hash):
        raise HTTPException(status_code=400, detail="كلمة المرور الحالية غير صحيحة")

    if len(data.new_password) < 6:
        raise HTTPException(status_code=400, detail="كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل")

    # OTP is required only for admin
    if _needs_password_otp(user):
        if not data.otp_code:
            raise HTTPException(status_code=400, detail="رمز التحقق مطلوب")
        ok = await verify_otp(db, user.id, "password_change", data.otp_code)
        if not ok:
            raise HTTPException(status_code=400, detail="رمز التحقق غير صحيح أو منتهي الصلاحية")

    new_hash = get_password_hash(data.new_password)
    await db.users.update_one({"id": user.id}, {"$set": {"password_hash": new_hash}})
    await log_audit(db, user.id, "تغيير_كلمة_المرور", f"دور: {user.role.value}", request)
    return {"message": "تم تغيير كلمة المرور بنجاح"}

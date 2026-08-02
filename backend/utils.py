from motor.motor_asyncio import AsyncIOMotorDatabase
from fastapi import Request
from models import AuditLog
import uuid
import os
import random
import secrets
import asyncio
import logging
from datetime import datetime, timezone, timedelta
from typing import Optional
logger = logging.getLogger(__name__)

# Fixed email for the system administrator (Admin role)
ADMIN_OTP_EMAIL = "muaadsk@gmail.com"

async def log_audit(db: AsyncIOMotorDatabase, user_id: Optional[str], action: str, details: str, request: Request = None):
    ip_address = None
    if request:
        ip_address = request.client.host if request.client else None
    
    audit_log = AuditLog(
        id=str(uuid.uuid4()),
        user_id=user_id,
        action=action,
        details=details,
        ip_address=ip_address,
        timestamp=datetime.now(timezone.utc)
    )
    
    doc = audit_log.model_dump()
    doc['timestamp'] = doc['timestamp'].isoformat()
    await db.audit_logs.insert_one(doc)

async def create_notification(db: AsyncIOMotorDatabase, user_id: str, type: str, message: str):
    from models import Notification
    notification = Notification(
        id=str(uuid.uuid4()),
        user_id=user_id,
        type=type,
        message=message
    )
    
    doc = notification.model_dump()
    doc['created_at'] = doc['created_at'].isoformat()
    await db.notifications.insert_one(doc)


MONTHLY_CREDIT_DAYS = 3


async def ensure_monthly_credit(db, user_id: str) -> int:
    """Credit 3 days per elapsed month since `balance_last_credit`.
    Runs on-demand whenever a balance is read or a leave is approved.
    Returns the number of days credited during this call.
    """
    user = await db.users.find_one({"id": user_id}, {"_id": 0})
    if not user:
        return 0
    now = datetime.now(timezone.utc)
    last = user.get("balance_last_credit")
    if not last:
        # First-time initialization — mark today as last credit; do not add days yet
        await db.users.update_one({"id": user_id}, {"$set": {"balance_last_credit": now.isoformat()}})
        return 0
    try:
        last_dt = datetime.fromisoformat(last)
    except Exception:
        await db.users.update_one({"id": user_id}, {"$set": {"balance_last_credit": now.isoformat()}})
        return 0
    # Elapsed full months (30-day windows for simplicity)
    elapsed_days = (now - last_dt).days
    months = elapsed_days // 30
    if months <= 0:
        return 0
    credit = months * MONTHLY_CREDIT_DAYS
    current = (user.get("leave_balances") or {}).get("annual", 0)
    new_last = (last_dt.replace(tzinfo=timezone.utc) + timedelta(days=months * 30)).isoformat()
    await db.users.update_one(
        {"id": user_id},
        {"$set": {"leave_balances.annual": current + credit, "balance_last_credit": new_last}}
    )
    return credit


def generate_otp() -> str:
    # Use cryptographically-secure RNG for security-sensitive OTP codes.
    return f"{secrets.randbelow(1000000):06d}"


async def send_otp_email(recipient: str, code: str, purpose: str) -> dict:
    """Send OTP via Resend if RESEND_API_KEY is configured.
    Falls back to log-only + returns dev_code so it can be surfaced in the UI as a MOCKED delivery.
    """
    api_key = os.environ.get("RESEND_API_KEY")
    if not api_key:
        # MOCKED delivery — log the code and return it so frontend can display it
        logger.warning(f"[MOCKED OTP] Resend not configured. Would send code {code} to {recipient} for {purpose}")
        return {"sent": False, "mocked": True, "dev_code": code, "recipient": recipient}

    try:
        import resend
        resend.api_key = api_key
        sender = os.environ.get("SENDER_EMAIL", "onboarding@resend.dev")
        subject = "رمز التحقق - نظام إدارة الإجازات والزمنية"
        html = f"""
        <div style=\"font-family: Arial, sans-serif; max-width: 480px; margin: auto; direction: rtl; text-align: right; background: #F0F4F8; padding: 24px; border-radius: 16px;\">
          <h2 style=\"color: #005B96; margin-bottom: 8px;\">رمز التحقق</h2>
          <p style=\"color: #334155;\">استخدم الرمز التالي لإكمال العملية ({purpose}):</p>
          <div style=\"font-size: 40px; font-weight: bold; letter-spacing: 8px; color: #005B96; background: #fff; padding: 20px; border-radius: 12px; text-align: center; margin: 20px 0;\">{code}</div>
          <p style=\"color: #64748b; font-size: 12px;\">صلاحية الرمز 10 دقائق. لا تشارك هذا الرمز مع أحد.</p>
          <p style=\"color: #94a3b8; font-size: 11px; margin-top: 20px;\">— مطور النظام: المهندس معاد كاظم</p>
        </div>
        """
        params = {"from": sender, "to": [recipient], "subject": subject, "html": html}
        result = await asyncio.to_thread(resend.Emails.send, params)
        return {"sent": True, "mocked": False, "email_id": result.get("id"), "recipient": recipient}
    except Exception as e:
        logger.error(f"Resend send failed: {e}")
        return {"sent": False, "mocked": True, "dev_code": code, "recipient": recipient, "error": str(e)}


async def create_otp_record(db: AsyncIOMotorDatabase, user_id: str, purpose: str, recipient: str) -> dict:
    """Create OTP record with 10-min expiration, invalidate previous ones. Send via email.
    Returns delivery meta including dev_code if mocked.
    """
    code = generate_otp()
    # Invalidate any previous unused OTPs for the same user/purpose
    await db.otps.delete_many({"user_id": user_id, "purpose": purpose})
    expires = datetime.now(timezone.utc) + timedelta(minutes=10)
    doc = {
        "id": str(uuid.uuid4()),
        "user_id": user_id,
        "purpose": purpose,
        "code": code,
        "recipient": recipient,
        "attempts": 0,
        "used": False,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "expires_at": expires.isoformat(),
    }
    await db.otps.insert_one(doc)
    delivery = await send_otp_email(recipient, code, purpose)
    return delivery


async def verify_otp(db: AsyncIOMotorDatabase, user_id: str, purpose: str, code: str) -> bool:
    doc = await db.otps.find_one({"user_id": user_id, "purpose": purpose, "used": False}, {"_id": 0})
    if not doc:
        return False
    # Expiry check
    try:
        exp = datetime.fromisoformat(doc["expires_at"])
        if datetime.now(timezone.utc) > exp:
            await db.otps.delete_one({"id": doc["id"]})
            return False
    except Exception:
        return False
    if doc.get("attempts", 0) >= 5:
        await db.otps.delete_one({"id": doc["id"]})
        return False
    if doc["code"] != code:
        await db.otps.update_one({"id": doc["id"]}, {"$inc": {"attempts": 1}})
        return False
    # Success — mark used and delete
    await db.otps.delete_one({"id": doc["id"]})
    return True

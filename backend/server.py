from fastapi import FastAPI, APIRouter, Request
from fastapi.staticfiles import StaticFiles
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from contextlib import asynccontextmanager

from routes import auth_routes, leave_routes, employee_routes, dashboard_routes, notification_routes, organization_routes, reports_routes, attendance_routes, audit_routes, settings_routes, employee_import_routes
from auth import get_password_hash
from models import User, UserRole, WorkType
import uuid
import json
import re
import asyncio
from datetime import datetime, timezone

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

UPLOAD_DIR = Path("/app/uploads")
UPLOAD_DIR.mkdir(exist_ok=True)

BACKUP_DIR = Path("/app/backups")
BACKUP_DIR.mkdir(exist_ok=True)

BACKUP_COLLECTIONS = [
    "users", "departments", "sections", "leave_requests", "attendance",
    "notifications", "audit_logs", "settings", "early_departure_state",
]


async def ensure_indexes():
    """Create indexes for fast search & reporting. All idempotent."""
    try:
        await db.users.create_index("username", unique=True, sparse=True)
        await db.users.create_index("employee_number", unique=True, sparse=True)
        await db.users.create_index("department_id")
        await db.users.create_index("section_id")
        await db.leave_requests.create_index([("employee_id", 1), ("status", 1)])
        await db.leave_requests.create_index([("leave_type", 1), ("start_date", 1)])
        await db.leave_requests.create_index("start_date")
        await db.notifications.create_index([("user_id", 1), ("read", 1)])
        await db.audit_logs.create_index([("created_at", -1)])
        await db.early_departure_state.create_index("key", unique=True)
        await db.departments.create_index("id", unique=True)
        await db.sections.create_index("id", unique=True)
        logging.info("MongoDB indexes ensured")
    except Exception as e:
        logging.warning(f"Index creation warning: {e}")


async def perform_auto_backup():
    """Write a full JSON backup to /app/backups. Keeps the most recent 14 files."""
    try:
        bundle = {"created_at": datetime.now(timezone.utc).isoformat(), "collections": {}}
        for coll in BACKUP_COLLECTIONS:
            docs = await db[coll].find({}, {"_id": 0}).to_list(None)
            bundle["collections"][coll] = docs
        stamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
        path = BACKUP_DIR / f"auto_backup_{stamp}.json"
        with open(path, "w", encoding="utf-8") as f:
            json.dump(bundle, f, ensure_ascii=False, default=str)
        # Prune old backups (keep 14 most recent)
        files = sorted(BACKUP_DIR.glob("auto_backup_*.json"))
        for old in files[:-14]:
            try:
                old.unlink()
            except Exception:
                pass
        logging.info(f"Auto-backup saved: {path.name}")
    except Exception as e:
        logging.warning(f"Auto-backup failed: {e}")


async def auto_backup_loop():
    # First backup 60s after startup, then every 24h
    await asyncio.sleep(60)
    while True:
        await perform_auto_backup()
        await asyncio.sleep(24 * 60 * 60)

async def seed_admin():
    existing = await db.users.find_one({"username": "admin"}, {"_id": 0})
    if not existing:
        admin_password = os.environ.get("ADMIN_DEFAULT_PASSWORD", "Admin@123")
        admin_user = User(
            id=str(uuid.uuid4()),
            full_name="مدير النظام",
            employee_number="00001",
            username="admin",
            email=None,
            password_hash=get_password_hash(admin_password),
            plain_password=admin_password,
            role=UserRole.ADMIN,
            work_type=WorkType.MORNING
        )
        doc = admin_user.model_dump()
        doc['created_at'] = doc['created_at'].isoformat()
        await db.users.insert_one(doc)
        logging.info("تم إنشاء حساب المدير: admin")

    # Migration: pad all existing employee_numbers to 5 digits (idempotent).
    async for u in db.users.find({}, {"_id": 0, "id": 1, "employee_number": 1}):
        s = str(u.get("employee_number") or "")
        m = re.match(r"^(\d+)$", s)
        if m and len(s) < 5:
            padded = m.group(1).zfill(5)
            await db.users.update_one({"id": u["id"]}, {"$set": {"employee_number": padded}})

@asynccontextmanager
async def lifespan(app: FastAPI):
    await seed_admin()
    await ensure_indexes()
    # Kick off auto-backup task (runs forever until shutdown)
    backup_task = asyncio.create_task(auto_backup_loop())
    yield
    backup_task.cancel()
    client.close()

app = FastAPI(lifespan=lifespan)

api_router = APIRouter(prefix="/api")

@api_router.get("/")
async def root():
    return {"message": "نظام إدارة الإجازات والزمنية"}

api_router.include_router(auth_routes.router)
api_router.include_router(leave_routes.router)
api_router.include_router(employee_routes.router)
api_router.include_router(employee_import_routes.router)
api_router.include_router(dashboard_routes.router)
api_router.include_router(notification_routes.router)
api_router.include_router(organization_routes.router)
api_router.include_router(reports_routes.router)
api_router.include_router(attendance_routes.router)
api_router.include_router(audit_routes.router)
api_router.include_router(settings_routes.router)

app.include_router(api_router)

app.mount("/api/uploads", StaticFiles(directory=str(UPLOAD_DIR)), name="uploads")

@app.middleware("http")
async def db_session_middleware(request: Request, call_next):
    request.state.db = db
    response = await call_next(request)
    return response

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

from fastapi import FastAPI, APIRouter, Request
from fastapi.staticfiles import StaticFiles
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from contextlib import asynccontextmanager

from routes import auth_routes, leave_routes, employee_routes, dashboard_routes, notification_routes, organization_routes, reports_routes, attendance_routes, audit_routes, settings_routes
from auth import get_password_hash
from models import User, UserRole, WorkType
import uuid

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

UPLOAD_DIR = Path("/app/uploads")
UPLOAD_DIR.mkdir(exist_ok=True)

async def seed_admin():
    existing = await db.users.find_one({"username": "admin"}, {"_id": 0})
    if not existing:
        admin_user = User(
            id=str(uuid.uuid4()),
            full_name="مدير النظام",
            employee_number="0001",
            username="admin",
            email=None,
            password_hash=get_password_hash("Admin@123"),
            plain_password="Admin@123",
            role=UserRole.ADMIN,
            work_type=WorkType.MORNING
        )
        doc = admin_user.model_dump()
        doc['created_at'] = doc['created_at'].isoformat()
        await db.users.insert_one(doc)
        logging.info("تم إنشاء حساب المدير: admin / Admin@123")

@asynccontextmanager
async def lifespan(app: FastAPI):
    await seed_admin()
    yield
    client.close()

app = FastAPI(lifespan=lifespan)

api_router = APIRouter(prefix="/api")

@api_router.get("/")
async def root():
    return {"message": "نظام إدارة الإجازات والزمنية"}

api_router.include_router(auth_routes.router)
api_router.include_router(leave_routes.router)
api_router.include_router(employee_routes.router)
api_router.include_router(dashboard_routes.router)
api_router.include_router(notification_routes.router)
api_router.include_router(organization_routes.router)
api_router.include_router(reports_routes.router)
api_router.include_router(attendance_routes.router)
api_router.include_router(audit_routes.router)
api_router.include_router(settings_routes.router)

app.include_router(api_router)

app.mount("/uploads", StaticFiles(directory=str(UPLOAD_DIR)), name="uploads")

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

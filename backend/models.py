from pydantic import BaseModel, Field, ConfigDict
from typing import Optional, List, Dict
from datetime import datetime, timezone
from enum import Enum

class UserRole(str, Enum):
    EMPLOYEE = "موظف"
    SECTION_ADMIN = "إدارية_شعبة"
    SECTION_MANAGER = "رئيس_شعبة"
    DEPARTMENT_ADMIN = "إدارية_قسم"
    DEPARTMENT_MANAGER = "رئيس_قسم"
    SENIOR_MANAGEMENT = "إدارة_عليا"
    ADMIN = "مدير_نظام"

class WorkType(str, Enum):
    MORNING = "صباحي"
    SHIFT = "خفر"

class LeaveType(str, Enum):
    ANNUAL = "سنوية"
    SICK = "مرضية"
    EMERGENCY = "طارئة"
    OFFICIAL_DUTY = "واجب_رسمي"
    UNPAID = "بدون_راتب"

class LeaveStatus(str, Enum):
    PENDING_ATTACHMENT = "بانتظار_المرفق"
    PENDING = "قيد_الانتظار"
    APPROVED_MANAGER = "موافقة_المدير"
    APPROVED_DEPARTMENT = "موافقة_القسم"
    APPROVED_FINAL = "موافقة_نهائية"
    REJECTED = "مرفوض"
    CANCELLED = "ملغاة"
    EXTENDED = "ممددة"

class LeaveBalances(BaseModel):
    annual: int = 0
    sick: int = 0
    emergency: int = 0

class User(BaseModel):
    model_config = ConfigDict(extra="ignore")
    
    id: str
    full_name: str
    employee_number: str
    username: str
    email: Optional[str] = None
    phone: Optional[str] = None
    job_title: Optional[str] = None
    password_hash: str
    plain_password: Optional[str] = None
    role: UserRole
    department_id: Optional[str] = None
    section_id: Optional[str] = None
    direct_manager_id: Optional[str] = None
    work_type: WorkType
    leave_balances: LeaveBalances = Field(default_factory=LeaveBalances)
    balance_last_credit: Optional[str] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    is_active: bool = True

class UserCreate(BaseModel):
    full_name: str
    employee_number: Optional[str] = None  # Ignored on create - always auto-generated
    username: str
    email: Optional[str] = None
    password: str
    role: UserRole
    department_id: Optional[str] = None
    section_id: Optional[str] = None
    direct_manager_id: Optional[str] = None
    work_type: WorkType
    initial_annual_balance: int = 0

class UserResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")
    
    id: str
    full_name: str
    employee_number: str
    username: str
    email: Optional[str] = None
    phone: Optional[str] = None
    job_title: Optional[str] = None
    plain_password: Optional[str] = None
    role: UserRole
    department_id: Optional[str] = None
    section_id: Optional[str] = None
    direct_manager_id: Optional[str] = None
    work_type: WorkType
    leave_balances: LeaveBalances
    balance_last_credit: Optional[str] = None
    is_active: bool

class LoginRequest(BaseModel):
    username: str
    password: str

class LoginResponse(BaseModel):
    token: str
    user: UserResponse

class Department(BaseModel):
    model_config = ConfigDict(extra="ignore")
    
    id: str
    name_ar: str
    manager_id: Optional[str] = None
    skip_section_stage: bool = False
    skip_senior_stage: bool = False
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class DepartmentCreate(BaseModel):
    name_ar: str
    manager_id: Optional[str] = None
    skip_section_stage: bool = False
    skip_senior_stage: bool = False

class Section(BaseModel):
    model_config = ConfigDict(extra="ignore")
    
    id: str
    name_ar: str
    department_id: Optional[str] = None
    manager_id: Optional[str] = None
    skip_section_stage: bool = False
    skip_senior_stage: bool = False
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class SectionCreate(BaseModel):
    name_ar: str
    department_id: Optional[str] = None
    manager_id: Optional[str] = None
    skip_section_stage: bool = False
    skip_senior_stage: bool = False

class LeaveRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")
    
    id: str
    employee_id: str
    leave_type: str
    start_date: str
    end_date: str
    days_count: int
    hours: Optional[float] = None
    reason: Optional[str] = None
    attachment_url: Optional[str] = None
    order_number: Optional[str] = None
    destination: Optional[str] = None
    status: LeaveStatus = LeaveStatus.PENDING
    approved_by: Optional[str] = None
    rejection_reason: Optional[str] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class LeaveRequestCreate(BaseModel):
    leave_type: str
    start_date: str
    end_date: str
    days_count: int
    hours: Optional[float] = None
    reason: Optional[str] = None
    order_number: Optional[str] = None
    destination: Optional[str] = None

class LeaveRequestResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")
    
    id: str
    employee_id: str
    employee_name: Optional[str] = None
    leave_type: str
    start_date: str
    end_date: str
    days_count: int
    hours: Optional[float] = None
    reason: Optional[str] = None
    attachment_url: Optional[str] = None
    order_number: Optional[str] = None
    destination: Optional[str] = None
    status: LeaveStatus
    approved_by: Optional[str] = None
    approver_name: Optional[str] = None
    rejection_reason: Optional[str] = None
    submitted_by: Optional[str] = None
    submitted_by_name: Optional[str] = None
    submitted_by_role: Optional[str] = None
    approvals: Optional[list] = None
    section_manager_name: Optional[str] = None
    department_manager_name: Optional[str] = None
    created_at: datetime
    updated_at: datetime

class ApprovalRequest(BaseModel):
    approved: bool
    rejection_reason: Optional[str] = None

class Notification(BaseModel):
    model_config = ConfigDict(extra="ignore")
    
    id: str
    user_id: str
    type: str
    message: str
    is_read: bool = False
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class AuditLog(BaseModel):
    model_config = ConfigDict(extra="ignore")
    
    id: str
    user_id: Optional[str] = None
    action: str
    details: str
    ip_address: Optional[str] = None
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class DashboardKPIs(BaseModel):
    total_employees: int
    employees_on_leave: int
    pending_requests: int
    approved_today: int
    rejected_today: int

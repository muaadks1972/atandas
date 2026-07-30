from fastapi import APIRouter, Request
from models import DashboardKPIs, LeaveStatus, UserRole
from routes.auth_routes import get_current_user
from datetime import datetime, timezone, timedelta

router = APIRouter(prefix="/dashboard", tags=["dashboard"])

@router.get("/kpis", response_model=DashboardKPIs)
async def get_dashboard_kpis(
    request: Request
):
    db = request.state.db
    user = await get_current_user(request)
    
    query = {}
    if user.role == UserRole.SECTION_MANAGER:
        section_employees = await db.users.find({"section_id": user.section_id}, {"_id": 0, "id": 1}).to_list(None)
        employee_ids = [emp["id"] for emp in section_employees]
        query["employee_id"] = {"$in": employee_ids}
    elif user.role == UserRole.DEPARTMENT_MANAGER:
        dept_employees = await db.users.find({"department_id": user.department_id}, {"_id": 0, "id": 1}).to_list(None)
        employee_ids = [emp["id"] for emp in dept_employees]
        query["employee_id"] = {"$in": employee_ids}
    
    total_employees = await db.users.count_documents({"is_active": True})
    
    today = datetime.now(timezone.utc).date().isoformat()
    employees_on_leave = await db.leave_requests.count_documents({
        **query,
        "status": LeaveStatus.APPROVED_FINAL.value,
        "start_date": {"$lte": today},
        "end_date": {"$gte": today}
    })
    
    pending_requests = await db.leave_requests.count_documents({
        **query,
        "status": LeaveStatus.PENDING.value
    })
    
    start_of_day = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0).isoformat()
    approved_today = await db.leave_requests.count_documents({
        **query,
        "status": LeaveStatus.APPROVED_FINAL.value,
        "updated_at": {"$gte": start_of_day}
    })
    
    rejected_today = await db.leave_requests.count_documents({
        **query,
        "status": LeaveStatus.REJECTED.value,
        "updated_at": {"$gte": start_of_day}
    })
    
    return DashboardKPIs(
        total_employees=total_employees,
        employees_on_leave=employees_on_leave,
        pending_requests=pending_requests,
        approved_today=approved_today,
        rejected_today=rejected_today
    )

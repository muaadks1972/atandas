# نظام إدارة الإجازات والزمنية - PRD

## Original Problem Statement
تحليل نظام إدارة الإجازات والزمنية - الشركة العامة لإدارة المطارات والملاحة الجوية

## Architecture
- **Backend**: FastAPI + Motor (MongoDB) + JWT + bcrypt + openpyxl + reportlab
- **Frontend**: React 19 + Tailwind + Shadcn UI + RTL
- **Database**: MongoDB

## What's Been Implemented

### Iteration 1 (MVP) - 2026-02
- ✅ Authentication (JWT + bcrypt) + admin seeding
- ✅ 5-level role hierarchy (موظف/رئيس شعبة/رئيس قسم/إدارة عليا/مدير نظام)
- ✅ Leave request workflow with approval/rejection
- ✅ Dashboard KPIs
- ✅ Internal notifications
- ✅ Audit log
- ✅ RTL Glassmorphism design (Sidebar on right, Tajawal/Cairo fonts)

### Iteration 2 (New Features) - 2026-02
- ✅ **Add Employee UI**: Full form dialog with all fields + department/section/manager selects
- ✅ **Bulk CSV Import**: Upload endpoint + downloadable template
- ✅ **Organization Structure**: Departments + Sections CRUD (with independent sections support)
- ✅ **Reports & Exports**: Filter by employee/date/status + download CSV, Excel (openpyxl), PDF (reportlab + arabic-reshaper)
- ✅ **Attachments**: Upload PDF/image with leave requests (required for واجب رسمي)

## Prioritized Backlog

### P1 (Security Enhancements from test report)
- [ ] Server-side attachment validation for واجب_رسمي (currently client-only)
- [ ] File type/size limits on upload endpoint
- [ ] CSV import: reject rows missing password instead of default '123456'
- [ ] Prevent department deletion if employees still assigned
- [ ] Better Arabic PDF font (Amiri/NotoNaskh instead of DejaVuSans)

### P2 (Advanced Features)
- [ ] Multi-level approval workflow (شعبة → قسم → إدارة)
- [ ] Offline mode (IndexedDB + sync)
- [ ] Hikvision fingerprint integration
- [ ] 2FA with OTP via email
- [ ] Custom branding panel
- [ ] Attendance tracking (زمنية)
- [ ] Leave extension/cancellation

## Test Credentials
- Admin: admin@airport.gov / Admin@123
- Test Employee: ahmed@airport.gov / Test@123

## Testing Reports
- Iteration 1: /app/test_reports/iteration_1.json (2 issues found, fixed)
- Iteration 2: /app/test_reports/iteration_2.json (23/23 backend, 100% frontend, 0 critical)

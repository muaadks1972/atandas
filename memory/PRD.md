# نظام إدارة الإجازات والزمنية - PRD

## Architecture
- **Backend**: FastAPI + Motor (MongoDB) + JWT + bcrypt + openpyxl + reportlab
- **Frontend**: React 19 + Tailwind + Shadcn UI + RTL

## Implemented Features

### Iteration 1 (MVP)
- Auth (JWT + bcrypt) + admin seeding
- 5-level role hierarchy
- Leave request workflow + approval/rejection
- Dashboard KPIs, notifications, audit log
- RTL Glassmorphism (Sidebar right, Tajawal/Cairo)

### Iteration 2 (5 Features)
- Add Employee UI (full form + department/section/manager)
- Bulk CSV Import + template download
- Organization Structure (Departments + Sections + independent sections)
- Reports (filters + CSV/Excel/PDF exports with Arabic support)
- Attachments (PDF/image with leave requests)

### Iteration 3 (Security & UX Enhancements)
- ✅ **Server-side attachment enforcement**: Official duty requests start as PENDING_ATTACHMENT status, hidden from managers until file is uploaded. Cannot be approved without attachment.
- ✅ **File type/size validation**: Upload endpoint enforces PDF/PNG/JPG/WEBP only + 5MB limit
- ✅ **Safe department deletion**: Blocks delete if active employees or sections still linked
- ✅ **Multi-level approval workflow**:
  - ≤7 days: section manager → APPROVED_FINAL
  - 8-14 days: section manager → APPROVED_MANAGER → department manager → APPROVED_FINAL
  - >14 days: section → department → senior management chain (with APPROVED_DEPARTMENT intermediate)
  - Admin/Senior can final-approve directly
  - Each escalation notifies next-level approvers + employee
- ✅ **Smart notification bell**: Fixed top-left header showing pending count for managers (animated pulse alert) + unread notifications badge, polls every 30s

## Backlog

### P1
- [ ] Attendance tracking (زمنية) + Hikvision integration
- [ ] Employee transfer UI (currently backend-only)
- [ ] Audit log viewer UI

### P2
- [ ] Offline mode (IndexedDB + sync)
- [ ] 2FA with OTP via email
- [ ] Custom branding panel
- [ ] Leave extension/cancellation
- [ ] Better Arabic PDF font (Amiri)
- [ ] PWA installability

## Test Credentials
- Admin: admin@airport.gov / Admin@123
- Test Employee: ahmed@airport.gov / Test@123

## Test Reports
- Iteration 1: /app/test_reports/iteration_1.json (fixed 2 issues)
- Iteration 2: /app/test_reports/iteration_2.json (23/23 + 100% frontend)
- Iteration 3: verified via curl + screenshots (4 features working end-to-end)

# نظام إدارة الإجازات والزمنية - PRD

## Original Problem Statement
تحليل نظام إدارة الإجازات والزمنية - الشركة العامة لإدارة المطارات والملاحة الجوية

نظام شامل يدعم:
- 5 مستويات صلاحية: موظف، رئيس شعبة، رئيس قسم، إدارة عليا، مدير نظام
- سير عمل طلبات الإجازة مع موافقات متعددة المستويات
- استيراد جماعي لـ 2000 موظف
- هيكل تنظيمي مرن (أقسام وشعب، بعض الشعب مستقلة)
- أنواع إجازات متعددة
- إمكانية رفع مرفقات
- نظام تنبيهات داخلي
- تقارير وفلترة متقدمة
- سجل تدقيق (Audit Log)

## Architecture
- **Backend**: FastAPI + Motor (async MongoDB) + JWT auth + bcrypt
- **Frontend**: React 19 + Tailwind CSS + Shadcn UI + RTL
- **Database**: MongoDB
- **Design**: Glassmorphism + Tajawal/Cairo fonts + Aviation Blue palette

## User Personas
1. **موظف عادي**: يقدم طلبات، يرى رصيده، يرى إجازاته
2. **رئيس شعبة**: يوافق/يرفض طلبات شعبته
3. **رئيس قسم**: يرى طلبات القسم بالكامل
4. **إدارة عليا**: نظرة شاملة على الشركة
5. **مدير نظام (Admin)**: إدارة كاملة للحسابات والأقسام

## What's Been Implemented (2026-02)
### Backend
- ✅ Authentication with JWT + bcrypt
- ✅ Admin seeding on startup (admin@airport.gov / Admin@123)
- ✅ Leave requests CRUD with approval workflow
- ✅ Employee management (create, list, transfer)
- ✅ Bulk CSV import endpoint
- ✅ Dashboard KPIs endpoint
- ✅ Internal notifications system
- ✅ Audit log for all actions
- ✅ File upload for leave attachments

### Frontend
- ✅ Login page with Glassmorphism + aviation background
- ✅ RTL layout with Sidebar on the RIGHT
- ✅ Dashboard with KPIs and leave balances
- ✅ Leave request form (with official duty fields)
- ✅ My leaves page
- ✅ Leave approvals page (approve/reject with reason)
- ✅ Employee management table
- ✅ Notifications center
- ✅ Role-based navigation

## Prioritized Backlog

### P0 (Foundation - Done)
- ~~Authentication & Login~~
- ~~Basic leave request workflow~~
- ~~Admin dashboard~~
- ~~Approval/Rejection flow~~

### P1 (Next Phase)
- [ ] Departments & Sections management UI
- [ ] Bulk import UI (upload CSV in admin panel)
- [ ] Employee creation form (admin UI)
- [ ] Advanced reports with filters (PDF/Excel export)
- [ ] Direct manager assignment during employee creation
- [ ] Multi-level approval workflow (شعبة → قسم → إدارة)

### P2 (Advanced Features)
- [ ] Offline mode (IndexedDB + sync)
- [ ] Hikvision fingerprint integration
- [ ] 2FA with OTP via email
- [ ] Custom branding panel (logo/colors)
- [ ] Attendance tracking (زمنية)
- [ ] Leave extension/cancellation
- [ ] Audit log viewer UI
- [ ] PWA installability

## Test Credentials
- Admin: admin@airport.gov / Admin@123
- Test Employee: ahmed@airport.gov / Test@123

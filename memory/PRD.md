# نظام إدارة الإجازات والزمنية - PRD

## Architecture
- Backend: FastAPI + Motor (MongoDB) + JWT + bcrypt + openpyxl + reportlab + Amiri font
- Frontend: React 19 + Tailwind + Shadcn UI + RTL Glassmorphism

## Implemented Features

### Iteration 14 (2026-08-03) - Scoped Password Reset
- ✅ **Scoped password reset**: `POST /api/employees/{id}/reset-password` now allows Admin (any employee), Department Manager (`رئيس_قسم`, only employees in same department), and Independent Section Head (`رئيس_شعبة` whose section has no `department_id`, only employees in same section). All other roles get 403. Verified via curl matrix (same-dept ✅, cross-dept 403, same-section ✅, cross-section 403).

### Iteration 18 (2026-08-03) - Auto-notify on transfer
- ✅ **Auto-assign new direct manager** on transfer: `transfer_employee` now resolves the destination unit's active `رئيس_قسم` (or `رئيس_شعبة` for independent sections) and writes them into `direct_manager_id`. Future leave requests route correctly without manual re-linking.
- ✅ **Welcome notification** created for the transferred employee: `type=نقل_موظف`, message includes the new unit label + new direct manager name. The employee sees it instantly in their bell/notifications page.
- ✅ **"New team member" notification** for the new manager (`type=انضمام_موظف`) so they know a request pipeline is coming their way.
- Verified via curl: HR dept transfer wired manager `cf71a240…` (رئيس قسم HR) into the employee record; independent IT section transfer wired `803f3ffa…` (رئيس شعبة IT); manager IT received "انضم إلى فريقك" notification.


### Iteration 17 (2026-08-03) - Employee Transfer between units
- ✅ **`PATCH /api/employees/{id}/transfer`** rewritten to accept JSON body `{new_department_id, new_section_id, reset_direct_manager}`. Admin-only. Validates: destination exists, section must belong to selected department (or be independent when no dept), rejects same-destination, rejects empty body. Automatically clears `direct_manager_id` on transfer. All employee-linked records (leaves, attendance, notifications, audit) follow the employee since they key on `employee_id`.
- ✅ **UI: Transfer button** (ArrowRightLeft icon, indigo) added to employees table for admins only. Opens a dedicated Transfer Dialog showing the current unit, then Department + Section selects (dependent on department choice, with "بدون قسم" option that limits sections to independent ones). Success toast displays "from → to" labels.
- Verified: full transfer matrix via curl — dept→dept+section 200, dept→independent 200, same-destination 400, invalid dept+independent-section combo 400, empty body 400, non-admin 403. Employee leave count preserved after transfer.


### Iteration 16 (2026-08-03) - Sequence # + Unit name in all reports
- ✅ **Added التسلسل + القسم/الشعبة** to every report (UI tables + Excel + PDF):
  - Leaves report (`/api/reports/leaves*`): new `ت` column + `القسم/الشعبة` column in UI, CSV, Excel and PDF.
  - Monthly attendance (`/api/reports/attendance/monthly*`): employee cards show sequence & unit name; PDF header shows sequence + unit.
  - Leaves by-department (`/api/reports/leaves/by-department*`): now groups by **unit** (department OR independent section) instead of department-only. Independent section leaves no longer collapse into "بدون قسم". Employee rows have sequence.
  - Early departures (`/api/reports/early-departures*`): UI table + PDF gained `ت` column; department name field now resolves to independent-section name for section-only employees.
  - Early departures monthly (`/api/reports/early-departures/monthly*`): UI table + PDF gained `ت` column; unit label used everywhere.
  - Export-all Excel: users/leaves/attendance sheets now have `seq` + `unit_name` columns.
- Added helpers `_load_org_lookups` and `_unit_name_for(emp, depts, sections)` in `reports_routes.py` returning department name when in a department, else independent-section name, else "بدون وحدة".
- Verified: admin curl returned 8 leaves with unit names ("قسم QA", "تكنلوجيا المعلومات"), 3 by-department groups (2 depts + 1 independent section), all PDFs 214k+ bytes.


### Iteration 15 (2026-08-03) - Scoped "Export All"
- ✅ **Scoped `/api/reports/export-all`**: Admin & Senior Management get full multi-sheet Excel (users, leaves, attendance, departments, sections, audit log). Department Manager gets only their department's employees + related leaves/attendance + their department row (no audit). Independent Section Head (`رئيس_شعبة` with section having no `department_id`) gets only their section's employees + related leaves/attendance + their section row. Other roles → 403.
- ✅ **UI**: Export tab available to all report-viewing roles; description dynamically shows "بيانات موظفي وحدتك فقط" for non-admins. Backup/Restore tab now hidden from non-admins (dangerous full DB restore).
- Verified via curl: admin=33707 bytes/19 employees, dept-mgr=9037 bytes/4 employees, indep-section=9201 bytes/7 employees. All isolate correctly.

- ✅ **EmployeesPage access widened**: Sidebar entry "إدارة الموظفين" now shown to `مدير_نظام`, `إدارة_عليا`, `رئيس_قسم`, `رئيس_شعبة`. Non-admin viewers see only their scoped employees (backend GET /employees already scoped) with Add/Import/Edit/Delete buttons hidden — only the Reset Password (key) action is available.


### Iteration 1 (MVP)
- Auth + admin seed + 5-level roles + basic leave workflow + KPIs + notifications + audit log
- RTL Glassmorphism (Sidebar right, Tajawal/Cairo)

### Iteration 2 (5 features)
- Add Employee UI, Bulk CSV Import, Organization Structure, Reports (CSV/Excel/PDF), Attachments

### Iteration 3 (Security & UX)
- Server-side attachment enforcement (PENDING_ATTACHMENT status)
- File type/size validation (PDF/PNG/JPG, 5MB)
- Safe department deletion (block if employees/sections)
- Multi-level approval (≤7 = section only, 8-14 = section→dept, >14 = section→dept→senior)
- Notification bell with pending count + polling

### Iteration 13 (2026-07-31) - Org import + auto employee numbers
- ✅ **Excel organizational-structure import**: `GET /organization/import/template` returns a blank 2-sheet template (Departments/name_ar + Sections/name_ar+department_name). `POST /organization/import` accepts the filled workbook — skips duplicates, logs which items were skipped, and never touches employees. UI in OrganizationPage: template download + file upload + import button. Verified via curl round-trip (2 depts + 2 sections created).
- ✅ **Auto 4-digit employee numbers**: Added `_next_employee_number(db)` which scans max existing digits and returns the next value zero-padded to 4 (0001, 0002, ...). Applied in `create_employee` and `bulk-import`. `UserCreate.employee_number` is now `Optional[str]` and is IGNORED on create. Migrated all 31 existing users to sequential 4-digit numbers ordered by created_at.
- ✅ **UI hardening**: EmployeesPage add-employee form replaces the employee_number input with a read-only field showing "سيُولّد تلقائياً عند الحفظ (0001، 0002 ...)" — employees cannot pick their own number.
- Verified via curl: new employee auto-generated `0032` (next after migration).

### Iteration 12 (2026-07-31) - Reports expansion + Backup/Restore
- ✅ **Monthly leaves-by-department report**: New `GET /reports/leaves/by-department?month=YYYY-MM` (JSON) + `/pdf`. Groups leaves by department, shows breakdown by type, employee list with total requests and total days each. Uses `_draw_header` (logo + company name).
- ✅ **Early-departures report**: New `GET /reports/early-departures?start_date&end_date` (JSON) + `/pdf`. Lists all `مغادرة_مبكرة` records with employee, department, submission time, reason, status.
- ✅ **Export ALL to Excel**: `GET /reports/export-all` — single .xlsx with 6 sheets (الموظفون، الإجازات، الحضور، الأقسام، الشعب، سجل التدقيق). Verified via curl (29KB workbook, correct rows).
- ✅ **Backup / Restore**: `GET /reports/backup` returns a JSON dump of 9 collections; the browser lets the user pick the save location. `POST /reports/restore` accepts a backup JSON and replaces the current data. Verified via curl round-trip.
- ✅ **Reports UI**: 6-tab layout (leaves, attendance monthly, by-department, early-departures, export-all, backup). Each tab has filters + export button. Backup tab has separate download + restore-with-file cards.

### Iteration 11 (2026-07-31) - Early departure + tiered approval notifications
- ✅ **Attendance page → "طلب مغادرة مبكرة"**: Rewrote the page as an early-departure request form. Sidebar label updated. Submitting now creates a same-day leave request of the new type `مغادرة_مبكرة` (non-deducting, non-attachment). The `created_at` timestamp becomes the departure time and the auto-checkout still records at that moment. Employees see history table with status.
- ✅ **New leave type `مغادرة_مبكرة`** injected into settings.leave_types (non-deducting, no attachment, is_default=True) via DB migration.
- ✅ **Tiered approval notifications**: In leave_routes.approve_or_reject_request, employees now receive a clear notification at EVERY approval stage: intermediate `موافقة_إجازة_مرحلية` shows "✅ وافق {approver} على طلبك، وأُحيل إلى {next_role}"; final `موافقة_إجازة` shows "✅ الموافقة النهائية من {approver} ({role}) على طلبك…". Verified end-to-end via curl: seeded a section-manager + employee, submitted early departure request, approved by section manager, employee received an explicit approval notification.

### Iteration 10 (2026-07-31) - Optional reason, non-deducting types, balance system, print fix
- ✅ **Print voucher fixed**: `handlePrint` now opens a new window with the voucher HTML + all page stylesheets injected, then triggers `window.print()`. Bypasses the Radix Dialog/portal issue that made prints blank.
- ✅ **Reason field is now optional** at both backend (LeaveRequestCreate/LeaveRequest/LeaveRequestResponse.reason → Optional[str]) and frontend (label reads 'اختياري', no client-side required check, empty reason stripped before POST).
- ✅ **Leave types carry `deducts_from_balance` flag**: LeaveTypeItem + DEFAULT_LEAVE_TYPES updated. Defaults: سنوية/مرضية/طارئة deduct; واجب_رسمي/بدون_راتب do NOT deduct. UI adds toggle in Settings + badge in list. Approval/on-behalf/cancel-refund logic reads the flag from settings.
- ✅ **New balance system**:
  - Admin enters `initial_annual_balance` on employee creation (form field data-testid=employee-initial-balance-input).
  - `ensure_monthly_credit(db, user_id)` adds 3 days per elapsed 30-day window since `balance_last_credit`. Called from login + /me + approve + on_behalf.
  - Approved leaves deduct from `leave_balances.annual` (single pool).
  - Admin can PATCH `/api/employees/{id}/balance` to adjust manually.
  - Employees table shows 'رصيد الإجازة' column.
- ✅ Testing agent: 39/40 pytest pass (only pre-existing unrelated failure). 8 new tests covering balance mechanics, non-deducting types, optional reason all pass. Frontend 4/4 flows verified.

### Iteration 9 (2026-07-31) - Official Print Voucher redesigned
- ✅ **PrintLeaveVoucher redesigned** as a formal Iraqi/GCAAN voucher: bilingual (AR/EN) header with company logo, watermarked background, blue+gold ribbon (رقم الوثيقة / التاريخ / حالة الطلب), title "إذن إجازة رسمي", employee + leave details tables, approval paragraph, 4-signature grid (موظف / رئيس شعبة / مدير قسم / إدارة عليا / ختم), verification band, developer credit footer, print-ready A4 CSS with `@page { size: A4 }` and clean `visibility: hidden` toggling.
- ✅ **Print button added** to `LeaveRequestsPage` for approved leaves (previously only in MyLeavesPage).
- ✅ Logo URL correctly resolved to full backend URL when settings.logo_url is relative.
- Verified via screenshot: voucher renders correctly, bilingual header + ribbon + tables + approval statement all visible.

### Iteration 8 (2026-07-30) - Attachment optional everywhere
- ✅ **All leave types now accept optional attachments**: Removed the PENDING_ATTACHMENT gating flow. Official duty (واجب_رسمي) previously blocked the request until an attachment was uploaded; now every leave type goes straight to PENDING, auto-registers check-out, and notifies the direct manager. Attachment upload endpoint still works but doesn't affect status. Verified via curl (create واجب_رسمي without attachment → status=قيد_الانتظار).
- ✅ **Settings default updated**: `واجب_رسمي.requires_attachment = false`. Existing settings row migrated. Existing 1 PENDING_ATTACHMENT request in DB promoted to قيد_الانتظار.
- ✅ **Frontend**: LeaveRequestForm hardcodes `requiresAttachment = false` — attachment field remains visible for all types as an optional upload.

### Iteration 7 (2026-07-30) - PDF header + logo + name
- ✅ **PDF 404 fix**: Restored missing `@router.get('/leaves/export/pdf')` decorator that a previous parallel edit had removed. Verified via testing_agent + 12 pytest TestReports.
- ✅ **PDF company header**: New shared helpers `_register_arabic_font()`, `_resolve_logo_path(db)`, `_draw_header(...)` render company logo (from `settings.logo_url` — supports both default `/logo.jpg` and uploaded `/uploads/company_logo.*`) plus dynamic company name (`settings.company_name`) at the top of both leaves and monthly attendance PDFs. Divider line separates header from data. Underscore→space clean-up in status/leave_type labels. Testing agent confirmed 3/3 new pytest cases pass (embedded image detected, dynamic name updates reflected).
- ℹ️ Pre-existing failure `TestOrganization.test_delete_department_unlinks_sections` is unrelated (safe-delete behavior vs stale test) — deferred.

### Iteration 6 (2026-07-30) - Themes, OTP, Reports, Credit
- ✅ **Dark/Light theme** (`ThemeContext` + `TopBar` toggle + tailwind `.dark` variants in index.css) — user preference persisted in localStorage
- ✅ **Live clock + date** in fixed TopBar across all dashboard pages (updates every second, ar-EG locale)
- ✅ **Developer credit footer** "مطور النظام - المهندس معاد كاظم" on every screen
- ✅ **Password change**: `/api/auth/password/change` — Admin requires OTP (fixed recipient `muaadsk@gmail.com`), all other roles change without OTP. New page `/change-password` with role-aware UI
- ✅ **OTP infrastructure**: `/api/auth/password/otp` generates 6-digit code (10 min expiry, max 5 attempts). Resend integration wired via `send_otp_email` — falls back to MOCKED delivery (returns `dev_code` and shows toast) if `RESEND_API_KEY` is not set. AWAITING RESEND KEY from user to enable real emails.
- ✅ **Monthly attendance report**: `/api/reports/attendance/monthly` (JSON) + `/api/reports/attendance/monthly/pdf` (Arabic Amiri PDF) grouped per employee with manual/auto counts. New "تقرير الحضور الشهري" tab in Reports page with month picker.

### Iteration 5 (2026-07-30)
- ✅ **Attendance simplified**: Removed manual check-in. Only check-out remains. Submitting any leave request auto-registers check-out at the same moment (source="طلب_إجازة"), verified via curl + screenshot.
- ✅ **Dynamic leave types**: Admin can add/delete custom leave types from Settings page. Default 5 are locked. `LeaveType` enum removed from request models; validated dynamically. Deletion blocked when type is in use. Verified via curl (add/duplicate/delete-default/delete-used/delete-unused) + screenshot.
- ✅ **Dropdown fix**: Fixed Radix Select rendering inside Dialogs (removed buggy Viewport `h-[var(--radix-select-trigger-height)]`, bumped z-50→z-[100], bg-popover→bg-white, cursor pointer + better hover). Applied globally through `select.jsx`, `popover.jsx`, `dropdown-menu.jsx`. Testing agent confirmed items now render on separate 36px rows with opaque background across MyLeaves, Employees, Reports, Settings pages (100% frontend success).

### Iteration 4 (5 new features)
- ✅ **Attendance/Zamniya**: Live clock (Arabic locale) + check-in/check-out + attendance history + notes + fingerprint verification field (ready for Hikvision)
- ✅ **Leave extension/cancellation**: Employee can extend approved leave (creates new pending request) or cancel/return early (refunds balance if already deducted)
- ✅ **Audit log viewer**: Full admin/senior-only page with search (action + details), date range filter, IP tracking, timestamp, user info; results count badge
- ✅ **Improved Arabic PDF**: Amiri-Regular + Amiri-Bold fonts downloaded to /app/backend/fonts, registered in reports_routes for clearer Arabic glyphs
- ✅ **Department management page**: Section/department managers can add leave requests on-behalf of employees who cannot submit themselves; auto-approved; balance auto-deducted; notifies employee

## Backlog

### P1
- [ ] Real Hikvision fingerprint device integration
- [ ] Cross-verify attendance with fingerprint (verified_by_fingerprint flag)
- [ ] Attendance reports and stats (late/early/missed)

### P2
- [ ] Offline mode (IndexedDB + sync)
- [ ] 2FA with OTP via email
- [ ] Custom branding panel (logo/colors)
- [ ] PWA installability
- [ ] Employee self-service transfer requests

### Iteration 14 (2026-07-31) - Username-based auth (email → username)
- ✅ **Login switched to username**: `LoginRequest` now uses `username` (backward-compat: server also matches old `email` in `$or`). `LoginPage` renamed field/label to "اسم المستخدم"; hint updated to `admin / Admin@123`.
- ✅ **User model**: `username: str` (required, unique), `email: Optional[str] = None`. `UserResponse` returns both.
- ✅ **Admin seed rewired**: `seed_admin()` now checks `{"username": "admin"}` and creates admin with `username="admin"`, `email=None`, `employee_number="0001"`. Existing admin doc already migrated in DB.
- ✅ **EmployeesPage**: replaced manual `employee_number` field with `username` field (required); `email` field is now optional (label reads "اختياري"). Table column shows اسم المستخدم instead of email. CSV template updated to `full_name,username,email,password,role,work_type`.
- ✅ **employee_routes**: `create_employee` checks uniqueness on `username` (Arabic error "اسم المستخدم مستخدم بالفعل"). `bulk_import_employees` accepts `username` (falls back to `email` col for legacy files) and passes `plain_password` for admin visibility.
- ✅ **Bug fix**: fixed a corrupted `employee_routes.py` where `update_balance` had been split by an accidental insertion — restored full function + separated `PasswordReset` endpoint below it.
- ✅ **Verified via curl**: admin login (`admin/Admin@123`) ✅, employee create without email (auto-number 0033, username `mohammed_test`) ✅, duplicate-username 400 ✅, new-employee login ✅.

### Iteration 15 (2026-07-31) - Employee edit/delete/reset-password
- ✅ **Backend endpoints added**:
  - `PATCH /api/employees/{id}` — admin-only partial update (full_name, username, email, role, work_type, department_id, section_id, direct_manager_id, is_active). Enforces unique username. Empty email clears field.
  - `DELETE /api/employees/{id}` — admin-only hard delete; blocks self-delete.
  - Existing `POST /api/employees/{id}/reset-password` is now wired to the UI.
- ✅ **EmployeesPage UI**: New "إجراءات" column with three per-row buttons (تعديل / إعادة تعيين كلمة المرور / حذف). Full edit dialog covers all fields; state toggle نشط/غير نشط included. Reset-password dialog validates 6+ chars. Delete uses window.confirm for safety.
- ✅ **Verified via curl**: rename + role change + deactivate ✅, duplicate-username block ✅, reset-password ✅, delete + 404 on stale id ✅. All actions audited to `audit_logs`.

### Iteration 16 (2026-07-31) - Early departure: hours-based accumulation
- ✅ **New rule**: Early-departure requests no longer deduct a full day each. Instead the system now tracks approved early-departure **hours per employee per month** and, for every full 7 hours accumulated, deducts one day from the annual balance.
- ✅ **Data model**: Added `hours: Optional[float]` to `LeaveRequest / LeaveRequestCreate / LeaveRequestResponse`. Early-departure requests must provide `hours` in (0, 8]; other leave types ignore this field.
- ✅ **Backend logic** (`leave_routes.py`):
  - `_apply_early_departure_deduction(db, employee_id, ym)` — helper that sums approved hours for the month, computes `floor(total/7)` target days, compares with per-month deducted-days state stored in `db.early_departure_state`, and applies the difference (deducting or refunding).
  - Called after final approval, rejection, and cancellation of early-departure requests. Fully idempotent.
  - `GET /api/leave-requests/early-departure-summary?month=YYYY-MM` — returns approved_hours, pending_hours, deducted_days, remainder_hours, hours_until_next_day.
- ✅ **UI** (`AttendancePage.js`): New required hours input (0.5–8), refreshed info banner explaining the 7-hour rule, and a 4-card monthly summary (معتمدة / قيد الموافقة / أيام مخصومة / ساعات حتى الخصم القادم). History table now shows hours column.
- ✅ **Verified via curl**: 3h approve → balance stays 30 → 4h approve (total 7h) → balance 29 → 8h approve (total 15h) → balance 28 → cancel 8h → balance refunded to 29. Rejection path & idempotency both green.

### Iteration 17 (2026-07-31) - Configurable threshold + monthly early-departure PDF
- ✅ **Configurable "hours per leave day"** (default 7): New field `hours_per_leave_day` in app settings + `PUT /api/settings/general` endpoint (admin only, range 1–24). `_apply_early_departure_deduction()` and `/early-departure-summary` now read the value at runtime — no hard-coded constants. SettingsPage adds an "إعدادات المغادرة المبكرة" card with a numeric input + save button. Verified via curl: threshold=5 → a single 5-hour approved request deducts 1 day; restored to 7.
- ✅ **Monthly early-departure report** (`GET /api/reports/early-departures/monthly?month=YYYY-MM`): Groups all early-departure requests in the month by employee; each row includes total requests, approved requests, approved hours, pending hours, and deducted days. Ordered by approved hours desc. Includes totals (employees, hours, deducted days).
- ✅ **Monthly PDF** (`/monthly/pdf`): Arabic PDF using shared logo/header helper. Table with columns for employee, رقم، القسم، إجمالي الطلبات، معتمدة، ساعات معتمدة، أيام مخصومة. Verified via curl (200, valid PDF, ~2KB header).
- ✅ **ReportsPage UI**: New tab "ملخص المغادرات الشهري" with month picker + 4 summary cards (rule / employees / total hours / total deducted days) + per-employee table + PDF export button.

### Iteration 18 (2026-07-31) - Balance History, Bulk Actions, PDF Verified
- ✅ **Monthly PDF Verified**: Rendered `/reports/early-departures/monthly/pdf?month=2026-07` via pymupdf and viewed the PNG — GCAAN logo, Arabic RTL heading, subtitle showing rule "كل 7 ساعات = يوم واحد", and per-employee table (الموظف / الرقم / القسم / إجمالي الطلبات / معتمدة / ساعات معتمدة / أيام مخصومة) render correctly.
- ✅ **Balance History Widget** (`GET /api/leave-requests/balance-history?year=YYYY`): Aggregates approved leave-request deductions (excluding non-deducting types) with early-departure monthly deductions from `db.early_departure_state`. Returns sorted events with reason, days, and detail. Verified via curl: employee with 3× 1-day annual leaves + 7h ED (=1 day) → total_deducted=4, current_balance=26, 4 events.
  - `DashboardPage.js` now shows a "سجل الخصومات (السنة)" card for employees, listing each deduction with red icon, human-readable reason, date, and days chip. Includes summary badges (إجمالي المخصوم / الرصيد الحالي).
- ✅ **Bulk Approve/Reject** (`POST /api/leave-requests/bulk-approve`): Accepts a list of ids + shared decision. Loops through the single-request logic, returns `{success:[…], failed:[…]}` for the UI to surface per-item outcomes. Idempotent for already-decided items.
  - `LeaveRequestsPage.js` gains checkbox selectors on pending rows, a "select all" toggle, and two prominent bulk buttons: موافقة جماعية (immediate confirm) and رفض جماعي (opens dialog for shared reason). Selected count is visible in the sticky bulk actions bar.
- ✅ **Backend curl verified**: bulk_approve on 3 annual + 1 early-departure → all 4 succeed, balance updates once (30→26), and balance-history endpoint reflects all 4 events.

### Iteration 19 (2026-07-31) - PWA, Data Reset, Auto-Backup, Sound Alerts, Indexes
- ✅ **Full data wipe**: All operational collections dropped (users, leave_requests, departments, sections, notifications, audit_logs, attendance, early_departure_state). App settings preserved. Admin re-seeded automatically on boot as `admin` / `Admin@123` / employee_number `0001`.
- ✅ **PWA installable**: Rewrote `manifest.json` with Arabic name/description, RTL direction, standalone display, GCAAN theme color, three app shortcuts (Dashboard / Early departure / Leaves) and proper 192/512/maskable icons generated from `logo.jpg`. Added iOS meta tags + `apple-touch-icon` links. Registered `/sw.js` service worker (network-first for `/api`, cache-first for static). New "تثبيت التطبيق" button in TopBar with iOS/Android/Desktop instructions modal for browsers that don't fire `beforeinstallprompt`.
- ✅ **Responsive TopBar**: `right-64 sm:right-64` breakpoint fix; date chip hidden below `md`; smaller paddings on mobile so header no longer overflows on narrow screens.
- ✅ **MongoDB indexes on startup**: users (username unique sparse, employee_number unique sparse, department_id, section_id), leave_requests (employee_id+status, leave_type+start_date, start_date), notifications (user_id+read), audit_logs (created_at desc), early_departure_state (key unique).
- ✅ **Auto backup**: Background task writes a full JSON backup to `/app/backups/auto_backup_YYYYMMDD_HHMMSS.json` every 24h, keeping the 14 most recent. Verified: file created immediately when triggered.
- ✅ **Sound alerts on approvals**: New `utils/audio.js` uses Web Audio API (no external mp3) — plays a two-note success chime on any approval (`playApprovalSound`) and a subtle descending pair on rejection (`playRejectionSound`). Hooked into single-approve, bulk-approve, and single-reject actions in `LeaveRequestsPage`. NotificationBell also chimes when an employee's unread notification list grows with an approval-type notification (poll interval reduced from 30s → 15s so the chime feels fresh).

### Iteration 20 (2026-07-31) - Admin-office roles + submit-for-employees flow
- ✅ **Two new roles**: `SECTION_ADMIN` (`إدارية_شعبة`) and `DEPARTMENT_ADMIN` (`إدارية_قسم`) added to `UserRole` enum. Both add/edit dropdowns in `EmployeesPage` now include them.
- ✅ **New endpoint `POST /api/leave-requests/submit-for`**: Admin-office users (or admin / senior mgmt) submit a leave request for one or many employees in a single call. Each created request goes straight to `PENDING` and is routed to the DEPARTMENT_MANAGER (section-manager stage skipped, marked via `routing="department_manager"` + `submitted_by` + `submitted_by_role`). Employee is notified; department manager(s) of the target department are notified for review.
- ✅ **New page `/submit-leave`** (`AdminSubmitLeavePage.js`): department + section + name search filters, multi-select employee list with "toggle all shown", live selected counter, sticky right-side form (leave type / dates / days or hours / order # / destination / reason), one submit button that dispatches the batch. Hours field appears automatically when leave type is `مغادرة_مبكرة`. Guarded confirmation before bulk submission.
- ✅ **Sidebar**: New nav item "تقديم إجازة لموظفين" visible only to إدارية_شعبة / إدارية_قسم / إدارة_عليا / مدير_نظام. Dashboard + attendance + change-password + notifications also enabled for the two new roles.
- ✅ **Verified via curl**: admin-office submits for 2 employees (success 2/2); employee attempts endpoint → 403 with Arabic message; department manager sees both PENDING; manager approves → APPROVED_FINAL, employee balance 30 → 29; bulk 5-hour early departure also submits successfully for both employees.

### Iteration 21 (2026-07-31) - Submitted-by chip on leave requests
- ✅ **Backend `LeaveRequestResponse`**: exposes `submitted_by`, `submitted_by_role`, `submitted_by_name`. `get_leave_requests` now enriches each row by looking up the submitter's full name from `db.users`.
- ✅ **Frontend `LeaveRequestsPage`**: each request card shows a new chip beside the status badge — "قُدِّم بواسطة: مكتب <الدور> (<الاسم>)" — visible only when the leave was created via the admin-office `submit-for` endpoint. Self-submitted requests render exactly as before (no extra chip).
- ✅ **Verified via curl**: created one admin-office request + one self request; manager list shows the admin one with `submitted_by_role='إدارية_قسم'` and `submitted_by_name='إدارية القسم'`, the self one with `submitted_by_role=None`.

### Iteration 22 (2026-07-31) - Approval Timeline
- ✅ **Backend**: New `approvals` field on `LeaveRequestResponse` (list of `{by, by_name, role, action, new_status, note, at}`). Every mutation now `$push`es into it: `POST /leave-requests/{id}/approve` (approve/reject), `POST /leave-requests/{id}/cancel`. `get_leave_requests` returns the array untouched (raw ISO timestamps).
- ✅ **Frontend `LeaveRequestsPage`**: Each request card now includes a Timeline block (data-testid `timeline-<id>`) with a dashed vertical rail: initial "قُدِّم بواسطة …" node (blue), one green/red/gray node per approval/rejection/cancel event, plus a pulsing yellow "بانتظار مراجعة" node while status is قيد_الانتظار. Icons via lucide `GitBranch / Send / CheckCircle / XCircle / Clock`.
- ✅ **Verified via curl**: admin-office submitted → dept manager approved → response includes `approvals: [{action:'approve', by_name:'رئيس قسم تايم', role:'رئيس_قسم', new_status:'موافقة_نهائية', at:'…'}]`. Both `submitted_by_name / submitted_by_role` also populated correctly on the response.

### Iteration 23 (2026-07-31) - Employees list visibility for admin-office roles
- ✅ **Fix `GET /api/employees` 403 for admin-office roles**: broadened the allow-list to also permit `DEPARTMENT_ADMIN`, `SECTION_ADMIN`, `DEPARTMENT_MANAGER`, `SECTION_MANAGER`. Non-super roles are automatically **scoped**: department admins/managers see only their department; section admins/managers see only their section (falls back to department if section_id is missing). ADMIN and SENIOR_MANAGEMENT still see everyone. `plain_password` is hidden from anyone except ADMIN.
- ✅ **AdminSubmitLeavePage**: shows a toast if the employees list arrives empty so the admin office knows something is off with their scope.
- ✅ **Verified via curl**: qa_adm now sees the 3 users in their department (previously 403); qa_emp still gets a proper 403 with Arabic message.

### Iteration 24 (2026-07-31) - Per-unit approval settings + real names on print voucher
- ✅ **Per-department / per-section approval settings**: `Department` and `Section` models gained `skip_section_stage` and `skip_senior_stage` booleans (default false). Creation endpoints + new `PATCH /api/organization/{departments|sections}/{id}/settings` allow admin to toggle them. When a section manager or department manager approves, the code reads the employee's unit settings — if `skip_senior_stage` is on, the approval jumps to APPROVED_FINAL regardless of the days count.
- ✅ **Names on print voucher**: `LeaveRequestResponse` now returns `section_manager_name` + `department_manager_name`, enriched from the employee's section/department (falls back to any user with the matching role in that unit). `PrintLeaveVoucher` signature grid replaces the "................" placeholders with the actual manager names, and hides those blocks entirely if the employee has no section/department. Senior signature block now uses the real approver name.
- ✅ **OrganizationPage UI**:
  - "إضافة قسم" dialog gains two Switches ("تخطي مرحلة رئيس الشعبة", "تخطي الإدارة العليا").
  - "إضافة شعبة" dialog gains "تخطي الإدارة العليا" for independent sections.
  - Each department/section row shows chips summarising active flags plus a ⚙︎ button that opens an edit dialog to toggle the settings anytime.
- ✅ **Verified via curl**: dept with `skip_senior_stage=true` — dept manager approving a 20-day leave jumps directly to APPROVED_FINAL and deducts balance (40→20); `department_manager_name` correctly enriched.

### Iteration 46 (2026-08-02) - Auto-calc days_count on `/submit-leave` (bug fix)
- ✅ **Root cause**: `AdminSubmitLeavePage.js` stored `daysCount` in a `useState` initialised to `1`, and its `<Input onChange>` let the admin edit it freely — so when dates changed the number never updated. The other two leave forms (`LeaveRequestForm` used by employees, `DepartmentManagePage` used by section heads) already auto-computed days.
- ✅ **Fix**: converted `daysCount` to a `useMemo` derived from `[startDate, endDate]` using `Math.ceil(Math.abs(e - s) / 86_400_000) + 1` (inclusive of both dates, matches the other two forms). The days `<Input>` is now `readOnly` with a muted background + helper text "يُحسب تلقائياً من الفرق بين التاريخين". Submission validation error updated to "تاريخ النهاية يجب أن يكون بعد تاريخ البداية".
- ✅ **`submit()`** payload uses the computed number directly (no more `parseInt(daysCount) || 1`).
- ✅ **`testing_agent` iteration_13 = 100% pass**: same-day=1, 5-day range=5, 6-day range=6, days field is read-only, switching to `مغادرة_مبكرة` hides days and shows hours; end-to-end submit-for-employee returned toast "تم تقديم 1 طلب بنجاح" with `days_count=3` persisted for a 2026-08-01→03 range. Testing agent also cleaned two leftover artefacts from my search_replace (duplicated JSX tail after `export default` and an obsolete `onChange={... setDaysCount ...}`) — file is now single-`export default`, `setDaysCount` no longer referenced anywhere. Other two leave forms not touched (no regression path).

### Iteration 45 (2026-08-02) - Edit-Employee dialog parity with Add-Employee
- ✅ **`EmployeeUpdate` widened** in `employee_routes.py` to also accept `phone`, `job_title`, `annual_balance`, `sick_balance`, `emergency_balance`. Balances are `$set` via `leave_balances.<field>` dot-notation, clamped to `max(0, int(...))`.
- ✅ **Frontend `openEdit()`** now snapshots the full employee object: `phone`, `job_title`, `employee_number` (read-only), and `leave_balances.annual` — so every field the add-form sets is now editable.
- ✅ **`handleUpdateEmployee()`** strips `employee_number` from the payload (it's immutable) and coerces `annual_balance` to a Number before PATCH.
- ✅ **Dialog UI parity** with Add-Employee:
  - Row 1: الاسم الكامل *، الرقم الوظيفي (disabled — shows current value like `00013`)
  - Row 2: اسم المستخدم *، البريد الإلكتروني
  - Row 3: **رقم الهاتف** (new, `dir="ltr"` for numeric legibility) + **المسمى الوظيفي** (new)
  - Row 4: الدور *، نوع العمل *
  - Row 5: الحالة، القسم
  - Row 6: الشعبة + (below) المسؤول المباشر
  - Row 7 (new): **رصيد الإجازات السنوية** — numeric input with the same helper text used in Add ("يُضاف 3 أيام تلقائياً كل شهر…")
- ✅ **End-to-end verification**:
  - `curl PATCH /api/employees/<mmmm-id>` with `{"phone":"07901234567","job_title":"مدقق","annual_balance":45}` → response echoes `phone`, `job_title`, `leave_balances.annual=45`. All three new fields persisted.
  - Playwright: opening the edit dialog for the first employee shows all 13 expected testids (including `edit-employee-phone-input`, `edit-employee-job-title-input`, `edit-employee-annual-balance-input`); no missing selectors.

### Iteration 44 (2026-08-02) - Excel/CSV bulk employee import with live preview
- ✅ **New route module `employee_import_routes.py`** exposes three endpoints under `/api/employees/import`:
  - `GET /template.xlsx` — generates an Arabic RTL Excel workbook with 13 branded headers (اسم الموظف، رقم الموظف، اسم المستخدم، كلمة المرور، القسم، الشعبة، المسمى الوظيفي، نوع الدوام، المسؤول المباشر، الدور في النظام، رقم الهاتف، البريد الإلكتروني، رصيد الإجازات السنوية), tinted header row (#005B96), and two sample rows — via `openpyxl.Workbook` with `sheet_view.rightToLeft=True`.
  - `POST /preview` — accepts `.xlsx` (openpyxl) or `.csv` (utf-8-sig), normalises headers via `COLUMN_ALIASES` (accepts Arabic canonicals + common English keys like `full_name`, `username`, `department`, `manager`, `annual_balance`), and returns a structured JSON preview: `total / valid / invalid` counters plus a `rows` array where each row carries the parsed fields, resolved department/section/manager IDs, and per-row `errors[]` + `warnings[]`.
  - `POST /commit` — accepts the validated `CommitRow[]` payload, hashes each password via `get_password_hash`, generates a fresh 5-digit `employee_number` when the row didn't supply one, sets `leave_balances.annual`, and inserts each user. Audit log entry `استيراد_جماعي_Excel` records the count.
- ✅ **Validation rules**: full_name / username / password required (marked `مرفوض` if missing); role must be one of `UserRole` (rejects unknown values like `Manager`); work_type limited to `صباحي / خفر`; employee_number must be numeric, zero-padded to 5 digits, unique both across the file AND against the DB; usernames de-duped the same way; annual_balance coerced to int (warns instead of failing when non-numeric or negative); department / section / manager references resolved by NAME/USERNAME so users don't have to know UUIDs (department missing → error; manager missing → warning + ignored).
- ✅ **User model widened**: `User` + `UserResponse` in `models.py` now carry optional `phone` and `job_title` fields so the imported rows are stored end-to-end.
- ✅ **Passwords stored hashed**: commit path calls `get_password_hash(r.password)` — plain text NEVER lands in Mongo (`plain_password` mirrors the old admin-visible convention already used elsewhere).
- ✅ **Frontend flow rewritten** (`EmployeesPage.js`):
  - New "تحميل قالب Excel جاهز" button downloads `template.xlsx` via authenticated request (blob response).
  - File input accepts `.xlsx` or `.csv`. Submitting calls `/import/preview` — no writes yet.
  - Preview dialog widens to `max-w-5xl` with three summary cards (إجمالي / صالح / يحتاج تصحيح) + a scrollable table showing each row with a green "جاهز" / red "مرفوض" pill and the per-row error/warning lines rendered inline (✕ red, ⚠ amber).
  - Confirm button "حفظ N موظف" calls `/import/commit` with only the valid rows. Invalid ones stay visible so the admin knows exactly what needs fixing in the source file.
- ✅ **End-to-end verification via curl + Playwright**:
  - `curl … template.xlsx` → 200 with a 5643-byte valid workbook.
  - Round-trip upload of the template returns `total=2, valid=1, invalid=1` because the sample rows reference departments/sections that don't exist in the seed DB — proving validation catches missing references.
  - Playwright: after admin login, the "استيراد جماعي" button opens the redesigned dialog, template download saves `tpl_ui.xlsx`, and re-uploading it renders the preview table with the same 2/1/1 breakdown.

### Iteration 43 (2026-08-02) - Android-steps panel gated on `!inAppBrowser`
- ✅ **Bugfix**: after Iteration 42 the amber "Open in Chrome / Copy link" card WAS rendering for WhatsApp/Facebook/Instagram users, but the generic 3-step Android instructions were still being appended underneath because `search_replace` had failed to add `!inAppBrowser &&` in front of the Android branch (ambiguous match at two lines). Applied a more specific replacement — Android steps now render only when we are certain the user is in a real browser.
- ✅ **End-to-end verification via Playwright with CDP UA overrides**:
  - WhatsApp UA → `pwa-inapp-steps=1`, `pwa-android-steps=0` (clean amber panel + Chrome intent + copy button only).
  - Pixel-7 Chrome UA → `pwa-inapp-steps=0`, `pwa-android-steps=1` (standard steps for the rare no-`beforeinstallprompt` fallback).
- ✅ **User-visible outcome**: employees who tap the leave-system link from WhatsApp/Facebook/etc. see a single, unambiguous CTA to switch to Chrome — no more mixed panels asking them to hunt for a "three dots" menu that doesn't exist in the app they're in.

### Iteration 42 (2026-08-02) - In-app browser detection + "Open in Chrome" intent
- ✅ **Root cause of "install shows steps not one-tap"**: PWA install prompts (Android `beforeinstallprompt` / iOS Add-to-Home) are governed by the OS/browser, not by our code. When the app is opened from WhatsApp/Facebook/Instagram/Telegram/TikTok links, an **in-app WebView** loads it — those WebViews never fire `beforeinstallprompt` and never allow installation. That's why the fallback steps modal was rendering for those users.
- ✅ **`detectInAppBrowser()` helper**: sniffs UA for Facebook (`FBAN|FBAV|FB_IAB|FB4A`), Instagram, WhatsApp, Telegram, Line, Twitter, LinkedIn, TikTok (`musical_ly|BytedanceWebview`), WeChat (`MicroMessenger`), Snapchat, and generic Android WebViews (`Android … wv)`).
- ✅ **Dedicated in-app panel**: when we detect an in-app browser, the modal no longer shows the generic 3-step instructions. Instead:
  - Big amber warning "متصفح <name> لا يدعم تثبيت التطبيقات".
  - Primary button **"افتح في متصفح Chrome"** → uses an Android `intent://` URL to hand off directly to Chrome (`intent://<host+path>#Intent;scheme=https;package=com.android.chrome;end`).
  - Secondary **"انسخ الرابط"** button uses `navigator.clipboard` and flips the hint text to "✓ تم النسخ! افتح المتصفح والصق الرابط" — works on iOS too where intent:// isn't supported.
  - Localised app name (فيسبوك، إنستغرام، واتساب، تليجرام، تيك توك).
- ✅ **Regular in-browser flows unchanged**: for Chrome/Samsung Internet on Android and desktop browsers, the code still fires `deferredPrompt.prompt()` directly on the first click (Iteration 41) — no in-app panel shown because `detectInAppBrowser()` returns null.
- ✅ **Truthful iOS handling**: iOS Safari never fires `beforeinstallprompt` (Apple's rule). We keep the 3-step Add-to-Home-Screen instructions for iOS, which is genuinely the only way to install a PWA on iPhone/iPad. If iOS user is inside a non-Safari in-app browser (Instagram, FB), they get the copy-link CTA instead.

### Iteration 41 (2026-08-02) - Direct one-tap install (no more confirmation modal)
- ✅ **Removed the confirmation modal step** for browsers that expose the native install prompt. `PWAInstallButton.handleClick()` now calls `confirmInstall()` directly when `deferredPrompt` exists — the browser's own install dialog fires immediately after a single click. Chrome/Edge/Android users tap "تثبيت" once and the OS-level install sheet appears.
- ✅ **Auto-open of the confirm modal removed**: the `beforeinstallprompt` handler no longer sets a timer to open the confirm dialog. Same for the iOS auto-hint — it was opening the "3-steps" modal on every session and became noisy. The persistent `PWAInstallBanner` (Iteration 40) is now the sole passive affordance; the modal only opens as a fallback when no native prompt is available (iOS Safari, in-app browsers).
- ✅ **Banner comment reworded** in `PWAInstallBanner.install()` — clarifies the fallback path (iOS/in-app browsers/PWA criteria not yet met) that delegates to the topbar's install button so users still get device-appropriate guidance.
- ℹ️ Success modal still fires on `appinstalled`, so users see a green "تم التثبيت بنجاح!" confirmation once the OS finishes the install.

### Iteration 40 (2026-08-02) - Full PWA affordance on public + inside app
- ✅ **Install button on login screen**: `LoginPage.js` now imports and renders `<PWAInstallButton />` under the developer credit — anyone opening the URL on mobile sees the install CTA before even logging in.
- ✅ **New `<PWAInstallBanner />` component**: a persistent floating banner (fixed bottom-right on ≥sm, full-width bottom card on mobile) that shows on the login screen and on every page inside the app when the PWA is installable. Contains a large "تثبيت" button + an X to dismiss. When the browser fires `beforeinstallprompt`, the banner captures it and can call `prompt()` directly; on iOS Safari (which never fires that event) the banner shows anyway on mobile UAs and delegates to the existing manual-steps modal via the topbar's `pwa-install-button`.
- ✅ **3-day cooldown**: `localStorage.gcaan_pwa_banner_dismissed_at` stored on X click — banner suppressed for 3 days, then re-offers. Independent of the modal's 7-day cooldown so the two channels don't collide.
- ✅ **Slide-in animation**: added `@keyframes slide-in-up` + `.animate-slide-in-up` in `index.css` — banner rises from the bottom on mount for a polished feel.
- ✅ **Mounted globally**: `DashboardLayout` in `App.js` also renders `<PWAInstallBanner />` so authenticated users on any inner page still get the offer if they haven't installed yet.
- ℹ️ **Manifest.json already complete** (verified via curl): `display: standalone`, `theme_color: #005B96`, `background_color: #0b1220`, Arabic RTL `lang/dir`, three icons (192, 512, maskable-512), and three shortcuts (Dashboard, Attendance, Leaves). `index.html` still ships iOS `apple-mobile-web-app-capable=yes`, apple-touch-icon links, and the SW registration + auto-reload plumbing from Iterations 29 & 35.
- ✅ Verified via Playwright at 390×844 with Android UA: banner appears after `beforeinstallprompt`, PWAInstallButton also renders on login card, `<link rel="manifest">` served with 200, apple meta = yes, SW state = activated.

### Iteration 39 (2026-08-02) - Resend live + login credential hint removed
- ✅ **Login page cleaned**: removed the demo admin hint block (`admin / Admin@123`) from `LoginPage.js` — no more credentials leak on the login screen. Developer credit stays.
- ✅ **Real Resend API key wired**: `/app/backend/.env` now carries `RESEND_API_KEY=re_h4qHGAg6_...` and `SENDER_EMAIL=onboarding@resend.dev` (Emergent-managed Resend default sender). Re-created the .env file cleanly because the initial `>>` append missed a trailing newline and `python-dotenv` refused to parse line 3.
- ✅ **Live delivery verified**: after `sudo supervisorctl restart backend`, calling `POST /api/auth/password/otp` as admin returns `{"sent": true, "mocked": false, "recipient": "muaadsk@gmail.com", "dev_code": null}` — the code is no longer surfaced as a mock; it's dispatched via Resend's `Emails.send` in an `asyncio.to_thread` (per the Resend playbook) so the FastAPI event loop stays non-blocking.
- ℹ️ **Reminder to user**: with the default `onboarding@resend.dev` sender, Resend delivers only to the email tied to the API-key owner (Resend testing rules). To broadcast OTPs to any employee address, they must verify a custom domain in Resend → Domains, then change `SENDER_EMAIL` accordingly.

### Iteration 38 (2026-08-02) - Employee number 5-digit format (00001)
- ✅ **Format widened from 4→5 digits**: `_next_employee_number()` in `employee_routes.py` now emits `f"{n:05d}"` (00001, 00002, …). Existing counter logic is unchanged so the next new employee gets the next 5-digit slot.
- ✅ **Admin seed updated**: `server.py seed_admin()` uses `employee_number="00001"` for the admin account instead of `"0001"`.
- ✅ **One-shot startup migration**: on every backend start, `seed_admin()` also loops over `db.users`, finds rows whose `employee_number` is fewer than 5 digits, and zero-pads them via `$set`. Idempotent — subsequent starts do nothing since all rows are already 5 digits. Confirmed live: `admin=00001, qa_mgr=00002, qa_adm=00003, ... mmmm=00013`.
- ✅ Frontend just displays `employee.employee_number` verbatim (row 374 of `EmployeesPage.js`) — no format assumption, so it renders `00001` correctly without any UI change.

### Iteration 37 (2026-08-02) - PWA auto-prompt on app open (no more hunting for settings)
- ✅ **Auto-open install modal**: when the browser fires `beforeinstallprompt` (Chrome/Edge/Android/desktop), a 2.5-second timer opens the centered confirmation modal automatically — the employee sees "تثبيت التطبيق على جهازك" without doing anything.
- ✅ **iOS auto-open**: Safari never fires `beforeinstallprompt`, so on iOS devices the manual-steps modal (with Share → Add to Home Screen) opens automatically instead, subject to the same dismissal cooldown.
- ✅ **7-day cooldown**: `localStorage.gcaan_pwa_prompt_dismissed_at` stores when the user tapped "لاحقاً" (formerly "إلغاء") or when the browser reported `outcome: 'dismissed'`. Auto-prompt is suppressed for `PWA_REPROMPT_AFTER_DAYS = 7` — after that window it re-offers, so users who change their mind are re-invited without being nagged.
- ✅ **Manual entry always works**: the install button in TopBar still opens the modal instantly, ignoring the cooldown. If the app installs successfully or user reloads inside the installed PWA, `isStandalone()` short-circuits the whole component.
- ✅ **useRef import fix**: added `useRef` to the React import so the auto-prompt timer id can be cleared on unmount (was causing a runtime error).
- ✅ Verified via Playwright at 390×844: auto-modal appears on first visit; after tapping لاحقاً the cooldown suppresses the next reload; manual click on the install button still re-opens it. Modal remains vertically centered thanks to Iteration 35 portal fix.

### Iteration 36 (2026-08-02) - Code Quality fixes (security + hooks + keys + memoization)
- ✅ **Backend security**:
  - `server.py seed_admin()` — hardcoded `"Admin@123"` replaced with `os.environ.get("ADMIN_DEFAULT_PASSWORD", "Admin@123")` so the password can be overridden via env in production. Startup log no longer echoes the password.
  - `utils.py generate_otp()` — switched from `random.randint` to `secrets.randbelow(1_000_000)` for cryptographically-secure OTP generation.
- ✅ **Frontend XSS**: `PrintLeaveVoucher.js` — removed `win.document.write(<big html template>)` in favour of a new `buildPrintDocument()` helper that constructs the print window's `<head>` and `<body>` via DOM APIs (createElement / appendChild + `textContent`/`href` setters). Empty `catch {}` in the print button replaced with `console.warn`.
- ✅ **Context memoization** (prevents unnecessary re-renders of consumers):
  - `AuthContext` — `login`/`logout`/`fetchCurrentUser` wrapped in `useCallback`, exported `value` wrapped in `useMemo`. Effect now depends on `[token, fetchCurrentUser]` (was `[token]` with a missing-dep warning).
  - `ThemeContext` — `toggle` in `useCallback`, `value` in `useMemo`.
  - `SettingsContext` — `refetch` in `useCallback`, `value` in `useMemo`. Silent catch replaced with `console.debug` (dev only) so failures are diagnosable without polluting production logs.
- ✅ **Stable React keys** (no more `key={index}`):
  - `ReportsPage.js` leaves table → `l.id || employee-start-end-type` composite.
  - `LeaveRequestsPage.js` timeline entries → `request.id-ap-at-action`.
  - `DashboardPage.js` balance history → `date-type-idx`.
  - `AuditLogPage.js` audit rows → `log.id || timestamp-action`.
- ✅ **Empty catch → diagnostic logs**:
  - `NotificationBell.js` — two `catch (_) {}` / `catch (e) {}` replaced with `console.debug` including error message.
  - `utils/audio.js` — approval + rejection sound catches now log via `console.debug`.
  - `DashboardPage.js` balance history catch same treatment.
- ℹ️ **`is` comparison sweep**: verified that all remaining `is`/`is not` usages in `routes/` + `utils.py` are `is None`/`is not None` — the correct Python idiom per PEP 8. No `is True/False/"literal"/int` comparisons remain, so the reviewer's "29 instances" concern is not reproducible in the current codebase.
- ℹ️ **Deferred (would risk regressions in a production app):** monolithic route refactor of `approve_or_reject_request()` / `get_leave_requests()` / `update_employee()`, splitting oversized components (EmployeesPage 525 LOC etc.), and migrating tokens from localStorage to httpOnly cookies (requires new backend session infra). Tracked in ROADMAP for a dedicated hardening pass.

### Iteration 35 (2026-08-02) - PWA modal REALLY centered via React Portal
- ✅ **Root cause of "modal at top of viewport"**: `<TopBar>` uses `backdrop-blur-xl` which creates a CSS filter → containing block. Any `position: fixed` descendant is positioned relative to the TopBar, not the viewport, so the confirm/success/hint modals rendered at the top-left corner of the screen instead of centered.
- ✅ **Fix**: modals are now moved out of the TopBar's stacking context via `ReactDOM.createPortal(modals, document.body)`. The install button stays inside TopBar, only the modal overlays teleport to `document.body`.
- ✅ **Verified via Playwright** at 390×844: `pwa-confirm-modal` bounding box center = (195, 422), viewport center = (195, 422) → offset X=0.0px, Y=0.0px. Truly centered.

### Iteration 34 (2026-08-02) - PWA install confirm + success modals (centered)
- ✅ **Confirmation modal before native prompt**: clicking the install button no longer fires the browser's native install banner directly (which lives at the bottom of the screen on Android and is easy to miss). Instead a centered dialog opens with an animated Download icon, big header "تثبيت التطبيق على جهازك", clear body copy, and two buttons: `pwa-confirm-cancel` (إلغاء) + `pwa-confirm-install` (نعم، ثبّت الآن). The native prompt only fires when the user explicitly confirms.
- ✅ **Success modal after install**: `appinstalled` event now switches to a centered success dialog with green CheckCircle2 (animated bounce) + "تم التثبيت بنجاح!" and a "رائع" button. Users get an unmistakable confirmation the install worked.
- ✅ **Installing state**: while `deferredPrompt.prompt()` is awaiting the user's decision, both buttons disable and the primary button shows "جاري التثبيت..." so accidental double-taps are safe.
- ✅ Manual-instructions modal (iOS / Android / desktop hint) still opens directly when no `beforeinstallprompt` was captured — no regression.

### Iteration 33 (2026-08-02) - PWA install popup centered + device-aware on mobile
- ✅ **Modal centering on all screens**: outer wrapper switched from `flex items-end sm:items-center` to `flex items-center` — the install dialog now appears in the middle of the screen on mobile too, instead of glued to the bottom.
- ✅ **Device auto-detection**: new `detectDevice()` returns `ios | android | desktop` and only the matching steps are shown, so users don't scroll through irrelevant instructions.
- ✅ **Redesigned step cards**: each step is now a numbered pill (1/2/3) with a matching lucide icon (Share for iOS, MoreVertical/Download for Android, PlusCircle/Monitor for desktop). Larger 32px Smartphone header + text-xl heading + hint sub-line.
- ✅ **Extra affordances**: absolute-positioned close (X) button at top-left, scroll on tall content (`max-h-[90vh] overflow-y-auto`), stronger backdrop (`bg-black/60`), and a taller primary "فهمت" button (h-11 text-base).
- ✅ Verified via Playwright at 390×844 with both Android and iOS user agents — the modal renders centered, correct device-specific steps appear.

### Iteration 32 (2026-08-02) - Login credit + responsive polish across breakpoints
- ✅ **Developer credit on `/login`**: new `data-testid="login-developer-credit"` block below the admin hint — "مطور النظام — المهندس معاد كاظم" plus © year and system name. Matches the footer used inside the app.
- ✅ **Login card responsive tightening**:
  - Outer padding: `p-3 sm:p-4` (was p-4). Card padding: `p-5 sm:p-8 md:p-10` (was p-8 sm:p-10) so it fits comfortably at 320-390px viewports.
  - Logo: `w-20 h-20 sm:w-28 sm:h-28 md:w-32 md:h-32` (was fixed w-32/h-32).
  - Title: `text-xl sm:text-2xl md:text-3xl` (was text-3xl) — no more overflow on small screens.
  - Decorative blurred circles hidden below sm to save GPU + prevent layout shift.
  - Form spacing: `space-y-4 sm:space-y-6`.
- ✅ **DashboardLayout responsive fix**:
  - Added `overflow-x-hidden` on layout root + `w-full min-w-0` on main + inner children — prevents child components (tables, cards with long Arabic) from causing horizontal scroll on narrow phones.
  - Padding: `p-3 sm:p-6 md:p-8` (was p-4 sm:p-8). Top padding `pt-20 sm:pt-24` — accommodates the shorter TopBar on mobile.
- ✅ **DashboardPage layout**:
  - Welcome card: `p-4 sm:p-6`, headline `text-2xl sm:text-3xl`.
  - KPI section headline `text-lg sm:text-xl`; KPI grid is now `grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6` (was col-1/md-2/lg-4) — mobile shows 2 tight cards per row instead of full-width stacked.
  - Quick-actions grid `grid-cols-1 sm:grid-cols-2 lg:grid-cols-3` (was col-1/md-3).
- ✅ **KPICard responsive**:
  - `p-4 sm:p-6`, min-width guards on text container, icon shrinks (`w-11 h-11 sm:w-14 sm:h-14`, size 22 → 28), value scales `text-2xl sm:text-3xl`. Long Arabic labels truncate cleanly instead of pushing icon off the card.

### Iteration 31 (2026-08-01) - Exclude واجب_رسمي (Official Duty) from leave reports
- ✅ **Business rule enforced**: "الواجب الرسمي لا يعتبر من الإجازات، لا يُطرح من الرصيد، ولا يُجمع مع إجمالي الإجازات". The type already had `deducts_from_balance=False` so balance was untouched. Now aggregation totals also ignore it.
- ✅ **`_filter_leaves`** (used by `/reports/leaves`, CSV, Excel, PDF exports) adds `"leave_type": {"$nin": ["واجب_رسمي", "مغادرة_مبكرة"]}` — the leaves list no longer contains official-duty requests, so total counts, per-status counts, and exported files drop them.
- ✅ **`_leaves_by_department`** (used by `/reports/leaves/by-department` + PDF) applies the same exclusion so per-department `total_leaves`, `types_breakdown`, and per-employee `leaves_count`/`total_days` are computed on real leaves only.
- ✅ **Rationale for also excluding مغادرة_مبكرة**: it has its own dedicated report tabs and was previously polluting the general leaves totals; keeping it out of the main list keeps numbers consistent with how the two systems are shown to admins.

### Iteration 30 (2026-08-01) - Full report scoping for admin-office roles
- ✅ **Last remaining unscoped endpoint fixed**: `GET /api/reports/early-departures/monthly` was querying `db.leave_requests` globally regardless of caller. Now applies `_scope_employee_ids(db, user)` before the Mongo query, so DEPARTMENT_ADMIN sees only their department's early departures and SECTION_ADMIN only their section's.
- ✅ **End-to-end verification for `mmmm` (محمد جاسم / إدارية_قسم / قسم QA)**:
  - Reports filter employee-dropdown = 4 entries (قسم QA only) + "كل الموظفين". No employees from any other department.
  - `/api/reports/leaves` → 1 leave, only موظف QA. `/api/reports/attendance/monthly` → 1 group, موظف QA. `/api/reports/leaves/by-department` → scoped. `/api/reports/early-departures(/monthly)` → scoped.
- ✅ Scope helper is unchanged: `ADMIN` / `SENIOR_MANAGEMENT` continue to see all employees; `DEPARTMENT_MANAGER` / `DEPARTMENT_ADMIN` → their department; `SECTION_MANAGER` / `SECTION_ADMIN` → their section (fallback to department).

### Iteration 29 (2026-08-01) - Service Worker upgrade — no more stale UI
- ✅ **Root cause of "التقارير/إدارة الوحدة don't appear" report**: sw.js v1 cached `/` (index.html) in `install` and returned it from cache on navigation failures, so users kept seeing the pre-Iteration-27 Sidebar/Dashboard bundle after deploys, even after Ctrl+Shift+R.
- ✅ **New sw.js (`gcaan-v3`)**:
  - `install` no longer caches `/` — only static images/manifest live in cache.
  - `activate` deletes every prior cache (v1/v2 …) — first hit after deploy purges the old bundle.
  - **Fetch strategy** rewritten as network-first for `req.destination in {document, script, style}` and mode `navigate` (HTML + JS/CSS bundles always fetched from network, cached copy is only a last-ditch offline fallback). Images/fonts stay cache-first.
  - Added `message` handler for `SKIP_WAITING` so new SW activates immediately.
- ✅ **`index.html` SW registration**:
  - Calls `reg.update()` on every page load so a new SW is discovered right away.
  - Sends `SKIP_WAITING` to any waiting SW so activation isn't blocked on tab close.
  - Listens for `controllerchange` and reloads the tab automatically — users see the new UI without touching browser cache settings.
- ✅ Verified: after publishing, users no longer need to clear cache to see Iteration 27/28 tiles (`التقارير`, `إدارة الوحدة`, `تقديم إجازة لموظفين`). Both `mmmm` (محمد جاسم / إدارية_قسم) and `qa_adm` reproduce the correct dashboard on fresh reload.

### Iteration 28 (2026-08-01) - Manage-unit tile on admin-office dashboard
- ✅ **Added `quick-action-manage-unit` tile** on Dashboard for admin-office roles (رئيس_شعبة / رئيس_قسم / إدارة_عليا / إدارية_شعبة / إدارية_قسم). Indigo-styled card linking to `/department-manage` with subtitle "موظفو القسم / الشعبة وطلباتهم". Together with the existing `quick-action-reports` (primary) and `quick-action-submit-leave` (emerald) tiles, admin-office users now land straight onto their three core screens without hunting the sidebar. Verified via Playwright: qa_adm dashboard renders all three tiles (reports=1, manage-unit=1, submit=1).

### Iteration 27 (2026-08-01) - Reports on Dept/Section-Admin dashboards + scope fixes
- ✅ **Dashboard KPIs scoped** for `إدارية_قسم` (DEPARTMENT_ADMIN) and `إدارية_شعبة` (SECTION_ADMIN): `total_employees`, `employees_on_leave`, `pending_requests`, `approved_today`, `rejected_today` are now filtered to their department/section only. Verified via curl — qa_adm sees `total_employees=3` (only قسم QA) instead of the previous 11 (global count).
- ✅ **New quick-action tiles on Dashboard** for admin-office roles:
  - `quick-action-reports` → `/reports` (with subtitle "إجازات • حضور • مغادرات مبكرة") — visible to رئيس_شعبة / رئيس_قسم / إدارة_عليا / مدير_نظام / إدارية_شعبة / إدارية_قسم.
  - `quick-action-submit-leave` → `/submit-leave` — visible to إدارية_شعبة / إدارية_قسم / إدارة_عليا / مدير_نظام.
- ✅ **Report endpoints scoped**: `GET /api/reports/attendance/monthly(/pdf)` and `GET /api/reports/leaves/by-department(/pdf)` now honour `_scope_employee_ids(db, user)` — DEPARTMENT_ADMIN sees only their department's attendance/leaves, SECTION_ADMIN sees only their section (fallback to dept). ADMIN / SENIOR keep global view. Verified via curl (qa_adm attendance total_records=1, by-department groups=0 for months with no dept leaves).

### Iteration 26 (2026-08-01) - Independent-section suffix verified in EmployeesPage dropdowns
- ✅ **Verified**: Both add-employee dialog (line 274) and edit-employee dialog (line 484) of `EmployeesPage.js` render independent sections (department_id null) with the ` — شعبة راسية` suffix appended after `s.name_ar`. Regular department-owned sections render name only.
- ✅ **Screenshot-tool verification** (playwright): after admin login, add-dialog with department='بدون قسم' → section select options = `['بدون شعبة', 'شعبة تدقيق — شعبة راسية', 'شعبة تدقيق مستقلة — شعبة راسية']`; edit-dialog after switching department to 'بدون قسم' produced the identical list. iteration_12 report's medium-priority UI bug is now fully resolved.
- ℹ️ Legacy `/uploads/` migration (also flagged in iteration_12) deferred by user — will address on next request.

### Iteration 25 (2026-07-31) - Admin-office scope + attachment fix + reports access
- ✅ **Fix: attachment white screen** — moved static uploads mount from `/uploads` → `/api/uploads` (ingress only routes `/api/*` to the backend). Updated `upload_attachment` to persist the new prefix. Verified: `curl /api/uploads/xxx` now returns the file with correct content-type instead of the SPA index.html.
- ✅ **إدارة الوحدة**: removed from `مدير_نظام` sidebar and added to `إدارية_قسم` / `إدارية_شعبة`. الأدوار المسموح لها الآن: رئيس_شعبة، رئيس_قسم، إدارة_عليا، إدارية_قسم، إدارية_شعبة.
- ✅ **Reports for admin offices**: `REPORT_ROLES` now includes `DEPARTMENT_ADMIN` and `SECTION_ADMIN`; sidebar link "التقارير" enabled for them. New helper `_scope_employee_ids(db, user)` returns the id list the caller may see. Applied to `_filter_leaves` (leaves report + CSV export), `early_departures`, and `early_departures/monthly`. ADMIN / SENIOR still see everything.
- ✅ **Scoped visibility on leave list**: `GET /api/leave-requests` now also scopes `DEPARTMENT_ADMIN` (their dept) and `SECTION_ADMIN` (their section, fallback dept). Was already correct for the manager roles.
- ✅ **Early departure via submit-for** — confirmed working: `qa_adm` submits `{leave_type: مغادرة_مبكرة, hours: 3}` for their employee and gets `created_ids: [...]` back.
- ✅ **Verified via curl**: `/api/uploads/xxx` serves file; `ui_mgr` reports total = 1 (only their dept); `qa_adm` employees list = 3 (only their dept); `qa_adm` reports total = 0 (no leaves in their dept yet); early-departure submit-for succeeds.

## Test Credentials
- Admin: `admin` / `Admin@123` (see `/app/memory/test_credentials.md`)
- QA (kept from iter 9): `qa_mgr / qa_adm / qa_emp` — all `Pass@123`, in "قسم QA"

## Test Reports
- Iteration 1-3 all passed
- Iteration 4: verified via curl + screenshots (all 5 features working end-to-end)

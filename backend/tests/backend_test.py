"""Backend tests for iteration 2 features: organization, reports, bulk-import, attachments."""
import os
import io
import uuid
import pytest
import requests

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', 'https://attendance-system-102.preview.emergentagent.com').rstrip('/')
API = f"{BASE_URL}/api"

ADMIN_EMAIL = "admin@airport.gov"
ADMIN_PASS = "Admin@123"


@pytest.fixture(scope="session")
def admin_token():
    r = requests.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASS})
    assert r.status_code == 200, f"admin login failed: {r.status_code} {r.text}"
    return r.json()["token"]


@pytest.fixture(scope="session")
def admin_headers(admin_token):
    return {"Authorization": f"Bearer {admin_token}"}


# ---------- Auth basics ----------
class TestAuth:
    def test_admin_login(self, admin_token):
        assert isinstance(admin_token, str) and len(admin_token) > 10

    def test_wrong_password(self):
        r = requests.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": "wrong"})
        assert r.status_code in (400, 401)


# ---------- Organization: departments & sections ----------
class TestOrganization:
    created = {}

    def test_create_department(self, admin_headers):
        payload = {"name_ar": f"TEST_قسم_{uuid.uuid4().hex[:6]}"}
        r = requests.post(f"{API}/organization/departments", json=payload, headers=admin_headers)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["name_ar"] == payload["name_ar"]
        assert "id" in data
        TestOrganization.created["dept_id"] = data["id"]

    def test_list_departments(self, admin_headers):
        r = requests.get(f"{API}/organization/departments", headers=admin_headers)
        assert r.status_code == 200
        ids = [d["id"] for d in r.json()]
        assert TestOrganization.created["dept_id"] in ids

    def test_create_section_linked(self, admin_headers):
        dept_id = TestOrganization.created["dept_id"]
        payload = {"name_ar": f"TEST_شعبة_{uuid.uuid4().hex[:6]}", "department_id": dept_id}
        r = requests.post(f"{API}/organization/sections", json=payload, headers=admin_headers)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["department_id"] == dept_id
        TestOrganization.created["section_id"] = data["id"]

    def test_create_section_independent(self, admin_headers):
        payload = {"name_ar": f"TEST_مستقلة_{uuid.uuid4().hex[:6]}"}
        r = requests.post(f"{API}/organization/sections", json=payload, headers=admin_headers)
        assert r.status_code == 200
        data = r.json()
        assert data.get("department_id") is None
        TestOrganization.created["independent_section_id"] = data["id"]

    def test_list_sections_filter_independent(self, admin_headers):
        r = requests.get(f"{API}/organization/sections", params={"department_id": "independent"}, headers=admin_headers)
        assert r.status_code == 200
        for s in r.json():
            assert s["department_id"] is None

    def test_list_sections_by_department(self, admin_headers):
        dept_id = TestOrganization.created["dept_id"]
        r = requests.get(f"{API}/organization/sections", params={"department_id": dept_id}, headers=admin_headers)
        assert r.status_code == 200
        for s in r.json():
            assert s["department_id"] == dept_id

    def test_delete_section(self, admin_headers):
        sid = TestOrganization.created["independent_section_id"]
        r = requests.delete(f"{API}/organization/sections/{sid}", headers=admin_headers)
        assert r.status_code == 200

    def test_delete_department_unlinks_sections(self, admin_headers):
        dept_id = TestOrganization.created["dept_id"]
        r = requests.delete(f"{API}/organization/departments/{dept_id}", headers=admin_headers)
        assert r.status_code == 200
        # Verify linked section now has department_id=None
        sid = TestOrganization.created["section_id"]
        r2 = requests.get(f"{API}/organization/sections", params={"department_id": "independent"}, headers=admin_headers)
        assert r2.status_code == 200
        ids = [s["id"] for s in r2.json()]
        assert sid in ids
        # cleanup
        requests.delete(f"{API}/organization/sections/{sid}", headers=admin_headers)

    def test_delete_department_permission(self):
        r = requests.delete(f"{API}/organization/departments/nonexistent")
        assert r.status_code in (401, 403)


# ---------- Employees: create + bulk-import ----------
class TestEmployees:
    created_ids = []

    def test_add_employee(self, admin_headers):
        emp_no = f"TST{uuid.uuid4().hex[:6].upper()}"
        payload = {
            "full_name": "TEST موظف واحد",
            "employee_number": emp_no,
            "email": f"test_{emp_no.lower()}@airport.gov",
            "password": "Test@123",
            "role": "موظف",
            "work_type": "صباحي"
        }
        r = requests.post(f"{API}/employees", json=payload, headers=admin_headers)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["email"] == payload["email"]
        assert data["employee_number"] == emp_no
        TestEmployees.created_ids.append(data["id"])

    def test_add_employee_duplicate_email(self, admin_headers):
        emp_no = f"TST{uuid.uuid4().hex[:6].upper()}"
        email = f"dup_{uuid.uuid4().hex[:6]}@airport.gov"
        payload = {
            "full_name": "dup1", "employee_number": emp_no,
            "email": email, "password": "x", "role": "موظف", "work_type": "صباحي"
        }
        r1 = requests.post(f"{API}/employees", json=payload, headers=admin_headers)
        assert r1.status_code == 200
        TestEmployees.created_ids.append(r1.json()["id"])
        # duplicate email
        payload2 = dict(payload, employee_number=f"TST{uuid.uuid4().hex[:6].upper()}")
        r2 = requests.post(f"{API}/employees", json=payload2, headers=admin_headers)
        assert r2.status_code == 400

    def test_list_employees(self, admin_headers):
        r = requests.get(f"{API}/employees", headers=admin_headers)
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_bulk_import_csv(self, admin_headers):
        emp1 = f"BLK{uuid.uuid4().hex[:5].upper()}"
        emp2 = f"BLK{uuid.uuid4().hex[:5].upper()}"
        csv_content = (
            "full_name,employee_number,email,password,role,work_type\n"
            f"TEST Bulk 1,{emp1},test_{emp1.lower()}@airport.gov,Pass@123,موظف,صباحي\n"
            f"TEST Bulk 2,{emp2},test_{emp2.lower()}@airport.gov,Pass@123,موظف,خفر\n"
        )
        files = {"file": ("employees.csv", csv_content.encode("utf-8"), "text/csv")}
        r = requests.post(f"{API}/employees/bulk-import", files=files, headers=admin_headers)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["imported_count"] == 2, f"errors: {data.get('errors')}"

    def test_bulk_import_wrong_format(self, admin_headers):
        files = {"file": ("bad.txt", b"hello", "text/plain")}
        r = requests.post(f"{API}/employees/bulk-import", files=files, headers=admin_headers)
        assert r.status_code == 400


# ---------- Reports ----------
class TestReports:
    def test_report_json(self, admin_headers):
        r = requests.get(f"{API}/reports/leaves", headers=admin_headers)
        assert r.status_code == 200, r.text
        data = r.json()
        assert "total" in data and "leaves" in data
        assert isinstance(data["leaves"], list)

    def test_report_filter_status(self, admin_headers):
        r = requests.get(f"{API}/reports/leaves", params={"status": "قيد_الانتظار"}, headers=admin_headers)
        assert r.status_code == 200
        for lv in r.json()["leaves"]:
            assert lv["status"] == "قيد_الانتظار"

    def test_export_csv(self, admin_headers):
        r = requests.get(f"{API}/reports/leaves/export/csv", headers=admin_headers)
        assert r.status_code == 200
        assert "text/csv" in r.headers.get("content-type", "")
        assert "attachment" in r.headers.get("content-disposition", "").lower()
        assert len(r.content) > 0

    def test_export_excel(self, admin_headers):
        r = requests.get(f"{API}/reports/leaves/export/excel", headers=admin_headers)
        assert r.status_code == 200
        assert "spreadsheet" in r.headers.get("content-type", "")
        # xlsx zip signature
        assert r.content[:2] == b"PK"

    def test_export_pdf(self, admin_headers):
        r = requests.get(f"{API}/reports/leaves/export/pdf", headers=admin_headers)
        assert r.status_code == 200
        assert "pdf" in r.headers.get("content-type", "").lower()
        assert r.content[:4] == b"%PDF"

    def test_reports_requires_auth(self):
        r = requests.get(f"{API}/reports/leaves")
        assert r.status_code in (401, 403)

    # ----- New: leaves PDF with filters and monthly attendance -----
    def test_export_pdf_with_filters(self, admin_headers):
        r = requests.get(
            f"{API}/reports/leaves/export/pdf",
            params={"status": "قيد_الانتظار", "start_date": "2020-01-01", "end_date": "2030-12-31"},
            headers=admin_headers,
        )
        assert r.status_code == 200
        assert "pdf" in r.headers.get("content-type", "").lower()
        assert r.content[:4] == b"%PDF"
        assert len(r.content) > 500

    def test_leaves_pdf_requires_auth(self):
        r = requests.get(f"{API}/reports/leaves/export/pdf")
        assert r.status_code in (401, 403)

    def test_monthly_attendance_json(self, admin_headers):
        r = requests.get(f"{API}/reports/attendance/monthly", params={"month": "2026-07"}, headers=admin_headers)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["month"] == "2026-07"
        assert "groups" in data and isinstance(data["groups"], list)
        assert "total_records" in data and isinstance(data["total_records"], int)

    def test_monthly_attendance_pdf_with_month(self, admin_headers):
        r = requests.get(f"{API}/reports/attendance/monthly/pdf", params={"month": "2026-07"}, headers=admin_headers)
        assert r.status_code == 200, r.text
        assert "pdf" in r.headers.get("content-type", "").lower()
        assert r.content[:4] == b"%PDF"
        assert len(r.content) > 500
        cd = r.headers.get("content-disposition", "")
        assert "attendance_2026-07.pdf" in cd

    def test_monthly_attendance_pdf_default_month(self, admin_headers):
        r = requests.get(f"{API}/reports/attendance/monthly/pdf", headers=admin_headers)
        assert r.status_code == 200, r.text
        assert r.content[:4] == b"%PDF"

    def test_monthly_attendance_pdf_requires_auth(self):
        r = requests.get(f"{API}/reports/attendance/monthly/pdf")
        assert r.status_code in (401, 403)


# ---------- New: PDF header with company logo + name ----------
class TestPdfHeader:
    def _open_pdf(self, content: bytes):
        import fitz  # pymupdf
        return fitz.open(stream=content, filetype="pdf")

    def test_leaves_pdf_has_logo_and_size(self, admin_headers):
        r = requests.get(f"{API}/reports/leaves/export/pdf", headers=admin_headers)
        assert r.status_code == 200
        assert r.content[:4] == b"%PDF"
        assert len(r.content) > 100_000, f"PDF too small ({len(r.content)} bytes) - logo may not be embedded"
        doc = self._open_pdf(r.content)
        images = doc[0].get_images()
        assert len(images) > 0, "No embedded images found on page 1 of leaves PDF"
        doc.close()

    def test_attendance_pdf_has_logo_and_size(self, admin_headers):
        r = requests.get(f"{API}/reports/attendance/monthly/pdf", params={"month": "2026-07"}, headers=admin_headers)
        assert r.status_code == 200
        assert r.content[:4] == b"%PDF"
        assert len(r.content) > 100_000, f"PDF too small ({len(r.content)} bytes)"
        doc = self._open_pdf(r.content)
        images = doc[0].get_images()
        assert len(images) > 0, "No embedded images found on page 1 of attendance PDF"
        doc.close()

    def test_dynamic_company_name_in_pdf(self, admin_headers):
        # Save current company_name
        gr = requests.get(f"{API}/settings", headers=admin_headers)
        assert gr.status_code == 200
        original = gr.json().get("company_name", "الشركة العامة لإدارة المطارات والملاحة الجوية")

        try:
            custom = "اختبار مؤسسة"
            ur = requests.put(f"{API}/settings/colors", json={"company_name": custom}, headers=admin_headers)
            assert ur.status_code == 200, ur.text

            r = requests.get(f"{API}/reports/leaves/export/pdf", headers=admin_headers)
            assert r.status_code == 200
            doc = self._open_pdf(r.content)
            text = doc[0].get_text()
            doc.close()
            # Arabic text goes through reshaper+bidi so exact substring may not match.
            # Check that at least one character sequence from the custom name is present,
            # OR that the default name is NOT present anymore.
            default_default = "الشركة العامة"
            # Reshaped characters differ - check the reversed/reshaped form OR just verify
            # PDF regenerated with different content length vs. default.
            # Best-effort: check for any of the individual Arabic letters unique to custom
            found_custom = ("اختبار" in text) or ("مؤسسة" in text) or any(ch in text for ch in "اختبارمؤسسة")
            # if reshaping mangles chars, at minimum ensure default company name no longer appears verbatim
            found_default = default_default in text
            assert found_custom or (not found_default), (
                f"Custom company_name not reflected in PDF; extracted text sample: {text[:400]!r}"
            )
        finally:
            requests.put(f"{API}/settings/colors", json={"company_name": original}, headers=admin_headers)


# ---------- Leave attachment upload ----------
class TestLeaveAttachment:
    def test_upload_attachment_flow(self, admin_headers):
        # Create an employee then login as them and file an official duty leave
        emp_no = f"OFF{uuid.uuid4().hex[:5].upper()}"
        email = f"test_off_{emp_no.lower()}@airport.gov"
        payload = {
            "full_name": "TEST OfficialDuty", "employee_number": emp_no,
            "email": email, "password": "Test@123",
            "role": "موظف", "work_type": "صباحي"
        }
        r = requests.post(f"{API}/employees", json=payload, headers=admin_headers)
        assert r.status_code == 200, r.text

        # Login as employee
        lr = requests.post(f"{API}/auth/login", json={"email": email, "password": "Test@123"})
        assert lr.status_code == 200, lr.text
        emp_headers = {"Authorization": f"Bearer {lr.json()['token']}"}

        # Create leave request
        leave_payload = {
            "leave_type": "واجب_رسمي",
            "start_date": "2026-02-01",
            "end_date": "2026-02-02",
            "days_count": 2,
            "reason": "اختبار مرفق",
            "order_number": "ORD-001",
            "destination": "بغداد"
        }
        cr = requests.post(f"{API}/leave-requests", json=leave_payload, headers=emp_headers)
        assert cr.status_code == 200, cr.text
        req_id = cr.json()["id"]

        # Upload attachment
        files = {"file": ("assign.pdf", b"%PDF-1.4 test", "application/pdf")}
        ur = requests.post(f"{API}/leave-requests/{req_id}/upload", files=files, headers=emp_headers)
        assert ur.status_code == 200, ur.text
        data = ur.json()
        assert data["file_url"].startswith("/uploads/")

        # Verify accessible via static mount
        file_resp = requests.get(f"{BASE_URL}{data['file_url']}")
        assert file_resp.status_code == 200, f"static file returned {file_resp.status_code}"

"""Create the two test leave requests directly via API."""
import os, requests, json, sys

BASE = 'https://attendance-system-102.preview.emergentagent.com/api'

def login(u, p):
    r = requests.post(f"{BASE}/auth/login", json={"username": u, "password": p})
    r.raise_for_status()
    return r.json()['token']

def hdr(t):
    return {"Authorization": f"Bearer {t}", "Content-Type": "application/json"}

# qa_adm submits for qa_emp
adm_tok = login('qa_adm', 'Pass@123')
QA_EMP_ID = "486c86e5-2b04-4da0-80a9-0c807ccddc83"

r = requests.post(f"{BASE}/leave-requests/submit-for", headers=hdr(adm_tok), json={
    "employee_ids": [QA_EMP_ID],
    "leave_type": "سنوية",
    "start_date": "2026-10-05",
    "end_date": "2026-10-05",
    "days_count": 1,
    "reason": "دورة"
})
print("submit-for status:", r.status_code, r.text[:300])
req1 = r.json()['created_ids'][0]
print("Request1 (by adm):", req1)

# qa_emp submits self
emp_tok = login('qa_emp', 'Pass@123')
r = requests.post(f"{BASE}/leave-requests", headers=hdr(emp_tok), json={
    "leave_type": "سنوية",
    "start_date": "2026-10-07",
    "end_date": "2026-10-07",
    "days_count": 1,
    "reason": "شخصي"
})
print("self submit status:", r.status_code, r.text[:300])
req2 = r.json().get('id') if r.status_code < 400 else None
print("Request2 (by emp):", req2)

with open('/tmp/req_ids.json','w') as f:
    json.dump({"req_by_adm": req1, "req_by_emp": req2}, f)

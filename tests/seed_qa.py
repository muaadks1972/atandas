"""Seed QA dept + users for Timeline E2E test."""
import os, sys, requests, json

BASE = os.environ.get('REACT_APP_BACKEND_URL', 'https://attendance-system-102.preview.emergentagent.com').rstrip('/')
API = BASE + '/api'

def login(u, p):
    r = requests.post(f"{API}/auth/login", json={"username": u, "password": p})
    r.raise_for_status()
    return r.json()['token']

def hdr(t):
    return {"Authorization": f"Bearer {t}", "Content-Type": "application/json"}

def main():
    admin_tok = login('admin', 'Admin@123')
    print("Admin login OK")

    # Check existing dept
    deps = requests.get(f"{API}/organization/departments", headers=hdr(admin_tok)).json()
    dept = next((d for d in deps if d['name_ar'] == 'قسم QA'), None)
    if not dept:
        r = requests.post(f"{API}/organization/departments", json={"name_ar": "قسم QA"}, headers=hdr(admin_tok))
        r.raise_for_status()
        dept = r.json()
        print("Created dept", dept['id'])
    else:
        print("Dept exists", dept['id'])

    # get users
    users = requests.get(f"{API}/employees", headers=hdr(admin_tok)).json()

    def get_or_create(username, full_name, role, initial=0, direct_manager_id=None):
        u = next((x for x in users if x['username'] == username), None)
        if u:
            print("Exists:", username, u['id'])
            return u
        payload = {
            "full_name": full_name,
            "username": username,
            "password": "Pass@123",
            "role": role,
            "department_id": dept['id'],
            "work_type": "صباحي",
            "initial_annual_balance": initial,
        }
        if direct_manager_id:
            payload['direct_manager_id'] = direct_manager_id
        r = requests.post(f"{API}/employees", json=payload, headers=hdr(admin_tok))
        if r.status_code >= 400:
            print("ERROR create", username, r.status_code, r.text)
            r.raise_for_status()
        print("Created:", username, r.json()['id'])
        return r.json()

    qa_mgr = get_or_create('qa_mgr', 'رئيس قسم QA', 'رئيس_قسم')
    qa_adm = get_or_create('qa_adm', 'إدارية قسم QA', 'إدارية_قسم')
    qa_emp = get_or_create('qa_emp', 'موظف QA', 'موظف', initial=30, direct_manager_id=qa_mgr['id'])
    print(json.dumps({"dept": dept['id'], "qa_mgr": qa_mgr['id'], "qa_adm": qa_adm['id'], "qa_emp": qa_emp['id']}))

if __name__ == '__main__':
    main()

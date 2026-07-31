import React, { useEffect, useState } from 'react';
import api from '../api/axios';
import { toast } from 'sonner';
import { Users, UserPlus, Upload, Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const EmployeesPage = () => {
  const [employees, setEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [sections, setSections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [showImportDialog, setShowImportDialog] = useState(false);
  const [csvFile, setCsvFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const [newEmployee, setNewEmployee] = useState({
    full_name: '', username: '', email: '', password: '',
    role: 'موظف', work_type: 'صباحي',
    department_id: '', section_id: '', direct_manager_id: '',
    initial_annual_balance: 0
  });

  useEffect(() => { fetchAll(); }, []);

  const fetchAll = async () => {
    try {
      const [empRes, deptRes, secRes] = await Promise.all([
        api.get('/employees'),
        api.get('/organization/departments').catch(() => ({ data: [] })),
        api.get('/organization/sections').catch(() => ({ data: [] }))
      ]);
      setEmployees(empRes.data);
      setDepartments(deptRes.data);
      setSections(secRes.data);
    } catch (error) {
      toast.error('فشل تحميل البيانات');
    } finally {
      setLoading(false);
    }
  };

  const handleAddEmployee = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = { ...newEmployee };
      if (!payload.department_id) delete payload.department_id;
      if (!payload.section_id) delete payload.section_id;
      if (!payload.direct_manager_id) delete payload.direct_manager_id;
      if (!payload.email) delete payload.email;

      await api.post('/employees', payload);
      toast.success('تمت إضافة الموظف بنجاح');
      setShowAddDialog(false);
      setNewEmployee({
        full_name: '', username: '', email: '', password: '',
        role: 'موظف', work_type: 'صباحي',
        department_id: '', section_id: '', direct_manager_id: '',
        initial_annual_balance: 0
      });
      fetchAll();
    } catch (error) {
      toast.error(error.response?.data?.detail || 'فشل إضافة الموظف');
    } finally {
      setSubmitting(false);
    }
  };

  const handleImport = async (e) => {
    e.preventDefault();
    if (!csvFile) { toast.error('يرجى اختيار ملف'); return; }
    setSubmitting(true);
    const formData = new FormData();
    formData.append('file', csvFile);
    try {
      const res = await api.post('/employees/bulk-import', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      toast.success(res.data.message);
      if (res.data.errors?.length > 0) toast.warning(`تحذيرات: ${res.data.errors.length}`);
      setShowImportDialog(false);
      setCsvFile(null);
      fetchAll();
    } catch (error) {
      toast.error(error.response?.data?.detail || 'فشل الاستيراد');
    } finally {
      setSubmitting(false);
    }
  };

  const downloadTemplate = () => {
    const csv = '\ufefffull_name,username,email,password,role,work_type\nأحمد محمد,ahmed,ahmed@airport.gov,Pass@123,موظف,صباحي';
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'employees_template.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const filteredSections = newEmployee.department_id
    ? sections.filter(s => s.department_id === newEmployee.department_id)
    : sections.filter(s => !s.department_id);

  if (loading) {
    return <div className="flex items-center justify-center h-full"><div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div></div>;
  }

  return (
    <div className="space-y-6" data-testid="employees-page">
      <div className="glass-card p-6">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div>
            <h1 className="text-3xl font-bold text-slate-900 font-heading mb-2">إدارة الموظفين</h1>
            <p className="text-slate-600">عرض وإدارة بيانات الموظفين ({employees.length})</p>
          </div>
          <div className="flex gap-2 flex-wrap">
            <Dialog open={showAddDialog} onOpenChange={setShowAddDialog}>
              <DialogTrigger asChild>
                <Button className="bg-primary hover:bg-primary-hover" data-testid="add-employee-button">
                  <UserPlus className="ms-2" size={18} /> إضافة موظف
                </Button>
              </DialogTrigger>
              <DialogContent className="glass-card-dense max-w-2xl max-h-[90vh] overflow-y-auto" data-testid="add-employee-dialog">
                <DialogHeader>
                  <DialogTitle className="font-heading text-2xl">إضافة موظف جديد</DialogTitle>
                  <DialogDescription>أدخل بيانات الموظف الجديد</DialogDescription>
                </DialogHeader>
                <form onSubmit={handleAddEmployee} className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <Label className="font-semibold mb-2 block">الاسم الكامل *</Label>
                      <Input value={newEmployee.full_name} onChange={(e) => setNewEmployee({ ...newEmployee, full_name: e.target.value })} required data-testid="employee-name-input" placeholder="محمد أحمد" />
                    </div>
                    <div>
                      <Label className="font-semibold mb-2 block">الرقم الوظيفي</Label>
                      <Input value="سيُولّد تلقائياً عند الحفظ (0001، 0002 ...)" disabled className="bg-slate-100 text-slate-500 cursor-not-allowed" data-testid="employee-number-readonly" />
                    </div>
                    <div>
                      <Label className="font-semibold mb-2 block">اسم المستخدم *</Label>
                      <Input value={newEmployee.username} onChange={(e) => setNewEmployee({ ...newEmployee, username: e.target.value })} required data-testid="employee-username-input" placeholder="ahmed" autoComplete="off" />
                    </div>
                    <div>
                      <Label className="font-semibold mb-2 block">البريد الإلكتروني (اختياري)</Label>
                      <Input type="email" value={newEmployee.email} onChange={(e) => setNewEmployee({ ...newEmployee, email: e.target.value })} data-testid="employee-email-input" placeholder="user@airport.gov" />
                    </div>
                    <div>
                      <Label className="font-semibold mb-2 block">كلمة المرور *</Label>
                      <Input type="password" value={newEmployee.password} onChange={(e) => setNewEmployee({ ...newEmployee, password: e.target.value })} required minLength={6} data-testid="employee-password-input" />
                    </div>
                    <div>
                      <Label className="font-semibold mb-2 block">الدور *</Label>
                      <Select value={newEmployee.role} onValueChange={(v) => setNewEmployee({ ...newEmployee, role: v })}>
                        <SelectTrigger data-testid="employee-role-select"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="موظف">موظف</SelectItem>
                          <SelectItem value="رئيس_شعبة">رئيس شعبة</SelectItem>
                          <SelectItem value="رئيس_قسم">رئيس قسم</SelectItem>
                          <SelectItem value="إدارة_عليا">إدارة عليا</SelectItem>
                          <SelectItem value="مدير_نظام">مدير نظام</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label className="font-semibold mb-2 block">نوع العمل *</Label>
                      <Select value={newEmployee.work_type} onValueChange={(v) => setNewEmployee({ ...newEmployee, work_type: v })}>
                        <SelectTrigger data-testid="employee-worktype-select"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="صباحي">صباحي</SelectItem>
                          <SelectItem value="خفر">خفر</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label className="font-semibold mb-2 block">القسم (اختياري)</Label>
                      <Select value={newEmployee.department_id || 'none'} onValueChange={(v) => setNewEmployee({ ...newEmployee, department_id: v === 'none' ? '' : v, section_id: '' })}>
                        <SelectTrigger data-testid="employee-department-select"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">بدون قسم</SelectItem>
                          {departments.map(d => <SelectItem key={d.id} value={d.id}>{d.name_ar}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label className="font-semibold mb-2 block">الشعبة (اختياري)</Label>
                      <Select value={newEmployee.section_id || 'none'} onValueChange={(v) => setNewEmployee({ ...newEmployee, section_id: v === 'none' ? '' : v })}>
                        <SelectTrigger data-testid="employee-section-select"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">بدون شعبة</SelectItem>
                          {filteredSections.map(s => <SelectItem key={s.id} value={s.id}>{s.name_ar}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div>
                    <Label className="font-semibold mb-2 block">المسؤول المباشر (اختياري)</Label>
                    <Select value={newEmployee.direct_manager_id || 'none'} onValueChange={(v) => setNewEmployee({ ...newEmployee, direct_manager_id: v === 'none' ? '' : v })}>
                      <SelectTrigger data-testid="employee-manager-select"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">بدون مسؤول مباشر</SelectItem>
                        {employees.filter(e => e.role !== 'موظف').map(e => (
                          <SelectItem key={e.id} value={e.id}>{e.full_name} ({e.role})</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="font-semibold mb-2 block">رصيد الإجازة الابتدائي (بالأيام)</Label>
                    <Input
                      type="number"
                      min={0}
                      value={newEmployee.initial_annual_balance}
                      onChange={(e) => setNewEmployee({ ...newEmployee, initial_annual_balance: parseInt(e.target.value || '0', 10) })}
                      data-testid="employee-initial-balance-input"
                      placeholder="0"
                    />
                    <p className="text-xs text-slate-500 mt-1">يُضاف 3 أيام تلقائياً كل شهر، وتُخصم الإجازات المعتمدة</p>
                  </div>
                  <div className="flex gap-3 justify-end pt-4">
                    <Button type="button" variant="outline" onClick={() => setShowAddDialog(false)}>إلغاء</Button>
                    <Button type="submit" disabled={submitting} className="bg-primary hover:bg-primary-hover" data-testid="submit-add-employee">
                      {submitting ? 'جاري الحفظ...' : 'حفظ'}
                    </Button>
                  </div>
                </form>
              </DialogContent>
            </Dialog>

            <Dialog open={showImportDialog} onOpenChange={setShowImportDialog}>
              <DialogTrigger asChild>
                <Button variant="outline" className="border-primary text-primary hover:bg-primary/10" data-testid="bulk-import-button">
                  <Upload className="ms-2" size={18} /> استيراد جماعي
                </Button>
              </DialogTrigger>
              <DialogContent className="glass-card-dense max-w-lg" data-testid="bulk-import-dialog">
                <DialogHeader>
                  <DialogTitle className="font-heading text-2xl">استيراد جماعي للموظفين</DialogTitle>
                  <DialogDescription>ارفع ملف CSV يحتوي على بيانات الموظفين</DialogDescription>
                </DialogHeader>
                <form onSubmit={handleImport} className="space-y-4">
                  <div className="p-4 bg-blue-50 rounded-2xl border border-blue-200 text-sm text-blue-900">
                    <p className="font-semibold mb-2">الأعمدة المطلوبة:</p>
                    <code className="text-xs">full_name, username, email, password, role, work_type</code>
                    <Button type="button" variant="link" onClick={downloadTemplate} className="px-0 mt-2 text-primary" data-testid="download-template-button">
                      <Download className="ms-1" size={14} /> تحميل قالب CSV
                    </Button>
                  </div>
                  <div>
                    <Label className="font-semibold mb-2 block">ملف CSV</Label>
                    <Input type="file" accept=".csv" onChange={(e) => setCsvFile(e.target.files[0])} required data-testid="csv-file-input" />
                  </div>
                  <div className="flex gap-3 justify-end">
                    <Button type="button" variant="outline" onClick={() => setShowImportDialog(false)}>إلغاء</Button>
                    <Button type="submit" disabled={submitting} className="bg-primary hover:bg-primary-hover" data-testid="submit-import-button">
                      {submitting ? 'جاري الاستيراد...' : 'استيراد'}
                    </Button>
                  </div>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        </div>
      </div>

      <div className="glass-card p-6">
        {employees.length === 0 ? (
          <div className="text-center py-12">
            <Users className="mx-auto mb-4 text-slate-400" size={48} />
            <p className="text-slate-600">لا يوجد موظفون</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-200">
                  <th className="text-right py-3 px-4 font-semibold text-slate-700">الاسم الكامل</th>
                  <th className="text-right py-3 px-4 font-semibold text-slate-700">الرقم الوظيفي</th>
                  <th className="text-right py-3 px-4 font-semibold text-slate-700">اسم المستخدم</th>
                  <th className="text-right py-3 px-4 font-semibold text-slate-700">الدور</th>
                  <th className="text-right py-3 px-4 font-semibold text-slate-700">نوع العمل</th>
                  <th className="text-right py-3 px-4 font-semibold text-slate-700">رصيد الإجازة</th>
                  <th className="text-right py-3 px-4 font-semibold text-slate-700">الحالة</th>
                </tr>
              </thead>
              <tbody>
                {employees.map((employee) => (
                  <tr key={employee.id} className="border-b border-slate-100 hover:bg-white/40 transition-colors" data-testid={`employee-row-${employee.id}`}>
                    <td className="py-3 px-4 font-semibold text-slate-900">{employee.full_name}</td>
                    <td className="py-3 px-4 text-slate-700">{employee.employee_number}</td>
                    <td className="py-3 px-4 text-slate-700">{employee.username}</td>
                    <td className="py-3 px-4">
                      <span className="px-3 py-1 bg-primary/10 text-primary rounded-full text-xs font-semibold">{employee.role}</span>
                    </td>
                    <td className="py-3 px-4 text-slate-700">{employee.work_type}</td>
                    <td className="py-3 px-4">
                      <span className="px-3 py-1 bg-emerald-50 text-emerald-700 rounded-full text-xs font-bold" data-testid={`employee-balance-${employee.id}`}>{employee.leave_balances?.annual ?? 0} يوم</span>
                    </td>
                    <td className="py-3 px-4">
                      <span className={`px-3 py-1 rounded-full text-xs font-semibold ${employee.is_active ? 'bg-success/10 text-success' : 'bg-slate-200 text-slate-600'}`}>
                        {employee.is_active ? 'نشط' : 'غير نشط'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default EmployeesPage;

import React, { useEffect, useState } from 'react';
import api from '../api/axios';
import { toast } from 'sonner';
import { useAuth } from '../contexts/AuthContext';
import { Users, UserPlus, Upload, Download, Pencil, Trash2, KeyRound, ArrowRightLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const EmployeesPage = () => {
  const { user: currentUser } = useAuth();
  const isAdmin = currentUser?.role === 'مدير_نظام';
  const [employees, setEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [sections, setSections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [showImportDialog, setShowImportDialog] = useState(false);
  const [csvFile, setCsvFile] = useState(null);
  const [importPreview, setImportPreview] = useState(null);
  const [committing, setCommitting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState(null);
  const [resetPasswordFor, setResetPasswordFor] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [transferFor, setTransferFor] = useState(null);
  const [transferTarget, setTransferTarget] = useState({ department_id: '', section_id: '' });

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
      const res = await api.post('/employees/import/preview', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setImportPreview(res.data);
      if (res.data.invalid > 0) {
        toast.warning(`تم اكتشاف ${res.data.invalid} صف يحتاج تصحيح`);
      } else {
        toast.success(`${res.data.total} صف جاهز للاستيراد`);
      }
    } catch (error) {
      toast.error(error.response?.data?.detail || 'فشل قراءة الملف');
    } finally {
      setSubmitting(false);
    }
  };

  const commitImport = async () => {
    if (!importPreview) return;
    const validRows = importPreview.rows.filter(r => !r.errors.length);
    if (validRows.length === 0) { toast.error('لا يوجد صفوف صالحة للاستيراد'); return; }
    setCommitting(true);
    try {
      const payload = { rows: validRows.map(r => ({
        full_name: r.full_name,
        employee_number: r.employee_number || null,
        username: r.username,
        password: r.password,
        department_id: r.department_id,
        section_id: r.section_id,
        job_title: r.job_title || null,
        work_type: r.work_type || 'صباحي',
        direct_manager_id: r.direct_manager_id,
        role: r.role || 'موظف',
        phone: r.phone || null,
        email: r.email || null,
        annual_balance: r.annual_balance || 0,
      })) };
      const res = await api.post('/employees/import/commit', payload);
      toast.success(res.data.message);
      setShowImportDialog(false);
      setCsvFile(null);
      setImportPreview(null);
      fetchAll();
    } catch (error) {
      toast.error(error.response?.data?.detail || 'فشل حفظ الاستيراد');
    } finally {
      setCommitting(false);
    }
  };

  const downloadTemplate = async () => {
    try {
      const res = await api.get('/employees/import/template.xlsx', { responseType: 'blob' });
      const url = URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'employees_template.xlsx';
      link.click();
      URL.revokeObjectURL(url);
      toast.success('تم تنزيل قالب Excel');
    } catch (error) {
      toast.error('فشل تنزيل القالب');
    }
  };

  const openEdit = (emp) => {
    setEditingEmployee({
      id: emp.id,
      full_name: emp.full_name || '',
      username: emp.username || '',
      email: emp.email || '',
      phone: emp.phone || '',
      job_title: emp.job_title || '',
      role: emp.role || 'موظف',
      work_type: emp.work_type || 'صباحي',
      department_id: emp.department_id || '',
      section_id: emp.section_id || '',
      direct_manager_id: emp.direct_manager_id || '',
      is_active: emp.is_active !== false,
      employee_number: emp.employee_number || '',
      annual_balance: emp.leave_balances?.annual ?? 0,
    });
  };

  const handleUpdateEmployee = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const { id, employee_number, ...rest } = editingEmployee;
      const payload = { ...rest };
      // Clean empty selects — keep email as empty string to allow clearing
      if (!payload.department_id) payload.department_id = '';
      if (!payload.section_id) payload.section_id = '';
      if (!payload.direct_manager_id) payload.direct_manager_id = '';
      if (payload.annual_balance !== undefined && payload.annual_balance !== null && payload.annual_balance !== '') {
        payload.annual_balance = Number(payload.annual_balance) || 0;
      }
      await api.patch(`/employees/${id}`, payload);
      toast.success('تم تحديث بيانات الموظف');
      setEditingEmployee(null);
      fetchAll();
    } catch (error) {
      toast.error(error.response?.data?.detail || 'فشل التحديث');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (emp) => {
    if (!window.confirm(`هل تريد فعلاً حذف الموظف "${emp.full_name}"؟ لا يمكن التراجع.`)) return;
    try {
      await api.delete(`/employees/${emp.id}`);
      toast.success('تم حذف الموظف');
      fetchAll();
    } catch (error) {
      toast.error(error.response?.data?.detail || 'فشل الحذف');
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (!newPassword || newPassword.length < 6) {
      toast.error('كلمة المرور يجب أن تكون 6 أحرف على الأقل');
      return;
    }
    setSubmitting(true);
    try {
      await api.post(`/employees/${resetPasswordFor.id}/reset-password`, { new_password: newPassword });
      toast.success('تم تعيين كلمة المرور');
      setResetPasswordFor(null);
      setNewPassword('');
      fetchAll();
    } catch (error) {
      toast.error(error.response?.data?.detail || 'فشل تعيين كلمة المرور');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTransfer = async (e) => {
    e.preventDefault();
    if (!transferTarget.department_id && !transferTarget.section_id) {
      toast.error('اختر القسم أو الشعبة الراسية للوجهة الجديدة');
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        new_department_id: transferTarget.department_id || null,
        new_section_id: transferTarget.section_id || null,
        reset_direct_manager: true,
      };
      const res = await api.patch(`/employees/${transferFor.id}/transfer`, payload);
      toast.success(`تم النقل: ${res.data.from?.label} → ${res.data.to?.label}`);
      setTransferFor(null);
      setTransferTarget({ department_id: '', section_id: '' });
      fetchAll();
    } catch (error) {
      toast.error(error.response?.data?.detail || 'فشل نقل الموظف');
    } finally {
      setSubmitting(false);
    }
  };

  const editingFilteredSections = editingEmployee?.department_id
    ? sections.filter(s => s.department_id === editingEmployee.department_id)
    : sections.filter(s => !s.department_id);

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
            {isAdmin && (
            <>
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
                          <SelectItem value="إدارية_شعبة">إدارية شعبة</SelectItem>
                          <SelectItem value="رئيس_شعبة">رئيس شعبة</SelectItem>
                          <SelectItem value="إدارية_قسم">إدارية قسم</SelectItem>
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
                          {filteredSections.map(s => <SelectItem key={s.id} value={s.id}>{s.name_ar}{!s.department_id ? ' — شعبة راسية' : ''}</SelectItem>)}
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

            <Dialog open={showImportDialog} onOpenChange={(open) => { setShowImportDialog(open); if (!open) { setCsvFile(null); setImportPreview(null); } }}>
              <DialogTrigger asChild>
                <Button variant="outline" className="border-primary text-primary hover:bg-primary/10" data-testid="bulk-import-button">
                  <Upload className="ms-2" size={18} /> استيراد جماعي
                </Button>
              </DialogTrigger>
              <DialogContent className="glass-card-dense max-w-5xl max-h-[90vh] overflow-y-auto" data-testid="bulk-import-dialog">
                <DialogHeader>
                  <DialogTitle className="font-heading text-2xl">استيراد الموظفين من Excel أو CSV</DialogTitle>
                  <DialogDescription>ارفع ملف Excel أو CSV. سيتم عرض معاينة للبيانات قبل الحفظ.</DialogDescription>
                </DialogHeader>

                {!importPreview ? (
                  <form onSubmit={handleImport} className="space-y-4">
                    <div className="p-4 bg-blue-50 rounded-2xl border border-blue-200 text-sm text-blue-900">
                      <p className="font-semibold mb-2">الأعمدة في الملف (بالترتيب):</p>
                      <p className="text-xs leading-relaxed">اسم الموظف • رقم الموظف (اختياري) • اسم المستخدم • كلمة المرور • القسم • الشعبة • المسمى الوظيفي • نوع الدوام • المسؤول المباشر • الدور • رقم الهاتف • البريد الإلكتروني • رصيد الإجازات السنوية</p>
                      <Button type="button" variant="link" onClick={downloadTemplate} className="px-0 mt-2 text-primary font-bold" data-testid="download-template-button">
                        <Download className="ms-1" size={16} /> تحميل قالب Excel جاهز
                      </Button>
                    </div>
                    <div>
                      <Label className="font-semibold mb-2 block">اختر ملف (Excel أو CSV)</Label>
                      <Input type="file" accept=".xlsx,.csv" onChange={(e) => setCsvFile(e.target.files[0])} required data-testid="csv-file-input" />
                    </div>
                    <div className="flex gap-3 justify-end">
                      <Button type="button" variant="outline" onClick={() => setShowImportDialog(false)}>إلغاء</Button>
                      <Button type="submit" disabled={submitting} className="bg-primary hover:bg-primary-hover" data-testid="submit-import-button">
                        {submitting ? 'جاري القراءة...' : 'معاينة البيانات'}
                      </Button>
                    </div>
                  </form>
                ) : (
                  <div className="space-y-4">
                    <div className="grid grid-cols-3 gap-3">
                      <div className="p-3 bg-slate-50 rounded-2xl border text-center">
                        <p className="text-xs text-slate-500">الإجمالي</p>
                        <p className="text-2xl font-bold text-slate-800" data-testid="preview-total">{importPreview.total}</p>
                      </div>
                      <div className="p-3 bg-emerald-50 rounded-2xl border border-emerald-200 text-center">
                        <p className="text-xs text-emerald-700">صالح للاستيراد</p>
                        <p className="text-2xl font-bold text-emerald-700" data-testid="preview-valid">{importPreview.valid}</p>
                      </div>
                      <div className="p-3 bg-rose-50 rounded-2xl border border-rose-200 text-center">
                        <p className="text-xs text-rose-700">يحتاج تصحيح</p>
                        <p className="text-2xl font-bold text-rose-700" data-testid="preview-invalid">{importPreview.invalid}</p>
                      </div>
                    </div>

                    <div className="overflow-x-auto max-h-[50vh] border rounded-2xl">
                      <table className="w-full text-xs" data-testid="preview-table">
                        <thead className="bg-slate-100 sticky top-0">
                          <tr>
                            <th className="p-2 text-right">#</th>
                            <th className="p-2 text-right">الحالة</th>
                            <th className="p-2 text-right">الاسم</th>
                            <th className="p-2 text-right">اسم المستخدم</th>
                            <th className="p-2 text-right">الدور</th>
                            <th className="p-2 text-right">القسم / الشعبة</th>
                            <th className="p-2 text-right">الرصيد</th>
                            <th className="p-2 text-right">الملاحظات</th>
                          </tr>
                        </thead>
                        <tbody>
                          {importPreview.rows.map((r) => (
                            <tr key={r.row_number} className={`border-t ${r.errors.length ? 'bg-rose-50/60' : 'bg-white'}`} data-testid={`preview-row-${r.row_number}`}>
                              <td className="p-2">{r.row_number}</td>
                              <td className="p-2">
                                {r.errors.length ? (
                                  <span className="inline-block px-2 py-0.5 rounded-full bg-rose-200 text-rose-900 text-[10px] font-bold">مرفوض</span>
                                ) : (
                                  <span className="inline-block px-2 py-0.5 rounded-full bg-emerald-200 text-emerald-900 text-[10px] font-bold">جاهز</span>
                                )}
                              </td>
                              <td className="p-2 font-semibold">{r.full_name || '—'}</td>
                              <td className="p-2">{r.username || '—'}</td>
                              <td className="p-2">{r.role || 'موظف'}</td>
                              <td className="p-2">{[r.department_name, r.section_name].filter(Boolean).join(' / ') || '—'}</td>
                              <td className="p-2">{r.annual_balance}</td>
                              <td className="p-2">
                                {r.errors.map((err, i) => (
                                  <p key={`e-${i}`} className="text-rose-700 text-[10px]">✕ {err}</p>
                                ))}
                                {r.warnings.map((w, i) => (
                                  <p key={`w-${i}`} className="text-amber-700 text-[10px]">⚠ {w}</p>
                                ))}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="flex gap-3 justify-end">
                      <Button type="button" variant="outline" onClick={() => { setImportPreview(null); setCsvFile(null); }}>ملف آخر</Button>
                      <Button
                        type="button"
                        onClick={commitImport}
                        disabled={committing || importPreview.valid === 0}
                        className="bg-primary hover:bg-primary-hover"
                        data-testid="confirm-import-button"
                      >
                        {committing ? 'جاري الحفظ...' : `حفظ ${importPreview.valid} موظف`}
                      </Button>
                    </div>
                  </div>
                )}
              </DialogContent>
            </Dialog>
            </>
            )}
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
                  <th className="text-right py-3 px-4 font-semibold text-slate-700">إجراءات</th>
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
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        {isAdmin && (
                          <Button size="sm" variant="outline" className="h-8 px-2 border-primary/40 text-primary hover:bg-primary/10" onClick={() => openEdit(employee)} data-testid={`edit-employee-${employee.id}`} title="تعديل">
                            <Pencil size={14} />
                          </Button>
                        )}
                        {isAdmin && (
                          <Button size="sm" variant="outline" className="h-8 px-2 border-indigo-400 text-indigo-700 hover:bg-indigo-50" onClick={() => { setTransferFor(employee); setTransferTarget({ department_id: '', section_id: '' }); }} data-testid={`transfer-employee-${employee.id}`} title="نقل إلى قسم/شعبة أخرى">
                            <ArrowRightLeft size={14} />
                          </Button>
                        )}
                        <Button size="sm" variant="outline" className="h-8 px-2 border-amber-400 text-amber-700 hover:bg-amber-50" onClick={() => { setResetPasswordFor(employee); setNewPassword(''); }} data-testid={`reset-password-${employee.id}`} title="إعادة تعيين كلمة المرور">
                          <KeyRound size={14} />
                        </Button>
                        {isAdmin && (
                          <Button size="sm" variant="outline" className="h-8 px-2 border-red-400 text-red-700 hover:bg-red-50" onClick={() => handleDelete(employee)} data-testid={`delete-employee-${employee.id}`} title="حذف">
                            <Trash2 size={14} />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Edit Employee Dialog */}
      <Dialog open={!!editingEmployee} onOpenChange={(open) => { if (!open) setEditingEmployee(null); }}>
        <DialogContent className="glass-card-dense max-w-2xl max-h-[90vh] overflow-y-auto" data-testid="edit-employee-dialog">
          <DialogHeader>
            <DialogTitle className="font-heading text-2xl">تعديل بيانات الموظف</DialogTitle>
            <DialogDescription>
              الرقم الوظيفي غير قابل للتعديل. اترك البريد فارغاً لإزالته.
            </DialogDescription>
          </DialogHeader>
          {editingEmployee && (
            <form onSubmit={handleUpdateEmployee} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label className="font-semibold mb-2 block">الاسم الكامل *</Label>
                  <Input value={editingEmployee.full_name} onChange={(e) => setEditingEmployee({ ...editingEmployee, full_name: e.target.value })} required data-testid="edit-employee-name-input" />
                </div>
                <div>
                  <Label className="font-semibold mb-2 block">الرقم الوظيفي</Label>
                  <Input value={editingEmployee.employee_number || '—'} disabled className="bg-slate-100 text-slate-500 cursor-not-allowed" data-testid="edit-employee-number-readonly" />
                </div>
                <div>
                  <Label className="font-semibold mb-2 block">اسم المستخدم *</Label>
                  <Input value={editingEmployee.username} onChange={(e) => setEditingEmployee({ ...editingEmployee, username: e.target.value })} required data-testid="edit-employee-username-input" autoComplete="off" />
                </div>
                <div>
                  <Label className="font-semibold mb-2 block">البريد الإلكتروني (اختياري)</Label>
                  <Input type="email" value={editingEmployee.email} onChange={(e) => setEditingEmployee({ ...editingEmployee, email: e.target.value })} data-testid="edit-employee-email-input" placeholder="user@airport.gov" />
                </div>
                <div>
                  <Label className="font-semibold mb-2 block">رقم الهاتف (اختياري)</Label>
                  <Input value={editingEmployee.phone} onChange={(e) => setEditingEmployee({ ...editingEmployee, phone: e.target.value })} data-testid="edit-employee-phone-input" placeholder="07XXXXXXXXX" dir="ltr" />
                </div>
                <div>
                  <Label className="font-semibold mb-2 block">المسمى الوظيفي (اختياري)</Label>
                  <Input value={editingEmployee.job_title} onChange={(e) => setEditingEmployee({ ...editingEmployee, job_title: e.target.value })} data-testid="edit-employee-job-title-input" placeholder="مهندس، محاسب..." />
                </div>
                <div>
                  <Label className="font-semibold mb-2 block">الدور *</Label>
                  <Select value={editingEmployee.role} onValueChange={(v) => setEditingEmployee({ ...editingEmployee, role: v })}>
                    <SelectTrigger data-testid="edit-employee-role-select"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="موظف">موظف</SelectItem>
                      <SelectItem value="إدارية_شعبة">إدارية شعبة</SelectItem>
                      <SelectItem value="رئيس_شعبة">رئيس شعبة</SelectItem>
                      <SelectItem value="إدارية_قسم">إدارية قسم</SelectItem>
                      <SelectItem value="رئيس_قسم">رئيس قسم</SelectItem>
                      <SelectItem value="إدارة_عليا">إدارة عليا</SelectItem>
                      <SelectItem value="مدير_نظام">مدير نظام</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="font-semibold mb-2 block">نوع العمل *</Label>
                  <Select value={editingEmployee.work_type} onValueChange={(v) => setEditingEmployee({ ...editingEmployee, work_type: v })}>
                    <SelectTrigger data-testid="edit-employee-worktype-select"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="صباحي">صباحي</SelectItem>
                      <SelectItem value="خفر">خفر</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="font-semibold mb-2 block">الحالة</Label>
                  <Select value={editingEmployee.is_active ? 'active' : 'inactive'} onValueChange={(v) => setEditingEmployee({ ...editingEmployee, is_active: v === 'active' })}>
                    <SelectTrigger data-testid="edit-employee-active-select"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="active">نشط</SelectItem>
                      <SelectItem value="inactive">غير نشط</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="font-semibold mb-2 block">القسم</Label>
                  <Select value={editingEmployee.department_id || 'none'} onValueChange={(v) => setEditingEmployee({ ...editingEmployee, department_id: v === 'none' ? '' : v, section_id: '' })}>
                    <SelectTrigger data-testid="edit-employee-department-select"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">بدون قسم</SelectItem>
                      {departments.map(d => <SelectItem key={d.id} value={d.id}>{d.name_ar}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="font-semibold mb-2 block">الشعبة</Label>
                  <Select value={editingEmployee.section_id || 'none'} onValueChange={(v) => setEditingEmployee({ ...editingEmployee, section_id: v === 'none' ? '' : v })}>
                    <SelectTrigger data-testid="edit-employee-section-select"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">بدون شعبة</SelectItem>
                      {editingFilteredSections.map(s => <SelectItem key={s.id} value={s.id}>{s.name_ar}{!s.department_id ? ' — شعبة راسية' : ''}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div>
                <Label className="font-semibold mb-2 block">المسؤول المباشر</Label>
                <Select value={editingEmployee.direct_manager_id || 'none'} onValueChange={(v) => setEditingEmployee({ ...editingEmployee, direct_manager_id: v === 'none' ? '' : v })}>
                  <SelectTrigger data-testid="edit-employee-manager-select"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">بدون مسؤول مباشر</SelectItem>
                    {employees.filter(e => e.role !== 'موظف' && e.id !== editingEmployee.id).map(e => (
                      <SelectItem key={e.id} value={e.id}>{e.full_name} ({e.role})</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="font-semibold mb-2 block">رصيد الإجازات السنوية (بالأيام)</Label>
                <Input
                  type="number"
                  min="0"
                  value={editingEmployee.annual_balance}
                  onChange={(e) => setEditingEmployee({ ...editingEmployee, annual_balance: e.target.value })}
                  data-testid="edit-employee-annual-balance-input"
                />
                <p className="text-xs text-slate-500 mt-1">يُضاف 3 أيام تلقائياً كل شهر، وتُخصم الإجازات المعتمدة</p>
              </div>
              <div className="flex gap-3 justify-end pt-4">
                <Button type="button" variant="outline" onClick={() => setEditingEmployee(null)}>إلغاء</Button>
                <Button type="submit" disabled={submitting} className="bg-primary hover:bg-primary-hover" data-testid="submit-edit-employee">
                  {submitting ? 'جاري الحفظ...' : 'حفظ التعديلات'}
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Transfer Employee Dialog */}
      <Dialog open={!!transferFor} onOpenChange={(open) => { if (!open) { setTransferFor(null); setTransferTarget({ department_id: '', section_id: '' }); } }}>
        <DialogContent className="glass-card-dense max-w-lg" data-testid="transfer-employee-dialog">
          <DialogHeader>
            <DialogTitle className="font-heading text-2xl flex items-center gap-2"><ArrowRightLeft size={22} className="text-indigo-600" /> نقل الموظف</DialogTitle>
            <DialogDescription>
              {transferFor && `الموظف: ${transferFor.full_name} (${transferFor.employee_number})`}
            </DialogDescription>
          </DialogHeader>
          {transferFor && (
            <form onSubmit={handleTransfer} className="space-y-4">
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3 text-sm">
                <p className="font-semibold text-slate-700 mb-1">الموقع الحالي:</p>
                <p className="text-slate-600">
                  {(() => {
                    const d = departments.find(x => x.id === transferFor.department_id);
                    const s = sections.find(x => x.id === transferFor.section_id);
                    const parts = [];
                    if (d) parts.push(`قسم: ${d.name_ar}`);
                    if (s) parts.push(`شعبة: ${s.name_ar}${!s.department_id ? ' (راسية)' : ''}`);
                    return parts.join(' / ') || 'بدون وحدة';
                  })()}
                </p>
                <p className="text-xs text-slate-500 mt-2">ملاحظة: كل بيانات الموظف (الإجازات، الحضور، الرصيد، الطلبات، سجل التدقيق) تنتقل معه تلقائياً — لأنها مرتبطة برقم الموظف.</p>
              </div>

              <div>
                <Label className="font-semibold mb-2 block">القسم الجديد</Label>
                <Select
                  value={transferTarget.department_id || 'none'}
                  onValueChange={(v) => setTransferTarget({ department_id: v === 'none' ? '' : v, section_id: '' })}
                >
                  <SelectTrigger data-testid="transfer-department-select"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">بدون قسم (شعبة راسية)</SelectItem>
                    {departments.map(d => <SelectItem key={d.id} value={d.id}>{d.name_ar}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label className="font-semibold mb-2 block">الشعبة الجديدة</Label>
                <Select
                  value={transferTarget.section_id || 'none'}
                  onValueChange={(v) => setTransferTarget({ ...transferTarget, section_id: v === 'none' ? '' : v })}
                >
                  <SelectTrigger data-testid="transfer-section-select"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">بدون شعبة</SelectItem>
                    {(transferTarget.department_id
                      ? sections.filter(s => s.department_id === transferTarget.department_id)
                      : sections.filter(s => !s.department_id)
                    ).map(s => (
                      <SelectItem key={s.id} value={s.id}>{s.name_ar}{!s.department_id ? ' — شعبة راسية' : ''}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-slate-500 mt-1">
                  {transferTarget.department_id
                    ? 'اختر شعبة تابعة للقسم الجديد (اختياري)'
                    : 'اختر شعبة راسية (شعبة بدون قسم أعلى)'}
                </p>
              </div>

              <div className="flex gap-3 justify-end pt-2">
                <Button type="button" variant="outline" onClick={() => { setTransferFor(null); setTransferTarget({ department_id: '', section_id: '' }); }}>إلغاء</Button>
                <Button type="submit" disabled={submitting} className="bg-indigo-600 hover:bg-indigo-700 text-white" data-testid="submit-transfer-employee">
                  {submitting ? 'جاري النقل...' : 'تأكيد النقل'}
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Reset Password Dialog */}
      <Dialog open={!!resetPasswordFor} onOpenChange={(open) => { if (!open) { setResetPasswordFor(null); setNewPassword(''); } }}>
        <DialogContent className="glass-card-dense max-w-md" data-testid="reset-password-dialog">
          <DialogHeader>
            <DialogTitle className="font-heading text-2xl">إعادة تعيين كلمة المرور</DialogTitle>
            <DialogDescription>
              {resetPasswordFor && `للموظف: ${resetPasswordFor.full_name} (${resetPasswordFor.username})`}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleResetPassword} className="space-y-4">
            <div>
              <Label className="font-semibold mb-2 block">كلمة المرور الجديدة *</Label>
              <Input type="text" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required minLength={6} placeholder="6 أحرف على الأقل" data-testid="reset-password-input" autoComplete="new-password" />
            </div>
            <div className="flex gap-3 justify-end">
              <Button type="button" variant="outline" onClick={() => { setResetPasswordFor(null); setNewPassword(''); }}>إلغاء</Button>
              <Button type="submit" disabled={submitting} className="bg-primary hover:bg-primary-hover" data-testid="submit-reset-password">
                {submitting ? 'جاري الحفظ...' : 'تعيين'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default EmployeesPage;

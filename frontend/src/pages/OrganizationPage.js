import React, { useEffect, useState } from 'react';
import api from '../api/axios';
import { toast } from 'sonner';
import { Building2, Plus, Trash2, GitBranch, Upload, Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const OrganizationPage = () => {
  const [departments, setDepartments] = useState([]);
  const [sections, setSections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showDeptDialog, setShowDeptDialog] = useState(false);
  const [showSectionDialog, setShowSectionDialog] = useState(false);
  const [newDeptName, setNewDeptName] = useState('');
  const [newSection, setNewSection] = useState({ name_ar: '', department_id: 'independent' });
  const [importFile, setImportFile] = useState(null);
  const [importing, setImporting] = useState(false);

  const downloadTemplate = async () => {
    try {
      const res = await api.get('/organization/import/template', { responseType: 'blob' });
      const url = URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a');
      a.href = url; a.download = 'organization_template.xlsx'; a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error('فشل تحميل النموذج');
    }
  };

  const importExcel = async () => {
    if (!importFile) { toast.error('اختر ملف Excel أولاً'); return; }
    setImporting(true);
    try {
      const fd = new FormData();
      fd.append('file', importFile);
      const res = await api.post('/organization/import', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      const r = res.data;
      toast.success(`✅ استيراد: ${r.departments_created} قسم و ${r.sections_created} شعبة`);
      if (r.skipped?.length) toast.info(`تم تخطي ${r.skipped.length} عنصر (موجود مسبقاً)`);
      setImportFile(null);
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.detail || 'فشل الاستيراد');
    } finally {
      setImporting(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  const fetchData = async () => {
    try {
      const [deptRes, secRes] = await Promise.all([
        api.get('/organization/departments'),
        api.get('/organization/sections')
      ]);
      setDepartments(deptRes.data);
      setSections(secRes.data);
    } catch (error) {
      toast.error('فشل تحميل الهيكل التنظيمي');
    } finally {
      setLoading(false);
    }
  };

  const addDepartment = async (e) => {
    e.preventDefault();
    try {
      await api.post('/organization/departments', { name_ar: newDeptName });
      toast.success('تمت إضافة القسم');
      setNewDeptName('');
      setShowDeptDialog(false);
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.detail || 'فشل الإضافة');
    }
  };

  const addSection = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        name_ar: newSection.name_ar,
        department_id: newSection.department_id === 'independent' ? null : newSection.department_id
      };
      await api.post('/organization/sections', payload);
      toast.success('تمت إضافة الشعبة');
      setNewSection({ name_ar: '', department_id: 'independent' });
      setShowSectionDialog(false);
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.detail || 'فشل الإضافة');
    }
  };

  const deleteDepartment = async (id) => {
    if (!window.confirm('هل أنت متأكد من حذف هذا القسم؟')) return;
    try {
      await api.delete(`/organization/departments/${id}`);
      toast.success('تم الحذف');
      fetchData();
    } catch (error) {
      toast.error('فشل الحذف');
    }
  };

  const deleteSection = async (id) => {
    if (!window.confirm('هل أنت متأكد من حذف هذه الشعبة؟')) return;
    try {
      await api.delete(`/organization/sections/${id}`);
      toast.success('تم الحذف');
      fetchData();
    } catch (error) {
      toast.error('فشل الحذف');
    }
  };

  const independentSections = sections.filter(s => !s.department_id);
  const departmentSections = (deptId) => sections.filter(s => s.department_id === deptId);

  if (loading) {
    return <div className="flex items-center justify-center h-full"><div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div></div>;
  }

  return (
    <div className="space-y-6" data-testid="organization-page">
      <div className="glass-card p-6">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div>
            <h1 className="text-3xl font-bold text-slate-900 font-heading mb-2">الهيكل التنظيمي</h1>
            <p className="text-slate-600">إدارة الأقسام والشعب</p>
          </div>
          <div className="flex gap-2 flex-wrap">
            <Button onClick={downloadTemplate} variant="outline" className="border-secondary text-secondary hover:bg-secondary/10" data-testid="download-template-button">
              <Download className="ms-2" size={18} /> تحميل نموذج Excel
            </Button>
            <Dialog open={showDeptDialog} onOpenChange={setShowDeptDialog}>
              <DialogTrigger asChild>
                <Button className="bg-primary hover:bg-primary-hover" data-testid="add-department-button">
                  <Plus className="ms-2" size={18} /> إضافة قسم
                </Button>
              </DialogTrigger>
              <DialogContent className="glass-card-dense max-w-md">
                <DialogHeader>
                  <DialogTitle className="font-heading">إضافة قسم جديد</DialogTitle>
                </DialogHeader>
                <form onSubmit={addDepartment} className="space-y-4">
                  <div>
                    <Label className="font-semibold mb-2 block">اسم القسم</Label>
                    <Input value={newDeptName} onChange={(e) => setNewDeptName(e.target.value)} required data-testid="department-name-input" placeholder="مثال: قسم العمليات" />
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="outline" onClick={() => setShowDeptDialog(false)}>إلغاء</Button>
                    <Button type="submit" className="bg-primary hover:bg-primary-hover" data-testid="submit-department-button">حفظ</Button>
                  </div>
                </form>
              </DialogContent>
            </Dialog>

            <Dialog open={showSectionDialog} onOpenChange={setShowSectionDialog}>
              <DialogTrigger asChild>
                <Button variant="outline" className="border-primary text-primary hover:bg-primary/10" data-testid="add-section-button">
                  <Plus className="ms-2" size={18} /> إضافة شعبة
                </Button>
              </DialogTrigger>
              <DialogContent className="glass-card-dense max-w-md">
                <DialogHeader>
                  <DialogTitle className="font-heading">إضافة شعبة جديدة</DialogTitle>
                  <DialogDescription>يمكن أن تكون مرتبطة بقسم أو مستقلة</DialogDescription>
                </DialogHeader>
                <form onSubmit={addSection} className="space-y-4">
                  <div>
                    <Label className="font-semibold mb-2 block">اسم الشعبة</Label>
                    <Input value={newSection.name_ar} onChange={(e) => setNewSection({ ...newSection, name_ar: e.target.value })} required data-testid="section-name-input" placeholder="مثال: شعبة التدريب" />
                  </div>
                  <div>
                    <Label className="font-semibold mb-2 block">القسم</Label>
                    <Select value={newSection.department_id} onValueChange={(v) => setNewSection({ ...newSection, department_id: v })}>
                      <SelectTrigger data-testid="section-department-select"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="independent">مستقلة (ترتبط بالإدارة مباشرة)</SelectItem>
                        {departments.map(d => <SelectItem key={d.id} value={d.id}>{d.name_ar}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="outline" onClick={() => setShowSectionDialog(false)}>إلغاء</Button>
                    <Button type="submit" className="bg-primary hover:bg-primary-hover" data-testid="submit-section-button">حفظ</Button>
                  </div>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        </div>
      </div>

      <div className="glass-card p-6" data-testid="import-section">
        <h2 className="text-xl font-bold text-slate-900 mb-3 font-heading flex items-center gap-2">
          <Upload className="text-primary" size={22} /> استيراد الهيكل التنظيمي من Excel
        </h2>
        <p className="text-sm text-slate-600 mb-4">حمّل النموذج، املأ صفحة <strong>Departments</strong> بأسماء الأقسام وصفحة <strong>Sections</strong> بأسماء الشعب مع عمود <strong>department_name</strong> لربطها (اترك العمود فارغاً للشعب المستقلة)، ثم ارفع الملف.</p>
        <div className="flex gap-3 items-center flex-wrap">
          <Input type="file" accept=".xlsx,.xls" onChange={(e) => setImportFile(e.target.files?.[0])} className="max-w-md" data-testid="import-file-input" />
          <Button onClick={importExcel} disabled={!importFile || importing} className="bg-primary hover:bg-primary-hover" data-testid="import-org-button">
            <Upload className="ms-2" size={16} /> {importing ? 'جاري الاستيراد...' : 'استيراد'}
          </Button>
        </div>
      </div>

      <div className="glass-card p-6">
        <h2 className="text-xl font-bold text-slate-900 mb-4 font-heading flex items-center gap-2">
          <Building2 className="text-primary" size={22} /> الأقسام ({departments.length})
        </h2>
        {departments.length === 0 ? (
          <p className="text-slate-500 text-center py-8">لا توجد أقسام بعد</p>
        ) : (
          <div className="space-y-4">
            {departments.map(dept => (
              <div key={dept.id} className="bg-white/60 p-4 rounded-2xl border border-white/50" data-testid={`department-${dept.id}`}>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-bold text-slate-900 text-lg">{dept.name_ar}</h3>
                  <Button variant="ghost" size="sm" onClick={() => deleteDepartment(dept.id)} className="text-danger hover:bg-red-50" data-testid={`delete-department-${dept.id}`}>
                    <Trash2 size={16} />
                  </Button>
                </div>
                {departmentSections(dept.id).length > 0 && (
                  <div className="me-6 space-y-2">
                    {departmentSections(dept.id).map(sec => (
                      <div key={sec.id} className="flex items-center justify-between bg-blue-50/50 p-2 rounded-xl">
                        <div className="flex items-center gap-2">
                          <GitBranch className="text-primary" size={14} />
                          <span className="text-slate-700 text-sm">{sec.name_ar}</span>
                        </div>
                        <Button variant="ghost" size="sm" onClick={() => deleteSection(sec.id)} className="text-danger hover:bg-red-50 h-6 w-6 p-0">
                          <Trash2 size={12} />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {independentSections.length > 0 && (
        <div className="glass-card p-6">
          <h2 className="text-xl font-bold text-slate-900 mb-4 font-heading flex items-center gap-2">
            <GitBranch className="text-secondary" size={22} /> الشعب المستقلة ({independentSections.length})
          </h2>
          <p className="text-xs text-slate-500 mb-3">شعب ترتبط مباشرة بالإدارة العليا بدون قسم وسيط</p>
          <div className="space-y-2">
            {independentSections.map(sec => (
              <div key={sec.id} className="flex items-center justify-between bg-yellow-50/50 p-3 rounded-xl border border-yellow-200/50">
                <div className="flex items-center gap-2">
                  <GitBranch className="text-secondary" size={16} />
                  <span className="font-semibold text-slate-800">{sec.name_ar}</span>
                </div>
                <Button variant="ghost" size="sm" onClick={() => deleteSection(sec.id)} className="text-danger hover:bg-red-50">
                  <Trash2 size={14} />
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default OrganizationPage;

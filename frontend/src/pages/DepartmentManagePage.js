import React, { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import api from '../api/axios';
import { toast } from 'sonner';
import { UserPlus, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const DepartmentManagePage = () => {
  const { user } = useAuth();
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showDialog, setShowDialog] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    employee_id: '',
    leave_type: 'سنوية',
    start_date: '',
    end_date: '',
    reason: '',
    order_number: '',
    destination: ''
  });

  useEffect(() => { fetchEmployees(); }, []);

  const fetchEmployees = async () => {
    try {
      // For section/department managers, they see own team; admin sees all
      const res = await api.get('/employees').catch(() => ({ data: [] }));
      const list = res.data;
      // Filter by section/department based on role
      let filtered = list;
      if (user?.role === 'رئيس_شعبة' && user.section_id) {
        filtered = list.filter(e => e.section_id === user.section_id && e.id !== user.id);
      } else if (user?.role === 'رئيس_قسم' && user.department_id) {
        filtered = list.filter(e => e.department_id === user.department_id && e.id !== user.id);
      }
      setEmployees(filtered);
    } catch (error) {
      toast.error('فشل تحميل الموظفين');
    } finally {
      setLoading(false);
    }
  };

  const calculateDays = (s, e) => {
    if (!s || !e) return 0;
    return Math.ceil((new Date(e) - new Date(s)) / (1000 * 60 * 60 * 24)) + 1;
  };

  const handleSubmit = async (ev) => {
    ev.preventDefault();
    const days = calculateDays(form.start_date, form.end_date);
    if (days <= 0) {
      toast.error('تاريخ النهاية يجب أن يكون بعد تاريخ البداية');
      return;
    }
    setSubmitting(true);
    try {
      await api.post('/leave-requests/on-behalf', {
        ...form,
        days_count: days,
        order_number: form.order_number || null,
        destination: form.destination || null
      });
      toast.success('تم إضافة الإجازة نيابة عن الموظف بنجاح');
      setShowDialog(false);
      setForm({ employee_id: '', leave_type: 'سنوية', start_date: '', end_date: '', reason: '', order_number: '', destination: '' });
    } catch (error) {
      toast.error(error.response?.data?.detail || 'فشل الإضافة');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <div className="flex items-center justify-center h-full"><div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div></div>;

  return (
    <div className="space-y-6" data-testid="department-manage-page">
      <div className="glass-card p-6">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div>
            <h1 className="text-3xl font-bold text-slate-900 font-heading mb-2">إدارة القسم</h1>
            <p className="text-slate-600">إضافة إجازات نيابة عن الموظفين الذين لا يستطيعون تقديمها بأنفسهم</p>
          </div>
          <Dialog open={showDialog} onOpenChange={setShowDialog}>
            <DialogTrigger asChild>
              <Button className="bg-primary hover:bg-primary-hover" data-testid="add-on-behalf-button">
                <UserPlus className="ms-2" size={18} /> إضافة إجازة نيابة عن موظف
              </Button>
            </DialogTrigger>
            <DialogContent className="glass-card-dense max-w-2xl max-h-[90vh] overflow-y-auto" data-testid="on-behalf-dialog">
              <DialogHeader>
                <DialogTitle className="font-heading text-2xl">إضافة إجازة نيابة</DialogTitle>
                <DialogDescription>سيتم اعتماد الطلب تلقائياً وخصمه من رصيد الموظف</DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <Label className="font-semibold mb-2 block">الموظف *</Label>
                  <Select value={form.employee_id} onValueChange={(v) => setForm({ ...form, employee_id: v })}>
                    <SelectTrigger data-testid="onbehalf-employee-select"><SelectValue placeholder="اختر الموظف" /></SelectTrigger>
                    <SelectContent>
                      {employees.map(e => <SelectItem key={e.id} value={e.id}>{e.full_name} — {e.employee_number}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label className="font-semibold mb-2 block">نوع الإجازة *</Label>
                    <Select value={form.leave_type} onValueChange={(v) => setForm({ ...form, leave_type: v })}>
                      <SelectTrigger data-testid="onbehalf-leave-type"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="سنوية">إجازة سنوية</SelectItem>
                        <SelectItem value="مرضية">إجازة مرضية</SelectItem>
                        <SelectItem value="طارئة">إجازة طارئة</SelectItem>
                        <SelectItem value="واجب_رسمي">واجب رسمي</SelectItem>
                        <SelectItem value="بدون_راتب">بدون راتب</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="font-semibold mb-2 block">الأيام</Label>
                    <Input value={calculateDays(form.start_date, form.end_date) || ''} readOnly className="input-glass" />
                  </div>
                  <div>
                    <Label className="font-semibold mb-2 block">من *</Label>
                    <Input type="date" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} required data-testid="onbehalf-start-date" />
                  </div>
                  <div>
                    <Label className="font-semibold mb-2 block">إلى *</Label>
                    <Input type="date" value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} required data-testid="onbehalf-end-date" />
                  </div>
                </div>
                <div>
                  <Label className="font-semibold mb-2 block">السبب *</Label>
                  <Textarea value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} required placeholder="سبب الإجازة..." data-testid="onbehalf-reason" />
                </div>
                {form.leave_type === 'واجب_رسمي' && (
                  <>
                    <div>
                      <Label className="font-semibold mb-2 block">رقم كتاب التكليف</Label>
                      <Input value={form.order_number} onChange={(e) => setForm({ ...form, order_number: e.target.value })} />
                    </div>
                    <div>
                      <Label className="font-semibold mb-2 block">الجهة/موضوع المهمة</Label>
                      <Input value={form.destination} onChange={(e) => setForm({ ...form, destination: e.target.value })} />
                    </div>
                  </>
                )}
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={() => setShowDialog(false)}>إلغاء</Button>
                  <Button type="submit" disabled={submitting} className="bg-primary hover:bg-primary-hover" data-testid="submit-on-behalf">
                    {submitting ? 'جاري الحفظ...' : 'إضافة الإجازة'}
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <div className="glass-card p-6">
        <h2 className="text-xl font-bold text-slate-900 mb-4 font-heading flex items-center gap-2">
          <Users className="text-primary" size={22} /> موظفو الوحدة ({employees.length})
        </h2>
        {employees.length === 0 ? (
          <p className="text-slate-500 text-center py-8">لا يوجد موظفون تحت إدارتك</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200">
                  <th className="text-right py-3 px-3 font-semibold text-slate-700">الموظف</th>
                  <th className="text-right py-3 px-3 font-semibold text-slate-700">الرقم الوظيفي</th>
                  <th className="text-right py-3 px-3 font-semibold text-slate-700">نوع العمل</th>
                  <th className="text-right py-3 px-3 font-semibold text-slate-700">الرصيد السنوي</th>
                  <th className="text-right py-3 px-3 font-semibold text-slate-700">الرصيد المرضي</th>
                </tr>
              </thead>
              <tbody>
                {employees.map(e => (
                  <tr key={e.id} className="border-b border-slate-100 hover:bg-white/40" data-testid={`dept-employee-${e.id}`}>
                    <td className="py-2 px-3 font-semibold text-slate-800">{e.full_name}</td>
                    <td className="py-2 px-3 text-slate-600">{e.employee_number}</td>
                    <td className="py-2 px-3 text-slate-700">{e.work_type}</td>
                    <td className="py-2 px-3"><span className="text-primary font-bold">{e.leave_balances?.annual}</span> يوم</td>
                    <td className="py-2 px-3"><span className="text-success font-bold">{e.leave_balances?.sick}</span> يوم</td>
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

export default DepartmentManagePage;

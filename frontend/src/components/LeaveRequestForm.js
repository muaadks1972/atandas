import React, { useState, useEffect } from 'react';
import api from '../api/axios';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Upload, FileCheck, Clock, Calendar } from 'lucide-react';

const LeaveRequestForm = ({ onSuccess }) => {
  const [formData, setFormData] = useState({
    leave_type: '',
    start_date: '',
    end_date: '',
    reason: '',
    order_number: '',
    destination: ''
  });
  const [attachment, setAttachment] = useState(null);
  const [loading, setLoading] = useState(false);
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const leaveTypes = [
    { value: 'سنوية', label: 'إجازة سنوية' },
    { value: 'مرضية', label: 'إجازة مرضية' },
    { value: 'طارئة', label: 'إجازة طارئة' },
    { value: 'واجب_رسمي', label: 'واجب رسمي' },
    { value: 'بدون_راتب', label: 'إجازة بدون راتب' }
  ];

  const calculateDays = (start, end) => {
    if (!start || !end) return 0;
    return Math.ceil(Math.abs(new Date(end) - new Date(start)) / (1000 * 60 * 60 * 24)) + 1;
  };

  const isOfficialDuty = formData.leave_type === 'واجب_رسمي';

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.leave_type || !formData.start_date || !formData.end_date || !formData.reason) {
      toast.error('يرجى ملء جميع الحقول المطلوبة');
      return;
    }
    const days = calculateDays(formData.start_date, formData.end_date);
    if (days <= 0) {
      toast.error('تاريخ النهاية يجب أن يكون بعد تاريخ البداية');
      return;
    }
    if (isOfficialDuty && !attachment) {
      toast.error('يرجى رفع صورة كتاب التكليف للواجب الرسمي');
      return;
    }

    setLoading(true);
    try {
      const res = await api.post('/leave-requests', { ...formData, days_count: days });
      const requestId = res.data.id;

      if (attachment) {
        const formDataFile = new FormData();
        formDataFile.append('file', attachment);
        await api.post(`/leave-requests/${requestId}/upload`, formDataFile, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
      }

      toast.success('تم تقديم طلب الإجازة بنجاح');
      onSuccess();
    } catch (error) {
      toast.error(error.response?.data?.detail || 'فشل تقديم الطلب');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5" data-testid="leave-request-form">
      {/* Header with Logo + Live Submission Timestamp */}
      <div className="bg-gradient-to-l from-primary/5 to-secondary/5 rounded-2xl p-4 border border-primary/10">
        <div className="flex items-center gap-3">
          <img src="/logo.jpg" alt="شعار الشركة" className="w-14 h-14 object-contain" />
          <div className="flex-1">
            <h3 className="font-bold text-primary font-heading text-sm">الشركة العامة لإدارة المطارات والملاحة الجوية</h3>
            <p className="text-xs text-slate-600">نموذج تقديم طلب إجازة</p>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
          <div className="flex items-center gap-2 bg-white/60 rounded-xl px-3 py-2">
            <Calendar size={14} className="text-primary" />
            <span className="text-slate-700">
              التاريخ: <strong data-testid="submission-date">{now.toLocaleDateString('ar-EG', { year: 'numeric', month: '2-digit', day: '2-digit' })}</strong>
            </span>
          </div>
          <div className="flex items-center gap-2 bg-white/60 rounded-xl px-3 py-2">
            <Clock size={14} className="text-secondary" />
            <span className="text-slate-700 font-mono">
              الوقت: <strong data-testid="submission-time">{now.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</strong>
            </span>
          </div>
        </div>
      </div>

      <div>
        <Label className="text-slate-700 font-semibold mb-2 block">نوع الإجازة <span className="text-danger">*</span></Label>
        <Select value={formData.leave_type} onValueChange={(v) => setFormData({ ...formData, leave_type: v })}>
          <SelectTrigger className="input-glass" data-testid="leave-type-select">
            <SelectValue placeholder="اختر نوع الإجازة" />
          </SelectTrigger>
          <SelectContent className="glass-card-dense">
            {leaveTypes.map((type) => (
              <SelectItem key={type.value} value={type.value}>{type.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <Label className="text-slate-700 font-semibold mb-2 block">تاريخ البداية <span className="text-danger">*</span></Label>
          <Input type="date" value={formData.start_date} onChange={(e) => setFormData({ ...formData, start_date: e.target.value })} className="input-glass" data-testid="start-date-input" />
        </div>
        <div>
          <Label className="text-slate-700 font-semibold mb-2 block">تاريخ النهاية <span className="text-danger">*</span></Label>
          <Input type="date" value={formData.end_date} onChange={(e) => setFormData({ ...formData, end_date: e.target.value })} className="input-glass" data-testid="end-date-input" />
        </div>
      </div>

      {formData.start_date && formData.end_date && (
        <div className="p-3 bg-blue-50 rounded-2xl border border-blue-200">
          <p className="text-sm text-blue-800">عدد أيام الإجازة: <strong>{calculateDays(formData.start_date, formData.end_date)}</strong> يوم</p>
        </div>
      )}

      <div>
        <Label className="text-slate-700 font-semibold mb-2 block">السبب <span className="text-danger">*</span></Label>
        <Textarea value={formData.reason} onChange={(e) => setFormData({ ...formData, reason: e.target.value })} placeholder="أدخل سبب الإجازة..." className="input-glass min-h-[90px]" data-testid="reason-textarea" />
      </div>

      {isOfficialDuty && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <Label className="text-slate-700 font-semibold mb-2 block">رقم كتاب التكليف</Label>
            <Input value={formData.order_number} onChange={(e) => setFormData({ ...formData, order_number: e.target.value })} placeholder="1234/2026" className="input-glass" data-testid="order-number-input" />
          </div>
          <div>
            <Label className="text-slate-700 font-semibold mb-2 block">الجهة/موضوع المهمة</Label>
            <Input value={formData.destination} onChange={(e) => setFormData({ ...formData, destination: e.target.value })} placeholder="وزارة النقل - اجتماع" className="input-glass" data-testid="destination-input" />
          </div>
        </div>
      )}

      <div>
        <Label className="text-slate-700 font-semibold mb-2 block">
          مرفق {isOfficialDuty ? <span className="text-danger">*</span> : <span className="text-slate-500 text-xs">(اختياري - متاح لجميع أنواع الإجازات)</span>}
        </Label>
        <div className="relative">
          <input type="file" id="attachment" accept="image/*,application/pdf" onChange={(e) => setAttachment(e.target.files[0])} className="hidden" data-testid="attachment-input" />
          <label htmlFor="attachment" className="input-glass w-full flex items-center justify-between cursor-pointer hover:bg-white/90 transition-colors">
            <div className="flex items-center gap-2">
              {attachment ? <FileCheck size={20} className="text-success" /> : <Upload size={20} className="text-slate-500" />}
              <span className="text-slate-700 text-sm">{attachment ? attachment.name : 'اختر ملف PDF أو صورة'}</span>
            </div>
            <span className="text-xs text-slate-500">{attachment ? `${(attachment.size / 1024).toFixed(1)} KB` : ''}</span>
          </label>
        </div>
        <p className="text-xs text-slate-500 mt-2">
          {isOfficialDuty ? 'ارفع صورة كتاب التكليف الرسمي' : 'يمكنك إرفاق أي مستند داعم (تقرير طبي، وثيقة، إلخ)'}
        </p>
      </div>

      <div className="flex gap-3">
        <Button type="submit" disabled={loading} className="btn-primary flex-1" data-testid="submit-leave-request">
          {loading ? 'جاري التقديم...' : 'تقديم الطلب'}
        </Button>
      </div>
    </form>
  );
};

export default LeaveRequestForm;

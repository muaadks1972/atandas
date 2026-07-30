import React, { useEffect, useState } from 'react';
import api from '../api/axios';
import { toast } from 'sonner';
import { Plus, Clock, CheckCircle, XCircle, ArrowRight, X, Printer, Paperclip } from 'lucide-react';
import LeaveRequestForm from '../components/LeaveRequestForm';
import AttachmentPreview from '../components/AttachmentPreview';
import PrintLeaveVoucher from '../components/PrintLeaveVoucher';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

const MyLeavesPage = () => {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [extendDialog, setExtendDialog] = useState(null);
  const [cancelDialog, setCancelDialog] = useState(null);
  const [extendData, setExtendData] = useState({ new_end_date: '', reason: '' });
  const [cancelReason, setCancelReason] = useState('');
  const [previewUrl, setPreviewUrl] = useState(null);
  const [printRequest, setPrintRequest] = useState(null);

  useEffect(() => { fetchMyRequests(); }, []);

  const fetchMyRequests = async () => {
    try {
      const response = await api.get('/leave-requests');
      setRequests(response.data);
    } catch (error) {
      toast.error('فشل تحميل الطلبات');
    } finally {
      setLoading(false);
    }
  };

  const handleExtend = async () => {
    if (!extendData.new_end_date || !extendData.reason.trim()) {
      toast.error('يرجى ملء جميع الحقول');
      return;
    }
    const orig = new Date(extendDialog.end_date);
    const newEnd = new Date(extendData.new_end_date);
    const days = Math.ceil((newEnd - orig) / (1000 * 60 * 60 * 24));
    if (days <= 0) {
      toast.error('تاريخ التمديد يجب أن يكون بعد تاريخ نهاية الإجازة الأصلي');
      return;
    }
    try {
      await api.post(`/leave-requests/${extendDialog.id}/extend`, {
        new_end_date: extendData.new_end_date,
        additional_days: days,
        reason: extendData.reason
      });
      toast.success('تم تقديم طلب التمديد');
      setExtendDialog(null);
      setExtendData({ new_end_date: '', reason: '' });
      fetchMyRequests();
    } catch (error) {
      toast.error(error.response?.data?.detail || 'فشل التمديد');
    }
  };

  const handleCancel = async () => {
    try {
      await api.post(`/leave-requests/${cancelDialog.id}/cancel`, { reason: cancelReason });
      toast.success('تم قطع الإجازة');
      setCancelDialog(null);
      setCancelReason('');
      fetchMyRequests();
    } catch (error) {
      toast.error(error.response?.data?.detail || 'فشل القطع');
    }
  };

  const getStatusBadge = (status) => {
    const badges = {
      'بانتظار_المرفق': { color: 'bg-slate-100 text-slate-600', icon: Clock, label: 'بانتظار المرفق' },
      'قيد_الانتظار': { color: 'bg-warning/20 text-warning', icon: Clock, label: 'قيد الانتظار' },
      'موافقة_المدير': { color: 'bg-info/20 text-info', icon: Clock, label: 'موافقة رئيس الشعبة - بانتظار القسم' },
      'موافقة_القسم': { color: 'bg-info/20 text-info', icon: Clock, label: 'موافقة القسم - بانتظار الإدارة العليا' },
      'موافقة_نهائية': { color: 'bg-success/20 text-success', icon: CheckCircle, label: 'موافق' },
      'مرفوض': { color: 'bg-danger/20 text-danger', icon: XCircle, label: 'مرفوض' },
      'ملغاة': { color: 'bg-slate-200 text-slate-700', icon: X, label: 'ملغاة' }
    };
    const badge = badges[status] || badges['قيد_الانتظار'];
    const Icon = badge.icon;
    return (
      <span className={`px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1 w-fit ${badge.color}`}>
        <Icon size={14} /> {badge.label}
      </span>
    );
  };

  const canExtend = (status) => status === 'موافقة_نهائية';
  const canCancel = (status) => ['موافقة_نهائية', 'قيد_الانتظار', 'موافقة_المدير', 'موافقة_القسم'].includes(status);

  const handleSuccess = () => { setShowForm(false); fetchMyRequests(); };

  if (loading) return <div className="flex items-center justify-center h-full"><div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div></div>;

  return (
    <div className="space-y-6" data-testid="my-leaves-page">
      <div className="glass-card p-6 flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 font-heading mb-2">إجازاتي</h1>
          <p className="text-slate-600">عرض وإدارة طلبات إجازاتك</p>
        </div>
        <Dialog open={showForm} onOpenChange={setShowForm}>
          <DialogTrigger asChild>
            <Button className="bg-primary hover:bg-primary-hover" data-testid="new-leave-request-button">
              <Plus className="ms-2" size={20} /> طلب إجازة جديد
            </Button>
          </DialogTrigger>
          <DialogContent className="glass-card-dense max-w-2xl max-h-[90vh] overflow-y-auto" data-testid="leave-request-dialog">
            <DialogHeader>
              <DialogTitle className="font-heading text-2xl">طلب إجازة جديد</DialogTitle>
              <DialogDescription>املأ التفاصيل التالية لتقديم طلبك</DialogDescription>
            </DialogHeader>
            <LeaveRequestForm onSuccess={handleSuccess} />
          </DialogContent>
        </Dialog>
      </div>

      <div className="glass-card p-6">
        {requests.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-slate-600 mb-4">لم تقدم أي طلبات إجازة بعد</p>
            <Button onClick={() => setShowForm(true)} className="bg-primary hover:bg-primary-hover">تقديم طلب إجازة</Button>
          </div>
        ) : (
          <div className="space-y-4">
            {requests.map((request) => (
              <div key={request.id} className="bg-white/60 p-6 rounded-2xl border border-white/50" data-testid={`my-leave-${request.id}`}>
                <div className="flex items-start justify-between mb-4 flex-wrap gap-2">
                  <div>
                    <h3 className="font-bold text-slate-900 text-lg mb-2">{request.leave_type}</h3>
                    {getStatusBadge(request.status)}
                  </div>
                  <div className="flex gap-2 flex-wrap">
                    {request.attachment_url && (
                      <Button size="sm" variant="outline" onClick={() => setPreviewUrl(request.attachment_url)} className="border-slate-400" data-testid={`preview-attachment-${request.id}`}>
                        <Paperclip className="ms-1" size={14} /> المرفق
                      </Button>
                    )}
                    {request.status === 'موافقة_نهائية' && (
                      <Button size="sm" variant="outline" onClick={() => setPrintRequest(request)} className="border-secondary text-secondary hover:bg-secondary/10" data-testid={`print-${request.id}`}>
                        <Printer className="ms-1" size={14} /> طباعة
                      </Button>
                    )}
                    {canExtend(request.status) && (
                      <Button size="sm" variant="outline" onClick={() => setExtendDialog(request)} className="border-primary text-primary hover:bg-primary/10" data-testid={`extend-${request.id}`}>
                        <ArrowRight className="ms-1" size={14} /> تمديد
                      </Button>
                    )}
                    {canCancel(request.status) && (
                      <Button size="sm" variant="outline" onClick={() => setCancelDialog(request)} className="border-danger text-danger hover:bg-danger/10" data-testid={`cancel-${request.id}`}>
                        <X className="ms-1" size={14} /> قطع
                      </Button>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                  <div><p className="text-xs text-slate-500 mb-1">تاريخ البداية</p><p className="font-semibold text-slate-800">{request.start_date}</p></div>
                  <div><p className="text-xs text-slate-500 mb-1">تاريخ النهاية</p><p className="font-semibold text-slate-800">{request.end_date}</p></div>
                  <div><p className="text-xs text-slate-500 mb-1">عدد الأيام</p><p className="font-semibold text-slate-800">{request.days_count} يوم</p></div>
                </div>
                <div className="mb-2 flex items-center gap-2 bg-blue-50/50 rounded-xl px-3 py-2 text-xs text-blue-800">
                  <span>🕐 وقت التقديم الفعلي:</span>
                  <strong>{new Date(request.created_at).toLocaleString('ar-EG', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })}</strong>
                </div>
                <div className="mb-2"><p className="text-xs text-slate-500 mb-1">السبب</p><p className="text-slate-700">{request.reason}</p></div>
                {request.attachment_url && (
                  <div className="mt-2">
                    <button onClick={() => setPreviewUrl(request.attachment_url)} className="text-primary hover:underline text-sm inline-flex items-center gap-1" data-testid={`preview-my-attachment-${request.id}`}>
                      📎 معاينة المرفق
                    </button>
                  </div>
                )}
                {request.rejection_reason && (
                  <div className="mt-3 p-3 bg-red-50 rounded-2xl border border-red-200">
                    <p className="text-xs text-red-600 mb-1">ملاحظة</p>
                    <p className="text-sm text-red-800">{request.rejection_reason}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Extend Dialog */}
      <Dialog open={!!extendDialog} onOpenChange={(o) => !o && setExtendDialog(null)}>
        <DialogContent className="glass-card-dense max-w-md" data-testid="extend-dialog">
          <DialogHeader>
            <DialogTitle className="font-heading">تمديد الإجازة</DialogTitle>
            <DialogDescription>الإجازة الحالية تنتهي في: {extendDialog?.end_date}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label className="font-semibold mb-2 block">تاريخ النهاية الجديد</Label>
              <Input type="date" value={extendData.new_end_date} min={extendDialog?.end_date} onChange={(e) => setExtendData({ ...extendData, new_end_date: e.target.value })} data-testid="extend-date-input" />
            </div>
            <div>
              <Label className="font-semibold mb-2 block">سبب التمديد</Label>
              <Textarea value={extendData.reason} onChange={(e) => setExtendData({ ...extendData, reason: e.target.value })} placeholder="أدخل سبب التمديد..." data-testid="extend-reason-input" />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setExtendDialog(null)}>إلغاء</Button>
              <Button onClick={handleExtend} className="bg-primary hover:bg-primary-hover" data-testid="submit-extend">تقديم طلب التمديد</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Cancel Dialog */}
      <Dialog open={!!cancelDialog} onOpenChange={(o) => !o && setCancelDialog(null)}>
        <DialogContent className="glass-card-dense max-w-md" data-testid="cancel-dialog">
          <DialogHeader>
            <DialogTitle className="font-heading">قطع الإجازة</DialogTitle>
            <DialogDescription>سيتم إرجاع الأيام إلى رصيدك (إن كانت الإجازة معتمدة)</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label className="font-semibold mb-2 block">سبب القطع</Label>
              <Textarea value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="مثال: العودة المبكرة، ظرف طارئ..." data-testid="cancel-reason-input" />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setCancelDialog(null)}>تراجع</Button>
              <Button onClick={handleCancel} className="bg-danger hover:bg-danger/90 text-white" data-testid="submit-cancel">تأكيد القطع</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <AttachmentPreview url={previewUrl} open={!!previewUrl} onClose={() => setPreviewUrl(null)} />
      <PrintLeaveVoucher request={printRequest} open={!!printRequest} onClose={() => setPrintRequest(null)} />
    </div>
  );
};

export default MyLeavesPage;

import React, { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import api from '../api/axios';
import { toast } from 'sonner';
import { CheckCircle, XCircle, Clock, FileText, Printer } from 'lucide-react';
import PrintLeaveVoucher from '../components/PrintLeaveVoucher';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

const LeaveRequestsPage = () => {
  const { user } = useAuth();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [showRejectDialog, setShowRejectDialog] = useState(false);
  const [printRequest, setPrintRequest] = useState(null);

  useEffect(() => {
    fetchRequests();
  }, []);

  const fetchRequests = async () => {
    try {
      const response = await api.get('/leave-requests');
      setRequests(response.data);
    } catch (error) {
      toast.error('فشل تحميل الطلبات');
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = async (requestId) => {
    try {
      await api.post(`/leave-requests/${requestId}/approve`, {
        approved: true
      });
      toast.success('تمت الموافقة على الطلب');
      fetchRequests();
    } catch (error) {
      toast.error(error.response?.data?.detail || 'فشل الموافقة على الطلب');
    }
  };

  const handleReject = async () => {
    if (!selectedRequest || !rejectionReason.trim()) {
      toast.error('يرجى إدخال سبب الرفض');
      return;
    }

    try {
      await api.post(`/leave-requests/${selectedRequest.id}/approve`, {
        approved: false,
        rejection_reason: rejectionReason
      });
      toast.success('تم رفض الطلب');
      setShowRejectDialog(false);
      setRejectionReason('');
      setSelectedRequest(null);
      fetchRequests();
    } catch (error) {
      toast.error(error.response?.data?.detail || 'فشل رفض الطلب');
    }
  };

  const getStatusBadge = (status) => {
    const badges = {
      'قيد_الانتظار': { color: 'bg-warning/20 text-warning', icon: Clock, label: 'قيد الانتظار' },
      'موافقة_المدير': { color: 'bg-info/20 text-info', icon: Clock, label: 'موافقة المدير' },
      'موافقة_نهائية': { color: 'bg-success/20 text-success', icon: CheckCircle, label: 'موافق' },
      'مرفوض': { color: 'bg-danger/20 text-danger', icon: XCircle, label: 'مرفوض' }
    };
    
    const badge = badges[status] || badges['قيد_الانتظار'];
    const Icon = badge.icon;
    
    return (
      <span className={`px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1 w-fit ${badge.color}`}>
        <Icon size={14} />
        {badge.label}
      </span>
    );
  };

  const canApprove = user?.role !== 'موظف';

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-slate-600">جاري التحميل...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="leave-requests-page">
      <div className="glass-card p-6">
        <h1 className="text-3xl font-bold text-slate-900 font-heading mb-2">طلبات الإجازات</h1>
        <p className="text-slate-600">عرض وإدارة طلبات الإجازات</p>
      </div>

      <div className="glass-card p-6">
        {requests.length === 0 ? (
          <div className="text-center py-12">
            <FileText className="mx-auto mb-4 text-slate-400" size={48} />
            <p className="text-slate-600">لا توجد طلبات إجازات</p>
          </div>
        ) : (
          <div className="space-y-4">
            {requests.map((request) => (
              <div
                key={request.id}
                className="bg-white/60 p-6 rounded-2xl border border-white/50 hover:bg-white/80 transition-colors"
                data-testid={`leave-request-${request.id}`}
              >
                <div className="flex items-start justify-between mb-4">
                  <div className="flex-1">
                    <h3 className="font-bold text-slate-900 text-lg mb-1" data-testid={`request-employee-${request.id}`}>
                      {request.employee_name}
                    </h3>
                    <p className="text-sm text-slate-600 mb-2">{request.leave_type}</p>
                    {getStatusBadge(request.status)}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                  <div>
                    <p className="text-xs text-slate-500 mb-1">تاريخ البداية</p>
                    <p className="font-semibold text-slate-800">{request.start_date}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 mb-1">تاريخ النهاية</p>
                    <p className="font-semibold text-slate-800">{request.end_date}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 mb-1">عدد الأيام</p>
                    <p className="font-semibold text-slate-800">{request.days_count} يوم</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 mb-1">🕐 وقت التقديم الفعلي</p>
                    <p className="font-semibold text-primary text-sm" data-testid={`submitted-at-${request.id}`}>
                      {new Date(request.created_at).toLocaleString('ar-EG', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                </div>

                <div className="mb-4">
                  <p className="text-xs text-slate-500 mb-1">السبب</p>
                  <p className="text-slate-700">{request.reason}</p>
                </div>

                {request.attachment_url && (
                  <div className="mb-4">
                    <a href={request.attachment_url} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline text-sm inline-flex items-center gap-1">
                      📎 عرض المرفق المقدم
                    </a>
                  </div>
                )}

                {request.rejection_reason && (
                  <div className="mb-4 p-3 bg-red-50 rounded-2xl border border-red-200">
                    <p className="text-xs text-red-600 mb-1">سبب الرفض</p>
                    <p className="text-sm text-red-800">{request.rejection_reason}</p>
                  </div>
                )}

                {canApprove && request.status === 'قيد_الانتظار' && (
                  <div className="flex gap-3">
                    <Button
                      onClick={() => handleApprove(request.id)}
                      className="bg-success hover:bg-success/90 text-white"
                      data-testid={`approve-button-${request.id}`}
                    >
                      <CheckCircle className="me-2" size={18} />
                      موافقة
                    </Button>
                    <Button
                      onClick={() => {
                        setSelectedRequest(request);
                        setShowRejectDialog(true);
                      }}
                      variant="outline"
                      className="border-danger text-danger hover:bg-danger/10"
                      data-testid={`reject-button-${request.id}`}
                    >
                      <XCircle className="me-2" size={18} />
                      رفض
                    </Button>
                  </div>
                )}

                {request.status === 'موافقة_نهائية' && (
                  <div className="flex gap-3">
                    <Button
                      onClick={() => setPrintRequest(request)}
                      variant="outline"
                      className="border-secondary text-secondary hover:bg-secondary/10"
                      data-testid={`print-voucher-${request.id}`}
                    >
                      <Printer className="me-2" size={18} />
                      طباعة إذن الإجازة
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <PrintLeaveVoucher request={printRequest} open={!!printRequest} onClose={() => setPrintRequest(null)} />

      {/* Reject Dialog */}
      <Dialog open={showRejectDialog} onOpenChange={setShowRejectDialog}>
        <DialogContent className="glass-card-dense" data-testid="reject-dialog">
          <DialogHeader>
            <DialogTitle className="font-heading">رفض طلب الإجازة</DialogTitle>
            <DialogDescription>
              يرجى إدخال سبب رفض الطلب
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Textarea
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder="أدخل سبب الرفض..."
              className="min-h-[100px]"
              data-testid="rejection-reason-input"
            />
            <div className="flex gap-3 justify-end">
              <Button
                variant="outline"
                onClick={() => {
                  setShowRejectDialog(false);
                  setRejectionReason('');
                }}
              >
                إلغاء
              </Button>
              <Button
                onClick={handleReject}
                className="bg-danger hover:bg-danger/90 text-white"
                data-testid="confirm-reject-button"
              >
                تأكيد الرفض
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default LeaveRequestsPage;

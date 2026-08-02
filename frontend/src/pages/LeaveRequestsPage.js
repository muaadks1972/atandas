import React, { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import api from '../api/axios';
import { toast } from 'sonner';
import { CheckCircle, XCircle, Clock, FileText, Printer, CheckSquare, Square, Send, GitBranch } from 'lucide-react';
import PrintLeaveVoucher from '../components/PrintLeaveVoucher';
import { playApprovalSound, playRejectionSound } from '../utils/audio';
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
  const [selectedIds, setSelectedIds] = useState([]);
  const [showBulkReject, setShowBulkReject] = useState(false);
  const [bulkRejectReason, setBulkRejectReason] = useState('');
  const [bulkBusy, setBulkBusy] = useState(false);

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
      playApprovalSound();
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
      playRejectionSound();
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

  const pendingRequests = requests.filter(r => r.status === 'قيد_الانتظار');
  const allPendingIds = pendingRequests.map(r => r.id);
  const allSelected = allPendingIds.length > 0 && allPendingIds.every(id => selectedIds.includes(id));

  const toggleSelect = (id) => {
    setSelectedIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };
  const toggleAll = () => {
    setSelectedIds(allSelected ? [] : allPendingIds);
  };

  const bulkApprove = async () => {
    if (!selectedIds.length) return;
    if (!window.confirm(`تأكيد الموافقة على ${selectedIds.length} طلب؟`)) return;
    setBulkBusy(true);
    try {
      const res = await api.post('/leave-requests/bulk-approve', { request_ids: selectedIds, approved: true });
      const ok = res.data.results.success.length;
      const fail = res.data.results.failed.length;
      if (ok > 0) playApprovalSound();
      toast.success(`تمت الموافقة على ${ok} طلب${fail ? ` (فشل ${fail})` : ''}`);
      setSelectedIds([]);
      fetchRequests();
    } catch (e) {
      toast.error(e.response?.data?.detail || 'فشل الموافقة الجماعية');
    } finally { setBulkBusy(false); }
  };

  const bulkReject = async () => {
    if (!bulkRejectReason.trim()) { toast.error('سبب الرفض مطلوب'); return; }
    setBulkBusy(true);
    try {
      const res = await api.post('/leave-requests/bulk-approve', { request_ids: selectedIds, approved: false, rejection_reason: bulkRejectReason });
      const ok = res.data.results.success.length;
      const fail = res.data.results.failed.length;
      toast.success(`تم رفض ${ok} طلب${fail ? ` (فشل ${fail})` : ''}`);
      setSelectedIds([]);
      setBulkRejectReason('');
      setShowBulkReject(false);
      fetchRequests();
    } catch (e) {
      toast.error(e.response?.data?.detail || 'فشل الرفض الجماعي');
    } finally { setBulkBusy(false); }
  };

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

      {canApprove && pendingRequests.length > 0 && (
        <div className="glass-card p-4 flex items-center gap-3 flex-wrap" data-testid="bulk-actions-bar">
          <button onClick={toggleAll} className="flex items-center gap-2 px-3 py-2 rounded-2xl bg-white/60 border border-white/60 hover:bg-white transition text-sm font-semibold" data-testid="select-all-toggle">
            {allSelected ? <CheckSquare className="text-primary" size={18} /> : <Square className="text-slate-500" size={18} />}
            <span>{allSelected ? 'إلغاء تحديد الكل' : 'تحديد جميع الطلبات المعلقة'}</span>
          </button>
          <span className="text-sm text-slate-600" data-testid="bulk-selected-count">
            المحدد: <strong className="text-primary">{selectedIds.length}</strong> من {pendingRequests.length}
          </span>
          <div className="flex-1" />
          <Button onClick={bulkApprove} disabled={!selectedIds.length || bulkBusy} className="bg-success hover:bg-success/90 text-white" data-testid="bulk-approve-button">
            <CheckCircle className="me-2" size={16} /> موافقة جماعية ({selectedIds.length})
          </Button>
          <Button onClick={() => setShowBulkReject(true)} disabled={!selectedIds.length || bulkBusy} variant="outline" className="border-danger text-danger hover:bg-danger/10" data-testid="bulk-reject-button">
            <XCircle className="me-2" size={16} /> رفض جماعي ({selectedIds.length})
          </Button>
        </div>
      )}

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
                    <div className="flex flex-wrap items-center gap-2">
                      {getStatusBadge(request.status)}
                      {request.submitted_by_role && (
                        <span
                          className="px-3 py-1 rounded-full text-xs font-semibold bg-primary/10 text-primary border border-primary/20 w-fit"
                          data-testid={`submitted-by-${request.id}`}
                          title="من قدّم هذا الطلب نيابة عن الموظف"
                        >
                          قُدِّم بواسطة: مكتب {String(request.submitted_by_role).replace('_', ' ')}
                          {request.submitted_by_name ? ` (${request.submitted_by_name})` : ''}
                        </span>
                      )}
                    </div>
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
                    <p className="font-semibold text-slate-800">
                      {request.days_count} يوم {request.hours ? `+ ${request.hours} ساعة` : ''}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 mb-1">🕐 وقت التقديم الفعلي</p>
                    <p className="font-semibold text-primary text-sm" data-testid={`submitted-at-${request.id}`}>
                      {new Date(request.created_at).toLocaleString('ar-EG', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                </div>

                {/* Approval Timeline */}
                <div className="mb-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 p-4" data-testid={`timeline-${request.id}`}>
                  <p className="font-semibold text-slate-700 dark:text-slate-200 text-sm mb-3 flex items-center gap-2">
                    <GitBranch className="text-primary" size={16} /> مسار الطلب الزمني
                  </p>
                  <div className="relative ps-6 space-y-3 border-r-2 border-dashed border-slate-300 dark:border-slate-700 me-2">
                    {/* Creation event (always shown) */}
                    <div className="relative">
                      <span className="absolute -right-[26px] top-1 w-4 h-4 rounded-full bg-primary ring-4 ring-white dark:ring-slate-800" />
                      <p className="text-xs text-slate-500">
                        {new Date(request.created_at).toLocaleString('ar-EG', { year: 'numeric', month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' })}
                      </p>
                      <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1">
                        <Send size={14} className="text-primary" />
                        {request.submitted_by_role
                          ? <>قُدِّم بواسطة <strong>{request.submitted_by_name || 'المكتب الإداري'}</strong> ({String(request.submitted_by_role).replace('_', ' ')}) نيابةً عن {request.employee_name}</>
                          : <>قُدِّم الطلب بواسطة <strong>{request.employee_name}</strong></>}
                      </p>
                    </div>
                    {/* Approvals events */}
                    {(request.approvals || []).map((ap, idx) => {
                      const isReject = ap.action === 'reject';
                      const isCancel = ap.action === 'cancel';
                      const color = isReject ? 'bg-danger' : isCancel ? 'bg-slate-500' : 'bg-success';
                      const Icon = isReject ? XCircle : isCancel ? Clock : CheckCircle;
                      const iconColor = isReject ? 'text-danger' : isCancel ? 'text-slate-500' : 'text-success';
                      const label = isReject ? 'رفض الطلب' : isCancel ? 'قطع الطلب' : `موافقة (${(ap.new_status || '').replace('_', ' ')})`;
                      return (
                        <div key={`${request.id}-ap-${ap.at || idx}-${ap.action}`} className="relative" data-testid={`timeline-event-${request.id}-${idx}`}>
                          <span className={`absolute -right-[26px] top-1 w-4 h-4 rounded-full ${color} ring-4 ring-white dark:ring-slate-800`} />
                          <p className="text-xs text-slate-500">
                            {ap.at ? new Date(ap.at).toLocaleString('ar-EG', { year: 'numeric', month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : ''}
                          </p>
                          <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1">
                            <Icon size={14} className={iconColor} />
                            {label} — <strong>{ap.by_name}</strong> ({(ap.role || '').replace('_', ' ')})
                          </p>
                          {ap.note && <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">ملاحظة: {ap.note}</p>}
                        </div>
                      );
                    })}
                    {/* Pending hint */}
                    {request.status === 'قيد_الانتظار' && (
                      <div className="relative">
                        <span className="absolute -right-[26px] top-1 w-4 h-4 rounded-full bg-warning animate-pulse ring-4 ring-white dark:ring-slate-800" />
                        <p className="text-xs text-slate-500">قيد الانتظار</p>
                        <p className="text-sm text-warning font-semibold">بانتظار مراجعة رئيس القسم / المدير المسؤول</p>
                      </div>
                    )}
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

      {/* Bulk Reject Dialog */}
      <Dialog open={showBulkReject} onOpenChange={setShowBulkReject}>
        <DialogContent className="glass-card-dense" data-testid="bulk-reject-dialog">
          <DialogHeader>
            <DialogTitle className="font-heading">رفض جماعي لـ {selectedIds.length} طلب</DialogTitle>
            <DialogDescription>سيُطبَّق نفس السبب على جميع الطلبات المحددة</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Textarea value={bulkRejectReason} onChange={(e) => setBulkRejectReason(e.target.value)} placeholder="أدخل سبب الرفض..." className="min-h-[100px]" data-testid="bulk-reject-reason-input" />
            <div className="flex gap-3 justify-end">
              <Button variant="outline" onClick={() => { setShowBulkReject(false); setBulkRejectReason(''); }}>إلغاء</Button>
              <Button onClick={bulkReject} disabled={bulkBusy} className="bg-danger hover:bg-danger/90 text-white" data-testid="confirm-bulk-reject-button">
                {bulkBusy ? 'جاري...' : `تأكيد رفض ${selectedIds.length} طلب`}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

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

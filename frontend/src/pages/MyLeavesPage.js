import React, { useEffect, useState } from 'react';
import api from '../api/axios';
import { toast } from 'sonner';
import { Plus, Clock, CheckCircle, XCircle } from 'lucide-react';
import LeaveRequestForm from '../components/LeaveRequestForm';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

const MyLeavesPage = () => {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);

  useEffect(() => {
    fetchMyRequests();
  }, []);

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

  const handleSuccess = () => {
    setShowForm(false);
    fetchMyRequests();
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
    <div className="space-y-6" data-testid="my-leaves-page">
      <div className="glass-card p-6 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 font-heading mb-2">إجازاتي</h1>
          <p className="text-slate-600">عرض وإدارة طلبات إجازاتك</p>
        </div>
        <Dialog open={showForm} onOpenChange={setShowForm}>
          <DialogTrigger asChild>
            <Button className="bg-primary hover:bg-primary-hover" data-testid="new-leave-request-button">
              <Plus className="me-2" size={20} />
              طلب إجازة جديد
            </Button>
          </DialogTrigger>
          <DialogContent className="glass-card-dense max-w-2xl max-h-[90vh] overflow-y-auto" data-testid="leave-request-dialog">
            <DialogHeader>
              <DialogTitle className="font-heading text-2xl">طلب إجازة جديد</DialogTitle>
            </DialogHeader>
            <LeaveRequestForm onSuccess={handleSuccess} />
          </DialogContent>
        </Dialog>
      </div>

      <div className="glass-card p-6">
        {requests.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-slate-600 mb-4">لم تقدم أي طلبات إجازة بعد</p>
            <Button
              onClick={() => setShowForm(true)}
              className="bg-primary hover:bg-primary-hover"
            >
              تقديم طلب إجازة
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            {requests.map((request) => (
              <div
                key={request.id}
                className="bg-white/60 p-6 rounded-2xl border border-white/50"
                data-testid={`my-leave-${request.id}`}
              >
                <div className="flex items-start justify-between mb-4">
                  <div>
                    <h3 className="font-bold text-slate-900 text-lg mb-2">{request.leave_type}</h3>
                    {getStatusBadge(request.status)}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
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
                </div>

                <div className="mb-4">
                  <p className="text-xs text-slate-500 mb-1">السبب</p>
                  <p className="text-slate-700">{request.reason}</p>
                </div>

                {request.rejection_reason && (
                  <div className="p-3 bg-red-50 rounded-2xl border border-red-200">
                    <p className="text-xs text-red-600 mb-1">سبب الرفض</p>
                    <p className="text-sm text-red-800">{request.rejection_reason}</p>
                  </div>
                )}

                {request.approver_name && (
                  <div className="mt-3">
                    <p className="text-xs text-slate-500">تمت الموافقة من قبل: {request.approver_name}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default MyLeavesPage;

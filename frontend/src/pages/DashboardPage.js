import React, { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import api from '../api/axios';
import KPICard from '../components/KPICard';
import { Users, UserCheck, Clock, CheckCircle, XCircle } from 'lucide-react';
import { toast } from 'sonner';

const DashboardPage = () => {
  const { user } = useAuth();
  const [kpis, setKpis] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchKPIs();
  }, []);

  const fetchKPIs = async () => {
    try {
      const response = await api.get('/dashboard/kpis');
      setKpis(response.data);
    } catch (error) {
      toast.error('فشل تحميل البيانات');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full min-h-[400px]" data-testid="dashboard-page">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-slate-600">جاري التحميل...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="dashboard-page">
      {/* Welcome Section */}
      <div className="glass-card p-6">
        <h1 className="text-3xl font-bold text-slate-900 font-heading mb-2" data-testid="welcome-message">
          مرحباً، {user?.full_name}
        </h1>
        <p className="text-slate-600">نظرة عامة على نظام إدارة الإجازات والزمنية</p>
      </div>

      {/* Leave Balance - Employee Only */}
      {user?.role === 'موظف' && (
        <div className="glass-card p-6" data-testid="leave-balance-card">
          <h2 className="text-xl font-bold text-slate-900 mb-4 font-heading">رصيد الإجازات</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white/60 p-4 rounded-2xl border border-white/50">
              <p className="text-sm text-slate-600 mb-1">الإجازات السنوية</p>
              <p className="text-2xl font-bold text-primary" data-testid="annual-leave-balance">
                {user?.leave_balances?.annual || 0} يوم
              </p>
            </div>
            <div className="bg-white/60 p-4 rounded-2xl border border-white/50">
              <p className="text-sm text-slate-600 mb-1">الإجازات المرضية</p>
              <p className="text-2xl font-bold text-success" data-testid="sick-leave-balance">
                {user?.leave_balances?.sick || 0} يوم
              </p>
            </div>
            <div className="bg-white/60 p-4 rounded-2xl border border-white/50">
              <p className="text-sm text-slate-600 mb-1">الإجازات الطارئة</p>
              <p className="text-2xl font-bold text-warning" data-testid="emergency-leave-balance">
                {user?.leave_balances?.emergency || 0} يوم
              </p>
            </div>
          </div>
        </div>
      )}

      {/* KPIs - For Managers and Admin */}
      {user?.role !== 'موظف' && (
        <div>
          <h2 className="text-xl font-bold text-slate-900 mb-4 font-heading">مؤشرات الأداء</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <KPICard
              title="إجمالي الموظفين"
              value={kpis?.total_employees ?? 0}
              icon={Users}
              color="primary"
              testId="kpi-total-employees"
            />
            <KPICard
              title="موظفون في إجازة"
              value={kpis?.employees_on_leave ?? 0}
              icon={UserCheck}
              color="success"
              testId="kpi-employees-on-leave"
            />
            <KPICard
              title="طلبات معلقة"
              value={kpis?.pending_requests ?? 0}
              icon={Clock}
              color="warning"
              testId="kpi-pending-requests"
            />
            <KPICard
              title="تمت الموافقة اليوم"
              value={kpis?.approved_today ?? 0}
              icon={CheckCircle}
              color="success"
              testId="kpi-approved-today"
            />
          </div>
        </div>
      )}

      {/* Quick Actions */}
      <div className="glass-card p-6">
        <h2 className="text-xl font-bold text-slate-900 mb-4 font-heading">إجراءات سريعة</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {user?.role === 'موظف' && (
            <a
              href="/my-leaves"
              className="p-4 bg-white/60 rounded-2xl border border-white/50 hover:bg-white/80 transition-colors text-center"
              data-testid="quick-action-request-leave"
            >
              <p className="font-semibold text-slate-900">تقديم طلب إجازة</p>
            </a>
          )}
          <a
            href="/leave-requests"
            className="p-4 bg-white/60 rounded-2xl border border-white/50 hover:bg-white/80 transition-colors text-center"
            data-testid="quick-action-view-requests"
          >
            <p className="font-semibold text-slate-900">عرض الطلبات</p>
          </a>
          <a
            href="/notifications"
            className="p-4 bg-white/60 rounded-2xl border border-white/50 hover:bg-white/80 transition-colors text-center"
            data-testid="quick-action-notifications"
          >
            <p className="font-semibold text-slate-900">التنبيهات</p>
          </a>
        </div>
      </div>
    </div>
  );
};

export default DashboardPage;

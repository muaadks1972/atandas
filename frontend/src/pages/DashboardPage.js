import React, { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import api from '../api/axios';
import KPICard from '../components/KPICard';
import { Users, UserCheck, Clock, CheckCircle, XCircle, History, Minus } from 'lucide-react';
import { toast } from 'sonner';

const DashboardPage = () => {
  const { user } = useAuth();
  const [kpis, setKpis] = useState(null);
  const [loading, setLoading] = useState(true);
  const [history, setHistory] = useState(null);

  useEffect(() => {
    fetchKPIs();
    if (user?.role === 'موظف') fetchHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  const fetchHistory = async () => {
    try {
      const res = await api.get('/leave-requests/balance-history');
      setHistory(res.data);
    } catch (err) {
      console.debug('Balance history unavailable:', err?.message);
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
      <div className="glass-card p-4 sm:p-6">
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 font-heading mb-2" data-testid="welcome-message">
          مرحباً، {user?.full_name}
        </h1>
        <p className="text-sm sm:text-base text-slate-600">نظرة عامة على نظام إدارة الإجازات والزمنية</p>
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

      {/* Balance History - Employee Only */}
      {user?.role === 'موظف' && history && (
        <div className="glass-card p-6" data-testid="balance-history-card">
          <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 font-heading flex items-center gap-2">
              <History className="text-primary" size={22} /> سجل الخصومات ({history.year})
            </h2>
            <div className="flex gap-3">
              <span className="px-3 py-1 rounded-full bg-red-100 text-red-700 text-sm font-semibold" data-testid="history-total-deducted">
                إجمالي الأيام المخصومة: {history.total_deducted}
              </span>
              <span className="px-3 py-1 rounded-full bg-primary/10 text-primary text-sm font-semibold" data-testid="history-current-balance">
                الرصيد الحالي: {history.current_balance} يوم
              </span>
            </div>
          </div>
          {history.events.length === 0 ? (
            <p className="text-slate-500 text-center py-6">لا توجد خصومات هذا العام</p>
          ) : (
            <div className="space-y-2 max-h-[280px] overflow-y-auto pe-2">
              {history.events.map((e, idx) => (
                <div key={`${e.date || 'evt'}-${e.type || 't'}-${idx}`} className="flex items-start gap-3 bg-white/60 dark:bg-slate-800/40 border border-white/60 dark:border-slate-700 rounded-2xl p-3" data-testid={`history-event-${idx}`}>
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${e.type === 'early_departure' ? 'bg-amber-100 text-amber-700' : 'bg-red-100 text-red-700'}`}>
                    <Minus size={16} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-slate-900 dark:text-slate-100 text-sm">{e.reason}</p>
                    {e.detail && <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{e.detail}</p>}
                    <p className="text-xs text-slate-400 mt-1">{e.date}</p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-red-100 text-red-700 text-xs font-bold flex-shrink-0">
                    -{e.days_deducted} يوم
                  </span>
                </div>
              ))}
            </div>
          )}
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
      <div className="glass-card p-4 sm:p-6">
        <h2 className="text-lg sm:text-xl font-bold text-slate-900 mb-3 sm:mb-4 font-heading">إجراءات سريعة</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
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
          {['رئيس_شعبة','رئيس_قسم','إدارة_عليا','مدير_نظام','إدارية_شعبة','إدارية_قسم'].includes(user?.role) && (
            <a
              href="/reports"
              className="p-4 bg-primary/10 rounded-2xl border border-primary/30 hover:bg-primary/20 transition-colors text-center"
              data-testid="quick-action-reports"
            >
              <p className="font-semibold text-primary">التقارير</p>
              <p className="text-xs text-slate-500 mt-1">إجازات • حضور • مغادرات مبكرة</p>
            </a>
          )}
          {['رئيس_شعبة','رئيس_قسم','إدارة_عليا','إدارية_شعبة','إدارية_قسم'].includes(user?.role) && (
            <a
              href="/department-manage"
              className="p-4 bg-indigo-50 rounded-2xl border border-indigo-200 hover:bg-indigo-100 transition-colors text-center"
              data-testid="quick-action-manage-unit"
            >
              <p className="font-semibold text-indigo-700">إدارة الوحدة</p>
              <p className="text-xs text-slate-500 mt-1">موظفو القسم / الشعبة وطلباتهم</p>
            </a>
          )}
          {['إدارية_شعبة','إدارية_قسم','إدارة_عليا','مدير_نظام'].includes(user?.role) && (
            <a
              href="/submit-leave"
              className="p-4 bg-emerald-50 rounded-2xl border border-emerald-200 hover:bg-emerald-100 transition-colors text-center"
              data-testid="quick-action-submit-leave"
            >
              <p className="font-semibold text-emerald-700">تقديم إجازة لموظفين</p>
              <p className="text-xs text-slate-500 mt-1">تقديم فردي أو جماعي</p>
            </a>
          )}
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

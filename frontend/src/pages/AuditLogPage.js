import React, { useEffect, useState } from 'react';
import api from '../api/axios';
import { toast } from 'sonner';
import { Shield, Search, Filter, Clock, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const AuditLogPage = () => {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ search: '', action: '', date_from: '', date_to: '' });

  useEffect(() => { fetchLogs(); }, []);

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      Object.entries(filters).forEach(([k, v]) => { if (v) params.append(k, v); });
      const res = await api.get(`/audit-logs${params.toString() ? '?' + params.toString() : ''}`);
      setLogs(res.data.logs || []);
    } catch (error) {
      toast.error(error.response?.data?.detail || 'فشل تحميل سجل التدقيق');
    } finally {
      setLoading(false);
    }
  };

  const actionColors = {
    'تسجيل_دخول': 'bg-success/10 text-success',
    'محاولة_تسجيل_دخول_فاشلة': 'bg-danger/10 text-danger',
    'موافقة_إجازة': 'bg-success/10 text-success',
    'رفض_إجازة': 'bg-danger/10 text-danger',
    'طلب_إجازة_جديد': 'bg-info/10 text-info',
    'إضافة_موظف': 'bg-primary/10 text-primary',
    'حذف_قسم': 'bg-warning/10 text-warning',
    'حذف_شعبة': 'bg-warning/10 text-warning',
  };

  const getActionColor = (action) => {
    for (const key in actionColors) {
      if (action.includes(key.replace(/_/g, '_')) || action === key) return actionColors[key];
    }
    return 'bg-slate-100 text-slate-700';
  };

  const formatTs = (ts) => {
    if (!ts) return '—';
    try {
      return new Date(ts).toLocaleString('ar-EG', {
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit'
      });
    } catch { return ts; }
  };

  return (
    <div className="space-y-6" data-testid="audit-log-page">
      <div className="glass-card p-6">
        <div className="flex items-center gap-3">
          <div className="w-14 h-14 rounded-2xl bg-danger/10 text-danger flex items-center justify-center">
            <Shield size={28} />
          </div>
          <div>
            <h1 className="text-3xl font-bold text-slate-900 font-heading">سجل التدقيق</h1>
            <p className="text-slate-600">جميع العمليات والتغييرات في النظام</p>
          </div>
        </div>
      </div>

      <div className="glass-card p-6">
        <h2 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
          <Filter className="text-primary" size={20} /> الفلترة والبحث
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
          <div className="lg:col-span-2">
            <Label className="font-semibold mb-2 block">بحث في العمليات والتفاصيل</Label>
            <div className="relative">
              <Search className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
              <Input
                value={filters.search}
                onChange={(e) => setFilters({ ...filters, search: e.target.value })}
                placeholder="بحث في السجل..."
                className="pr-10"
                data-testid="audit-search-input"
              />
            </div>
          </div>
          <div>
            <Label className="font-semibold mb-2 block">من تاريخ</Label>
            <Input type="date" value={filters.date_from} onChange={(e) => setFilters({ ...filters, date_from: e.target.value })} data-testid="audit-date-from" />
          </div>
          <div>
            <Label className="font-semibold mb-2 block">إلى تاريخ</Label>
            <Input type="date" value={filters.date_to} onChange={(e) => setFilters({ ...filters, date_to: e.target.value })} data-testid="audit-date-to" />
          </div>
        </div>
        <div className="flex gap-2">
          <Button onClick={fetchLogs} className="bg-primary hover:bg-primary-hover" data-testid="apply-audit-filters">
            <Filter className="ms-2" size={16} /> تطبيق الفلترة
          </Button>
          <Button onClick={() => { setFilters({ search: '', action: '', date_from: '', date_to: '' }); setTimeout(fetchLogs, 100); }} variant="outline">
            مسح
          </Button>
        </div>
      </div>

      <div className="glass-card p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Clock className="text-primary" size={20} /> النتائج
          </h2>
          <span className="px-3 py-1 bg-primary/10 text-primary rounded-full text-sm font-semibold" data-testid="audit-results-count">
            {logs.length} سجل
          </span>
        </div>

        {loading ? (
          <div className="text-center py-8"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div></div>
        ) : logs.length === 0 ? (
          <p className="text-slate-500 text-center py-8">لا توجد سجلات مطابقة</p>
        ) : (
          <div className="space-y-3 max-h-[600px] overflow-y-auto">
            {logs.map((log, idx) => (
              <div key={log.id || `${log.timestamp || idx}-${log.action || ''}`} className="bg-white/60 p-4 rounded-2xl border border-white/50 hover:bg-white/80 transition-colors" data-testid={`audit-log-${idx}`}>
                <div className="flex items-start justify-between mb-2 flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <span className={`px-3 py-1 rounded-full text-xs font-semibold ${getActionColor(log.action)}`}>
                      {log.action}
                    </span>
                    <div className="flex items-center gap-1 text-sm text-slate-600">
                      <User size={14} /> <span>{log.user_name}</span>
                    </div>
                  </div>
                  <div className="text-xs text-slate-500 flex items-center gap-1">
                    <Clock size={12} /> {formatTs(log.timestamp)}
                  </div>
                </div>
                <p className="text-slate-700 text-sm">{log.details}</p>
                {log.ip_address && (
                  <p className="text-xs text-slate-400 mt-1">IP: {log.ip_address}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default AuditLogPage;

import React, { useEffect, useState } from 'react';
import api from '../api/axios';
import { toast } from 'sonner';
import { Clock, LogOut, Calendar, CheckCircle, Info, Send, FileText, Hourglass } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';

const EARLY_DEPARTURE_TYPE = 'مغادرة_مبكرة';

const AttendancePage = () => {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [reason, setReason] = useState('');
  const [hours, setHours] = useState('1');
  const [submitting, setSubmitting] = useState(false);
  const [summary, setSummary] = useState(null);

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => { fetchData(); }, []);

  const fetchData = async () => {
    try {
      const [reqRes, sumRes] = await Promise.all([
        api.get('/leave-requests'),
        api.get('/leave-requests/early-departure-summary').catch(() => ({ data: null })),
      ]);
      const filtered = (reqRes.data || []).filter(r => r.leave_type === EARLY_DEPARTURE_TYPE);
      setHistory(filtered);
      setSummary(sumRes.data);
    } catch (error) {
      toast.error('فشل تحميل البيانات');
    } finally {
      setLoading(false);
    }
  };

  const submitEarlyDeparture = async () => {
    const hoursNum = parseFloat(hours);
    if (!hoursNum || hoursNum <= 0 || hoursNum > 8) {
      toast.error('عدد الساعات يجب أن يكون بين 0.5 و 8');
      return;
    }
    setSubmitting(true);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const payload = {
        leave_type: EARLY_DEPARTURE_TYPE,
        start_date: today,
        end_date: today,
        days_count: 0,
        hours: hoursNum,
      };
      if (reason.trim()) payload.reason = reason.trim();
      await api.post('/leave-requests', payload);
      toast.success('تم إرسال طلب المغادرة المبكرة إلى المدير');
      setReason('');
      setHours('1');
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.detail || 'فشل إرسال الطلب');
    } finally {
      setSubmitting(false);
    }
  };

  const formatTime = (isoString) => {
    if (!isoString) return '—';
    return new Date(isoString).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  };
  const formatDate = (isoString) => {
    if (!isoString) return '—';
    return new Date(isoString).toLocaleDateString('ar-EG', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  };
  const statusStyle = (s) => {
    if (s === 'موافقة_نهائية') return 'bg-emerald-100 text-emerald-700';
    if (s === 'مرفوض') return 'bg-red-100 text-red-700';
    if (s === 'قيد_الانتظار' || s === 'موافقة_المدير' || s === 'موافقة_القسم') return 'bg-amber-100 text-amber-700';
    return 'bg-slate-100 text-slate-600';
  };
  const statusLabel = (s) => (s || '').replace(/_/g, ' ');

  if (loading) {
    return <div className="flex items-center justify-center h-full"><div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div></div>;
  }

  return (
    <div className="space-y-6" data-testid="attendance-page">
      <div className="glass-card p-6">
        <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-100 font-heading mb-2">طلب مغادرة مبكرة</h1>
        <p className="text-slate-600 dark:text-slate-400">قدّم طلب مغادرة مبكرة إلى مديرك — يُسجَّل وقت التقديم كوقت المغادرة الفعلي</p>
      </div>

      <div className="glass-card p-8 text-center">
        <p className="text-slate-500 dark:text-slate-400 mb-2">وقت المغادرة (سيُسجَّل تلقائياً)</p>
        <div className="text-6xl font-bold text-primary font-mono mb-4" data-testid="live-clock">
          {currentTime.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
        </div>
        <p className="text-slate-600 dark:text-slate-400">{formatDate(currentTime.toISOString())}</p>
      </div>

      <div className="glass-card p-6 bg-blue-50/50 dark:bg-blue-900/20 border border-blue-200/50 dark:border-blue-800/50 flex items-start gap-3">
        <Info className="text-blue-600 dark:text-blue-300 flex-shrink-0 mt-0.5" size={20} />
        <div>
          <p className="font-semibold text-blue-900 dark:text-blue-200 text-sm mb-1">كيف تُحسب المغادرة المبكرة؟</p>
          <p className="text-blue-800 dark:text-blue-300 text-sm">
            لا يُخصم يوم كامل لكل طلب. بدلاً من ذلك، تُجمع ساعات المغادرة خلال الشهر، وعن كل 7 ساعات مُعتمدة يُخصم يوم واحد من رصيدك السنوي.
          </p>
        </div>
      </div>

      {summary && (
        <div className="glass-card p-6 border border-primary/30" data-testid="early-departure-summary">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-12 h-12 rounded-2xl flex items-center justify-center bg-primary/10 text-primary">
              <Hourglass size={22} />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 dark:text-slate-100">ملخّص هذا الشهر ({summary.month})</h3>
              <p className="text-sm text-slate-600 dark:text-slate-400">القاعدة: كل {summary.hours_per_leave_day} ساعات = يوم واحد من الرصيد</p>
            </div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 p-4 text-center">
              <p className="text-xs text-emerald-700 dark:text-emerald-300 mb-1">ساعات معتمدة</p>
              <p className="text-2xl font-bold text-emerald-800 dark:text-emerald-200" data-testid="summary-approved-hours">{summary.approved_hours}</p>
            </div>
            <div className="rounded-2xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 p-4 text-center">
              <p className="text-xs text-amber-700 dark:text-amber-300 mb-1">ساعات قيد الموافقة</p>
              <p className="text-2xl font-bold text-amber-800 dark:text-amber-200" data-testid="summary-pending-hours">{summary.pending_hours}</p>
            </div>
            <div className="rounded-2xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 p-4 text-center">
              <p className="text-xs text-red-700 dark:text-red-300 mb-1">أيام مخصومة</p>
              <p className="text-2xl font-bold text-red-800 dark:text-red-200" data-testid="summary-deducted-days">{summary.deducted_days}</p>
            </div>
            <div className="rounded-2xl bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 p-4 text-center">
              <p className="text-xs text-blue-700 dark:text-blue-300 mb-1">ساعات حتى الخصم القادم</p>
              <p className="text-2xl font-bold text-blue-800 dark:text-blue-200" data-testid="summary-hours-until-next">{summary.hours_until_next_day}</p>
            </div>
          </div>
        </div>
      )}

      <div className="glass-card p-6 border-2 border-primary/30">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-14 h-14 rounded-2xl flex items-center justify-center bg-primary/10 text-primary">
            <LogOut size={28} />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 dark:text-slate-100 text-lg">تقديم طلب المغادرة</h3>
            <p className="text-sm text-slate-600 dark:text-slate-400">يُرسل الطلب مباشرة للمدير المباشر</p>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-2 text-sm">
              عدد ساعات المغادرة *
            </label>
            <Input
              type="number"
              min="0.5"
              max="8"
              step="0.5"
              value={hours}
              onChange={(e) => setHours(e.target.value)}
              className="input-glass"
              data-testid="early-departure-hours"
              placeholder="مثال: 2"
            />
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">بين 0.5 و 8 ساعات</p>
          </div>
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-2 text-sm">
              السبب <span className="text-xs text-slate-500">(اختياري)</span>
            </label>
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="مثال: مراجعة طبية، ظرف عائلي..." className="input-glass" data-testid="early-departure-reason" rows={2} />
          </div>
        </div>
        <Button onClick={submitEarlyDeparture} disabled={submitting} className="w-full bg-primary hover:bg-primary/90 text-white" data-testid="submit-early-departure">
          <Send className="ms-2" size={18} /> {submitting ? 'جاري الإرسال...' : 'تقديم الطلب الآن'}
        </Button>
      </div>

      <div className="glass-card p-6">
        <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 mb-4 font-heading flex items-center gap-2">
          <Calendar className="text-primary" size={22} /> سجل طلبات المغادرة ({history.length})
        </h2>
        {history.length === 0 ? (
          <p className="text-slate-500 dark:text-slate-400 text-center py-6">لم تُقدّم أي طلب مغادرة بعد</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700">
                  <th className="text-right py-3 px-3 font-semibold text-slate-700 dark:text-slate-200">التاريخ</th>
                  <th className="text-right py-3 px-3 font-semibold text-slate-700 dark:text-slate-200">وقت التقديم / المغادرة</th>
                  <th className="text-right py-3 px-3 font-semibold text-slate-700 dark:text-slate-200">الساعات</th>
                  <th className="text-right py-3 px-3 font-semibold text-slate-700 dark:text-slate-200">السبب</th>
                  <th className="text-right py-3 px-3 font-semibold text-slate-700 dark:text-slate-200">الحالة</th>
                </tr>
              </thead>
              <tbody>
                {history.map((r) => (
                  <tr key={r.id} className="border-b border-slate-100 dark:border-slate-800 hover:bg-white/40 dark:hover:bg-slate-800/40" data-testid={`departure-row-${r.id}`}>
                    <td className="py-2 px-3 text-slate-800 dark:text-slate-200">{r.start_date}</td>
                    <td className="py-2 px-3 font-mono text-slate-700 dark:text-slate-300">{formatTime(r.created_at)}</td>
                    <td className="py-2 px-3 font-mono font-semibold text-primary">{r.hours ?? '—'}</td>
                    <td className="py-2 px-3 text-slate-600 dark:text-slate-400">{r.reason || '—'}</td>
                    <td className="py-2 px-3"><span className={`px-2 py-1 rounded-full text-xs font-semibold ${statusStyle(r.status)}`}>{statusLabel(r.status)}</span></td>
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

export default AttendancePage;

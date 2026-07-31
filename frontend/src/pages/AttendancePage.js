import React, { useEffect, useState } from 'react';
import api from '../api/axios';
import { toast } from 'sonner';
import { Clock, LogOut, Calendar, CheckCircle, Info, Send, FileText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

const EARLY_DEPARTURE_TYPE = 'مغادرة_مبكرة';

const AttendancePage = () => {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => { fetchData(); }, []);

  const fetchData = async () => {
    try {
      const res = await api.get('/leave-requests');
      // Filter to early departure requests where the current user is employee
      const filtered = (res.data || []).filter(r => r.leave_type === EARLY_DEPARTURE_TYPE);
      setHistory(filtered);
    } catch (error) {
      toast.error('فشل تحميل البيانات');
    } finally {
      setLoading(false);
    }
  };

  const submitEarlyDeparture = async () => {
    setSubmitting(true);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const payload = {
        leave_type: EARLY_DEPARTURE_TYPE,
        start_date: today,
        end_date: today,
        days_count: 1,
      };
      if (reason.trim()) payload.reason = reason.trim();
      await api.post('/leave-requests', payload);
      toast.success('تم إرسال طلب المغادرة المبكرة إلى المدير');
      setReason('');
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
          <p className="font-semibold text-blue-900 dark:text-blue-200 text-sm mb-1">كيف يعمل هذا الطلب؟</p>
          <p className="text-blue-800 dark:text-blue-300 text-sm">
            بمجرد الضغط على "تقديم الطلب"، يُرسَل الطلب إلى مديرك المباشر ويعتبر وقت التقديم هو وقت مغادرتك الفعلية.
            لن يُخصم هذا الطلب من رصيدك السنوي، وستصلك إشعارات تلقائية عند موافقة أي مدير على الطلب.
          </p>
        </div>
      </div>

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
        <div className="mb-4">
          <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-2 text-sm">
            السبب <span className="text-xs text-slate-500">(اختياري)</span>
          </label>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="مثال: مراجعة طبية، ظرف عائلي..." className="input-glass" data-testid="early-departure-reason" />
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
                  <th className="text-right py-3 px-3 font-semibold text-slate-700 dark:text-slate-200">السبب</th>
                  <th className="text-right py-3 px-3 font-semibold text-slate-700 dark:text-slate-200">الحالة</th>
                </tr>
              </thead>
              <tbody>
                {history.map((r) => (
                  <tr key={r.id} className="border-b border-slate-100 dark:border-slate-800 hover:bg-white/40 dark:hover:bg-slate-800/40" data-testid={`departure-row-${r.id}`}>
                    <td className="py-2 px-3 text-slate-800 dark:text-slate-200">{r.start_date}</td>
                    <td className="py-2 px-3 font-mono text-slate-700 dark:text-slate-300">{formatTime(r.created_at)}</td>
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

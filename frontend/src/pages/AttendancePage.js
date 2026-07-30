import React, { useEffect, useState } from 'react';
import api from '../api/axios';
import { toast } from 'sonner';
import { Clock, LogOut, Calendar, CheckCircle, Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

const AttendancePage = () => {
  const [today, setToday] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => { fetchData(); }, []);

  const fetchData = async () => {
    try {
      const [todayRes, myRes] = await Promise.all([
        api.get('/attendance/today'),
        api.get('/attendance/my')
      ]);
      setToday(todayRes.data);
      setHistory(myRes.data);
    } catch (error) {
      toast.error('فشل تحميل بيانات الحضور');
    } finally {
      setLoading(false);
    }
  };

  const checkOut = async () => {
    setSubmitting(true);
    try {
      await api.post('/attendance/check-out', { notes });
      toast.success('تم تسجيل الانصراف بنجاح');
      setNotes('');
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.detail || 'فشل تسجيل الانصراف');
    } finally {
      setSubmitting(false);
    }
  };

  const formatTime = (isoString) => {
    if (!isoString) return '—';
    const d = new Date(isoString);
    return d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  };

  const formatDate = (isoString) => {
    if (!isoString) return '—';
    return new Date(isoString).toLocaleDateString('ar-EG', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  };

  const sourceLabel = (src) => {
    if (src === 'طلب_إجازة') return 'تلقائي - طلب إجازة';
    if (src === 'يدوي') return 'يدوي';
    return '—';
  };

  if (loading) {
    return <div className="flex items-center justify-center h-full"><div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div></div>;
  }

  const hasCheckedOut = !!today?.check_out;

  return (
    <div className="space-y-6" data-testid="attendance-page">
      <div className="glass-card p-6">
        <h1 className="text-3xl font-bold text-slate-900 font-heading mb-2">الزمنية والانصراف</h1>
        <p className="text-slate-600">تسجيل وقت الانصراف اليومي - يتم تلقائياً عند إرسال طلب إجازة</p>
      </div>

      <div className="glass-card p-8 text-center">
        <p className="text-slate-500 mb-2">الوقت الآن</p>
        <div className="text-6xl font-bold text-primary font-mono mb-4" data-testid="live-clock">
          {currentTime.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
        </div>
        <p className="text-slate-600">{formatDate(currentTime.toISOString())}</p>
      </div>

      <div className="glass-card p-6 bg-blue-50/50 border border-blue-200/50 flex items-start gap-3">
        <Info className="text-blue-600 flex-shrink-0 mt-0.5" size={20} />
        <div>
          <p className="font-semibold text-blue-900 text-sm mb-1">ملاحظة مهمة</p>
          <p className="text-blue-800 text-sm">
            عند تقديمك طلب إجازة سيتم تسجيل انصرافك اليومي تلقائياً بنفس اللحظة، وسيظهر في سجلك أدناه.
            كما يمكنك تسجيل الانصراف يدوياً في حال عدم وجود طلب إجازة.
          </p>
        </div>
      </div>

      <div className={`glass-card p-6 border-2 ${hasCheckedOut ? 'border-info/40' : 'border-transparent'}`}>
        <div className="flex items-center gap-3 mb-4">
          <div className={`w-14 h-14 rounded-2xl flex items-center justify-center ${hasCheckedOut ? 'bg-info/20 text-info' : 'bg-primary/10 text-primary'}`}>
            <LogOut size={28} />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 text-lg">تسجيل الانصراف</h3>
            <p className="text-sm text-slate-600">وقت نهاية دوامك اليومي</p>
          </div>
        </div>
        {hasCheckedOut ? (
          <div className="bg-info/5 rounded-2xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <CheckCircle className="text-info" size={20} />
              <span className="font-mono text-lg" data-testid="checkout-time">{formatTime(today.check_out)}</span>
            </div>
            <p className="text-xs text-slate-600">
              المصدر: <span className="font-semibold text-primary">{sourceLabel(today.check_out_source)}</span>
            </p>
          </div>
        ) : (
          <>
            <div className="mb-4">
              <label className="block font-semibold text-slate-700 mb-2 text-sm">ملاحظات (اختياري)</label>
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="أي ملاحظات..." className="input-glass" data-testid="checkout-notes" />
            </div>
            <Button onClick={checkOut} disabled={submitting} className="w-full bg-info hover:bg-info/90 text-white" data-testid="check-out-button">
              <LogOut className="ms-2" size={18} /> {submitting ? 'جاري التسجيل...' : 'تسجيل الانصراف الآن'}
            </Button>
          </>
        )}
      </div>

      <div className="glass-card p-6">
        <h2 className="text-xl font-bold text-slate-900 mb-4 font-heading flex items-center gap-2">
          <Calendar className="text-primary" size={22} /> السجل الأخير ({history.length})
        </h2>
        {history.length === 0 ? (
          <p className="text-slate-500 text-center py-6">لا يوجد سجل انصراف بعد</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200">
                  <th className="text-right py-3 px-3 font-semibold text-slate-700">التاريخ</th>
                  <th className="text-right py-3 px-3 font-semibold text-slate-700">وقت الانصراف</th>
                  <th className="text-right py-3 px-3 font-semibold text-slate-700">المصدر</th>
                  <th className="text-right py-3 px-3 font-semibold text-slate-700">حالة البصمة</th>
                </tr>
              </thead>
              <tbody>
                {history.map((r) => (
                  <tr key={r.id} className="border-b border-slate-100 hover:bg-white/40" data-testid={`att-row-${r.id}`}>
                    <td className="py-2 px-3 text-slate-800">{r.date}</td>
                    <td className="py-2 px-3 font-mono text-slate-700">{formatTime(r.check_out)}</td>
                    <td className="py-2 px-3">
                      <span className={`px-2 py-1 rounded-full text-xs ${r.check_out_source === 'طلب_إجازة' ? 'bg-primary/10 text-primary' : 'bg-slate-100 text-slate-700'}`}>
                        {sourceLabel(r.check_out_source)}
                      </span>
                    </td>
                    <td className="py-2 px-3">
                      <span className={`px-2 py-1 rounded-full text-xs ${r.verified_by_fingerprint ? 'bg-success/10 text-success' : 'bg-slate-100 text-slate-600'}`}>
                        {r.verified_by_fingerprint ? 'مطابقة' : 'بانتظار البصمة'}
                      </span>
                    </td>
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

import React, { useEffect, useState } from 'react';
import api from '../api/axios';
import { toast } from 'sonner';
import { Clock, LogIn, LogOut, Calendar, CheckCircle } from 'lucide-react';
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

  const checkIn = async () => {
    setSubmitting(true);
    try {
      await api.post('/attendance/check-in', { notes });
      toast.success('تم تسجيل الحضور بنجاح');
      setNotes('');
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.detail || 'فشل تسجيل الحضور');
    } finally {
      setSubmitting(false);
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

  const workDuration = () => {
    if (!today?.check_in) return null;
    const start = new Date(today.check_in);
    const end = today.check_out ? new Date(today.check_out) : currentTime;
    const diffMs = end - start;
    const hours = Math.floor(diffMs / 3600000);
    const mins = Math.floor((diffMs % 3600000) / 60000);
    return `${hours} ساعة و ${mins} دقيقة`;
  };

  if (loading) {
    return <div className="flex items-center justify-center h-full"><div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div></div>;
  }

  const hasCheckedIn = !!today?.check_in;
  const hasCheckedOut = !!today?.check_out;

  return (
    <div className="space-y-6" data-testid="attendance-page">
      <div className="glass-card p-6">
        <h1 className="text-3xl font-bold text-slate-900 font-heading mb-2">الزمنية والحضور</h1>
        <p className="text-slate-600">تسجيل الحضور والانصراف اليومي</p>
      </div>

      <div className="glass-card p-8 text-center">
        <p className="text-slate-500 mb-2">الوقت الآن</p>
        <div className="text-6xl font-bold text-primary font-mono mb-4" data-testid="live-clock">
          {currentTime.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
        </div>
        <p className="text-slate-600">{formatDate(currentTime.toISOString())}</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className={`glass-card p-6 border-2 ${hasCheckedIn ? 'border-success/40' : 'border-transparent'}`}>
          <div className="flex items-center gap-3 mb-4">
            <div className={`w-14 h-14 rounded-2xl flex items-center justify-center ${hasCheckedIn ? 'bg-success/20 text-success' : 'bg-primary/10 text-primary'}`}>
              <LogIn size={28} />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-lg">تسجيل الحضور</h3>
              <p className="text-sm text-slate-600">وقت البدء اليومي</p>
            </div>
          </div>
          {hasCheckedIn ? (
            <div className="bg-success/5 rounded-2xl p-4 flex items-center gap-2">
              <CheckCircle className="text-success" size={20} />
              <span className="font-mono text-lg" data-testid="checkin-time">{formatTime(today.check_in)}</span>
            </div>
          ) : (
            <Button onClick={checkIn} disabled={submitting} className="w-full bg-primary hover:bg-primary-hover" data-testid="check-in-button">
              <LogIn className="ms-2" size={18} /> تسجيل الحضور الآن
            </Button>
          )}
        </div>

        <div className={`glass-card p-6 border-2 ${hasCheckedOut ? 'border-info/40' : 'border-transparent'}`}>
          <div className="flex items-center gap-3 mb-4">
            <div className={`w-14 h-14 rounded-2xl flex items-center justify-center ${hasCheckedOut ? 'bg-info/20 text-info' : 'bg-slate-100 text-slate-600'}`}>
              <LogOut size={28} />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-lg">تسجيل الانصراف</h3>
              <p className="text-sm text-slate-600">وقت الانتهاء اليومي</p>
            </div>
          </div>
          {hasCheckedOut ? (
            <div className="bg-info/5 rounded-2xl p-4 flex items-center gap-2">
              <CheckCircle className="text-info" size={20} />
              <span className="font-mono text-lg" data-testid="checkout-time">{formatTime(today.check_out)}</span>
            </div>
          ) : (
            <Button onClick={checkOut} disabled={submitting || !hasCheckedIn} className="w-full bg-info hover:bg-info/90 text-white" data-testid="check-out-button">
              <LogOut className="ms-2" size={18} /> تسجيل الانصراف الآن
            </Button>
          )}
        </div>
      </div>

      {hasCheckedIn && !hasCheckedOut && (
        <div className="glass-card p-6 text-center bg-gradient-to-r from-primary/5 to-secondary/5">
          <Clock className="mx-auto mb-2 text-primary" size={32} />
          <p className="text-slate-600 text-sm">مدة العمل حتى الآن</p>
          <p className="text-2xl font-bold text-primary mt-2" data-testid="work-duration">{workDuration()}</p>
        </div>
      )}

      {!hasCheckedOut && (
        <div className="glass-card p-6">
          <label className="block font-semibold text-slate-700 mb-2">ملاحظات (اختياري)</label>
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="أي ملاحظات..." className="input-glass" />
        </div>
      )}

      <div className="glass-card p-6">
        <h2 className="text-xl font-bold text-slate-900 mb-4 font-heading flex items-center gap-2">
          <Calendar className="text-primary" size={22} /> السجل الأخير ({history.length})
        </h2>
        {history.length === 0 ? (
          <p className="text-slate-500 text-center py-6">لا يوجد سجل حضور بعد</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200">
                  <th className="text-right py-3 px-3 font-semibold text-slate-700">التاريخ</th>
                  <th className="text-right py-3 px-3 font-semibold text-slate-700">الحضور</th>
                  <th className="text-right py-3 px-3 font-semibold text-slate-700">الانصراف</th>
                  <th className="text-right py-3 px-3 font-semibold text-slate-700">حالة البصمة</th>
                </tr>
              </thead>
              <tbody>
                {history.map((r) => (
                  <tr key={r.id} className="border-b border-slate-100 hover:bg-white/40">
                    <td className="py-2 px-3 text-slate-800">{r.date}</td>
                    <td className="py-2 px-3 font-mono text-slate-700">{formatTime(r.check_in)}</td>
                    <td className="py-2 px-3 font-mono text-slate-700">{formatTime(r.check_out)}</td>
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

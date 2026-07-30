import React, { useState } from 'react';
import api from '../api/axios';
import { useAuth } from '../contexts/AuthContext';
import { toast } from 'sonner';
import { Lock, KeyRound, Mail, ShieldCheck, Eye, EyeOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const ChangePasswordPage = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'مدير_نظام';
  const [current, setCurrent] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirm, setConfirm] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpMeta, setOtpMeta] = useState(null);
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [requesting, setRequesting] = useState(false);

  const requestOtp = async () => {
    setRequesting(true);
    try {
      const res = await api.post('/auth/password/otp');
      setOtpSent(true);
      setOtpMeta(res.data);
      if (res.data.mocked) {
        toast.info(`الوضع التجريبي: رمز OTP هو ${res.data.dev_code}`, { duration: 15000 });
      } else {
        toast.success(`تم إرسال الرمز إلى ${res.data.recipient}`);
      }
    } catch (error) {
      toast.error(error.response?.data?.detail || 'فشل إرسال رمز التحقق');
    } finally {
      setRequesting(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    if (newPass !== confirm) { toast.error('كلمتا المرور غير متطابقتان'); return; }
    if (newPass.length < 6) { toast.error('كلمة المرور يجب أن تكون 6 أحرف على الأقل'); return; }
    if (isAdmin && !otp) { toast.error('أدخل رمز التحقق'); return; }
    setLoading(true);
    try {
      await api.post('/auth/password/change', {
        current_password: current, new_password: newPass, otp_code: isAdmin ? otp : undefined
      });
      toast.success('تم تغيير كلمة المرور بنجاح');
      setCurrent(''); setNewPass(''); setConfirm(''); setOtp(''); setOtpSent(false); setOtpMeta(null);
    } catch (error) {
      toast.error(error.response?.data?.detail || 'فشل التغيير');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl mx-auto" data-testid="change-password-page">
      <div className="glass-card p-6 dark:bg-slate-800/60 dark:border-slate-700">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary">
            <Lock size={22} />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-heading">تغيير كلمة المرور</h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {isAdmin ? 'يتطلب حساب مدير النظام رمز تحقق يُرسل إلى البريد المسجل' : 'حدّث كلمة المرور الخاصة بك بأمان'}
            </p>
          </div>
        </div>
      </div>

      <form onSubmit={submit} className="glass-card p-6 space-y-5 dark:bg-slate-800/60 dark:border-slate-700">
        <div>
          <Label className="font-semibold mb-2 block dark:text-slate-200">كلمة المرور الحالية <span className="text-danger">*</span></Label>
          <div className="relative">
            <Input type={showPwd ? 'text' : 'password'} value={current} onChange={(e) => setCurrent(e.target.value)} className="input-glass dark:bg-slate-900/50 dark:text-slate-100 dark:border-slate-700 pe-10" data-testid="current-password-input" />
            <button type="button" onClick={() => setShowPwd(!showPwd)} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-primary">
              {showPwd ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
        </div>

        <div>
          <Label className="font-semibold mb-2 block dark:text-slate-200">كلمة المرور الجديدة <span className="text-danger">*</span></Label>
          <Input type={showPwd ? 'text' : 'password'} value={newPass} onChange={(e) => setNewPass(e.target.value)} className="input-glass dark:bg-slate-900/50 dark:text-slate-100 dark:border-slate-700" data-testid="new-password-input" />
          <p className="text-xs text-slate-500 mt-1">على الأقل 6 أحرف</p>
        </div>

        <div>
          <Label className="font-semibold mb-2 block dark:text-slate-200">تأكيد كلمة المرور الجديدة <span className="text-danger">*</span></Label>
          <Input type={showPwd ? 'text' : 'password'} value={confirm} onChange={(e) => setConfirm(e.target.value)} className="input-glass dark:bg-slate-900/50 dark:text-slate-100 dark:border-slate-700" data-testid="confirm-password-input" />
        </div>

        {isAdmin && (
          <div className="bg-primary/5 dark:bg-primary/10 border border-primary/20 rounded-2xl p-4">
            <div className="flex items-center gap-2 mb-3">
              <ShieldCheck className="text-primary" size={18} />
              <span className="font-bold text-primary text-sm">التحقق الثنائي</span>
            </div>
            {!otpSent ? (
              <div>
                <p className="text-xs text-slate-600 dark:text-slate-300 mb-3 flex items-center gap-2">
                  <Mail size={14} /> سيتم إرسال رمز مكون من 6 أرقام إلى البريد المسجل
                </p>
                <Button type="button" onClick={requestOtp} disabled={requesting} className="bg-primary hover:bg-primary-hover w-full" data-testid="request-otp-button">
                  <KeyRound className="ms-2" size={16} /> {requesting ? 'جاري الإرسال...' : 'إرسال رمز التحقق'}
                </Button>
              </div>
            ) : (
              <div>
                <p className="text-xs text-slate-600 dark:text-slate-300 mb-2">
                  الرمز أُرسل إلى: <span className="font-mono font-bold text-primary">{otpMeta?.recipient}</span>
                </p>
                {otpMeta?.mocked && (
                  <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 mb-3">
                    ⚠️ الوضع التجريبي (بدون بريد فعلي) — الرمز: <span className="font-mono font-bold">{otpMeta?.dev_code}</span>
                  </p>
                )}
                <Label className="font-semibold mb-2 block dark:text-slate-200 text-xs">أدخل الرمز</Label>
                <Input value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="000000" className="input-glass text-center font-mono text-2xl tracking-widest dark:bg-slate-900/50 dark:text-slate-100 dark:border-slate-700" maxLength={6} data-testid="otp-input" />
                <button type="button" onClick={requestOtp} className="text-xs text-primary hover:underline mt-2" disabled={requesting} data-testid="resend-otp">
                  إعادة الإرسال
                </button>
              </div>
            )}
          </div>
        )}

        <Button type="submit" disabled={loading} className="bg-primary hover:bg-primary-hover w-full" data-testid="submit-change-password">
          <Lock className="ms-2" size={16} /> {loading ? 'جاري الحفظ...' : 'تغيير كلمة المرور'}
        </Button>
      </form>
    </div>
  );
};

export default ChangePasswordPage;

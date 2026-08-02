import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useSettings } from '../contexts/SettingsContext';
import { toast } from 'sonner';
import { LogIn, Eye, EyeOff } from 'lucide-react';
import PWAInstallButton from '../components/PWAInstallButton';
import PWAInstallBanner from '../components/PWAInstallBanner';

const LoginPage = () => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const { settings } = useSettings();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      await login(username, password);
      toast.success('تم تسجيل الدخول بنجاح');
      navigate('/dashboard');
    } catch (error) {
      toast.error(error.response?.data?.detail || 'فشل تسجيل الدخول');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen relative flex items-center justify-center p-3 sm:p-4">
      {/* Background Image with Overlay */}
      <div 
        className="absolute inset-0 z-0"
        style={{
          backgroundImage: 'url(https://images.unsplash.com/photo-1723059518530-1feec72f2771)',
          backgroundSize: 'cover',
          backgroundPosition: 'center'
        }}
      >
        <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"></div>
      </div>

      {/* Decorative Blurred Circles */}
      <div className="hidden sm:block absolute top-20 left-20 w-96 h-96 bg-primary/20 rounded-full blur-3xl"></div>
      <div className="hidden sm:block absolute bottom-20 right-20 w-96 h-96 bg-secondary/20 rounded-full blur-3xl"></div>

      {/* Login Card */}
      <div className="glass-card-dense relative z-10 w-full max-w-md p-5 sm:p-8 md:p-10" data-testid="login-card">
        <div className="text-center mb-6 sm:mb-8">
          <img
            src={settings.logo_url?.startsWith('http') ? settings.logo_url : `${process.env.REACT_APP_BACKEND_URL || ''}${settings.logo_url}`}
            alt="شعار الشركة"
            className="mx-auto mb-3 sm:mb-4 w-20 h-20 sm:w-28 sm:h-28 md:w-32 md:h-32 object-contain drop-shadow-md"
            data-testid="login-logo"
            onError={(e) => { e.target.src = '/logo.jpg'; }}
          />
          <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-slate-900 mb-2 font-heading" data-testid="login-title">
            نظام إدارة الإجازات
          </h1>
          <p className="text-slate-600 font-body text-xs sm:text-sm" data-testid="login-subtitle">
            {settings.company_name}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 sm:space-y-6">
          <div>
            <label htmlFor="username" className="block text-sm font-semibold text-slate-700 mb-2">
              اسم المستخدم
            </label>
            <input
              id="username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="input-glass w-full"
              placeholder="مثال: admin"
              required
              autoComplete="username"
              data-testid="login-username-input"
            />
          </div>

          <div>
            <label htmlFor="password" className="block text-sm font-semibold text-slate-700 mb-2">
              كلمة المرور
            </label>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="input-glass w-full pe-12"
                placeholder="أدخل كلمة المرور"
                required
                data-testid="login-password-input"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-700"
                data-testid="toggle-password-visibility"
              >
                {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="btn-primary w-full flex items-center justify-center gap-2"
            data-testid="login-submit-button"
          >
            {loading ? (
              <span>جاري تسجيل الدخول...</span>
            ) : (
              <>
                <LogIn size={20} />
                <span>تسجيل الدخول</span>
              </>
            )}
          </button>
        </form>

        <div className="mt-4 pt-4 border-t border-white/50 dark:border-slate-700/60 text-center" data-testid="login-developer-credit">
          <div className="flex items-center justify-center gap-2 text-xs text-slate-600 dark:text-slate-400 flex-wrap">
            <span className="font-semibold">مطور النظام</span>
            <span>—</span>
            <span className="text-primary font-bold">المهندس معاد كاظم</span>
          </div>
          <p className="mt-1 text-[10px] text-slate-400 dark:text-slate-500">© {new Date().getFullYear()} - نظام إدارة الإجازات والزمنية</p>
        </div>

        {/* Install App CTA on login screen — visible for anyone opening the link */}
        <div className="mt-3 flex justify-center">
          <PWAInstallButton />
        </div>
      </div>

      {/* Persistent floating install banner (bottom-right) */}
      <PWAInstallBanner />
    </div>
  );
};

export default LoginPage;

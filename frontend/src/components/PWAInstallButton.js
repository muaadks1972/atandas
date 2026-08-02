import React, { useEffect, useState } from 'react';
import { Download, Smartphone, Share, MoreVertical, PlusCircle, Monitor, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

const isStandalone = () => {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(display-mode: standalone)').matches
    || window.navigator.standalone === true;
};

const detectDevice = () => {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent;
  if (/iphone|ipad|ipod/i.test(ua)) return 'ios';
  if (/android/i.test(ua)) return 'android';
  return 'desktop';
};

const PWAInstallButton = () => {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [installed, setInstalled] = useState(isStandalone());
  const [showIOSHint, setShowIOSHint] = useState(false);

  useEffect(() => {
    const onBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (installed) return null;

  const handleClick = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') setInstalled(true);
      setDeferredPrompt(null);
      return;
    }
    if (detectDevice() === 'ios') {
      setShowIOSHint(true);
      return;
    }
    // Fallback for browsers that never fired beforeinstallprompt
    setShowIOSHint(true);
  };

  const device = detectDevice();

  return (
    <>
      <Button
        onClick={handleClick}
        variant="outline"
        size="sm"
        className="border-primary/40 text-primary hover:bg-primary/10 gap-2"
        data-testid="pwa-install-button"
        title="تثبيت التطبيق على جهازك"
      >
        <Download size={16} />
        <span className="hidden sm:inline">تثبيت التطبيق</span>
      </Button>

      {showIOSHint && (
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={() => setShowIOSHint(false)}
          data-testid="pwa-ios-hint"
          role="dialog"
          aria-modal="true"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative bg-white dark:bg-slate-900 max-w-md w-full max-h-[90vh] overflow-y-auto p-5 sm:p-7 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-2xl"
          >
            <button
              onClick={() => setShowIOSHint(false)}
              className="absolute top-3 left-3 w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
              data-testid="pwa-ios-hint-close-x"
              aria-label="إغلاق"
            >
              <X size={18} />
            </button>

            <div className="text-center mb-5">
              <div className="mx-auto w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center text-primary mb-3">
                <Smartphone size={32} />
              </div>
              <h3 className="font-bold text-xl text-slate-900 dark:text-slate-100 mb-1">تثبيت التطبيق على جهازك</h3>
              <p className="text-sm text-slate-500 dark:text-slate-400">اتبع الخطوات المناسبة لجهازك بالترتيب</p>
            </div>

            {device === 'ios' && (
              <div className="space-y-3 text-sm text-slate-700 dark:text-slate-200" data-testid="pwa-ios-steps">
                <div className="rounded-2xl bg-primary/5 border border-primary/20 p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="w-7 h-7 rounded-full bg-primary text-white flex items-center justify-center font-bold text-sm">1</span>
                    <p className="font-bold">افتح Safari</p>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 pe-9">هذه الخطوات تعمل فقط على متصفح Safari.</p>
                </div>
                <div className="rounded-2xl bg-primary/5 border border-primary/20 p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="w-7 h-7 rounded-full bg-primary text-white flex items-center justify-center font-bold text-sm">2</span>
                    <p className="font-bold">اضغط أيقونة المشاركة</p>
                    <Share size={18} className="text-primary" />
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 pe-9">تجدها في شريط الأدوات أسفل الشاشة (أيقونة مربع بسهم للأعلى).</p>
                </div>
                <div className="rounded-2xl bg-primary/5 border border-primary/20 p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="w-7 h-7 rounded-full bg-primary text-white flex items-center justify-center font-bold text-sm">3</span>
                    <p className="font-bold">اختر «إضافة إلى الشاشة الرئيسية»</p>
                    <PlusCircle size={18} className="text-primary" />
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 pe-9">مرّر القائمة لأسفل قليلاً لتجد الخيار، ثم اضغط «إضافة» في الأعلى.</p>
                </div>
              </div>
            )}

            {device === 'android' && (
              <div className="space-y-3 text-sm text-slate-700 dark:text-slate-200" data-testid="pwa-android-steps">
                <div className="rounded-2xl bg-primary/5 border border-primary/20 p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="w-7 h-7 rounded-full bg-primary text-white flex items-center justify-center font-bold text-sm">1</span>
                    <p className="font-bold">افتح قائمة المتصفح</p>
                    <MoreVertical size={18} className="text-primary" />
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 pe-9">اضغط على النقاط الثلاث في أعلى Chrome أو Edge.</p>
                </div>
                <div className="rounded-2xl bg-primary/5 border border-primary/20 p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="w-7 h-7 rounded-full bg-primary text-white flex items-center justify-center font-bold text-sm">2</span>
                    <p className="font-bold">اختر «تثبيت التطبيق»</p>
                    <Download size={18} className="text-primary" />
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 pe-9">أو «إضافة إلى الشاشة الرئيسية» إن لم يظهر خيار التثبيت.</p>
                </div>
                <div className="rounded-2xl bg-primary/5 border border-primary/20 p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="w-7 h-7 rounded-full bg-primary text-white flex items-center justify-center font-bold text-sm">3</span>
                    <p className="font-bold">اضغط «تثبيت»</p>
                    <PlusCircle size={18} className="text-primary" />
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 pe-9">سيظهر التطبيق كأيقونة مستقلة على شاشتك الرئيسية.</p>
                </div>
              </div>
            )}

            {device === 'desktop' && (
              <div className="space-y-3 text-sm text-slate-700 dark:text-slate-200" data-testid="pwa-desktop-steps">
                <div className="rounded-2xl bg-primary/5 border border-primary/20 p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="w-7 h-7 rounded-full bg-primary text-white flex items-center justify-center font-bold text-sm">1</span>
                    <p className="font-bold">افتح Chrome أو Edge</p>
                    <Monitor size={18} className="text-primary" />
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 pe-9">تأكّد من زيارة الموقع مباشرة (ليس داخل نافذة تطبيق آخر).</p>
                </div>
                <div className="rounded-2xl bg-primary/5 border border-primary/20 p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="w-7 h-7 rounded-full bg-primary text-white flex items-center justify-center font-bold text-sm">2</span>
                    <p className="font-bold">اضغط أيقونة التثبيت في شريط العنوان</p>
                    <PlusCircle size={18} className="text-primary" />
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 pe-9">تظهر الأيقونة (⊕) بجانب رابط الموقع في الأعلى.</p>
                </div>
                <div className="rounded-2xl bg-primary/5 border border-primary/20 p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="w-7 h-7 rounded-full bg-primary text-white flex items-center justify-center font-bold text-sm">3</span>
                    <p className="font-bold">اضغط «تثبيت»</p>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 pe-9">سيتم فتح التطبيق في نافذته الخاصة كتطبيق سطح مكتب.</p>
                </div>
              </div>
            )}

            <Button onClick={() => setShowIOSHint(false)} className="w-full mt-5 h-11 bg-primary hover:bg-primary/90 text-white text-base font-bold" data-testid="pwa-ios-hint-close">
              فهمت
            </Button>
          </div>
        </div>
      )}
    </>
  );
};

export default PWAInstallButton;

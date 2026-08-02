import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Smartphone, Share, MoreVertical, PlusCircle, Monitor, X, CheckCircle2, ExternalLink, Copy } from 'lucide-react';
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

// Detect in-app WebView browsers (WhatsApp, Facebook, Instagram, Telegram, Line,
// Twitter, LinkedIn, TikTok, WeChat, Snapchat) — these do NOT fire
// beforeinstallprompt and cannot install PWAs. We must send the user to a real browser.
const detectInAppBrowser = () => {
  if (typeof navigator === 'undefined') return null;
  const ua = navigator.userAgent || '';
  if (/FBAN|FBAV|FB_IAB|FB4A/i.test(ua)) return 'facebook';
  if (/Instagram/i.test(ua)) return 'instagram';
  if (/WhatsApp/i.test(ua)) return 'whatsapp';
  if (/Telegram/i.test(ua)) return 'telegram';
  if (/Line\//i.test(ua)) return 'line';
  if (/Twitter/i.test(ua)) return 'twitter';
  if (/LinkedInApp/i.test(ua)) return 'linkedin';
  if (/TikTok|musical_ly|BytedanceWebview/i.test(ua)) return 'tiktok';
  if (/MicroMessenger/i.test(ua)) return 'wechat';
  if (/Snapchat/i.test(ua)) return 'snapchat';
  // Generic Android WebView (Instagram/FB WebView also match this)
  if (/Android/i.test(ua) && /wv\)/.test(ua)) return 'webview';
  return null;
};

const PWA_PROMPT_DISMISSED_KEY = 'gcaan_pwa_prompt_dismissed_at';
const PWA_REPROMPT_AFTER_DAYS = 7;
const PWA_AUTO_PROMPT_DELAY_MS = 2500;

const shouldAutoPrompt = () => {
  try {
    const raw = localStorage.getItem(PWA_PROMPT_DISMISSED_KEY);
    if (!raw) return true;
    const dismissedAt = Number(raw);
    if (!dismissedAt) return true;
    const days = (Date.now() - dismissedAt) / (1000 * 60 * 60 * 24);
    return days >= PWA_REPROMPT_AFTER_DAYS;
  } catch {
    return true;
  }
};

const markPromptDismissed = () => {
  try { localStorage.setItem(PWA_PROMPT_DISMISSED_KEY, String(Date.now())); } catch { /* ignore quota */ }
};

const PWAInstallButton = () => {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [installed, setInstalled] = useState(isStandalone());
  const [showIOSHint, setShowIOSHint] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [installing, setInstalling] = useState(false);
  const autoPromptTimer = useRef(null);

  useEffect(() => {
    const onBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
      setShowConfirm(false);
      setShowSuccess(true);
      markPromptDismissed();
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
      if (autoPromptTimer.current) clearTimeout(autoPromptTimer.current);
    };
  }, []);

  if (installed && !showSuccess) return null;

  const handleClick = () => {
    // Direct install: if the browser handed us a native prompt, fire it immediately.
    // No confirmation modal, no instructions modal — one tap installs.
    if (deferredPrompt) {
      confirmInstall();
      return;
    }
    // Only when there is no native prompt do we fall back to the device-specific
    // manual instructions (iOS Safari, or desktop browsers without install support).
    setShowIOSHint(true);
  };

  const dismissConfirm = () => {
    setShowConfirm(false);
    markPromptDismissed();
  };

  const dismissIOSHint = () => {
    setShowIOSHint(false);
    markPromptDismissed();
  };

  const confirmInstall = async () => {
    if (!deferredPrompt) {
      setShowConfirm(false);
      setShowIOSHint(true);
      return;
    }
    setInstalling(true);
    try {
      deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setInstalled(true);
        setShowSuccess(true);
      } else {
        markPromptDismissed();
      }
    } finally {
      setDeferredPrompt(null);
      setInstalling(false);
      setShowConfirm(false);
    }
  };

  const device = detectDevice();
  const inAppBrowser = detectInAppBrowser();

  const modals = (
    <>
      {showIOSHint && (
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={dismissIOSHint}
          data-testid="pwa-ios-hint"
          role="dialog"
          aria-modal="true"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative bg-white dark:bg-slate-900 max-w-md w-full max-h-[90vh] overflow-y-auto p-5 sm:p-7 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-2xl"
          >
            <button
              onClick={dismissIOSHint}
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
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {inAppBrowser ? 'أنت داخل تطبيق آخر — افتح الرابط في متصفح Chrome لتثبيت التطبيق بنقرة واحدة' : 'اتبع الخطوات المناسبة لجهازك بالترتيب'}
              </p>
            </div>

            {inAppBrowser && (
              <div className="space-y-3" data-testid="pwa-inapp-steps">
                <div className="rounded-2xl bg-amber-50 dark:bg-amber-900/20 border border-amber-300 dark:border-amber-800 p-4 text-sm">
                  <p className="font-bold text-amber-800 dark:text-amber-200 mb-1">
                    ⚠ متصفح {
                      inAppBrowser === 'facebook' ? 'فيسبوك' :
                      inAppBrowser === 'instagram' ? 'إنستغرام' :
                      inAppBrowser === 'whatsapp' ? 'واتساب' :
                      inAppBrowser === 'telegram' ? 'تليجرام' :
                      inAppBrowser === 'tiktok' ? 'تيك توك' :
                      'الداخلي'
                    } لا يدعم تثبيت التطبيقات
                  </p>
                  <p className="text-xs text-amber-700 dark:text-amber-300">افتح الرابط في متصفح حقيقي (Chrome / Samsung Internet) لتحصل على تثبيت مباشر بنقرة.</p>
                </div>

                {device === 'android' && (
                  <Button
                    onClick={() => {
                      const url = window.location.href.replace(/^https?:\/\//, '');
                      window.location.href = `intent://${url}#Intent;scheme=https;package=com.android.chrome;end`;
                    }}
                    className="w-full h-12 bg-primary hover:bg-primary/90 text-white text-base font-bold gap-2"
                    data-testid="pwa-open-in-chrome"
                  >
                    <ExternalLink size={18} />
                    افتح في متصفح Chrome
                  </Button>
                )}
                <Button
                  onClick={() => {
                    navigator.clipboard?.writeText(window.location.href).then(() => {
                      const el = document.querySelector('[data-testid="pwa-copy-hint"]');
                      if (el) el.textContent = '✓ تم النسخ! افتح المتصفح والصق الرابط';
                    }).catch(() => {});
                  }}
                  variant="outline"
                  className="w-full h-11 gap-2"
                  data-testid="pwa-copy-link"
                >
                  <Copy size={16} />
                  انسخ الرابط
                </Button>
                <p className="text-xs text-slate-500 text-center" data-testid="pwa-copy-hint">
                  {device === 'ios' ? 'انسخ الرابط والصقه في Safari' : 'أو انسخ الرابط والصقه في متصفح آخر'}
                </p>
              </div>
            )}

            {!inAppBrowser && device === 'ios' && (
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

            {!inAppBrowser && device === 'android' && (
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

            {!inAppBrowser && device === 'desktop' && (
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

            <Button onClick={dismissIOSHint} className="w-full mt-5 h-11 bg-primary hover:bg-primary/90 text-white text-base font-bold" data-testid="pwa-ios-hint-close">
              فهمت
            </Button>
          </div>
        </div>
      )}

      {showConfirm && (
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={() => !installing && setShowConfirm(false)}
          data-testid="pwa-confirm-modal"
          role="dialog"
          aria-modal="true"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative bg-white dark:bg-slate-900 max-w-sm w-full p-6 sm:p-7 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-2xl text-center"
          >
            <div className="mx-auto w-20 h-20 rounded-3xl bg-primary/10 flex items-center justify-center text-primary mb-4">
              <Download size={40} />
            </div>
            <h3 className="font-bold text-xl text-slate-900 dark:text-slate-100 mb-2">تثبيت التطبيق على جهازك</h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 mb-6 leading-relaxed">
              سيتم تثبيت <strong>نظام إدارة الإجازات</strong> كتطبيق مستقل على جهازك. هل تريد المتابعة؟
            </p>
            <div className="flex gap-3">
              <Button
                onClick={dismissConfirm}
                variant="outline"
                disabled={installing}
                className="flex-1 h-12 text-base"
                data-testid="pwa-confirm-cancel"
              >
                لاحقاً
              </Button>
              <Button
                onClick={confirmInstall}
                disabled={installing}
                className="flex-1 h-12 bg-primary hover:bg-primary/90 text-white text-base font-bold gap-2"
                data-testid="pwa-confirm-install"
              >
                <Download size={18} />
                {installing ? 'جاري التثبيت...' : 'نعم، ثبّت الآن'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {showSuccess && (
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={() => setShowSuccess(false)}
          data-testid="pwa-success-modal"
          role="dialog"
          aria-modal="true"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative bg-white dark:bg-slate-900 max-w-sm w-full p-6 sm:p-7 rounded-3xl border-2 border-emerald-400/60 shadow-2xl text-center"
          >
            <div className="mx-auto w-20 h-20 rounded-full bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400 mb-4 animate-bounce">
              <CheckCircle2 size={44} />
            </div>
            <h3 className="font-bold text-xl text-emerald-700 dark:text-emerald-300 mb-2">تم التثبيت بنجاح!</h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 mb-6">
              يمكنك الآن فتح <strong>نظام إدارة الإجازات</strong> مباشرة من شاشتك الرئيسية.
            </p>
            <Button
              onClick={() => setShowSuccess(false)}
              className="w-full h-11 bg-emerald-600 hover:bg-emerald-700 text-white text-base font-bold"
              data-testid="pwa-success-close"
            >
              رائع
            </Button>
          </div>
        </div>
      )}
    </>
  );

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
      {typeof document !== 'undefined' ? createPortal(modals, document.body) : null}
    </>
  );
};

export default PWAInstallButton;

import React, { useEffect, useState } from 'react';
import { Download, Smartphone } from 'lucide-react';
import { Button } from '@/components/ui/button';

const isStandalone = () => {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(display-mode: standalone)').matches
    || window.navigator.standalone === true;
};

const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);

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
    if (isIOS()) {
      setShowIOSHint(true);
      return;
    }
    // Fallback for browsers that never fired beforeinstallprompt
    setShowIOSHint(true);
  };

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
          className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-4"
          onClick={() => setShowIOSHint(false)}
          data-testid="pwa-ios-hint"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="glass-card-dense bg-white dark:bg-slate-900 max-w-md w-full p-6 rounded-3xl border border-slate-200 dark:border-slate-700"
          >
            <div className="flex items-center gap-3 mb-4">
              <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary">
                <Smartphone size={24} />
              </div>
              <div>
                <h3 className="font-bold text-lg text-slate-900 dark:text-slate-100">إضافة إلى الشاشة الرئيسية</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">استمتع بالتطبيق كأنه مثبّت</p>
              </div>
            </div>
            <div className="space-y-3 text-sm text-slate-700 dark:text-slate-200">
              <div className="rounded-2xl bg-primary/5 border border-primary/20 p-3">
                <p className="font-semibold mb-1">iPhone / iPad (Safari)</p>
                <p className="text-xs">اضغط على أيقونة المشاركة <strong>⬆︎</strong> في شريط Safari ثم اختر «إضافة إلى الشاشة الرئيسية».</p>
              </div>
              <div className="rounded-2xl bg-primary/5 border border-primary/20 p-3">
                <p className="font-semibold mb-1">Android (Chrome / Edge)</p>
                <p className="text-xs">افتح قائمة المتصفح <strong>⋮</strong> ثم اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».</p>
              </div>
              <div className="rounded-2xl bg-primary/5 border border-primary/20 p-3">
                <p className="font-semibold mb-1">حاسوب (Chrome / Edge)</p>
                <p className="text-xs">في شريط العنوان، اضغط أيقونة التثبيت <strong>⊕</strong> بجانب العنوان.</p>
              </div>
            </div>
            <Button onClick={() => setShowIOSHint(false)} className="w-full mt-4 bg-primary hover:bg-primary/90 text-white" data-testid="pwa-ios-hint-close">
              فهمت
            </Button>
          </div>
        </div>
      )}
    </>
  );
};

export default PWAInstallButton;

import React, { useEffect, useState } from 'react';
import { Download, X, Smartphone } from 'lucide-react';

/**
 * Persistent, non-modal floating banner that appears on ALL pages when the
 * app is installable. Complements PWAInstallButton (which triggers the modal).
 * Stays visible until the user explicitly dismisses it or installs the app,
 * with a 3-day soft cooldown after dismissal.
 */
const BANNER_DISMISSED_KEY = 'gcaan_pwa_banner_dismissed_at';
const BANNER_COOLDOWN_DAYS = 3;

const isStandalone = () => {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(display-mode: standalone)').matches
    || window.navigator.standalone === true;
};

const isMobile = () => {
  if (typeof navigator === 'undefined') return false;
  return /iphone|ipad|ipod|android/i.test(navigator.userAgent);
};

const shouldShow = () => {
  try {
    const raw = localStorage.getItem(BANNER_DISMISSED_KEY);
    if (!raw) return true;
    const dismissedAt = Number(raw);
    if (!dismissedAt) return true;
    const days = (Date.now() - dismissedAt) / (1000 * 60 * 60 * 24);
    return days >= BANNER_COOLDOWN_DAYS;
  } catch {
    return true;
  }
};

const PWAInstallBanner = () => {
  const [visible, setVisible] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState(null);

  useEffect(() => {
    if (isStandalone() || !shouldShow()) return;

    const onBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setVisible(true);
    };
    const onInstalled = () => setVisible(false);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);

    // iOS Safari never fires beforeinstallprompt — show the banner anyway on mobile
    // so iPhone/iPad users know they can install.
    if (isMobile() && !isStandalone()) {
      setVisible(true);
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (!visible) return null;

  const install = async () => {
    if (deferredPrompt) {
      try {
        deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          setVisible(false);
        }
      } catch (err) {
        console.warn('PWA prompt failed:', err);
      } finally {
        setDeferredPrompt(null);
      }
      return;
    }
    // No native prompt was captured — on iOS (Safari) that's expected; on Android
    // Chrome it can mean PWA criteria aren't met yet or the site is opened inside
    // an in-app browser (Facebook, Instagram, WebView). Fall back to the manual
    // steps modal via the existing install button.
    const btn = document.querySelector('[data-testid="pwa-install-button"]');
    if (btn) btn.click();
  };

  const dismiss = () => {
    setVisible(false);
    try { localStorage.setItem(BANNER_DISMISSED_KEY, String(Date.now())); } catch { /* quota */ }
  };

  return (
    <div
      className="fixed bottom-3 left-3 right-3 sm:left-auto sm:right-6 sm:bottom-6 sm:max-w-sm z-[9998] animate-slide-in-up"
      data-testid="pwa-install-banner"
      role="region"
      aria-label="تثبيت التطبيق"
    >
      <div className="bg-white dark:bg-slate-900 border border-primary/30 shadow-2xl rounded-2xl p-3 sm:p-4 flex items-center gap-3">
        <div className="w-11 h-11 rounded-xl bg-primary/10 flex items-center justify-center text-primary flex-shrink-0">
          <Smartphone size={22} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-bold text-sm text-slate-900 dark:text-slate-100 truncate">أضف التطبيق للشاشة الرئيسية</p>
          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">افتحه كتطبيق مستقل بدون شريط المتصفح</p>
        </div>
        <button
          onClick={install}
          className="bg-primary hover:bg-primary/90 text-white font-bold text-xs px-3 py-2 rounded-xl gap-1.5 flex items-center flex-shrink-0"
          data-testid="pwa-banner-install"
        >
          <Download size={14} />
          تثبيت
        </button>
        <button
          onClick={dismiss}
          className="w-8 h-8 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center flex-shrink-0"
          data-testid="pwa-banner-dismiss"
          aria-label="إغلاق"
        >
          <X size={16} />
        </button>
      </div>
    </div>
  );
};

export default PWAInstallBanner;

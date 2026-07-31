import React, { useEffect, useState } from 'react';
import { Sun, Moon, Clock, Calendar } from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext';
import PWAInstallButton from './PWAInstallButton';

const TopBar = () => {
  const { theme, toggle } = useTheme();
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const time = now.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const date = now.toLocaleDateString('ar-EG', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

  return (
    <div
      className="fixed top-0 left-0 right-0 sm:right-64 z-40 flex items-center justify-between px-3 sm:px-6 py-2 sm:py-3 backdrop-blur-xl bg-white/70 dark:bg-slate-900/70 border-b border-white/40 dark:border-slate-700/60 gap-2"
      data-testid="topbar"
    >
      <div className="flex items-center gap-2">
        <button
          onClick={toggle}
          className="flex items-center gap-2 px-3 sm:px-4 py-2 rounded-2xl bg-white/70 dark:bg-slate-800/70 border border-white/50 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:scale-105 transition-transform"
          data-testid="theme-toggle-button"
          aria-label="تبديل المظهر"
        >
          {theme === 'dark' ? <Sun size={18} className="text-yellow-400" /> : <Moon size={18} className="text-primary" />}
          <span className="text-sm font-semibold hidden sm:inline">{theme === 'dark' ? 'نهاري' : 'ليلي'}</span>
        </button>
        <PWAInstallButton />
      </div>
      <div className="flex items-center gap-2 sm:gap-4">
        <div className="hidden md:flex items-center gap-2 px-4 py-2 rounded-2xl bg-white/70 dark:bg-slate-800/70 border border-white/50 dark:border-slate-700">
          <Calendar size={16} className="text-primary" />
          <span className="text-sm text-slate-700 dark:text-slate-200" data-testid="topbar-date">{date}</span>
        </div>
        <div className="flex items-center gap-2 px-3 sm:px-4 py-2 rounded-2xl bg-white/70 dark:bg-slate-800/70 border border-white/50 dark:border-slate-700">
          <Clock size={16} className="text-secondary" />
          <span className="text-sm font-mono text-slate-700 dark:text-slate-200" data-testid="topbar-time">{time}</span>
        </div>
      </div>
    </div>
  );
};

export default TopBar;

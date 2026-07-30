import React from 'react';
import { Code2 } from 'lucide-react';

const Footer = () => (
  <footer
    className="mt-10 py-5 text-center text-xs text-slate-500 dark:text-slate-400 border-t border-white/40 dark:border-slate-700/60 backdrop-blur-md"
    data-testid="app-footer"
  >
    <div className="flex items-center justify-center gap-2">
      <Code2 size={14} className="text-primary" />
      <span className="font-semibold">مطور النظام</span>
      <span>—</span>
      <span className="text-primary font-bold" data-testid="developer-credit">المهندس معاد كاظم</span>
    </div>
    <p className="mt-1 text-[10px] text-slate-400 dark:text-slate-500">© {new Date().getFullYear()} - نظام إدارة الإجازات والزمنية</p>
  </footer>
);

export default Footer;

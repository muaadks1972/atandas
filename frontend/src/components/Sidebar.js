import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useSettings } from '../contexts/SettingsContext';
import {
  LayoutDashboard, FileText, Users, Bell, LogOut, Calendar, Building2, BarChart3, Clock, Shield, Briefcase, Settings, KeyRound, Menu, X
} from 'lucide-react';

const Sidebar = () => {
  const { user, logout } = useAuth();
  const { settings } = useSettings();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const navItems = [
    { path: '/dashboard', label: 'لوحة التحكم', icon: LayoutDashboard, roles: ['موظف', 'رئيس_شعبة', 'رئيس_قسم', 'إدارة_عليا', 'مدير_نظام', 'إدارية_شعبة', 'إدارية_قسم'] },
    { path: '/attendance', label: 'طلب مغادرة مبكرة', icon: Clock, roles: ['موظف', 'رئيس_شعبة', 'رئيس_قسم', 'إدارة_عليا', 'مدير_نظام', 'إدارية_شعبة', 'إدارية_قسم'] },
    { path: '/my-leaves', label: 'إجازاتي', icon: Calendar, roles: ['موظف', 'رئيس_شعبة', 'رئيس_قسم', 'إدارة_عليا', 'إدارية_شعبة', 'إدارية_قسم'] },
    { path: '/submit-leave', label: 'تقديم إجازة لموظفين', icon: Briefcase, roles: ['إدارية_شعبة', 'إدارية_قسم', 'إدارة_عليا', 'مدير_نظام'] },
    { path: '/leave-requests', label: 'طلبات الإجازات', icon: FileText, roles: ['رئيس_شعبة', 'رئيس_قسم', 'إدارة_عليا', 'مدير_نظام'] },
    { path: '/department-manage', label: 'إدارة الوحدة', icon: Briefcase, roles: ['رئيس_شعبة', 'رئيس_قسم', 'إدارة_عليا', 'إدارية_شعبة', 'إدارية_قسم'] },
    { path: '/employees', label: 'إدارة الموظفين', icon: Users, roles: ['مدير_نظام', 'إدارة_عليا', 'رئيس_قسم', 'رئيس_شعبة'] },
    { path: '/organization', label: 'الهيكل التنظيمي', icon: Building2, roles: ['مدير_نظام'] },
    { path: '/reports', label: 'التقارير', icon: BarChart3, roles: ['رئيس_شعبة', 'رئيس_قسم', 'إدارة_عليا', 'مدير_نظام', 'إدارية_شعبة', 'إدارية_قسم'] },
    { path: '/audit-logs', label: 'سجل التدقيق', icon: Shield, roles: ['مدير_نظام', 'إدارة_عليا'] },
    { path: '/settings', label: 'الإعدادات', icon: Settings, roles: ['مدير_نظام'] },
    { path: '/change-password', label: 'تغيير كلمة المرور', icon: KeyRound, roles: ['موظف', 'رئيس_شعبة', 'رئيس_قسم', 'إدارة_عليا', 'مدير_نظام', 'إدارية_شعبة', 'إدارية_قسم'] },
    { path: '/notifications', label: 'التنبيهات', icon: Bell, roles: ['موظف', 'رئيس_شعبة', 'رئيس_قسم', 'إدارة_عليا', 'مدير_نظام', 'إدارية_شعبة', 'إدارية_قسم'] }
  ];

  const visibleItems = navItems.filter(item => item.roles.includes(user?.role));
  const backendUrl = process.env.REACT_APP_BACKEND_URL || '';
  const logoSrc = settings.logo_url?.startsWith('http') ? settings.logo_url : `${backendUrl}${settings.logo_url}`;

  return (
    <>
      {/* Mobile hamburger button - only visible on small screens */}
      <button
        onClick={() => setOpen(true)}
        className="sm:hidden fixed top-3 right-3 z-[60] w-11 h-11 rounded-2xl bg-primary text-white shadow-lg flex items-center justify-center"
        data-testid="sidebar-open-button"
        aria-label="فتح القائمة"
      >
        <Menu size={22} />
      </button>

      {/* Backdrop on mobile when open */}
      {open && (
        <div
          className="sm:hidden fixed inset-0 bg-black/40 backdrop-blur-sm z-[55]"
          onClick={() => setOpen(false)}
          data-testid="sidebar-backdrop"
        />
      )}

      <aside
        className={`fixed right-0 top-0 h-screen w-64 glass-card border-l border-white/40 dark:border-slate-700 p-6 flex flex-col z-[60] overflow-y-auto transition-transform ${open ? 'translate-x-0' : 'translate-x-full'} sm:translate-x-0`}
        data-testid="sidebar"
      >
        {/* Close button - mobile only */}
        <button
          onClick={() => setOpen(false)}
          className="sm:hidden absolute top-3 left-3 w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center"
          data-testid="sidebar-close-button"
          aria-label="إغلاق القائمة"
        >
          <X size={18} />
        </button>
        <div className="mb-6 text-center">
          <img
            src={logoSrc}
            alt="شعار الشركة"
            className="w-20 h-20 mx-auto mb-3 object-contain drop-shadow-sm"
            data-testid="sidebar-logo"
          />
          <h2 className="text-lg font-bold text-primary font-heading leading-tight" data-testid="sidebar-title">إدارة الإجازات</h2>
          <p className="text-[10px] text-slate-500 mt-1 leading-tight">{settings.company_name}</p>
        </div>

        <div className="mb-6 p-4 bg-white/60 dark:bg-slate-800/60 rounded-2xl border border-white/50 dark:border-slate-700" data-testid="user-info">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-gradient-to-br from-primary to-primary-hover flex items-center justify-center text-white font-bold text-lg">
              {user?.full_name?.charAt(0) || 'م'}
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-slate-800 dark:text-slate-100 text-sm truncate" data-testid="user-name">{user?.full_name}</p>
              <p className="text-xs text-slate-600 dark:text-slate-300" data-testid="user-role">{user?.role}</p>
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-1.5">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                onClick={() => setOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-4 py-2.5 rounded-2xl transition-colors ${isActive ? 'bg-primary text-white shadow-lg' : 'text-slate-700 dark:text-slate-200 hover:bg-white/60 dark:hover:bg-slate-800/60'}`
                }
                data-testid={`nav-${item.path.slice(1)}`}
              >
                <Icon size={18} />
                <span className="font-semibold text-sm">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <button onClick={handleLogout} className="flex items-center gap-3 px-4 py-3 rounded-2xl text-danger hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors w-full mt-4" data-testid="logout-button">
          <LogOut size={20} />
          <span className="font-semibold text-sm">تسجيل الخروج</span>
        </button>
      </aside>
    </>
  );
};

export default Sidebar;

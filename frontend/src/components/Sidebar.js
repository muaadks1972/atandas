import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { 
  LayoutDashboard, 
  FileText, 
  Users, 
  Bell, 
  Settings, 
  LogOut,
  Calendar
} from 'lucide-react';

const Sidebar = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const navItems = [
    { 
      path: '/dashboard', 
      label: 'لوحة التحكم', 
      icon: LayoutDashboard,
      roles: ['موظف', 'رئيس_شعبة', 'رئيس_قسم', 'إدارة_عليا', 'مدير_نظام']
    },
    { 
      path: '/leave-requests', 
      label: 'طلبات الإجازات', 
      icon: FileText,
      roles: ['رئيس_شعبة', 'رئيس_قسم', 'إدارة_عليا', 'مدير_نظام']
    },
    { 
      path: '/my-leaves', 
      label: 'إجازاتي', 
      icon: Calendar,
      roles: ['موظف', 'رئيس_شعبة', 'رئيس_قسم', 'إدارة_عليا']
    },
    { 
      path: '/employees', 
      label: 'إدارة الموظفين', 
      icon: Users,
      roles: ['مدير_نظام', 'إدارة_عليا']
    },
    { 
      path: '/notifications', 
      label: 'التنبيهات', 
      icon: Bell,
      roles: ['موظف', 'رئيس_شعبة', 'رئيس_قسم', 'إدارة_عليا', 'مدير_نظام']
    }
  ];

  const visibleItems = navItems.filter(item => 
    item.roles.includes(user?.role)
  );

  return (
    <aside className="fixed right-0 top-0 h-screen w-64 glass-card border-l border-white/40 p-6 flex flex-col z-50" data-testid="sidebar">
      {/* Logo & Title */}
      <div className="mb-8">
        <h2 className="text-2xl font-bold text-primary font-heading" data-testid="sidebar-title">
          إدارة الإجازات
        </h2>
        <p className="text-xs text-slate-600 mt-1">إدارة المطارات والملاحة الجوية</p>
      </div>

      {/* User Info */}
      <div className="mb-6 p-4 bg-white/60 rounded-2xl border border-white/50" data-testid="user-info">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-full bg-gradient-to-br from-primary to-primary-hover flex items-center justify-center text-white font-bold text-lg">
            {user?.full_name?.charAt(0) || 'م'}
          </div>
          <div className="flex-1">
            <p className="font-semibold text-slate-800 text-sm" data-testid="user-name">{user?.full_name}</p>
            <p className="text-xs text-slate-600" data-testid="user-role">{user?.role}</p>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-2">
        {visibleItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) =>
                `flex items-center gap-3 px-4 py-3 rounded-2xl transition-all ${
                  isActive
                    ? 'bg-primary text-white shadow-lg'
                    : 'text-slate-700 hover:bg-white/60'
                }`
              }
              data-testid={`nav-${item.path.slice(1)}`}
            >
              <Icon size={20} />
              <span className="font-semibold text-sm">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      {/* Logout Button */}
      <button
        onClick={handleLogout}
        className="flex items-center gap-3 px-4 py-3 rounded-2xl text-danger hover:bg-red-50 transition-colors w-full"
        data-testid="logout-button"
      >
        <LogOut size={20} />
        <span className="font-semibold text-sm">تسجيل الخروج</span>
      </button>
    </aside>
  );
};

export default Sidebar;

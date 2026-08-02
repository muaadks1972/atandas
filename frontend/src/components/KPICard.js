import React from 'react';

const KPICard = ({ title, value, icon: Icon, color = 'primary', testId }) => {
  const colorClasses = {
    primary: 'text-primary bg-primary/10',
    success: 'text-success bg-success/10',
    warning: 'text-warning bg-warning/10',
    danger: 'text-danger bg-danger/10',
    info: 'text-info bg-info/10'
  };

  return (
    <div className="glass-card p-4 sm:p-6 hover:-translate-y-1 transition-transform" data-testid={testId}>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs sm:text-sm text-slate-600 mb-1 truncate">{title}</p>
          <p className="text-2xl sm:text-3xl font-bold text-slate-900 font-heading" data-testid={`${testId}-value`}>{value}</p>
        </div>
        <div className={`w-11 h-11 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center flex-shrink-0 ${colorClasses[color]}`}>
          <Icon size={22} className="sm:hidden" />
          <Icon size={28} className="hidden sm:inline" />
        </div>
      </div>
    </div>
  );
};

export default KPICard;

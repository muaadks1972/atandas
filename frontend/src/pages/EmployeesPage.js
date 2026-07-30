import React, { useEffect, useState } from 'react';
import api from '../api/axios';
import { toast } from 'sonner';
import { Users, UserPlus } from 'lucide-react';

const EmployeesPage = () => {
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchEmployees();
  }, []);

  const fetchEmployees = async () => {
    try {
      const response = await api.get('/employees');
      setEmployees(response.data);
    } catch (error) {
      toast.error('فشل تحميل الموظفين');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-slate-600">جاري التحميل...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="employees-page">
      <div className="glass-card p-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-slate-900 font-heading mb-2">إدارة الموظفين</h1>
            <p className="text-slate-600">عرض وإدارة بيانات الموظفين</p>
          </div>
          <div className="bg-primary/10 text-primary px-4 py-2 rounded-2xl">
            <p className="text-sm font-semibold">إجمالي الموظفين: {employees.length}</p>
          </div>
        </div>
      </div>

      <div className="glass-card p-6">
        {employees.length === 0 ? (
          <div className="text-center py-12">
            <Users className="mx-auto mb-4 text-slate-400" size={48} />
            <p className="text-slate-600">لا يوجد موظفون</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-200">
                  <th className="text-right py-3 px-4 font-semibold text-slate-700">الاسم الكامل</th>
                  <th className="text-right py-3 px-4 font-semibold text-slate-700">الرقم الوظيفي</th>
                  <th className="text-right py-3 px-4 font-semibold text-slate-700">البريد الإلكتروني</th>
                  <th className="text-right py-3 px-4 font-semibold text-slate-700">الدور</th>
                  <th className="text-right py-3 px-4 font-semibold text-slate-700">نوع العمل</th>
                  <th className="text-right py-3 px-4 font-semibold text-slate-700">الحالة</th>
                </tr>
              </thead>
              <tbody>
                {employees.map((employee) => (
                  <tr
                    key={employee.id}
                    className="border-b border-slate-100 hover:bg-white/40 transition-colors"
                    data-testid={`employee-row-${employee.id}`}
                  >
                    <td className="py-3 px-4 font-semibold text-slate-900">{employee.full_name}</td>
                    <td className="py-3 px-4 text-slate-700">{employee.employee_number}</td>
                    <td className="py-3 px-4 text-slate-700">{employee.email}</td>
                    <td className="py-3 px-4">
                      <span className="px-3 py-1 bg-primary/10 text-primary rounded-full text-xs font-semibold">
                        {employee.role}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-700">{employee.work_type}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-semibold ${
                          employee.is_active
                            ? 'bg-success/10 text-success'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {employee.is_active ? 'نشط' : 'غير نشط'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default EmployeesPage;

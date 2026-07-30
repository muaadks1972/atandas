import React, { useEffect, useState } from 'react';
import api from '../api/axios';
import { toast } from 'sonner';
import { FileText, Download, Filter } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const ReportsPage = () => {
  const [employees, setEmployees] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState('');

  const [filters, setFilters] = useState({
    employee_id: 'all', start_date: '', end_date: '', status: 'all'
  });

  useEffect(() => {
    api.get('/employees').then(r => setEmployees(r.data)).catch(() => {});
    runReport();
  }, []);

  const buildQuery = () => {
    const params = new URLSearchParams();
    if (filters.employee_id !== 'all') params.append('employee_id', filters.employee_id);
    if (filters.status !== 'all') params.append('status', filters.status);
    if (filters.start_date) params.append('start_date', filters.start_date);
    if (filters.end_date) params.append('end_date', filters.end_date);
    return params.toString();
  };

  const runReport = async () => {
    setLoading(true);
    try {
      const q = buildQuery();
      const res = await api.get(`/reports/leaves${q ? '?' + q : ''}`);
      setLeaves(res.data.leaves || []);
    } catch (error) {
      toast.error('فشل تحميل التقرير');
    } finally {
      setLoading(false);
    }
  };

  const downloadFile = async (format) => {
    setDownloading(format);
    try {
      const q = buildQuery();
      const res = await api.get(`/reports/leaves/export/${format}${q ? '?' + q : ''}`, { responseType: 'blob' });
      const blob = new Blob([res.data]);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const ext = format === 'excel' ? 'xlsx' : format;
      link.download = `leaves_report_${new Date().toISOString().slice(0, 10)}.${ext}`;
      link.click();
      URL.revokeObjectURL(url);
      toast.success(`تم تحميل التقرير بصيغة ${format.toUpperCase()}`);
    } catch (error) {
      toast.error('فشل تحميل التقرير');
    } finally {
      setDownloading('');
    }
  };

  return (
    <div className="space-y-6" data-testid="reports-page">
      <div className="glass-card p-6">
        <h1 className="text-3xl font-bold text-slate-900 font-heading mb-2">التقارير</h1>
        <p className="text-slate-600">استخراج تقارير الإجازات مع فلترة متقدمة</p>
      </div>

      <div className="glass-card p-6">
        <h2 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
          <Filter className="text-primary" size={20} /> الفلترة
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
          <div>
            <Label className="font-semibold mb-2 block">الموظف</Label>
            <Select value={filters.employee_id} onValueChange={(v) => setFilters({ ...filters, employee_id: v })}>
              <SelectTrigger data-testid="filter-employee-select"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">كل الموظفين</SelectItem>
                {employees.map(e => <SelectItem key={e.id} value={e.id}>{e.full_name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="font-semibold mb-2 block">الحالة</Label>
            <Select value={filters.status} onValueChange={(v) => setFilters({ ...filters, status: v })}>
              <SelectTrigger data-testid="filter-status-select"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">الكل</SelectItem>
                <SelectItem value="قيد_الانتظار">قيد الانتظار</SelectItem>
                <SelectItem value="موافقة_نهائية">موافق نهائياً</SelectItem>
                <SelectItem value="مرفوض">مرفوض</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="font-semibold mb-2 block">من تاريخ</Label>
            <Input type="date" value={filters.start_date} onChange={(e) => setFilters({ ...filters, start_date: e.target.value })} data-testid="filter-start-date" />
          </div>
          <div>
            <Label className="font-semibold mb-2 block">إلى تاريخ</Label>
            <Input type="date" value={filters.end_date} onChange={(e) => setFilters({ ...filters, end_date: e.target.value })} data-testid="filter-end-date" />
          </div>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Button onClick={runReport} className="bg-primary hover:bg-primary-hover" data-testid="apply-filters-button">
            <Filter className="ms-2" size={16} /> تطبيق الفلترة
          </Button>
          <div className="flex-1" />
          <Button onClick={() => downloadFile('csv')} variant="outline" disabled={downloading === 'csv'} data-testid="export-csv-button">
            <Download className="ms-2" size={16} /> CSV
          </Button>
          <Button onClick={() => downloadFile('excel')} variant="outline" className="border-success text-success hover:bg-success/10" disabled={downloading === 'excel'} data-testid="export-excel-button">
            <Download className="ms-2" size={16} /> Excel
          </Button>
          <Button onClick={() => downloadFile('pdf')} variant="outline" className="border-danger text-danger hover:bg-danger/10" disabled={downloading === 'pdf'} data-testid="export-pdf-button">
            <Download className="ms-2" size={16} /> PDF
          </Button>
        </div>
      </div>

      <div className="glass-card p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <FileText className="text-primary" size={20} /> النتائج
          </h2>
          <span className="px-3 py-1 bg-primary/10 text-primary rounded-full text-sm font-semibold" data-testid="results-count">
            {leaves.length} طلب
          </span>
        </div>

        {loading ? (
          <div className="text-center py-8"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div></div>
        ) : leaves.length === 0 ? (
          <p className="text-slate-500 text-center py-8">لا توجد نتائج مطابقة للفلترة</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200">
                  <th className="text-right py-3 px-3 font-semibold text-slate-700">الموظف</th>
                  <th className="text-right py-3 px-3 font-semibold text-slate-700">الرقم</th>
                  <th className="text-right py-3 px-3 font-semibold text-slate-700">النوع</th>
                  <th className="text-right py-3 px-3 font-semibold text-slate-700">من</th>
                  <th className="text-right py-3 px-3 font-semibold text-slate-700">إلى</th>
                  <th className="text-right py-3 px-3 font-semibold text-slate-700">الأيام</th>
                  <th className="text-right py-3 px-3 font-semibold text-slate-700">الحالة</th>
                </tr>
              </thead>
              <tbody>
                {leaves.map((l, idx) => (
                  <tr key={idx} className="border-b border-slate-100 hover:bg-white/40">
                    <td className="py-2 px-3 font-semibold text-slate-800">{l.employee_name}</td>
                    <td className="py-2 px-3 text-slate-600">{l.employee_number}</td>
                    <td className="py-2 px-3 text-slate-700">{l.leave_type}</td>
                    <td className="py-2 px-3 text-slate-700">{l.start_date}</td>
                    <td className="py-2 px-3 text-slate-700">{l.end_date}</td>
                    <td className="py-2 px-3 text-slate-700">{l.days_count}</td>
                    <td className="py-2 px-3">
                      <span className="px-2 py-1 bg-primary/10 text-primary rounded-full text-xs">{l.status}</span>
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

export default ReportsPage;

import React, { useEffect, useState } from 'react';
import api from '../api/axios';
import { toast } from 'sonner';
import { FileText, Download, Filter, Calendar as CalendarIcon, Users, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const ReportsPage = () => {
  const [tab, setTab] = useState('leaves');
  const [employees, setEmployees] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState('');
  const [filters, setFilters] = useState({ employee_id: 'all', start_date: '', end_date: '', status: 'all' });

  // Attendance monthly state
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [attGroups, setAttGroups] = useState([]);
  const [attLoading, setAttLoading] = useState(false);

  useEffect(() => {
    api.get('/employees').then(r => setEmployees(r.data)).catch(() => {});
    runReport();
    loadAttendance(month);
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
    } catch (e) { toast.error('فشل تحميل التقرير'); } finally { setLoading(false); }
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
    } catch (e) { toast.error('فشل تحميل التقرير'); } finally { setDownloading(''); }
  };

  const loadAttendance = async (m) => {
    setAttLoading(true);
    try {
      const res = await api.get(`/reports/attendance/monthly?month=${m}`);
      setAttGroups(res.data.groups || []);
    } catch (e) { toast.error('فشل تحميل تقرير الحضور'); } finally { setAttLoading(false); }
  };

  const downloadAttendancePdf = async () => {
    setDownloading('att-pdf');
    try {
      const res = await api.get(`/reports/attendance/monthly/pdf?month=${month}`, { responseType: 'blob' });
      const blob = new Blob([res.data], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `attendance_${month}.pdf`;
      link.click();
      URL.revokeObjectURL(url);
      toast.success('تم تحميل تقرير الحضور PDF');
    } catch (e) { toast.error('فشل تحميل PDF'); } finally { setDownloading(''); }
  };

  const formatTime = (iso) => iso ? new Date(iso).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }) : '—';

  return (
    <div className="space-y-6" data-testid="reports-page">
      <div className="glass-card p-6">
        <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-100 font-heading mb-2">التقارير</h1>
        <p className="text-slate-600 dark:text-slate-400">تقارير الإجازات والحضور مع تصدير PDF عربي</p>
      </div>

      <div className="flex gap-2 flex-wrap">
        <button onClick={() => setTab('leaves')} className={`px-5 py-2.5 rounded-2xl font-semibold transition-colors ${tab === 'leaves' ? 'bg-primary text-white shadow-lg' : 'bg-white/60 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200 hover:bg-white'}`} data-testid="tab-leaves">
          <FileText size={16} className="inline ms-2" /> تقرير الإجازات
        </button>
        <button onClick={() => setTab('attendance')} className={`px-5 py-2.5 rounded-2xl font-semibold transition-colors ${tab === 'attendance' ? 'bg-primary text-white shadow-lg' : 'bg-white/60 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200 hover:bg-white'}`} data-testid="tab-attendance">
          <Clock size={16} className="inline ms-2" /> تقرير الحضور الشهري
        </button>
      </div>

      {tab === 'leaves' && (
        <>
          <div className="glass-card p-6">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-4 flex items-center gap-2"><Filter className="text-primary" size={20} /> الفلترة</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
              <div>
                <Label className="font-semibold mb-2 block dark:text-slate-200">الموظف</Label>
                <Select value={filters.employee_id} onValueChange={(v) => setFilters({ ...filters, employee_id: v })}>
                  <SelectTrigger data-testid="filter-employee-select"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">كل الموظفين</SelectItem>
                    {employees.map(e => <SelectItem key={e.id} value={e.id}>{e.full_name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="font-semibold mb-2 block dark:text-slate-200">الحالة</Label>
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
                <Label className="font-semibold mb-2 block dark:text-slate-200">من تاريخ</Label>
                <Input type="date" value={filters.start_date} onChange={(e) => setFilters({ ...filters, start_date: e.target.value })} data-testid="filter-start-date" />
              </div>
              <div>
                <Label className="font-semibold mb-2 block dark:text-slate-200">إلى تاريخ</Label>
                <Input type="date" value={filters.end_date} onChange={(e) => setFilters({ ...filters, end_date: e.target.value })} data-testid="filter-end-date" />
              </div>
            </div>
            <div className="flex gap-2 flex-wrap">
              <Button onClick={runReport} className="bg-primary hover:bg-primary-hover" data-testid="apply-filters-button"><Filter className="ms-2" size={16} /> تطبيق الفلترة</Button>
              <div className="flex-1" />
              <Button onClick={() => downloadFile('csv')} variant="outline" disabled={downloading === 'csv'} data-testid="export-csv-button"><Download className="ms-2" size={16} /> CSV</Button>
              <Button onClick={() => downloadFile('excel')} variant="outline" className="border-success text-success hover:bg-success/10" disabled={downloading === 'excel'} data-testid="export-excel-button"><Download className="ms-2" size={16} /> Excel</Button>
              <Button onClick={() => downloadFile('pdf')} variant="outline" className="border-danger text-danger hover:bg-danger/10" disabled={downloading === 'pdf'} data-testid="export-pdf-button"><Download className="ms-2" size={16} /> PDF</Button>
            </div>
          </div>
          <div className="glass-card p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2"><FileText className="text-primary" size={20} /> النتائج</h2>
              <span className="px-3 py-1 bg-primary/10 text-primary rounded-full text-sm font-semibold" data-testid="results-count">{leaves.length} طلب</span>
            </div>
            {loading ? (
              <div className="text-center py-8"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div></div>
            ) : leaves.length === 0 ? (
              <p className="text-slate-500 dark:text-slate-400 text-center py-8">لا توجد نتائج مطابقة للفلترة</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-700">
                      <th className="text-right py-3 px-3 font-semibold text-slate-700 dark:text-slate-200">الموظف</th>
                      <th className="text-right py-3 px-3 font-semibold text-slate-700 dark:text-slate-200">الرقم</th>
                      <th className="text-right py-3 px-3 font-semibold text-slate-700 dark:text-slate-200">النوع</th>
                      <th className="text-right py-3 px-3 font-semibold text-slate-700 dark:text-slate-200">من</th>
                      <th className="text-right py-3 px-3 font-semibold text-slate-700 dark:text-slate-200">إلى</th>
                      <th className="text-right py-3 px-3 font-semibold text-slate-700 dark:text-slate-200">الأيام</th>
                      <th className="text-right py-3 px-3 font-semibold text-slate-700 dark:text-slate-200">الحالة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {leaves.map((l, idx) => (
                      <tr key={idx} className="border-b border-slate-100 dark:border-slate-800 hover:bg-white/40 dark:hover:bg-slate-800/40">
                        <td className="py-2 px-3 font-semibold text-slate-800 dark:text-slate-100">{l.employee_name}</td>
                        <td className="py-2 px-3 text-slate-600 dark:text-slate-400">{l.employee_number}</td>
                        <td className="py-2 px-3 text-slate-700 dark:text-slate-300">{l.leave_type}</td>
                        <td className="py-2 px-3 text-slate-700 dark:text-slate-300">{l.start_date}</td>
                        <td className="py-2 px-3 text-slate-700 dark:text-slate-300">{l.end_date}</td>
                        <td className="py-2 px-3 text-slate-700 dark:text-slate-300">{l.days_count}</td>
                        <td className="py-2 px-3"><span className="px-2 py-1 bg-primary/10 text-primary rounded-full text-xs">{l.status}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {tab === 'attendance' && (
        <>
          <div className="glass-card p-6">
            <div className="flex items-center gap-3 flex-wrap">
              <CalendarIcon className="text-primary" size={20} />
              <Label className="font-semibold dark:text-slate-200">الشهر:</Label>
              <Input type="month" value={month} onChange={(e) => { setMonth(e.target.value); loadAttendance(e.target.value); }} className="max-w-[200px]" data-testid="att-month-input" />
              <Button onClick={() => loadAttendance(month)} className="bg-primary hover:bg-primary-hover" data-testid="att-apply-button"><Filter className="ms-2" size={16} /> تطبيق</Button>
              <div className="flex-1" />
              <Button onClick={downloadAttendancePdf} disabled={downloading === 'att-pdf'} variant="outline" className="border-danger text-danger hover:bg-danger/10" data-testid="att-pdf-button"><Download className="ms-2" size={16} /> تصدير PDF عربي</Button>
            </div>
          </div>

          {attLoading ? (
            <div className="glass-card p-8 text-center"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div></div>
          ) : attGroups.length === 0 ? (
            <div className="glass-card p-8 text-center text-slate-500 dark:text-slate-400">لا توجد سجلات انصراف في هذا الشهر</div>
          ) : (
            <div className="space-y-4">
              {attGroups.map((grp) => (
                <div key={grp.employee_id} className="glass-card p-6" data-testid={`att-group-${grp.employee_id}`}>
                  <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary"><Users size={22} /></div>
                      <div>
                        <p className="font-bold text-slate-900 dark:text-slate-100">{grp.employee_name}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">رقم: {grp.employee_number}</p>
                      </div>
                    </div>
                    <div className="flex gap-2 text-xs flex-wrap">
                      <span className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-full px-3 py-1">إجمالي: <strong>{grp.total_days}</strong></span>
                      <span className="bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 rounded-full px-3 py-1">يدوي: <strong>{grp.manual_count}</strong></span>
                      <span className="bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 rounded-full px-3 py-1">تلقائي: <strong>{grp.auto_count}</strong></span>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-700">
                          <th className="text-right py-2 px-3 text-slate-700 dark:text-slate-300 font-semibold">التاريخ</th>
                          <th className="text-right py-2 px-3 text-slate-700 dark:text-slate-300 font-semibold">وقت الانصراف</th>
                          <th className="text-right py-2 px-3 text-slate-700 dark:text-slate-300 font-semibold">المصدر</th>
                          <th className="text-right py-2 px-3 text-slate-700 dark:text-slate-300 font-semibold">ملاحظات</th>
                        </tr>
                      </thead>
                      <tbody>
                        {grp.records.map((r, i) => (
                          <tr key={i} className="border-b border-slate-100 dark:border-slate-800">
                            <td className="py-2 px-3 text-slate-800 dark:text-slate-200">{r.date}</td>
                            <td className="py-2 px-3 font-mono text-slate-700 dark:text-slate-300">{formatTime(r.check_out)}</td>
                            <td className="py-2 px-3">
                              <span className={`px-2 py-0.5 rounded-full text-xs ${r.source === 'طلب_إجازة' ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'}`}>
                                {r.source === 'طلب_إجازة' ? 'تلقائي - طلب إجازة' : 'يدوي'}
                              </span>
                            </td>
                            <td className="py-2 px-3 text-xs text-slate-600 dark:text-slate-400">{r.notes || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default ReportsPage;

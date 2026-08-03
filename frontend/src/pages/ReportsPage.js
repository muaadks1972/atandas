import React, { useEffect, useState } from 'react';
import api from '../api/axios';
import { toast } from 'sonner';
import { useAuth } from '../contexts/AuthContext';
import { FileText, Download, Filter, Calendar as CalendarIcon, Users, Clock, Building2, LogOut, Database, Upload, Archive, Hourglass } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const ReportsPage = () => {
  const { user: currentUser } = useAuth();
  const isAdmin = currentUser?.role === 'مدير_نظام';
  const [tab, setTab] = useState('leaves');
  const [employees, setEmployees] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState('');
  const [filters, setFilters] = useState({ employee_id: 'all', start_date: '', end_date: '', status: 'all' });

  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [attGroups, setAttGroups] = useState([]);
  const [attLoading, setAttLoading] = useState(false);

  // Department report
  const [deptMonth, setDeptMonth] = useState(new Date().toISOString().slice(0, 7));
  const [deptGroups, setDeptGroups] = useState([]);
  const [deptLoading, setDeptLoading] = useState(false);

  // Early departures report
  const [edFilter, setEdFilter] = useState({ start_date: '', end_date: '' });
  const [edRecords, setEdRecords] = useState([]);
  const [edLoading, setEdLoading] = useState(false);

  // Monthly early-departure summary
  const [edmMonth, setEdmMonth] = useState(new Date().toISOString().slice(0, 7));
  const [edmData, setEdmData] = useState(null);
  const [edmLoading, setEdmLoading] = useState(false);

  // Backup / restore
  const [restoreFile, setRestoreFile] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get('/employees').then(r => setEmployees(r.data)).catch(() => {});
    runReport();
    loadAttendance(month);
    loadDept(deptMonth);
    loadEarlyDepartures();
    loadEarlyDeparturesMonthly(edmMonth);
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

  const downloadFile = async (url, name, key) => {
    setDownloading(key);
    try {
      const res = await api.get(url, { responseType: 'blob' });
      const blob = new Blob([res.data]);
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = name;
      link.click();
      URL.revokeObjectURL(link.href);
      toast.success('تم تحميل الملف - اختر مكان الحفظ');
    } catch (e) { toast.error(e.response?.data?.detail || 'فشل التحميل'); } finally { setDownloading(''); }
  };

  const downloadLeavesFormat = (format) => {
    const q = buildQuery();
    const ext = format === 'excel' ? 'xlsx' : format;
    downloadFile(`/reports/leaves/export/${format}${q ? '?' + q : ''}`, `leaves_${new Date().toISOString().slice(0,10)}.${ext}`, format);
  };

  const loadAttendance = async (m) => {
    setAttLoading(true);
    try {
      const res = await api.get(`/reports/attendance/monthly?month=${m}`);
      setAttGroups(res.data.groups || []);
    } catch (e) { toast.error('فشل تحميل تقرير الحضور'); } finally { setAttLoading(false); }
  };

  const loadDept = async (m) => {
    setDeptLoading(true);
    try {
      const res = await api.get(`/reports/leaves/by-department?month=${m}`);
      setDeptGroups(res.data.groups || []);
    } catch (e) { toast.error('فشل تحميل تقرير الأقسام'); } finally { setDeptLoading(false); }
  };

  const loadEarlyDepartures = async () => {
    setEdLoading(true);
    try {
      const p = new URLSearchParams();
      if (edFilter.start_date) p.append('start_date', edFilter.start_date);
      if (edFilter.end_date) p.append('end_date', edFilter.end_date);
      const res = await api.get(`/reports/early-departures${p.toString() ? '?' + p.toString() : ''}`);
      setEdRecords(res.data.records || []);
    } catch (e) { toast.error('فشل تحميل تقرير المغادرات'); } finally { setEdLoading(false); }
  };

  const loadEarlyDeparturesMonthly = async (m) => {
    setEdmLoading(true);
    try {
      const res = await api.get(`/reports/early-departures/monthly?month=${m}`);
      setEdmData(res.data);
    } catch (e) { toast.error('فشل تحميل التقرير الشهري للمغادرات'); } finally { setEdmLoading(false); }
  };

  const restoreBackup = async () => {
    if (!restoreFile) { toast.error('اختر ملف النسخة الاحتياطية أولاً'); return; }
    if (!window.confirm('هذا سيستبدل كل بيانات النظام الحالية بمحتوى الملف. متابعة؟')) return;
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', restoreFile);
      const res = await api.post('/reports/restore', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      toast.success(`تم الاسترجاع بنجاح: ${JSON.stringify(res.data.restored)}`);
      setRestoreFile(null);
    } catch (e) {
      toast.error(e.response?.data?.detail || 'فشل الاسترجاع');
    } finally { setBusy(false); }
  };

  const formatTime = (iso) => iso ? new Date(iso).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }) : '—';
  const cleanText = (s) => (s || '').replace(/_/g, ' ');

  const tabButton = (id, label, Icon) => (
    <button onClick={() => setTab(id)} className={`px-5 py-2.5 rounded-2xl font-semibold transition-colors ${tab === id ? 'bg-primary text-white shadow-lg' : 'bg-white/60 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200 hover:bg-white'}`} data-testid={`tab-${id}`}>
      <Icon size={16} className="inline ms-2" /> {label}
    </button>
  );

  return (
    <div className="space-y-6" data-testid="reports-page">
      <div className="glass-card p-6">
        <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-100 font-heading mb-2">التقارير والنسخ الاحتياطي</h1>
        <p className="text-slate-600 dark:text-slate-400">تقارير الإجازات والحضور مع تصدير PDF/Excel ونسخ احتياطي كامل</p>
      </div>

      <div className="flex gap-2 flex-wrap">
        {tabButton('leaves', 'تقرير الإجازات', FileText)}
        {tabButton('attendance', 'الحضور الشهري', Clock)}
        {tabButton('by-department', 'إجازات الأقسام', Building2)}
        {tabButton('early-departures', 'المغادرات المبكرة', LogOut)}
        {tabButton('early-departures-monthly', 'ملخص المغادرات الشهري', Hourglass)}
        {tabButton('export', 'تصدير Excel شامل', Database)}
        {isAdmin && tabButton('backup', 'نسخ احتياطي', Archive)}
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
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">الكل</SelectItem>
                    <SelectItem value="قيد_الانتظار">قيد الانتظار</SelectItem>
                    <SelectItem value="موافقة_نهائية">موافق نهائياً</SelectItem>
                    <SelectItem value="مرفوض">مرفوض</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="font-semibold mb-2 block dark:text-slate-200">من</Label>
                <Input type="date" value={filters.start_date} onChange={(e) => setFilters({ ...filters, start_date: e.target.value })} />
              </div>
              <div>
                <Label className="font-semibold mb-2 block dark:text-slate-200">إلى</Label>
                <Input type="date" value={filters.end_date} onChange={(e) => setFilters({ ...filters, end_date: e.target.value })} />
              </div>
            </div>
            <div className="flex gap-2 flex-wrap">
              <Button onClick={runReport} className="bg-primary hover:bg-primary-hover"><Filter className="ms-2" size={16} /> تطبيق</Button>
              <div className="flex-1" />
              <Button onClick={() => downloadLeavesFormat('csv')} variant="outline" disabled={downloading === 'csv'}><Download className="ms-2" size={16} /> CSV</Button>
              <Button onClick={() => downloadLeavesFormat('excel')} variant="outline" className="border-success text-success hover:bg-success/10" disabled={downloading === 'excel'}><Download className="ms-2" size={16} /> Excel</Button>
              <Button onClick={() => downloadLeavesFormat('pdf')} variant="outline" className="border-danger text-danger hover:bg-danger/10" disabled={downloading === 'pdf'} data-testid="export-pdf-button"><Download className="ms-2" size={16} /> PDF</Button>
            </div>
          </div>
          <div className="glass-card p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2"><FileText className="text-primary" size={20} /> النتائج</h2>
              <span className="px-3 py-1 bg-primary/10 text-primary rounded-full text-sm font-semibold">{leaves.length} طلب</span>
            </div>
            {loading ? <div className="text-center py-8"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div></div>
              : leaves.length === 0 ? <p className="text-slate-500 dark:text-slate-400 text-center py-8">لا توجد نتائج</p>
              : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-700">
                        {['ت','الموظف','الرقم','القسم/الشعبة','النوع','من','إلى','الأيام','الحالة'].map(h => <th key={h} className="text-right py-3 px-3 font-semibold text-slate-700 dark:text-slate-200">{h}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {leaves.map((l, idx) => (
                        <tr key={l.id || `${l.employee_id}-${l.start_date}-${l.end_date}-${l.leave_type}`} className="border-b border-slate-100 dark:border-slate-800">
                          <td className="py-2 px-3 font-mono text-slate-500">{idx + 1}</td>
                          <td className="py-2 px-3 font-semibold">{l.employee_name}</td>
                          <td className="py-2 px-3">{l.employee_number}</td>
                          <td className="py-2 px-3 text-slate-600 dark:text-slate-400">{l.unit_name || '—'}</td>
                          <td className="py-2 px-3">{cleanText(l.leave_type)}</td>
                          <td className="py-2 px-3">{l.start_date}</td>
                          <td className="py-2 px-3">{l.end_date}</td>
                          <td className="py-2 px-3">{l.days_count}</td>
                          <td className="py-2 px-3"><span className="px-2 py-1 bg-primary/10 text-primary rounded-full text-xs">{cleanText(l.status)}</span></td>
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
              <Input type="month" value={month} onChange={(e) => { setMonth(e.target.value); loadAttendance(e.target.value); }} className="max-w-[200px]" />
              <Button onClick={() => loadAttendance(month)} className="bg-primary hover:bg-primary-hover"><Filter className="ms-2" size={16} /> تطبيق</Button>
              <div className="flex-1" />
              <Button onClick={() => downloadFile(`/reports/attendance/monthly/pdf?month=${month}`, `attendance_${month}.pdf`, 'att-pdf')} disabled={downloading === 'att-pdf'} variant="outline" className="border-danger text-danger hover:bg-danger/10"><Download className="ms-2" size={16} /> تصدير PDF</Button>
            </div>
          </div>
          {attLoading ? <div className="glass-card p-8 text-center"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div></div>
            : attGroups.length === 0 ? <div className="glass-card p-8 text-center text-slate-500 dark:text-slate-400">لا توجد سجلات</div>
            : <div className="space-y-4">{attGroups.map((g, idx) => (
                <div key={g.employee_id} className="glass-card p-6">
                  <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
                    <div className="flex items-center gap-3"><span className="w-8 h-8 rounded-full bg-primary/10 text-primary font-bold flex items-center justify-center text-sm">{idx + 1}</span><div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary"><Users size={18} /></div><div><p className="font-bold">{g.employee_name}</p><p className="text-xs text-slate-500">رقم: {g.employee_number} • {g.unit_name || '—'}</p></div></div>
                    <div className="flex gap-2 text-xs">
                      <span className="bg-slate-100 rounded-full px-3 py-1">إجمالي: <strong>{g.total_days}</strong></span>
                      <span className="bg-blue-100 text-blue-700 rounded-full px-3 py-1">يدوي: <strong>{g.manual_count}</strong></span>
                      <span className="bg-amber-100 text-amber-700 rounded-full px-3 py-1">تلقائي: <strong>{g.auto_count}</strong></span>
                    </div>
                  </div>
                </div>
              ))}</div>
          }
        </>
      )}

      {tab === 'by-department' && (
        <>
          <div className="glass-card p-6">
            <div className="flex items-center gap-3 flex-wrap">
              <Building2 className="text-primary" size={20} />
              <Label className="font-semibold dark:text-slate-200">الشهر:</Label>
              <Input type="month" value={deptMonth} onChange={(e) => { setDeptMonth(e.target.value); loadDept(e.target.value); }} className="max-w-[200px]" data-testid="dept-month-input" />
              <Button onClick={() => loadDept(deptMonth)} className="bg-primary hover:bg-primary-hover"><Filter className="ms-2" size={16} /> تطبيق</Button>
              <div className="flex-1" />
              <Button onClick={() => downloadFile(`/reports/leaves/by-department/pdf?month=${deptMonth}`, `dept_leaves_${deptMonth}.pdf`, 'dept-pdf')} disabled={downloading === 'dept-pdf'} variant="outline" className="border-danger text-danger hover:bg-danger/10" data-testid="dept-pdf-button"><Download className="ms-2" size={16} /> تصدير PDF</Button>
            </div>
          </div>

          {deptLoading ? <div className="glass-card p-8 text-center"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div></div>
            : deptGroups.length === 0 ? <div className="glass-card p-8 text-center text-slate-500 dark:text-slate-400">لا توجد بيانات لهذا الشهر</div>
            : <div className="space-y-4">
              {deptGroups.map((g) => (
                <div key={g.department_id || 'no-dept'} className="glass-card p-6" data-testid={`dept-card-${g.department_id || 'none'}`}>
                  <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary"><Building2 size={22} /></div>
                      <div>
                        <p className="font-bold text-slate-900 dark:text-slate-100 text-lg">{g.department_name}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">إجمالي الطلبات: {g.total_leaves} - عدد الموظفين: {g.employees.length}</p>
                      </div>
                    </div>
                    <div className="flex gap-2 flex-wrap">
                      {Object.entries(g.types_breakdown).map(([t, n]) => (
                        <span key={t} className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-full px-3 py-1 text-xs">{cleanText(t)}: <strong>{n}</strong></span>
                      ))}
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-700">
                          {['الموظف','رقم','عدد الطلبات','مجموع الأيام'].map(h => <th key={h} className="text-right py-2 px-3 font-semibold">{h}</th>)}
                        </tr>
                      </thead>
                      <tbody>
                        {g.employees.map((e) => (
                          <tr key={e.employee_id} className="border-b border-slate-100 dark:border-slate-800">
                            <td className="py-2 px-3 font-semibold">{e.employee_name}</td>
                            <td className="py-2 px-3">{e.employee_number}</td>
                            <td className="py-2 px-3">{e.leaves_count}</td>
                            <td className="py-2 px-3 text-primary font-bold">{e.total_days}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          }
        </>
      )}

      {tab === 'early-departures' && (
        <>
          <div className="glass-card p-6">
            <div className="flex items-center gap-3 flex-wrap">
              <LogOut className="text-primary" size={20} />
              <Label className="font-semibold dark:text-slate-200">من</Label>
              <Input type="date" value={edFilter.start_date} onChange={(e) => setEdFilter({ ...edFilter, start_date: e.target.value })} className="max-w-[180px]" data-testid="ed-start-date" />
              <Label className="font-semibold dark:text-slate-200">إلى</Label>
              <Input type="date" value={edFilter.end_date} onChange={(e) => setEdFilter({ ...edFilter, end_date: e.target.value })} className="max-w-[180px]" data-testid="ed-end-date" />
              <Button onClick={loadEarlyDepartures} className="bg-primary hover:bg-primary-hover"><Filter className="ms-2" size={16} /> تطبيق</Button>
              <div className="flex-1" />
              <Button onClick={() => {
                const p = new URLSearchParams();
                if (edFilter.start_date) p.append('start_date', edFilter.start_date);
                if (edFilter.end_date) p.append('end_date', edFilter.end_date);
                downloadFile(`/reports/early-departures/pdf${p.toString() ? '?' + p.toString() : ''}`, `early_departures.pdf`, 'ed-pdf');
              }} disabled={downloading === 'ed-pdf'} variant="outline" className="border-danger text-danger hover:bg-danger/10" data-testid="ed-pdf-button"><Download className="ms-2" size={16} /> تصدير PDF</Button>
            </div>
          </div>
          <div className="glass-card p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold flex items-center gap-2"><LogOut className="text-primary" size={20} /> السجل</h2>
              <span className="px-3 py-1 bg-primary/10 text-primary rounded-full text-sm font-semibold">{edRecords.length} طلب</span>
            </div>
            {edLoading ? <div className="text-center py-8"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div></div>
              : edRecords.length === 0 ? <p className="text-slate-500 dark:text-slate-400 text-center py-8">لا توجد مغادرات</p>
              : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-700">
                        {['ت','الموظف','القسم/الشعبة','التاريخ','وقت المغادرة','السبب','الحالة'].map(h => <th key={h} className="text-right py-2 px-3 font-semibold">{h}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {edRecords.map((r, idx) => (
                        <tr key={r.id} className="border-b border-slate-100 dark:border-slate-800" data-testid={`ed-row-${r.id}`}>
                          <td className="py-2 px-3 font-mono text-slate-500">{idx + 1}</td>
                          <td className="py-2 px-3 font-semibold">{r.employee_name}</td>
                          <td className="py-2 px-3">{r.department_name}</td>
                          <td className="py-2 px-3">{r.start_date}</td>
                          <td className="py-2 px-3 font-mono">{formatTime(r.created_at)}</td>
                          <td className="py-2 px-3 text-slate-600 dark:text-slate-400">{r.reason || '—'}</td>
                          <td className="py-2 px-3"><span className="px-2 py-1 bg-primary/10 text-primary rounded-full text-xs">{cleanText(r.status)}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
          </div>
        </>
      )}

      {tab === 'early-departures-monthly' && (
        <>
          <div className="glass-card p-6">
            <div className="flex items-center gap-3 flex-wrap">
              <Hourglass className="text-primary" size={20} />
              <Label className="font-semibold dark:text-slate-200">الشهر</Label>
              <Input type="month" value={edmMonth} onChange={(e) => { setEdmMonth(e.target.value); loadEarlyDeparturesMonthly(e.target.value); }} className="max-w-[200px]" data-testid="edm-month-input" />
              <div className="flex-1" />
              <Button onClick={() => downloadFile(`/reports/early-departures/monthly/pdf?month=${edmMonth}`, `early_departures_monthly_${edmMonth}.pdf`, 'edm-pdf')} disabled={downloading === 'edm-pdf'} variant="outline" className="border-danger text-danger hover:bg-danger/10" data-testid="edm-pdf-button">
                <Download className="ms-2" size={16} /> تصدير PDF
              </Button>
            </div>
          </div>
          <div className="glass-card p-6">
            {edmLoading ? (
              <div className="text-center py-8"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div></div>
            ) : !edmData || !edmData.groups?.length ? (
              <p className="text-slate-500 dark:text-slate-400 text-center py-8">لا توجد مغادرات في هذا الشهر</p>
            ) : (
              <>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
                  <div className="rounded-2xl bg-primary/5 border border-primary/20 p-4 text-center">
                    <p className="text-xs text-primary mb-1">القاعدة</p>
                    <p className="text-2xl font-bold text-primary" data-testid="edm-rule">كل {edmData.hours_per_leave_day} س = يوم</p>
                  </div>
                  <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 p-4 text-center">
                    <p className="text-xs text-emerald-700 mb-1">الموظفون</p>
                    <p className="text-2xl font-bold text-emerald-800" data-testid="edm-employees">{edmData.total_employees}</p>
                  </div>
                  <div className="rounded-2xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 p-4 text-center">
                    <p className="text-xs text-amber-700 mb-1">إجمالي الساعات المعتمدة</p>
                    <p className="text-2xl font-bold text-amber-800" data-testid="edm-hours">{edmData.total_approved_hours}</p>
                  </div>
                  <div className="rounded-2xl bg-red-50 dark:bg-red-900/20 border border-red-200 p-4 text-center">
                    <p className="text-xs text-red-700 mb-1">إجمالي الأيام المخصومة</p>
                    <p className="text-2xl font-bold text-red-800" data-testid="edm-days">{edmData.total_deducted_days}</p>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-700">
                        {['ت','الموظف','الرقم','القسم/الشعبة','إجمالي الطلبات','معتمدة','ساعات معتمدة','ساعات قيد الموافقة','أيام مخصومة'].map(h => (
                          <th key={h} className="text-right py-2 px-3 font-semibold">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {edmData.groups.map((g, idx) => (
                        <tr key={g.employee_id} className="border-b border-slate-100 dark:border-slate-800 hover:bg-white/40 dark:hover:bg-slate-800/40" data-testid={`edm-row-${g.employee_id}`}>
                          <td className="py-2 px-3 font-mono text-slate-500">{idx + 1}</td>
                          <td className="py-2 px-3 font-semibold">{g.employee_name}</td>
                          <td className="py-2 px-3 font-mono text-slate-600">{g.employee_number}</td>
                          <td className="py-2 px-3 text-slate-600">{g.department_name}</td>
                          <td className="py-2 px-3">{g.total_requests}</td>
                          <td className="py-2 px-3 text-emerald-700 font-semibold">{g.approved_requests}</td>
                          <td className="py-2 px-3 font-mono text-emerald-800">{g.approved_hours}</td>
                          <td className="py-2 px-3 font-mono text-amber-700">{g.pending_hours}</td>
                          <td className="py-2 px-3">
                            <span className="px-2 py-1 rounded-full bg-red-100 text-red-700 text-xs font-bold">{g.deducted_days}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </>
      )}

      {tab === 'export' && (
        <div className="glass-card p-8 text-center" data-testid="export-tab">
          <Database className="mx-auto text-primary" size={64} />
          <h2 className="text-2xl font-bold mt-4 mb-2">تصدير جميع البيانات إلى Excel</h2>
          <p className="text-slate-600 dark:text-slate-400 mb-6">
            {isAdmin
              ? 'ملف Excel واحد بأوراق منفصلة: الموظفون، الإجازات، الحضور، الأقسام، الشعب، سجل التدقيق'
              : 'ملف Excel يشمل بيانات موظفي وحدتك فقط: الموظفون، الإجازات، الحضور، ومعلومات القسم/الشعبة'}
          </p>
          <Button onClick={() => downloadFile('/reports/export-all', `system_export_${new Date().toISOString().slice(0,10)}.xlsx`, 'export-all')} disabled={downloading === 'export-all'} className="bg-primary hover:bg-primary-hover" data-testid="export-all-button">
            <Download className="ms-2" size={18} /> {downloading === 'export-all' ? 'جاري التصدير...' : 'تنزيل ملف Excel شامل'}
          </Button>
        </div>
      )}

      {tab === 'backup' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4" data-testid="backup-tab">
          <div className="glass-card p-6">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-900/40 flex items-center justify-center text-emerald-700 dark:text-emerald-300"><Archive size={22} /></div>
              <div>
                <h3 className="text-lg font-bold">تحميل نسخة احتياطية</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">حفظ الكامل لكل البيانات (المتصفح سيسألك عن مسار الحفظ)</p>
              </div>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400 mb-4">النسخة تشمل: المستخدمين، الإجازات، الحضور، الأقسام، الشعب، الإعدادات، سجل التدقيق. الملف بصيغة JSON.</p>
            <Button onClick={() => downloadFile('/reports/backup', `gcaan_backup_${new Date().toISOString().slice(0,19).replace(/[:T]/g,'')}.json`, 'backup')} disabled={downloading === 'backup'} className="bg-emerald-600 hover:bg-emerald-700 text-white w-full" data-testid="backup-download-button">
              <Download className="ms-2" size={16} /> {downloading === 'backup' ? 'جاري الإنشاء...' : 'تحميل نسخة احتياطية'}
            </Button>
          </div>

          <div className="glass-card p-6">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-12 h-12 rounded-2xl bg-amber-100 dark:bg-amber-900/40 flex items-center justify-center text-amber-700 dark:text-amber-300"><Upload size={22} /></div>
              <div>
                <h3 className="text-lg font-bold">استرجاع نسخة احتياطية</h3>
                <p className="text-xs text-red-600 dark:text-red-400">⚠️ سيستبدل كل البيانات الحالية</p>
              </div>
            </div>
            <div className="mb-4">
              <Label className="font-semibold mb-2 block text-sm">ملف النسخة (JSON)</Label>
              <Input type="file" accept=".json" onChange={(e) => setRestoreFile(e.target.files?.[0])} data-testid="restore-file-input" />
            </div>
            <Button onClick={restoreBackup} disabled={busy || !restoreFile} className="bg-amber-600 hover:bg-amber-700 text-white w-full" data-testid="restore-button">
              <Upload className="ms-2" size={16} /> {busy ? 'جاري الاسترجاع...' : 'استرجاع من الملف'}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};

export default ReportsPage;

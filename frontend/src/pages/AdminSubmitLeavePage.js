import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useSettings } from '../contexts/SettingsContext';
import api from '../api/axios';
import { toast } from 'sonner';
import { Users, Send, CheckSquare, Square, Building2, Briefcase, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const AdminSubmitLeavePage = () => {
  const { user } = useAuth();
  const { settings } = useSettings();
  const [employees, setEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [sections, setSections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [filterDept, setFilterDept] = useState('all');
  const [filterSection, setFilterSection] = useState('all');
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);

  const [leaveType, setLeaveType] = useState('سنوية');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(new Date().toISOString().slice(0, 10));
  const [hours, setHours] = useState('1');
  const [reason, setReason] = useState('');
  const [orderNumber, setOrderNumber] = useState('');
  const [destination, setDestination] = useState('');

  const leaveTypes = settings.leave_types || [];
  const isEarly = leaveType === 'مغادرة_مبكرة';

  const daysCount = useMemo(() => {
    if (!startDate || !endDate) return 0;
    const s = new Date(startDate);
    const e = new Date(endDate);
    if (isNaN(s.getTime()) || isNaN(e.getTime())) return 0;
    const diff = Math.ceil(Math.abs(e - s) / (1000 * 60 * 60 * 24)) + 1;
    return diff > 0 ? diff : 0;
  }, [startDate, endDate]);

  useEffect(() => {
    Promise.all([
      api.get('/employees').catch(() => ({ data: [] })),
      api.get('/organization/departments').catch(() => ({ data: [] })),
      api.get('/organization/sections').catch(() => ({ data: [] })),
    ]).then(([e, d, s]) => {
      setEmployees(e.data || []);
      setDepartments(d.data || []);
      setSections(s.data || []);
      setLoading(false);
    });
  }, []);

  const filteredSections = useMemo(() => (
    filterDept === 'all' ? sections : sections.filter(s => s.department_id === filterDept)
  ), [sections, filterDept]);

  const filteredEmployees = useMemo(() => {
    const q = search.trim();
    return employees.filter(e => {
      if (e.role !== 'موظف') return false;
      if (filterDept !== 'all' && e.department_id !== filterDept) return false;
      if (filterSection !== 'all' && e.section_id !== filterSection) return false;
      if (q && !(e.full_name?.includes(q) || e.employee_number?.includes(q) || e.username?.includes(q))) return false;
      return true;
    });
  }, [employees, filterDept, filterSection, search]);

  const allShownIds = filteredEmployees.map(e => e.id);
  const allSelected = allShownIds.length > 0 && allShownIds.every(id => selectedIds.includes(id));

  const toggleOne = (id) => {
    setSelectedIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };
  const toggleAll = () => {
    setSelectedIds(allSelected ? selectedIds.filter(id => !allShownIds.includes(id)) : Array.from(new Set([...selectedIds, ...allShownIds])));
  };

  const submit = async () => {
    if (!selectedIds.length) { toast.error('اختر موظفاً واحداً على الأقل'); return; }
    if (!leaveType) { toast.error('اختر نوع الإجازة'); return; }
    if (!startDate || !endDate) { toast.error('حدد التواريخ'); return; }
    if (!isEarly && (!daysCount || daysCount <= 0)) { toast.error('تاريخ النهاية يجب أن يكون بعد تاريخ البداية'); return; }
    if (isEarly) {
      const h = parseFloat(hours);
      if (!h || h <= 0 || h > 8) { toast.error('عدد الساعات يجب أن يكون بين 0.5 و 8'); return; }
    }
    if (!window.confirm(`تأكيد تقديم طلب ${leaveType.replace('_', ' ')} لعدد ${selectedIds.length} موظف؟`)) return;

    setSubmitting(true);
    try {
      const payload = {
        employee_ids: selectedIds,
        leave_type: leaveType,
        start_date: startDate,
        end_date: endDate,
        days_count: isEarly ? 0 : daysCount,
      };
      if (isEarly) payload.hours = parseFloat(hours);
      if (reason.trim()) payload.reason = reason.trim();
      if (orderNumber.trim()) payload.order_number = orderNumber.trim();
      if (destination.trim()) payload.destination = destination.trim();

      const res = await api.post('/leave-requests/submit-for', payload);
      const created = res.data.created_ids?.length || 0;
      const failed = res.data.failed?.length || 0;
      toast.success(`تم تقديم ${created} طلب بنجاح${failed ? ` (فشل ${failed})` : ''}`);
      setSelectedIds([]);
      setReason(''); setOrderNumber(''); setDestination('');
    } catch (e) {
      toast.error(e.response?.data?.detail || 'فشل التقديم');
    } finally { setSubmitting(false); }
  };

  if (loading) {
    return (
      <div className="min-h-[400px] flex items-center justify-center" data-testid="admin-submit-loading">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="admin-submit-leave-page">
      <div className="glass-card p-6">
        <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-100 font-heading mb-2 flex items-center gap-3">
          <Briefcase className="text-primary" size={28} /> تقديم إجازة لموظف أو مجموعة موظفين
        </h1>
        <p className="text-slate-600 dark:text-slate-400">
          يُرفع الطلب تلقائياً إلى رئيس القسم للمصادقة النهائية. متاح لمكاتب إدارية الأقسام والشعب.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Employees selection - 2 cols */}
        <div className="lg:col-span-2 space-y-4">
          <div className="glass-card p-6">
            <h2 className="font-bold text-slate-900 dark:text-slate-100 mb-4 flex items-center gap-2 font-heading">
              <Users className="text-primary" size={22} /> اختيار الموظفين
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
              <div>
                <Label className="text-xs font-semibold mb-1 block">القسم</Label>
                <Select value={filterDept} onValueChange={(v) => { setFilterDept(v); setFilterSection('all'); }}>
                  <SelectTrigger data-testid="filter-department"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">كل الأقسام</SelectItem>
                    {departments.map(d => <SelectItem key={d.id} value={d.id}>{d.name_ar}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs font-semibold mb-1 block">الشعبة</Label>
                <Select value={filterSection} onValueChange={setFilterSection}>
                  <SelectTrigger data-testid="filter-section"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">كل الشعب</SelectItem>
                    {filteredSections.map(s => <SelectItem key={s.id} value={s.id}>{s.name_ar}{!s.department_id ? ' — شعبة راسية' : ''}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs font-semibold mb-1 block">بحث</Label>
                <div className="relative">
                  <Search className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                  <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="اسم / رقم وظيفي" className="ps-9" data-testid="filter-search" />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
              <button onClick={toggleAll} className="flex items-center gap-2 px-3 py-2 rounded-2xl bg-white/60 dark:bg-slate-800/60 border border-white/60 dark:border-slate-700 hover:bg-white text-sm font-semibold" data-testid="toggle-all-employees">
                {allSelected ? <CheckSquare className="text-primary" size={18} /> : <Square className="text-slate-500" size={18} />}
                <span>{allSelected ? 'إلغاء تحديد الظاهر' : 'تحديد كل الظاهر'}</span>
              </button>
              <span className="text-sm text-slate-700 dark:text-slate-200">
                المحدد: <strong className="text-primary" data-testid="selected-count">{selectedIds.length}</strong> من {filteredEmployees.length} ظاهر
              </span>
            </div>

            <div className="max-h-[420px] overflow-y-auto space-y-2 pe-1">
              {filteredEmployees.length === 0 ? (
                <p className="text-center text-slate-500 py-8">لا يوجد موظفون مطابقون</p>
              ) : filteredEmployees.map((e) => {
                const isSel = selectedIds.includes(e.id);
                const dept = departments.find(d => d.id === e.department_id);
                const sec = sections.find(s => s.id === e.section_id);
                return (
                  <button
                    key={e.id}
                    onClick={() => toggleOne(e.id)}
                    className={`w-full text-right flex items-center gap-3 p-3 rounded-2xl border transition ${isSel ? 'border-primary bg-primary/5' : 'border-white/60 dark:border-slate-700 bg-white/60 dark:bg-slate-800/40 hover:bg-white'}`}
                    data-testid={`employee-row-${e.id}`}
                  >
                    {isSel ? <CheckSquare className="text-primary flex-shrink-0" size={20} /> : <Square className="text-slate-400 flex-shrink-0" size={20} />}
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">{e.full_name}</p>
                      <p className="text-xs text-slate-500 truncate flex items-center gap-1 flex-wrap">
                        <span>{e.employee_number}</span>
                        <span>•</span>
                        <span>{dept?.name_ar || 'بدون قسم'}</span>
                        {sec && (
                          <>
                            <span>•</span>
                            <span>{sec.name_ar}</span>
                            {!sec.department_id && (
                              <span className="ms-1 px-1.5 rounded-full text-[10px] bg-secondary/10 text-secondary border border-secondary/30 font-bold">شعبة راسية</span>
                            )}
                          </>
                        )}
                      </p>
                    </div>
                    <span className="text-xs text-slate-500 bg-slate-100 dark:bg-slate-800 rounded-full px-2 py-0.5">رصيد: {e.leave_balances?.annual ?? 0}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Leave form - 1 col */}
        <div className="glass-card p-6 h-fit sticky top-24" data-testid="submit-leave-form">
          <h2 className="font-bold text-slate-900 dark:text-slate-100 mb-4 flex items-center gap-2 font-heading">
            <Building2 className="text-primary" size={22} /> تفاصيل الإجازة
          </h2>
          <div className="space-y-3">
            <div>
              <Label className="text-xs font-semibold mb-1 block">نوع الإجازة *</Label>
              <Select value={leaveType} onValueChange={setLeaveType}>
                <SelectTrigger data-testid="submit-leave-type"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {leaveTypes.map(t => (
                    <SelectItem key={t.name} value={t.name}>{t.label || t.name.replace('_', ' ')}</SelectItem>
                  ))}
                  <SelectItem value="مغادرة_مبكرة">مغادرة مبكرة</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-semibold mb-1 block">من *</Label>
                <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} data-testid="submit-start-date" />
              </div>
              <div>
                <Label className="text-xs font-semibold mb-1 block">إلى *</Label>
                <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} data-testid="submit-end-date" />
              </div>
            </div>
            {isEarly ? (
              <div>
                <Label className="text-xs font-semibold mb-1 block">عدد الساعات *</Label>
                <Input type="number" min="0.5" max="8" step="0.5" value={hours} onChange={(e) => setHours(e.target.value)} data-testid="submit-hours" />
                <p className="text-[11px] text-slate-500 mt-1">بين 0.5 و 8 ساعات</p>
              </div>
            ) : (
              <div>
                <Label className="text-xs font-semibold mb-1 block">عدد الأيام *</Label>
                <Input type="number" min="1" value={daysCount} readOnly data-testid="submit-days-count" className="bg-slate-100 dark:bg-slate-800 cursor-not-allowed" />
                <p className="text-[11px] text-slate-500 mt-1">يُحسب تلقائياً من الفرق بين التاريخين</p>
              </div>
            )}
            <div>
              <Label className="text-xs font-semibold mb-1 block">رقم الأمر (اختياري)</Label>
              <Input value={orderNumber} onChange={(e) => setOrderNumber(e.target.value)} data-testid="submit-order-number" />
            </div>
            <div>
              <Label className="text-xs font-semibold mb-1 block">الوجهة (اختياري)</Label>
              <Input value={destination} onChange={(e) => setDestination(e.target.value)} data-testid="submit-destination" />
            </div>
            <div>
              <Label className="text-xs font-semibold mb-1 block">السبب (اختياري)</Label>
              <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} data-testid="submit-reason" />
            </div>

            <div className="rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 p-3 text-xs text-blue-900 dark:text-blue-200">
              سيُرفع الطلب مباشرةً إلى رئيس القسم للمصادقة النهائية.
            </div>

            <Button
              onClick={submit}
              disabled={submitting || !selectedIds.length}
              className="w-full bg-primary hover:bg-primary/90 text-white"
              data-testid="submit-leave-button"
            >
              <Send className="ms-2" size={16} />
              {submitting ? 'جاري التقديم...' : `تقديم لعدد ${selectedIds.length} موظف`}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};


export default AdminSubmitLeavePage;

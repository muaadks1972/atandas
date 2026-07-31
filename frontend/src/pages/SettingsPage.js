import React, { useState, useEffect } from 'react';
import { useSettings } from '../contexts/SettingsContext';
import api from '../api/axios';
import { toast } from 'sonner';
import { Palette, Upload, Save, RotateCcw, Building2, Tags, Plus, Trash2, Paperclip, Lock, Hourglass } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';

const SettingsPage = () => {
  const { settings, refetch } = useSettings();
  const [primaryColor, setPrimaryColor] = useState(settings.primary_color);
  const [secondaryColor, setSecondaryColor] = useState(settings.secondary_color);
  const [companyName, setCompanyName] = useState(settings.company_name);
  const [hoursPerDay, setHoursPerDay] = useState(settings.hours_per_leave_day ?? 7);
  const [logoFile, setLogoFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [savingGeneral, setSavingGeneral] = useState(false);

  // Leave types
  const [newType, setNewType] = useState({ name: '', label: '', requires_attachment: false, deducts_from_balance: true });
  const [addingType, setAddingType] = useState(false);

  useEffect(() => {
    setPrimaryColor(settings.primary_color);
    setSecondaryColor(settings.secondary_color);
    setCompanyName(settings.company_name);
    setHoursPerDay(settings.hours_per_leave_day ?? 7);
  }, [settings]);

  const saveColors = async () => {
    setSaving(true);
    try {
      await api.put('/settings/colors', { primary_color: primaryColor, secondary_color: secondaryColor, company_name: companyName });
      toast.success('تم حفظ الإعدادات بنجاح');
      await refetch();
    } catch (error) {
      toast.error(error.response?.data?.detail || 'فشل الحفظ');
    } finally { setSaving(false); }
  };

  const uploadLogo = async () => {
    if (!logoFile) { toast.error('يرجى اختيار صورة'); return; }
    setSaving(true);
    const fd = new FormData();
    fd.append('file', logoFile);
    try {
      await api.post('/settings/logo', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      toast.success('تم رفع الشعار بنجاح');
      setLogoFile(null);
      await refetch();
    } catch (error) {
      toast.error(error.response?.data?.detail || 'فشل الرفع');
    } finally { setSaving(false); }
  };

  const resetLogo = async () => {
    if (!window.confirm('استعادة الشعار الافتراضي؟')) return;
    try {
      await api.post('/settings/reset-logo');
      toast.success('تمت الاستعادة');
      await refetch();
    } catch (error) { toast.error('فشل'); }
  };

  const saveGeneral = async () => {
    const h = parseFloat(hoursPerDay);
    if (!h || h < 1 || h > 24) {
      toast.error('عدد الساعات يجب أن يكون بين 1 و 24');
      return;
    }
    setSavingGeneral(true);
    try {
      await api.put('/settings/general', { hours_per_leave_day: h });
      toast.success('تم حفظ الإعدادات العامة');
      await refetch();
    } catch (error) {
      toast.error(error.response?.data?.detail || 'فشل الحفظ');
    } finally { setSavingGeneral(false); }
  };

  const addLeaveType = async () => {
    const name = newType.name.trim();
    if (!name) { toast.error('أدخل اسم النوع'); return; }
    setAddingType(true);
    try {
      await api.post('/settings/leave-types', {
        name,
        label: newType.label.trim() || name,
        requires_attachment: newType.requires_attachment,
        deducts_from_balance: newType.deducts_from_balance
      });
      toast.success('تم إضافة النوع بنجاح');
      setNewType({ name: '', label: '', requires_attachment: false, deducts_from_balance: true });
      await refetch();
    } catch (error) {
      toast.error(error.response?.data?.detail || 'فشل الإضافة');
    } finally { setAddingType(false); }
  };

  const deleteLeaveType = async (name) => {
    if (!window.confirm(`حذف نوع الإجازة "${name}"؟`)) return;
    try {
      await api.delete(`/settings/leave-types/${encodeURIComponent(name)}`);
      toast.success('تم الحذف');
      await refetch();
    } catch (error) {
      toast.error(error.response?.data?.detail || 'فشل الحذف');
    }
  };

  const backendUrl = process.env.REACT_APP_BACKEND_URL || '';
  const logoSrc = settings.logo_url?.startsWith('http') ? settings.logo_url : `${backendUrl}${settings.logo_url}`;
  const leaveTypes = settings.leave_types || [];

  return (
    <div className="space-y-6" data-testid="settings-page">
      <div className="glass-card p-6">
        <h1 className="text-3xl font-bold text-slate-900 font-heading mb-2">إعدادات النظام</h1>
        <p className="text-slate-600">تخصيص الشعار والألوان وأنواع الإجازات</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Logo Section */}
        <div className="glass-card p-6">
          <h2 className="text-xl font-bold text-slate-900 mb-4 font-heading flex items-center gap-2">
            <Building2 className="text-primary" size={22} /> شعار المؤسسة
          </h2>
          <div className="bg-white/60 rounded-2xl p-6 mb-4 flex items-center justify-center min-h-[180px]">
            <img src={logoSrc} alt="الشعار الحالي" className="max-h-40 object-contain" data-testid="current-logo-preview" />
          </div>
          <div className="space-y-3">
            <div>
              <Label className="font-semibold mb-2 block">رفع شعار جديد</Label>
              <Input type="file" accept="image/*" onChange={(e) => setLogoFile(e.target.files[0])} data-testid="logo-file-input" />
              <p className="text-xs text-slate-500 mt-1">PNG, JPG, WEBP - أقصى 3 ميجابايت</p>
            </div>
            <div className="flex gap-2">
              <Button onClick={uploadLogo} disabled={!logoFile || saving} className="bg-primary hover:bg-primary-hover flex-1" data-testid="upload-logo-button">
                <Upload className="ms-2" size={16} /> رفع الشعار
              </Button>
              <Button onClick={resetLogo} variant="outline" className="border-slate-400" data-testid="reset-logo-button">
                <RotateCcw className="ms-2" size={16} /> استعادة
              </Button>
            </div>
          </div>
        </div>

        {/* Colors + Name Section */}
        <div className="glass-card p-6">
          <h2 className="text-xl font-bold text-slate-900 mb-4 font-heading flex items-center gap-2">
            <Palette className="text-primary" size={22} /> الألوان والهوية
          </h2>
          <div className="space-y-4">
            <div>
              <Label className="font-semibold mb-2 block">اسم المؤسسة</Label>
              <Input value={companyName} onChange={(e) => setCompanyName(e.target.value)} data-testid="company-name-input" />
            </div>
            <div>
              <Label className="font-semibold mb-2 block">اللون الرئيسي</Label>
              <div className="flex gap-2 items-center">
                <input type="color" value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} className="w-16 h-12 rounded-xl border border-slate-300 cursor-pointer" data-testid="primary-color-picker" />
                <Input value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} className="font-mono" data-testid="primary-color-input" />
              </div>
            </div>
            <div>
              <Label className="font-semibold mb-2 block">اللون الثانوي</Label>
              <div className="flex gap-2 items-center">
                <input type="color" value={secondaryColor} onChange={(e) => setSecondaryColor(e.target.value)} className="w-16 h-12 rounded-xl border border-slate-300 cursor-pointer" data-testid="secondary-color-picker" />
                <Input value={secondaryColor} onChange={(e) => setSecondaryColor(e.target.value)} className="font-mono" data-testid="secondary-color-input" />
              </div>
            </div>
            <div className="bg-white/60 rounded-2xl p-4 border border-white/60">
              <p className="text-xs text-slate-500 mb-2">معاينة مباشرة</p>
              <div className="flex gap-2">
                <div className="flex-1 rounded-xl p-4 text-white font-bold text-center" style={{ background: primaryColor }}>الرئيسي</div>
                <div className="flex-1 rounded-xl p-4 text-white font-bold text-center" style={{ background: secondaryColor }}>الثانوي</div>
              </div>
            </div>
            <Button onClick={saveColors} disabled={saving} className="bg-primary hover:bg-primary-hover w-full" data-testid="save-settings-button">
              <Save className="ms-2" size={16} /> {saving ? 'جاري الحفظ...' : 'حفظ الإعدادات'}
            </Button>
          </div>
        </div>
      </div>

      {/* General Settings */}
      <div className="glass-card p-6" data-testid="general-settings-section">
        <h2 className="text-xl font-bold text-slate-900 mb-4 font-heading flex items-center gap-2">
          <Hourglass className="text-primary" size={22} /> إعدادات المغادرة المبكرة
        </h2>
        <p className="text-slate-600 text-sm mb-4">
          يُحدد عدد الساعات التي تعادل يوم إجازة واحد. عند بلوغ مجموع ساعات المغادرة المعتمدة خلال الشهر هذا الحد، يُخصم يوم من الرصيد السنوي تلقائياً.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          <div>
            <Label className="font-semibold mb-2 block">عدد الساعات = يوم إجازة</Label>
            <Input
              type="number"
              min="1"
              max="24"
              step="0.5"
              value={hoursPerDay}
              onChange={(e) => setHoursPerDay(e.target.value)}
              className="font-mono"
              data-testid="hours-per-leave-day-input"
            />
            <p className="text-xs text-slate-500 mt-1">القيمة الحالية: كل {settings.hours_per_leave_day ?? 7} ساعات = يوم واحد</p>
          </div>
          <div className="md:col-span-2 flex items-center gap-3">
            <Button onClick={saveGeneral} disabled={savingGeneral} className="bg-primary hover:bg-primary-hover" data-testid="save-general-settings-button">
              <Save className="ms-2" size={16} /> {savingGeneral ? 'جاري الحفظ...' : 'حفظ الإعدادات العامة'}
            </Button>
            <div className="bg-blue-50 rounded-xl p-3 text-xs text-blue-900 flex-1 border border-blue-200">
              مثال: لو تم تعيين القيمة 7، فإن 14 ساعة معتمدة تُساوي يومين مخصومين.
            </div>
          </div>
        </div>
      </div>

      {/* Leave Types Management */}
      <div className="glass-card p-6" data-testid="leave-types-section">
        <h2 className="text-xl font-bold text-slate-900 mb-4 font-heading flex items-center gap-2">
          <Tags className="text-primary" size={22} /> أنواع الإجازات
        </h2>
        <p className="text-slate-600 text-sm mb-4">يمكنك إضافة أنواع إجازة جديدة، أو حذف الأنواع المخصصة. الأنواع الافتراضية لا يمكن حذفها.</p>

        {/* Current types list */}
        <div className="mb-6 space-y-2">
          {leaveTypes.map((t) => (
            <div key={t.name} className="flex items-center justify-between bg-white/60 rounded-2xl p-4 border border-white/50" data-testid={`leave-type-item-${t.name}`}>
              <div className="flex items-center gap-3 flex-wrap">
                <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                  <Tags size={18} />
                </div>
                <div>
                  <p className="font-bold text-slate-900">{t.label || t.name}</p>
                  <p className="text-xs text-slate-500">
                    الرمز: <span className="font-mono">{t.name}</span>
                    {t.requires_attachment && <span className="ms-2 inline-flex items-center gap-1 bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full text-[10px]"><Paperclip size={10} /> مرفق مطلوب</span>}
                    {t.deducts_from_balance === false && <span className="ms-2 inline-flex items-center gap-1 bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full text-[10px]">لا يُخصم من الرصيد</span>}
                  </p>
                </div>
              </div>
              {t.is_default ? (
                <span className="inline-flex items-center gap-1 text-xs text-slate-500 bg-slate-100 px-3 py-1 rounded-full">
                  <Lock size={12} /> افتراضي
                </span>
              ) : (
                <Button size="sm" variant="outline" onClick={() => deleteLeaveType(t.name)} className="border-danger text-danger hover:bg-danger/10" data-testid={`delete-leave-type-${t.name}`}>
                  <Trash2 size={14} className="ms-1" /> حذف
                </Button>
              )}
            </div>
          ))}
        </div>

        {/* Add new type */}
        <div className="bg-primary/5 rounded-2xl p-4 border border-primary/10">
          <h3 className="font-bold text-primary text-sm mb-3">إضافة نوع إجازة جديد</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3">
            <div>
              <Label className="font-semibold mb-2 block text-xs">الرمز (بدون فراغات)</Label>
              <Input value={newType.name} onChange={(e) => setNewType({ ...newType, name: e.target.value.replace(/\s+/g, '_') })} placeholder="زواج، حج، أمومة..." data-testid="new-leave-type-name" />
            </div>
            <div>
              <Label className="font-semibold mb-2 block text-xs">الاسم الظاهر</Label>
              <Input value={newType.label} onChange={(e) => setNewType({ ...newType, label: e.target.value })} placeholder="مثال: إجازة زواج" data-testid="new-leave-type-label" />
            </div>
          </div>
          <div className="flex items-center justify-between gap-3 mb-3 p-3 bg-white/60 rounded-xl">
            <div>
              <Label className="font-semibold block text-sm">يتطلب مرفق</Label>
              <p className="text-xs text-slate-500">مثل عقد الزواج، شهادة الحج، إلخ</p>
            </div>
            <Switch checked={newType.requires_attachment} onCheckedChange={(v) => setNewType({ ...newType, requires_attachment: v })} data-testid="new-leave-type-requires-attachment" />
          </div>
          <div className="flex items-center justify-between gap-3 mb-4 p-3 bg-white/60 rounded-xl">
            <div>
              <Label className="font-semibold block text-sm">يُخصم من الرصيد</Label>
              <p className="text-xs text-slate-500">أوقفه لكي لا يُحتسب هذا النوع من الرصيد السنوي (مثل الواجب الرسمي)</p>
            </div>
            <Switch checked={newType.deducts_from_balance} onCheckedChange={(v) => setNewType({ ...newType, deducts_from_balance: v })} data-testid="new-leave-type-deducts" />
          </div>
          <Button onClick={addLeaveType} disabled={addingType || !newType.name.trim()} className="bg-primary hover:bg-primary-hover w-full" data-testid="add-leave-type-button">
            <Plus className="ms-2" size={16} /> {addingType ? 'جاري الإضافة...' : 'إضافة النوع الجديد'}
          </Button>
        </div>
      </div>
    </div>
  );
};

export default SettingsPage;

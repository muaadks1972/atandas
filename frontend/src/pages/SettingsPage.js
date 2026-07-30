import React, { useState } from 'react';
import { useSettings } from '../contexts/SettingsContext';
import api from '../api/axios';
import { toast } from 'sonner';
import { Palette, Upload, Save, RotateCcw, Building2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const SettingsPage = () => {
  const { settings, refetch } = useSettings();
  const [primaryColor, setPrimaryColor] = useState(settings.primary_color);
  const [secondaryColor, setSecondaryColor] = useState(settings.secondary_color);
  const [companyName, setCompanyName] = useState(settings.company_name);
  const [logoFile, setLogoFile] = useState(null);
  const [saving, setSaving] = useState(false);

  React.useEffect(() => {
    setPrimaryColor(settings.primary_color);
    setSecondaryColor(settings.secondary_color);
    setCompanyName(settings.company_name);
  }, [settings]);

  const saveColors = async () => {
    setSaving(true);
    try {
      await api.put('/settings/colors', {
        primary_color: primaryColor,
        secondary_color: secondaryColor,
        company_name: companyName
      });
      toast.success('تم حفظ الإعدادات بنجاح');
      await refetch();
    } catch (error) {
      toast.error(error.response?.data?.detail || 'فشل الحفظ');
    } finally {
      setSaving(false);
    }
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
    } finally {
      setSaving(false);
    }
  };

  const resetLogo = async () => {
    if (!window.confirm('استعادة الشعار الافتراضي؟')) return;
    try {
      await api.post('/settings/reset-logo');
      toast.success('تمت الاستعادة');
      await refetch();
    } catch (error) {
      toast.error('فشل');
    }
  };

  const backendUrl = process.env.REACT_APP_BACKEND_URL || '';
  const logoSrc = settings.logo_url?.startsWith('http') ? settings.logo_url : `${backendUrl}${settings.logo_url}`;

  return (
    <div className="space-y-6" data-testid="settings-page">
      <div className="glass-card p-6">
        <h1 className="text-3xl font-bold text-slate-900 font-heading mb-2">إعدادات النظام</h1>
        <p className="text-slate-600">تخصيص الشعار والألوان واسم المؤسسة</p>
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
              <Input
                type="file"
                accept="image/*"
                onChange={(e) => setLogoFile(e.target.files[0])}
                data-testid="logo-file-input"
              />
              <p className="text-xs text-slate-500 mt-1">PNG, JPG, WEBP - أقصى 3 ميجابايت</p>
            </div>
            <div className="flex gap-2">
              <Button
                onClick={uploadLogo}
                disabled={!logoFile || saving}
                className="bg-primary hover:bg-primary-hover flex-1"
                data-testid="upload-logo-button"
              >
                <Upload className="ms-2" size={16} /> رفع الشعار
              </Button>
              <Button
                onClick={resetLogo}
                variant="outline"
                className="border-slate-400"
                data-testid="reset-logo-button"
              >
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
              <Input
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                data-testid="company-name-input"
              />
            </div>
            <div>
              <Label className="font-semibold mb-2 block">اللون الرئيسي</Label>
              <div className="flex gap-2 items-center">
                <input
                  type="color"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  className="w-16 h-12 rounded-xl border border-slate-300 cursor-pointer"
                  data-testid="primary-color-picker"
                />
                <Input
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  className="font-mono"
                  data-testid="primary-color-input"
                />
              </div>
            </div>
            <div>
              <Label className="font-semibold mb-2 block">اللون الثانوي</Label>
              <div className="flex gap-2 items-center">
                <input
                  type="color"
                  value={secondaryColor}
                  onChange={(e) => setSecondaryColor(e.target.value)}
                  className="w-16 h-12 rounded-xl border border-slate-300 cursor-pointer"
                  data-testid="secondary-color-picker"
                />
                <Input
                  value={secondaryColor}
                  onChange={(e) => setSecondaryColor(e.target.value)}
                  className="font-mono"
                  data-testid="secondary-color-input"
                />
              </div>
            </div>

            {/* Live preview */}
            <div className="bg-white/60 rounded-2xl p-4 border border-white/60">
              <p className="text-xs text-slate-500 mb-2">معاينة مباشرة</p>
              <div className="flex gap-2">
                <div className="flex-1 rounded-xl p-4 text-white font-bold text-center" style={{ background: primaryColor }}>الرئيسي</div>
                <div className="flex-1 rounded-xl p-4 text-white font-bold text-center" style={{ background: secondaryColor }}>الثانوي</div>
              </div>
            </div>

            <Button
              onClick={saveColors}
              disabled={saving}
              className="bg-primary hover:bg-primary-hover w-full"
              data-testid="save-settings-button"
            >
              <Save className="ms-2" size={16} /> {saving ? 'جاري الحفظ...' : 'حفظ الإعدادات'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SettingsPage;

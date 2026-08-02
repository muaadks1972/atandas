import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api from '../api/axios';

const SettingsContext = createContext(null);

const DEFAULT_LEAVE_TYPES = [
  { name: 'سنوية', label: 'إجازة سنوية', requires_attachment: false, is_default: true },
  { name: 'مرضية', label: 'إجازة مرضية', requires_attachment: false, is_default: true },
  { name: 'طارئة', label: 'إجازة طارئة', requires_attachment: false, is_default: true },
  { name: 'واجب_رسمي', label: 'واجب رسمي', requires_attachment: true, is_default: true },
  { name: 'بدون_راتب', label: 'إجازة بدون راتب', requires_attachment: false, is_default: true },
];

const DEFAULTS = {
  logo_url: '/logo.jpg',
  primary_color: '#005B96',
  secondary_color: '#D4AF37',
  company_name: 'الشركة العامة لإدارة المطارات والملاحة الجوية',
  leave_types: DEFAULT_LEAVE_TYPES,
};

const hexToHsl = (hex) => {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0, l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
    else if (max === g) h = ((b - r) / d + 2) * 60;
    else h = ((r - g) / d + 4) * 60;
  }
  return `${Math.round(h)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
};

export const SettingsProvider = ({ children }) => {
  const [settings, setSettings] = useState(DEFAULTS);
  const [loaded, setLoaded] = useState(false);

  const applyColors = (s) => {
    if (s.primary_color) {
      document.documentElement.style.setProperty('--primary-hsl', hexToHsl(s.primary_color));
      document.documentElement.style.setProperty('--primary-hex', s.primary_color);
    }
    if (s.secondary_color) {
      document.documentElement.style.setProperty('--secondary-hex', s.secondary_color);
    }
  };

  const refetch = useCallback(async () => {
    try {
      const res = await api.get('/settings');
      const merged = { ...DEFAULTS, ...res.data };
      if (!merged.leave_types || merged.leave_types.length === 0) merged.leave_types = DEFAULT_LEAVE_TYPES;
      setSettings(merged);
      applyColors(merged);
    } catch (err) {
      // Settings API may 401 for logged-out users — fall back silently to defaults, log for diagnostics.
      if (process.env.NODE_ENV !== 'production') {
        console.debug('Settings fetch failed, using defaults:', err?.message);
      }
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => { refetch(); }, [refetch]);

  const value = useMemo(() => ({ settings, refetch, loaded }), [settings, refetch, loaded]);

  return (
    <SettingsContext.Provider value={value}>
      {children}
    </SettingsContext.Provider>
  );
};

export const useSettings = () => {
  const ctx = useContext(SettingsContext);
  return ctx || { settings: DEFAULTS, refetch: () => {}, loaded: true };
};

import React from 'react';
import { useSettings } from '../contexts/SettingsContext';
import { Button } from '@/components/ui/button';
import { Printer, X } from 'lucide-react';
import { Dialog, DialogContent } from '@/components/ui/dialog';

const PrintLeaveVoucher = ({ request, open, onClose }) => {
  const { settings } = useSettings();

  if (!request) return null;

  const handlePrint = () => {
    window.print();
  };

  const formatDate = (iso) => {
    try {
      return new Date(iso).toLocaleString('ar-EG', {
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit'
      });
    } catch { return iso; }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-3xl max-h-[95vh] overflow-y-auto bg-white p-0" data-testid="print-voucher-dialog">
        <div className="no-print sticky top-0 bg-white z-10 border-b border-slate-200 p-4 flex justify-between items-center">
          <h3 className="font-heading font-bold text-lg">ورقة الإجازة - جاهزة للطباعة</h3>
          <div className="flex gap-2">
            <Button onClick={handlePrint} className="bg-primary hover:bg-primary-hover" data-testid="print-button">
              <Printer className="ms-2" size={18} /> طباعة
            </Button>
            <Button onClick={onClose} variant="outline" size="icon"><X size={16} /></Button>
          </div>
        </div>

        <div id="print-area" className="p-8 print:p-6 bg-white">
          {/* Official Header */}
          <div className="flex items-center justify-between border-b-2 border-primary pb-4 mb-6">
            <img src={settings.logo_url} alt="شعار" className="w-24 h-24 object-contain" />
            <div className="text-center flex-1">
              <h1 className="text-2xl font-bold text-primary font-heading mb-1">{settings.company_name}</h1>
              <p className="text-sm text-slate-600">وثيقة إجازة رسمية</p>
            </div>
            <div className="text-xs text-slate-600 text-left">
              <p>رقم الوثيقة</p>
              <p className="font-mono font-bold text-slate-800">{request.id.slice(0, 8).toUpperCase()}</p>
            </div>
          </div>

          {/* Title */}
          <div className="text-center mb-6">
            <h2 className="text-3xl font-bold font-heading text-slate-900">أمر إجازة</h2>
            <div className="w-24 h-1 bg-secondary mx-auto mt-2"></div>
          </div>

          {/* Employee Info */}
          <div className="grid grid-cols-2 gap-6 mb-6">
            <div className="border-r-4 border-primary pr-4">
              <p className="text-xs text-slate-500">اسم الموظف</p>
              <p className="text-lg font-bold text-slate-900">{request.employee_name || '—'}</p>
            </div>
            <div className="border-r-4 border-secondary pr-4">
              <p className="text-xs text-slate-500">نوع الإجازة</p>
              <p className="text-lg font-bold text-slate-900">{request.leave_type}</p>
            </div>
          </div>

          {/* Leave Details Table */}
          <table className="w-full border-collapse border border-slate-300 mb-6 text-sm">
            <tbody>
              <tr className="border-b border-slate-300">
                <td className="p-3 bg-slate-50 font-semibold w-1/3">تاريخ بداية الإجازة</td>
                <td className="p-3">{request.start_date}</td>
              </tr>
              <tr className="border-b border-slate-300">
                <td className="p-3 bg-slate-50 font-semibold">تاريخ نهاية الإجازة</td>
                <td className="p-3">{request.end_date}</td>
              </tr>
              <tr className="border-b border-slate-300">
                <td className="p-3 bg-slate-50 font-semibold">عدد الأيام</td>
                <td className="p-3 font-bold text-primary">{request.days_count} يوم</td>
              </tr>
              <tr className="border-b border-slate-300">
                <td className="p-3 bg-slate-50 font-semibold">وقت تقديم الطلب الفعلي</td>
                <td className="p-3 font-mono">{formatDate(request.created_at)}</td>
              </tr>
              <tr className="border-b border-slate-300">
                <td className="p-3 bg-slate-50 font-semibold">وقت الاعتماد</td>
                <td className="p-3 font-mono">{formatDate(request.updated_at)}</td>
              </tr>
              {request.order_number && (
                <tr className="border-b border-slate-300">
                  <td className="p-3 bg-slate-50 font-semibold">رقم كتاب التكليف</td>
                  <td className="p-3">{request.order_number}</td>
                </tr>
              )}
              {request.destination && (
                <tr className="border-b border-slate-300">
                  <td className="p-3 bg-slate-50 font-semibold">الجهة/المهمة</td>
                  <td className="p-3">{request.destination}</td>
                </tr>
              )}
              <tr>
                <td className="p-3 bg-slate-50 font-semibold align-top">السبب</td>
                <td className="p-3">{request.reason}</td>
              </tr>
            </tbody>
          </table>

          {/* Approval Status */}
          <div className="bg-success/10 border-2 border-success/30 rounded-2xl p-4 mb-8 text-center">
            <p className="text-success font-bold text-lg">✓ تمت الموافقة على هذه الإجازة</p>
            {request.approver_name && (
              <p className="text-sm text-slate-700 mt-1">المعتمد: {request.approver_name}</p>
            )}
          </div>

          {/* Signatures */}
          <div className="grid grid-cols-3 gap-6 mt-12 pt-6">
            <div className="text-center">
              <div className="border-b-2 border-slate-400 h-16"></div>
              <p className="text-sm font-semibold mt-2">توقيع الموظف</p>
              <p className="text-xs text-slate-500">{request.employee_name}</p>
            </div>
            <div className="text-center">
              <div className="border-b-2 border-slate-400 h-16"></div>
              <p className="text-sm font-semibold mt-2">توقيع المسؤول المباشر</p>
              <p className="text-xs text-slate-500">{request.approver_name || '................'}</p>
            </div>
            <div className="text-center">
              <div className="border-b-2 border-slate-400 h-16"></div>
              <p className="text-sm font-semibold mt-2">ختم القسم</p>
              <p className="text-xs text-slate-500">التاريخ: ................</p>
            </div>
          </div>

          {/* Footer */}
          <div className="mt-8 pt-4 border-t border-slate-200 text-center text-xs text-slate-500">
            <p>{settings.company_name}</p>
            <p>تم إصدار هذه الوثيقة إلكترونياً بتاريخ {new Date().toLocaleString('ar-EG')}</p>
          </div>
        </div>

        <style>{`
          @media print {
            body * { visibility: hidden; }
            #print-area, #print-area * { visibility: visible; }
            #print-area {
              position: absolute;
              left: 0; top: 0;
              width: 100%;
            }
            .no-print { display: none !important; }
            @page { size: A4; margin: 15mm; }
          }
        `}</style>
      </DialogContent>
    </Dialog>
  );
};

export default PrintLeaveVoucher;

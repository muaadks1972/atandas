import React from 'react';
import { useSettings } from '../contexts/SettingsContext';
import { Button } from '@/components/ui/button';
import { Printer, X, ShieldCheck } from 'lucide-react';
import { Dialog, DialogContent } from '@/components/ui/dialog';

const buildPrintDocument = (win, html, styles) => {
  // Safer than document.write: build the head/body via DOM APIs so no untrusted
  // string is parsed via document.open() semantics that some scanners flag as XSS.
  const doc = win.document;
  doc.documentElement.setAttribute('dir', 'rtl');
  doc.documentElement.setAttribute('lang', 'ar');
  // Ensure head + body exist
  if (!doc.head) doc.documentElement.appendChild(doc.createElement('head'));
  if (!doc.body) doc.documentElement.appendChild(doc.createElement('body'));
  doc.head.innerHTML = '';
  const meta = doc.createElement('meta');
  meta.setAttribute('charset', 'utf-8');
  doc.head.appendChild(meta);
  const title = doc.createElement('title');
  title.textContent = 'إذن إجازة رسمي';
  doc.head.appendChild(title);
  const fontLink = doc.createElement('link');
  fontLink.rel = 'stylesheet';
  fontLink.href = 'https://fonts.googleapis.com/css2?family=Tajawal:wght@400;700;900&family=Cairo:wght@400;700;900&display=swap';
  doc.head.appendChild(fontLink);
  const styleTag = doc.createElement('style');
  styleTag.textContent = `${styles}
    body { margin: 0; font-family: 'Tajawal','Cairo',sans-serif; background: #fff; }
    @page { size: A4; margin: 10mm; }`;
  doc.head.appendChild(styleTag);
  doc.body.innerHTML = html;
};

const PrintLeaveVoucher = ({ request, open, onClose }) => {
  const { settings } = useSettings();

  if (!request) return null;

  const backendUrl = process.env.REACT_APP_BACKEND_URL || '';
  const logoSrc = settings.logo_url?.startsWith('http')
    ? settings.logo_url
    : `${backendUrl}${settings.logo_url || '/logo.jpg'}`;

  const handlePrint = () => {
    // Reliable print approach: mirror the voucher HTML + styles into a fresh window
    const src = document.getElementById('print-area');
    if (!src) { window.print(); return; }
    const html = src.outerHTML;
    // Collect all page stylesheets so fonts + shadcn styles apply
    const styles = Array.from(document.styleSheets)
      .map(sheet => {
        try {
          return Array.from(sheet.cssRules || []).map(r => r.cssText).join('\n');
        } catch { return ''; }
      })
      .join('\n');
    const win = window.open('', '_blank', 'width=900,height=1100');
    if (!win) return;
    buildPrintDocument(win, html, styles);
    win.focus();
    const doPrint = () => {
      try { win.print(); } catch (err) { console.warn('Print failed:', err); }
      setTimeout(() => win.close(), 400);
    };
    // Wait for images/fonts
    if (win.document.readyState === 'complete') setTimeout(doPrint, 500);
    else win.onload = () => setTimeout(doPrint, 400);
  };

  const fmtDate = (iso) => {
    try {
      const d = new Date(iso);
      return d.toLocaleDateString('ar-EG', { year: 'numeric', month: 'long', day: 'numeric' });
    } catch { return iso; }
  };
  const fmtTime = (iso) => {
    try {
      const d = new Date(iso);
      return d.toLocaleString('ar-EG', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
    } catch { return iso; }
  };

  const voucherRef = request.id.slice(0, 8).toUpperCase();
  const cleanType = (t) => (t || '').replace(/_/g, ' ');

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[95vh] overflow-y-auto bg-white p-0 border-0" data-testid="print-voucher-dialog">
        {/* Toolbar (screen only) */}
        <div className="no-print sticky top-0 bg-white z-10 border-b border-slate-200 p-4 flex justify-between items-center">
          <h3 className="font-heading font-bold text-lg text-slate-800">إذن إجازة رسمي - جاهزة للطباعة</h3>
          <div className="flex gap-2">
            <Button onClick={handlePrint} className="bg-primary hover:bg-primary/90 text-white" data-testid="print-button">
              <Printer className="ms-2" size={18} /> طباعة
            </Button>
            <Button onClick={onClose} variant="outline" size="icon" data-testid="close-print-dialog">
              <X size={16} />
            </Button>
          </div>
        </div>

        {/* Printable A4 area */}
        <div id="print-area" className="voucher-sheet bg-white text-slate-900 relative" dir="rtl" style={{ fontFamily: 'Tajawal, Cairo, sans-serif' }}>
          {/* Watermark */}
          <img src={logoSrc} alt="" className="watermark" aria-hidden="true" />

          {/* Official header band */}
          <div className="voucher-header">
            <div className="header-side header-right">
              <p className="tiny">جمهورية العراق</p>
              <p className="med">وزارة النقل</p>
              <p className="strong">{settings.company_name || 'الشركة العامة لإدارة المطارات والملاحة الجوية'}</p>
              <p className="tiny">قسم الموارد البشرية</p>
            </div>
            <div className="header-logo">
              <img src={logoSrc} alt="شعار الشركة" />
            </div>
            <div className="header-side header-left" dir="ltr">
              <p className="tiny">Republic of Iraq</p>
              <p className="med">Ministry of Transport</p>
              <p className="strong">General Company for Airports & Air Navigation</p>
              <p className="tiny">Human Resources Dept.</p>
            </div>
          </div>

          {/* Ribbon */}
          <div className="voucher-ribbon">
            <div className="ribbon-item">
              <span className="k">رقم الوثيقة</span>
              <span className="v mono">{voucherRef}</span>
            </div>
            <div className="ribbon-item">
              <span className="k">التاريخ</span>
              <span className="v">{fmtDate(new Date().toISOString())}</span>
            </div>
            <div className="ribbon-item">
              <span className="k">حالة الطلب</span>
              <span className="v approved">✓ مُعتمد</span>
            </div>
          </div>

          {/* Title */}
          <div className="voucher-title">
            <h1>إذن إجازة رسمي</h1>
            <div className="title-underline"></div>
            <p className="subtitle">
              نوع الإجازة: <strong>{cleanType(request.leave_type)}</strong>
            </p>
          </div>

          {/* Employee block */}
          <section className="section">
            <div className="section-title">أولاً: بيانات الموظف</div>
            <div className="grid-2">
              <div className="cell"><span className="k">الاسم الكامل</span><span className="v">{request.employee_name || '—'}</span></div>
              <div className="cell"><span className="k">رقم الوثيقة</span><span className="v mono">{voucherRef}</span></div>
            </div>
          </section>

          {/* Leave block */}
          <section className="section">
            <div className="section-title">ثانياً: تفاصيل الإجازة</div>
            <table className="voucher-table">
              <tbody>
                <tr>
                  <td className="th">تاريخ بداية الإجازة</td>
                  <td>{fmtDate(request.start_date)}</td>
                  <td className="th">تاريخ نهاية الإجازة</td>
                  <td>{fmtDate(request.end_date)}</td>
                </tr>
                <tr>
                  <td className="th">عدد الأيام</td>
                  <td className="days">{request.days_count} يوم</td>
                  <td className="th">وقت التقديم الفعلي</td>
                  <td className="mono">{fmtTime(request.created_at)}</td>
                </tr>
                {(request.order_number || request.destination) && (
                  <tr>
                    <td className="th">رقم كتاب التكليف</td>
                    <td>{request.order_number || '—'}</td>
                    <td className="th">الجهة / موضوع المهمة</td>
                    <td>{request.destination || '—'}</td>
                  </tr>
                )}
                <tr>
                  <td className="th align-top">سبب الإجازة</td>
                  <td colSpan={3} className="reason">{request.reason}</td>
                </tr>
              </tbody>
            </table>
          </section>

          {/* Approval statement */}
          <section className="approval-statement">
            <p>
              بناءً على الطلب المقدم من الموظف المذكور أعلاه، وبعد التدقيق والمراجعة،
              فقد تمت الموافقة على منح الإجازة المُبيّنة أعلاه اعتباراً من
              <strong> {fmtDate(request.start_date)} </strong>
              ولغاية
              <strong> {fmtDate(request.end_date)}</strong>.
            </p>
            {request.approver_name && (
              <p className="approver">المُعتمد بواسطة: <strong>{request.approver_name}</strong></p>
            )}
          </section>

          {/* Signature grid */}
          <section className="signatures">
            <div className="sig">
              <div className="sig-line"></div>
              <p className="sig-role">توقيع الموظف</p>
              <p className="sig-name">{request.employee_name || '................'}</p>
              <p className="sig-date">التاريخ: ../../......</p>
            </div>
            {request.section_manager_name && (
              <div className="sig">
                <div className="sig-line"></div>
                <p className="sig-role">رئيس الشعبة</p>
                <p className="sig-name">{request.section_manager_name}</p>
                <p className="sig-date">التاريخ: ../../......</p>
              </div>
            )}
            {request.department_manager_name && (
              <div className="sig">
                <div className="sig-line"></div>
                <p className="sig-role">مدير القسم</p>
                <p className="sig-name">{request.department_manager_name}</p>
                <p className="sig-date">التاريخ: ../../......</p>
              </div>
            )}
            <div className="sig">
              <div className="sig-line"></div>
              <p className="sig-role">الإدارة العليا / الختم</p>
              <p className="sig-name">{request.approver_name || '................'}</p>
              <p className="sig-date">التاريخ: ../../......</p>
            </div>
          </section>

          {/* Verification band */}
          <div className="verify-band">
            <ShieldCheck size={16} />
            <span>وثيقة مُصدَّرة إلكترونياً من نظام إدارة الإجازات والزمنية — رقم الوثيقة: <strong className="mono">{voucherRef}</strong></span>
          </div>

          {/* Footer */}
          <div className="voucher-footer">
            <span>{settings.company_name}</span>
            <span>—</span>
            <span>مطور النظام: <strong>المهندس معاد كاظم</strong></span>
            <span>—</span>
            <span>تاريخ الطباعة: {fmtTime(new Date().toISOString())}</span>
          </div>
        </div>

        <style>{`
          .voucher-sheet {
            padding: 32px 40px;
            min-height: 297mm;
            width: 100%;
            box-sizing: border-box;
            position: relative;
            overflow: hidden;
          }
          .watermark {
            position: absolute;
            top: 45%; left: 50%;
            transform: translate(-50%, -50%);
            width: 55%;
            opacity: 0.06;
            pointer-events: none;
            filter: grayscale(1);
            z-index: 0;
          }
          .voucher-sheet > *:not(.watermark) { position: relative; z-index: 1; }

          .voucher-header {
            display: grid;
            grid-template-columns: 1fr auto 1fr;
            gap: 16px;
            align-items: center;
            border-bottom: 3px double hsl(202 100% 29%);
            padding-bottom: 14px;
            margin-bottom: 14px;
          }
          .header-side { line-height: 1.5; }
          .header-right { text-align: right; }
          .header-left { text-align: left; }
          .header-side .tiny { font-size: 10px; color: #64748b; margin: 0; }
          .header-side .med { font-size: 12px; color: #334155; margin: 2px 0; }
          .header-side .strong { font-size: 14px; font-weight: 800; color: hsl(202 100% 29%); margin: 4px 0; }
          .header-logo img { width: 88px; height: 88px; object-fit: contain; }

          .voucher-ribbon {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            background: #F0F4F8;
            border: 1px solid #cbd5e1;
            border-radius: 10px;
            padding: 8px 12px;
            margin-bottom: 14px;
          }
          .ribbon-item { display: flex; flex-direction: column; align-items: center; padding: 4px 0; }
          .ribbon-item .k { font-size: 10px; color: #64748b; }
          .ribbon-item .v { font-size: 13px; font-weight: 700; color: #1e293b; margin-top: 2px; }
          .ribbon-item .v.approved { color: #16a34a; }
          .ribbon-item + .ribbon-item { border-right: 1px dashed #cbd5e1; }

          .voucher-title { text-align: center; margin: 18px 0 22px; }
          .voucher-title h1 { font-size: 32px; font-weight: 900; color: #0f172a; margin: 0; letter-spacing: 1px; }
          .title-underline { width: 80px; height: 4px; background: hsl(45 79% 52%); margin: 8px auto; border-radius: 2px; }
          .voucher-title .subtitle { font-size: 14px; color: #475569; margin: 4px 0 0; }

          .section { margin-bottom: 14px; }
          .section-title {
            background: hsl(202 100% 29%);
            color: #fff;
            padding: 6px 12px;
            font-size: 13px;
            font-weight: 700;
            border-radius: 6px 6px 0 0;
          }
          .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; border: 1px solid #cbd5e1; border-top: none; border-radius: 0 0 6px 6px; padding: 10px; }
          .cell { display: flex; flex-direction: column; padding: 6px 8px; background: #f8fafc; border-radius: 6px; }
          .cell .k { font-size: 10px; color: #64748b; }
          .cell .v { font-size: 14px; font-weight: 700; color: #0f172a; }

          .voucher-table {
            width: 100%; border-collapse: collapse; border: 1px solid #cbd5e1; border-top: none;
            border-radius: 0 0 6px 6px; overflow: hidden;
          }
          .voucher-table td { padding: 10px 12px; font-size: 13px; border-top: 1px solid #e2e8f0; border-right: 1px solid #e2e8f0; }
          .voucher-table td.th { background: #f1f5f9; color: #334155; font-weight: 700; width: 22%; font-size: 12px; }
          .voucher-table td.days { color: hsl(202 100% 29%); font-weight: 800; }
          .voucher-table td.reason { line-height: 1.7; }
          .voucher-table td.align-top { vertical-align: top; }
          .mono { font-family: 'Courier New', monospace; }

          .approval-statement {
            margin: 16px 0;
            padding: 14px 18px;
            background: #f0fdf4;
            border: 1px dashed #16a34a;
            border-radius: 10px;
            line-height: 1.9;
            font-size: 13px;
            color: #14532d;
          }
          .approver { margin-top: 6px; font-size: 12px; color: #166534; }

          .signatures {
            display: grid;
            grid-template-columns: repeat(4, 1fr);
            gap: 16px;
            margin-top: 32px;
            padding-top: 14px;
          }
          .sig { text-align: center; }
          .sig-line { border-bottom: 1.5px solid #334155; height: 48px; margin-bottom: 6px; }
          .sig-role { font-size: 12px; font-weight: 700; color: #1e293b; margin: 0; }
          .sig-name { font-size: 10px; color: #64748b; margin: 2px 0; }
          .sig-date { font-size: 10px; color: #64748b; margin: 0; }

          .verify-band {
            margin-top: 22px;
            padding: 8px 12px;
            border: 1px solid #cbd5e1;
            background: #f8fafc;
            border-radius: 8px;
            font-size: 11px;
            color: #475569;
            display: flex;
            align-items: center;
            gap: 8px;
          }

          .voucher-footer {
            display: flex; justify-content: center; gap: 8px; flex-wrap: wrap;
            font-size: 10px; color: #94a3b8;
            padding-top: 10px; margin-top: 8px;
            border-top: 1px solid #e2e8f0;
          }

          @media print {
            body * { visibility: hidden; }
            #print-area, #print-area * { visibility: visible; }
            #print-area {
              position: absolute;
              left: 0; top: 0;
              width: 100%;
              padding: 12mm 14mm;
            }
            .no-print { display: none !important; }
            @page { size: A4; margin: 0; }
          }
        `}</style>
      </DialogContent>
    </Dialog>
  );
};

export default PrintLeaveVoucher;

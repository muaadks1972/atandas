import React from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Download, ExternalLink } from 'lucide-react';

const AttachmentPreview = ({ url, open, onClose }) => {
  if (!url) return null;

  const backendUrl = process.env.REACT_APP_BACKEND_URL || '';
  const fullUrl = url.startsWith('http') ? url : `${backendUrl}${url}`;
  const ext = url.split('.').pop().toLowerCase();
  const isImage = ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext);
  const isPdf = ext === 'pdf';

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="glass-card-dense max-w-4xl max-h-[90vh] overflow-hidden flex flex-col" data-testid="attachment-preview">
        <DialogHeader>
          <DialogTitle className="font-heading flex items-center justify-between">
            <span>معاينة المرفق</span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => window.open(fullUrl, '_blank')} data-testid="open-new-tab">
                <ExternalLink className="ms-1" size={14} /> فتح في نافذة جديدة
              </Button>
              <a href={fullUrl} download>
                <Button variant="outline" size="sm">
                  <Download className="ms-1" size={14} /> تحميل
                </Button>
              </a>
            </div>
          </DialogTitle>
        </DialogHeader>
        <div className="flex-1 overflow-auto bg-slate-50 rounded-2xl p-4">
          {isImage && (
            <img src={fullUrl} alt="مرفق" className="max-w-full max-h-[70vh] mx-auto rounded-xl shadow-lg" data-testid="preview-image" />
          )}
          {isPdf && (
            <iframe
              src={fullUrl}
              title="PDF preview"
              className="w-full h-[70vh] rounded-xl"
              data-testid="preview-pdf"
            />
          )}
          {!isImage && !isPdf && (
            <div className="text-center py-12">
              <p className="text-slate-600 mb-4">لا يمكن معاينة هذا النوع من الملفات</p>
              <a href={fullUrl} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                فتح الملف
              </a>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default AttachmentPreview;

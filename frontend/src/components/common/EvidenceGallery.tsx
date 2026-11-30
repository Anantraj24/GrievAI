import React, { useState, useEffect } from 'react';
import { FileText, Image as ImageIcon, Eye, Download, X } from 'lucide-react';
import { Attachment } from '../../types';
import { api } from '../../api/api';
import { useToast } from '../../context/ToastContext';
import { isSafeDirectUrl, SAFE_RASTER_IMAGE_DATA_URL_RE } from '../../utils/urlSecurity';

interface EvidenceGalleryProps {
  attachments: Attachment[];
}

export const EvidenceGallery: React.FC<EvidenceGalleryProps> = ({ attachments }) => {
  const toast = useToast();
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewName, setPreviewName] = useState<string>('');
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const ownedBlobUrlRef = React.useRef<string | null>(null);

  const closePreview = React.useCallback(() => {
    if (ownedBlobUrlRef.current) {
      URL.revokeObjectURL(ownedBlobUrlRef.current);
      ownedBlobUrlRef.current = null;
    }
    setPreviewUrl(null);
  }, []);

  useEffect(() => {
    if (!previewUrl) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closePreview();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [previewUrl, closePreview]);

  useEffect(() => {
    return () => {
      if (ownedBlobUrlRef.current) {
        URL.revokeObjectURL(ownedBlobUrlRef.current);
        ownedBlobUrlRef.current = null;
      }
    };
  }, []);

  if (!attachments || attachments.length === 0) {
    return (
      <div className="text-sm text-muted p-4 bg-subtle/60 rounded-panel border border-line">
        No supporting documents or photos attached to this case.
      </div>
    );
  }

  const handleOpenAttachment = async (att: Attachment) => {
    const isImg =
      (att.type.startsWith('image/') && !att.type.toLowerCase().includes('svg')) ||
      /\.(png|jpe?g|webp|gif)$/i.test(att.name);

    if (!att.url) {
      toast.info(`${att.name} (${att.size}) is a sample record attachment.`);
      return;
    }

    if (!isSafeDirectUrl(att.url, isImg)) {
      toast.error('Blocked unsafe attachment URL.');
      return;
    }

    // Local blob or validated raster data URLs can be previewed cleanly without active scripts
    if (att.url.startsWith('blob:') || att.url.startsWith('data:')) {
      if (isImg) {
        setPreviewName(att.name);
        setPreviewUrl(att.url);
      } else if (att.url.startsWith('blob:')) {
        window.open(att.url, '_blank', 'noopener,noreferrer');
      } else {
        toast.error('Blocked non-image data attachment preview.');
      }
      return;
    }

    // Protected backend evidence URLs require Authorization header via Axios blob
    setLoadingId(att.id);
    try {
      const res = await api.get(att.url, { responseType: 'blob' });
      const blobUrl = URL.createObjectURL(res.data);
      if (isImg) {
        if (ownedBlobUrlRef.current) {
          URL.revokeObjectURL(ownedBlobUrlRef.current);
        }
        ownedBlobUrlRef.current = blobUrl;
        setPreviewName(att.name);
        setPreviewUrl(blobUrl);
      } else {
        const anchor = document.createElement('a');
        anchor.href = blobUrl;
        anchor.download = att.name;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
      }
    } catch {
      toast.error('Could not load attachment. Verify your session permissions and retry.');
    } finally {
      setLoadingId(null);
    }
  };

  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {attachments.map((att) => {
          const isImg =
            (att.type.startsWith('image/') && !att.type.toLowerCase().includes('svg')) ||
            /\.(png|jpe?g|webp|gif)$/i.test(att.name);
          const isLocalPreviewable =
            isImg && att.url && (att.url.startsWith('blob:') || SAFE_RASTER_IMAGE_DATA_URL_RE.test(att.url));

          return (
            <button
              key={att.id}
              type="button"
              onClick={() => handleOpenAttachment(att)}
              disabled={loadingId === att.id}
              className="flex items-center gap-3 p-3 rounded-panel bg-surface border border-line hover:border-line-strong transition-colors text-left w-full group"
            >
              {isLocalPreviewable ? (
                <div className="w-11 h-11 rounded-control overflow-hidden bg-subtle shrink-0 border border-line">
                  <img alt={att.name} src={att.url} className="w-full h-full object-cover" />
                </div>
              ) : (
                <div className="w-11 h-11 rounded-control bg-subtle border border-line flex items-center justify-center shrink-0 text-student">
                  {isImg ? (
                    <ImageIcon className="w-5 h-5" aria-hidden="true" />
                  ) : (
                    <FileText className="w-5 h-5" aria-hidden="true" />
                  )}
                </div>
              )}

              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-ink truncate group-hover:text-student transition-colors">
                  {att.name}
                </p>
                <div className="flex items-center gap-2 text-xs text-muted mt-0.5 tabular-nums">
                  <span>{att.size}</span>
                  <span>Uploaded {att.uploadedAt.slice(0, 10)}</span>
                </div>
              </div>

              <span className="text-muted group-hover:text-ink shrink-0">
                {isImg ? (
                  <Eye className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Download className="w-4 h-4" aria-hidden="true" />
                )}
              </span>
            </button>
          );
        })}
      </div>

      {previewUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Attachment preview: ${previewName}`}
          className="fixed inset-0 z-50 bg-ink/75 flex items-center justify-center p-4"
          onClick={closePreview}
        >
          <div
            className="relative max-w-4xl max-h-[90vh] overflow-hidden rounded-panel border border-line bg-surface p-3 shadow-overlay"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 pb-2 mb-2 border-b border-line">
              <span className="text-sm font-medium text-ink truncate">{previewName}</span>
              <button
                type="button"
                onClick={closePreview}
                aria-label="Close image preview"
                className="p-1.5 rounded-control text-muted hover:text-ink hover:bg-subtle transition-colors"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <img
              alt={previewName || 'Supporting evidence preview'}
              src={previewUrl}
              className="max-w-full max-h-[80vh] object-contain rounded-control"
            />
          </div>
        </div>
      )}
    </>
  );
};

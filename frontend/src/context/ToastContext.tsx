/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useContext, useState, useCallback, type ReactNode } from 'react';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';

export interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title?: string;
  message: string;
  duration?: number;
}

interface ToastContextType {
  toasts: ToastItem[];
  addToast: (toast: Omit<ToastItem, 'id'>) => void;
  removeToast: (id: string) => void;
  success: (message: string, title?: string) => void;
  error: (message: string, title?: string) => void;
  info: (message: string, title?: string) => void;
  warning: (message: string, title?: string) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export const ToastProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    ({ type, title, message, duration = 5000 }: Omit<ToastItem, 'id'>) => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const newToast: ToastItem = { id, type, title, message, duration };

      setToasts((prev) => [...prev, newToast]);

      if (duration > 0) {
        setTimeout(() => {
          removeToast(id);
        }, duration);
      }
    },
    [removeToast]
  );

  const success = useCallback(
    (message: string, title: string = 'Confirmed') => addToast({ type: 'success', title, message }),
    [addToast]
  );
  const error = useCallback(
    (message: string, title: string = 'Action could not complete') =>
      addToast({ type: 'error', title, message, duration: 7000 }),
    [addToast]
  );
  const info = useCallback(
    (message: string, title: string = 'Notice') => addToast({ type: 'info', title, message }),
    [addToast]
  );
  const warning = useCallback(
    (message: string, title: string = 'Attention') =>
      addToast({ type: 'warning', title, message, duration: 6000 }),
    [addToast]
  );

  const styleByType: Record<ToastItem['type'], { border: string; accent: string; icon: React.ReactNode }> = {
    success: {
      border: 'border-l-status-success',
      accent: 'text-status-success',
      icon: <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />,
    },
    error: {
      border: 'border-l-status-danger',
      accent: 'text-status-danger',
      icon: <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />,
    },
    warning: {
      border: 'border-l-status-warning',
      accent: 'text-status-warning',
      icon: <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />,
    },
    info: {
      border: 'border-l-student',
      accent: 'text-student',
      icon: <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />,
    },
  };

  return (
    <ToastContext.Provider value={{ toasts, addToast, removeToast, success, error, info, warning }}>
      {children}
      <div
        role="region"
        aria-label="Notifications"
        aria-live="polite"
        className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-md w-full pointer-events-none px-4 sm:px-0"
      >
        {toasts.map((toast) => {
          const style = styleByType[toast.type];
          return (
            <div
              key={toast.id}
              role={toast.type === 'error' ? 'alert' : 'status'}
              className={`pointer-events-auto flex items-start gap-3 p-4 rounded-panel bg-surface border border-line border-l-4 ${style.border} shadow-overlay animate-panel-enter`}
            >
              <span className={style.accent}>{style.icon}</span>
              <div className="flex-1 min-w-0">
                {toast.title && (
                  <p className="text-sm font-semibold text-ink leading-tight mb-0.5">{toast.title}</p>
                )}
                <p className="text-xs text-muted leading-relaxed">{toast.message}</p>
              </div>
              <button
                type="button"
                onClick={() => removeToast(toast.id)}
                aria-label="Dismiss notification"
                className="text-muted hover:text-ink transition-colors shrink-0 p-1 rounded-control"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};

export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
};

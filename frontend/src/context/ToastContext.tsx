import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { type ReactNode, useCallback, useMemo, useState } from 'react';
import { ToastContext, type ToastMessage, type ToastTone } from './toast.context';

const TONE_STYLES: Record<ToastTone, string> = {
  teal: 'border-civic-teal/60 bg-civic-card text-civic-text',
  champagne: 'border-civic-champagne/60 bg-civic-card text-civic-text',
  burgundy: 'border-civic-burgundy/75 bg-civic-card text-civic-text',
  info: 'border-civic-border bg-civic-card text-civic-text',
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (toast: Omit<ToastMessage, 'id'>) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    [],
  );

  const value = useMemo(() => ({ showToast }), [showToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed right-4 bottom-20 z-50 flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2.5 sm:right-6"
      >
        <AnimatePresence>
          {toasts.map((toast) => {
            const tone = toast.tone ?? 'teal';
            const Icon =
              tone === 'burgundy'
                ? AlertCircle
                : tone === 'champagne'
                  ? Info
                  : CheckCircle2;

            return (
              <motion.div
                key={toast.id}
                initial={{ opacity: 0, y: 16, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, x: 24, scale: 0.96 }}
                transition={{ duration: 0.2 }}
                className={`pointer-events-auto flex items-start gap-3 rounded-xl border p-3.5 shadow-2xl backdrop-blur-md ${TONE_STYLES[tone]}`}
              >
                <Icon
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    tone === 'burgundy'
                      ? 'text-[#B42334]'
                      : tone === 'champagne'
                        ? 'text-[#123B32]'
                        : 'text-[#16866A]'
                  }`}
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <p className="font-display text-xs font-bold text-civic-text">{toast.title}</p>
                  {toast.description && (
                    <p className="mt-0.5 text-[11px] leading-relaxed text-civic-muted">
                      {toast.description}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  aria-label="Dismiss notification"
                  className="cursor-pointer rounded p-1 text-civic-muted hover:bg-civic-elevated hover:text-civic-text"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

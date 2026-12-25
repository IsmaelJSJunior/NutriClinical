import React, { useState, useEffect } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  message?: string;
}

interface ToastProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

const ToastCardItem: React.FC<{ toast: ToastMessage; onDismiss: (id: string) => void }> = ({
  toast,
  onDismiss,
}) => {
  const [isVisible, setIsVisible] = useState(false);
  const [isExiting, setIsExiting] = useState(false);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      setIsVisible(true);
    });

    const timer = setTimeout(() => {
      handleDismiss();
    }, 4000);

    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, []);

  const handleDismiss = () => {
    if (isExiting) return;
    setIsExiting(true);
    setTimeout(() => {
      onDismiss(toast.id);
    }, 250);
  };

  return (
    <div
      className={`pointer-events-auto flex items-start gap-3 p-3.5 sm:p-4 rounded-2xl shadow-2xl border backdrop-blur-md transition-all ${
        isExiting
          ? 'opacity-0 -translate-y-2 scale-95 duration-250 ease-in pointer-events-none'
          : isVisible
          ? 'opacity-100 translate-y-0 scale-100 duration-300 ease-out'
          : 'opacity-0 -translate-y-3 scale-95'
      } ${
        toast.type === 'success'
          ? 'bg-white/95 text-slate-900 border-emerald-200/90'
          : toast.type === 'error'
          ? 'bg-white/95 text-slate-900 border-rose-200/90'
          : 'bg-white/95 text-slate-900 border-slate-200/90'
      }`}
    >
      {toast.type === 'success' && (
        <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0 shadow-2xs">
          <CheckCircle2 className="w-4 h-4" />
        </div>
      )}
      {toast.type === 'error' && (
        <div className="w-8 h-8 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0 shadow-2xs">
          <AlertCircle className="w-4 h-4" />
        </div>
      )}
      {toast.type === 'info' && (
        <div className="w-8 h-8 rounded-xl bg-sky-100 text-sky-600 flex items-center justify-center shrink-0 shadow-2xs">
          <Info className="w-4 h-4" />
        </div>
      )}

      <div className="flex-1 min-w-0">
        <h4 className="font-bold text-xs sm:text-sm text-slate-900 leading-tight truncate">{toast.title}</h4>
        {toast.message && <p className="text-[12px] sm:text-xs text-slate-600 mt-0.5 leading-snug">{toast.message}</p>}
      </div>

      <button
        type="button"
        onClick={handleDismiss}
        className="text-slate-400 hover:text-slate-600 transition-colors p-1 rounded-lg hover:bg-slate-100 cursor-pointer"
        title="Fechar"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};

export const ToastContainer: React.FC<ToastProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-5 right-5 z-[9999] flex flex-col gap-2.5 max-w-sm w-full pointer-events-none">
      {toasts.map((t) => (
        <ToastCardItem key={t.id} toast={t} onDismiss={onDismiss} />
      ))}
    </div>
  );
};

/** Aviso rápido que aparece na parte de baixo da tela e some sozinho. */
export const Toast: React.FC<{ message: string; onClose: () => void }> = ({ message, onClose }) => {
  const [visible, setVisible] = useState(true);
  const isWarning = /erro|não foi possível|atenção|falha|limite|expirou|inválid/i.test(message);

  useEffect(() => {
    setVisible(true);
    const timer = setTimeout(() => setVisible(false), isWarning ? 6000 : 3600);
    return () => clearTimeout(timer);
  }, [message, isWarning]);

  return (
    <AnimatePresence onExitComplete={onClose}>
      {visible && (
        <motion.div
          key={message}
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: 16, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 10, scale: 0.98 }}
          transition={{ type: 'spring', stiffness: 420, damping: 34 }}
          className="fixed bottom-20 left-1/2 z-[9999] flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center gap-3 rounded-2xl bg-ink px-4 py-3 text-white shadow-2xl lg:bottom-6"
        >
          <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${isWarning ? 'bg-copper-500/20 text-copper-200' : 'bg-brand-400/20 text-brand-200'}`}>
            {isWarning ? <AlertCircle className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
          </span>
          <p className="flex-1 text-[13.5px] leading-snug text-white/90">{message}</p>
          <button
            type="button"
            onClick={() => setVisible(false)}
            className="rounded-full p-1 text-white/50 transition hover:bg-white/10 hover:text-white"
            aria-label="Fechar aviso"
          >
            <X className="h-4 w-4" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

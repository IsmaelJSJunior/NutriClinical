import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { lockScroll } from '../../lib/scrollLock';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  description?: React.ReactNode;
  /** Ícone ou marca exibida acima do título */
  icon?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg';
  /** Impede fechar clicando fora (ex.: enquanto salva) */
  dismissible?: boolean;
}

const SIZES = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl' };

/**
 * Janela modal padrão do app: entra e sai com animação suave,
 * fecha com ESC ou clicando fora, e trava a rolagem da página por trás.
 */
export const Modal: React.FC<ModalProps> = ({
  open,
  onClose,
  title,
  description,
  icon,
  children,
  footer,
  size = 'sm',
  dismissible = true,
}) => {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dismissible) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, dismissible, onClose]);

  useEffect(() => {
    if (!open) return;
    const unlock = lockScroll();
    // O foco vai para a janela, não para o primeiro campo: assim o teclado do
    // celular não abre sozinho no meio da animação, e o Tab já começa daqui.
    panelRef.current?.focus({ preventScroll: true });
    return unlock;
  }, [open]);

  // Direto no <body>: fica acima da barra do topo e da barra de baixo do celular
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
        >
          <div
            className="absolute inset-0 bg-ink/40 backdrop-blur-[6px]"
            onClick={() => dismissible && onClose()}
            aria-hidden
          />
          <motion.div
            ref={panelRef}
            role="dialog"
            tabIndex={-1}
            aria-modal="true"
            aria-labelledby={title ? titleId : undefined}
            className={`relative w-full ${SIZES[size]} max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl ring-1 ring-slate-900/5 outline-none focus:outline-none focus-visible:outline-none`}
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 380, damping: 34, mass: 0.8 }}
          >
            {dismissible && (
              <button
                type="button"
                onClick={onClose}
                className="absolute right-4 top-4 z-10 rounded-full p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                aria-label="Fechar"
              >
                <X className="h-4 w-4" />
              </button>
            )}
            <div className="px-6 pb-6 pt-7 sm:px-8 sm:pb-8 sm:pt-8">
              {(icon || title || description) && (
                <div className="mb-6 pr-8">
                  {icon && <div className="mb-4">{icon}</div>}
                  {title && (
                    <h2 id={titleId} className="font-display text-[26px] leading-tight text-slate-900">
                      {title}
                    </h2>
                  )}
                  {description && <p className="mt-1.5 text-sm leading-relaxed text-slate-500">{description}</p>}
                </div>
              )}
              {children}
            </div>
            {footer && <div className="border-t border-slate-100 bg-slate-50/60 px-6 py-4 sm:px-8">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};

/** Mensagem de erro padrão dentro de formulários */
export const FormError: React.FC<{ children?: React.ReactNode }> = ({ children }) => (
  <AnimatePresence initial={false}>
    {children && (
      <motion.div
        initial={{ opacity: 0, height: 0 }}
        animate={{ opacity: 1, height: 'auto' }}
        exit={{ opacity: 0, height: 0 }}
        className="overflow-hidden"
      >
        <div role="alert" className="mb-4 rounded-xl bg-rose-50 px-3.5 py-2.5 text-[13px] leading-snug text-rose-800 ring-1 ring-rose-200/70">
          {children}
        </div>
      </motion.div>
    )}
  </AnimatePresence>
);

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Trash2, X } from 'lucide-react';

export interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  isDestructive?: boolean;
  icon?: 'trash' | 'warning';
  /** Se informado, só libera o botão depois que a pessoa digitar este texto. */
  requireText?: string;
  onConfirm: () => void | Promise<void>;
  onClose: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  title,
  message,
  confirmText = 'Sim, Excluir',
  cancelText = 'Cancelar',
  isDestructive = true,
  icon = 'trash',
  requireText,
  onConfirm,
  onClose,
}) => {
  const [isMounted, setIsMounted] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [typed, setTyped] = useState('');
  const locked = !!requireText && typed.trim().toUpperCase() !== requireText.toUpperCase();

  useEffect(() => {
    if (isOpen) {
      setIsClosing(false);
      setTyped('');
      const timer = setTimeout(() => setIsMounted(true), 10);
      return () => clearTimeout(timer);
    } else {
      setIsMounted(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) {
        handleClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, loading]);

  const handleClose = () => {
    if (loading) return;
    setIsClosing(true);
    setTimeout(() => {
      setIsClosing(false);
      setIsMounted(false);
      onClose();
    }, 200);
  };

  const handleConfirm = async () => {
    try {
      setLoading(true);
      await onConfirm();
      handleClose();
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  const isVisible = isMounted && !isClosing;

  return createPortal(
    <div
      onClick={handleClose}
      className={`fixed inset-0 z-[90] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm transition-all duration-200 ease-out select-none ${
        isVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
      }`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl border border-slate-100 relative transition-all duration-200 ease-out transform ${
          isVisible ? 'opacity-100 scale-100 translate-y-0' : 'opacity-0 scale-95 translate-y-3'
        }`}
      >
        <button
          type="button"
          onClick={handleClose}
          disabled={loading}
          className="absolute top-5 right-5 text-slate-400 hover:text-slate-600 transition p-1.5 rounded-full hover:bg-slate-100 active:scale-95 cursor-pointer disabled:opacity-50"
          title="Fechar"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-start gap-4 mb-4">
          <div
            className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-2xs ${
              isDestructive
                ? 'bg-rose-100 text-rose-600 border border-rose-200/70'
                : 'bg-amber-100 text-amber-600 border border-amber-200/70'
            }`}
          >
            {icon === 'trash' ? (
              <Trash2 className="w-6 h-6" />
            ) : (
              <AlertTriangle className="w-6 h-6" />
            )}
          </div>

          <div className="flex-1 min-w-0 pr-4">
            <h3 className="text-lg sm:text-xl font-semibold text-slate-900 tracking-tight leading-tight">
              {title}
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 font-medium leading-relaxed mt-1.5">
              {message}
            </p>
          </div>
        </div>

        {requireText && (
          <label className="mb-4 block text-[13px] text-slate-600">
            Para confirmar, digite <b className="font-mono text-slate-900">{requireText}</b>
            <input
              type="text"
              name="confirmacao"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              autoCapitalize="characters"
              disabled={loading}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 font-mono text-base font-semibold uppercase text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-400"
            />
          </label>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 mt-2">
          <button
            type="button"
            onClick={handleClose}
            disabled={loading}
            className="px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 font-bold text-xs sm:text-sm transition cursor-pointer active:scale-95 disabled:opacity-50"
          >
            {cancelText}
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={loading || locked}
            className={`px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition cursor-pointer active:scale-95 shadow-md flex items-center gap-1.5 disabled:opacity-50 ${
              isDestructive
                ? 'bg-rose-600 hover:bg-rose-700 text-white'
                : 'bg-emerald-600 hover:bg-emerald-700 text-white'
            }`}
          >
            {loading && (
              <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            )}
            <span>{confirmText}</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

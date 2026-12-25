import React, { useState, useRef, useEffect, useLayoutEffect, useId } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown, Check } from 'lucide-react';

export interface SelectOption {
  value: string;
  label: string;
  sublabel?: string;
}

interface CustomSelectProps {
  id?: string;
  label?: string;
  name?: string;
  value: string;
  onChange: (value: string) => void;
  options: (SelectOption | string)[];
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  buttonClassName?: string;
  required?: boolean;
  icon?: React.ReactNode;
  accentColor?: 'emerald' | 'sky' | 'purple' | 'rose';
  size?: 'sm' | 'md';
}

const ACCENT_MAP = {
  emerald: {
    focusRing: 'border-emerald-500 ring-2 ring-emerald-500/20',
    selectedBg: 'bg-emerald-50 text-emerald-800 font-bold',
    checkColor: 'text-emerald-600',
    chevronOpen: 'text-emerald-600',
  },
  sky: {
    focusRing: 'border-sky-500 ring-2 ring-sky-500/20',
    selectedBg: 'bg-sky-50 text-sky-800 font-bold',
    checkColor: 'text-sky-600',
    chevronOpen: 'text-sky-600',
  },
  rose: {
    focusRing: 'border-rose-500 ring-2 ring-rose-500/20',
    selectedBg: 'bg-rose-50 text-rose-800 font-bold',
    checkColor: 'text-rose-600',
    chevronOpen: 'text-rose-600',
  },
  purple: {
    focusRing: 'border-purple-500 ring-2 ring-purple-500/20',
    selectedBg: 'bg-purple-50 text-purple-800 font-bold',
    checkColor: 'text-purple-600',
    chevronOpen: 'text-purple-600',
  },
};

export const CustomSelect: React.FC<CustomSelectProps> = ({
  id,
  label,
  value,
  onChange,
  options,
  placeholder = 'Selecione uma opção',
  disabled = false,
  className = '',
  buttonClassName,
  required = false,
  icon,
  accentColor = 'emerald',
  size = 'md',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const [active, setActive] = useState(-1);
  const [place, setPlace] = useState<React.CSSProperties>({});

  // Normalize options to SelectOption objects
  const normalizedOptions: SelectOption[] = options.map((opt) =>
    typeof opt === 'string' ? { value: opt, label: opt } : opt
  );

  const selectedOption = normalizedOptions.find((opt) => opt.value === value);

  // A lista fica solta na página (e não dentro do cartão ou da janela), para nunca ser cortada.
  // Abre para cima quando falta espaço embaixo.
  useLayoutEffect(() => {
    if (!isOpen) return;
    let last = '';
    let frame = 0;
    const position = () => {
      const r = buttonRef.current?.getBoundingClientRect();
      if (!r) return;
      const key = [r.left, r.top, r.width, window.innerWidth, window.innerHeight].join();
      if (key === last) return;
      last = key;
      const width = Math.min(Math.max(r.width, 170), window.innerWidth - 16);
      const left = Math.min(Math.max(8, r.left), window.innerWidth - width - 8);
      const below = window.innerHeight - r.bottom - 14;
      const above = r.top - 14;
      const up = below < 220 && above > below;
      setPlace({
        left,
        width,
        maxHeight: Math.max(120, Math.min(260, up ? above : below)),
        ...(up ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }),
      });
    };
    // Acompanha o campo enquanto a lista está aberta (rolagem, janela ainda se movendo...)
    const follow = () => {
      position();
      frame = requestAnimationFrame(follow);
    };
    follow();
    window.addEventListener('resize', position);
    window.addEventListener('scroll', position, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', position);
      window.removeEventListener('scroll', position, true);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (!containerRef.current?.contains(target) && !menuRef.current?.contains(target)) setIsOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) menuRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [isOpen, active]);

  const open = () => {
    setActive(Math.max(0, normalizedOptions.findIndex((opt) => opt.value === value)));
    setIsOpen(true);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isOpen) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        open();
      }
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      e.nativeEvent.stopPropagation(); // fecha só a lista, não a janela em volta
      setIsOpen(false);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((a) => (a + step + normalizedOptions.length) % normalizedOptions.length);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (normalizedOptions[active]) handleSelect(normalizedOptions[active].value);
    } else if (e.key === 'Tab') {
      setIsOpen(false);
    }
  };

  const handleSelect = (val: string) => {
    onChange(val);
    setIsOpen(false);
  };

  const accent = ACCENT_MAP[accentColor] || ACCENT_MAP.emerald;
  const sizeClasses = size === 'sm'
    ? 'px-2.5 py-1.5 text-xs rounded-xl'
    : 'px-3.5 py-2.5 text-sm rounded-xl';

  return (
    <div className={`relative ${className}`} ref={containerRef}>
      {label && (
        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
          {label} {required && <span className="text-rose-500">*</span>}
        </label>
      )}

      <button
        ref={buttonRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={isOpen ? listId : undefined}
        aria-activedescendant={isOpen && active >= 0 ? `${listId}-${active}` : undefined}
        disabled={disabled}
        onClick={() => (isOpen ? setIsOpen(false) : open())}
        onKeyDown={handleKeyDown}
        className={
          buttonClassName
            ? `w-full flex items-center justify-between gap-2 transition-all duration-200 focus:outline-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                isOpen ? accent.focusRing : ''
              } ${buttonClassName}`
            : `w-full ${sizeClasses} bg-slate-50 hover:bg-slate-100/80 border ${
                isOpen ? accent.focusRing + ' bg-white' : 'border-slate-200'
              } font-semibold text-slate-800 flex items-center justify-between gap-2 transition-all duration-200 focus:outline-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed`
        }
      >
        <div className="flex min-w-0 items-center gap-2 text-left">
          {icon && <span className="text-slate-400 shrink-0">{icon}</span>}
          <span className={`line-clamp-2 leading-snug ${buttonClassName ? 'text-inherit' : selectedOption ? 'text-slate-800' : 'text-slate-400'}`}>
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </div>

        <ChevronDown
          className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200 ${
            isOpen ? `rotate-180 ${accent.chevronOpen}` : ''
          }`}
        />
      </button>

      {createPortal(
        <AnimatePresence>
          {isOpen && (
            <motion.div
              ref={menuRef}
              id={listId}
              role="listbox"
              style={place}
              initial={{ opacity: 0, y: place.bottom !== undefined ? 6 : -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              className="fixed z-[120] overflow-y-auto overscroll-contain rounded-2xl bg-white p-1.5 shadow-xl ring-1 ring-slate-900/10"
            >
              {normalizedOptions.map((opt, i) => {
                const isSelected = opt.value === value;
                return (
                  <div
                    key={opt.value}
                    id={`${listId}-${i}`}
                    data-index={i}
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => handleSelect(opt.value)}
                    onMouseEnter={() => setActive(i)}
                    className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-[13.5px] font-medium ${
                      isSelected ? accent.selectedBg : 'text-slate-700'
                    } ${i === active && !isSelected ? 'bg-slate-100' : ''}`}
                  >
                    <span className="min-w-0">
                      <span className="block leading-snug">{opt.label}</span>
                      {opt.sublabel && <span className="block text-[11.5px] font-normal text-slate-500">{opt.sublabel}</span>}
                    </span>
                    {isSelected && <Check className={`h-4 w-4 shrink-0 stroke-[2.5] ${accent.checkColor}`} />}
                  </div>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </div>
  );
};

import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Check } from 'lucide-react';

export interface SelectOption {
  value: string;
  label: string;
  sublabel?: string;
}

interface CustomSelectProps {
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

  // Normalize options to SelectOption objects
  const normalizedOptions: SelectOption[] = options.map((opt) =>
    typeof opt === 'string' ? { value: opt, label: opt } : opt
  );

  const selectedOption = normalizedOptions.find((opt) => opt.value === value);

  // Close when clicked outside
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [isOpen]);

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
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen(!isOpen)}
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

      {/* Dropdown Options Container */}
      {isOpen && (
        <div className="absolute z-40 left-0 right-0 mt-1 bg-white/98 backdrop-blur-xl border border-slate-200 rounded-2xl shadow-xl shadow-slate-900/10 py-1.5 max-h-60 overflow-y-auto animate-in fade-in zoom-in-95 duration-150">
          {normalizedOptions.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => handleSelect(opt.value)}
                className={`w-full px-3.5 py-2 text-left text-xs sm:text-sm font-medium flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                  isSelected
                    ? accent.selectedBg
                    : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <div className="flex flex-col truncate">
                  <span className="truncate">{opt.label}</span>
                  {opt.sublabel && (
                    <span className="text-[11px] text-slate-400 font-normal">{opt.sublabel}</span>
                  )}
                </div>

                {isSelected && (
                  <Check className={`w-4 h-4 ${accent.checkColor} shrink-0 stroke-[2.5]`} />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

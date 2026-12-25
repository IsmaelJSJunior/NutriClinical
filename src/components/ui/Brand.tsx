import React from 'react';

interface BrandProps {
  size?: 'sm' | 'md' | 'lg';
  /** Esconde o nome e mostra só o símbolo */
  markOnly?: boolean;
  /** Recolhe o nome com animação (em telas estreitas, quando a seta de voltar aparece) */
  collapsed?: boolean;
  tone?: 'dark' | 'light';
  className?: string;
}

const MARK = { sm: 'h-8 w-8 min-[400px]:h-9 min-[400px]:w-9', md: 'h-10 w-10', lg: 'h-12 w-12' };
const TEXT = { sm: 'text-[17px] min-[400px]:text-[20px]', md: 'text-[22px]', lg: 'text-[26px]' };

/** Logo + nome "NutriClinical" — usado em toda a interface. */
export const Brand: React.FC<BrandProps> = ({ size = 'md', markOnly = false, collapsed = false, tone = 'dark', className = '' }) => (
  <span className={`inline-flex items-center gap-2 min-[400px]:gap-2.5 ${className}`}>
    <img
      src={size === 'lg' ? '/brand/logo-128.webp' : '/brand/logo-64.webp'}
      srcSet={size === 'lg' ? '/brand/logo-128.webp 1x, /brand/logo-256.webp 2x' : '/brand/logo-64.webp 1x, /brand/logo-128.webp 2x'}
      alt={markOnly ? 'NutriClinical' : ''}
      width={48}
      height={48}
      className={`${MARK[size]} shrink-0 select-none`}
      draggable={false}
    />
    {!markOnly && (
      <span
        className={`font-display ${TEXT[size]} overflow-hidden whitespace-nowrap py-1 font-bold leading-none transition-[max-width,opacity] duration-300 ease-out ${tone === 'light' ? 'text-white' : 'text-ink'} ${
          collapsed ? 'max-w-0 opacity-0 min-[360px]:max-w-[220px] min-[360px]:opacity-100' : 'max-w-[220px]'
        }`}
      >
        Nutri<span className={tone === 'light' ? 'text-brand-200' : 'text-brand-600'}>Clinical</span>
      </span>
    )}
  </span>
);

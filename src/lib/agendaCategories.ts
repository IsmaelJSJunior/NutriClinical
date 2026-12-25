/**
 * Tipos de compromisso da agenda (genéricos, servem para qualquer profissional).
 * Compromissos antigos com nomes de um consultório específico continuam
 * aparecendo com a cor certa graças ao mapa LEGACY abaixo.
 */
export interface CategoryConfig {
  name: string;
  colorClass: string;
  bgClass: string;
  borderClass: string;
  dotClass: string;
}

export const CUSTOM_CATEGORY = 'Outro / Personalizado';

export const AGENDA_CATEGORIES: CategoryConfig[] = [
  { name: 'Consulta', colorClass: 'text-brand-800', bgClass: 'bg-brand-50', borderClass: 'border-brand-200', dotClass: 'bg-brand-600' },
  { name: 'Retorno', colorClass: 'text-sky-800', bgClass: 'bg-sky-50', borderClass: 'border-sky-200', dotClass: 'bg-sky-600' },
  { name: 'Teleconsulta', colorClass: 'text-indigo-800', bgClass: 'bg-indigo-50', borderClass: 'border-indigo-200', dotClass: 'bg-indigo-500' },
  { name: 'Visita / Atendimento externo', colorClass: 'text-copper-800', bgClass: 'bg-copper-50', borderClass: 'border-copper-200', dotClass: 'bg-copper-500' },
  { name: 'Pessoal', colorClass: 'text-slate-700', bgClass: 'bg-slate-100', borderClass: 'border-slate-200', dotClass: 'bg-slate-400' },
  { name: CUSTOM_CATEGORY, colorClass: 'text-rose-800', bgClass: 'bg-rose-50', borderClass: 'border-rose-200', dotClass: 'bg-rose-500' },
];

export const DEFAULT_CATEGORY = AGENDA_CATEGORIES[0].name;

const LEGACY: Record<string, string> = {
  'Santa Casa': 'Consulta',
  'Consulta Qualisan': 'Consulta',
  'Visita Particular': 'Visita / Atendimento externo',
  'Lazer / Pessoal': 'Pessoal',
  'Compromisso Diverso': CUSTOM_CATEGORY,
};

export function getCategoryStyle(type: string): CategoryConfig {
  const name = LEGACY[type] || type;
  return (
    AGENDA_CATEGORIES.find((c) => c.name === name) || {
      ...AGENDA_CATEGORIES[AGENDA_CATEGORIES.length - 1],
      name: type,
    }
  );
}

export function isStandardCategory(type: string): boolean {
  return AGENDA_CATEGORIES.some((c) => c.name === type && c.name !== CUSTOM_CATEGORY);
}

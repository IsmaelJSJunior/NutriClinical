import { PatientFormData } from '../types';
import { parseNum } from './utils';

/** As 9 pregas cutâneas (mm). As 7 primeiras entram no cálculo do % de gordura. */
export const SKINFOLDS = [
  { key: 'dobraTriceps', label: 'Tríceps' },
  { key: 'dobraSubescapular', label: 'Subescapular' },
  { key: 'dobraAxilarMedia', label: 'Axilar M.' },
  { key: 'dobraPeitoral', label: 'Peitoral' },
  { key: 'dobraSuprailiaca', label: 'Supra-ilíaca' },
  { key: 'dobraAbdominal', label: 'Abdominal' },
  { key: 'dobraCoxa', label: 'Coxa' },
  { key: 'dobraPanturrilha', label: 'Panturrilha' },
  { key: 'dobraBiceps', label: 'Bíceps' },
] as const;

/**
 * Circunferências (cm). `legacy` é o nome antigo da mesma medida: consultas antigas só têm ele,
 * e o formulário grava os dois.
 */
export const CIRCUMFERENCES: { key: keyof PatientFormData; label: string; legacy?: keyof PatientFormData }[] = [
  { key: 'bracoDireitoRelaxado', label: 'Braço direito (relaxado)', legacy: 'braco' },
  { key: 'bracoEsquerdoRelaxado', label: 'Braço esquerdo (relaxado)' },
  { key: 'bracoDireitoContraido', label: 'Braço direito (contraído)' },
  { key: 'bracoEsquerdoContraido', label: 'Braço esquerdo (contraído)' },
  { key: 'ombros', label: 'Ombros' },
  { key: 'peitoral', label: 'Peitoral', legacy: 'peito' },
  { key: 'cintura', label: 'Cintura' },
  { key: 'abdomen', label: 'Abdômen' },
  { key: 'quadril', label: 'Quadril' },
  { key: 'coxaDireita', label: 'Coxa direita', legacy: 'coxa' },
  { key: 'coxaEsquerda', label: 'Coxa esquerda' },
  { key: 'panturrilhaDireita', label: 'Panturrilha direita', legacy: 'panturrilha' },
  { key: 'panturrilhaEsquerda', label: 'Panturrilha esquerda' },
];

/** Quantas das 7 dobras do cálculo ainda faltam. Com qualquer uma faltando, o % sairia abaixo do real. */
export function missingFatFolds(formData: Partial<PatientFormData>): number {
  return SKINFOLDS.slice(0, 7).filter(({ key }) => !(parseNum(formData[key]) > 0)).length;
}

/**
 * Consulta com o % de gordura, a densidade e a classificação só quando as 7 dobras existem.
 * Consultas antigas podem ter um valor gravado com dobras faltando: ele não deve ser mostrado nem usado.
 */
export function withReliableBodyFat(formData: PatientFormData): PatientFormData {
  if (missingFatFolds(formData) === 0) return formData;
  return { ...formData, densidadeCorporal: '', percentualGordura: '', classificacaoGordura: '' };
}

/** Soma das pregas, densidade (Jackson & Pollock 7 dobras) e % de gordura (Siri). */
export function calculateSkinfolds(formData: PatientFormData) {
  const dTriceps = parseNum(formData.dobraTriceps || '0') || 0;
  const dSubescapular = parseNum(formData.dobraSubescapular || '0') || 0;
  const dAxilarMedia = parseNum(formData.dobraAxilarMedia || '0') || 0;
  const dPeitoral = parseNum(formData.dobraPeitoral || '0') || 0;
  const dSuprailiaca = parseNum(formData.dobraSuprailiaca || '0') || 0;
  const dAbdominal = parseNum(formData.dobraAbdominal || '0') || 0;
  const dCoxa = parseNum(formData.dobraCoxa || '0') || 0;
  const dPanturrilha = parseNum(formData.dobraPanturrilha || '0') || 0;
  const dBiceps = parseNum(formData.dobraBiceps || '0') || 0;

  const soma9 =
    dTriceps +
    dSubescapular +
    dAxilarMedia +
    dPeitoral +
    dSuprailiaca +
    dAbdominal +
    dCoxa +
    dPanturrilha +
    dBiceps;
  const soma7 =
    dTriceps +
    dSubescapular +
    dAxilarMedia +
    dPeitoral +
    dSuprailiaca +
    dAbdominal +
    dCoxa;

  // Sexo e idade são obrigatórios: sem eles o cálculo não é feito (nada de valores padrão escondidos)
  const idade = parseNum(formData.idade);
  const sexoOk = formData.sexo === 'M' || formData.sexo === 'F';
  const isFemale = formData.sexo === 'F';

  if (missingFatFolds(formData) === 0 && idade > 0 && sexoOk) {
    let dc = 0;
    if (isFemale) {
      // Jackson & Pollock 7 dobras mulheres
      dc =
        1.097 -
        0.00046971 * soma7 +
        0.00000056 * Math.pow(soma7, 2) -
        0.00012828 * idade;
    } else {
      // Jackson & Pollock 7 dobras homens
      dc =
        1.112 -
        0.00043499 * soma7 +
        0.00000055 * Math.pow(soma7, 2) -
        0.00028826 * idade;
    }

    // Equação de Siri: %GC = ((4.95 / DC) - 4.50) * 100
    let gc = 0;
    if (dc > 0.85 && dc < 1.25) {
      gc = (4.95 / dc - 4.5) * 100;
      gc = Math.max(3, Math.min(60, gc));
    }

    let classificacao = 'Normal';
    let colorClass = 'text-emerald-700 bg-emerald-50 border-emerald-200';

    if (isFemale) {
      if (gc < 14) {
        classificacao = 'Gordura Essencial';
        colorClass = 'text-sky-700 bg-sky-50 border-sky-200';
      } else if (gc <= 20.9) {
        classificacao = 'Atlético';
        colorClass = 'text-teal-700 bg-teal-50 border-teal-200';
      } else if (gc <= 24.9) {
        classificacao = 'Bom / Normal';
        colorClass = 'text-emerald-700 bg-emerald-50 border-emerald-200';
      } else if (gc <= 31.9) {
        classificacao = 'Moderado';
        colorClass = 'text-amber-700 bg-amber-50 border-amber-200';
      } else {
        classificacao = 'Elevado';
        colorClass = 'text-rose-700 bg-rose-50 border-rose-200';
      }
    } else {
      if (gc < 6) {
        classificacao = 'Gordura Essencial';
        colorClass = 'text-sky-700 bg-sky-50 border-sky-200';
      } else if (gc <= 13.9) {
        classificacao = 'Atlético';
        colorClass = 'text-teal-700 bg-teal-50 border-teal-200';
      } else if (gc <= 17.9) {
        classificacao = 'Bom / Normal';
        colorClass = 'text-emerald-700 bg-emerald-50 border-emerald-200';
      } else if (gc <= 24.9) {
        classificacao = 'Moderado';
        colorClass = 'text-amber-700 bg-amber-50 border-amber-200';
      } else {
        classificacao = 'Elevado';
        colorClass = 'text-rose-700 bg-rose-50 border-rose-200';
      }
    }

    return {
      soma9: soma9.toFixed(1),
      soma7: soma7.toFixed(1),
      dc: dc.toFixed(4),
      gc: gc.toFixed(1),
      classificacao,
      colorClass,
    };
  }

  return {
    soma9: soma9 > 0 ? soma9.toFixed(1) : '0.0',
    soma7: soma7 > 0 ? soma7.toFixed(1) : '0.0',
    dc: null,
    gc: null,
    classificacao: null,
    colorClass: '',
  };
}

import { IMCResult } from '../types';

/**
 * Converte texto em número aceitando vírgula decimal ("70,5" -> 70.5).
 * Retorna NaN se não for número.
 */
export function parseNum(value: string | number | undefined | null): number {
  if (value === undefined || value === null) return NaN;
  if (typeof value === 'number') return value;
  return parseFloat(value.trim().replace(/\s/g, '').replace(',', '.'));
}

/** Altura em cm. Se for digitada em metros (ex.: "1,70"), converte para 170. */
export function parseHeightCm(value: string | undefined | null): number {
  const n = parseNum(value);
  if (isNaN(n) || n <= 0) return NaN;
  return n < 3 ? n * 100 : n;
}

/** Altura pronta para mostrar na tela, sempre em centímetros ("1,65" vira "165"). */
export function displayHeightCm(value: string | undefined | null): string {
  const cm = parseHeightCm(value);
  return isNaN(cm) ? '--' : String(Math.round(cm * 10) / 10).replace('.', ',');
}

/** true quando a altura parece ter sido digitada em metros. */
export function heightLooksLikeMeters(value: string | undefined | null): boolean {
  const n = parseNum(value);
  return !isNaN(n) && n > 0 && n < 3;
}

export function calculateIMC(pesoStr: string, alturaStr: string): IMCResult {
  if (!pesoStr || !alturaStr) {
    return { value: '0.0', classification: 'N/A', colorClass: 'text-gray-500', numericValue: 0 };
  }
  const weight = parseNum(pesoStr);
  const heightMeters = parseHeightCm(alturaStr) / 100;
  if (isNaN(weight) || isNaN(heightMeters) || heightMeters <= 0) {
    return { value: '0.0', classification: 'Inválido', colorClass: 'text-gray-500', numericValue: 0 };
  }

  // Arredonda para 1 casa ANTES de classificar, para a faixa bater com o número exibido
  const imc = Math.round((weight / (heightMeters * heightMeters)) * 10) / 10;
  let classification = '';
  let colorClass = '';

  if (imc < 18.5) {
    classification = 'Abaixo do peso';
    colorClass = 'text-blue-600';
  } else if (imc < 25) {
    classification = 'Peso normal (Eutrofia)';
    colorClass = 'text-emerald-600';
  } else if (imc < 30) {
    classification = 'Sobrepeso';
    colorClass = 'text-amber-600';
  } else if (imc < 35) {
    classification = 'Obesidade Grau I';
    colorClass = 'text-orange-600';
  } else if (imc < 40) {
    classification = 'Obesidade Grau II';
    colorClass = 'text-red-600';
  } else {
    classification = 'Obesidade Grau III';
    colorClass = 'text-red-800';
  }

  return {
    value: imc.toFixed(1),
    classification,
    colorClass,
    numericValue: parseFloat(imc.toFixed(1)),
  };
}

/**
 * Data de HOJE no formato AAAA-MM-DD, no fuso do aparelho (Brasil).
 * Não use toISOString() para isso: ele usa o horário de Londres e,
 * depois das 21h no Brasil, já devolve o dia seguinte.
 */
export function localDateISO(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Formata uma data para dd/mm/aaaa. Datas sem horário ("2026-12-14") são tratadas
 * como meio-dia local, para não aparecerem como o dia anterior no Brasil.
 */
export function formatDateBR(value: string): string {
  if (!value) return '';
  const d = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00`) : new Date(value);
  return isNaN(d.getTime()) ? '' : d.toLocaleDateString('pt-BR');
}

const NAME_PARTICLES = new Set(['DE', 'DA', 'DO', 'DAS', 'DOS', 'E']);
const NAME_SUFFIXES = new Set(['JUNIOR', 'JR', 'FILHO', 'NETO', 'SOBRINHO']);

/**
 * Código fácil de lembrar: primeiro nome + último sobrenome ("Camila Duarte Lima" -> CAMILALIMA).
 * Se já existir, ganha um número no final (CAMILALIMA2). Devolve '' enquanto o nome for curto demais.
 */
export function generatePatientCode(name: string, existingCodes: string[]): string {
  const words = (name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .split(/\s+/)
    .map((w) => w.replace(/[^A-Z0-9]/g, ''))
    .filter((w) => w && !NAME_PARTICLES.has(w));
  const [first = '', ...rest] = words;
  const surnames = rest.filter((w) => !NAME_SUFFIXES.has(w));
  const full = first + (surnames[surnames.length - 1] || '');
  // Nome comprido demais para decorar: fica só o primeiro nome
  const base = full.length <= 15 ? full : first.slice(0, 15);
  if (base.length < 3) return '';

  const taken = new Set(existingCodes.map((c) => c.toUpperCase()));
  let code = base;
  for (let n = 2; taken.has(code); n++) code = `${base}${n}`;
  return code;
}

export function copyToClipboard(text: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (!text) return resolve(false);
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(
        () => resolve(true),
        () => fallbackCopy(text, resolve)
      );
    } else {
      fallbackCopy(text, resolve);
    }
  });
}

function fallbackCopy(text: string, resolve: (val: boolean) => void) {
  try {
    const textArea = document.createElement('textarea');
    textArea.value = text;
    textArea.style.position = 'fixed';
    textArea.style.left = '-9999px';
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    const successful = document.execCommand('copy');
    document.body.removeChild(textArea);
    resolve(successful);
  } catch (err) {
    console.error('Fallback copy failed:', err);
    resolve(false);
  }
}

export function compressImageForUpload(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_WIDTH = 900;
        let width = img.width;
        let height = img.height;
        if (width > MAX_WIDTH) {
          height = height * (MAX_WIDTH / width);
          width = MAX_WIDTH;
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(event.target?.result as string);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.65));
      };
      img.onerror = () => reject(new Error('Erro ao carregar imagem para compressão'));
      img.src = event.target?.result as string;
    };
    reader.onerror = () => reject(new Error('Erro ao ler arquivo'));
    reader.readAsDataURL(file);
  });
}

export function exportBackupJSON(
  reports: any[],
  agenda: any[],
  chatMessages: any[],
  recipes?: any[],
  calculatorState?: any,
  pinnedPatients?: string[]
) {
  const data = {
    version: '1.10',
    exportedAt: new Date().toISOString(),
    reports,
    agenda,
    appointments: agenda,
    chatMessages,
    allMessages: chatMessages,
    recipes: recipes || [],
    calculatorState: calculatorState || null,
    pinnedPatients: pinnedPatients || [],
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `nutriclinical_backup_${localDateISO()}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

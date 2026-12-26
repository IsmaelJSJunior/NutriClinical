import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Loader2, Pencil } from 'lucide-react';
import { PatientFormData, ReportRecord } from '../types';
import { CIRCUMFERENCES, SKINFOLDS, calculateSkinfolds, missingFatFolds } from '../lib/bodyComposition';
import { parseNum } from '../lib/utils';
import { useUnsavedChanges } from '../lib/unsavedChanges';
import { dataStore } from '../services/storage';
import { FormError } from './ui/Modal';

type Kind = 'circumferences' | 'skinfolds';
type Field = { key: keyof PatientFormData; label: string; legacy?: keyof PatientFormData };

/** Limites só para pegar erro de digitação (ex.: 325 em vez de 32,5). */
const CONFIG: Record<Kind, { fields: readonly Field[]; unit: string; max: number }> = {
  circumferences: { fields: CIRCUMFERENCES, unit: 'cm', max: 250 },
  skinfolds: { fields: SKINFOLDS, unit: 'mm', max: 120 },
};

const currentValue = (data: PatientFormData, f: Field) =>
  String(data[f.key] || (f.legacy && data[f.legacy]) || '').trim();

interface MeasurementsEditorProps {
  kind: Kind;
  report: ReportRecord;
  onSaved: (updated: ReportRecord) => void;
  icon: React.ReactNode;
  title: string;
  /** Informação extra ao lado do título (ex.: soma das dobras) */
  aside?: React.ReactNode;
  /** Como as medidas aparecem quando não estão sendo editadas */
  children: React.ReactNode;
}

/**
 * Bloco de medidas do prontuário que o profissional pode completar depois da consulta.
 * Não mexe no plano alimentar: salva só as medidas e recalcula o % de gordura.
 */
export const MeasurementsEditor: React.FC<MeasurementsEditorProps> = ({
  kind,
  report,
  onSaved,
  icon,
  title,
  aside,
  children,
}) => {
  const { fields, unit, max } = CONFIG[kind];
  const [draft, setDraft] = useState<Record<string, string> | null>(null);
  const [initialDraft, setInitialDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useUnsavedChanges(!!draft && JSON.stringify(draft) !== initialDraft);

  const missing = fields.filter((f) => !currentValue(report.formData, f)).length;

  const open = () => {
    setError(null);
    const values = Object.fromEntries(fields.map((f) => [f.key, currentValue(report.formData, f)]));
    setInitialDraft(JSON.stringify(values));
    setDraft(values);
  };

  const isInvalid = (value: string) => {
    if (!value) return false;
    const n = parseNum(value);
    return !/^\d+([.,]\d+)?$/.test(value) || !(n > 0) || n > max;
  };

  const preview = draft && kind === 'skinfolds' ? calculateSkinfolds({ ...report.formData, ...draft }) : null;
  const missingForFat = draft ? missingFatFolds(draft) : 0;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft || saving) return;
    const wrong = fields.find((f) => isInvalid(draft[f.key]));
    if (wrong) {
      setError(`Confira o valor de "${wrong.label}": use só números, entre 0 e ${max} ${unit}.`);
      return;
    }

    const changes: Record<string, string> = { ...draft };
    for (const f of fields) if (f.legacy) changes[f.legacy] = draft[f.key];
    if (preview) {
      changes.densidadeCorporal = preview.dc || '';
      changes.percentualGordura = preview.gc || '';
      changes.classificacaoGordura = preview.classificacao || '';
    }
    const updated: ReportRecord = { ...report, formData: { ...report.formData, ...changes } };

    setSaving(true);
    setError(null);
    try {
      await dataStore.saveReport(updated);
      setDraft(null);
      onSaved(updated);
    } catch (err: any) {
      setError(err?.message || 'Não foi possível salvar as medidas. Tente novamente.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-b border-slate-100 pb-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-800">
          {icon}
          {title}
        </span>
        <div className="flex items-center gap-2">
          {!draft && aside}
          {!draft && (
            <button
              type="button"
              onClick={open}
              aria-label={`${missing ? 'Completar' : 'Editar'} ${title}`}
              className="flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 px-3 text-[12px] font-semibold text-brand-800 transition hover:bg-brand-100 print:hidden"
            >
              <Pencil className="h-3.5 w-3.5" />
              {missing ? 'Completar' : 'Editar'}
            </button>
          )}
        </div>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {!draft ? (
          <motion.div key="ver" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }}>
            {children}
          </motion.div>
        ) : (
          <motion.form
            key="editar"
            onSubmit={handleSave}
            noValidate
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <FormError>{error}</FormError>
            <div className="grid grid-cols-2 items-end gap-x-3 gap-y-3 sm:grid-cols-3 lg:grid-cols-5">
              {fields.map((f, i) => (
                <label key={f.key} className="block min-w-0">
                  <span className="mb-1 block text-[12px] font-medium leading-tight text-slate-600">
                    {kind === 'skinfolds' ? `${i + 1}. ` : ''}
                    {f.label}
                  </span>
                  <span className="relative block">
                    <input
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      maxLength={6}
                      name={`medida-${f.key}`}
                      value={draft[f.key]}
                      disabled={saving}
                      aria-invalid={isInvalid(draft[f.key])}
                      onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value.replace(/[^\d.,]/g, '') })}
                      className={`field pr-10 ${isInvalid(draft[f.key]) ? 'border-rose-400' : ''}`}
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[12px] text-slate-400">{unit}</span>
                  </span>
                </label>
              ))}
            </div>

            {preview && (
              <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2.5 text-[13px] leading-relaxed text-slate-600" aria-live="polite">
                {preview.gc ? (
                  <>
                    Gordura corporal: <strong className="text-ink">{preview.gc.replace('.', ',')}%</strong> ({preview.classificacao})
                  </>
                ) : missingForFat === 7 ? (
                  'O % de gordura aparece quando as 7 primeiras dobras estiverem preenchidas.'
                ) : missingForFat > 0 ? (
                  `${missingForFat === 1 ? 'Falta 1' : `Faltam ${missingForFat}`} das 7 primeiras dobras para calcular o % de gordura. Você pode salvar assim e completar depois.`
                ) : (
                  'As dobras serão salvas, mas o % de gordura precisa do sexo e da idade, que não foram informados nesta consulta.'
                )}
              </p>
            )}

            <div className="mt-4 flex gap-2.5 sm:justify-end">
              <button type="button" disabled={saving} onClick={() => setDraft(null)} className="btn-secondary flex-1 sm:flex-none">
                Cancelar
              </button>
              <button type="submit" disabled={saving} className="btn-primary flex-1 sm:flex-none">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                {saving ? 'Salvando…' : 'Salvar medidas'}
              </button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>
    </div>
  );
};

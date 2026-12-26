import { PatientFormData } from '../types';

/**
 * CONSULTA DE RETORNO
 * O que se repete de uma consulta para outra já vem preenchido (cadastro, restrições, rotina).
 * O que é medido no dia (peso, circunferências, dobras) e as fotos começam em branco:
 * assim uma medida antiga nunca é salva como se fosse nova.
 */
const CARRIED_FIELDS = [
  'nome', 'idade', 'sexo', 'telefone', 'email', 'altura', 'objetivo', 'restricoes', 'sintomas', 'agua',
  'exercicio', 'observacoes', 'instrucoesIA', 'tipoDieta',
] as const satisfies readonly (keyof PatientFormData)[];

export function carriedFromLastVisit(last: PatientFormData): Partial<PatientFormData> {
  const out: Partial<PatientFormData> = {};
  CARRIED_FIELDS.forEach((k) => {
    if (last[k]) out[k] = last[k];
  });
  return out;
}

/** Junta a última consulta com o que já foi digitado: o digitado sempre vence e nada de restrição se perde. */
export function mergeWithTyped(typed: PatientFormData, last: PatientFormData): PatientFormData {
  const carried = carriedFromLastVisit(last);
  const merged: PatientFormData = { ...typed, ...carried };
  (['idade', 'telefone', 'email', 'altura', 'sintomas', 'observacoes', 'instrucoesIA'] as const).forEach((k) => {
    if (typed[k]?.trim()) merged[k] = typed[k];
  });
  const typedRestrictions = typed.restricoes?.trim();
  const oldRestrictions = last.restricoes?.trim();
  if (typedRestrictions && oldRestrictions && typedRestrictions !== oldRestrictions) {
    merged.restricoes = `${typedRestrictions}\n${oldRestrictions}`;
  } else {
    merged.restricoes = typedRestrictions || oldRestrictions || '';
  }
  return merged;
}

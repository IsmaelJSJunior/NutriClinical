/**
 * Regras das contas de paciente — usadas pelo app (navegador) e pelo servidor.
 *
 * Cada paciente entra com CÓDIGO + SENHA. Por baixo dos panos, o Supabase
 * precisa de um "e-mail" para cada conta, então montamos um e-mail interno
 * a partir do código (ex.: ABC123 -> abc123@pacientes.nutriclinical.app).
 * Nenhum e-mail é enviado para esse endereço.
 */
export const PATIENT_EMAIL_DOMAIN = 'pacientes.nutriclinical.app';

/** Código: só letras e números, de 3 a 20 caracteres. */
export const PATIENT_CODE_REGEX = /^[A-Z0-9]{3,20}$/;

export const MIN_PASSWORD_LENGTH = 6;

export function normalizePatientCode(code: string): string {
  return (code || '').trim().toUpperCase();
}

export function isValidPatientCode(code: string): boolean {
  return PATIENT_CODE_REGEX.test(normalizePatientCode(code));
}

export function patientEmailFromCode(code: string): string {
  return `${normalizePatientCode(code).toLowerCase()}@${PATIENT_EMAIL_DOMAIN}`;
}

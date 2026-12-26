import type { Session } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from './supabase';
import { normalizePatientCode, patientEmailFromCode, isValidPatientCode, MIN_PASSWORD_LENGTH } from '../lib/patientAccount';
import { UserRole } from '../types';

/**
 * Estado de login do app.
 * Quem decide se a pessoa é profissional ou paciente é o BANCO (tabela profiles),
 * não o navegador. Assim ninguém consegue "virar profissional" editando o navegador.
 */
export interface ProfessionalInfo {
  /** Nome como aparece para os pacientes, ex.: "Dra. Maria Eduarda" */
  displayName: string;
  fullName: string;
  /** Ex.: "Nutricionista", "Médico(a)" */
  profession: string;
  /** Registro no conselho, ex.: "CRN-3 12345" */
  council: string;
  phone?: string;
}

export interface AuthState {
  loading: boolean;
  role: UserRole;
  userId: string | null;
  patientCode: string | null;
  /** Profissional logado (role nutri) ou o profissional do paciente logado. */
  professional: ProfessionalInfo | null;
  /** true quando a pessoa abriu o link "redefinir senha" do e-mail. */
  passwordRecovery: boolean;
  /** true quando a pessoa está logada, mas a conta não abriu por falha de conexão. */
  connectionFailed: boolean;
}

const GUEST: AuthState = {
  loading: false,
  role: 'guest',
  userId: null,
  patientCode: null,
  professional: null,
  passwordRecovery: false,
  connectionFailed: false,
};

let state: AuthState = { ...GUEST, loading: isSupabaseConfigured };
const listeners = new Set<(s: AuthState) => void>();

function setState(next: AuthState) {
  state = next;
  listeners.forEach((fn) => fn(state));
}

export function getAuthState(): AuthState {
  return state;
}

export function subscribeAuth(fn: (s: AuthState) => void): () => void {
  listeners.add(fn);
  fn(state);
  return () => listeners.delete(fn);
}

export const PROFESSIONS = [
  'Nutricionista',
  'Nutrólogo(a)',
  'Médico(a)',
  'Educador(a) físico(a)',
  'Enfermeiro(a)',
  'Outro profissional de saúde',
] as const;

/** Nome do profissional para mostrar na tela ("Dra. Maria", ou um texto neutro). */
export function professionalName(fallback = 'seu profissional'): string {
  const p = state.professional;
  return p?.displayName?.trim() || p?.fullName?.trim() || fallback;
}

/** Profissão do profissional (ex.: "Nutricionista"). */
export function professionalTitle(fallback = 'Profissional de saúde'): string {
  return state.professional?.profession?.trim() || fallback;
}

/** Linha de assinatura: "Nutricionista · CRN-3 12345". */
export function professionalSignature(): string {
  const p = state.professional;
  return [p?.profession?.trim() || 'Profissional de saúde', p?.council?.trim()].filter(Boolean).join(' · ');
}

function toProfessional(row: any): ProfessionalInfo | null {
  if (!row) return null;
  return {
    displayName: row.display_name || '',
    fullName: row.full_name || '',
    profession: row.profession || '',
    council: row.council || '',
    phone: row.phone || '',
  };
}

/** Lê o perfil. Lança erro se o banco não respondeu (é diferente de "não tem perfil"). */
async function loadProfile(session: Session | null): Promise<AuthState> {
  if (!session) return GUEST;
  const read = () =>
    supabase
      .from('profiles')
      .select('role, patient_code, display_name, full_name, profession, council, phone')
      .eq('id', session.user.id)
      // Sem as repetições automáticas (até 15 s de tela vazia): quem repete é o código abaixo
      .retry(false)
      .abortSignal(AbortSignal.timeout(8000))
      .maybeSingle();
  let { data, error } = await read();
  if (error) {
    // Oscilação rápida de internet: tenta mais uma vez antes de avisar
    await new Promise((resolve) => setTimeout(resolve, 1000));
    ({ data, error } = await read());
  }
  if (error) {
    console.warn('NutriClinical: falha ao ler o perfil.', error);
    throw new Error('Sem conexão com o servidor. Verifique sua internet e tente de novo.');
  }

  if (!data) {
    console.warn('NutriClinical: usuário sem perfil cadastrado.');
    return { ...GUEST, userId: session.user.id };
  }

  const role: UserRole = data.role === 'admin' ? 'admin' : data.role === 'nutri' ? 'nutri' : 'patient';
  let professional: ProfessionalInfo | null = null;
  if (role === 'nutri' || role === 'admin') {
    professional = toProfessional(data);
  } else {
    const { data: pro } = await supabase.rpc('get_my_professional');
    professional = toProfessional(Array.isArray(pro) ? pro[0] : pro);
  }

  return {
    loading: false,
    role,
    userId: session.user.id,
    patientCode: data.patient_code ? normalizePatientCode(data.patient_code) : null,
    professional,
    passwordRecovery: false,
    connectionFailed: false,
  };
}

/** O navegador ainda guarda um login? (sem internet, o Supabase responde "sem sessão" mesmo com login salvo) */
function hasStoredLogin(): boolean {
  try {
    return Object.keys(localStorage).some((k) => /^sb-.+-auth-token$/.test(k));
  } catch {
    return false;
  }
}

/** Abre a conta; se a conexão falhar, mostra a tela de "tentar de novo" em vez de parecer que saiu. */
async function openAccount(session: Session | null): Promise<void> {
  let next: AuthState;
  try {
    next = session || !hasStoredLogin() ? await loadProfile(session) : { ...GUEST, connectionFailed: true };
  } catch {
    next = { ...GUEST, userId: session?.user.id ?? null, connectionFailed: true };
  }
  // Enquanto isso a pessoa pode ter saído ou entrado com outra conta
  if ((session?.user.id ?? null) !== lastUserId) return;
  setState({ ...next, passwordRecovery: recovering && !!next.userId && !next.connectionFailed });
}

let retrying: Promise<void> | null = null;
/** Tenta abrir a conta de novo depois de uma falha de conexão. */
export function retryProfile(): Promise<void> {
  if (!state.connectionFailed) return Promise.resolve();
  retrying ??= (async () => {
    const { data } = await supabase.auth.getSession();
    lastUserId = data.session?.user.id ?? null;
    await openAccount(data.session);
  })().finally(() => {
    retrying = null;
  });
  return retrying;
}

let lastUserId: string | null | undefined;
/** true enquanto a pessoa veio do link "Esqueci minha senha" e ainda não trocou a senha. */
let recovering = false;
/** true durante o login pela tela: quem atualiza o estado é a própria função de login. */
let signingIn = false;

/** Chamado com o login já aprovado, antes de trocar de tela (para a animação de entrada). */
export type BeforeEnter = (profile: AuthState) => Promise<void>;

if (isSupabaseConfigured) {
  supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') {
      recovering = true;
      lastUserId = session?.user.id ?? null;
      setTimeout(() => void openAccount(session), 0);
      return;
    }
    if (signingIn) return;
    const uid = session?.user.id ?? null;
    // Renovação de token não muda quem está logado: não recarrega o perfil.
    if (uid === lastUserId && !state.loading) return;
    lastUserId = uid;
    // setTimeout evita chamar o Supabase de dentro do próprio evento de login.
    setTimeout(() => void openAccount(session), 0);
  });
}

function friendlyAuthError(message?: string): string {
  if (!message) return 'Não foi possível concluir. Tente novamente.';
  if (/invalid login credentials/i.test(message)) return 'E-mail/código ou senha incorretos.';
  if (/email not confirmed/i.test(message)) return 'Confirme seu e-mail antes de entrar. Procure a mensagem na sua caixa de entrada (e no spam).';
  if (/already registered|already been registered|user already exists/i.test(message)) return 'Já existe uma conta com este e-mail. Use "Entrar" ou "Esqueci minha senha".';
  if (/password should be at least|weak password/i.test(message)) return `A senha precisa ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`;
  if (/banned|user is banned/i.test(message)) return 'Esta conta está desativada. Fale com o administrador da plataforma.';
  if (/rate limit|too many/i.test(message)) return 'Muitas tentativas seguidas. Aguarde alguns minutos.';
  if (/fetch|network/i.test(message)) return 'Sem conexão com o servidor. Verifique sua internet.';
  return message;
}

function ensureConfigured() {
  if (!isSupabaseConfigured) throw new Error('O acesso ainda não está ativo: falta ligar o banco de dados (Supabase) ao site.');
}

/** Se o perfil não abrir logo após o login, desfaz o login para a pessoa poder tentar de novo. */
async function loadProfileAfterSignIn(session: Session | null): Promise<AuthState> {
  try {
    return await loadProfile(session);
  } catch (e) {
    await supabase.auth.signOut({ scope: 'local' });
    throw e;
  }
}

/** Login do profissional ou do administrador (e-mail + senha). */
export async function signInNutri(email: string, password: string, beforeEnter?: BeforeEnter): Promise<void> {
  ensureConfigured();
  signingIn = true;
  try {
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw new Error(friendlyAuthError(error.message));
    const profile = await loadProfileAfterSignIn(data.session);
    if (profile.role !== 'nutri' && profile.role !== 'admin') {
      await supabase.auth.signOut();
      throw new Error(
        profile.role === 'patient'
          ? 'Esta conta é de paciente. Use o botão "Sou paciente".'
          : 'Esta conta ainda não foi liberada pelo administrador da plataforma.'
      );
    }
    if (beforeEnter) await beforeEnter(profile);
    lastUserId = profile.userId;
    setState(profile);
  } finally {
    signingIn = false;
  }
}

/** Envia o e-mail com o link para criar uma nova senha (profissionais e administrador). */
export async function requestPasswordReset(email: string): Promise<void> {
  ensureConfigured();
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: window.location.origin,
  });
  if (error) throw new Error(friendlyAuthError(error.message));
}

/** Define a nova senha depois de abrir o link do e-mail. */
export async function completePasswordReset(newPassword: string): Promise<void> {
  ensureConfigured();
  if (newPassword.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`A senha precisa ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`);
  }
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) throw new Error(friendlyAuthError(error.message));
  recovering = false;
  setState({ ...state, passwordRecovery: false });
}

export function dismissPasswordRecovery(): void {
  recovering = false;
  setState({ ...state, passwordRecovery: false });
}

/** Atualiza nome, profissão e registro do profissional logado. */
export async function updateMyProfessionalProfile(info: ProfessionalInfo): Promise<void> {
  ensureConfigured();
  if ((state.role !== 'nutri' && state.role !== 'admin') || !state.userId) throw new Error('Apenas profissionais podem editar o perfil.');
  const payload = {
    full_name: info.fullName.trim().slice(0, 120),
    display_name: (info.displayName.trim() || info.fullName.trim()).slice(0, 80),
    profession: info.profession.trim().slice(0, 60),
    council: info.council.trim().slice(0, 40),
    phone: (info.phone || '').trim().slice(0, 30),
  };
  const { error } = await supabase.from('profiles').update(payload).eq('id', state.userId);
  if (error) throw new Error(friendlyAuthError(error.message));
  setState({ ...state, professional: toProfessional(payload) });
}

/** Login do paciente (código + senha). */
export async function signInPatient(code: string, password: string, beforeEnter?: BeforeEnter): Promise<AuthState> {
  ensureConfigured();
  signingIn = true;
  try {
    if (!isValidPatientCode(code)) {
      throw new Error('Código inválido. Use o código de acesso informado pelo seu profissional.');
    }
    const { data, error } = await supabase.auth.signInWithPassword({
      email: patientEmailFromCode(code),
      password,
    });
    if (error) throw new Error(friendlyAuthError(error.message));
    const profile = await loadProfileAfterSignIn(data.session);
    if (profile.role !== 'patient' || !profile.patientCode) {
      await supabase.auth.signOut();
      throw new Error('Esta conta não é de paciente.');
    }
    if (beforeEnter) await beforeEnter(profile);
    lastUserId = profile.userId;
    setState(profile);
    return profile;
  } finally {
    signingIn = false;
  }
}

export async function signOut(): Promise<void> {
  await supabase.auth.signOut();
  lastUserId = null;
  setState(GUEST);
}

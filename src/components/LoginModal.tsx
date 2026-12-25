import React, { useId, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Loader2, MailCheck, Stethoscope, UserRound } from 'lucide-react';
import { signInNutri, signInPatient, requestPasswordReset, BeforeEnter } from '../services/auth';
import { Modal, FormError } from './ui/Modal';
import { Brand } from './ui/Brand';
import { PasswordField } from './ui/PasswordField';

export type LoginKind = 'pro' | 'patient';

interface LoginModalProps {
  /** Lado do seletor que já vem escolhido (depende do botão tocado na página inicial) */
  initialKind: LoginKind;
  onClose: () => void;
  beforeEnter?: BeforeEnter;
}

const KINDS = [
  { id: 'pro', label: 'Profissional', icon: Stethoscope },
  { id: 'patient', label: 'Paciente', icon: UserRound },
] as const;

/**
 * Entrada única do app, com seletor Profissional / Paciente.
 * Profissional (e administrador): e-mail e senha. Paciente: código de acesso e senha.
 * Não existe cadastro aqui: as contas são criadas pelo administrador e pelo profissional.
 */
export const LoginModal: React.FC<LoginModalProps> = ({ initialKind, onClose, beforeEnter }) => {
  const [kind, setKind] = useState<LoginKind>(initialKind);
  const [mode, setMode] = useState<'login' | 'forgot' | 'sent'>('login');
  const [email, setEmail] = useState('');
  const [proPassword, setProPassword] = useState('');
  const [code, setCode] = useState('');
  const [patientPassword, setPatientPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const uid = useId();

  const changeKind = (next: LoginKind) => {
    if (submitting || next === kind) return;
    setKind(next);
    setError(null);
  };

  const changeMode = (next: 'login' | 'forgot') => {
    setMode(next);
    setError(null);
  };

  /** Executa a ação mostrando "carregando" e a mensagem de erro, se houver. */
  const submit = async (action: () => Promise<unknown>, onError: (message?: string) => string) => {
    setSubmitting(true);
    setError(null);
    try {
      await action();
    } catch (err: any) {
      setError(onError(err?.message));
    } finally {
      setSubmitting(false);
    }
  };

  const handleProLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!email.trim() || !proPassword) return setError('Informe seu e-mail e sua senha.');
    void submit(
      async () => {
        await signInNutri(email, proPassword, beforeEnter);
        onClose();
      },
      (m) => m || 'Não foi possível entrar.'
    );
  };

  const handlePatientLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!code.trim()) return setError('Informe seu código de acesso.');
    if (!patientPassword) return setError('Informe sua senha.');
    void submit(
      async () => {
        await signInPatient(code, patientPassword, beforeEnter);
        onClose();
      },
      (m) => `${m || 'Não foi possível entrar.'} Se esqueceu a senha, peça uma nova ao seu profissional.`
    );
  };

  const handleForgot = (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Informe o e-mail da sua conta.');
    void submit(
      async () => {
        await requestPasswordReset(email);
        setMode('sent');
      },
      (m) => m || 'Não foi possível enviar o e-mail.'
    );
  };

  /** Os dois formulários ocupam o mesmo espaço: a janela não muda de tamanho ao alternar. */
  const panelProps = (id: LoginKind) => ({
    id: `${uid}-${id}`,
    role: 'tabpanel',
    'aria-labelledby': `${uid}-tab-${id}`,
    className: `col-start-1 row-start-1 flex min-w-0 flex-col transition-[opacity,translate,visibility] duration-300 ease-out ${
      kind === id ? 'visible opacity-100' : `invisible opacity-0 ${id === 'pro' ? '-translate-x-5' : 'translate-x-5'}`
    }`,
  });

  const submitButton = (label: string) => (
    <button type="submit" disabled={submitting} className="btn-primary mt-6 w-full py-3">
      {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
      {submitting ? 'Entrando…' : label}
      {!submitting && <ArrowRight className="h-4 w-4" />}
    </button>
  );

  return (
    <Modal
      open
      onClose={onClose}
      dismissible={!submitting}
      icon={<Brand size="sm" markOnly />}
      title={mode === 'login' ? 'Entrar no NutriClinical' : mode === 'forgot' ? 'Redefinir senha' : 'Confira seu e-mail'}
      description={
        mode === 'login'
          ? 'Escolha como você quer entrar.'
          : mode === 'forgot'
          ? 'Enviaremos um link para você criar uma nova senha.'
          : undefined
      }
    >
      {mode === 'login' && (
        <>
          <div
            ref={tabsRef}
            role="tablist"
            aria-label="Tipo de acesso"
            className="mb-5 grid grid-cols-2 rounded-full bg-slate-100 p-1"
            onKeyDown={(e) => {
              if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
              const next = kind === 'pro' ? 'patient' : 'pro';
              changeKind(next);
              tabsRef.current?.querySelector<HTMLButtonElement>(`[data-kind="${next}"]`)?.focus();
            }}
          >
            {KINDS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                id={`${uid}-tab-${id}`}
                data-kind={id}
                type="button"
                role="tab"
                aria-selected={kind === id}
                aria-controls={`${uid}-${id}`}
                tabIndex={kind === id ? 0 : -1}
                disabled={submitting}
                onClick={() => changeKind(id)}
                className={`relative h-11 min-w-0 cursor-pointer rounded-full text-[14px] font-semibold transition-colors duration-300 disabled:cursor-not-allowed ${
                  kind === id ? 'text-brand-800' : 'text-slate-500 hover:text-ink'
                }`}
              >
                {kind === id && (
                  <motion.span
                    layoutId={`${uid}-pill`}
                    className="absolute inset-0 rounded-full bg-white shadow-sm ring-1 ring-slate-900/5"
                    transition={{ type: 'spring', stiffness: 420, damping: 36 }}
                  />
                )}
                <span className="relative flex items-center justify-center gap-2">
                  <Icon className="h-4 w-4 shrink-0" />
                  {label}
                </span>
              </button>
            ))}
          </div>

          <FormError>{error}</FormError>

          <div className="grid overflow-x-clip">
            <div {...panelProps('pro')}>
              <form onSubmit={handleProLogin} noValidate>
                <label className="label" htmlFor="pro-email">E-mail</label>
                <input
                  id="pro-email"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  className="field"
                  placeholder="voce@exemplo.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                <label className="label mt-4" htmlFor="pro-password">Senha</label>
                <PasswordField
                  id="pro-password"
                  autoComplete="current-password"
                  placeholder="Sua senha"
                  value={proPassword}
                  onChange={(e) => setProPassword(e.target.value)}
                />
                {submitButton('Entrar')}
              </form>
              <button
                type="button"
                onClick={() => changeMode('forgot')}
                className="mx-auto mt-3 block px-3 py-1.5 text-[13px] font-medium text-brand-700 hover:text-brand-900"
              >
                Esqueci minha senha
              </button>
              <p className="mt-1 text-center text-[13px] leading-relaxed text-slate-500">
                Ainda não tem conta? Quem libera o acesso é o administrador da plataforma.
              </p>
            </div>

            <div {...panelProps('patient')}>
              <form onSubmit={handlePatientLogin} noValidate>
                <label className="label" htmlFor="patient-code">Código de acesso</label>
                <input
                  id="patient-code"
                  className="field font-mono uppercase tracking-[0.2em]"
                  autoComplete="username"
                  autoCapitalize="characters"
                  spellCheck={false}
                  maxLength={20}
                  placeholder="EX.: A7K2Q9"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase())}
                />
                <label className="label mt-4" htmlFor="patient-password">Senha</label>
                <PasswordField
                  id="patient-password"
                  autoComplete="current-password"
                  placeholder="Sua senha"
                  value={patientPassword}
                  onChange={(e) => setPatientPassword(e.target.value)}
                />
                {submitButton('Acessar meu plano')}
              </form>
              <p className="mt-4 text-center text-[13px] leading-relaxed text-slate-500">
                O código e a senha são entregues pelo seu profissional de saúde. Se esqueceu a senha, peça uma nova a ele.
              </p>
            </div>
          </div>
        </>
      )}

      {mode === 'forgot' && (
        <form onSubmit={handleForgot} noValidate>
          <FormError>{error}</FormError>
          <label className="label" htmlFor="reset-email">E-mail da conta</label>
          <input
            id="reset-email"
            type="email"
            autoComplete="email"
            className="field"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <div className="mt-6 flex gap-3">
            <button type="button" className="btn-secondary flex-1" onClick={() => changeMode('login')}>
              Voltar
            </button>
            <button type="submit" disabled={submitting} className="btn-primary flex-1">
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Enviar link
            </button>
          </div>
        </form>
      )}

      {mode === 'sent' && (
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 text-brand-700">
            <MailCheck className="h-6 w-6" />
          </div>
          <p className="text-sm leading-relaxed text-slate-600">
            Se existir uma conta com <strong className="text-slate-900">{email.trim()}</strong>, você vai receber um link
            para criar uma nova senha. Confira também a caixa de spam.
          </p>
          <button type="button" className="btn-secondary mt-6 w-full" onClick={() => changeMode('login')}>
            Voltar para o login
          </button>
        </div>
      )}
    </Modal>
  );
};

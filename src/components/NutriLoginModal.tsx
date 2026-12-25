import React, { useState } from 'react';
import { ArrowRight, Loader2, MailCheck } from 'lucide-react';
import { signInNutri, requestPasswordReset, BeforeEnter } from '../services/auth';
import { Modal, FormError } from './ui/Modal';
import { Brand } from './ui/Brand';
import { PasswordField } from './ui/PasswordField';

interface NutriLoginModalProps {
  isOpen?: boolean;
  onClose: () => void;
  beforeEnter?: BeforeEnter;
}

/**
 * Entrada do PROFISSIONAL (e também do administrador da plataforma).
 * Não existe cadastro aqui: as contas são criadas pelo administrador.
 */
export const NutriLoginModal: React.FC<NutriLoginModalProps> = ({ isOpen = true, onClose, beforeEnter }) => {
  const [mode, setMode] = useState<'login' | 'forgot' | 'sent'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!email.trim() || !password) {
      setError('Informe seu e-mail e sua senha.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await signInNutri(email, password, beforeEnter);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Não foi possível entrar.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError('Informe o e-mail da sua conta.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await requestPasswordReset(email);
      setMode('sent');
    } catch (err: any) {
      setError(err?.message || 'Não foi possível enviar o e-mail.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={isOpen}
      onClose={onClose}
      dismissible={!submitting}
      icon={<Brand size="sm" markOnly />}
      title={mode === 'login' ? 'Área do profissional' : mode === 'forgot' ? 'Redefinir senha' : 'Confira seu e-mail'}
      description={
        mode === 'login'
          ? 'Entre com o e-mail e a senha da sua conta NutriClinical.'
          : mode === 'forgot'
          ? 'Enviaremos um link para você criar uma nova senha.'
          : undefined
      }
    >
      {mode === 'login' && (
        <form onSubmit={handleLogin} noValidate>
          <FormError>{error}</FormError>
          <div className="space-y-4">
            <div>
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
            </div>
            <div>
              <div className="flex items-baseline justify-between">
                <label className="label" htmlFor="pro-password">Senha</label>
                <button
                  type="button"
                  onClick={() => {
                    setMode('forgot');
                    setError(null);
                  }}
                  className="py-1.5 text-[13px] font-medium text-brand-700 hover:text-brand-900"
                >
                  Esqueci minha senha
                </button>
              </div>
              <PasswordField
                id="pro-password"
                autoComplete="current-password"
                placeholder="Sua senha"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
          </div>
          <button type="submit" disabled={submitting} className="btn-primary mt-6 w-full py-3">
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {submitting ? 'Entrando…' : 'Entrar'}
            {!submitting && <ArrowRight className="h-4 w-4" />}
          </button>
          <p className="mt-5 text-center text-[13px] leading-relaxed text-slate-500">
            Ainda não tem acesso? As contas de profissional são liberadas pelo administrador da plataforma.
          </p>
        </form>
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
            <button type="button" className="btn-secondary flex-1" onClick={() => setMode('login')}>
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
          <button type="button" className="btn-secondary mt-6 w-full" onClick={() => setMode('login')}>
            Voltar para o login
          </button>
        </div>
      )}
    </Modal>
  );
};

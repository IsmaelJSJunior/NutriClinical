import React, { useState } from 'react';
import { ArrowRight, Loader2 } from 'lucide-react';
import { signInPatient } from '../services/auth';
import { Modal, FormError } from './ui/Modal';
import { Brand } from './ui/Brand';
import { PasswordField } from './ui/PasswordField';

interface PatientLoginModalProps {
  isOpen?: boolean;
  onClose: () => void;
  onSuccess: (patientCode: string) => void;
}

/** Entrada do PACIENTE: código de acesso + senha (entregues pelo profissional). */
export const PatientLoginModal: React.FC<PatientLoginModalProps> = ({ isOpen = true, onClose, onSuccess }) => {
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!code.trim()) return setError('Informe seu código de acesso.');
    if (!password) return setError('Informe sua senha.');
    setSubmitting(true);
    setError(null);
    try {
      const session = await signInPatient(code, password);
      onSuccess(session.patientCode || code.trim().toUpperCase());
      onClose();
    } catch (err: any) {
      setError(`${err?.message || 'Não foi possível entrar.'} Se esqueceu a senha, peça uma nova ao seu profissional.`);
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
      title="Portal do paciente"
      description="Use o código de acesso e a senha que o seu profissional de saúde passou para você."
    >
      <form onSubmit={handleSubmit} noValidate>
        <FormError>{error}</FormError>
        <div className="space-y-4">
          <div>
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
          </div>
          <div>
            <label className="label" htmlFor="patient-password">Senha</label>
            <PasswordField
              id="patient-password"
              autoComplete="current-password"
              placeholder="Sua senha"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
        </div>
        <button type="submit" disabled={submitting} className="btn-primary mt-6 w-full py-3">
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          {submitting ? 'Entrando…' : 'Acessar meu plano'}
          {!submitting && <ArrowRight className="h-4 w-4" />}
        </button>
      </form>
    </Modal>
  );
};

import React, { useCallback, useState } from 'react';
import { KeyRound, Loader2 } from 'lucide-react';
import { setPatientAccess } from '../services/ai';
import { rememberPatientPassword } from '../lib/sessionSecrets';
import { MIN_PASSWORD_LENGTH } from '../lib/patientAccount';
import { Modal, FormError } from './ui/Modal';

interface PatientPasswordButtonProps {
  patientCode: string;
  /** Formato do botão (tamanho e alinhamento), para combinar com os botões ao lado. */
  className?: string;
}

/**
 * Botão "Nova senha": o profissional define uma nova senha de acesso para o paciente.
 * A senha é enviada ao servidor, que atualiza a conta no Supabase. Ela não é salva no prontuário.
 */
export const PatientPasswordButton: React.FC<PatientPasswordButtonProps> = ({ patientCode, className = '' }) => {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const close = useCallback(() => setOpen(false), []);

  const handleOpen = () => {
    setPassword('');
    setError(null);
    setSaved(false);
    setOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (saving) return;
    const value = password.trim();
    if (value.length < MIN_PASSWORD_LENGTH) {
      setError(`A senha precisa ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await setPatientAccess(patientCode, value);
      rememberPatientPassword(patientCode, value);
      setSaved(true);
    } catch (err: any) {
      setError(err?.message || 'Não foi possível alterar a senha.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        className={`border-indigo-100 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 ${className}`}
        title="Definir uma nova senha de acesso para o paciente"
      >
        <KeyRound className="h-3.5 w-3.5" />
        <span>Nova senha</span>
      </button>

      <Modal
        open={open}
        onClose={close}
        dismissible={!saving}
        title={saved ? 'Senha atualizada' : 'Nova senha do paciente'}
        description={
          saved
            ? 'A senha antiga não funciona mais. Envie a nova ao paciente.'
            : 'Ela substitui a senha atual assim que você salvar.'
        }
      >
        {saved ? (
          <>
            <div className="rounded-2xl bg-slate-50 px-4 py-3 text-sm text-slate-600 ring-1 ring-slate-200/80">
              <p>Código: <strong className="text-slate-900">{patientCode}</strong></p>
              <p className="mt-1">Senha: <strong className="break-all text-slate-900">{password.trim()}</strong></p>
            </div>
            <button type="button" className="btn-primary mt-6 w-full" onClick={close}>
              Concluir
            </button>
          </>
        ) : (
          <form onSubmit={handleSave} noValidate>
            <FormError>{error}</FormError>
            <label className="label" htmlFor={`new-pass-${patientCode}`}>Nova senha</label>
            <input
              id={`new-pass-${patientCode}`}
              type="text"
              autoComplete="off"
              className="field"
              placeholder={`Mínimo de ${MIN_PASSWORD_LENGTH} caracteres`}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <div className="mt-6 flex gap-3">
              <button type="button" className="btn-secondary flex-1" onClick={close} disabled={saving}>
                Cancelar
              </button>
              <button type="submit" className="btn-primary flex-1" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Salvar
              </button>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
};

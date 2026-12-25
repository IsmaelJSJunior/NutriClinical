import React, { useEffect, useState } from 'react';
import { Loader2, KeyRound, UserRound } from 'lucide-react';
import {
  completePasswordReset,
  dismissPasswordRecovery,
  updateMyProfessionalProfile,
  PROFESSIONS,
  ProfessionalInfo,
} from '../services/auth';
import { useAuth } from '../hooks/useData';
import { Modal, FormError } from './ui/Modal';
import { PasswordField } from './ui/PasswordField';

const ICON_WRAP = 'flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-50 text-brand-700';

/** Aparece quando a pessoa abre o link "redefinir senha" recebido por e-mail. */
export const PasswordRecoveryModal: React.FC<{ onDone: (msg: string) => void }> = ({ onDone }) => {
  const auth = useAuth();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) return setError('Use pelo menos 8 caracteres.');
    if (password !== confirm) return setError('As duas senhas não são iguais.');
    setSaving(true);
    setError(null);
    try {
      await completePasswordReset(password);
      onDone('Senha alterada. Você já está conectado.');
    } catch (err: any) {
      setError(err?.message || 'Não foi possível alterar a senha.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={auth.passwordRecovery}
      onClose={dismissPasswordRecovery}
      dismissible={!saving}
      icon={
        <div className={ICON_WRAP}>
          <KeyRound className="h-5 w-5" />
        </div>
      }
      title="Crie uma nova senha"
      description="Escolha uma senha com pelo menos 8 caracteres."
    >
      <form onSubmit={submit} noValidate>
        <FormError>{error}</FormError>
        <div className="space-y-4">
          <div>
            <label className="label" htmlFor="new-pass">Nova senha</label>
            <PasswordField id="new-pass" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="new-pass-2">Repita a nova senha</label>
            <PasswordField id="new-pass-2" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </div>
        </div>
        <button type="submit" disabled={saving} className="btn-primary mt-6 w-full py-3">
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          Salvar nova senha
        </button>
      </form>
    </Modal>
  );
};

/** Campos de identificação do profissional (usado no perfil e no painel do administrador). */
export const ProfessionalFields: React.FC<{
  value: ProfessionalInfo;
  onChange: (v: ProfessionalInfo) => void;
  idPrefix: string;
}> = ({ value, onChange, idPrefix }) => {
  const set = (k: keyof ProfessionalInfo) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    onChange({ ...value, [k]: e.target.value });
  const isCustomProfession = value.profession && !(PROFESSIONS as readonly string[]).includes(value.profession);
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <label className="label" htmlFor={`${idPrefix}-full`}>Nome completo</label>
        <input id={`${idPrefix}-full`} className="field" value={value.fullName} onChange={set('fullName')} placeholder="Maria Eduarda Souza" />
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor={`${idPrefix}-display`}>Nome exibido aos pacientes</label>
        <input id={`${idPrefix}-display`} className="field" value={value.displayName} onChange={set('displayName')} placeholder="Dra. Maria Eduarda" />
        <p className="mt-1 text-xs text-slate-500">Aparece no portal do paciente, no chat e nos PDFs.</p>
      </div>
      <div>
        <label className="label" htmlFor={`${idPrefix}-prof`}>Profissão</label>
        <select id={`${idPrefix}-prof`} className="field" value={isCustomProfession ? 'Outro profissional de saúde' : value.profession} onChange={set('profession')}>
          <option value="">Selecione…</option>
          {PROFESSIONS.map((p) => (
            <option key={p} value={p}>{p}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="label" htmlFor={`${idPrefix}-council`}>Registro profissional</label>
        <input id={`${idPrefix}-council`} className="field" value={value.council} onChange={set('council')} placeholder="CRN-3 12345" />
      </div>
      <div className="sm:col-span-2">
        <label className="label" htmlFor={`${idPrefix}-phone`}>Telefone (opcional)</label>
        <input id={`${idPrefix}-phone`} className="field" inputMode="tel" value={value.phone || ''} onChange={set('phone')} placeholder="(11) 90000-0000" />
      </div>
    </div>
  );
};

/** O próprio profissional edita como aparece para os pacientes. */
export const ProfileModal: React.FC<{ open: boolean; onClose: () => void; onSaved: (msg: string) => void }> = ({
  open,
  onClose,
  onSaved,
}) => {
  const auth = useAuth();
  const empty: ProfessionalInfo = { fullName: '', displayName: '', profession: '', council: '', phone: '' };
  const [form, setForm] = useState<ProfessionalInfo>(auth.professional || empty);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setForm(auth.professional || empty);
      setError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.fullName.trim()) return setError('Informe seu nome completo.');
    setSaving(true);
    setError(null);
    try {
      await updateMyProfessionalProfile(form);
      onSaved('Perfil atualizado.');
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Não foi possível salvar.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      dismissible={!saving}
      icon={
        <div className={ICON_WRAP}>
          <UserRound className="h-5 w-5" />
        </div>
      }
      title="Meu perfil"
      description="Essas informações identificam você para os seus pacientes."
    >
      <form onSubmit={submit} noValidate>
        <FormError>{error}</FormError>
        <ProfessionalFields value={form} onChange={setForm} idPrefix="me" />
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>
            Cancelar
          </button>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Salvar
          </button>
        </div>
      </form>
    </Modal>
  );
};

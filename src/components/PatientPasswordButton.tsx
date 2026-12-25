import React, { useState } from 'react';
import { KeyRound, Loader2, X, Check } from 'lucide-react';
import { setPatientAccess } from '../services/ai';
import { rememberPatientPassword } from '../lib/sessionSecrets';
import { MIN_PASSWORD_LENGTH } from '../lib/patientAccount';

interface PatientPasswordButtonProps {
  patientCode: string;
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
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const handleSave = async () => {
    if (password.trim().length < MIN_PASSWORD_LENGTH) {
      setMessage({ ok: false, text: `Mínimo de ${MIN_PASSWORD_LENGTH} caracteres.` });
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      await setPatientAccess(patientCode, password.trim());
      rememberPatientPassword(patientCode, password.trim());
      setMessage({ ok: true, text: 'Senha atualizada! Copie e envie ao paciente.' });
      setPassword('');
      setTimeout(() => {
        setOpen(false);
        setMessage(null);
      }, 1800);
    } catch (e: any) {
      setMessage({ ok: false, text: e?.message || 'Não foi possível alterar a senha.' });
    } finally {
      setSaving(false);
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[12px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-100 hover:bg-indigo-100 transition cursor-pointer active:scale-95 ${className}`}
        title="Definir uma nova senha de acesso para o paciente"
      >
        <KeyRound className="w-3 h-3" />
        Nova senha
      </button>
    );
  }

  return (
    <div className={`inline-flex flex-col gap-1 ${className}`}>
      <div className="inline-flex items-center gap-1">
        <input
          type="text"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={`Nova senha (mín. ${MIN_PASSWORD_LENGTH})`}
          className="px-2 py-1 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-400 w-40"
          autoFocus
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void handleSave();
            }
          }}
        />
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="p-1.5 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
          title="Salvar nova senha"
        >
          {saving ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
        </button>
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setMessage(null);
            setPassword('');
          }}
          className="p-1.5 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200 cursor-pointer"
          title="Cancelar"
        >
          <X className="w-3 h-3" />
        </button>
      </div>
      {message && (
        <span className={`text-[12px] font-semibold ${message.ok ? 'text-emerald-700' : 'text-rose-600'}`}>
          {message.text}
        </span>
      )}
    </div>
  );
};

import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Plus,
  Search,
  Loader2,
  RefreshCw,
  UserPlus,
  KeyRound,
  Copy,
  Check,
  Pencil,
  Power,
  Users,
  UserCheck,
  UserX,
} from 'lucide-react';
import {
  AdminProfessional,
  listProfessionals,
  createProfessional,
  updateProfessional,
  generateInitialPassword,
} from '../services/admin';
import { ProfessionalInfo } from '../services/auth';
import { Modal, FormError } from './ui/Modal';
import { ProfessionalFields } from './AccountModals';
import { PasswordField } from './ui/PasswordField';
import { genderFromName } from '../lib/professionalTitle';

interface Props {
  onToast: (msg: string) => void;
}

const EMPTY_INFO: ProfessionalInfo = { fullName: '', displayName: '', profession: 'Nutricionista', council: '', phone: '' };

function formatDate(iso?: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
}

function initials(name: string): string {
  return (
    name
      .replace(/^(dra?\.?|dr\.?)\s+/i, '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join('') || '?'
  );
}

/** Texto pronto para enviar ao profissional (WhatsApp/e-mail) com os dados de acesso. */
function accessMessage(name: string, email: string, password: string): string {
  return `Olá, ${name}! Sua conta na plataforma NutriClinical foi criada.\n\nAcesse: ${window.location.origin}\nE-mail: ${email}\nSenha: ${password}`;
}

const CopyButton: React.FC<{ text: string; label?: string }> = ({ text, label = 'Copiar' }) => {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="btn-secondary px-3.5 py-2 text-[13px]"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        } catch {
          /* navegador sem permissão de cópia */
        }
      }}
    >
      {copied ? <Check className="h-4 w-4 text-brand-600" /> : <Copy className="h-4 w-4" />}
      {copied ? 'Copiado' : label}
    </button>
  );
};

export const AdminDashboardView: React.FC<Props> = ({ onToast }) => {
  const [items, setItems] = useState<AdminProfessional[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'active' | 'inactive'>('all');

  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<AdminProfessional | null>(null);
  const [resetting, setResetting] = useState<AdminProfessional | null>(null);
  const [toggling, setToggling] = useState<AdminProfessional | null>(null);
  const [credentials, setCredentials] = useState<{ name: string; email: string; password: string } | null>(null);

  const load = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setItems(await listProfessionals());
    } catch (e: any) {
      setLoadError(e?.message || 'Não foi possível carregar.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const stats = useMemo(
    () => ({
      total: items.length,
      active: items.filter((i) => i.active).length,
      patients: items.reduce((sum, i) => sum + i.patientCount, 0),
    }),
    [items]
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((i) => {
      if (filter === 'active' && !i.active) return false;
      if (filter === 'inactive' && i.active) return false;
      if (!q) return true;
      return [i.fullName, i.displayName, i.email, i.profession, i.council].some((v) => v?.toLowerCase().includes(q));
    });
  }, [items, query, filter]);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-8 pt-3 sm:px-6 sm:pt-5">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Administração da plataforma</p>
          <h1 className="font-display mt-0.5 text-[23px] leading-tight text-ink sm:text-[28px]">Profissionais</h1>
          <p className="mt-0.5 max-w-xl text-[14px] text-slate-500">
            Crie as contas dos profissionais de saúde, redefina senhas e controle quem tem acesso.
          </p>
        </div>
        <button className="btn-primary self-start sm:self-auto" onClick={() => setCreating(true)}>
          <Plus className="h-4 w-4" />
          Novo profissional
        </button>
      </div>

      {/* Números */}
      <div className="mt-4 grid grid-cols-3 gap-2.5">
        {[
          { label: 'Profissionais', value: stats.total, icon: Users },
          { label: 'Ativos', value: stats.active, icon: UserCheck },
          { label: 'Pacientes', value: stats.patients, icon: UserPlus },
        ].map((s, i) => (
          <motion.div
            key={s.label}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 * i, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            className="card min-w-0 px-2 py-2.5 sm:px-4 sm:py-3"
          >
            <s.icon className="h-4 w-4 text-slate-400" />
            <div className="tabular mt-1 font-display text-2xl leading-tight text-ink">{loading ? '–' : s.value}</div>
            <div className="text-[11.5px] leading-snug text-slate-500 sm:text-[13px]">{s.label}</div>
          </motion.div>
        ))}
      </div>

      {/* Busca e filtros */}
      <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div className="relative sm:flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            className="field pl-10"
            placeholder="Buscar por nome, e-mail ou registro"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="flex items-center gap-1 rounded-full bg-slate-900/[0.04] p-1">
          {(
            [
              ['all', 'Todos'],
              ['active', 'Ativos'],
              ['inactive', 'Desativados'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setFilter(k)}
              className={`relative flex-1 whitespace-nowrap rounded-full px-3 py-2 text-[13px] font-medium transition ${
                filter === k ? 'text-ink' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {filter === k && (
                <motion.span layoutId="admin-filter" className="absolute inset-0 rounded-full bg-white shadow-sm" transition={{ type: 'spring', stiffness: 400, damping: 34 }} />
              )}
              <span className="relative">{label}</span>
            </button>
          ))}
        </div>
        <button className="btn-ghost hidden px-3 sm:inline-flex" onClick={load} title="Atualizar lista" aria-label="Atualizar lista">
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Lista */}
      <div className="card mt-4 overflow-hidden">
        {loadError ? (
          <div className="p-10 text-center">
            <p className="text-sm text-rose-700">{loadError}</p>
            <button className="btn-secondary mt-4" onClick={load}>Tentar de novo</button>
          </div>
        ) : loading && items.length === 0 ? (
          <div className="space-y-px">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-center gap-4 p-5">
                <div className="h-10 w-10 animate-pulse rounded-full bg-slate-100" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-1/3 animate-pulse rounded bg-slate-100" />
                  <div className="h-3 w-1/4 animate-pulse rounded bg-slate-100" />
                </div>
              </div>
            ))}
          </div>
        ) : visible.length === 0 ? (
          <div className="px-6 py-8 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 text-brand-700">
              <UserPlus className="h-5 w-5" />
            </div>
            <h3 className="mt-4 font-display text-xl text-ink">
              {items.length === 0 ? 'Nenhum profissional ainda' : 'Nada encontrado'}
            </h3>
            <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
              {items.length === 0
                ? 'Crie a primeira conta e envie os dados de acesso para o profissional.'
                : 'Tente outro termo de busca ou mude o filtro.'}
            </p>
            {items.length === 0 && (
              <button className="btn-primary mt-6" onClick={() => setCreating(true)}>
                <Plus className="h-4 w-4" /> Novo profissional
              </button>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            <AnimatePresence initial={false}>
              {visible.map((p) => (
                <motion.li
                  key={p.id}
                  layout
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:px-4 sm:py-3"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-4">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold ${
                        p.active ? 'bg-brand-100 text-brand-800' : 'bg-slate-100 text-slate-400'
                      }`}
                    >
                      {initials(p.fullName || p.email)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`truncate font-medium ${p.active ? 'text-ink' : 'text-slate-400'}`}>
                          {p.displayName || p.fullName}
                        </span>
                        {!p.active && (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">
                            Desativado
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 break-words text-[13px] leading-snug text-slate-500">
                        {[p.profession, p.council, p.email].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-6 text-[13px] text-slate-500 sm:w-64 sm:justify-end">
                    <div>
                      <div className="tabular font-medium text-slate-800">{p.patientCount}</div>
                      <div>pacientes</div>
                    </div>
                    <div>
                      <div className="font-medium text-slate-800">{formatDate(p.lastSignIn)}</div>
                      <div>último acesso</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 sm:ml-2">
                    <button className="btn-ghost px-3 py-2" title="Editar dados" aria-label="Editar dados" onClick={() => setEditing(p)}>
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button className="btn-ghost px-3 py-2" title="Nova senha" aria-label="Definir nova senha" onClick={() => setResetting(p)}>
                      <KeyRound className="h-4 w-4" />
                    </button>
                    <button
                      className={`btn-ghost px-3 py-2 ${p.active ? 'hover:text-rose-700' : 'text-brand-700'}`}
                      title={p.active ? 'Desativar acesso' : 'Reativar acesso'}
                      aria-label={p.active ? 'Desativar acesso' : 'Reativar acesso'}
                      onClick={() => setToggling(p)}
                    >
                      <Power className="h-4 w-4" />
                    </button>
                  </div>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
      </div>

      <CreateProfessionalModal
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={(cred) => {
          setCreating(false);
          setCredentials(cred);
          void load();
        }}
      />

      <EditProfessionalModal
        professional={editing}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          onToast('Dados do profissional atualizados.');
          void load();
        }}
      />

      <ResetPasswordModal
        professional={resetting}
        onClose={() => setResetting(null)}
        onSaved={(cred) => {
          setResetting(null);
          setCredentials(cred);
        }}
      />

      <ToggleActiveModal
        professional={toggling}
        onClose={() => setToggling(null)}
        onSaved={(active) => {
          setToggling(null);
          onToast(active ? 'Acesso reativado.' : 'Acesso desativado.');
          void load();
        }}
      />

      {/* Dados de acesso para enviar ao profissional */}
      <Modal
        open={!!credentials}
        onClose={() => setCredentials(null)}
        size="md"
        icon={
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
            <Check className="h-5 w-5" />
          </div>
        }
        title="Pronto! Envie o acesso"
        description="Esta senha não fica salva em lugar nenhum. Copie agora e envie ao profissional."
      >
        {credentials && (
          <>
            <dl className="divide-y divide-slate-100 rounded-2xl bg-slate-50 ring-1 ring-slate-900/5">
              {[
                ['Profissional', credentials.name],
                ['E-mail', credentials.email],
                ['Senha', credentials.password],
              ].map(([k, v]) => (
                <div key={k} className="flex items-center justify-between gap-4 px-4 py-3">
                  <dt className="text-[13px] text-slate-500">{k}</dt>
                  <dd className={`truncate text-sm text-ink ${k === 'Senha' ? 'font-mono tracking-wider' : 'font-medium'}`}>{v}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <CopyButton text={credentials.password} label="Copiar senha" />
              <CopyButton text={accessMessage(credentials.name, credentials.email, credentials.password)} label="Copiar mensagem" />
              <button className="btn-primary" onClick={() => setCredentials(null)}>Concluir</button>
            </div>
          </>
        )}
      </Modal>
    </div>
  );
};

// ---------------------------------------------------------------------
// Janelas do painel
// ---------------------------------------------------------------------
const CreateProfessionalModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onCreated: (cred: { name: string; email: string; password: string }) => void;
}> = ({ open, onClose, onCreated }) => {
  const [info, setInfo] = useState<ProfessionalInfo>(EMPTY_INFO);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setInfo(EMPTY_INFO);
      setEmail('');
      setPassword(generateInitialPassword());
      setError(null);
    }
  }, [open]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!info.fullName.trim()) return setError('Informe o nome completo.');
    if (!genderFromName(info.displayName)) return setError('Selecione Homem ou Mulher.');
    if (!info.profession) return setError('Selecione a profissão.');
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Informe um e-mail válido.');
    if (password.length < 8) return setError('A senha precisa ter pelo menos 8 caracteres.');
    setSaving(true);
    setError(null);
    try {
      await createProfessional({ ...info, email: email.trim(), password });
      onCreated({ name: info.displayName.trim() || info.fullName.trim(), email: email.trim().toLowerCase(), password });
    } catch (err: any) {
      setError(err?.message || 'Não foi possível criar a conta.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      dismissible={!saving}
      title="Novo profissional"
      description="A conta já nasce ativa. Depois de criar, você recebe os dados de acesso para enviar."
    >
      <form onSubmit={submit} noValidate>
        <FormError>{error}</FormError>
        <ProfessionalFields value={info} onChange={setInfo} idPrefix="new" />
        <div className="mt-6 grid gap-4 border-t border-slate-100 pt-6 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="new-email">E-mail de acesso</label>
            <input id="new-email" type="email" className="field" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="profissional@exemplo.com" />
          </div>
          <div>
            <div className="flex items-baseline justify-between">
              <label className="label" htmlFor="new-pass">Senha</label>
              <button type="button" className="py-1.5 text-[13px] font-medium text-brand-700 hover:text-brand-900" onClick={() => setPassword(generateInitialPassword())}>
                Gerar outra
              </button>
            </div>
            <PasswordField id="new-pass" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
        </div>
        <div className="mt-8 flex justify-end gap-3">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>Cancelar</button>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Criar conta
          </button>
        </div>
      </form>
    </Modal>
  );
};

const EditProfessionalModal: React.FC<{
  professional: AdminProfessional | null;
  onClose: () => void;
  onSaved: () => void;
}> = ({ professional, onClose, onSaved }) => {
  const [info, setInfo] = useState<ProfessionalInfo>(EMPTY_INFO);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (professional) {
      setInfo({
        fullName: professional.fullName,
        displayName: professional.displayName,
        profession: professional.profession,
        council: professional.council,
        phone: professional.phone,
      });
      setError(null);
    }
  }, [professional]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!professional) return;
    if (!info.fullName.trim()) return setError('Informe o nome completo.');
    setSaving(true);
    setError(null);
    try {
      await updateProfessional(professional.id, info);
      onSaved();
    } catch (err: any) {
      setError(err?.message || 'Não foi possível salvar.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={!!professional}
      onClose={onClose}
      size="lg"
      dismissible={!saving}
      title="Editar profissional"
      description={professional?.email}
    >
      <form onSubmit={submit} noValidate>
        <FormError>{error}</FormError>
        <ProfessionalFields value={info} onChange={setInfo} idPrefix="edit" />
        <div className="mt-8 flex justify-end gap-3">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>Cancelar</button>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Salvar
          </button>
        </div>
      </form>
    </Modal>
  );
};

const ResetPasswordModal: React.FC<{
  professional: AdminProfessional | null;
  onClose: () => void;
  onSaved: (cred: { name: string; email: string; password: string }) => void;
}> = ({ professional, onClose, onSaved }) => {
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (professional) {
      setPassword(generateInitialPassword());
      setError(null);
    }
  }, [professional]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!professional) return;
    if (password.length < 8) return setError('Use pelo menos 8 caracteres.');
    setSaving(true);
    setError(null);
    try {
      await updateProfessional(professional.id, { password });
      onSaved({ name: professional.displayName || professional.fullName, email: professional.email, password });
    } catch (err: any) {
      setError(err?.message || 'Não foi possível trocar a senha.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={!!professional}
      onClose={onClose}
      dismissible={!saving}
      title="Definir nova senha"
      description={`A senha atual de ${professional?.displayName || professional?.fullName || ''} deixará de funcionar.`}
    >
      <form onSubmit={submit} noValidate>
        <FormError>{error}</FormError>
        <label className="label" htmlFor="reset-pass">Nova senha</label>
        <PasswordField id="reset-pass" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>Cancelar</button>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Trocar senha
          </button>
        </div>
      </form>
    </Modal>
  );
};

const ToggleActiveModal: React.FC<{
  professional: AdminProfessional | null;
  onClose: () => void;
  onSaved: (active: boolean) => void;
}> = ({ professional, onClose, onSaved }) => {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const willActivate = professional ? !professional.active : false;

  useEffect(() => setError(null), [professional]);

  const confirm = async () => {
    if (!professional) return;
    setSaving(true);
    setError(null);
    try {
      await updateProfessional(professional.id, { active: willActivate });
      onSaved(willActivate);
    } catch (err: any) {
      setError(err?.message || 'Não foi possível alterar o acesso.');
    } finally {
      setSaving(false);
    }
  };

  const name = professional?.displayName || professional?.fullName || '';
  return (
    <Modal
      open={!!professional}
      onClose={onClose}
      dismissible={!saving}
      icon={
        <div className={`flex h-11 w-11 items-center justify-center rounded-2xl ${willActivate ? 'bg-brand-50 text-brand-700' : 'bg-rose-50 text-rose-700'}`}>
          {willActivate ? <UserCheck className="h-5 w-5" /> : <UserX className="h-5 w-5" />}
        </div>
      }
      title={willActivate ? `Reativar ${name}?` : `Desativar ${name}?`}
      description={
        willActivate
          ? 'O profissional e os pacientes dele voltam a acessar a plataforma normalmente.'
          : 'O profissional não conseguirá mais entrar, e os pacientes dele também perdem o acesso ao portal. Nenhum dado é apagado: você pode reativar quando quiser.'
      }
    >
      <FormError>{error}</FormError>
      <div className="flex justify-end gap-3">
        <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>Cancelar</button>
        <button
          type="button"
          onClick={confirm}
          disabled={saving}
          className={willActivate ? 'btn-primary' : 'btn bg-rose-700 text-white hover:bg-rose-800'}
        >
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          {willActivate ? 'Reativar' : 'Desativar'}
        </button>
      </div>
    </Modal>
  );
};

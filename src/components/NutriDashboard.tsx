import React, { useState, useMemo } from 'react';
import { motion } from 'motion/react';
import {
  Calendar,
  ArrowRight,
  Users,
  ChevronDown,
  Calculator,
  Pin,
  ArrowUpDown,
  Trash2,
  Plus,
  MessageCircle,
  UtensilsCrossed,
  Search,
  ChevronRight,
} from 'lucide-react';
import { Appointment, ReportRecord, ChatMessage } from '../types';
import { calculateIMC, localDateISO } from '../lib/utils';
import { PatientFullReportModal } from './PatientFullReportModal';
import { HistoryDropdown } from './HistoryDropdown';
import { CustomDatePicker } from './CustomDatePicker';
import { ConfirmModal } from './ConfirmModal';
import { togglePinnedPatientCode, dataStore } from '../services/storage';
import { usePinnedPatientCodes, useRecipes, useAuth } from '../hooks/useData';
import { getCategoryStyle } from '../lib/agendaCategories';

const EASE = [0.22, 1, 0.36, 1] as const;

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Bom dia';
  if (h < 18) return 'Boa tarde';
  return 'Boa noite';
}

export interface NutriDashboardProps {
  reports: ReportRecord[];
  agenda: Appointment[];
  messages?: ChatMessage[];
  unreadCount?: number;
  onNewConsultation: () => void;
  onViewPatients: () => void;
  onViewAgenda: () => void;
  onViewKitchen: () => void;
  onViewChat: () => void;
  onViewCalculator?: () => void;
  onSelectReport: (report: ReportRecord) => void;
  onDeleteReport?: (reportId: string) => void | Promise<void>;
  onExportBackup?: () => void;
  onImportBackup?: () => void;
  onNavigateToChat?: (patientCode: string) => void;
}

interface DashboardPatientGroup {
  code: string;
  name: string;
  lastDate: string;
  latestReport: ReportRecord;
  history: ReportRecord[];
}

export const NutriDashboard: React.FC<NutriDashboardProps> = ({
  reports,
  agenda,
  messages = [],
  unreadCount,
  onNewConsultation,
  onViewPatients,
  onViewAgenda,
  onViewKitchen,
  onViewChat,
  onViewCalculator,
  onSelectReport,
  onDeleteReport,
  onExportBackup,
  onImportBackup,
  onNavigateToChat,
}) => {
  const { recipes } = useRecipes();
  const auth = useAuth();
  const [search, setSearch] = useState('');
  const [selectedModalReport, setSelectedModalReport] = useState<ReportRecord | null>(null);
  const [selectedReportIdByPatient, setSelectedReportIdByPatient] = useState<Record<string, string>>({});
  const [reportToDelete, setReportToDelete] = useState<string | null>(null);

  // Pinned patients & Sorting for Prontuários widget (Real-time cloud sync across devices)
  const pinnedCodes = usePinnedPatientCodes();
  const [sortOption, setSortOption] = useState<'recent' | 'alpha' | 'oldest' | 'priority'>('recent');
  const [isSortOpen, setIsSortOpen] = useState(false);

  const togglePin = async (code: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await togglePinnedPatientCode(code);
  };

  const SORT_OPTIONS: { id: 'recent' | 'alpha' | 'oldest' | 'priority'; label: string }[] = [
    { id: 'recent', label: 'Mais recentes' },
    { id: 'alpha', label: 'Nome (A–Z)' },
    { id: 'oldest', label: 'Mais antigos' },
    { id: 'priority', label: 'Mensagens não lidas' },
  ];

  // Date filter for Dashboard Agenda Integrada widget
  const todayStr = localDateISO();
  const [agendaFilterDate, setAgendaFilterDate] = useState(todayStr);

  // Group unique patients
  const uniquePatients = useMemo<DashboardPatientGroup[]>(() => {
    const byCode = new Map<string, ReportRecord[]>();
    reports.forEach((r) => {
      const code = r.patientCode.toUpperCase();
      byCode.set(code, [...(byCode.get(code) || []), r]);
    });
    return [...byCode.entries()].map(([code, list]) => {
      // Da consulta mais recente para a mais antiga
      const history = list.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      const latest = history[0];
      return { code, name: latest.formData.nome || code, lastDate: latest.date, latestReport: latest, history };
    });
  }, [reports]);

  const sortedPatients = useMemo(() => {
    const list = [...uniquePatients];
    list.sort((a, b) => {
      const isPinnedA = pinnedCodes.includes(a.code.toUpperCase());
      const isPinnedB = pinnedCodes.includes(b.code.toUpperCase());

      // Pinned items ALWAYS stay at the very top!
      if (isPinnedA && !isPinnedB) return -1;
      if (!isPinnedA && isPinnedB) return 1;

      if (sortOption === 'alpha') {
        return a.name.localeCompare(b.name, 'pt-BR');
      }
      if (sortOption === 'oldest') {
        return new Date(a.lastDate).getTime() - new Date(b.lastDate).getTime();
      }
      if (sortOption === 'priority') {
        const unreadA = messages.filter(
          (m) => m.patientCode.toUpperCase() === a.code.toUpperCase() && m.sender === 'patient' && !m.read
        ).length;
        const unreadB = messages.filter(
          (m) => m.patientCode.toUpperCase() === b.code.toUpperCase() && m.sender === 'patient' && !m.read
        ).length;
        if (unreadA !== unreadB) return unreadB - unreadA;
        return new Date(b.lastDate).getTime() - new Date(a.lastDate).getTime();
      }
      // 'recent'
      return new Date(b.lastDate).getTime() - new Date(a.lastDate).getTime();
    });
    return list;
  }, [uniquePatients, pinnedCodes, sortOption, messages]);

  // Filter appointments for selected widget date
  const filteredAppointments = agenda
    .filter((a) => a.date === agendaFilterDate)
    .sort((a, b) => a.time.localeCompare(b.time));

  // Active unread messages (strictly unread and unanswered)
  const pendingMessages =
    unreadCount !== undefined
      ? unreadCount
      : messages.filter((m) => {
          if (m.sender !== 'patient') return false;
          if (m.read === true) return false;
          const hasNutriReply = messages.some(
            (reply) =>
              reply.patientCode.toUpperCase() === m.patientCode.toUpperCase() &&
              reply.sender === 'nutri' &&
              new Date(reply.timestamp).getTime() >= new Date(m.timestamp).getTime()
          );
          return !hasNutriReply;
        }).length;

  const visiblePatients = search.trim()
    ? sortedPatients.filter((p) =>
        `${p.name} ${p.code}`.toLowerCase().includes(search.trim().toLowerCase())
      )
    : sortedPatients;
  const todayCount = agenda.filter((a) => a.date === todayStr).length;
  const firstName = (auth.professional?.displayName || auth.professional?.fullName || '').trim();
  const dateLabel = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });

  const STATS = [
    { label: 'Pacientes', value: uniquePatients.length, hint: `${reports.length} ${reports.length === 1 ? 'consulta registrada' : 'consultas registradas'}`, icon: Users, onClick: onViewPatients },
    { label: 'Hoje na agenda', value: todayCount, hint: todayCount === 1 ? 'compromisso' : 'compromissos', icon: Calendar, onClick: onViewAgenda },
    { label: 'Mensagens', value: pendingMessages, hint: 'aguardando resposta', icon: MessageCircle, onClick: onViewChat, highlight: pendingMessages > 0 },
    { label: 'Receitas salvas', value: recipes.length, hint: 'no seu acervo', icon: UtensilsCrossed, onClick: onViewKitchen },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 pt-3 sm:px-6 sm:pt-5">
      {/* Saudação */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: EASE }}>
          <p className="text-[13px] text-slate-500 first-letter:uppercase">{dateLabel}</p>
          <h1 className="font-display text-[23px] leading-tight text-ink sm:text-[28px]">
            {greeting()}
            {firstName ? <>, <span className="text-brand-700">{firstName}</span></> : null}
          </h1>
        </motion.div>
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.08, ease: EASE }}
          className="flex shrink-0 flex-wrap gap-2 sm:flex-nowrap"
        >
          <button onClick={onViewCalculator} className="btn-secondary">
            <Calculator className="h-4 w-4" /> Calculadora
          </button>
          <button onClick={onNewConsultation} className="btn-primary">
            <Plus className="h-4 w-4" /> Nova consulta
          </button>
        </motion.div>
      </header>

      {/* Números do consultório */}
      <section className="mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {STATS.map((st, i) => (
          <motion.button
            key={st.label}
            onClick={st.onClick}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1 + i * 0.05, ease: EASE }}
            whileHover={{ y: -2 }}
            className="card group relative flex flex-col items-stretch justify-start px-3.5 py-2.5 text-left transition-shadow sm:px-4 sm:py-3 hover:shadow-md"
          >
            <div className="flex items-center justify-between">
              <span className="text-[13px] text-slate-500">{st.label}</span>
              <st.icon className={`h-4 w-4 ${st.highlight ? 'text-copper-600' : 'text-slate-300 group-hover:text-brand-600'} transition-colors`} />
            </div>
            <div className={`tabular font-display mt-1 text-[24px] leading-none ${st.highlight ? 'text-copper-700' : 'text-ink'}`}>
              {st.value}
            </div>
            <div className="mt-1 text-[12px] text-slate-500">{st.hint}</div>
          </motion.button>
        ))}
      </section>

      <section className="mt-3 grid grid-cols-1 items-start gap-3 xl:grid-cols-12">
        {/* Pacientes */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.2, ease: EASE }}
          className="card min-w-0 xl:col-span-8"
        >
          <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-baseline gap-2">
              <h2 className="text-[17px] font-semibold tracking-tight text-ink">Pacientes</h2>
              <span className="tabular text-[13px] text-slate-400">{uniquePatients.length}</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative flex-1 sm:w-56 sm:flex-none">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar paciente"
                  className="field py-2 pl-9 text-[13px]"
                />
              </div>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setIsSortOpen(!isSortOpen)}
                  className="btn-secondary px-3 py-2 text-[13px]"
                  title="Ordenar"
                >
                  <ArrowUpDown className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{SORT_OPTIONS.find((o) => o.id === sortOption)?.label}</span>
                  <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                </button>
                {isSortOpen && (
                  <>
                    <div className="fixed inset-0 z-30" onClick={() => setIsSortOpen(false)} />
                    <motion.div
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="absolute right-0 top-full z-40 mt-2 w-56 rounded-2xl bg-white p-1.5 shadow-xl ring-1 ring-slate-900/5"
                    >
                      {SORT_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setSortOption(opt.id);
                            setIsSortOpen(false);
                          }}
                          className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[13px] transition ${
                            sortOption === opt.id ? 'bg-brand-50 text-brand-800' : 'text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {opt.label}
                          {sortOption === opt.id && <span className="h-1.5 w-1.5 rounded-full bg-brand-600" />}
                        </button>
                      ))}
                    </motion.div>
                  </>
                )}
              </div>
            </div>
          </div>

          {sortedPatients.length === 0 ? (
            <div className="px-6 py-8 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 text-brand-700">
                <Users className="h-5 w-5" />
              </div>
              <h3 className="font-display mt-4 text-xl text-ink">Seu primeiro paciente começa aqui</h3>
              <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
                Registre uma consulta para criar o prontuário e o acesso do paciente ao portal.
              </p>
              <button onClick={onNewConsultation} className="btn-primary mt-6">
                <Plus className="h-4 w-4" /> Nova consulta
              </button>
            </div>
          ) : visiblePatients.length === 0 ? (
            <p className="px-6 py-12 text-center text-sm text-slate-500">Nenhum paciente encontrado para “{search}”.</p>
          ) : (
            <ul className="divide-y divide-slate-100 xl:max-h-[480px] xl:overflow-y-auto">
              {visiblePatients.map((patient) => {
                const selectedId = selectedReportIdByPatient[patient.code];
                const activeReport = patient.history.find((r) => r.id === selectedId) || patient.latestReport;
                const imc = calculateIMC(activeReport.formData.peso, activeReport.formData.altura);
                const isPinned = pinnedCodes.includes(patient.code.toUpperCase());
                const unread = messages.filter(
                  (m) => m.patientCode.toUpperCase() === patient.code.toUpperCase() && m.sender === 'patient' && !m.read
                ).length;

                return (
                  <li key={patient.code} className="group flex flex-col gap-1 px-4 py-2.5 transition-colors hover:bg-slate-50/70 sm:flex-row sm:items-center">
                    <button className="flex min-w-0 flex-1 items-center gap-3.5 text-left" onClick={() => setSelectedModalReport(activeReport)}>
                      <div className="relative">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-100 text-[14px] font-semibold text-brand-800">
                          {patient.name.trim().charAt(0).toUpperCase() || '?'}
                        </div>
                        {unread > 0 && (
                          <span className="tabular absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-copper-600 px-1 text-[11px] font-semibold text-white ring-2 ring-white">
                            {unread}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="break-words font-medium text-ink group-hover:text-brand-800">{patient.name}</span>
                          {isPinned && <Pin className="h-3 w-3 shrink-0 rotate-45 fill-copper-500 text-copper-500" />}
                        </div>
                        <div className="mt-0.5 text-[12.5px] leading-snug text-slate-500">
                          <span className="font-mono">{patient.code}</span>
                          {activeReport.formData.peso ? ` · ${activeReport.formData.peso} kg` : ''}
                          {imc.value && imc.value !== '0.0' ? ` · IMC ${String(imc.value).replace('.', ',')}` : ''}
                          {activeReport.formData.objetivo ? ` · ${activeReport.formData.objetivo}` : ''}
                        </div>
                      </div>
                    </button>

                    <div className="flex flex-wrap items-center justify-end gap-1 pl-[54px] sm:shrink-0 sm:pl-0">
                      {patient.history.length > 1 ? (
                        <HistoryDropdown
                          history={patient.history}
                          selectedReportId={activeReport.id}
                          onSelect={(selected) =>
                            setSelectedReportIdByPatient((prev) => ({ ...prev, [patient.code]: selected.id }))
                          }
                        />
                      ) : (
                        <span className="tabular mr-2 hidden text-[12.5px] text-slate-400 md:inline">
                          {new Date(patient.lastDate).toLocaleDateString('pt-BR')}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={(e) => togglePin(patient.code, e)}
                        className={`rounded-full p-2 transition ${isPinned ? 'text-copper-600 hover:bg-copper-50' : 'text-slate-300 hover:bg-slate-100 hover:text-slate-600'}`}
                        title={isPinned ? 'Desafixar' : 'Fixar no topo'}
                        aria-label={isPinned ? 'Desafixar paciente' : 'Fixar paciente no topo'}
                      >
                        <Pin className={`h-4 w-4 ${isPinned ? 'rotate-45 fill-current' : ''}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setReportToDelete(activeReport.id)}
                        className="rounded-full p-2 text-slate-300 transition hover:bg-rose-50 hover:text-rose-600"
                        title="Excluir esta consulta"
                        aria-label="Excluir esta consulta"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => onSelectReport(activeReport)}
                        className="btn-secondary ml-1 px-3.5 py-2 text-[13px]"
                      >
                        Abrir <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {sortedPatients.length > 0 && (
            <button
              onClick={onViewPatients}
              className="flex w-full items-center justify-center gap-1.5 border-t border-slate-100 py-2.5 text-[13px] font-medium text-brand-700 transition hover:bg-slate-50"
            >
              Ver evolução de todos os pacientes <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </motion.div>

        {/* Agenda do dia */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.28, ease: EASE }}
          className="card min-w-0 p-4 xl:col-span-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[17px] font-semibold tracking-tight text-ink">Agenda</h2>
            <CustomDatePicker value={agendaFilterDate} onChange={setAgendaFilterDate} accentColor="purple" placeholder="Data" />
          </div>
          <p className="mt-1 text-[13px] text-slate-500">
            {agendaFilterDate === todayStr
              ? 'Hoje'
              : new Date(agendaFilterDate + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' })}
            {' · '}
            {filteredAppointments.length} {filteredAppointments.length === 1 ? 'compromisso' : 'compromissos'}
          </p>

          <div className="mt-5 space-y-1">
            {filteredAppointments.length === 0 ? (
              <div className="rounded-2xl bg-slate-50 px-4 py-8 text-center">
                <p className="text-sm text-slate-500">Nada marcado para este dia.</p>
              </div>
            ) : (
              filteredAppointments.slice(0, 5).map((app) => {
                const cat = getCategoryStyle(app.type);
                return (
                  <button
                    key={app.id}
                    onClick={onViewAgenda}
                    className="flex w-full items-start gap-3 rounded-xl px-2 py-2.5 text-left transition hover:bg-slate-50"
                  >
                    <span className="tabular w-11 shrink-0 pt-0.5 text-[13px] font-medium text-ink">{app.time}</span>
                    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${cat.dotClass}`} />
                    <span className="min-w-0">
                      <span className="block truncate text-[14px] text-ink">{app.title}</span>
                      <span className="block truncate text-[12px] text-slate-500">{app.type}</span>
                    </span>
                  </button>
                );
              })
            )}
          </div>

          <button onClick={onViewAgenda} className="btn-secondary mt-5 w-full text-[13px]">
            Abrir agenda
          </button>
        </motion.div>
      </section>

      {/* Visualizador de Prontuário em Tela Cheia / Modal Amplo */}
      {selectedModalReport && (
        <PatientFullReportModal
          report={selectedModalReport}
          isOpen={Boolean(selectedModalReport)}
          onClose={() => setSelectedModalReport(null)}
          onNavigateToChat={onNavigateToChat}
        />
      )}

      {/* Modal de Confirmação Segura para Exclusão de Prontuário */}
      <ConfirmModal
        isOpen={!!reportToDelete}
        title="Excluir consulta"
        message="O registro desta consulta (e as fotos dela) será apagado. Essa ação não pode ser desfeita."
        confirmText="Excluir"
        cancelText="Cancelar"
        isDestructive={true}
        icon="trash"
        onConfirm={async () => {
          if (reportToDelete) {
            if (onDeleteReport) {
              await onDeleteReport(reportToDelete);
            } else {
              await dataStore.deleteReport(reportToDelete);
            }
            setReportToDelete(null);
          }
        }}
        onClose={() => setReportToDelete(null)}
      />
    </div>
  );
};


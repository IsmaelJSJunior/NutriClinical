import React, { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Users,
  Search,
  Activity,
  FileText,
  Trash2,
  FilePlus,
  TrendingDown,
  TrendingUp,
  Scale,
  Ruler,
  ChevronDown,
  Copy,
  Check,
  KeyRound,
  MessageSquare,
  ArrowUpDown,
  Droplets,
  Percent,
  Camera,
  Calendar,
  Pin,
  Eye,
  X,
  Lightbulb,
} from 'lucide-react';
import { ReportRecord, ChatMessage, PatientPhoto } from '../types';
import { SimpleLineChart } from './SimpleLineChart';
import { displayHeightCm, calculateIMC, formatDateBR, parseNum } from '../lib/utils';
import { withReliableBodyFat } from '../lib/bodyComposition';
import { HistoryDropdown } from './HistoryDropdown';
import { CustomSelect, SelectOption } from './CustomSelect';
import { togglePinnedPatientCode } from '../services/storage';
import { usePatients, usePinnedPatientCodes, useSyncStatus } from '../hooks/useData';
import { ConfirmModal } from './ConfirmModal';
import { passwordLabel, getRememberedPatientPassword, useRememberedPasswordsVersion } from '../lib/sessionSecrets';
import { PatientPasswordButton } from './PatientPasswordButton';

interface PatientsListViewProps {
  reports: ReportRecord[];
  messages?: ChatMessage[];
  onSelectReport: (report: ReportRecord) => void;
  onNewConsultationForPatient: (patientCode: string) => void;
  onOpenChat?: (patientCode: string, patientName?: string) => void;
  onDeleteReport: (reportId: string) => void;
  onDeletePatient: (patientCode: string) => Promise<void>;
  onBack: () => void;
}

const SORT_OPTIONS: SelectOption[] = [
  { value: 'unread', label: 'Mensagens / Prioridade' },
  { value: 'alpha', label: 'Alfabética (A-Z)' },
  { value: 'last_visit', label: 'Última Consulta' },
  { value: 'registration', label: 'Data de Cadastro' },
];

/** Mesmo tamanho para todos os botões de ação do paciente. */
const ACTION_BUTTON =
  'flex h-11 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border px-2 text-[13px] font-bold transition cursor-pointer active:scale-95';

export const PatientsListView: React.FC<PatientsListViewProps> = ({
  reports,
  messages = [],
  onSelectReport,
  onNewConsultationForPatient,
  onOpenChat,
  onDeleteReport,
  onDeletePatient,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedCode, setExpandedCode] = useState<string | null>(null);
  const [reportToDelete, setReportToDelete] = useState<string | null>(null);
  const [patientToDelete, setPatientToDelete] = useState<{ code: string; name: string } | null>(null);
  const allPatients = usePatients();
  const { status } = useSyncStatus();
  const [sortBy, setSortBy] = useState<string>('unread');
  const [selectedConsultationMap, setSelectedConsultationMap] = useState<Record<string, string>>({});
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  useRememberedPasswordsVersion(); // atualiza a tela quando uma nova senha é definida
  const [selectedPhotoPreview, setSelectedPhotoPreview] = useState<PatientPhoto | null>(null);

  // Prontuários Fixados sincronizados em tempo real entre dispositivos
  const pinnedCodes = usePinnedPatientCodes();
  const togglePin = async (code: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await togglePinnedPatientCode(code);
  };

  // Compute unread count for a given patient
  const getUnreadForPatient = (code: string) => {
    if (!messages || messages.length === 0) return 0;
    const upperCode = code.toUpperCase();
    return messages.filter((m) => {
      if (m.patientCode.toUpperCase() !== upperCode) return false;
      if (m.sender !== 'patient') return false;
      if (m.read === true) return false;
      const hasNutriReply = messages.some(
        (reply) =>
          reply.patientCode.toUpperCase() === upperCode &&
          reply.sender === 'nutri' &&
          new Date(reply.timestamp).getTime() >= new Date(m.timestamp).getTime()
      );
      return !hasNutriReply;
    }).length;
  };

  // Group reports by patientCode
  const groupedPatients = useMemo(() => {
    const map = new Map<string, ReportRecord[]>();
    reports.forEach((r) => {
      const code = r.patientCode.toUpperCase();
      if (!map.has(code)) map.set(code, []);
      map.get(code)!.push(r);
    });

    // Sort reports chronologically inside each group
    map.forEach((list) => {
      list.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    });

    return map;
  }, [reports]);

  // Unique patient summaries
  const patientSummaries = useMemo(() => {
    const list: {
      code: string;
      name: string;
      consultationCount: number;
      firstDate: string;
      lastDate: string;
      initialWeight: number;
      latestWeight: number;
      initialIMC: string;
      latestIMC: string;
      unreadCount: number;
      latestReport: ReportRecord;
      history: ReportRecord[];
    }[] = [];

    groupedPatients.forEach((history, code) => {
      const first = history[0];
      const latest = history[history.length - 1];
      const firstWeight = parseNum(first.formData.peso) || 0;
      const latestWeight = parseNum(latest.formData.peso) || 0;
      const unread = getUnreadForPatient(code);

      list.push({
        code,
        name: latest.formData.nome,
        consultationCount: history.length,
        firstDate: first.date,
        lastDate: latest.date,
        initialWeight: firstWeight,
        latestWeight: latestWeight,
        initialIMC: calculateIMC(first.formData.peso, first.formData.altura).value,
        latestIMC: calculateIMC(latest.formData.peso, latest.formData.altura).value,
        unreadCount: unread,
        latestReport: latest,
        history,
      });
    });

    // Smart Sorting (Prontuários fixados sempre priorizados no topo)
    list.sort((a, b) => {
      const isPinnedA = pinnedCodes.includes(a.code.toUpperCase());
      const isPinnedB = pinnedCodes.includes(b.code.toUpperCase());
      if (isPinnedA && !isPinnedB) return -1;
      if (!isPinnedA && isPinnedB) return 1;

      if (sortBy === 'unread') {
        if (a.unreadCount !== b.unreadCount) {
          return b.unreadCount - a.unreadCount;
        }
        return new Date(b.lastDate).getTime() - new Date(a.lastDate).getTime();
      }
      if (sortBy === 'alpha') {
        return a.name.localeCompare(b.name, 'pt-BR');
      }
      if (sortBy === 'registration') {
        return new Date(b.firstDate).getTime() - new Date(a.firstDate).getTime();
      }
      // 'last_visit'
      return new Date(b.lastDate).getTime() - new Date(a.lastDate).getTime();
    });

    return list;
  }, [groupedPatients, messages, sortBy, pinnedCodes]);

  const handleCopyCredentials = (code: string, name?: string) => {
    const text = `NutriClinical - Credenciais de Acesso do Paciente:\nPaciente: ${name || ''}\nCódigo: ${code}\nSenha: ${passwordLabel(code)}\nAcesse o portal e acompanhe sua evolução!`;
    navigator.clipboard.writeText(text);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  // Filtered by search
  const filteredSummaries = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return patientSummaries;
    return patientSummaries.filter((p) => {
      const nameMatch = p.name ? p.name.toLowerCase().includes(term) : false;
      const codeMatch = p.code ? p.code.toLowerCase().includes(term) : false;
      return nameMatch || codeMatch;
    });
  }, [patientSummaries, searchTerm]);

  // Cadastros sem nenhuma consulta: antes sumiam da tela, mas continuavam no banco.
  // Só depois que tudo carregou, para não listar por engano quem tem consulta.
  const emptyPatients = useMemo(() => {
    if (status !== 'synced') return [];
    const term = searchTerm.trim().toLowerCase();
    return allPatients.filter(
      (p) =>
        !groupedPatients.has(p.code.toUpperCase()) &&
        (!term || p.nome.toLowerCase().includes(term) || p.code.toLowerCase().includes(term))
    );
  }, [allPatients, groupedPatients, searchTerm, status]);

  const isLastReport = useMemo(() => {
    const report = reports.find((r) => r.id === reportToDelete);
    return !!report && groupedPatients.get(report.patientCode.toUpperCase())?.length === 1;
  }, [reportToDelete, reports, groupedPatients]);

  // Helper for 9 skinfolds sum
  const getSomaDobras = (formData: any) => {
    const keys = [
      'dobraTriceps',
      'dobraSubescapular',
      'dobraAxilarMedia',
      'dobraPeitoral',
      'dobraSuprailiaca',
      'dobraAbdominal',
      'dobraCoxa',
      'dobraPanturrilha',
      'dobraBiceps',
    ];
    let sum = 0;
    let count = 0;
    keys.forEach((k) => {
      const val = parseNum(formData[k]);
      if (!isNaN(val) && val > 0) {
        sum += val;
        count++;
      }
    });
    return { sum, count };
  };

  // Helper for water recommendation
  const getWaterGoalMl = (pesoStr?: string, aguaStr?: string) => {
    const p = parseNum(pesoStr || '');
    if (!isNaN(p) && p > 0) return Math.round(p * 40);
    const a = parseNum(aguaStr || '');
    if (!isNaN(a) && a > 0) return Math.round(a * 1000);
    return null;
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-3 sm:pt-5 pb-6 space-y-3">
      {/* Top Subheader - Compact & Aligned Top-Right */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2.5 pb-2">
        <div className="flex items-center gap-2.5 sm:gap-3">
          <div className="hidden">
            <Users className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
          </div>
          <div>
            <h1 className="font-display text-[22px] leading-tight text-ink sm:text-[26px]">Pacientes</h1>
            <p className="mt-0.5 text-[13.5px] text-slate-500">
              Evolução, histórico de consultas e mensagens
            </p>
          </div>
        </div>

        {/* Right Actions: Search + CustomSelect Equalized & Side by Side */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full md:w-auto">
          <div className="relative flex-1 sm:w-60 min-w-0">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por nome ou código..."
              className="w-full h-9 sm:h-10 pl-8 pr-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500 transition shadow-2xs"
            />
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5 sm:top-3" />
          </div>

          <CustomSelect
            value={sortBy}
            onChange={(val) => setSortBy(val)}
            options={SORT_OPTIONS}
            className="w-full sm:w-60 shrink-0"
            buttonClassName="h-9 sm:h-10 px-2.5 sm:px-3 text-xs bg-slate-50 hover:bg-slate-100/80 border border-slate-200 rounded-xl text-slate-800 font-semibold"
            icon={<ArrowUpDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />}
          />
        </div>
      </div>

      {/* Accordion Patient List */}
      <div className="space-y-3">
        {filteredSummaries.length === 0 ? (
          <div className="p-7 text-center bg-white/95 rounded-3xl border border-slate-200 text-slate-500 text-xs shadow-xs">
            <Users className="w-10 h-10 text-slate-300 mx-auto mb-2" />
            <p className="font-bold text-slate-700 text-sm">Nenhum paciente encontrado</p>
            <p className="text-slate-400 mt-1">Tente buscar com outros termos ou altere o filtro de ordenação.</p>
          </div>
        ) : (
          filteredSummaries.map((p) => {
            const isExpanded = expandedCode === p.code;
            const weightDiff = p.latestWeight - p.initialWeight;
            const isDecreasing = weightDiff < 0;
            const isPinned = pinnedCodes.includes(p.code.toUpperCase());

            // Determine active consultation for this patient
            const selectedReportId = selectedConsultationMap[p.code];
            const activeReport =
              p.history.find((r) => r.id === selectedReportId) || p.latestReport;
            const activeFormData = withReliableBodyFat(activeReport.formData);

            // Chart data for this patient's history
            const chartData = p.history.map((r) => ({
              date: r.date,
              peso: r.formData.peso,
              imc: calculateIMC(r.formData.peso, r.formData.altura).numericValue,
              abdomen: r.formData.abdomen,
              cintura: r.formData.cintura,
              braco: r.formData.bracoDireitoRelaxado || r.formData.braco,
              quadril: r.formData.quadril,
              coxa: r.formData.coxaDireita || r.formData.coxa,
              panturrilha: r.formData.panturrilhaDireita || r.formData.panturrilha,
            }));

            const imcObj = calculateIMC(activeFormData.peso, activeFormData.altura);
            const { sum: somaDobras } = getSomaDobras(activeFormData);
            const waterGoalMl = getWaterGoalMl(activeFormData.peso, activeFormData.agua);
            const patientPhotos = activeFormData.fotos || [];
            // Agrega todas as fotos de todas as consultas deste paciente (para histórico visual unificado)
            const allPatientPhotos = Array.from(
              new Map<string, PatientPhoto>(
                p.history
                  .flatMap((r) => r.formData.fotos || [])
                  .map((photo): [string, PatientPhoto] => [photo.id || photo.dataUrl || '', photo])
              ).values()
            );
            const photosToDisplay = patientPhotos.length > 0 ? patientPhotos : allPatientPhotos;

            return (
              <div
                key={p.code}
                className={`bg-white rounded-2xl sm:rounded-3xl border transition-all duration-200 overflow-hidden ${
                  isExpanded
                    ? 'border-sky-300 shadow-md ring-2 ring-sky-400/20'
                    : 'border-slate-200/90 hover:border-sky-200 hover:shadow-xs'
                }`}
              >
                {/* Collapsed Header (Clickable Trigger) */}
                <div
                  onClick={() => setExpandedCode(isExpanded ? null : p.code)}
                  className="p-3 sm:p-4 cursor-pointer select-none transition flex flex-col md:flex-row md:items-center md:justify-between gap-3 bg-white"
                >
                  {/* Left: Avatar + Name + Badges */}
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-sky-600 text-white font-semibold text-sm flex items-center justify-center shadow-xs shrink-0">
                      {p.name.charAt(0)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-semibold text-slate-900 text-sm sm:text-base tracking-tight break-words">
                          {p.name}
                        </h3>
                        {isPinned && (
                          <span className="bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-bold px-1.5 py-0.2 rounded-md flex items-center gap-0.5 shadow-2xs">
                            <Pin className="w-2.5 h-2.5 fill-amber-700 rotate-45" />
                            Fixado
                          </span>
                        )}
                        {p.unreadCount > 0 && (
                          <span className="bg-rose-500 text-white text-[11px] font-semibold px-1.5 py-0.2 rounded-full animate-pulse flex items-center gap-0.5 shadow-2xs">
                            <MessageSquare className="w-2.5 h-2.5" />
                            {p.unreadCount} nova{p.unreadCount > 1 ? 's' : ''}
                          </span>
                        )}
                        {allPatientPhotos.length > 0 && (
                          <span className="bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-bold px-1.5 py-0.2 rounded-md flex items-center gap-1 shadow-2xs">
                            <Camera className="w-2.5 h-2.5 text-rose-600" />
                            {allPatientPhotos.length} foto{allPatientPhotos.length > 1 ? 's' : ''}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5 flex-wrap text-xs">
                        <span className="text-[11px] font-mono font-bold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded">
                          {p.code}
                        </span>
                        {getRememberedPatientPassword(p.code) && (
                          <span className="text-[11px] font-mono font-bold text-indigo-700 bg-indigo-50 border border-indigo-100 px-1.5 py-0.5 rounded flex items-center gap-1">
                            <KeyRound className="w-2.5 h-2.5" />
                            {getRememberedPatientPassword(p.code)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Center/Right: Stats + Quick Action Buttons + Expand Indicator */}
                  <div className="flex items-center justify-between md:justify-end gap-3 sm:gap-4 shrink-0 flex-wrap">
                    {/* Weight and Consultations Stat */}
                    <div className="flex items-center gap-2.5 text-xs">
                      <div className="text-left md:text-right">
                        <span className="text-[11px] font-bold text-slate-400 block leading-tight">
                          {p.consultationCount} {p.consultationCount === 1 ? 'consulta' : 'consultas'}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-slate-800">{p.latestWeight} kg</span>
                          {p.consultationCount > 1 && (
                            <span
                              className={`flex items-center text-[11px] font-semibold px-1.5 py-0.2 rounded-md ${
                                isDecreasing
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {isDecreasing ? (
                                <TrendingDown className="w-3 h-3 mr-0.5" />
                              ) : (
                                <TrendingUp className="w-3 h-3 mr-0.5" />
                              )}
                              {Math.abs(weightDiff).toFixed(1)} kg
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Quick Action Buttons */}
                    <div className="flex items-center gap-1.5">
                      {/* Botão de Fixar / Desafixar no Topo com Sincronização em Tempo Real */}
                      <button
                        type="button"
                        onClick={(e) => togglePin(p.code, e)}
                        className={`p-2.5 rounded-xl border transition-all cursor-pointer active:scale-90 ${
                          isPinned
                            ? 'bg-amber-100 text-amber-700 border-amber-300 shadow-2xs'
                            : 'bg-slate-50 text-slate-400 hover:text-amber-600 hover:bg-amber-50 border-slate-200'
                        }`}
                        title={
                          isPinned
                            ? 'Prontuário fixado no topo (clique para desafixar)'
                            : 'Fixar prontuário no topo (sincronizado em nuvem)'
                        }
                      >
                        <Pin className={`w-3.5 h-3.5 ${isPinned ? 'fill-amber-600 rotate-45' : ''}`} />
                      </button>

                      {onOpenChat && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenChat(p.code, p.name);
                          }}
                          className={`px-3 py-2 rounded-xl border text-xs font-bold transition flex items-center gap-1 cursor-pointer active:scale-95 ${
                            p.unreadCount > 0
                              ? 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100 shadow-2xs'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-sky-50 hover:text-sky-700 hover:border-sky-200'
                          }`}
                          title="Abrir Chat com o Paciente"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Chat</span>
                          {p.unreadCount > 0 && (
                            <span className="bg-rose-500 text-white text-[12px] px-1 rounded-full font-semibold">
                              {p.unreadCount}
                            </span>
                          )}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectReport(p.latestReport);
                        }}
                        className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-sky-50 hover:text-sky-700 hover:border-sky-200 text-xs font-bold transition flex items-center gap-1 cursor-pointer active:scale-95"
                        title="Abrir Prontuário"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Ficha</span>
                      </button>

                      {/* Expand/Collapse Chevron Indicator */}
                      <div
                        className={`w-8 h-8 rounded-xl flex items-center justify-center transition-transform duration-300 ${
                          isExpanded ? 'rotate-180 bg-sky-100 text-sky-700' : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        <ChevronDown className="w-4 h-4" />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Expanded Accordion Body (Rendered In-Place) */}
                {isExpanded && (
                  <div className="p-4 sm:p-6 border-t border-sky-100/90 bg-slate-50/50 space-y-3 animate-in fade-in slide-in-from-top-2 duration-300">
                    {/* Top Credentials & Direct Actions Bar */}
                    <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-xs flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
                      <div className="flex items-center gap-2 flex-wrap">
                        {/* Credential Tag with Copy */}
                        <div className="inline-flex items-center gap-2 bg-slate-50 border border-slate-200/80 px-3 py-1.5 rounded-xl text-xs font-mono">
                          <span className="text-slate-500">Código: <strong className="text-sky-700 font-bold">{p.code}</strong></span>
                          <span className="text-slate-300">|</span>
                          <span className="text-slate-500">Senha: <strong className="text-indigo-700 font-bold">{passwordLabel(p.code)}</strong></span>
                          <button
                            type="button"
                            onClick={() => handleCopyCredentials(p.code, p.name)}
                            className="p-2 hover:bg-white rounded-lg border border-transparent hover:border-slate-200 text-slate-500 hover:text-emerald-600 transition active:scale-95 cursor-pointer"
                            title="Copiar credenciais do paciente"
                          >
                            {copiedCode === p.code ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>

                      {/* Direct Buttons */}
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:w-[620px] xl:shrink-0">
                        <PatientPasswordButton patientCode={p.code} className={ACTION_BUTTON} />
                        {onOpenChat && (
                          <button
                            type="button"
                            onClick={() => onOpenChat(p.code, p.name)}
                            className={`${ACTION_BUTTON} bg-sky-50 hover:bg-sky-100 text-sky-700 border-sky-200/90`}
                          >
                            <MessageSquare className="w-3.5 h-3.5 text-sky-600" />
                            <span>Abrir chat</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => onSelectReport(activeReport)}
                          className={`${ACTION_BUTTON} border-transparent bg-slate-100 hover:bg-slate-200 text-slate-800`}
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>Prontuário</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onNewConsultationForPatient(p.code)}
                          className={`${ACTION_BUTTON} border-transparent bg-emerald-600 hover:bg-emerald-700 text-white`}
                        >
                          <FilePlus className="w-3.5 h-3.5" />
                          <span>Nova consulta</span>
                        </button>
                      </div>
                    </div>

                    {/* Consultation Selector Bar (HistoryDropdown) */}
                    <div className="bg-white rounded-2xl p-3.5 border border-slate-200/90 shadow-2xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <Calendar className="w-4 h-4 text-sky-600 shrink-0" />
                        <div>
                          <span className="text-xs font-semibold text-slate-900 block leading-tight">
                            Consulta Ativa: {new Date(activeReport.date).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })}
                          </span>
                          <span className="text-[12px] text-slate-500 font-medium">
                            Objetivo: <strong className="text-emerald-700">{activeFormData.objetivo || 'Padrão'}</strong> • Dieta: <strong className="text-slate-700">{activeFormData.tipoDieta || 'Padrão'}</strong>
                          </span>
                        </div>
                      </div>

                      {/* Dropdown to switch consultation */}
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[12px] font-bold text-slate-400 uppercase hidden sm:inline">Histórico:</span>
                        <HistoryDropdown
                          history={p.history}
                          selectedReportId={activeReport.id}
                          onSelect={(rep) =>
                            setSelectedConsultationMap((prev) => ({ ...prev, [p.code]: rep.id }))
                          }
                          className="w-auto"
                        />
                      </div>
                    </div>

                    {/* Evolution Charts */}
                    <div className="bg-white rounded-2xl p-3.5 sm:p-4 border border-slate-200/90 shadow-xs space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 pb-1 border-b border-slate-100">
                        <h4 className="font-semibold text-slate-900 text-xs sm:text-sm flex items-center gap-2">
                          <Activity className="w-4 h-4 text-emerald-600" />
                          Curvas de Evolução Antropométrica
                        </h4>
                        <span className="text-[11px] text-slate-400 font-semibold">
                          {p.history.length} consulta{p.history.length > 1 ? 's' : ''} no histórico
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <SimpleLineChart
                          data={chartData}
                          dataKey="peso"
                          color="#059669"
                          label="Peso Corporal"
                        />
                        <SimpleLineChart
                          data={chartData}
                          dataKey="imc"
                          color="#0284c7"
                          label="IMC Corporal"
                        />
                        <SimpleLineChart
                          data={chartData}
                          dataKey="abdomen"
                          color="#f59e0b"
                          label="Abdômen"
                        />
                        <SimpleLineChart
                          data={chartData}
                          dataKey="cintura"
                          color="#8b5cf6"
                          label="Cintura"
                        />
                      </div>
                    </div>

                    {/* Complete Anthropometric Assessment of the Active Consultation */}
                    <div className="bg-white rounded-2xl p-3.5 sm:p-4 border border-slate-200/90 shadow-xs space-y-4">
                      <div className="flex items-center justify-between pb-2 border-b border-slate-100 flex-wrap gap-2">
                        <div className="flex items-center gap-2">
                          <Scale className="w-4 h-4 text-emerald-600" />
                          <h4 className="font-semibold text-slate-900 text-xs sm:text-sm uppercase tracking-wider">
                            Avaliação Antropométrica & Composição Corporal
                          </h4>
                        </div>
                        {waterGoalMl && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-800 border border-sky-200 text-[12px] font-bold shadow-2xs">
                            <Droplets className="w-3 h-3 text-sky-500" />
                            <span>Meta Hídrica: <strong>{waterGoalMl.toLocaleString('pt-BR')} ml/dia</strong></span>
                          </span>
                        )}
                      </div>

                      {/* Top Metric Cards: IMC + %GC Siri + Densidade + Água */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        <div className="p-2.5 rounded-xl bg-slate-50/80 border border-slate-100">
                          <span className="text-[11px] font-bold text-slate-400 block leading-tight">IMC Corporal</span>
                          <div className="flex flex-wrap items-baseline gap-x-1.5 mt-0.5">
                            <span className="text-base font-semibold text-slate-900">{imcObj.value}</span>
                            <span className={`text-[11px] font-bold ${imcObj.colorClass}`}>{imcObj.classification}</span>
                          </div>
                        </div>

                        <div className="p-2.5 rounded-xl bg-slate-50/80 border border-slate-100">
                          <span className="text-[11px] font-bold text-slate-400 block leading-tight">% Gordura Corporal</span>
                          <div className="flex flex-wrap items-baseline gap-x-1.5 mt-0.5">
                            <span className="text-base font-semibold text-emerald-700">
                              {activeFormData.percentualGordura ? `${activeFormData.percentualGordura}%` : '--'}
                            </span>
                            {activeFormData.classificacaoGordura && (
                              <span className="text-[12px] font-bold text-emerald-700 bg-emerald-50 px-1 py-0.2 rounded border border-emerald-200">
                                {activeFormData.classificacaoGordura}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="p-2.5 rounded-xl bg-slate-50/80 border border-slate-100">
                          <span className="text-[11px] font-bold text-slate-400 block leading-tight">Densidade Corporal</span>
                          <div className="flex flex-wrap items-baseline gap-x-1.5 mt-0.5">
                            <span className="text-base font-semibold text-slate-800">
                              {activeFormData.densidadeCorporal || '--'}
                            </span>
                            <span className="text-[11px] font-bold text-slate-400">g/cm³</span>
                          </div>
                        </div>

                        <div className="p-2.5 rounded-xl bg-slate-50/80 border border-slate-100">
                          <span className="text-[11px] font-bold text-slate-400 block leading-tight">Consumo de Água</span>
                          <div className="flex items-center gap-1 mt-0.5">
                            <Droplets className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                            <span className="text-xs font-semibold text-sky-900">
                              {waterGoalMl ? `${waterGoalMl.toLocaleString('pt-BR')} ml` : `${activeFormData.agua || '--'} L`}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Bilateral Circumferences Grid */}
                      <div className="p-3 rounded-xl bg-slate-50/70 border border-slate-100 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 pb-1 border-b border-slate-200/60">
                          <span className="text-[12px] font-semibold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                            <Ruler className="w-3 h-3 text-emerald-600" />
                            Circunferências Bilaterais (cm)
                          </span>
                          <span className="text-[11px] text-slate-400 font-medium">Membros D vs. E</span>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2 text-xs">
                          <div className="p-1.5 rounded-lg bg-white border border-slate-100">
                            <span className="text-[12px] font-bold text-slate-400 block leading-tight">Braço D (Rel / Cont)</span>
                            <span className="font-bold text-slate-800 text-xs">
                              {activeFormData.bracoDireitoRelaxado || activeFormData.braco || '--'} / {activeFormData.bracoDireitoContraido || '--'} cm
                            </span>
                          </div>

                          <div className="p-1.5 rounded-lg bg-white border border-slate-100">
                            <span className="text-[12px] font-bold text-slate-400 block leading-tight">Braço E (Rel / Cont)</span>
                            <span className="font-bold text-slate-800 text-xs">
                              {activeFormData.bracoEsquerdoRelaxado || '--'} / {activeFormData.bracoEsquerdoContraido || '--'} cm
                            </span>
                          </div>

                          <div className="p-1.5 rounded-lg bg-white border border-slate-100">
                            <span className="text-[12px] font-bold text-slate-400 block leading-tight">Ombros / Peitoral</span>
                            <span className="font-bold text-slate-800 text-xs">
                              {activeFormData.ombros || '--'} / {activeFormData.peitoral || activeFormData.peito || '--'} cm
                            </span>
                          </div>

                          <div className="p-1.5 rounded-lg bg-white border border-slate-100">
                            <span className="text-[12px] font-bold text-slate-400 block leading-tight">Cintura / Abdômen</span>
                            <span className="font-bold text-slate-800 text-xs">
                              {activeFormData.cintura || '--'} / {activeFormData.abdomen || '--'} cm
                            </span>
                          </div>

                          <div className="p-1.5 rounded-lg bg-white border border-slate-100">
                            <span className="text-[12px] font-bold text-slate-400 block leading-tight">Quadril</span>
                            <span className="font-bold text-slate-800 text-xs">
                              {activeFormData.quadril || '--'} cm
                            </span>
                          </div>

                          <div className="p-1.5 rounded-lg bg-white border border-slate-100">
                            <span className="text-[12px] font-bold text-slate-400 block leading-tight">Coxa D / E</span>
                            <span className="font-bold text-slate-800 text-xs">
                              {activeFormData.coxaDireita || activeFormData.coxa || '--'} / {activeFormData.coxaEsquerda || '--'} cm
                            </span>
                          </div>

                          <div className="p-1.5 rounded-lg bg-white border border-slate-100">
                            <span className="text-[12px] font-bold text-slate-400 block leading-tight">Panturrilha D / E</span>
                            <span className="font-bold text-slate-800 text-xs">
                              {activeFormData.panturrilhaDireita || activeFormData.panturrilha || '--'} / {activeFormData.panturrilhaEsquerda || '--'} cm
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* 9 Skinfolds Protocol Grid */}
                      <div className="p-3 rounded-xl bg-slate-50/70 border border-slate-100 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 pb-1 border-b border-slate-200/60">
                          <span className="text-[12px] font-semibold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                            <Percent className="w-3 h-3 text-teal-600" />
                            Pregas Cutâneas (Protocolo de 9 Dobras em mm)
                          </span>
                          {somaDobras > 0 && (
                            <span className="text-[11px] font-mono font-bold text-teal-800 bg-teal-50 px-2 py-0.5 rounded-full border border-teal-200">
                              Soma Total: {somaDobras.toFixed(1)} mm
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-2 min-[480px]:grid-cols-3 sm:grid-cols-5 xl:grid-cols-9 gap-1.5 text-center text-xs">
                          <div className="p-1.5 rounded-lg bg-white border border-slate-100">
                            <span className="text-[12px] font-bold text-slate-400 block leading-tight">1. Tríceps</span>
                            <span className="font-bold text-slate-800">{activeFormData.dobraTriceps || '--'} mm</span>
                          </div>
                          <div className="p-1.5 rounded-lg bg-white border border-slate-100">
                            <span className="text-[12px] font-bold text-slate-400 block leading-tight">2. Subescap.</span>
                            <span className="font-bold text-slate-800">{activeFormData.dobraSubescapular || '--'} mm</span>
                          </div>
                          <div className="p-1.5 rounded-lg bg-white border border-slate-100">
                            <span className="text-[12px] font-bold text-slate-400 block leading-tight">3. Axilar M.</span>
                            <span className="font-bold text-slate-800">{activeFormData.dobraAxilarMedia || '--'} mm</span>
                          </div>
                          <div className="p-1.5 rounded-lg bg-white border border-slate-100">
                            <span className="text-[12px] font-bold text-slate-400 block leading-tight">4. Peitoral</span>
                            <span className="font-bold text-slate-800">{activeFormData.dobraPeitoral || '--'} mm</span>
                          </div>
                          <div className="p-1.5 rounded-lg bg-white border border-slate-100">
                            <span className="text-[12px] font-bold text-slate-400 block leading-tight">5. Supra-ilíaca</span>
                            <span className="font-bold text-slate-800">{activeFormData.dobraSuprailiaca || '--'} mm</span>
                          </div>
                          <div className="p-1.5 rounded-lg bg-white border border-slate-100">
                            <span className="text-[12px] font-bold text-slate-400 block leading-tight">6. Abdômen</span>
                            <span className="font-bold text-slate-800">{activeFormData.dobraAbdominal || '--'} mm</span>
                          </div>
                          <div className="p-1.5 rounded-lg bg-white border border-slate-100">
                            <span className="text-[12px] font-bold text-slate-400 block leading-tight">7. Coxa</span>
                            <span className="font-bold text-slate-800">{activeFormData.dobraCoxa || '--'} mm</span>
                          </div>
                          <div className="p-1.5 rounded-lg bg-white border border-slate-100">
                            <span className="text-[12px] font-bold text-slate-400 block leading-tight">8. Panturrilha</span>
                            <span className="font-bold text-slate-800">{activeFormData.dobraPanturrilha || '--'} mm</span>
                          </div>
                          <div className="p-1.5 rounded-lg bg-white border border-slate-100">
                            <span className="text-[12px] font-bold text-slate-400 block leading-tight">9. Bíceps</span>
                            <span className="font-bold text-slate-800">{activeFormData.dobraBiceps || '--'} mm</span>
                          </div>
                        </div>
                      </div>

                      {/* Photo Gallery (if photos exist) */}
                      {photosToDisplay.length > 0 && (
                        <div className="p-3.5 rounded-2xl bg-rose-50/40 border border-rose-100/80 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 pb-1.5 border-b border-rose-100">
                            <span className="text-[12px] font-semibold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                              <Camera className="w-3.5 h-3.5 text-rose-600" />
                              Galeria de Evolução Fotográfica
                            </span>
                            <span className="text-[11px] text-rose-700 bg-rose-100/60 font-bold px-2 py-0.5 rounded-full">
                              {photosToDisplay.length} foto{photosToDisplay.length > 1 ? 's' : ''}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5">
                            {photosToDisplay.map((photo) => (
                              <div
                                key={photo.id}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedPhotoPreview(photo);
                                }}
                                className="group cursor-pointer rounded-xl overflow-hidden border border-slate-200 bg-white shadow-2xs hover:shadow-md hover:border-rose-300 transition"
                                title="Clique para ampliar"
                              >
                                <div className="aspect-3/4 w-full overflow-hidden bg-slate-100 relative">
                                  <img
                                    src={photo.dataUrl}
                                    alt={photo.label}
                                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                    loading="lazy"
                                  />
                                  <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                    <Eye className="w-4 h-4 text-white drop-shadow" />
                                  </div>
                                </div>
                                <div className="p-1.5 bg-white space-y-0.5">
                                  <span className="text-[12px] font-bold text-rose-700 bg-rose-50 border border-rose-100 px-1 rounded block truncate text-center">
                                    {photo.label}
                                  </span>
                                  {photo.date && (
                                    <span className="text-[11px] text-slate-400 font-medium block text-center truncate">
                                      {formatDateBR(photo.date)}
                                    </span>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Timeline of All Consultations for this Patient */}
                    <div className="bg-white rounded-2xl p-3.5 sm:p-4 border border-slate-200/90 shadow-xs space-y-3">
                      <h4 className="font-semibold text-slate-900 text-xs sm:text-sm flex items-center gap-2">
                        <FileText className="w-4 h-4 text-sky-600" />
                        Histórico de Prontuários ({p.history.length})
                      </h4>

                      <div className="space-y-2">
                        {p.history
                          .slice()
                          .reverse()
                          .map((report, idx) => {
                            const isCurrentActive = report.id === activeReport.id;
                            return (
                              <div
                                key={report.id}
                                className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 transition ${
                                  isCurrentActive
                                    ? 'bg-sky-50/70 border-sky-200 ring-1 ring-sky-300'
                                    : 'bg-slate-50/80 border-slate-200 hover:bg-white'
                                }`}
                              >
                                <div>
                                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                    <span className="text-xs font-semibold text-slate-800">
                                      Consulta #{p.history.length - idx}
                                    </span>
                                    <span className="text-[12px] text-slate-500 font-medium">
                                      • {new Date(report.date).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })}
                                    </span>
                                    {isCurrentActive && (
                                      <span className="text-[12px] font-semibold uppercase tracking-wider text-sky-700 bg-sky-100 px-1.5 py-0.2 rounded">
                                        Visualizando
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xs text-slate-600 mt-0.5">
                                    Peso: <b>{report.formData.peso} kg</b> • Altura: <b>{displayHeightCm(report.formData.altura)} cm</b> • Dieta: <b>{report.formData.tipoDieta || 'Padrão'}</b>
                                  </p>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => onSelectReport(report)}
                                    className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs shadow-xs transition cursor-pointer active:scale-95"
                                  >
                                    Abrir Prontuário
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setReportToDelete(report.id)}
                                    className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-xl transition cursor-pointer active:scale-95"
                                    title="Excluir este registro"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => setPatientToDelete({ code: p.code, name: p.name })}
                        className="flex h-11 items-center gap-1.5 rounded-xl px-3 text-[13px] font-semibold text-rose-600 transition hover:bg-rose-50 active:scale-95"
                      >
                        <Trash2 className="h-4 w-4" />
                        Excluir paciente
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {emptyPatients.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4">
          <h2 className="text-sm font-semibold text-slate-900">Cadastros sem consulta</h2>
          <p className="mt-0.5 text-[13px] text-slate-500">
            O login e as conversas destes pacientes continuam guardados. Exclua os que não forem mais usados.
          </p>
          <ul className="mt-2 divide-y divide-slate-100">
            {emptyPatients.map((p) => (
              <li key={p.code} className="flex items-center justify-between gap-3 py-2">
                <div className="min-w-0">
                  <p className="break-words text-sm font-semibold text-slate-800">{p.nome || 'Paciente'}</p>
                  <p className="font-mono text-[12px] text-slate-500">{p.code}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setPatientToDelete({ code: p.code, name: p.nome || 'Paciente' })}
                  className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl px-3 text-[13px] font-semibold text-rose-600 transition hover:bg-rose-50 active:scale-95"
                >
                  <Trash2 className="h-4 w-4" />
                  Excluir
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <ConfirmModal
        isOpen={!!patientToDelete}
        title={`Excluir ${patientToDelete?.name || 'paciente'}?`}
        message="Apaga para sempre todas as consultas, fotos, conversas e o login deste paciente. Não dá para desfazer. Os horários da agenda não são apagados."
        confirmText="Excluir para sempre"
        requireText={patientToDelete?.code}
        onConfirm={async () => {
          if (patientToDelete) await onDeletePatient(patientToDelete.code);
        }}
        onClose={() => setPatientToDelete(null)}
      />

      <ConfirmModal
        isOpen={!!reportToDelete}
        title="Excluir Prontuário"
        message={
          isLastReport
            ? 'Esta é a única consulta deste paciente e a exclusão não pode ser desfeita. O cadastro, o login e as conversas continuam; para apagar tudo, use "Excluir paciente".'
            : 'Tem certeza de que deseja excluir este prontuário clínico? Esta ação removerá o registro e não poderá ser desfeita.'
        }
        confirmText="Sim, Excluir"
        cancelText="Cancelar"
        isDestructive={true}
        icon="trash"
        onConfirm={() => {
          if (reportToDelete) {
            onDeleteReport(reportToDelete);
            setReportToDelete(null);
          }
        }}
        onClose={() => setReportToDelete(null)}
      />

      {/* Visual Evolution Lightbox / Modal */}
      {selectedPhotoPreview && createPortal(
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-200"
          onClick={() => setSelectedPhotoPreview(null)}
        >
          <div
            className="relative max-w-2xl w-full bg-slate-900 rounded-2xl overflow-hidden shadow-2xl border border-white/10"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-3.5 bg-slate-800/90 border-b border-white/10 text-white">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold px-2 py-0.5 rounded bg-rose-600 text-white uppercase tracking-wider">
                  {selectedPhotoPreview.label}
                </span>
                {selectedPhotoPreview.date && (
                  <span className="text-xs text-slate-300">
                    {new Date(selectedPhotoPreview.date).toLocaleDateString('pt-BR')}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedPhotoPreview(null)}
                className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-3 bg-black flex items-center justify-center max-h-[75vh] overflow-hidden">
              <img
                src={selectedPhotoPreview.dataUrl}
                alt={selectedPhotoPreview.label}
                className="max-h-[72vh] w-auto max-w-full object-contain rounded-lg shadow-md"
              />
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

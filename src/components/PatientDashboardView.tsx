import React, { useState, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Utensils,
  Activity,
  MessageSquare,
  UtensilsCrossed,
  Printer,
  Copy,
  Check,
  Scale,
  Heart,
  Droplets,
  Calendar,
  Dumbbell,
  Pill,
  ChevronRight,
  TrendingDown,
  TrendingUp,
  Eye,
  EyeOff,
  ChevronDown,
  Camera,
  Upload,
  Plus,
  Trash2,
  ZoomIn,
  X,
  Loader2,
  ArrowLeftRight,
  Lightbulb,
} from 'lucide-react';
import { ReportRecord, ChatMessage, PatientPhoto } from '../types';
import { SimpleLineChart } from './SimpleLineChart';
import { BlockCopyButton } from './BlockCopyButton';
import { calculateIMC, copyToClipboard, compressImageForUpload, localDateISO, formatDateBR, parseNum } from '../lib/utils';
import { ChatView } from './ChatView';
import { SmartKitchenView } from './SmartKitchenView';
import { WaterIntakePanel } from './WaterIntakePanel';
import { exportClinicalReportPDF } from '../services/pdfExport';
import { dataStore } from '../services/storage';
import { ConfirmModal } from './ConfirmModal';
import { Toast } from './Toast';
import { CustomSelect, SelectOption } from './CustomSelect';
import { CustomDatePicker } from './CustomDatePicker';
import { professionalName, professionalSignature } from '../services/auth';

const PHOTO_POSITION_OPTIONS: SelectOption[] = [
  { value: 'Frente', label: 'Frente (Tronco / Corpo Inteiro)' },
  { value: 'Costas', label: 'Costas (Dorsal)' },
  { value: 'Perfil Direito', label: 'Perfil Direito' },
  { value: 'Perfil Esquerdo', label: 'Perfil Esquerdo' },
  { value: 'Livre', label: 'Outro / Livre' },
];

interface PatientDashboardViewProps {
  patientCode: string;
  patientName: string;
  reports: ReportRecord[];
  messages: ChatMessage[];
  onLogout: () => void;
}

export const PatientDashboardView: React.FC<PatientDashboardViewProps> = ({
  patientCode,
  patientName,
  reports,
  messages,
  onLogout,
}) => {
  const [activeTab, setActiveTab] = useState<'plan' | 'water' | 'evolution' | 'photos' | 'chat' | 'kitchen'>('plan');
  const [showCredentials, setShowCredentials] = useState<boolean>(false);

  // Photo management state
  const [photoLabel, setPhotoLabel] = useState<string>('Frente');
  const [photoDate, setPhotoDate] = useState<string>(() => localDateISO());
  const [isUploadingPhoto, setIsUploadingPhoto] = useState<boolean>(false);
  const [selectedPhotoPreview, setSelectedPhotoPreview] = useState<PatientPhoto | null>(null);
  const [compareMode, setCompareMode] = useState<boolean>(false);
  const [comparePhoto1Id, setComparePhoto1Id] = useState<string>('');
  const [comparePhoto2Id, setComparePhoto2Id] = useState<string>('');
  const [photoToast, setPhotoToast] = useState<string | null>(null);
  const [errorToast, setErrorToast] = useState<string | null>(null);
  const [photoToDelete, setPhotoToDelete] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  // Filter patient's reports sorted chronologically
  const patientHistory = useMemo(() => {
    const list = reports.filter(
      (r) => r.patientCode.toUpperCase() === patientCode.toUpperCase()
    );
    list.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    return list;
  }, [reports, patientCode]);

  const latestReport = patientHistory[patientHistory.length - 1];
  const initialReport = patientHistory[0];

  // Selected report state - defaults to the latest report!
  const [selectedReportId, setSelectedReportId] = useState<string>('');

  React.useEffect(() => {
    if (latestReport && (!selectedReportId || !patientHistory.some((r) => r.id === selectedReportId))) {
      setSelectedReportId(latestReport.id);
    }
  }, [latestReport, patientHistory, selectedReportId]);

  const activeReport = patientHistory.find((r) => r.id === selectedReportId) || latestReport;

  const currentWeight = activeReport ? parseNum(activeReport.formData.peso) || 0 : 0;
  const initialWeight = initialReport ? parseNum(initialReport.formData.peso) || 0 : 0;
  const weightDiff = currentWeight - initialWeight;

  const imcResult = activeReport
    ? calculateIMC(activeReport.formData.peso, activeReport.formData.altura)
    : { value: '0.0', classification: 'N/A', colorClass: 'text-gray-500', numericValue: 0 };

  const pesoNum = parseNum(activeReport?.formData.peso || '');
  const waterGoalMl = !isNaN(pesoNum) && pesoNum > 0
    ? Math.round(pesoNum * 40)
    : (parseNum(activeReport?.formData.agua || '') ? Math.round(parseNum(activeReport.formData.agua) * (parseNum(activeReport.formData.agua) > 20 ? 1 : 1000)) : 2500);

  const chartData = useMemo(() => {
    return patientHistory.map((r) => ({
      date: r.date,
      peso: r.formData.peso,
      imc: calculateIMC(r.formData.peso, r.formData.altura).numericValue,
      abdomen: r.formData.abdomen,
      cintura: r.formData.cintura,
      braco: r.formData.braco,
      quadril: r.formData.quadril,
    }));
  }, [patientHistory]);

  const unreadMessagesCount = useMemo(() => {
    return messages.filter(
      (m) => m.patientCode.toUpperCase() === patientCode.toUpperCase() && m.sender === 'nutri'
    ).length;
  }, [messages, patientCode]);

  // Consolidate all photos from this patient across all consultations
  const allPatientPhotos = useMemo(() => {
    const photosMap = new Map<string, PatientPhoto>();
    patientHistory.forEach((r) => {
      (r.formData.fotos || []).forEach((photo) => {
        if (!photosMap.has(photo.id)) {
          photosMap.set(photo.id, photo);
        }
      });
    });
    return Array.from(photosMap.values()).sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    );
  }, [patientHistory]);

  const comparePhotoOptions: SelectOption[] = useMemo(() => {
    return allPatientPhotos.map((p, idx) => ({
      value: p.id,
      label: `${p.label} - ${formatDateBR(p.date)} (#${idx + 1})`,
    }));
  }, [allPatientPhotos]);

  const consultationOptions: SelectOption[] = useMemo(() => {
    return [...patientHistory].reverse().map((rep) => {
      const isLatest = rep.id === latestReport?.id;
      const dateFormatted = new Date(rep.date).toLocaleDateString('pt-BR');
      return {
        value: rep.id,
        label: isLatest ? `Última (${dateFormatted}) ★` : `Consulta de ${dateFormatted}`,
      };
    });
  }, [patientHistory, latestReport?.id]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploadingPhoto(true);
    try {
      const compressedDataUrl = await compressImageForUpload(file);
      const newPhoto: PatientPhoto = {
        id: `photo_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        label: photoLabel,
        dataUrl: compressedDataUrl,
        date: photoDate || localDateISO(),
      };

      const targetReport = latestReport || activeReport;
      const currentPhotos = targetReport.formData.fotos || [];
      const updatedReport: ReportRecord = {
        ...targetReport,
        formData: {
          ...targetReport.formData,
          fotos: [...currentPhotos, newPhoto],
        },
      };

      await dataStore.saveReport(updatedReport);
      setPhotoToast('Foto de evolução salva com sucesso! Ela já aparece para o seu profissional.');
      setTimeout(() => setPhotoToast(null), 4000);
    } catch (err) {
      console.error('Erro ao processar foto:', err);
      setErrorToast((err as any)?.message || 'Não foi possível carregar a imagem. Tente novamente.');
    } finally {
      setIsUploadingPhoto(false);
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  };

  const handleDeletePhoto = async (photoId: string) => {
    const targetReport = patientHistory.find((r) =>
      (r.formData.fotos || []).some((p) => p.id === photoId)
    ) || latestReport;

    if (!targetReport) return;

    const updatedPhotos = (targetReport.formData.fotos || []).filter((p) => p.id !== photoId);
    const updatedReport: ReportRecord = {
      ...targetReport,
      formData: {
        ...targetReport.formData,
        fotos: updatedPhotos,
      },
    };

    try {
      await dataStore.saveReport(updatedReport);
    } catch (err: any) {
      setErrorToast(err?.message || 'Não foi possível remover a foto. Tente novamente.');
      return;
    }
    setPhotoToast('Foto removida da sua evolução.');
    setTimeout(() => setPhotoToast(null), 3000);
  };

  if (!latestReport) {
    return (
      <div className="mx-auto max-w-xl px-4 py-8 text-center sm:py-12">
        <div className="card px-6 py-8 sm:px-10">
          <img src="/brand/logo-128.webp" alt="" className="mx-auto h-16 w-16" />
          <h1 className="font-display mt-6 text-3xl text-ink">Seu plano está a caminho</h1>
          <p className="mx-auto mt-3 max-w-sm text-[15px] leading-relaxed text-slate-600">
            Ainda não há uma consulta registrada para o seu acesso ({patientCode}). Assim que{' '}
            {professionalName('o seu profissional')} salvar o atendimento, ele aparece aqui automaticamente.
          </p>
          <button onClick={onLogout} className="btn-secondary mt-8">
            Sair
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-3 sm:pt-5 pb-6 space-y-3">
      {/* Patient Welcome Hero */}
      <div className="relative z-20 flex flex-col gap-3 rounded-2xl bg-ink px-4 py-4 text-white shadow-lg sm:gap-5 sm:px-6 sm:py-5 md:flex-row md:items-center md:justify-between">
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl">
          <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[radial-gradient(closest-side,rgb(95_156_139/0.35),transparent)]" />
        </div>
        <div className="relative z-20">
          <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-brand-300">Portal do paciente</p>
          <h1 className="font-display mt-0.5 text-[23px] leading-tight sm:text-[28px]">
            Olá, {(latestReport.formData.nome || '').split(' ')[0]}
          </h1>
          <p className="text-[14px] text-white/70">
            Acompanhamento com <b>{professionalName()}</b>
          </p>
          <div className="mt-2 inline-flex items-center gap-2 font-mono text-xs font-semibold bg-white/15 border border-white/20 px-3 py-1.5 rounded-xl backdrop-blur shadow-2xs">
            <span>
              Código:{' '}
              <strong className="text-white font-bold tracking-wider">
                {showCredentials ? patientCode : '••••••••'}
              </strong>
            </span>
            <button
              type="button"
              onClick={() => setShowCredentials(!showCredentials)}
              className="ml-0.5 -my-1.5 text-sky-200 hover:text-white p-2 rounded-lg hover:bg-white/15 transition cursor-pointer active:scale-95"
              title={showCredentials ? 'Ocultar código' : 'Exibir código'}
            >
              {showCredentials ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            </button>
          </div>

          {/* Seletor Customizado Multi-Prontuários para Pacientes com Mais de 1 Consulta */}
          {patientHistory.length > 1 && (
            <div className="mt-3 flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold text-sky-200 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-sky-300" />
                Consulta:
              </span>
              <div className="min-w-[210px]">
                <CustomSelect
                  value={activeReport.id}
                  onChange={(val) => setSelectedReportId(val)}
                  options={consultationOptions}
                  size="sm"
                  accentColor="sky"
                  buttonClassName="bg-white/20 hover:bg-white/30 text-white font-bold text-xs py-1.5 px-3 rounded-xl border border-white/25 backdrop-blur outline-none transition cursor-pointer shadow-2xs"
                />
              </div>
              {activeReport.id !== latestReport.id && (
                <button
                  type="button"
                  onClick={() => setSelectedReportId(latestReport.id)}
                  className="text-[11px] font-bold text-amber-200 bg-amber-500/30 hover:bg-amber-500/40 px-2 py-1 rounded-lg border border-amber-300/40 transition cursor-pointer active:scale-95"
                  title="Voltar ao prontuário mais recente"
                >
                  Voltar à Mais Recente
                </button>
              )}
            </div>
          )}
        </div>

        {/* Quick Anthropometric Stats */}
        <div className="relative z-10 grid grid-cols-3 bg-white/10 px-1 py-1.5 sm:px-3 rounded-2xl border border-white/20 backdrop-blur shrink-0 text-center">
          <div className="px-1.5 sm:px-3 py-1">
            <span className="text-[11px] text-sky-200 font-bold block uppercase">
              {activeReport.id === latestReport.id ? 'Peso' : 'Peso na data'}
            </span>
            <span className="whitespace-nowrap text-base sm:text-lg font-semibold text-white">{currentWeight.toLocaleString('pt-BR')} kg</span>
            {patientHistory.length > 1 && (
              <span className="text-[11px] font-bold text-emerald-300 block">
                {`${weightDiff < 0 ? '-' : '+'}${Math.abs(weightDiff).toFixed(1).replace('.', ',')} kg`}
              </span>
            )}
          </div>

          <div className="px-1.5 sm:px-3 py-1 border-x border-white/20">
            <span className="text-[11px] text-sky-200 font-bold block uppercase">IMC</span>
            <span className="whitespace-nowrap text-base sm:text-lg font-semibold text-white">{String(imcResult.value).replace('.', ',')}</span>
            <span className="text-[11px] font-bold text-sky-200 block leading-tight">
              {imcResult.classification.split(' ')[0]}
            </span>
          </div>

          <div className="px-1.5 sm:px-3 py-1">
            <span className="text-[11px] text-sky-200 font-bold block uppercase">Água</span>
            <span className="whitespace-nowrap text-base sm:text-lg font-semibold text-white">{waterGoalMl.toLocaleString('pt-BR')} ml</span>
            <span className="text-[11px] font-bold text-sky-200 block">por dia</span>
          </div>
        </div>
      </div>

      {/* Navigation Tabs - Responsive Adaptive Chromatic Theming */}
      <div className="w-full flex items-center gap-1 sm:gap-1.5 overflow-hidden bg-white/90 backdrop-blur-md p-1.5 sm:p-2 rounded-2xl border border-slate-200/80 shadow-xs">
        {/* Tab 1: Cardápio / Prescrição (Emerald) */}
        <button
          type="button"
          onClick={() => setActiveTab('plan')}
          title="Meu Cardápio & Treino"
          className={`flex-1 py-1.5 sm:py-2 px-1 sm:px-2 rounded-xl sm:rounded-2xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer select-none border min-w-0 ${
            activeTab === 'plan'
              ? 'bg-emerald-50/90 border-emerald-300 text-emerald-900 shadow-2xs'
              : 'border-transparent text-slate-600 hover:text-emerald-950 hover:bg-emerald-50/40'
          }`}
        >
          <div
            className={`w-7 h-7 rounded-xl flex items-center justify-center transition-colors shrink-0 ${
              activeTab === 'plan'
                ? 'bg-emerald-500 text-white shadow-2xs'
                : 'bg-emerald-50 text-emerald-500 border border-emerald-100'
            }`}
          >
            <Utensils className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </div>
          <span className="hidden xl:inline whitespace-nowrap text-[12px] sm:text-xs truncate">Cardápio & Treino</span>
        </button>

        {/* Tab 2: Ingestão Hídrica (Sky) */}
        <button
          type="button"
          onClick={() => setActiveTab('water')}
          title="Ingestão Hídrica"
          className={`flex-1 py-1.5 sm:py-2 px-1 sm:px-2 rounded-xl sm:rounded-2xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer select-none border min-w-0 ${
            activeTab === 'water'
              ? 'bg-sky-50/90 border-sky-300 text-sky-900 shadow-2xs'
              : 'border-transparent text-slate-600 hover:text-sky-950 hover:bg-sky-50/40'
          }`}
        >
          <div
            className={`w-7 h-7 rounded-xl flex items-center justify-center transition-colors shrink-0 ${
              activeTab === 'water'
                ? 'bg-sky-500 text-white shadow-2xs'
                : 'bg-sky-50 text-sky-500 border border-sky-100'
            }`}
          >
            <Droplets className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </div>
          <span className="hidden xl:inline whitespace-nowrap text-[12px] sm:text-xs truncate">Ingestão Hídrica</span>
        </button>

        {/* Tab 3: Minha Evolução (Purple) */}
        <button
          type="button"
          onClick={() => setActiveTab('evolution')}
          title="Minha Evolução Antropométrica"
          className={`flex-1 py-1.5 sm:py-2 px-1 sm:px-2 rounded-xl sm:rounded-2xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer select-none border min-w-0 ${
            activeTab === 'evolution'
              ? 'bg-purple-50/90 border-purple-300 text-purple-900 shadow-2xs'
              : 'border-transparent text-slate-600 hover:text-purple-950 hover:bg-purple-50/40'
          }`}
        >
          <div
            className={`w-7 h-7 rounded-xl flex items-center justify-center transition-colors shrink-0 ${
              activeTab === 'evolution'
                ? 'bg-purple-500 text-white shadow-2xs'
                : 'bg-purple-50 text-purple-500 border border-purple-100'
            }`}
          >
            <Activity className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </div>
          <span className="hidden xl:inline whitespace-nowrap text-[12px] sm:text-xs truncate">Minha Evolução</span>
        </button>

        {/* Tab 4: Fotos de Evolução (Rose - Cor Distinta) */}
        <button
          type="button"
          onClick={() => setActiveTab('photos')}
          title="Fotos de Evolução Visual"
          className={`flex-1 py-1.5 sm:py-2 px-1 sm:px-2 rounded-xl sm:rounded-2xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer select-none border min-w-0 ${
            activeTab === 'photos'
              ? 'bg-rose-50/90 border-rose-300 text-rose-900 shadow-2xs'
              : 'border-transparent text-slate-600 hover:text-rose-950 hover:bg-rose-50/40'
          }`}
        >
          <div
            className={`w-7 h-7 rounded-xl flex items-center justify-center transition-colors shrink-0 relative ${
              activeTab === 'photos'
                ? 'bg-rose-500 text-white shadow-2xs'
                : 'bg-rose-50 text-rose-500 border border-rose-100'
            }`}
          >
            <Camera className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            {allPatientPhotos.length > 0 && (
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-rose-600 border-2 border-white rounded-full"></span>
            )}
          </div>
          <span className="hidden xl:inline whitespace-nowrap text-[12px] sm:text-xs truncate">Fotos</span>
        </button>

        {/* Tab 5: Mensagens / Chat (Blue) */}
        <button
          type="button"
          onClick={() => setActiveTab('chat')}
          title="Mensagens"
          className={`flex-1 py-1.5 sm:py-2 px-1 sm:px-2 rounded-xl sm:rounded-2xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer select-none border min-w-0 ${
            activeTab === 'chat'
              ? 'bg-blue-50/90 border-blue-300 text-blue-900 shadow-2xs'
              : 'border-transparent text-slate-600 hover:text-blue-950 hover:bg-blue-50/40'
          }`}
        >
          <div
            className={`w-7 h-7 rounded-xl flex items-center justify-center transition-colors shrink-0 relative ${
              activeTab === 'chat'
                ? 'bg-blue-600 text-white shadow-2xs'
                : 'bg-blue-50 text-blue-600 border border-blue-100'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            {unreadMessagesCount > 0 && (
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-rose-500 border-2 border-white rounded-full"></span>
            )}
          </div>
          <span className="hidden xl:inline whitespace-nowrap text-[12px] sm:text-xs truncate">Mensagens</span>
        </button>

        {/* Tab 6: Receitas / Cozinha (Orange) */}
        <button
          type="button"
          onClick={() => setActiveTab('kitchen')}
          title="Cozinha Inteligente"
          className={`flex-1 py-1.5 sm:py-2 px-1 sm:px-2 rounded-xl sm:rounded-2xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer select-none border min-w-0 ${
            activeTab === 'kitchen'
              ? 'bg-orange-50/90 border-orange-300 text-orange-900 shadow-2xs'
              : 'border-transparent text-slate-600 hover:text-orange-950 hover:bg-orange-50/40'
          }`}
        >
          <div
            className={`w-7 h-7 rounded-xl flex items-center justify-center transition-colors shrink-0 ${
              activeTab === 'kitchen'
                ? 'bg-orange-500 text-white shadow-2xs'
                : 'bg-orange-50 text-orange-500 border border-orange-100'
            }`}
          >
            <UtensilsCrossed className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </div>
          <span className="hidden xl:inline whitespace-nowrap text-[12px] sm:text-xs truncate">Receitas</span>
        </button>
      </div>

      {/* Tab Panels with Fluid Transitions */}
      <div key={activeTab} className="animate-view-transition">
        {/* Tab Content 1: Meu Cardápio */}
        {activeTab === 'plan' && (
          <div className="space-y-3">
            {/* Aviso quando estiver visualizando histórico */}
            {activeReport.id !== latestReport.id && (
              <div className="bg-amber-50 border border-amber-200/90 p-3 sm:p-4 rounded-2xl flex items-center justify-between gap-2 text-xs text-amber-900 animate-in fade-in shadow-2xs">
                <span>
                  Você está visualizando a consulta histórica de{' '}
                  <b>{new Date(activeReport.date).toLocaleDateString('pt-BR')}</b>. O plano ativo atual é de{' '}
                  {new Date(latestReport.date).toLocaleDateString('pt-BR')}.
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedReportId(latestReport.id)}
                  className="font-bold underline text-amber-900 hover:text-amber-700 shrink-0 cursor-pointer active:scale-95"
                >
                  Ver Atual
                </button>
              </div>
            )}

            {/* Action Print & Summary */}
            <div className="bg-white/95 backdrop-blur-md rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between pb-4 border-b border-slate-100 gap-3">
                <div>
                  <h2 className="text-xl font-semibold text-slate-900">
                    {activeReport.id === latestReport.id ? 'Seu plano nutricional ativo' : 'Plano da consulta selecionada'}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Data da consulta: {new Date(activeReport.date).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' })}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => exportClinicalReportPDF(activeReport)}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-emerald-50 hover:text-emerald-800 text-slate-700 font-bold text-xs transition cursor-pointer active:scale-95 border border-slate-200/80 hover:border-emerald-200 shadow-2xs"
                    title="Exportar Prontuário e Cardápio em PDF Oficial (Padrão A4)"
                  >
                    <Printer className="w-4 h-4 text-emerald-600" />
                    <span>Imprimir / PDF</span>
                  </button>
                </div>
              </div>

              {/* Meal Plan */}
              <div className="space-y-3">
                <div className="flex items-center justify-between pb-1">
                  <h3 className="font-semibold text-slate-900 text-sm flex items-center gap-2">
                    <Utensils className="w-4 h-4 text-emerald-600" />
                    Refeições do dia
                  </h3>
                  <BlockCopyButton
                    title="Meu Plano Alimentar"
                    content={activeReport.aiData?.mealPlan || activeReport.aiMealPlan || ''}
                  />
                </div>

                <div className="p-4 rounded-2xl bg-emerald-50/40 border border-emerald-100 text-slate-800 text-[15px] whitespace-pre-wrap break-words leading-relaxed">
                  {activeReport.aiData?.mealPlan || activeReport.aiMealPlan || 'Plano em elaboração.'}
                </div>
              </div>

              {/* Training */}
              {activeReport.aiData?.training && (
                <div className="space-y-3 pt-2">
                  <div className="flex items-center justify-between pb-1">
                    <h3 className="font-semibold text-slate-900 text-sm flex items-center gap-2">
                      <Dumbbell className="w-4 h-4 text-sky-600" />
                      Treino e atividade física
                    </h3>
                    <BlockCopyButton title="Meu Treino" content={activeReport.aiData.training} />
                  </div>
                  <div className="p-4 rounded-2xl bg-sky-50/40 border border-sky-100 text-slate-800 text-[15px] whitespace-pre-wrap break-words leading-relaxed">
                    {activeReport.aiData.training}
                  </div>
                </div>
              )}

              {/* Supplementation */}
              {activeReport.aiData?.supplements && (
                <div className="space-y-3 pt-2">
                  <div className="flex items-center justify-between pb-1">
                    <h3 className="font-semibold text-slate-900 text-sm flex items-center gap-2">
                      <Pill className="w-4 h-4 text-purple-600" />
                      Suplementação
                    </h3>
                    <BlockCopyButton title="Minha Suplementação" content={activeReport.aiData.supplements} />
                  </div>
                  <div className="p-4 rounded-2xl bg-purple-50/40 border border-purple-100 text-slate-800 text-[15px] whitespace-pre-wrap break-words leading-relaxed">
                    {activeReport.aiData.supplements}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab Content 2: Ingestão Hídrica */}
        {activeTab === 'water' && (
          <WaterIntakePanel
            patientCode={patientCode}
            patientName={latestReport.formData.nome}
            defaultGoalMl={waterGoalMl}
          />
        )}

        {/* Tab Content 2: Minha Evolução */}
        {activeTab === 'evolution' && (
          <div className="space-y-3">
            <div className="bg-white/95 backdrop-blur-md rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm space-y-3.5">
              <div className="pb-3 border-b border-slate-100">
                <h2 className="text-xl font-semibold text-slate-900">Seus Gráficos de Evolução Corporal</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Acompanhe o progresso do seu peso, IMC e medidas ao longo do acompanhamento
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <SimpleLineChart
                  data={chartData}
                  dataKey="peso"
                  color="#059669"
                  label="Evolução de Peso Corporal"
                />
                <SimpleLineChart
                  data={chartData}
                  dataKey="imc"
                  color="#0284c7"
                  label="Evolução de IMC"
                />
                <SimpleLineChart
                  data={chartData}
                  dataKey="abdomen"
                  color="#f59e0b"
                  label="Evolução de Abdômen"
                />
                <SimpleLineChart
                  data={chartData}
                  dataKey="cintura"
                  color="#8b5cf6"
                  label="Evolução de Cintura"
                />
              </div>
            </div>
          </div>
        )}

        {/* Tab Content: Fotos de Evolução Visual (Rose) */}
        {activeTab === 'photos' && (
          <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
            {/* Feedback Toast */}
            {photoToast && (
              <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center justify-between shadow-2xs">
                <span>{photoToast}</span>
                <button onClick={() => setPhotoToast(null)} className="text-rose-500 hover:text-rose-700">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Header / Intro Card */}
            <div className="bg-white/95 backdrop-blur-md rounded-2xl p-3.5 sm:p-4 border border-rose-100 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0 shadow-2xs border border-rose-200/80">
                  <Camera className="w-5 h-5 text-rose-600" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-semibold text-slate-900 tracking-tight flex items-center gap-2">
                    Evolução Visual
                    <span className="text-[11px] font-bold uppercase tracking-wider text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-full">
                      Privado & Seguro
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    Acompanhe suas transformações corporais. As imagens ficam visíveis também para o seu profissional de saúde.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 self-start sm:self-auto">
                {allPatientPhotos.length >= 2 && (
                  <button
                    type="button"
                    onClick={() => setCompareMode(!compareMode)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition cursor-pointer active:scale-95 ${
                      compareMode
                        ? 'bg-rose-600 text-white border-rose-700 shadow-xs'
                        : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                    }`}
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    {compareMode ? 'Fechar Comparador' : 'Comparar Antes & Depois'}
                  </button>
                )}
                <span className="text-[12px] font-bold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200/80">
                  {allPatientPhotos.length} {allPatientPhotos.length === 1 ? 'registro' : 'registros'}
                </span>
              </div>
            </div>

            {/* Side-by-side comparison mode */}
            {compareMode && allPatientPhotos.length >= 2 && (
              <div className="bg-white/95 backdrop-blur-md rounded-2xl p-3.5 sm:p-4 border border-rose-200 shadow-md space-y-4 animate-in fade-in">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <span className="text-xs font-semibold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                    <ArrowLeftRight className="w-4 h-4 text-rose-600" />
                    Comparador Lado a Lado (Evolução Visual)
                  </span>
                  <button
                    type="button"
                    onClick={() => setCompareMode(false)}
                    className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {(() => {
                  const comparePhotoOptions = allPatientPhotos.map((p, idx) => ({
                    value: p.id,
                    label: `${p.label} - ${formatDateBR(p.date)} (#${idx + 1})`,
                  }));

                  return (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* Photo 1 (Antes / Anterior) */}
                      <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-[12px] font-semibold text-slate-600 uppercase">Foto 1 (Referência)</span>
                          <div className="min-w-[190px]">
                            <CustomSelect
                              value={comparePhoto1Id || allPatientPhotos[1]?.id}
                              onChange={(val) => setComparePhoto1Id(val)}
                              options={comparePhotoOptions}
                              size="sm"
                              accentColor="rose"
                            />
                          </div>
                        </div>
                        {(() => {
                          const p1 = allPatientPhotos.find((p) => p.id === (comparePhoto1Id || allPatientPhotos[1]?.id)) || allPatientPhotos[1];
                          return p1 ? (
                            <div className="space-y-1">
                              <div className="aspect-3/4 w-full rounded-xl overflow-hidden bg-slate-200 border border-slate-200 shadow-2xs">
                                <img src={p1.dataUrl} alt={p1.label} className="w-full h-full object-cover" />
                              </div>
                              <div className="flex items-center justify-between text-[12px] font-bold text-slate-600 px-1">
                                <span>{p1.label}</span>
                                <span>{formatDateBR(p1.date)}</span>
                              </div>
                            </div>
                          ) : null;
                        })()}
                      </div>

                      {/* Photo 2 (Depois / Recente) */}
                      <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-[12px] font-semibold text-slate-600 uppercase">Foto 2 (Atual / Recente)</span>
                          <div className="min-w-[190px]">
                            <CustomSelect
                              value={comparePhoto2Id || allPatientPhotos[0]?.id}
                              onChange={(val) => setComparePhoto2Id(val)}
                              options={comparePhotoOptions}
                              size="sm"
                              accentColor="rose"
                            />
                          </div>
                        </div>
                        {(() => {
                          const p2 = allPatientPhotos.find((p) => p.id === (comparePhoto2Id || allPatientPhotos[0]?.id)) || allPatientPhotos[0];
                          return p2 ? (
                            <div className="space-y-1">
                              <div className="aspect-3/4 w-full rounded-xl overflow-hidden bg-slate-200 border border-slate-200 shadow-2xs">
                                <img src={p2.dataUrl} alt={p2.label} className="w-full h-full object-cover" />
                              </div>
                              <div className="flex items-center justify-between text-[12px] font-bold text-slate-600 px-1">
                                <span>{p2.label}</span>
                                <span>{formatDateBR(p2.date)}</span>
                              </div>
                            </div>
                          ) : null;
                        })()}
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}

            {/* Upload Area Card */}
            {(() => {
              const PHOTO_POSITION_OPTIONS = [
                { value: 'Frente', label: 'Frente (Tronco / Corpo Inteiro)' },
                { value: 'Costas', label: 'Costas (Dorsal)' },
                { value: 'Perfil Direito', label: 'Perfil Direito' },
                { value: 'Perfil Esquerdo', label: 'Perfil Esquerdo' },
                { value: 'Livre', label: 'Outro / Livre' },
              ];

              return (
                <div className="bg-white/95 backdrop-blur-md rounded-2xl p-3.5 sm:p-4 border border-slate-200/90 shadow-xs space-y-3">
                  <span className="text-xs font-semibold text-slate-800 uppercase tracking-wider block">
                    Adicionar Nova Foto de Evolução
                  </span>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                    <div>
                      <label className="text-[12px] font-bold text-slate-600 uppercase tracking-wider block mb-1">
                        Ângulo / Posição:
                      </label>
                      <CustomSelect
                        value={photoLabel}
                        onChange={(val) => setPhotoLabel(val)}
                        options={PHOTO_POSITION_OPTIONS}
                        accentColor="rose"
                      />
                    </div>

                    <div>
                      <label className="text-[12px] font-bold text-slate-600 uppercase tracking-wider block mb-1">
                        Data da Foto:
                      </label>
                      <CustomDatePicker
                        value={photoDate}
                        onChange={(dateStr) => setPhotoDate(dateStr)}
                        accentColor="rose"
                        className="w-full"
                      />
                    </div>

                    <div>
                      <input
                        type="file"
                        ref={photoInputRef}
                        accept="image/*"
                        onChange={handlePhotoUpload}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={isUploadingPhoto}
                        onClick={() => photoInputRef.current?.click()}
                        className="w-full py-2.5 px-4 rounded-xl bg-rose-500 hover:bg-rose-600 text-white font-semibold text-xs flex items-center justify-center gap-2 shadow-xs transition active:scale-95 cursor-pointer disabled:opacity-50"
                      >
                        {isUploadingPhoto ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            Otimizando Foto...
                          </>
                        ) : (
                          <>
                            <Camera className="w-4 h-4" />
                            Tirar / Enviar Foto
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 text-[12px] text-slate-600 bg-amber-50/70 border border-amber-200/60 px-3 py-2 rounded-xl">
                    <Lightbulb className="w-4 h-4 text-amber-500 shrink-0" />
                    <p className="font-medium">
                      <span className="font-bold text-amber-900">Dica:</span> Para comparações precisas, tire as fotos sempre no mesmo local, com a mesma iluminação e distância.
                    </p>
                  </div>
                </div>
              );
            })()}

            {/* Gallery Grid */}
            <div className="bg-white/95 backdrop-blur-md rounded-2xl p-3.5 sm:p-4 border border-slate-200 shadow-sm space-y-3.5">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <span className="text-xs font-semibold text-slate-900 uppercase tracking-wider">
                  Galeria de Fotos ({allPatientPhotos.length})
                </span>
                <span className="text-[12px] text-slate-400 font-medium">
                  Clique em qualquer foto para ampliar
                </span>
              </div>

              {allPatientPhotos.length === 0 ? (
                <div className="py-7 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200 space-y-2">
                  <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-500 flex items-center justify-center mx-auto">
                    <Camera className="w-6 h-6" />
                  </div>
                  <p className="text-sm font-bold text-slate-700">Nenhuma foto enviada ainda</p>
                  <p className="text-xs text-slate-400 max-w-sm mx-auto">
                    Tire sua primeira foto corporal (Frente, Costas ou Perfil) para começar a acompanhar visualmente seus resultados com o seu profissional!
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
                  {allPatientPhotos.map((photo) => (
                    <div
                      key={photo.id}
                      className="group relative rounded-2xl overflow-hidden border border-slate-200 bg-white shadow-xs hover:shadow-md hover:border-rose-300 transition-all flex flex-col"
                    >
                      <div
                        onClick={() => setSelectedPhotoPreview(photo)}
                        className="aspect-3/4 w-full overflow-hidden bg-slate-100 cursor-pointer relative"
                      >
                        <img
                          src={photo.dataUrl}
                          alt={photo.label}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        <div className="absolute inset-0 bg-slate-950/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                          <span className="p-2 rounded-xl bg-white/90 text-slate-800 shadow-sm">
                            <ZoomIn className="w-4 h-4" />
                          </span>
                        </div>
                      </div>

                      <div className="p-2.5 bg-white flex items-center justify-between gap-1.5 border-t border-slate-100">
                        <div className="min-w-0">
                          <span className="text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded-md block truncate">
                            {photo.label}
                          </span>
                          <span className="text-[11px] text-slate-400 font-bold block mt-0.5">
                            {formatDateBR(photo.date)}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => setPhotoToDelete(photo.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer shrink-0"
                          title="Excluir foto"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Lightbox Modal */}
            {selectedPhotoPreview && createPortal(
              <div
                onClick={() => setSelectedPhotoPreview(null)}
                className="fixed inset-0 z-[90] bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in"
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="bg-white rounded-3xl overflow-hidden max-w-lg w-full shadow-2xl border border-slate-200 space-y-3 p-4 animate-in zoom-in-95"
                >
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                    <div className="flex items-center gap-2">
                      <Camera className="w-4 h-4 text-rose-600" />
                      <h4 className="font-semibold text-slate-900 text-sm">{selectedPhotoPreview.label}</h4>
                      <span className="text-xs text-slate-400 font-bold">
                        {new Date(selectedPhotoPreview.date).toLocaleDateString('pt-BR')}
                      </span>
                    </div>
                    <button
                      onClick={() => setSelectedPhotoPreview(null)}
                      className="p-1 rounded-full text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <div className="max-h-[70vh] overflow-hidden rounded-2xl bg-slate-100 flex items-center justify-center">
                    <img
                      src={selectedPhotoPreview.dataUrl}
                      alt={selectedPhotoPreview.label}
                      className="max-h-[70vh] w-auto object-contain"
                    />
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
                    <span>NutriClinical • Evolução Visual</span>
                    <button
                      type="button"
                      onClick={() => {
                        setPhotoToDelete(selectedPhotoPreview.id);
                        setSelectedPhotoPreview(null);
                      }}
                      className="text-rose-600 hover:text-rose-700 font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Excluir foto
                    </button>
                  </div>
                </div>
              </div>,
              document.body
            )}
          </div>
        )}

        {/* Tab Content: Chat com a Nutricionista */}
        {activeTab === 'chat' && (
          <div>
            <ChatView
              patientCode={patientCode}
              patientName={latestReport.formData.nome}
              senderRole="patient"
              messages={messages}
              latestReport={latestReport}
              onBack={() => setActiveTab('plan')}
            />
          </div>
        )}

        {/* Tab Content 4: Cozinha Inteligente */}
        {activeTab === 'kitchen' && (
          <div>
            <SmartKitchenView
              onBack={() => setActiveTab('plan')}
              patientGoal={latestReport.formData.objetivo}
              patientRestrictions={latestReport.formData.restricoes}
              isPatientPortal={true}
              patientCode={patientCode}
            />
          </div>
        )}
      </div>
      <ConfirmModal
        isOpen={!!photoToDelete}
        title="Remover foto"
        message="Esta foto será removida da sua evolução."
        confirmText="Remover"
        onConfirm={async () => {
          if (photoToDelete) await handleDeletePhoto(photoToDelete);
          setPhotoToDelete(null);
        }}
        onClose={() => setPhotoToDelete(null)}
      />
      {errorToast && <Toast message={errorToast} onClose={() => setErrorToast(null)} />}
    </div>
  );
};

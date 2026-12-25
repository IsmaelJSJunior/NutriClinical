import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Printer,
  Copy,
  Check,
  Dumbbell,
  Pill,
  Activity,
  Utensils,
  Calendar,
  User,
  Scale,
  Maximize2,
  FileText,
  MessageCircle,
  Camera,
} from 'lucide-react';
import { ReportRecord } from '../types';
import { displayHeightCm, copyToClipboard, calculateIMC, formatDateBR } from '../lib/utils';
import { BlockCopyButton } from './BlockCopyButton';
import { exportClinicalReportPDF } from '../services/pdfExport';
import { professionalName, professionalSignature } from '../services/auth';
import { passwordLabel } from '../lib/sessionSecrets';

interface PatientFullReportModalProps {
  report: ReportRecord | null;
  isOpen: boolean;
  onClose: () => void;
  onNavigateToChat?: (patientCode: string) => void;
}

export const PatientFullReportModal: React.FC<PatientFullReportModalProps> = ({
  report,
  isOpen,
  onClose,
  onNavigateToChat,
}) => {
  const [copiedAll, setCopiedAll] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    if (isOpen && report) {
      const timer = setTimeout(() => setIsMounted(true), 10);
      return () => clearTimeout(timer);
    }
  }, [isOpen, report]);

  // Escape key listener
  useEffect(() => {
    if (!isOpen || !report) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, report]);

  const handleClose = () => {
    setIsClosing(true);
    setTimeout(() => {
      setIsClosing(false);
      setIsMounted(false);
      onClose();
    }, 220);
  };

  if (!isOpen || !report) return null;

  const isVisible = isMounted && !isClosing;

  const { formData } = report;
  const mealPlanText = report.aiData?.mealPlan || report.aiMealPlan || '';
  const trainingText = report.aiData?.training || '';
  const supplementsText = report.aiData?.supplements || '';
  const deficienciasText = report.aiData?.deficiencias || '';

  const imc = calculateIMC(formData.peso, formData.altura);

  const handleCopyFullWhatsApp = async () => {
    const fullText = `*NUTRICLINICAL • FICHA CLÍNICA & PRESCRIÇÃO*
👤 *Paciente:* ${formData.nome}
🎯 *Objetivo:* ${formData.objetivo}
📅 *Data:* ${new Date(report.date).toLocaleDateString('pt-BR')}
🔑 *Código de Acesso:* ${report.patientCode}
🔒 *Senha de Acesso:* ${passwordLabel(report.patientCode)}

═════════════════════════════
🥗 *PLANO ALIMENTAR:*
${mealPlanText}

═════════════════════════════
💪 *TREINO & ATIVIDADE:*
${trainingText}

═════════════════════════════
💊 *SUPLEMENTAÇÃO:*
${supplementsText}

═════════════════════════════
🔬 *CARÊNCIAS & SINTOMAS:*
${deficienciasText}

═════════════════════════════
_NutriClinical • ${professionalName()}_`;

    const success = await copyToClipboard(fullText);
    if (success) {
      setCopiedAll(true);
      setTimeout(() => setCopiedAll(false), 2500);
    }
  };

  return createPortal(
    <div
      onClick={handleClose}
      className={`fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-4 md:p-6 bg-slate-900/75 backdrop-blur-md transition-all duration-300 ease-out select-none overflow-hidden ${
        isVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
      }`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`bg-white rounded-3xl max-w-4xl w-full max-h-[85vh] flex flex-col shadow-2xl border border-slate-200 relative transition-all duration-300 ease-out transform overflow-hidden ${
          isVisible ? 'opacity-100 scale-100 translate-y-0' : 'opacity-0 scale-95 translate-y-3'
        }`}
      >
        {/* Header Bar - Fixed and Sticky at Top */}
        <div className="p-4 sm:p-5 bg-slate-900 text-white flex items-center justify-between shrink-0 sticky top-0 z-20 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full overflow-hidden bg-white p-0.5 shrink-0 shadow-xs">
              <img src="/brand/logo-256.webp" alt="NutriClinical Logo" className="w-full h-full object-contain" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm sm:text-base font-semibold text-white truncate max-w-[180px] sm:max-w-xs">
                  Ficha Clínica • {formData.nome}
                </h3>
                <span className="text-[11px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded flex items-center gap-1.5">
                  <span>{report.patientCode}</span>
                </span>
              </div>
              <p className="text-[12px] text-slate-400 font-medium">
                Consulta emitida em {new Date(report.date).toLocaleDateString('pt-BR')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {onNavigateToChat && (
              <button
                onClick={() => {
                  handleClose();
                  setTimeout(() => onNavigateToChat(report.patientCode), 230);
                }}
                className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition cursor-pointer active:scale-95"
                title="Abrir chat direto"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Chat</span>
              </button>
            )}

            <button
              onClick={handleCopyFullWhatsApp}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer active:scale-95 ${
                copiedAll
                  ? 'bg-emerald-600 text-white'
                  : 'bg-emerald-500 hover:bg-emerald-600 text-white'
              }`}
              title="Copiar para WhatsApp"
            >
              {copiedAll ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{copiedAll ? 'Copiado!' : 'WhatsApp'}</span>
            </button>

            <button
              onClick={() => report && exportClinicalReportPDF(report)}
              className="p-1.5 sm:p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition cursor-pointer active:scale-95"
              title="Gerar e imprimir Prontuário em PDF Oficial (Padrão A4)"
            >
              <Printer className="w-4 h-4 text-emerald-400" />
            </button>

            <button
              onClick={handleClose}
              className="p-1.5 sm:p-2 rounded-xl bg-white/10 hover:bg-rose-500 text-white transition ml-1 cursor-pointer active:scale-95"
              title="Fechar Ficha"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Modal Scrollable Body - Strictly within max-h-[85vh] */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-5 flex-1 bg-slate-50/50 scrollbar-thin">
          {/* Quick Metrics Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
            <div>
              <span className="text-[11px] uppercase font-bold text-slate-400 block">
                Peso / Altura
              </span>
              <span className="text-sm font-semibold text-slate-800">
                {formData.peso} kg • {displayHeightCm(formData.altura)} cm
              </span>
            </div>
            <div>
              <span className="text-[11px] uppercase font-bold text-slate-400 block">
                IMC Instantâneo
              </span>
              <span className={`text-sm font-semibold ${imc.colorClass}`}>
                {imc.value} ({imc.classification})
              </span>
            </div>
            <div>
              <span className="text-[11px] uppercase font-bold text-slate-400 block">
                Objetivo Clínico
              </span>
              <span className="text-sm font-semibold text-emerald-600 truncate block">
                {formData.objetivo}
              </span>
            </div>
            <div>
              <span className="text-[11px] uppercase font-bold text-slate-400 block">
                Estratégia / Meta
              </span>
              <span className="text-sm font-bold text-slate-800">
                {formData.tipoDieta || 'Personalizada'} ({formData.calorias || '1800'} kcal)
              </span>
            </div>
          </div>

          {/* Section 1: Plano Alimentar */}
          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <Utensils className="w-3.5 h-3.5" />
                </div>
                <h4 className="text-sm font-semibold text-slate-900">
                  Plano Alimentar Prescrito
                </h4>
              </div>
              <BlockCopyButton title="Plano Alimentar" content={mealPlanText} />
            </div>

            <div className="bg-slate-50 p-4 rounded-xl text-xs sm:text-sm font-mono text-slate-800 whitespace-pre-wrap leading-relaxed border border-slate-100 max-h-72 overflow-y-auto">
              {mealPlanText || 'Nenhum cardápio registrado.'}
            </div>
          </div>

          {/* Section 2: Treino e Atividade */}
          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center">
                  <Dumbbell className="w-3.5 h-3.5" />
                </div>
                <h4 className="text-sm font-semibold text-slate-900">
                  Prescrição de Treino & Movimento
                </h4>
              </div>
              <BlockCopyButton title="Treino" content={trainingText} />
            </div>

            <div className="bg-slate-50 p-4 rounded-xl text-xs sm:text-sm font-mono text-slate-800 whitespace-pre-wrap leading-relaxed border border-slate-100">
              {trainingText || 'Nenhum treino específico cadastrado.'}
            </div>
          </div>

          {/* Grid: Suplementação & Rastreamento */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Suplementação */}
            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center">
                    <Pill className="w-3.5 h-3.5" />
                  </div>
                  <h4 className="text-sm font-semibold text-slate-900">
                    Suplementação & Fitoterapia
                  </h4>
                </div>
                <BlockCopyButton title="Suplementos" content={supplementsText} />
              </div>

              <div className="bg-slate-50 p-4 rounded-xl text-xs font-mono text-slate-800 whitespace-pre-wrap leading-relaxed border border-slate-100 min-h-[90px]">
                {supplementsText || 'Sem suplementação indicada.'}
              </div>
            </div>

            {/* Carências & Sintomas */}
            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center">
                    <Activity className="w-3.5 h-3.5" />
                  </div>
                  <h4 className="text-sm font-semibold text-slate-900">
                    Rastreamento Clínico & Queixas
                  </h4>
                </div>
                <BlockCopyButton title="Carências" content={deficienciasText} />
              </div>

              <div className="bg-amber-50/70 p-4 rounded-xl text-xs font-mono text-amber-900 whitespace-pre-wrap leading-relaxed border border-amber-200/80 min-h-[90px]">
                {deficienciasText || 'Sem queixas relatadas.'}
              </div>
            </div>
          </div>

          {/* Section: Fotos de Evolução Visual (se houver) */}
          {(formData.fotos || []).length > 0 && (
            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center">
                    <Camera className="w-3.5 h-3.5" />
                  </div>
                  <h4 className="text-sm font-semibold text-slate-900">
                    Fotos de Evolução Visual do Paciente
                  </h4>
                </div>
                <span className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-full">
                  {(formData.fotos || []).length} registro{(formData.fotos || []).length > 1 ? 's' : ''}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5">
                {(formData.fotos || []).map((photo) => (
                  <div key={photo.id} className="rounded-xl overflow-hidden border border-slate-200 bg-white shadow-2xs">
                    <div className="aspect-3/4 w-full overflow-hidden bg-slate-100">
                      <img src={photo.dataUrl} alt={photo.label} className="w-full h-full object-cover" />
                    </div>
                    <div className="p-1.5 bg-white text-center space-y-0.5">
                      <span className="text-[12px] font-bold text-rose-700 bg-rose-50 border border-rose-200 px-1 rounded block truncate">
                        {photo.label}
                      </span>
                      <span className="text-[12px] text-slate-400 font-semibold block">
                        {formatDateBR(photo.date)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-3.5 sm:p-4 bg-white border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 shrink-0">
          <span className="font-semibold">
            NutriClinical • {professionalName()}
          </span>
          <span className="text-[12px] font-mono text-slate-400">
            Prontuário {report.patientCode}
          </span>
        </div>
      </div>
    </div>,
    document.body
  );
};

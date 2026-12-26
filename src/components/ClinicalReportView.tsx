import React, { useState } from 'react';
import {
  ArrowLeft,
  Printer,
  Share2,
  Copy,
  Check,
  Dumbbell,
  Pill,
  Activity,
  Utensils,
  Wand2,
  Save,
  MessageCircle,
  AlertCircle,
  FileCheck,
  Edit3,
  Loader2,
  Scale,
  Percent,
  Droplets,
  Camera,
  Ruler,
  Image as ImageIcon,
  Lightbulb,
} from 'lucide-react';
import { ReportRecord, AiNutritionPlan } from '../types';
import { withReliableBodyFat } from '../lib/bodyComposition';
import { forPatient } from '../lib/patientText';
import { useUnsavedChanges } from '../lib/unsavedChanges';
import { MeasurementsEditor } from './MeasurementsEditor';
import { BlockCopyButton } from './BlockCopyButton';
import { displayHeightCm, copyToClipboard, calculateIMC, parseNum } from '../lib/utils';
import { requestRefinePlanAI } from '../services/ai';
import { dataStore } from '../services/storage';
import { exportClinicalReportPDF } from '../services/pdfExport';
import { professionalName, professionalSignature } from '../services/auth';
import { passwordLabel, useRememberedPasswordsVersion } from '../lib/sessionSecrets';
import { PatientPasswordButton } from './PatientPasswordButton';

interface ClinicalReportViewProps {
  report: ReportRecord;
  onBack: () => void;
  onNavigateToChat?: (patientCode: string) => void;
  onUpdateReport?: (updated: ReportRecord) => void;
}

/** Mesmo tamanho para todos os botões do topo do prontuário. */
const ACTION_BUTTON =
  'flex h-11 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border px-2 text-[13px] font-bold transition cursor-pointer active:scale-95';

export const ClinicalReportView: React.FC<ClinicalReportViewProps> = ({
  report,
  onBack,
  onNavigateToChat,
  onUpdateReport,
}) => {
  const [mealPlanText, setMealPlanText] = useState(
    report.aiData?.mealPlan || report.aiMealPlan || ''
  );
  const [trainingText, setTrainingText] = useState(report.aiData?.training || '');
  const [supplementsText, setSupplementsText] = useState(report.aiData?.supplements || '');
  const [deficienciasText, setDeficienciasText] = useState(report.aiData?.deficiencias || '');

  const [refineInstruction, setRefineInstruction] = useState('');
  const [refining, setRefining] = useState(false);
  const [refineSuccess, setRefineSuccess] = useState(false);
  const [refineError, setRefineError] = useState<string | null>(null);
  const [copiedAll, setCopiedCopiedAll] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [copiedCredentials, setCopiedCredentials] = useState(false);
  useRememberedPasswordsVersion(); // atualiza a tela quando uma nova senha é definida
  // Textos editados e ainda não salvos: avisa antes de sair da tela
  useUnsavedChanges(
    mealPlanText !== (report.aiData?.mealPlan || report.aiMealPlan || '') ||
      trainingText !== (report.aiData?.training || '') ||
      supplementsText !== (report.aiData?.supplements || '') ||
      deficienciasText !== (report.aiData?.deficiencias || '')
  );
  const formData = withReliableBodyFat(report.formData);
  const imcObj = calculateIMC(formData.peso, formData.altura);

  // Helper for 9 skinfolds sum
  const dobrasKeys = [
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
  let somaDobras = 0;
  dobrasKeys.forEach((k) => {
    const val = parseNum((formData as any)[k]);
    if (!isNaN(val) && val > 0) somaDobras += val;
  });

  // Water Goal calculation (weight * 40ml or fallback to formData.agua)
  const pesoNum = parseNum(formData.peso);
  const waterGoalMl = !isNaN(pesoNum) && pesoNum > 0 ? Math.round(pesoNum * 40) : null;

  const handleSaveEdits = async () => {
    const updatedPlan: AiNutritionPlan = {
      mealPlan: mealPlanText,
      training: trainingText,
      supplements: supplementsText,
      deficiencias: deficienciasText,
    };

    const updatedReport: ReportRecord = {
      ...report,
      aiData: updatedPlan,
      aiMealPlan: mealPlanText,
    };

    try {
      await dataStore.saveReport(updatedReport);
    } catch (err: any) {
      setRefineError(err?.message || 'Não foi possível salvar as alterações.');
      setTimeout(() => setRefineError(null), 6000);
      return;
    }
    if (onUpdateReport) onUpdateReport(updatedReport);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2500);
  };

  // Handle Magic Revision by AI
  const handleMagicRefine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refineInstruction.trim()) return;

    setRefining(true);
    setRefineSuccess(false);
    setRefineError(null);

    try {
      const currentPlan: AiNutritionPlan = {
        mealPlan: mealPlanText,
        training: trainingText,
        supplements: supplementsText,
        deficiencias: deficienciasText,
      };

      const refined = await requestRefinePlanAI(
        formData,
        currentPlan,
        refineInstruction
      );

      if (refined.fallback) {
        setRefineError('A IA está indisponível no momento. Nada foi alterado no plano; tente novamente mais tarde.');
        setTimeout(() => setRefineError(null), 6000);
        return;
      }

      setMealPlanText(refined.mealPlan);
      setTrainingText(refined.training);
      setSupplementsText(refined.supplements);
      setDeficienciasText(refined.deficiencias);
      setRefineInstruction('');
      setRefineSuccess(true);
      setTimeout(() => setRefineSuccess(false), 6000);
    } catch (err: any) {
      console.error('Erro no refinamento com IA:', err);
      setRefineError(err?.message || 'Falha ao processar ajuste com a IA. Verifique sua conexão e tente novamente.');
      setTimeout(() => setRefineError(null), 6000);
    } finally {
      setRefining(false);
    }
  };

  // Copy Complete Plan for WhatsApp
  const handleCopyFullWhatsApp = async () => {
    const fullText = `*NUTRICLINICAL • PRESCRIÇÃO CLÍNICA PERSONALIZADA*
👤 *Paciente:* ${formData.nome}
🎯 *Objetivo:* ${formData.objetivo}
📅 *Data:* ${new Date(report.date).toLocaleDateString('pt-BR')}
🔑 *Código de Acesso:* ${report.patientCode}
🔒 *Senha de Acesso:* ${passwordLabel(report.patientCode)}

═════════════════════════════
🥗 *PLANO ALIMENTAR:*
${forPatient(mealPlanText)}

═════════════════════════════
💪 *TREINO RECOMENDADO:*
${forPatient(trainingText)}

═════════════════════════════
💊 *SUPLEMENTAÇÃO ESTRATÉGICA:*
${forPatient(supplementsText)}

═════════════════════════════
🔬 *RASTREAMENTO & CARÊNCIAS NUTRICIONAIS:*
${forPatient(deficienciasText)}

═════════════════════════════
_NutriClinical • ${professionalName()} (${professionalSignature()})_`;

    const success = await copyToClipboard(fullText);
    if (success) {
      setCopiedCopiedAll(true);
      setTimeout(() => setCopiedCopiedAll(false), 2500);
    }
  };

  const handleExportPDF = () => {
    const currentReport: ReportRecord = {
      ...report,
      aiData: {
        mealPlan: mealPlanText,
        training: trainingText,
        supplements: supplementsText,
        deficiencias: deficienciasText,
      },
      aiMealPlan: mealPlanText,
    };
    exportClinicalReportPDF(currentReport);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-3 sm:pt-5 pb-6 space-y-3">
      {/* Top Action Bar - Standardized Design System */}
      <div className="flex flex-col gap-3 print:hidden pb-2 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex items-center gap-2.5 sm:gap-3">
          <div className="hidden">
            <FileCheck className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div>
            <h1 className="font-display text-[22px] leading-tight text-ink sm:text-[26px]">Prontuário</h1>
            <div className="flex items-center gap-2 mt-0.5 flex-wrap">
              <span className="text-[12px] sm:text-xs text-slate-600 font-bold">{formData.nome}</span>
              <span className="hidden text-slate-300 sm:inline">•</span>
              <span className="inline-flex items-center gap-1.5 flex-wrap bg-slate-100 border border-slate-200/80 px-2 py-0.5 rounded-lg text-[11px] sm:text-[12px] font-mono font-bold text-slate-700">
                <span>Código: <strong className="text-sky-700 font-semibold">{report.patientCode}</strong></span>
                <span className="text-slate-300">|</span>
                <span>Senha: <strong className="text-indigo-700 font-semibold">{passwordLabel(report.patientCode)}</strong></span>
                <button
                  type="button"
                  onClick={() => {
                    const text = `NutriClinical - Credenciais do Paciente:\nNome: ${formData.nome}\nCódigo: ${report.patientCode}\nSenha: ${passwordLabel(report.patientCode)}`;
                    navigator.clipboard.writeText(text);
                    setCopiedCredentials(true);
                    setTimeout(() => setCopiedCredentials(false), 2000);
                  }}
                  className="p-2 -my-1.5 hover:bg-white rounded-lg text-slate-500 hover:text-emerald-600 transition active:scale-95 cursor-pointer ml-0.5"
                  title="Copiar Código e Senha do Paciente"
                >
                  {copiedCredentials ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </span>
            </div>
          </div>
        </div>

        {/* Celular: 2 colunas x 2 linhas. Telas maiores: 4 botões iguais em uma linha. */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:w-[640px] xl:shrink-0">
          <PatientPasswordButton patientCode={report.patientCode} className={ACTION_BUTTON} />

          {onNavigateToChat && (
            <button
              onClick={() => onNavigateToChat(report.patientCode)}
              className={`${ACTION_BUTTON} bg-sky-50 border-sky-200 text-sky-700 hover:bg-sky-100`}
              title="Abrir chat direto com este paciente"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Abrir chat</span>
            </button>
          )}

          <button
            onClick={handleCopyFullWhatsApp}
            className={`${ACTION_BUTTON} border-transparent ${
              copiedAll
                ? 'bg-emerald-700 text-white'
                : 'bg-emerald-600 hover:bg-emerald-700 text-white'
            }`}
            title="Copiar texto formatado para o WhatsApp"
          >
            {copiedAll ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedAll ? 'Copiado!' : 'Copiar tudo'}</span>
          </button>

          <button
            onClick={handleExportPDF}
            className={`${ACTION_BUTTON} border-transparent bg-slate-800 hover:bg-slate-900 text-white`}
            title="Gerar e imprimir Prontuário Clínico Oficial em PDF (Padrão A4)"
          >
            <Printer className="w-3.5 h-3.5 text-emerald-400" />
            <span>Imprimir / PDF</span>
          </button>
        </div>
      </div>

      {/* Main Clinical Document Container (Printable) */}
      <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200 shadow-md space-y-4 print:border-none print:shadow-none print:p-0">
        {/* Printable Official Header */}
        <div className="pb-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-14 h-14 shrink-0">
              <img src="/brand/logo-256.webp" alt="NutriClinical Logo" className="w-full h-full object-contain" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-semibold text-slate-900">NutriClinical</h1>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 uppercase">
                  Prescrição Oficial
                </span>
              </div>
              <p className="text-xs text-slate-500 font-medium">
                {professionalName()} • {professionalSignature()}
              </p>
            </div>
          </div>

          <div className="text-left sm:text-right text-xs text-slate-600 font-medium space-y-1">
            <p>
              <b>Data de Emissão:</b> {new Date(report.date).toLocaleDateString('pt-BR')}
            </p>
            <div className="inline-flex items-center gap-2 bg-slate-50 border border-slate-200 px-2.5 py-1 rounded-lg font-mono text-[12px]">
              <span>Código: <strong className="text-sky-800 font-semibold">{report.patientCode}</strong></span>
              <span className="text-slate-300">|</span>
              <span>Senha: <strong className="text-indigo-800 font-semibold">{passwordLabel(report.patientCode)}</strong></span>
            </div>
            {report.fichaNumber && <p><b>Consulta Nº:</b> {report.fichaNumber}</p>}
          </div>
        </div>

        {/* Patient Summary Bar */}
        <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 text-xs">
          <div>
            <span className="text-slate-400 font-bold block text-[11px] uppercase">Paciente</span>
            <span className="font-semibold text-slate-800 text-sm break-words block">{formData.nome}</span>
          </div>

          <div>
            <span className="text-slate-400 font-bold block text-[11px] uppercase">Idade / Contato</span>
            <span className="font-bold text-slate-700">{formData.idade || '--'} anos • {formData.telefone || '--'}</span>
          </div>

          <div>
            <span className="text-slate-400 font-bold block text-[11px] uppercase">Peso / Altura</span>
            <span className="font-bold text-slate-700">{formData.peso} kg • {displayHeightCm(formData.altura)} cm</span>
          </div>

          <div>
            <span className="text-slate-400 font-bold block text-[11px] uppercase">Objetivo</span>
            <span className="font-semibold text-emerald-700">{formData.objetivo}</span>
          </div>

          <div>
            <span className="text-slate-400 font-bold block text-[11px] uppercase">Estratégia</span>
            <span className="font-bold text-slate-800">{formData.tipoDieta || 'Padrão'}</span>
          </div>

          <div>
            <span className="text-slate-400 font-bold block text-[11px] uppercase">Meta Calórica</span>
            <span className="font-bold text-slate-800">{formData.calorias ? `${formData.calorias} kcal` : 'Livre'}</span>
          </div>
        </div>

        {/* BLOCO DE ANTROPOMETRIA CLÍNICA & COMPOSIÇÃO CORPORAL */}
        <div className="p-3 sm:p-4 rounded-2xl bg-slate-50/90 border border-slate-200/90 space-y-3">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200/80 flex-wrap gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shadow-2xs">
                <Scale className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900 uppercase tracking-wider">
                  Avaliação Antropométrica & Composição Corporal
                </h3>
                <p className="text-[12px] text-slate-500 font-medium">
                  Circunferências bilaterais, protocolo de pregas cutâneas e metas de hidratação
                </p>
              </div>
            </div>

            {waterGoalMl && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-50 text-sky-800 border border-sky-200 text-xs font-bold shadow-2xs">
                <Droplets className="w-3.5 h-3.5 text-sky-500" />
                <span>Meta Hídrica: <strong>{waterGoalMl.toLocaleString('pt-BR')} ml/dia</strong> ({(waterGoalMl / 1000).toFixed(1).replace('.', ',')} L)</span>
              </span>
            )}
          </div>

          {/* Destaques: IMC + %GC (Siri) + Meta de Água */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-2xl bg-white border border-slate-200 shadow-2xs">
              <span className="text-[11px] font-bold text-slate-400 block leading-tight">IMC Corporal</span>
              <div className="flex flex-wrap items-baseline gap-x-1.5 mt-0.5">
                <span className="text-lg font-semibold text-slate-900">{imcObj.value}</span>
                <span className={`text-[11px] font-semibold ${imcObj.colorClass}`}>{imcObj.classification}</span>
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-white border border-slate-200 shadow-2xs">
              <span className="text-[11px] font-bold text-slate-400 block leading-tight">% Gordura Corporal</span>
              <div className="flex flex-wrap items-baseline gap-x-1.5 mt-0.5">
                <span className="text-lg font-semibold text-emerald-700">
                  {formData.percentualGordura ? `${formData.percentualGordura}%` : '--'}
                </span>
                {formData.classificacaoGordura && (
                  <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200">
                    {formData.classificacaoGordura}
                  </span>
                )}
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-white border border-slate-200 shadow-2xs">
              <span className="text-[11px] font-bold text-slate-400 block leading-tight">Densidade Corporal</span>
              <div className="flex flex-wrap items-baseline gap-x-1.5 mt-0.5">
                <span className="text-lg font-semibold text-slate-800">
                  {formData.densidadeCorporal || '--'}
                </span>
                <span className="text-[11px] font-bold text-slate-400">g/cm³</span>
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-white border border-slate-200 shadow-2xs">
              <span className="text-[11px] font-bold text-slate-400 block leading-tight">Consumo de Água</span>
              <div className="flex items-center gap-1.5 mt-0.5">
                <Droplets className="w-4 h-4 text-sky-500 shrink-0" />
                <span className="text-sm font-semibold text-sky-900">
                  {waterGoalMl ? `${waterGoalMl.toLocaleString('pt-BR')} ml` : `${formData.agua} L`}
                </span>
              </div>
            </div>
          </div>

          {/* Sub-bloco A: Circunferências Bilaterais Detalhadas */}
          <MeasurementsEditor
            kind="circumferences"
            report={report}
            onSaved={(updated) => onUpdateReport?.(updated)}
            icon={<Ruler className="w-3.5 h-3.5 shrink-0 text-emerald-600" />}
            title="Circunferências Corporais Bilaterais (cm)"
          >
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2.5 text-xs">
              <div className="p-2 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-[11px] font-bold text-slate-500 block leading-tight">Braço Direito (Rel / Cont)</span>
                <span className="font-semibold text-slate-800 text-xs">
                  {formData.bracoDireitoRelaxado || formData.braco || '--'} cm / {formData.bracoDireitoContraido || '--'} cm
                </span>
              </div>

              <div className="p-2 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-[11px] font-bold text-slate-500 block leading-tight">Braço Esquerdo (Rel / Cont)</span>
                <span className="font-semibold text-slate-800 text-xs">
                  {formData.bracoEsquerdoRelaxado || '--'} cm / {formData.bracoEsquerdoContraido || '--'} cm
                </span>
              </div>

              <div className="p-2 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-[11px] font-bold text-slate-500 block leading-tight">Ombros & Peitoral</span>
                <span className="font-semibold text-slate-800 text-xs">
                  {formData.ombros || '--'} cm / {formData.peitoral || formData.peito || '--'} cm
                </span>
              </div>

              <div className="p-2 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-[11px] font-bold text-slate-500 block leading-tight">Cintura & Abdômen</span>
                <span className="font-semibold text-slate-800 text-xs">
                  {formData.cintura || '--'} cm / {formData.abdomen || '--'} cm
                </span>
              </div>

              <div className="p-2 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-[11px] font-bold text-slate-500 block leading-tight">Quadril</span>
                <span className="font-semibold text-slate-800 text-xs">
                  {formData.quadril || '--'} cm
                </span>
              </div>

              <div className="p-2 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-[11px] font-bold text-slate-500 block leading-tight">Coxa Direita</span>
                <span className="font-semibold text-slate-800 text-xs">
                  {formData.coxaDireita || formData.coxa || '--'} cm
                </span>
              </div>

              <div className="p-2 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-[11px] font-bold text-slate-500 block leading-tight">Coxa Esquerda</span>
                <span className="font-semibold text-slate-800 text-xs">
                  {formData.coxaEsquerda || '--'} cm
                </span>
              </div>

              <div className="p-2 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-[11px] font-bold text-slate-500 block leading-tight">Panturrilha Direita</span>
                <span className="font-semibold text-slate-800 text-xs">
                  {formData.panturrilhaDireita || formData.panturrilha || '--'} cm
                </span>
              </div>

              <div className="p-2 rounded-xl bg-slate-50 border border-slate-100">
                <span className="text-[11px] font-bold text-slate-500 block leading-tight">Panturrilha Esquerda</span>
                <span className="font-semibold text-slate-800 text-xs">
                  {formData.panturrilhaEsquerda || '--'} cm
                </span>
              </div>
            </div>
          </MeasurementsEditor>

          {/* Sub-bloco B: Pregas Cutâneas (Protocolo de 9 Dobras em mm) */}
          <MeasurementsEditor
            kind="skinfolds"
            report={report}
            onSaved={(updated) => onUpdateReport?.(updated)}
            icon={<Percent className="w-3.5 h-3.5 shrink-0 text-teal-600" />}
            title="Pregas Cutâneas (Protocolo de 9 Dobras em mm)"
            aside={
              somaDobras > 0 && (
                <span className="text-[12px] font-mono font-bold text-teal-800 bg-teal-50 px-2 py-0.5 rounded-full border border-teal-200">
                  Soma Total: {somaDobras.toFixed(1)} mm
                </span>
              )
            }
          >
            <div className="grid grid-cols-2 min-[480px]:grid-cols-3 sm:grid-cols-5 xl:grid-cols-9 gap-2 text-center text-xs">
              <div className="p-1.5 rounded-lg bg-slate-50 border border-slate-100">
                <span className="text-[12px] font-bold text-slate-500 block leading-tight">1. Tríceps</span>
                <span className="font-semibold text-slate-800">{formData.dobraTriceps || '--'} mm</span>
              </div>
              <div className="p-1.5 rounded-lg bg-slate-50 border border-slate-100">
                <span className="text-[12px] font-bold text-slate-500 block leading-tight break-words">2. Subescapular</span>
                <span className="font-semibold text-slate-800">{formData.dobraSubescapular || '--'} mm</span>
              </div>
              <div className="p-1.5 rounded-lg bg-slate-50 border border-slate-100">
                <span className="text-[12px] font-bold text-slate-500 block leading-tight">3. Axilar M.</span>
                <span className="font-semibold text-slate-800">{formData.dobraAxilarMedia || '--'} mm</span>
              </div>
              <div className="p-1.5 rounded-lg bg-slate-50 border border-slate-100">
                <span className="text-[12px] font-bold text-slate-500 block leading-tight">4. Peitoral</span>
                <span className="font-semibold text-slate-800">{formData.dobraPeitoral || '--'} mm</span>
              </div>
              <div className="p-1.5 rounded-lg bg-slate-50 border border-slate-100">
                <span className="text-[12px] font-bold text-slate-500 block leading-tight">5. Supra-ilíaca</span>
                <span className="font-semibold text-slate-800">{formData.dobraSuprailiaca || '--'} mm</span>
              </div>
              <div className="p-1.5 rounded-lg bg-slate-50 border border-slate-100">
                <span className="text-[12px] font-bold text-slate-500 block leading-tight">6. Abdominal</span>
                <span className="font-semibold text-slate-800">{formData.dobraAbdominal || '--'} mm</span>
              </div>
              <div className="p-1.5 rounded-lg bg-slate-50 border border-slate-100">
                <span className="text-[12px] font-bold text-slate-500 block leading-tight">7. Coxa</span>
                <span className="font-semibold text-slate-800">{formData.dobraCoxa || '--'} mm</span>
              </div>
              <div className="p-1.5 rounded-lg bg-slate-50 border border-slate-100">
                <span className="text-[12px] font-bold text-slate-500 block leading-tight">8. Panturrilha</span>
                <span className="font-semibold text-slate-800">{formData.dobraPanturrilha || '--'} mm</span>
              </div>
              <div className="p-1.5 rounded-lg bg-slate-50 border border-slate-100">
                <span className="text-[12px] font-bold text-slate-500 block leading-tight">9. Bíceps</span>
                <span className="font-semibold text-slate-800">{formData.dobraBiceps || '--'} mm</span>
              </div>
            </div>
          </MeasurementsEditor>

          {/* Sub-bloco C: Galeria de Fotos Evolutivas (se houver) */}
          {(formData.fotos || []).length > 0 && (
            <div className="p-3.5 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-2.5 print:break-inside-avoid">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 pb-1.5 border-b border-slate-100">
                <span className="text-xs font-semibold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <Camera className="w-3.5 h-3.5 text-indigo-600" />
                  Galeria de Evolução Fotográfica do Paciente
                </span>
                <span className="text-[11px] text-slate-400 font-bold">
                  {(formData.fotos || []).length} registro{(formData.fotos || []).length > 1 ? 's' : ''}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
                {(formData.fotos || []).map((photo) => (
                  <div key={photo.id} className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
                    <div className="aspect-3/4 w-full overflow-hidden bg-slate-100">
                      <img src={photo.dataUrl} alt={photo.label} className="w-full h-full object-cover" />
                    </div>
                    <div className="p-1.5 bg-white text-center">
                      <span className="text-[11px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-100 px-1.5 py-0.2 rounded-md block truncate">
                        {photo.label}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* SECTION 1: Plano Alimentar (Thematic Emojis & Compact Bullets) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <Utensils className="w-4 h-4" />
              </div>
              <h2 className="text-base font-semibold text-slate-900">1. Plano Alimentar Detalhado</h2>
            </div>
            <BlockCopyButton title="Plano Alimentar" content={mealPlanText} />
          </div>

          <div className="hidden print:block text-slate-800 text-xs font-mono whitespace-pre-wrap break-words leading-relaxed p-4 bg-slate-50 rounded-2xl border border-slate-200">
            {mealPlanText}
          </div>
          <textarea
            rows={12}
            value={mealPlanText}
            onChange={(e) => setMealPlanText(e.target.value)}
            className="w-full p-3 rounded-xl bg-slate-50/70 border border-slate-200 text-slate-800 text-sm font-mono leading-relaxed focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none resize-y [field-sizing:content] min-h-[76px] print:hidden"
          />
        </div>

        {/* SECTION 2: Treino e Atividade Física */}
        <div className="space-y-2">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center">
                <Dumbbell className="w-4 h-4" />
              </div>
              <h2 className="text-base font-semibold text-slate-900">2. Prescrição de Exercícios & Treino</h2>
            </div>
            <BlockCopyButton title="Recomendação de Treino" content={trainingText} />
          </div>

          <div className="hidden print:block text-slate-800 text-xs font-mono whitespace-pre-wrap break-words leading-relaxed p-4 bg-slate-50 rounded-2xl border border-slate-200">
            {trainingText}
          </div>
          <textarea
            rows={4}
            value={trainingText}
            onChange={(e) => setTrainingText(e.target.value)}
            className="w-full p-3 rounded-xl bg-slate-50/70 border border-slate-200 text-slate-800 text-sm font-mono leading-relaxed focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none resize-y [field-sizing:content] min-h-[76px] print:hidden"
          />
        </div>

        {/* SECTION 3: Suplementação Estratégica */}
        <div className="space-y-2">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center">
                <Pill className="w-4 h-4" />
              </div>
              <h2 className="text-base font-semibold text-slate-900">3. Suplementação & Fitoterapia</h2>
            </div>
            <BlockCopyButton title="Suplementação Estratégica" content={supplementsText} />
          </div>

          <div className="hidden print:block text-slate-800 text-xs font-mono whitespace-pre-wrap break-words leading-relaxed p-4 bg-slate-50 rounded-2xl border border-slate-200">
            {supplementsText}
          </div>
          <textarea
            rows={4}
            value={supplementsText}
            onChange={(e) => setSupplementsText(e.target.value)}
            className="w-full p-3 rounded-xl bg-slate-50/70 border border-slate-200 text-slate-800 text-sm font-mono leading-relaxed focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none resize-y [field-sizing:content] min-h-[76px] print:hidden"
          />
        </div>

        {/* SECTION 4: Rastreamento Clínico & Carências */}
        <div className="space-y-2">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
                <Activity className="w-4 h-4" />
              </div>
              <h2 className="text-base font-semibold text-slate-900">4. Rastreamento Clínico & Carências Nutricionais</h2>
            </div>
            <BlockCopyButton title="Rastreamento Clínico" content={deficienciasText} />
          </div>

          <div className="p-4 rounded-2xl bg-amber-50/60 border border-amber-200/80">
            <div className="hidden print:block text-slate-800 text-xs font-mono whitespace-pre-wrap break-words leading-relaxed p-3 bg-white rounded-xl border border-amber-200">
              {deficienciasText}
            </div>
            <textarea
              rows={4}
              value={deficienciasText}
              onChange={(e) => setDeficienciasText(e.target.value)}
              className="w-full p-3 rounded-xl bg-white border border-amber-200 text-slate-800 text-sm font-mono leading-relaxed focus:ring-2 focus:ring-amber-500 focus:outline-none resize-y [field-sizing:content] min-h-[76px] print:hidden"
            />
          </div>
        </div>

        {/* Save Edits Button */}
        <div className="flex items-center justify-between pt-4 border-t border-slate-100 print:hidden">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <Edit3 className="w-4 h-4 text-emerald-600" />
            <span>Você pode editar os textos diretamente nos campos acima</span>
          </div>

          <button
            onClick={handleSaveEdits}
            type="button"
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md transition active:scale-95"
          >
            {saveSuccess ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
            <span>{saveSuccess ? 'Alterações Salvas!' : 'Salvar Alterações'}</span>
          </button>
        </div>
      </div>

      {/* AI Magic Refinement Box ("Revisão Mágica por IA") */}
      <div className="bg-slate-900 rounded-2xl p-4 sm:p-5 text-white shadow-xl print:hidden border border-indigo-800/50 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-amber-400 flex items-center justify-center text-slate-950 font-semibold shadow-md">
            <Wand2 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-semibold text-base text-white">Revisão Mágica por IA</h3>
            <p className="text-xs text-indigo-200/80">
              Solicite alterações pontuais em linguagem natural (ex: &quot;Substituir o frango por peixe no almoço e incluir pré-treino leve&quot;)
            </p>
          </div>
        </div>

        {/* Feedback Alerts */}
        {refineSuccess && (
          <div className="p-3.5 bg-emerald-500/20 border border-emerald-400/40 rounded-2xl text-emerald-200 text-xs font-bold flex items-center gap-2.5 animate-in fade-in">
            <Check className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Prescrição ajustada com sucesso pela IA! Clique em <strong>&quot;Salvar Alterações&quot;</strong> acima para gravar no prontuário.</span>
          </div>
        )}

        {refineError && (
          <div className="p-3.5 bg-rose-500/20 border border-rose-400/40 rounded-2xl text-rose-200 text-xs font-bold flex items-center gap-2.5 animate-in fade-in">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{refineError}</span>
          </div>
        )}

        <form onSubmit={handleMagicRefine} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={refineInstruction}
            onChange={(e) => setRefineInstruction(e.target.value)}
            placeholder="Digite a alteração desejada para o plano..."
            className="flex-1 px-4 py-3 bg-white/10 border border-white/20 rounded-2xl text-sm text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-amber-400 backdrop-blur"
          />

          <button
            type="submit"
            disabled={refining || !refineInstruction.trim()}
            className="px-6 py-3 rounded-2xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold text-xs shadow-md disabled:opacity-50 flex items-center justify-center gap-2 transition active:scale-95 shrink-0 cursor-pointer"
          >
            {refining ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Refinando com IA...
              </>
            ) : (
              <>
                <Lightbulb className="w-4 h-4" />
                Aplicar Ajuste
              </>
            )}
          </button>
        </form>

        {/* Quick Refinement Chips */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-[12px] font-bold text-indigo-300 uppercase tracking-wider">
            Sugestões Rápidas:
          </span>
          {[
            '+ Pré-treino prático de rápida absorção',
            '- Reduzir carboidratos no jantar',
            '+ Opção de proteína vegetal no almoço',
            '+ Suplementação para foco e sono restaurador',
          ].map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => setRefineInstruction(chip)}
              className="text-xs px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-indigo-100 transition active:scale-95 cursor-pointer font-medium"
            >
              {chip}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

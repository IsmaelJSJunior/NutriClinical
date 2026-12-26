import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Send,
  Image as ImageIcon,
  ArrowLeft,
  User,
  Stethoscope,
  Check,
  CheckCheck,
  Loader2,
  X,
  Eye,
  FileText,
  MessageSquare,
  Bot,
  HelpCircle,
  AlertCircle,
  RefreshCw,
  HeartHandshake,
  Clock,
  ChevronDown,
  Lightbulb,
} from 'lucide-react';
import { ChatMessage, ReportRecord } from '../types';
import { dataStore } from '../services/storage';
import { compressImageForUpload } from '../lib/utils';
import { requestChatSuggestionAI, ChatIntent } from '../services/ai';
import { HistoryDropdown } from './HistoryDropdown';
import { professionalName, professionalSignature } from '../services/auth';

interface ChatViewProps {
  patientCode: string;
  patientName: string;
  senderRole: 'nutri' | 'patient';
  messages: ChatMessage[];
  latestReport?: ReportRecord;
  reports?: ReportRecord[];
  onBack: () => void;
  onViewReport?: (report?: ReportRecord) => void;
}

export const ChatView: React.FC<ChatViewProps> = ({
  patientCode,
  patientName,
  senderRole,
  messages,
  latestReport,
  reports = [],
  onBack,
  onViewReport,
}) => {
  const [inputText, setInputText] = useState('');
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [aiDrafting, setAiDrafting] = useState(false);
  const [aiMenuOpen, setAiMenuOpen] = useState(false);
  const [aiToast, setAiToast] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const showAiToast = (msg: string) => {
    setAiToast(msg);
    setTimeout(() => setAiToast(null), 4500);
  };
  const showAiError = (msg: string) => {
    setAiError(msg);
    setTimeout(() => setAiError(null), 4500);
  };

  // Filter consultations history for this specific patient
  const patientHistory = reports
    .filter((r) => r.patientCode.toUpperCase() === patientCode.toUpperCase())
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const [selectedReportId, setSelectedReportId] = useState<string>(
    latestReport?.id || patientHistory[0]?.id || ''
  );

  const currentSelectedReport = patientHistory.find((r) => r.id === selectedReportId) || latestReport || patientHistory[0];

  // Filter messages for this patient
  const patientMessages = messages.filter(
    (m) => m.patientCode.toUpperCase() === patientCode.toUpperCase()
  );

  // Scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [patientMessages.length, selectedImage]);

  // Conversa aberta na tela: marca como lidas as mensagens recebidas
  useEffect(() => {
    const markRead = () => {
      if (!document.hidden) void dataStore.markMessagesAsRead(patientCode);
    };
    markRead();
    document.addEventListener('visibilitychange', markRead);
    return () => document.removeEventListener('visibilitychange', markRead);
  }, [senderRole, patientCode, patientMessages.length]);

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!inputText.trim() && !selectedImage) return;

    const textToSend = inputText.trim();
    const imageToSend = selectedImage;

    setInputText('');
    setSelectedImage(null);

    try {
      await dataStore.sendMessage({
        patientCode,
        sender: senderRole,
        text: textToSend,
        imageUrl: imageToSend,
        timestamp: new Date().toISOString(),
        read: false,
      });
    } catch (err: any) {
      // Devolve o texto/imagem para o campo, para não perder o que foi digitado
      setInputText(textToSend);
      setSelectedImage(imageToSend);
      showAiError(err?.message || 'Não foi possível enviar a mensagem. Tente novamente.');
      return;
    }

    if (senderRole === 'nutri') {
      dataStore.markMessagesAsRead(patientCode);
    }
  };

  const handleImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const compressed = await compressImageForUpload(file);
      setSelectedImage(compressed);
    } catch (err) {
      console.error('Erro ao comprimir imagem:', err);
    }
  };

  // Nutritionist AI Assistant: Generate Suggested Reply with Intent
  const handleGenerateAiReply = async (intent: ChatIntent = 'general') => {
    setAiMenuOpen(false);
    setAiDrafting(true);
    setAiError(null);
    try {
      const { suggestion, warning } = await requestChatSuggestionAI({
        patientName,
        formData: currentSelectedReport?.formData,
        mealPlan: currentSelectedReport?.aiMealPlan,
        recentMessages: patientMessages.slice(-8).map((m) => ({ sender: m.sender, text: m.text, hasImage: !!(m.imageUrl || m.imagePath) })),
        intent,
      });
      setInputText(suggestion);
      if (warning) showAiError(warning);
      else showAiToast('Sugestão pronta no campo de texto. Revise antes de enviar.');
    } catch (err: any) {
      console.error('Erro ao gerar sugestão de resposta:', err);
      showAiError(err?.message || 'Falha ao consultar a IA. Tente novamente.');
    } finally {
      setAiDrafting(false);
    }
  };

  return (
    <div
      className={`mx-auto flex min-h-[420px] max-w-7xl flex-col animate-in fade-in duration-300 ease-out ${
        senderRole === 'nutri'
          ? // desconta a barra do topo e, no celular/tablet, a barra de navegação de baixo
            'h-[calc(100dvh-64px-88px)] px-3 pt-2 sm:px-6 lg:h-[calc(100dvh-64px-40px)]'
          : 'h-[calc(100dvh-96px)]'
      }`}
    >
      {/* Chat Top Header */}
      <div className="bg-white/95 backdrop-blur-md rounded-2xl sm:rounded-3xl p-3 sm:p-3.5 border border-slate-200 shadow-2xs flex flex-wrap items-center justify-between gap-2.5 shrink-0 mb-2.5">
        <div className="flex min-w-0 flex-1 basis-56 items-center gap-2.5 sm:gap-3">
          <button
            onClick={onBack}
            className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer active:scale-95 shrink-0 shadow-2xs"
            title="Voltar"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl bg-emerald-600 flex items-center justify-center text-white font-semibold text-xs sm:text-sm shadow-2xs shrink-0">
            {(senderRole === 'nutri' ? patientName : professionalName('Profissional').replace(/^(Dra?|Prof)a?\.?\s+/i, '')).charAt(0)}
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <h3 className="font-semibold text-slate-900 text-[13px] sm:text-sm break-words">{senderRole === 'nutri' ? patientName : professionalName('Seu profissional')}</h3>
              {senderRole === 'nutri' && (
              <span className="text-[12px] sm:text-[11px] font-mono font-bold bg-slate-100 px-1.5 py-0.2 rounded text-slate-600">
                {patientCode}
              </span>
              )}
            </div>
            <p className="text-[11px] sm:text-[12px] text-emerald-600 font-bold flex items-center gap-1 truncate">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
              <span>{senderRole === 'nutri' ? 'Conversa com o paciente' : 'Conversa com seu profissional'}</span>
            </p>
          </div>
        </div>

        {/* Right Action: Consultation History Selector + Ver Ficha */}
        {onViewReport && (
          <div className="flex flex-wrap items-center gap-1.5">
            {senderRole === 'nutri' && patientHistory.length > 1 && (
              <HistoryDropdown
                history={patientHistory}
                selectedReportId={selectedReportId}
                onSelect={(report) => {
                  setSelectedReportId(report.id);
                  onViewReport(report);
                }}
              />
            )}

            <button
              onClick={() => onViewReport(currentSelectedReport)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white font-bold text-[12px] sm:text-xs border border-emerald-200/80 hover:border-emerald-600 shadow-2xs transition active:scale-95 cursor-pointer shrink-0"
              title="Abrir Ficha Clínica / Prontuário"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Ver ficha</span>
            </button>
          </div>
        )}
      </div>

      {/* Messages Thread */}
      <div className="flex-1 bg-white/90 backdrop-blur-md rounded-2xl sm:rounded-3xl p-3.5 sm:p-4 border border-slate-200/90 shadow-2xs overflow-y-auto space-y-3 mb-2.5">
        {patientMessages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-slate-400 text-center p-6">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center mb-2">
              <User className="w-6 h-6 text-emerald-500" />
            </div>
            <h4 className="font-bold text-slate-700 text-sm">Início da Conversa</h4>
            <p className="text-xs text-slate-400 mt-1 max-w-xs">
              Envie orientações clínicas, tire dúvidas ou acompanhe fotos de refeições.
            </p>
          </div>
        ) : (
          patientMessages.map((m) => {
            const isMe = m.sender === senderRole;
            const isAiAssistant = m.text.includes('Assistente Virtual IA');
            const cleanText = isAiAssistant
              ? m.text.replace(/🤖\s*\*\[[^\]]*Assistente Virtual IA\]\*\s*\n*/g, '')
              : m.text;

            return (
              <div
                key={m.id}
                className={`flex flex-col ${isMe ? 'items-end' : 'items-start'} transition-all`}
              >
                <div
                  className={`max-w-[85%] sm:max-w-[70%] rounded-2xl sm:rounded-3xl p-3 sm:p-3.5 shadow-2xs text-xs sm:text-sm leading-relaxed ${
                    isMe
                      ? senderRole === 'nutri'
                        ? 'bg-emerald-600 text-white rounded-br-xs'
                        : 'bg-sky-600 text-white rounded-br-xs'
                      : isAiAssistant
                      ? 'bg-emerald-50 text-slate-800 border border-emerald-200/90 rounded-bl-xs'
                      : 'bg-slate-100 text-slate-800 rounded-bl-xs'
                  }`}
                >
                  {/* AI Virtual Assistant Badge */}
                  {isAiAssistant && (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-semibold uppercase tracking-wider mb-2 border border-emerald-300/80 shadow-2xs">
                      <Lightbulb className="w-3 h-3 text-emerald-600" />
                      <span>{professionalName()} • Assistente Virtual IA</span>
                    </div>
                  )}

                  {/* Attached Meal Photo */}
                  {m.imageUrl && (
                    <div className="mb-2 rounded-xl sm:rounded-2xl overflow-hidden border border-white/20">
                      <img
                        src={m.imageUrl}
                        alt="Foto enviada"
                        className="w-full max-h-60 object-cover"
                      />
                    </div>
                  )}

                  <p className="whitespace-pre-wrap">{cleanText}</p>

                  <div
                    className={`flex items-center justify-end gap-1 mt-1 text-[11px] ${
                      isMe ? 'text-white/70' : 'text-slate-400'
                    }`}
                  >
                    <span>
                      {new Date(m.timestamp).toLocaleTimeString('pt-BR', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    {isMe && <CheckCheck className="w-3 h-3 text-white/90" />}
                  </div>
                </div>
              </div>
            );
          })
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Image Preview if selected */}
      {selectedImage && (
        <div className="relative mb-2 w-fit bg-white p-2 rounded-2xl border border-slate-200 shadow-md flex items-center gap-2">
          <img src={selectedImage} alt="Preview" className="w-14 h-14 rounded-xl object-cover" />
          <span className="text-xs font-bold text-slate-700">Foto anexada</span>
          <button
            onClick={() => setSelectedImage(null)}
            className="p-1 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Toast and Error Notifications */}
      {aiToast && (
        <div className="mb-2 p-2.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2 animate-in fade-in shadow-2xs shrink-0">
          <Check className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{aiToast}</span>
        </div>
      )}

      {aiError && (
        <div className="mb-2 p-2.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2 animate-in fade-in shadow-2xs shrink-0">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{aiError}</span>
        </div>
      )}

      {/* Nutritionist AI Suggestion Drawer */}
      {aiMenuOpen && senderRole === 'nutri' && (
        <div className="mb-2 p-3 rounded-2xl bg-white border border-emerald-200 shadow-md space-y-2 animate-in fade-in zoom-in-95 shrink-0">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-semibold uppercase text-emerald-800 tracking-wider flex items-center gap-1.5">
              <Lightbulb className="w-3.5 h-3.5 text-emerald-600" />
              Sugerir Resposta com IA (Escolha o Foco Clínico)
            </span>
            <button
              onClick={() => setAiMenuOpen(false)}
              className="text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => handleGenerateAiReply('general')}
              className="text-left px-3 py-2 rounded-xl bg-slate-50 hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 text-xs font-bold border border-slate-200/80 hover:border-emerald-300 transition active:scale-95 cursor-pointer flex items-center gap-2"
            >
              <Lightbulb className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>Resposta Completa & Acolhedora</span>
            </button>
            <button
              type="button"
              onClick={() => handleGenerateAiReply('substitution')}
              className="text-left px-3 py-2 rounded-xl bg-slate-50 hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 text-xs font-bold border border-slate-200/80 hover:border-emerald-300 transition active:scale-95 cursor-pointer flex items-center gap-2"
            >
              <RefreshCw className="w-3.5 h-3.5 text-sky-600 shrink-0" />
              <span>Sugestão de Substituição Segura</span>
            </button>
            <button
              type="button"
              onClick={() => handleGenerateAiReply('motivation')}
              className="text-left px-3 py-2 rounded-xl bg-slate-50 hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 text-xs font-bold border border-slate-200/80 hover:border-emerald-300 transition active:scale-95 cursor-pointer flex items-center gap-2"
            >
              <HeartHandshake className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span>Mensagem de Motivação & Foco</span>
            </button>
            <button
              type="button"
              onClick={() => handleGenerateAiReply('symptoms')}
              className="text-left px-3 py-2 rounded-xl bg-slate-50 hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 text-xs font-bold border border-slate-200/80 hover:border-emerald-300 transition active:scale-95 cursor-pointer flex items-center gap-2"
            >
              <Stethoscope className="w-3.5 h-3.5 text-teal-600 shrink-0" />
              <span>Esclarecer Queixa / Sintoma</span>
            </button>
            <button
              type="button"
              onClick={() => handleGenerateAiReply('schedule')}
              className="text-left px-3 py-2 rounded-xl bg-slate-50 hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 text-xs font-bold border border-slate-200/80 hover:border-emerald-300 transition active:scale-95 cursor-pointer flex items-center gap-2"
            >
              <Clock className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span>Ajuste de Horários e Rotina</span>
            </button>
          </div>
        </div>
      )}

      {/* Input Toolbar - Ultra-Compact Single Line */}
      <div className="bg-white/95 backdrop-blur-md rounded-2xl sm:rounded-3xl p-2.5 sm:p-3 border border-slate-200 shadow-2xs shrink-0">
        <form onSubmit={handleSendMessage} className="flex items-center gap-1.5 sm:gap-2">
          <input
            type="file"
            ref={fileInputRef}
            accept="image/*"
            onChange={handleImageSelect}
            className="hidden"
          />

          {/* Attach Photo button */}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="p-2 sm:p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 transition cursor-pointer shrink-0 shadow-2xs"
            title="Enviar foto do prato / refeição"
          >
            <ImageIcon className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
          </button>

          {/* Nutritionist AI Suggestion Menu Button (Exclusive to Nutritionist) */}
          {senderRole === 'nutri' && (
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => handleGenerateAiReply('general')}
                disabled={aiDrafting}
                className="p-2 sm:p-2.5 rounded-l-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 hover:text-emerald-800 border border-emerald-200/80 transition flex items-center justify-center active:scale-95 cursor-pointer shrink-0 disabled:opacity-50 shadow-2xs"
                title="Sugerir Resposta Inteligente com IA"
              >
                {aiDrafting ? (
                  <Loader2 className="w-4 h-4 sm:w-4.5 sm:h-4.5 animate-spin text-emerald-600" />
                ) : (
                  <Lightbulb className="w-4 h-4 sm:w-4.5 sm:h-4.5 text-emerald-600" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setAiMenuOpen(!aiMenuOpen)}
                className="p-2 sm:p-2.5 rounded-r-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 hover:text-emerald-800 border-y border-r border-emerald-200/80 transition flex items-center justify-center active:scale-95 cursor-pointer shrink-0 shadow-2xs"
                title="Opções de Foco Clínico da IA"
              >
                <ChevronDown className="w-3 h-3 text-emerald-600" />
              </button>
            </div>
          )}

          {/* Message Input */}
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder={
              senderRole === 'nutri'
                ? 'Digite sua orientação nutricional...'
                : `Escreva para ${professionalName('seu profissional')}...`
            }
            className="flex-1 min-w-0 px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium text-slate-800 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none transition shadow-2xs"
          />

          {/* Send Button */}
          <button
            type="submit"
            disabled={!inputText.trim() && !selectedImage}
            className={`p-2 sm:p-2.5 rounded-xl font-bold transition shadow-xs ${
              senderRole === 'nutri'
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                : 'bg-sky-600 hover:bg-sky-700 text-white'
            } disabled:opacity-50 active:scale-95 cursor-pointer shrink-0`}
            title="Enviar Mensagem"
          >
            <Send className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
          </button>
        </form>
      </div>
    </div>
  );
};

export const ChatHubView: React.FC<{
  reports: ReportRecord[];
  messages: ChatMessage[];
  onSelectChat: (patientCode: string, patientName: string) => void;
  onBack: () => void;
}> = ({ reports, messages, onSelectChat, onBack }) => {
  // Unique patients
  // Uma linha por paciente, com o nome da consulta MAIS RECENTE e as conversas mais novas no topo
  const uniquePatients = useMemo(() => {
    const latest = new Map<string, ReportRecord>();
    reports.forEach((r) => {
      const code = r.patientCode.toUpperCase();
      const current = latest.get(code);
      if (!current || new Date(r.date).getTime() > new Date(current.date).getTime()) latest.set(code, r);
    });
    const lastMessages = new Map<string, ChatMessage>();
    messages.forEach((m) => {
      const code = m.patientCode.toUpperCase();
      const current = lastMessages.get(code);
      if (!current || new Date(m.timestamp).getTime() >= new Date(current.timestamp).getTime()) lastMessages.set(code, m);
    });
    const time = (m?: ChatMessage) => (m ? new Date(m.timestamp).getTime() : 0);
    return [...latest.values()]
      .map((r) => ({
        code: r.patientCode,
        name: r.formData.nome,
        lastMessage: lastMessages.get(r.patientCode.toUpperCase()),
      }))
      .sort((a, b) => time(b.lastMessage) - time(a.lastMessage) || a.name.localeCompare(b.name, 'pt-BR'));
  }, [reports, messages]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-3 sm:pt-5 pb-6 space-y-3">
      {/* Top Subheader - Standardized Design System */}
      <div className="flex items-center justify-between pb-2">
        <div className="flex items-center gap-2.5 sm:gap-3">
          <div className="hidden">
            <MessageSquare className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div>
            <h1 className="font-display text-[22px] leading-tight text-ink sm:text-[26px]">Mensagens</h1>
            <p className="mt-0.5 text-[13.5px] text-slate-500">
              Atendimento e orientações com pacientes em tempo real
            </p>
          </div>
        </div>

        <span className="text-[11px] font-semibold uppercase tracking-wider text-sky-700 bg-sky-50 px-2.5 py-1 rounded-full border border-sky-200/80 shrink-0">
          Atendimento Direto
        </span>
      </div>

      <div className="bg-white/95 backdrop-blur-md rounded-2xl p-3.5 sm:p-4 border border-slate-200 shadow-sm space-y-3.5">
        <div>
          <h2 className="text-lg sm:text-xl font-semibold text-slate-900">Conversas com Pacientes</h2>
          <p className="text-xs text-slate-500 font-medium">
            Selecione um paciente para abrir o chat em tempo real, enviar orientações ou acompanhar fotos
          </p>
        </div>

        {uniquePatients.length === 0 ? (
          <div className="p-8 text-center bg-slate-50 rounded-2xl border border-slate-100 text-slate-400 text-xs">
            Nenhum paciente cadastrado ainda.
          </div>
        ) : (
          <div className="space-y-2">
            {uniquePatients.map((p) => {
              const { lastMessage } = p;

              return (
                <div
                  key={p.code}
                  onClick={() => onSelectChat(p.code, p.name)}
                  className="p-3.5 sm:p-4 rounded-2xl border border-slate-200/90 hover:border-indigo-300 bg-slate-50/70 hover:bg-white transition cursor-pointer flex items-center justify-between gap-3 shadow-2xs group active:scale-[0.99]"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-11 h-11 rounded-2xl bg-indigo-600 text-white font-semibold text-base flex items-center justify-center shadow-xs shrink-0">
                      {p.name.charAt(0)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <h4 className="max-w-full font-semibold text-slate-900 text-sm truncate">{p.name}</h4>
                        <span className="text-[11px] font-mono font-bold bg-slate-200 px-1.5 py-0.2 rounded text-slate-700 shrink-0">
                          {p.code}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5 truncate max-w-full">
                        {lastMessage ? lastMessage.text || '📷 [Foto enviada]' : 'Nenhuma mensagem recente'}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    {lastMessage && (
                      <span className="text-[11px] text-slate-400 font-bold block whitespace-nowrap">
                        {new Date(lastMessage.timestamp).toLocaleDateString('pt-BR', {
                          day: '2-digit',
                          month: 'short',
                        })}
                      </span>
                    )}
                    <span className="text-xs font-bold text-indigo-700 mt-1 block whitespace-nowrap group-hover:translate-x-0.5 transition-transform">
                      Abrir Chat →
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

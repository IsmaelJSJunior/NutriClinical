import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  ReportRecord,
  Appointment,
  ChatMessage,
  RecipeItem,
  UserRole,
  AppView,
} from './types';
import { dataStore, getPinnedPatientCodes } from './services/storage';
import { signOut, AuthState } from './services/auth';
import { useAuth } from './hooks/useData';
import { useAppNavigation } from './hooks/useAppNavigation';
import { discardUnsavedChanges } from './lib/unsavedChanges';
import { exportBackupJSON } from './lib/utils';
import { BackgroundDecoration } from './components/BackgroundDecoration';
import { Navbar } from './components/Navbar';
import { LandingView } from './components/LandingView';
import { NutriDashboard } from './components/NutriDashboard';
import { ClinicalFormView } from './components/ClinicalFormView';
import { ClinicalReportView } from './components/ClinicalReportView';
import { PatientsListView } from './components/PatientsListView';
import { AgendaView } from './components/AgendaView';
import { SmartKitchenView } from './components/SmartKitchenView';
import { ChatHubView, ChatView } from './components/ChatView';
import { PatientDashboardView } from './components/PatientDashboardView';
import {
  NutritionCalculatorView,
  CalculatorSessionData,
  DEFAULT_CALCULATOR_SESSION,
} from './components/NutritionCalculatorView';
import { LoginModal, LoginKind } from './components/LoginModal';
import { ImportBackupModal } from './components/ImportBackupModal';
import { ConnectionRetry } from './components/ConnectionRetry';
import { ConfirmModal } from './components/ConfirmModal';
import { Toast } from './components/Toast';
import { WelcomeTransition, WELCOME_COVER_LIMIT_MS, WELCOME_HOLD_MS } from './components/WelcomeTransition';
import { AdminSetupNotice } from './components/AdminSetupNotice';
import { AdminDashboardView } from './components/AdminDashboardView';
import { PasswordRecoveryModal, ProfileModal } from './components/AccountModals';

export default function App() {
  // App State
  // Passagem animada depois do login
  const [welcome, setWelcome] = useState<{ greeting: string; name?: string } | null>(null);
  // Login: quem define o papel (profissional/paciente/administrador) é o banco de dados.
  const auth = useAuth();
  const coveredRef = useRef<(() => void) | null>(null);
  const role: UserRole = auth.role;
  // O administrador tem todas as telas do profissional, mais o painel de administração
  const isPro = role === 'nutri' || role === 'admin';
  const patientCode: string = auth.patientCode || '';
  const { currentView, go, back, guard, leavePrompt } = useAppNavigation(
    `${auth.role}:${auth.userId || ''}`,
    role === 'patient' ? 'patient-portal' : 'dashboard',
    isPro && !auth.loading
  );

  // Data Collections
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [agenda, setAgenda] = useState<Appointment[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);

  // Navigation targets
  const [activeReport, setActiveReport] = useState<ReportRecord | null>(null);
  const [activeChatPatient, setActiveChatPatient] = useState<{ code: string; name: string } | null>(null);
  const [formPatientCode, setFormPatientCode] = useState<string | undefined>(undefined);

  // Modals & UI
  const [loginKind, setLoginKind] = useState<LoginKind | null>(null);
  const [showImportBackup, setShowImportBackup] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Calculator Session State (in-memory only, starts completely neutral/empty)
  const [calculatorSession, setCalculatorSession] = useState<CalculatorSessionData>(DEFAULT_CALCULATOR_SESSION);

  const showToast = (msg: string) => {
    setToastMessage(msg);
  };

  // Assina as atualizações dos dados (Supabase em tempo real)
  useEffect(() => {
    const unsubReports = dataStore.subscribeReports((data) => {
      setReports(data);
    });

    const unsubAgenda = dataStore.subscribeAgenda((data) => {
      setAgenda(data);
    });

    const unsubChat = dataStore.subscribeChat((data) => {
      setChatMessages(data);
    });

    return () => {
      unsubReports();
      unsubAgenda();
      unsubChat();
    };
  }, []);

  // Ao entrar/sair, limpa o que era da sessão anterior (a tela inicial fica com o useAppNavigation)
  useEffect(() => {
    if (auth.loading) return;
    setActiveReport(null);
    setActiveChatPatient(null);
    setShowProfile(false);
  }, [auth.role, auth.userId, auth.loading]);

  // Ensure scroll is at top on screen change
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [currentView]);

  // Login aprovado: a cortina cobre a tela, a tela troca por trás e a cortina se dissolve
  const handleBeforeEnter = async (profile: AuthState) => {
    const h = new Date().getHours();
    const period = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
    const isPatient = profile.role === 'patient';
    setWelcome({
      greeting: isPatient ? `${period}! Que bom ter você aqui` : `${period},`,
      name: isPatient ? undefined : profile.professional?.displayName || profile.professional?.fullName || undefined,
    });
    await new Promise<void>((resolve) => {
      coveredRef.current = resolve;
      setTimeout(resolve, WELCOME_COVER_LIMIT_MS);
    });
  };

  useEffect(() => {
    if (!welcome || role === 'guest') return;
    const t = setTimeout(() => setWelcome(null), WELCOME_HOLD_MS);
    return () => clearTimeout(t);
  }, [welcome, role]);

  const handleLogout = async () => {
    setActiveReport(null);
    setActiveChatPatient(null);
    setCalculatorSession(DEFAULT_CALCULATOR_SESSION);
    try {
      await signOut();
      showToast('Você encerrou a sessão.');
    } catch {
      showToast('Não foi possível encerrar a sessão. Tente novamente.');
    }
  };

  const handleDeleteReport = async (id: string, successMsg: string) => {
    try {
      await dataStore.deleteReport(id);
      setActiveReport((r) => (r?.id === id ? null : r));
      showToast(successMsg);
    } catch (e: any) {
      showToast(e?.message || 'Não foi possível remover o prontuário.');
    }
  };

  const handleDeletePatient = async (code: string) => {
    try {
      await dataStore.deletePatient(code);
      setActiveReport((r) => (r?.patientCode.toUpperCase() === code.toUpperCase() ? null : r));
      setActiveChatPatient((p) => (p?.code.toUpperCase() === code.toUpperCase() ? null : p));
      showToast('Paciente excluído por completo.');
    } catch (e: any) {
      showToast(e?.message || 'Não foi possível excluir o paciente.');
    }
  };

  // Export Complete Backup
  const handleExportBackup = () => {
    const recipes = dataStore.getRecipes();
    const calcState = dataStore.getCalculatorState() || calculatorSession;
    const pinnedPatients = getPinnedPatientCodes();
    exportBackupJSON(reports, agenda, chatMessages, recipes, calcState, pinnedPatients);
    showToast('Arquivo de backup completo baixado com sucesso!');
  };

  // Import Complete Backup
  const handleImportBackupData = async (data: {
    reports?: ReportRecord[];
    agenda?: Appointment[];
    appointments?: Appointment[];
    chatMessages?: ChatMessage[];
    allMessages?: ChatMessage[];
    recipes?: RecipeItem[];
    calculatorState?: any;
    pinnedPatients?: string[];
  }) => {
    // Se der erro, a janela de importação mostra a mensagem
    await dataStore.restoreBackup(data);
    showToast('Backup restaurado e sincronizado com sucesso!');
  };

  // Return patient from dashboard or patients list
  const handleNewConsultation = (code?: string) => {
    go('new-form', { before: () => setFormPatientCode(code) });
  };

  const handleOpenReport = (report: ReportRecord) => {
    go('report-view', { before: () => setActiveReport(report) });
  };

  const handleOpenChatForPatient = (code: string, name?: string) => {
    const patientReports = reports.filter((r) => r.patientCode.toUpperCase() === code.toUpperCase());
    const resolvedName = name || (patientReports.length > 0 ? patientReports[0].formData.nome : code);
    go('chat-room', {
      before: () => {
        setActiveChatPatient({ code, name: resolvedName });
        dataStore.markMessagesAsRead(code);
      },
    });
  };

  // Calculate unread chat messages for nutritionist:
  // Strict rule: Only patient messages that are simultaneously:
  // 1. Unread (read === false)
  // 2. Unanswered by the professional (no subsequent reply from nutri)
  // 3. Not currently open in chat-room
  const unreadChatCount = useMemo(() => {
    return chatMessages.filter((m) => {
      if (m.sender !== 'patient') return false;
      if (m.read === true) return false;

      // If currently open in chat-room with this patient, treat as viewed
      if (
        currentView === 'chat-room' &&
        activeChatPatient?.code &&
        activeChatPatient.code.toUpperCase() === m.patientCode.toUpperCase()
      ) {
        return false;
      }

      // Check if professional has replied after this patient message
      const hasNutriReply = chatMessages.some(
        (reply) =>
          reply.patientCode.toUpperCase() === m.patientCode.toUpperCase() &&
          reply.sender === 'nutri' &&
          new Date(reply.timestamp).getTime() >= new Date(m.timestamp).getTime()
      );
      if (hasNutriReply) return false;

      return true;
    }).length;
  }, [chatMessages, currentView, activeChatPatient]);

  const handleNavigate = (view: AppView) => {
    if (view === currentView) return;
    if (view === 'new-form') handleNewConsultation();
    else go(view);
  };

  const handleBack = back;

  // "Voltar" para um prontuário ou chat que acabou de ser excluído: mostra a lista de pacientes
  useEffect(() => {
    const missing =
      (currentView === 'report-view' && !activeReport) || (currentView === 'chat-room' && !activeChatPatient);
    if (isPro && missing) go('patients', { replace: true });
  }, [isPro, currentView, activeReport, activeChatPatient, go]);

  return (
    <div className="relative flex min-h-screen w-full flex-col font-sans text-slate-900">
      <WelcomeTransition greeting={welcome?.greeting ?? null} name={welcome?.name} onCovered={() => coveredRef.current?.()} />

      {/* Dynamic Ambient Background */}
      <BackgroundDecoration />

      {/* Navigation Header */}
      <Navbar
        role={role}
        patientCode={patientCode}
        unreadChatCount={unreadChatCount}
        currentView={currentView}
        onOpenProfile={() => setShowProfile(true)}
        onLogout={() => guard(() => void handleLogout())}
        onNavigate={handleNavigate}
        onBack={handleBack}
        onExportBackup={handleExportBackup}
        onImportBackup={() => setShowImportBackup(true)}
      />

      {/* Main App View Router with Fluid Global Transitions */}
      {(!welcome || role === 'guest') && (
      <main
        key={`${role}-${currentView}`}
        className={
          role === 'guest'
            ? 'relative z-10 w-full flex-1'
            : isPro
            ? 'relative z-10 flex-1 pb-24 animate-view-transition lg:pb-10'
            : 'relative z-10 flex-1 pb-10 animate-view-transition'
        }
      >
        {/* 1. PÁGINA INICIAL (visitante) */}
        {role === 'guest' && auth.connectionFailed && <ConnectionRetry />}
        {role === 'guest' && !auth.loading && !auth.connectionFailed && (
          <LandingView
            onOpenNutriLogin={() => setLoginKind('pro')}
            onOpenPatientLogin={() => setLoginKind('patient')}
          />
        )}

        {/* 1b. PAINEL DO ADMINISTRADOR */}
        {role === 'admin' && currentView === 'admin' && <AdminDashboardView onToast={showToast} />}
        {role === 'admin' && currentView !== 'admin' && <AdminSetupNotice />}

        {/* 2. NUTRI DASHBOARD VIEW */}
        {isPro && currentView === 'dashboard' && (
          <NutriDashboard
            reports={reports}
            agenda={agenda}
            messages={chatMessages}
            unreadCount={unreadChatCount}
            onNavigateToChat={(code) => handleOpenChatForPatient(code)}
            onNewConsultation={() => handleNewConsultation()}
            onViewPatients={() => handleNavigate('patients')}
            onViewAgenda={() => handleNavigate('agenda')}
            onViewKitchen={() => handleNavigate('kitchen')}
            onViewChat={() => handleNavigate('chat-hub')}
            onViewCalculator={() => handleNavigate('calculator')}
            onSelectReport={handleOpenReport}
            onDeleteReport={(id) => handleDeleteReport(id, 'Prontuário removido com sucesso.')}
            onExportBackup={handleExportBackup}
            onImportBackup={() => setShowImportBackup(true)}
          />
        )}

        {/* 3. CLINICAL FORM (ANAMNESE & AI PRESCRIÇÃO) */}
        {isPro && currentView === 'new-form' && (
          <ClinicalFormView
            existingReports={reports}
            initialPatientCode={formPatientCode}
            canFillTestData={role === 'admin'}
            onPlanGenerated={(report) => {
              // Já foi salvo: sai sem perguntar, e "voltar" não retorna ao formulário vazio
              discardUnsavedChanges();
              go('report-view', { replace: true, before: () => setActiveReport(report) });
              showToast(
                (report.aiMealPlan || '').startsWith('⚠️')
                  ? 'Atenção: a IA estava indisponível e foi usado um MODELO GENÉRICO. Revise o plano antes de entregar.'
                  : `Prescrição inteligente gerada com sucesso para ${report.formData.nome}!`
              );
            }}
            onBack={handleBack}
          />
        )}

        {/* 4. CLINICAL REPORT VIEW (DETAILED OFFICIAL PRESCRIPTION) */}
        {isPro && currentView === 'report-view' && activeReport && (
          <ClinicalReportView
            // Sempre a versão mais nova do banco (ex.: o paciente enviou uma foto com esta tela aberta)
            report={reports.find((r) => r.id === activeReport.id) || activeReport}
            onBack={handleBack}
            onNavigateToChat={(code) => handleOpenChatForPatient(code, activeReport.formData.nome)}
            onUpdateReport={(updated) => {
              setActiveReport(updated);
              showToast('Prontuário atualizado com sucesso!');
            }}
          />
        )}

        {/* 5. PATIENTS EVOLUTION & REPORTS LIST */}
        {isPro && currentView === 'patients' && (
          <PatientsListView
            reports={reports}
            messages={chatMessages}
            onOpenChat={(code, name) => handleOpenChatForPatient(code, name)}
            onSelectReport={handleOpenReport}
            onNewConsultationForPatient={(code) => handleNewConsultation(code)}
            onDeleteReport={(id) => handleDeleteReport(id, 'Prontuário removido.')}
            onDeletePatient={handleDeletePatient}
            onBack={handleBack}
          />
        )}

        {/* 6. AGENDA */}
        {isPro && currentView === 'agenda' && (
          <AgendaView agenda={agenda} onBack={handleBack} onToast={showToast} />
        )}

        {/* 7. SMART KITCHEN (GASTRONOMY LAB) */}
        {isPro && currentView === 'kitchen' && (
          <SmartKitchenView reports={reports} />
        )}

        {/* 8. CHAT HUB (ALL PATIENT CONVERSATIONS) */}
        {isPro && currentView === 'chat-hub' && (
          <ChatHubView
            reports={reports}
            messages={chatMessages}
            onSelectChat={(code, name) => handleOpenChatForPatient(code, name)}
            onBack={handleBack}
          />
        )}

        {/* 10. ACTIVE CHAT ROOM (NUTRI SENDER) */}
        {isPro && currentView === 'chat-room' && activeChatPatient && (
          <ChatView
            patientCode={activeChatPatient.code}
            patientName={activeChatPatient.name}
            senderRole="nutri"
            messages={chatMessages}
            reports={reports}
            latestReport={reports.find((r) => r.patientCode === activeChatPatient.code)}
            onBack={handleBack}
            onViewReport={(selectedRep) => {
              const rep = selectedRep || reports.find((r) => r.patientCode === activeChatPatient.code);
              if (rep) handleOpenReport(rep);
            }}
          />
        )}

        {/* 11. CLINICAL NUTRITION CALCULATOR */}
        {isPro && currentView === 'calculator' && (
          <NutritionCalculatorView
            onBack={handleBack}
            sessionData={calculatorSession}
            onUpdateSession={setCalculatorSession}
          />
        )}

        {/* 12. PATIENT PORTAL DASHBOARD */}
        {role === 'patient' && patientCode && (
          <PatientDashboardView
            patientCode={patientCode}
            patientName={
              reports.find((r) => r.patientCode.toUpperCase() === patientCode.toUpperCase())
                ?.formData.nome || 'Paciente'
            }
            reports={reports}
            messages={chatMessages}
            onLogout={handleLogout}
          />
        )}
      </main>
      )}

      {/* Global Modals */}
      {loginKind && (
        <LoginModal initialKind={loginKind} beforeEnter={handleBeforeEnter} onClose={() => setLoginKind(null)} />
      )}

      <ProfileModal open={showProfile} onClose={() => setShowProfile(false)} onSaved={showToast} />
      <PasswordRecoveryModal onDone={showToast} />

      {showImportBackup && (
        <ImportBackupModal
          onImport={handleImportBackupData}
          onClose={() => setShowImportBackup(false)}
        />
      )}

      <ConfirmModal
        isOpen={leavePrompt.isOpen}
        title="Sair sem salvar?"
        message="O que você preencheu ou alterou nesta tela ainda não foi salvo e será perdido."
        confirmText="Sair sem salvar"
        cancelText="Continuar editando"
        icon="warning"
        onConfirm={leavePrompt.leave}
        onClose={leavePrompt.stay}
      />

      {/* Toast Notification */}
      {toastMessage && (
        <Toast message={toastMessage} onClose={() => setToastMessage(null)} />
      )}
    </div>
  );
}

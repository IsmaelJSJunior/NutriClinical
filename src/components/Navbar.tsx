import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  LogOut,
  Calendar,
  UtensilsCrossed,
  FileText,
  Users,
  ArrowLeft,
  LayoutGrid,
  Calculator,
  ChevronDown,
  UserRound,
  DatabaseBackup,
  ShieldCheck,
} from 'lucide-react';
import { UserRole, AppView } from '../types';
import { SettingsModal } from './SettingsModal';
import { CloudSyncIndicator } from './CloudSyncIndicator';
import { Brand } from './ui/Brand';
import { useAuth } from '../hooks/useData';

interface NavbarProps {
  role?: UserRole;
  patientCode?: string;
  unreadChatCount?: number;
  currentView?: string;
  onNavigate: (view: AppView) => void;
  onBack?: () => void;
  onGoLobby?: () => void;
  onLogout: () => void;
  onExportBackup?: () => void;
  onImportBackup?: () => void;
  onOpenProfile?: () => void;
}

const NAV_ITEMS: { view: AppView; label: string; short: string; icon: React.ElementType; match?: string[] }[] = [
  { view: 'dashboard', label: 'Início', short: 'Início', icon: LayoutGrid },
  { view: 'patients', label: 'Pacientes', short: 'Pacientes', icon: Users, match: ['patients', 'chat-hub', 'chat-room', 'report-view'] },
  { view: 'new-form', label: 'Nova consulta', short: 'Consulta', icon: FileText },
  { view: 'agenda', label: 'Agenda', short: 'Agenda', icon: Calendar },
  { view: 'calculator', label: 'Calculadora', short: 'Cálculos', icon: Calculator },
  { view: 'kitchen', label: 'Receitas', short: 'Receitas', icon: UtensilsCrossed },
];

function initials(name: string): string {
  return (
    name
      .replace(/^(dra?\.?|dr\.?)\s+/i, '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join('') || '•'
  );
}

/** Menu da conta (nome, perfil, backup, sair). */
const AccountMenu: React.FC<{
  role: UserRole;
  onLogout: () => void;
  onOpenProfile?: () => void;
  onOpenBackup?: () => void;
  onOpenAdmin?: () => void;
}> = ({ role, onLogout, onOpenProfile, onOpenBackup, onOpenAdmin }) => {
  const auth = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  const name =
    role === 'patient'
      ? `Paciente ${auth.patientCode || ''}`
      : auth.professional?.displayName || auth.professional?.fullName || (role === 'admin' ? 'Administrador' : 'Profissional');
  const subtitle =
    role === 'patient'
      ? auth.professional?.displayName
        ? `Acompanhado(a) por ${auth.professional.displayName}`
        : 'Portal do paciente'
      : role === 'admin'
      ? 'Administrador da plataforma'
      : [auth.professional?.profession, auth.professional?.council].filter(Boolean).join(' · ') || 'Profissional de saúde';

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2 transition hover:bg-slate-900/5"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-800 text-[12px] font-semibold text-white">
          {role === 'patient' ? (auth.patientCode || '?').slice(0, 2) : initials(name)}
        </span>
        <ChevronDown className={`h-3.5 w-3.5 text-slate-500 transition-transform duration-300 ${open ? 'rotate-180' : ''}`} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="absolute right-0 top-[calc(100%+8px)] z-50 w-72 origin-top-right overflow-hidden rounded-2xl bg-white shadow-xl ring-1 ring-slate-900/5"
          >
            <div className="border-b border-slate-100 px-4 py-3.5">
              <div className="truncate text-sm font-medium text-ink">{name}</div>
              <div className="truncate text-[12px] text-slate-500">{subtitle}</div>
            </div>
            <div className="p-1.5">
              {role === 'admin' && onOpenAdmin && (
                <MenuItem icon={ShieldCheck} onClick={() => { setOpen(false); onOpenAdmin(); }}>Administração</MenuItem>
              )}
              {role !== 'patient' && onOpenProfile && (
                <MenuItem icon={UserRound} onClick={() => { setOpen(false); onOpenProfile(); }}>Meu perfil</MenuItem>
              )}
              {role !== 'patient' && onOpenBackup && (
                <MenuItem icon={DatabaseBackup} onClick={() => { setOpen(false); onOpenBackup(); }}>Backup dos dados</MenuItem>
              )}
              <MenuItem icon={LogOut} danger onClick={() => { setOpen(false); onLogout(); }}>Sair</MenuItem>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

const MenuItem: React.FC<{ icon: React.ElementType; onClick: () => void; danger?: boolean; children: React.ReactNode }> = ({
  icon: Icon,
  onClick,
  danger,
  children,
}) => (
  <button
    role="menuitem"
    onClick={onClick}
    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition ${
      danger ? 'text-rose-700 hover:bg-rose-50' : 'text-slate-700 hover:bg-slate-50'
    }`}
  >
    <Icon className="h-4 w-4 opacity-70" />
    {children}
  </button>
);

export const Navbar: React.FC<NavbarProps> = ({
  role = 'guest',
  unreadChatCount = 0,
  currentView = 'dashboard',
  onNavigate,
  onBack,
  onLogout,
  onExportBackup,
  onImportBackup,
  onOpenProfile,
}) => {
  const [showSettings, setShowSettings] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Visitantes usam a barra própria da landing page
  if (role === 'guest') return null;

  const isPro = role === 'nutri' || role === 'admin';
  const canGoBack = isPro && currentView !== 'dashboard';

  const isActive = (item: (typeof NAV_ITEMS)[number]) =>
    item.match ? item.match.includes(currentView) : currentView === item.view;

  return (
    <>
      <header
        className={`sticky top-0 z-40 w-full transition-[background-color,box-shadow,backdrop-filter] duration-300 print:hidden ${
          scrolled ? 'bg-cream/95 shadow-[0_1px_0_rgb(27_42_39/0.06)] backdrop-blur-xl' : 'bg-cream/0'
        }`}
      >
        <div className={`mx-auto grid h-16 max-w-7xl items-center gap-3 px-4 sm:px-6 ${isPro ? 'grid-cols-[1fr_auto] lg:grid-cols-[1fr_auto_1fr]' : 'grid-cols-[1fr_auto]'}`}>
          <div className="flex min-w-0 items-center">
            {/* A seta abre espaço aos poucos, empurrando a marca com suavidade */}
            <AnimatePresence initial={false}>
              {canGoBack && (
                <motion.div
                  key="voltar"
                  className="shrink-0 overflow-hidden lg:hidden"
                  initial={{ width: 0, marginLeft: 0, opacity: 0 }}
                  animate={{ width: 44, marginLeft: -8, opacity: 1 }}
                  exit={{ width: 0, marginLeft: 0, opacity: 0 }}
                  transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
                >
                  <button
                    onClick={onBack || (() => onNavigate('dashboard'))}
                    className="rounded-full p-2 text-slate-600 transition hover:bg-slate-900/5 hover:text-ink"
                    aria-label="Voltar"
                  >
                    <ArrowLeft className="h-5 w-5" />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
            <button
              onClick={() => onNavigate(role === 'patient' ? 'patient-portal' : 'dashboard')}
              className="flex shrink-0 items-center rounded-lg"
              aria-label="Ir para o início"
            >
              <Brand size="sm" collapsed={canGoBack} />
            </button>
          </div>

          {/* Navegação principal do profissional (computador) */}
          {isPro && (
            <nav className="hidden items-center gap-0.5 lg:flex" aria-label="Navegação principal">
              {NAV_ITEMS.map((item) => {
                const active = isActive(item);
                return (
                  <button
                    key={item.view}
                    onClick={() => onNavigate(item.view)}
                    className={`relative rounded-full px-3.5 py-2 text-[13.5px] font-medium transition-colors ${
                      active ? 'text-ink' : 'text-slate-500 hover:text-ink'
                    }`}
                    aria-current={active ? 'page' : undefined}
                  >
                    {active && (
                      <motion.span
                        layoutId="nav-pill"
                        className="absolute inset-0 rounded-full bg-white shadow-sm ring-1 ring-slate-900/5"
                        transition={{ type: 'spring', stiffness: 420, damping: 36 }}
                      />
                    )}
                    <span className="relative flex items-center gap-1.5">
                      {item.label}
                      {item.view === 'patients' && unreadChatCount > 0 && (
                        <span className="tabular flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-copper-600 px-1 text-[11px] font-semibold text-white">
                          {unreadChatCount}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </nav>
          )}

          <div className="flex items-center gap-1.5 justify-self-end">
            {role === 'admin' && (
              <button
                onClick={() => onNavigate('admin')}
                aria-current={currentView === 'admin' ? 'page' : undefined}
                aria-label="Administração"
                title="Administração"
                className={`flex h-9 items-center gap-1.5 rounded-full px-2.5 text-[13.5px] font-medium ring-1 transition ${
                  currentView === 'admin'
                    ? 'bg-brand-800 text-white ring-brand-800'
                    : 'bg-white text-slate-700 ring-slate-900/10 hover:text-ink hover:ring-slate-900/20'
                }`}
              >
                <ShieldCheck className="h-4 w-4" />
                <span className="hidden xl:inline">Administração</span>
              </button>
            )}
            <CloudSyncIndicator />
            <AccountMenu
              role={role}
              onLogout={onLogout}
              onOpenProfile={onOpenProfile}
              onOpenBackup={() => setShowSettings(true)}
              onOpenAdmin={() => onNavigate('admin')}
            />
          </div>
        </div>
      </header>

      {/* Navegação inferior no celular/tablet (profissional) */}
      {isPro && (
        <nav
          className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-900/5 bg-white/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden print:hidden"
          aria-label="Navegação principal"
        >
          <div className="mx-auto grid max-w-xl grid-cols-6">
            {NAV_ITEMS.map((item) => {
              const active = isActive(item);
              const Icon = item.icon;
              return (
                <button
                  key={item.view}
                  onClick={() => onNavigate(item.view)}
                  className={`relative flex flex-col items-center gap-1 py-2.5 text-[10.5px] font-medium transition-colors ${
                    active ? 'text-brand-800' : 'text-slate-500'
                  }`}
                  aria-current={active ? 'page' : undefined}
                >
                  {active && (
                    <motion.span
                      layoutId="bottom-pill"
                      className="absolute inset-x-3 top-0 h-0.5 rounded-full bg-brand-700"
                      transition={{ type: 'spring', stiffness: 420, damping: 36 }}
                    />
                  )}
                  <span className="relative">
                    <Icon className="h-5 w-5" strokeWidth={active ? 2.2 : 1.8} />
                    {item.view === 'patients' && unreadChatCount > 0 && (
                      <span className="absolute -right-1.5 -top-1 h-2 w-2 rounded-full bg-copper-600 ring-2 ring-white" />
                    )}
                  </span>
                  {item.short}
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {showSettings && (
        <SettingsModal
          isOpen={showSettings}
          onClose={() => setShowSettings(false)}
          onExportBackup={onExportBackup || (() => {})}
          onImportBackup={onImportBackup || (() => {})}
        />
      )}
    </>
  );
};

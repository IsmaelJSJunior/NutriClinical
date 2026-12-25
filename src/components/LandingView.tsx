import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronDown,
  ClipboardList,
  Droplets,
  FileDown,
  Lock,
  Menu,
  MessageCircle,
  Ruler,
  ShieldCheck,
  Utensils,
  ChefHat,
  UserRoundCheck,
  X,
  EyeOff,
  Database,
  Wifi,
  BatteryFull,
  RotateCcw,
  MousePointerClick,
  Stethoscope,
  UserRound,
} from 'lucide-react';
import { Brand } from './ui/Brand';
import { CONTACT_URL } from '../config';
import {
  ScaledFrame,
  PatientPortalPreview,
  PortalNavPreview,
  PatientRow,
  AgendaRow,
  SAMPLE_PATIENTS,
  SAMPLE_AGENDA,
  SkinfoldSnippet,
  MealPlanSnippet,
  ExportSnippet,
} from './landing/AppPreviews';

interface LandingViewProps {
  onOpenNutriLogin: () => void;
  onOpenPatientLogin: () => void;
}

const EASE = [0.22, 1, 0.36, 1] as const;

// ---------------------------------------------------------------------
// Pequenos ajudantes de animação
// ---------------------------------------------------------------------
const Reveal: React.FC<{ children: React.ReactNode; delay?: number; className?: string; y?: number }> = ({
  children,
  delay = 0,
  className,
  y = 22,
}) => (
  <motion.div
    className={className}
    initial={{ opacity: 0, y }}
    whileInView={{ opacity: 1, y: 0 }}
    viewport={{ once: true, margin: '-80px' }}
    transition={{ duration: 0.8, delay, ease: EASE }}
  >
    {children}
  </motion.div>
);

const SectionHeading: React.FC<{ eyebrow: string; title: React.ReactNode; text?: string; align?: 'left' | 'center' }> = ({
  eyebrow,
  title,
  text,
  align = 'center',
}) => (
  <Reveal className={align === 'center' ? 'mx-auto max-w-2xl text-center' : 'max-w-xl'}>
    <p className="eyebrow">{eyebrow}</p>
    <h2 className="font-display mt-4 text-[34px] leading-[1.08] text-ink sm:text-5xl">{title}</h2>
    {text && <p className="mt-5 text-[17px] leading-relaxed text-slate-600">{text}</p>}
  </Reveal>
);

// ---------------------------------------------------------------------
// Barra superior da landing
// ---------------------------------------------------------------------
const NAV_LINKS = [
  ['Recursos', '#recursos'],
  ['Cálculos', '#calculos'],
  ['Como funciona', '#como-funciona'],
  ['Pacientes', '#pacientes'],
  ['Dúvidas', '#duvidas'],
] as const;

const LandingHeader: React.FC<LandingViewProps> = ({ onOpenNutriLogin, onOpenPatientLogin }) => {
  const { scrollY } = useScroll();
  const [scrolled, setScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  // Rolou para baixo → a barra sai de cena; rolou para cima → ela volta.
  useMotionValueEvent(scrollY, 'change', (y) => {
    const prev = scrollY.getPrevious() ?? 0;
    setScrolled(y > 12);
    if (menuOpen) return;
    if (y < 120) setHidden(false);
    else if (y > prev + 2) setHidden(true);
    else if (y < prev - 6) setHidden(false);
  });

  return (
    <motion.header
      initial={{ y: -24, opacity: 0 }}
      animate={hidden ? { y: '-130%', opacity: 0 } : { y: 0, opacity: 1 }}
      transition={{ duration: hidden ? 0.45 : 0.55, ease: EASE }}
      className="fixed inset-x-0 top-0 z-50 px-3 pt-3 sm:px-6"
    >
      <div
        className={`mx-auto grid h-14 max-w-6xl grid-cols-[1fr_auto] items-center gap-4 rounded-full px-2.5 transition-[background-color,box-shadow] duration-500 lg:grid-cols-[1fr_auto_1fr] ${
          scrolled ? 'bg-white/80 shadow-lg ring-1 ring-slate-900/5 backdrop-blur-xl' : 'bg-transparent'
        }`}
      >
        <a href="#topo" className="flex items-center justify-self-start rounded-full" aria-label="NutriClinical — início">
          <Brand size="sm" />
        </a>
        <nav className="hidden items-center gap-1 lg:flex" aria-label="Seções">
          {NAV_LINKS.map(([label, href]) => (
            <a
              key={href}
              href={href}
              className="rounded-full px-3.5 py-2 text-[14px] text-slate-600 transition-colors hover:text-ink"
            >
              {label}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-1.5 justify-self-end">
          <button onClick={onOpenPatientLogin} className="btn-ghost hidden px-4 py-2 sm:inline-flex">
            Sou paciente
          </button>
          <button onClick={onOpenNutriLogin} className="btn-primary px-4 py-2">
            Entrar
          </button>
          <button
            className="rounded-full p-2 text-slate-700 transition hover:bg-slate-900/5 lg:hidden"
            onClick={() => setMenuOpen((o) => !o)}
            aria-label={menuOpen ? 'Fechar menu' : 'Abrir menu'}
            aria-expanded={menuOpen}
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {menuOpen && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25, ease: EASE }}
            className="mx-auto mt-2 max-w-6xl rounded-3xl bg-white p-2 shadow-xl ring-1 ring-slate-900/5 lg:hidden"
          >
            {NAV_LINKS.map(([label, href]) => (
              <a
                key={href}
                href={href}
                onClick={() => setMenuOpen(false)}
                className="block rounded-2xl px-4 py-3 text-[15px] text-slate-700 hover:bg-slate-50"
              >
                {label}
              </a>
            ))}
            <button
              onClick={() => {
                setMenuOpen(false);
                onOpenPatientLogin();
              }}
              className="block w-full rounded-2xl px-4 py-3 text-left text-[15px] text-slate-700 hover:bg-slate-50"
            >
              Sou paciente
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.header>
  );
};

// ---------------------------------------------------------------------
// Prévia do sistema no hero: a tela "Início" real, dentro de uma janela
// ---------------------------------------------------------------------
type DemoLayout = { width: number; height: number };

/** Tamanho "de verdade" da tela mostrada: computador, tablet ou celular, conforme o espaço. */
function demoLayout(available: number): DemoLayout {
  if (available >= 960) return { width: 1280, height: 850 };
  if (available >= 600) return { width: Math.max(768, Math.round(available * 1.1)), height: 940 };
  return { width: Math.max(360, Math.round(available * 1.08)), height: 700 };
}

const HeroPreview: React.FC = () => {
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [available, setAvailable] = useState(0);
  const [start, setStart] = useState(false);
  const [ready, setReady] = useState(false);
  const [round, setRound] = useState(0);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setAvailable(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Carrega a demonstração só depois que a página já apareceu, para não atrasar a abertura
  useEffect(() => {
    const t = setTimeout(() => setStart(true), 700);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin === window.location.origin && e.source === frame.current?.contentWindow && e.data === 'nc-demo-ready') {
        setReady(true);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  // Fora da prévia, a rolagem volta a ser da página
  const release = () => frame.current?.contentWindow?.postMessage('nc-demo-idle', window.location.origin);
  useEffect(() => {
    if (!box.current) return;
    const io = new IntersectionObserver(([entry]) => !entry.isIntersecting && release());
    io.observe(box.current);
    return () => io.disconnect();
  }, []);

  const restart = () => {
    setReady(false);
    setRound((r) => r + 1);
  };

  const { width, height } = demoLayout(available);
  const scale = available ? available / width : 1;

  return (
    <motion.div
      initial={{ opacity: 0, y: 36 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 1, delay: 0.55, ease: EASE }}
      className="relative mx-auto mt-12 max-w-6xl sm:mt-14"
    >
      {/* halo simétrico atrás da janela */}
      <div
        aria-hidden
        className="absolute inset-x-[8%] -top-8 bottom-10 rounded-full bg-[radial-gradient(closest-side,rgb(143_188_174/0.4),transparent)] blur-2xl"
      />
      <div
        onMouseLeave={release}
        className="relative overflow-hidden rounded-2xl bg-cream shadow-[0_30px_80px_-30px_rgb(27_42_39/0.35)] ring-1 ring-ink/10 sm:rounded-[20px]"
      >
        {/* barra fina da janela */}
        <div className="grid h-9 grid-cols-[1fr_auto_1fr] items-center border-b border-ink/[0.07] bg-white/80 px-3.5 text-[11.5px] text-slate-500">
          <span className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-brand-500" />
            <span className="hidden sm:inline">Demonstração</span>
          </span>
          <span className="flex items-center gap-1.5 whitespace-nowrap">
            <Lock className="h-3 w-3 text-slate-400" /> nutriclinical.vercel.app
          </span>
          <button
            type="button"
            onClick={restart}
            className="flex h-8 items-center gap-1.5 justify-self-end rounded-lg px-1.5 transition hover:text-ink"
            aria-label="Recomeçar a demonstração"
          >
            <RotateCcw className="h-3 w-3" />
            <span className="hidden sm:inline">Recomeçar</span>
          </button>
        </div>

        <div ref={box} className="relative overflow-hidden" style={{ height: Math.round(height * scale) }}>
          {start && available > 0 && (
            <iframe
              key={round}
              ref={frame}
              src="/?demo=1"
              title="Demonstração interativa do NutriClinical com pacientes fictícios"
              className="absolute left-0 top-0 origin-top-left border-0"
              style={{ width, height, transform: `scale(${scale})` }}
            />
          )}
          <div
            aria-hidden
            className={`pointer-events-none absolute inset-0 flex items-center justify-center bg-cream transition-opacity duration-700 ${
              ready ? 'opacity-0' : 'opacity-100'
            }`}
          >
            <img src="/brand/logo-128.webp" alt="" className="h-12 w-12 animate-pulse" />
          </div>
        </div>
      </div>
      <p className="relative mt-5 flex items-center justify-center gap-2 text-center text-[13.5px] text-slate-500">
        <MousePointerClick className="h-4 w-4 shrink-0 text-brand-600" />
        Pode clicar: é o sistema de verdade, com pacientes fictícios.
      </p>
    </motion.div>
  );
};

const PROFESSIONS = [
  'Nutricionistas',
  'Nutrólogos',
  'Médicos',
  'Educadores físicos',
  'Clínicas multiprofissionais',
  'Nutrição esportiva',
  'Nutrição clínica hospitalar',
];

const FEATURES = [
  {
    icon: ClipboardList,
    title: 'Prontuário completo',
    text: 'Anamnese, hábitos, sintomas, exames e histórico de consultas do paciente organizados em uma linha do tempo.',
    span: 'md:col-span-2',
    visual: 'timeline',
  },
  {
    icon: Ruler,
    title: 'Avaliação antropométrica',
    text: 'Circunferências, 9 dobras cutâneas e % de gordura (Jackson & Pollock 7 dobras + Siri), calculados enquanto você digita.',
    visual: 'skinfold',
  },
  {
    icon: Utensils,
    title: 'Plano alimentar com apoio de IA',
    text: 'Um ponto de partida personalizado a partir da ficha do paciente. Você revisa, ajusta e decide o que vai para ele.',
    visual: 'ai',
  },
  {
    icon: CalendarDays,
    title: 'Agenda e retornos',
    text: 'Consultas, retornos e lembretes em um calendário simples, ligado ao prontuário de cada paciente.',
    visual: 'agenda',
  },
  {
    icon: FileDown,
    title: 'PDF e WhatsApp',
    text: 'Exporte o prontuário e o plano em PDF com sua identificação, ou copie o texto pronto para o WhatsApp.',
    visual: 'pdf',
  },
];

/** Trechos das telas reais, com dados de exemplo. */
const FeatureVisual: React.FC<{ kind: string }> = ({ kind }) => {
  if (kind === 'timeline')
    return (
      <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl bg-white ring-1 ring-slate-900/[0.06]">
        {SAMPLE_PATIENTS.slice(0, 2).map((p) => (
          <PatientRow key={p.code} p={p} />
        ))}
      </ul>
    );
  if (kind === 'skinfold') return <SkinfoldSnippet />;
  if (kind === 'ai') return <MealPlanSnippet />;
  if (kind === 'agenda')
    return (
      <div className="space-y-1 rounded-2xl bg-white p-2 ring-1 ring-slate-900/[0.06]">
        {SAMPLE_AGENDA.map((a) => (
          <AgendaRow key={a.time} a={a} />
        ))}
      </div>
    );
  return <ExportSnippet />;
};

const FORMULAS = [
  {
    name: 'Harris-Benedict',
    use: 'Taxa metabólica basal',
    expr: '655,1 + 9,563P + 1,85A − 4,676I',
    note: 'Equação feminina · fatores de atividade e injúria',
  },
  {
    name: 'Jackson & Pollock + Siri',
    use: '% de gordura corporal',
    expr: 'DC = 1,097 − 0,00046971·Σ7 + …',
    note: '7 dobras, por sexo e idade',
  },
  {
    name: 'Chumlea',
    use: 'Peso e altura estimados',
    expr: 'Peso = (AJ·a) + (CB·b) − c',
    note: 'Tabela completa por sexo, etnia e idade',
  },
  {
    name: 'Terapia enteral',
    use: 'Vazão da dieta',
    expr: 'GET ÷ densidade ÷ horas',
    note: 'Densidade e tempo de infusão configuráveis',
  },
];

const STEPS = [
  {
    title: 'Receba seu acesso',
    text: 'O administrador da plataforma cria sua conta. Você entra com e-mail e senha e personaliza seu perfil.',
  },
  {
    title: 'Atenda e registre',
    text: 'Preencha a ficha durante a consulta. IMC, % de gordura e meta calórica são calculados na hora.',
  },
  {
    title: 'Entregue e acompanhe',
    text: 'O paciente recebe um código de acesso ao portal, segue o plano e conversa com você pelo chat.',
  },
];

const FAQ = [
  {
    q: 'Quem pode usar a plataforma?',
    a: 'Nutricionistas e outros profissionais de saúde que acompanham a alimentação dos pacientes, como nutrólogos, médicos e educadores físicos. Cada conta é criada pelo administrador da plataforma.',
  },
  {
    q: 'Um profissional consegue ver os pacientes de outro?',
    a: 'Não. Cada profissional enxerga apenas os próprios pacientes. Essa separação é feita dentro do banco de dados, com regras de acesso por usuário, e não apenas escondendo informações na tela.',
  },
  {
    q: 'A inteligência artificial substitui a minha conduta?',
    a: 'Não. A IA gera uma sugestão de plano a partir da ficha, como ponto de partida. Você revisa, edita e decide o que entregar. Quando a IA está indisponível, o sistema avisa claramente que o conteúdo é um modelo genérico.',
  },
  {
    q: 'As fórmulas usadas nos cálculos são exibidas?',
    a: 'Sim. A calculadora mostra a equação aplicada em cada resultado, para que você confira os valores e saiba exatamente de onde vem cada número.',
  },
  {
    q: 'Como o paciente acessa o portal?',
    a: 'Ao cadastrar o paciente, você define um código de acesso e uma senha. Com eles, o paciente entra pelo botão “Sou paciente” no celular ou no computador.',
  },
  {
    q: 'Como faço para ter uma conta?',
    a: 'As contas de profissional não são abertas ao público: elas são liberadas pelo administrador da plataforma. Se você já recebeu seus dados de acesso, é só clicar em “Entrar”.',
  },
];

const FaqItem: React.FC<{ q: string; a: string; open: boolean; onToggle: () => void }> = ({ q, a, open, onToggle }) => (
  <div className="border-b border-slate-900/[0.08]">
    <button onClick={onToggle} className="flex w-full items-center justify-between gap-6 py-6 text-left" aria-expanded={open}>
      <span className="text-[17px] font-medium text-ink">{q}</span>
      <motion.span animate={{ rotate: open ? 180 : 0 }} transition={{ duration: 0.35, ease: EASE }} className="shrink-0">
        <ChevronDown className="h-5 w-5 text-slate-400" />
      </motion.span>
    </button>
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.4, ease: EASE }}
          className="overflow-hidden"
        >
          <p className="max-w-2xl pb-6 text-[15.5px] leading-relaxed text-slate-600">{a}</p>
        </motion.div>
      )}
    </AnimatePresence>
  </div>
);

/** Linha que se desenha conforme a pessoa rola a seção "Como funciona". */
const StepsLine: React.FC<{ target: React.RefObject<HTMLDivElement | null> }> = ({ target }) => {
  const { scrollYProgress } = useScroll({ target, offset: ['start 75%', 'end 60%'] });
  const scaleX = useSpring(scrollYProgress, { stiffness: 90, damping: 24 });
  return (
    <div className="absolute left-[16.66%] right-[16.66%] top-6 hidden h-px bg-slate-900/10 md:block">
      <motion.div style={{ scaleX }} className="h-full origin-left bg-brand-600" />
    </div>
  );
};

// ---------------------------------------------------------------------
// Página
// ---------------------------------------------------------------------
export const LandingView: React.FC<LandingViewProps> = ({ onOpenNutriLogin, onOpenPatientLogin }) => {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const stepsRef = useRef<HTMLDivElement>(null);

  return (
    <div id="topo" className="relative w-full overflow-x-clip bg-cream text-slate-900">
      <LandingHeader onOpenNutriLogin={onOpenNutriLogin} onOpenPatientLogin={onOpenPatientLogin} />

      {/* HERO */}
      <section className="relative">
        {/* textura sutil de pontos no fundo */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.5] [mask-image:radial-gradient(70%_60%_at_50%_30%,black,transparent)]"
          style={{
            backgroundImage: 'radial-gradient(rgb(27 42 39 / 0.07) 1px, transparent 1px)',
            backgroundSize: '22px 22px',
          }}
        />
        <div className="relative px-5 pb-20 pt-[88px] sm:px-6 sm:pt-[104px] lg:pb-28">
          <div className="mx-auto max-w-3xl text-center">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, delay: 0.2, ease: EASE }}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-brand-200/80 bg-gradient-to-b from-white to-brand-50 py-1 pl-1 pr-3.5 text-[12.5px] font-medium text-brand-800 shadow-sm sm:text-[13.5px]"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-800 text-white">
                <Stethoscope className="h-3.5 w-3.5" />
              </span>
              Feito para profissionais de saúde
            </motion.div>

            <h1 className="font-display mt-5 text-[44px] leading-[1.02] text-ink sm:text-[64px] lg:text-[76px]">
              <span className="block overflow-hidden pb-1">
                <motion.span
                  className="block"
                  initial={{ y: '105%' }}
                  animate={{ y: 0 }}
                  transition={{ duration: 1, delay: 0.3, ease: EASE }}
                >
                  O consultório inteiro,
                </motion.span>
              </span>
              <span className="block overflow-hidden pb-2">
                <motion.span
                  className="block italic text-brand-700"
                  initial={{ y: '105%' }}
                  animate={{ y: 0 }}
                  transition={{ duration: 1, delay: 0.42, ease: EASE }}
                >
                  num só lugar.
                </motion.span>
              </span>
            </h1>

            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.9, delay: 0.6, ease: EASE }}
              className="mx-auto mt-6 max-w-[38rem] text-[18px] leading-relaxed text-slate-600"
            >
              Prontuário, avaliação física, cálculos clínicos, plano alimentar com apoio de IA, agenda e um portal para o
              paciente acompanhar tudo.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.9, delay: 0.75, ease: EASE }}
              className="mt-9 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center"
            >
              <button
                onClick={onOpenNutriLogin}
                className="group relative flex h-14 cursor-pointer items-center justify-between gap-4 overflow-hidden rounded-full bg-gradient-to-b from-brand-700 to-brand-900 pl-6 pr-2 text-[15px] font-semibold text-white shadow-[0_14px_30px_-12px_rgb(27_66_58/0.65),inset_0_1px_0_rgb(255_255_255/0.18)] transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_20px_36px_-12px_rgb(27_66_58/0.7),inset_0_1px_0_rgb(255_255_255/0.18)] active:translate-y-0 active:scale-[0.99] sm:w-[272px]"
              >
                Entrar como profissional
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 transition-colors duration-300 group-hover:bg-white group-hover:text-brand-800">
                  <ArrowRight className="h-[18px] w-[18px]" />
                </span>
              </button>
              <button
                onClick={onOpenPatientLogin}
                className="group flex h-14 cursor-pointer items-center justify-between gap-4 rounded-full bg-white pl-6 pr-2 text-[15px] font-semibold text-ink shadow-[0_10px_24px_-14px_rgb(27_42_39/0.35)] ring-1 ring-brand-900/10 transition duration-300 hover:-translate-y-0.5 hover:ring-brand-600/40 active:translate-y-0 active:scale-[0.99] sm:w-[272px]"
              >
                Sou paciente
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700 transition-colors duration-300 group-hover:bg-brand-800 group-hover:text-white">
                  <UserRound className="h-[18px] w-[18px]" />
                </span>
              </button>
            </motion.div>

            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 1, delay: 1 }}
              className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[13.5px] text-slate-500"
            >
              {['Dados separados por profissional', 'Fórmulas visíveis', 'Funciona no celular'].map((t) => (
                <span key={t} className="inline-flex items-center gap-1.5">
                  <Check className="h-4 w-4 text-brand-600" />
                  {t}
                </span>
              ))}
            </motion.div>
          </div>

          <HeroPreview />
        </div>
      </section>

      {/* FAIXA DE PROFISSÕES */}
      <section aria-label="Para quem é" className="border-y border-slate-900/[0.06] bg-white/50 py-6">
        <div className="relative overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_12%,black_88%,transparent)]">
          <motion.div
            className="flex w-max gap-12 pr-12"
            animate={{ x: ['0%', '-50%'] }}
            transition={{ duration: 38, ease: 'linear', repeat: Infinity }}
          >
            {[...PROFESSIONS, ...PROFESSIONS].map((p, i) => (
              <span key={i} className="flex items-center gap-12 whitespace-nowrap font-display text-[22px] text-slate-400">
                {p}
                <span className="h-1.5 w-1.5 rounded-full bg-copper-300" />
              </span>
            ))}
          </motion.div>
        </div>
      </section>

      {/* RECURSOS */}
      <section id="recursos" className="scroll-mt-24 px-5 py-24 sm:px-6 sm:py-32">
        <div className="mx-auto max-w-6xl">
          <SectionHeading
            eyebrow="Recursos"
            title={
              <>
                Tudo o que a consulta pede,
                <br className="hidden sm:block" /> sem trocar de ferramenta.
              </>
            }
            text="Do primeiro atendimento ao retorno, cada etapa conversa com a próxima: a ficha alimenta os cálculos, os cálculos alimentam o plano, e o plano chega ao paciente."
          />

          <div className="mt-16 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f, i) => (
              <Reveal key={f.title} delay={(i % 3) * 0.08} className={f.span}>
                <motion.article
                  whileHover={{ y: -4 }}
                  transition={{ type: 'spring', stiffness: 300, damping: 24 }}
                  className="card flex h-full flex-col p-7"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                    <f.icon className="h-5 w-5" strokeWidth={1.8} />
                  </div>
                  <h3 className="mt-5 text-[19px] font-semibold tracking-tight text-ink">{f.title}</h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-slate-600">{f.text}</p>
                  <div className="mt-auto pt-6">
                    <FeatureVisual kind={f.visual} />
                  </div>
                </motion.article>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* CÁLCULOS */}
      <section id="calculos" className="scroll-mt-24 px-5 pb-24 sm:px-6 sm:pb-32">
        <div className="mx-auto grid max-w-6xl gap-14 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
          <div>
            <SectionHeading
              align="left"
              eyebrow="Cálculos clínicos"
              title={
                <>
                  Números que você <em className="text-brand-700">confere</em>, não que você precisa adivinhar.
                </>
              }
              text="Cada resultado mostra a equação usada. A calculadora cobre gasto energético, composição corporal, estimativas para pacientes acamados e terapia nutricional enteral."
            />
            <Reveal delay={0.15}>
              <ul className="mt-8 space-y-3 text-[15px] text-slate-700">
                {['Vírgula ou ponto: os campos aceitam os dois', 'Altura em metros convertida automaticamente', 'Sem valores “escondidos”: falta dado, o sistema avisa'].map(
                  (t) => (
                    <li key={t} className="flex items-start gap-3">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-800">
                        <Check className="h-3 w-3" strokeWidth={3} />
                      </span>
                      {t}
                    </li>
                  )
                )}
              </ul>
            </Reveal>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {FORMULAS.map((f, i) => (
              <Reveal key={f.name} delay={0.08 * i}>
                <div className="card relative h-full overflow-hidden p-6">
                  <div className="text-[12px] font-medium uppercase tracking-[0.12em] text-copper-700">{f.use}</div>
                  <div className="mt-2 font-display text-[22px] text-ink">{f.name}</div>
                  <div className="mt-4 overflow-x-auto rounded-xl bg-slate-50 px-3 py-2.5 font-mono text-[12px] whitespace-nowrap text-slate-700 ring-1 ring-slate-900/5">
                    {f.expr}
                  </div>
                  <div className="mt-3 text-[13px] text-slate-500">{f.note}</div>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* COMO FUNCIONA */}
      <section id="como-funciona" className="scroll-mt-24 bg-white/60 px-5 py-24 sm:px-6 sm:py-32">
        <div className="mx-auto max-w-6xl">
          <SectionHeading eyebrow="Como funciona" title="Três passos até o primeiro paciente acompanhado." />
          <div ref={stepsRef} className="relative mt-20 grid gap-12 md:grid-cols-3 md:gap-8">
            <StepsLine target={stepsRef} />
            {STEPS.map((s, i) => (
              <Reveal key={s.title} delay={i * 0.12} className="relative text-center">
                <div className="relative mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-white font-display text-xl text-brand-800 shadow-md ring-1 ring-slate-900/5">
                  {i + 1}
                </div>
                <h3 className="mt-6 text-[19px] font-semibold tracking-tight text-ink">{s.title}</h3>
                <p className="mx-auto mt-2 max-w-xs text-[15px] leading-relaxed text-slate-600">{s.text}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* PORTAL DO PACIENTE */}
      <section id="pacientes" className="scroll-mt-24 overflow-x-clip px-5 py-24 sm:px-6 sm:py-32">
        <div className="mx-auto grid max-w-6xl gap-14 lg:grid-cols-2 lg:gap-16">
          <div className="order-2 lg:order-1">
            <PhoneMockup />
          </div>
          <div className="order-1 lg:sticky lg:top-[max(24px,calc((100svh-640px)/2))] lg:order-2 lg:self-start">
            <SectionHeading
              align="left"
              eyebrow="Portal do paciente"
              title="Seu paciente sai da consulta com o plano no bolso."
              text="Com um código de acesso e uma senha, o paciente acompanha a evolução, consulta o plano do dia, registra a água, envia fotos e tira dúvidas com você."
            />
            <Reveal delay={0.15}>
              <div className="mt-10 grid grid-cols-2 gap-4">
                {[
                  { icon: Droplets, t: 'Meta de água', d: 'Calculada pelo peso, registrada copo a copo' },
                  { icon: MessageCircle, t: 'Chat direto', d: 'Mensagens e fotos com o profissional' },
                  { icon: UserRoundCheck, t: 'Evolução', d: 'Peso, medidas e fotos por consulta' },
                  { icon: ChefHat, t: 'Receitas', d: 'Ideias saudáveis com o que tem em casa' },
                ].map(({ icon: Icon, t, d }) => (
                  <div key={t} className="rounded-2xl bg-white/70 p-4 ring-1 ring-slate-900/5">
                    <Icon className="h-5 w-5 text-brand-700" strokeWidth={1.8} />
                    <div className="mt-3 text-[15px] font-medium text-ink">{t}</div>
                    <div className="mt-1 text-[13.5px] leading-snug text-slate-500">{d}</div>
                  </div>
                ))}
              </div>
            </Reveal>
            <Reveal delay={0.25}>
              <button onClick={onOpenPatientLogin} className="btn-secondary mt-8">
                Já sou paciente <ArrowUpRight className="h-4 w-4" />
              </button>
            </Reveal>
          </div>
        </div>
      </section>

      {/* SEGURANÇA */}
      <section className="px-3 sm:px-6">
        <div className="relative mx-auto max-w-6xl overflow-hidden rounded-[36px] bg-ink px-6 py-20 text-white sm:px-14 sm:py-24">
          <div
            aria-hidden
            className="absolute -right-32 -top-32 h-96 w-96 rounded-full bg-[radial-gradient(closest-side,rgb(95_156_139/0.35),transparent)]"
          />
          <div
            aria-hidden
            className="absolute -bottom-40 -left-24 h-96 w-96 rounded-full bg-[radial-gradient(closest-side,rgb(194_118_59/0.18),transparent)]"
          />
          <div className="relative grid gap-14 lg:grid-cols-[0.9fr_1.1fr]">
            <Reveal>
              <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-brand-300">Privacidade</p>
              <h2 className="font-display mt-4 text-[34px] leading-[1.08] sm:text-5xl">
                Dados de saúde pedem cuidado de verdade.
              </h2>
              <p className="mt-5 max-w-md text-[16.5px] leading-relaxed text-white/70">
                A plataforma foi construída para que cada informação chegue apenas a quem deve recebê-la.
              </p>
            </Reveal>
            <div className="grid gap-x-10 gap-y-9 sm:grid-cols-2">
              {[
                { icon: Database, t: 'Isolamento por profissional', d: 'Regras de acesso no próprio banco de dados garantem que cada profissional veja só os seus pacientes.' },
                { icon: Lock, t: 'Fotos em pasta privada', d: 'Imagens de evolução e do chat ficam em armazenamento privado, abertas por links temporários.' },
                { icon: EyeOff, t: 'Senhas nunca expostas', d: 'Senhas não são guardadas nos prontuários nem exibidas na tela depois de criadas.' },
                { icon: ShieldCheck, t: 'Acesso controlado', d: 'Contas de profissional são liberadas e desativadas pelo administrador da plataforma.' },
              ].map(({ icon: Icon, t, d }, i) => (
                <Reveal key={t} delay={0.08 * i}>
                  <Icon className="h-5 w-5 text-brand-300" strokeWidth={1.8} />
                  <div className="mt-4 text-[16px] font-medium">{t}</div>
                  <p className="mt-1.5 text-[14.5px] leading-relaxed text-white/60">{d}</p>
                </Reveal>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* DÚVIDAS */}
      <section id="duvidas" className="scroll-mt-24 px-5 py-24 sm:px-6 sm:py-32">
        <div className="mx-auto grid max-w-6xl gap-12 lg:grid-cols-[0.8fr_1.2fr]">
          <SectionHeading align="left" eyebrow="Dúvidas" title="Perguntas frequentes" />
          <Reveal delay={0.1}>
            <div className="border-t border-slate-900/[0.08]">
              {FAQ.map((f, i) => (
                <FaqItem key={f.q} q={f.q} a={f.a} open={openFaq === i} onToggle={() => setOpenFaq(openFaq === i ? null : i)} />
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      {/* CHAMADA FINAL */}
      <section className="px-5 pb-24 sm:px-6">
        <Reveal>
          <div className="relative mx-auto max-w-6xl overflow-hidden rounded-[36px] bg-brand-100 px-6 py-16 text-center sm:px-12 sm:py-20">
            <img src="/brand/logo-128.webp" alt="" aria-hidden className="relative mx-auto mb-6 h-16 w-16 rounded-full bg-white p-1" />
            <h2 className="font-display relative mx-auto max-w-2xl text-[34px] leading-[1.08] text-ink sm:text-5xl">
              Pronto para atender com mais calma?
            </h2>
            <p className="relative mx-auto mt-4 max-w-lg text-[16.5px] text-slate-600">
              Entre com os dados de acesso que você recebeu do administrador da plataforma.
            </p>
            <div className="relative mt-9 flex flex-col justify-center gap-3 sm:flex-row">
              <button onClick={onOpenNutriLogin} className="btn-primary px-6 py-3.5 text-[15px]">
                Entrar como profissional <ArrowRight className="h-4 w-4" />
              </button>
              {CONTACT_URL && (
                <a href={CONTACT_URL} target="_blank" rel="noopener noreferrer" className="btn-secondary px-6 py-3.5 text-[15px]">
                  Solicitar acesso <ArrowUpRight className="h-4 w-4" />
                </a>
              )}
            </div>
          </div>
        </Reveal>
      </section>

      {/* RODAPÉ */}
      <footer className="border-t border-slate-900/[0.06] px-5 py-10 sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
          <div>
            <Brand size="sm" />
            <p className="mt-3 max-w-sm text-[13px] text-slate-500">
              Ferramenta de apoio ao profissional de saúde. Não substitui a avaliação e o julgamento clínico.
            </p>
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-[13.5px] text-slate-500">
            <button onClick={onOpenNutriLogin} className="py-2 hover:text-ink">Área do profissional</button>
            <button onClick={onOpenPatientLogin} className="py-2 hover:text-ink">Portal do paciente</button>
            <span>© {new Date().getFullYear()} NutriClinical</span>
          </div>
        </div>
      </footer>
    </div>
  );
};

// ---------------------------------------------------------------------
// Celular com a tela real do portal do paciente
// ---------------------------------------------------------------------
const PHONE_W = 286;
const PHONE_H = 610;
const BEZEL = 5;
const STATUS_H = 30;

/**
 * O celular fica parado no centro da tela enquanto o conteúdo dele rola junto
 * com a página, pixel por pixel, até o fim. Só depois a página segue.
 */
const PhoneMockup: React.FC = () => {
  const track = useRef<HTMLDivElement>(null);
  const phone = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const [distance, setDistance] = useState(0);
  const y = useMotionValue(0);
  const bar = useTransform(y, (v) => (distance ? `${(-v / distance) * 100}%` : '0%'));
  const { scrollY } = useScroll();

  // Quanto falta de conteúdo abaixo da tela do celular = quanto ele precisa rolar
  useLayoutEffect(() => {
    const measure = () => {
      if (content.current && viewport.current) {
        setDistance(Math.max(0, content.current.offsetHeight - viewport.current.clientHeight));
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (content.current) ro.observe(content.current);
    return () => ro.disconnect();
  }, []);

  // A distância entre o começo do trilho e o celular é exatamente o quanto a página já rolou aqui
  const sync = () => {
    if (!track.current || !phone.current) return;
    const moved = phone.current.getBoundingClientRect().top - track.current.getBoundingClientRect().top;
    y.set(-Math.min(distance, Math.max(0, moved)));
  };
  useMotionValueEvent(scrollY, 'change', sync);
  useEffect(sync, [distance]);

  return (
    <div ref={track} className="relative mx-auto" style={{ width: PHONE_W, height: PHONE_H + distance }}>
      <div
        ref={phone}
        className="sticky"
        style={{ height: PHONE_H, top: `max(12px, calc((100svh - ${PHONE_H}px) / 2))` }}
      >
        <div
          aria-hidden
          className="absolute -inset-x-16 inset-y-8 rounded-full bg-[radial-gradient(closest-side,rgb(143_188_174/0.5),transparent)] blur-2xl"
        />
        {/* botões laterais */}
        <span aria-hidden className="absolute -right-[2.5px] top-[118px] h-[74px] w-[3px] rounded-r-sm bg-[#3b4a47]" />
        <span aria-hidden className="absolute -right-[2.5px] top-[212px] h-[44px] w-[3px] rounded-r-sm bg-[#3b4a47]" />

        {/* corpo: moldura fina e cantos curvos */}
        <div
          className="relative h-full rounded-[38px] bg-[#10191a] shadow-2xl ring-1 ring-[#4a5a57]"
          style={{ padding: BEZEL }}
        >
          <div className="relative h-full overflow-hidden rounded-[33px] bg-cream">
            {/* barra de status + câmera (furo pequeno no centro) */}
            <div
              aria-hidden
              className="relative z-10 flex items-center justify-between bg-cream px-5 text-[10.5px] font-semibold text-ink"
              style={{ height: STATUS_H }}
            >
              <span className="tabular">9:41</span>
              <span className="absolute left-1/2 top-[9px] flex h-[11px] w-[11px] -translate-x-1/2 items-center justify-center rounded-full bg-[#0b1112]">
                <span className="h-[4px] w-[4px] rounded-full bg-[#25363d]" />
              </span>
              <span className="flex items-center gap-1">
                <Wifi className="h-3 w-3" strokeWidth={2.4} />
                <BatteryFull className="h-3.5 w-3.5" strokeWidth={2} />
              </span>
            </div>

            <div className="relative z-10 border-b border-slate-900/[0.05]">
              <ScaledFrame width={390}>
                <PortalNavPreview />
              </ScaledFrame>
            </div>

            <div ref={viewport} className="absolute inset-x-0 bottom-0 overflow-hidden" style={{ top: STATUS_H + 41 }}>
              <motion.div ref={content} style={{ y }} className="will-change-transform">
                <ScaledFrame width={390}>
                  <PatientPortalPreview />
                </ScaledFrame>
              </motion.div>
              {/* barrinha de rolagem */}
              <div aria-hidden className="absolute bottom-6 right-[3px] top-3 w-[2.5px]">
                <motion.div className="relative h-[72%]" style={{ y: 0 }}>
                  <motion.span style={{ top: bar }} className="absolute left-0 h-[38%] w-full rounded-full bg-slate-900/20" />
                </motion.div>
              </div>
            </div>
            <span aria-hidden className="absolute bottom-1.5 left-1/2 z-10 h-[3px] w-20 -translate-x-1/2 rounded-full bg-ink/60" />
          </div>
        </div>
      </div>
    </div>
  );
};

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
  Stethoscope,
  UserRound,
} from 'lucide-react';
import { MiniDemo } from './landing/MiniDemo';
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
    <h2 className="font-display mt-1.5 text-[25px] leading-[1.15] text-ink sm:text-[34px]">{title}</h2>
    {text && <p className="mt-2.5 text-[15.5px] leading-relaxed text-slate-600">{text}</p>}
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
// Prévia do sistema no hero: amostra simples, só para ver o visual
// ---------------------------------------------------------------------
const HeroPreview: React.FC = () => (
  <motion.div
    initial={{ opacity: 0, y: 40, scale: 0.98 }}
    animate={{ opacity: 1, y: 0, scale: 1 }}
    transition={{ duration: 1.1, delay: 0.68, ease: EASE }}
    className="mx-auto mt-7 max-w-4xl sm:mt-8"
  >
    <MiniDemo />
  </motion.div>
);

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
    <button onClick={onToggle} className="flex w-full items-center justify-between gap-4 py-3.5 text-left" aria-expanded={open}>
      <span className="text-[15.5px] font-medium text-ink">{q}</span>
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
          <p className="max-w-2xl pb-4 text-[14.5px] leading-relaxed text-slate-600">{a}</p>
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
    <div className="absolute left-[16.66%] right-[16.66%] top-5 hidden h-px bg-slate-900/10 md:block">
      <motion.div style={{ scaleX }} className="h-full origin-left bg-brand-600" />
    </div>
  );
};

// ---------------------------------------------------------------------
// Página
// ---------------------------------------------------------------------
export const LandingView: React.FC<LandingViewProps> = ({ onOpenNutriLogin, onOpenPatientLogin }) => {
  const [openFaq, setOpenFaq] = useState<number | null>(null);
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
        <div className="relative px-4 pb-10 pt-[80px] sm:px-6 sm:pt-[88px] sm:pb-12">
          <div className="mx-auto max-w-3xl text-center">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, delay: 0.1, ease: EASE }}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-brand-200/80 bg-gradient-to-b from-white to-brand-50 py-1 pl-1 pr-3.5 text-[12.5px] font-medium text-brand-800 shadow-sm sm:text-[13.5px]"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-800 text-white">
                <Stethoscope className="h-3.5 w-3.5" />
              </span>
              Feito para profissionais da saúde
            </motion.div>

            <h1 className="font-display mt-3.5 text-[32px] leading-[1.1] text-ink min-[360px]:text-[35px] sm:text-[52px] lg:text-[58px]">
              <span className="block overflow-hidden pb-1">
                <motion.span
                  className="block"
                  initial={{ y: '105%' }}
                  animate={{ y: 0 }}
                  transition={{ duration: 1, delay: 0.18, ease: EASE }}
                >
                  O consultório inteiro,
                </motion.span>
              </span>
              <span className="block overflow-hidden pb-2">
                <motion.span
                  className="block text-brand-700"
                  initial={{ y: '105%' }}
                  animate={{ y: 0 }}
                  transition={{ duration: 1, delay: 0.28, ease: EASE }}
                >
                  num só lugar.
                </motion.span>
              </span>
            </h1>

            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.9, delay: 0.42, ease: EASE }}
              className="mx-auto mt-3 max-w-[38rem] text-[16px] leading-relaxed sm:text-[17px] text-slate-600"
            >
              Prontuário, avaliação física, cálculos clínicos, plano alimentar com apoio de IA, agenda e um portal para o
              paciente acompanhar tudo.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.9, delay: 0.54, ease: EASE }}
              className="mt-5 flex flex-col items-stretch justify-center gap-2.5 sm:flex-row sm:items-center"
            >
              <button
                onClick={onOpenNutriLogin}
                className="group relative flex h-[50px] cursor-pointer items-center justify-between gap-4 overflow-hidden rounded-full bg-gradient-to-b from-brand-700 to-brand-900 pl-6 pr-2 text-[15px] font-semibold text-white shadow-[0_14px_30px_-12px_rgb(27_66_58/0.65),inset_0_1px_0_rgb(255_255_255/0.18)] transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_20px_36px_-12px_rgb(27_66_58/0.7),inset_0_1px_0_rgb(255_255_255/0.18)] active:translate-y-0 active:scale-[0.99] sm:w-[272px]"
              >
                Entrar como profissional
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 transition-colors duration-300 group-hover:bg-white group-hover:text-brand-800">
                  <ArrowRight className="h-[18px] w-[18px]" />
                </span>
              </button>
              <button
                onClick={onOpenPatientLogin}
                className="group flex h-[50px] cursor-pointer items-center justify-between gap-4 rounded-full bg-white pl-6 pr-2 text-[15px] font-semibold text-ink shadow-[0_10px_24px_-14px_rgb(27_42_39/0.35)] ring-1 ring-brand-900/10 transition duration-300 hover:-translate-y-0.5 hover:ring-brand-600/40 active:translate-y-0 active:scale-[0.99] sm:w-[272px]"
              >
                Sou paciente
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700 transition-colors duration-300 group-hover:bg-brand-800 group-hover:text-white">
                  <UserRound className="h-[18px] w-[18px]" />
                </span>
              </button>
            </motion.div>

            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 1, delay: 0.72 }}
              className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-[13px] text-slate-500"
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
      <section aria-label="Para quem é" className="border-y border-slate-900/[0.06] bg-white/50 py-3">
        <div className="relative overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_12%,black_88%,transparent)]">
          <motion.div
            className="flex w-max gap-8 pr-8"
            animate={{ x: ['0%', '-50%'] }}
            transition={{ duration: 38, ease: 'linear', repeat: Infinity }}
          >
            {[...PROFESSIONS, ...PROFESSIONS].map((p, i) => (
              <span key={i} className="flex items-center gap-8 whitespace-nowrap text-[15px] font-medium text-slate-500">
                {p}
                <span className="h-1.5 w-1.5 rounded-full bg-copper-300" />
              </span>
            ))}
          </motion.div>
        </div>
      </section>

      {/* RECURSOS */}
      <section id="recursos" className="scroll-mt-16 px-4 py-11 sm:px-6 sm:py-14">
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

          <div className="mt-7 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f, i) => (
              <Reveal key={f.title} delay={(i % 3) * 0.08} className={`min-w-0 ${f.span ?? ''}`}>
                <motion.article
                  whileHover={{ y: -4 }}
                  transition={{ type: 'spring', stiffness: 300, damping: 24 }}
                  className="card flex h-full min-w-0 flex-col p-4 sm:p-5"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                      <f.icon className="h-[18px] w-[18px]" strokeWidth={1.8} />
                    </div>
                    <h3 className="min-w-0 text-[17px] font-semibold leading-snug tracking-tight text-ink">{f.title}</h3>
                  </div>
                  <p className="mt-2.5 text-[14.5px] leading-relaxed text-slate-600">{f.text}</p>
                  <div className={`mt-auto min-w-0 pt-3.5 ${['ai', 'agenda', 'pdf'].includes(f.visual) ? 'hidden md:block' : ''}`}>
                    <FeatureVisual kind={f.visual} />
                  </div>
                </motion.article>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* CÁLCULOS */}
      <section id="calculos" className="scroll-mt-16 px-4 pb-11 sm:px-6 sm:pb-14">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-6 lg:grid-cols-[0.9fr_1.1fr] lg:items-center lg:gap-10">
          <div>
            <SectionHeading
              align="left"
              eyebrow="Cálculos clínicos"
              title={
                <>
                  Números que você <span className="text-brand-700">confere</span>, não que você precisa adivinhar.
                </>
              }
              text="Cada resultado mostra a equação usada. A calculadora cobre gasto energético, composição corporal, estimativas para pacientes acamados e terapia nutricional enteral."
            />
            <Reveal delay={0.15}>
              <ul className="mt-4 space-y-2 text-[14.5px] text-slate-700">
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

          <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
            {FORMULAS.map((f, i) => (
              <Reveal key={f.name} delay={0.08 * i} className="min-w-0">
                <div className="card relative h-full overflow-hidden p-4">
                  <div className="text-[12.5px] font-medium text-copper-700">{f.use}</div>
                  <div className="mt-0.5 text-[17px] font-semibold text-ink">{f.name}</div>
                  <div className="mt-2.5 break-words rounded-lg bg-slate-50 px-3 py-2 text-[12.5px] text-slate-700 ring-1 ring-slate-900/5">
                    {f.expr}
                  </div>
                  <div className="mt-2 text-[12.5px] text-slate-500">{f.note}</div>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* COMO FUNCIONA */}
      <section id="como-funciona" className="scroll-mt-16 bg-white/60 px-4 py-11 sm:px-6 sm:py-14">
        <div className="mx-auto max-w-6xl">
          <SectionHeading eyebrow="Como funciona" title="Três passos até o primeiro paciente acompanhado." />
          <div ref={stepsRef} className="relative mt-7 grid grid-cols-1 gap-5 md:grid-cols-3 md:gap-8">
            <StepsLine target={stepsRef} />
            {STEPS.map((s, i) => (
              <Reveal key={s.title} delay={i * 0.12} className="relative flex min-w-0 gap-3.5 md:block md:text-center">
                <div className="relative flex h-9 w-9 shrink-0 md:mx-auto md:h-10 md:w-10 items-center justify-center rounded-full bg-white text-[16px] font-semibold text-brand-800 shadow-md ring-1 ring-slate-900/5">
                  {i + 1}
                </div>
                <div className="min-w-0">
                  <h3 className="text-[17px] font-semibold tracking-tight text-ink md:mt-3">{s.title}</h3>
                  <p className="mt-1 text-[14.5px] leading-relaxed text-slate-600 md:mx-auto md:max-w-xs">{s.text}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* PORTAL DO PACIENTE */}
      <section id="pacientes" className="scroll-mt-16 overflow-x-clip px-4 py-11 sm:px-6 sm:py-14">
        <div className="mx-auto grid max-w-5xl grid-cols-1 gap-7 lg:grid-cols-2 lg:gap-12">
          <div className="order-2 lg:order-1">
            <PhoneMockup />
          </div>
          <div className="order-1 min-w-0 lg:sticky lg:top-[max(24px,calc((100svh-480px)/2))] lg:order-2 lg:self-start">
            <SectionHeading
              align="left"
              eyebrow="Portal do paciente"
              title="Seu paciente sai da consulta com o plano no bolso."
              text="Com um código de acesso e uma senha, o paciente acompanha a evolução, consulta o plano do dia, registra a água, envia fotos e tira dúvidas com você."
            />
            <Reveal delay={0.15}>
              <div className="mt-5 grid grid-cols-2 gap-2.5">
                {[
                  { icon: Droplets, t: 'Meta de água', d: 'Calculada pelo peso, registrada copo a copo' },
                  { icon: MessageCircle, t: 'Chat direto', d: 'Mensagens e fotos com o profissional' },
                  { icon: UserRoundCheck, t: 'Evolução', d: 'Peso, medidas e fotos por consulta' },
                  { icon: ChefHat, t: 'Receitas', d: 'Ideias saudáveis com o que tem em casa' },
                ].map(({ icon: Icon, t, d }) => (
                  <div key={t} className="min-w-0 rounded-2xl bg-white/70 p-3 ring-1 ring-slate-900/5">
                    <Icon className="h-5 w-5 text-brand-700" strokeWidth={1.8} />
                    <div className="mt-1.5 text-[14.5px] font-medium text-ink">{t}</div>
                    <div className="mt-0.5 text-[13px] leading-snug text-slate-500">{d}</div>
                  </div>
                ))}
              </div>
            </Reveal>
            <Reveal delay={0.25}>
              <button onClick={onOpenPatientLogin} className="btn-secondary mt-5">
                Já sou paciente <ArrowUpRight className="h-4 w-4" />
              </button>
            </Reveal>
          </div>
        </div>
      </section>

      {/* SEGURANÇA */}
      <section className="px-3 sm:px-6">
        <div className="relative mx-auto max-w-6xl overflow-hidden rounded-3xl bg-ink px-5 py-8 text-white sm:px-10 sm:py-10">
          <div
            aria-hidden
            className="absolute -right-32 -top-32 h-96 w-96 rounded-full bg-[radial-gradient(closest-side,rgb(95_156_139/0.35),transparent)]"
          />
          <div
            aria-hidden
            className="absolute -bottom-40 -left-24 h-96 w-96 rounded-full bg-[radial-gradient(closest-side,rgb(194_118_59/0.18),transparent)]"
          />
          <div className="relative grid grid-cols-1 gap-6 lg:grid-cols-[0.8fr_1.2fr] lg:gap-10">
            <Reveal>
              <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-brand-300">Privacidade</p>
              <h2 className="font-display mt-1.5 text-[25px] leading-[1.15] sm:text-[34px]">
                Dados de saúde pedem cuidado de verdade.
              </h2>
              <p className="mt-2.5 max-w-md text-[15px] leading-relaxed text-white/70">
                A plataforma foi construída para que cada informação chegue apenas a quem deve recebê-la.
              </p>
            </Reveal>
            <div className="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2">
              {[
                { icon: Database, t: 'Isolamento por profissional', d: 'Regras de acesso no próprio banco de dados garantem que cada profissional veja só os seus pacientes.' },
                { icon: Lock, t: 'Fotos em pasta privada', d: 'Imagens de evolução e do chat ficam em armazenamento privado, abertas por links temporários.' },
                { icon: EyeOff, t: 'Senhas nunca expostas', d: 'Senhas não são guardadas nos prontuários nem exibidas na tela depois de criadas.' },
                { icon: ShieldCheck, t: 'Acesso controlado', d: 'Contas de profissional são liberadas e desativadas pelo administrador da plataforma.' },
              ].map(({ icon: Icon, t, d }, i) => (
                <Reveal key={t} delay={0.08 * i} className="flex min-w-0 gap-3">
                  <Icon className="mt-0.5 h-5 w-5 shrink-0 text-brand-300" strokeWidth={1.8} />
                  <div className="min-w-0">
                    <div className="text-[15px] font-medium">{t}</div>
                    <p className="mt-0.5 text-[13.5px] leading-relaxed text-white/65">{d}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* DÚVIDAS */}
      <section id="duvidas" className="scroll-mt-16 px-4 py-11 sm:px-6 sm:py-14">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-5 lg:grid-cols-[0.7fr_1.3fr]">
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
      <section className="px-4 pb-10 sm:px-6">
        <Reveal>
          <div className="mx-auto flex max-w-6xl flex-col items-center gap-4 rounded-3xl bg-brand-100 px-5 py-6 text-center sm:flex-row sm:px-8 sm:text-left">
            <img src="/brand/logo-128.webp" alt="" aria-hidden className="h-14 w-14 shrink-0 rounded-full bg-white p-1" />
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-[22px] leading-tight text-ink sm:text-[26px]">Pronto para atender com mais calma?</h2>
              <p className="mt-1 text-[14.5px] text-slate-600">
                Entre com os dados de acesso que você recebeu do administrador da plataforma.
              </p>
            </div>
            <div className="flex w-full shrink-0 flex-col gap-2 sm:w-auto">
              <button onClick={onOpenNutriLogin} className="btn-primary px-6 py-3 text-[15px]">
                Entrar como profissional <ArrowRight className="h-4 w-4" />
              </button>
              {CONTACT_URL && (
                <a href={CONTACT_URL} target="_blank" rel="noopener noreferrer" className="btn-secondary px-6 py-3 text-[15px]">
                  Solicitar acesso <ArrowUpRight className="h-4 w-4" />
                </a>
              )}
            </div>
          </div>
        </Reveal>
      </section>

      {/* RODAPÉ */}
      <footer className="border-t border-slate-900/[0.06] px-4 py-5 sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <Brand size="sm" />
            <p className="mt-1.5 max-w-sm text-[12.5px] text-slate-500">
              Ferramenta de apoio ao profissional de saúde. Não substitui a avaliação e o julgamento clínico.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-x-6 text-[13px] text-slate-500">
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
const PHONE_W = 252;
const PHONE_H = 520;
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
          className="absolute -inset-x-6 inset-y-8 sm:-inset-x-16 rounded-full bg-[radial-gradient(closest-side,rgb(143_188_174/0.5),transparent)] blur-2xl"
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

            <div ref={viewport} className="absolute inset-x-0 bottom-0 overflow-hidden" style={{ top: STATUS_H + Math.round((56 * (PHONE_W - 2 * BEZEL)) / 390) }}>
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

import React, { useLayoutEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Calculator,
  Calendar,
  Camera,
  ChevronDown,
  ChevronRight,
  Copy,
  Droplets,
  Dumbbell,
  Eye,
  MessageCircle,
  MessageSquare,
  Pin,
  Plus,
  Printer,
  Search,
  Trash2,
  Users,
  Utensils,
  UtensilsCrossed,
  ArrowUpDown,
} from 'lucide-react';
import { Brand } from '../ui/Brand';
import { getCategoryStyle } from '../../lib/agendaCategories';

/*
 * Réplicas das telas REAIS do sistema, usadas como prévia na landing page.
 * Os componentes copiam as mesmas classes das telas verdadeiras
 * (NutriDashboard, Navbar, PatientDashboardView, ClinicalFormView, ClinicalReportView),
 * só com dados de exemplo. Se o visual dessas telas mudar, atualize aqui também.
 */

// ---------------------------------------------------------------------
// Moldura que desenha a tela no tamanho real e reduz proporcionalmente
// ---------------------------------------------------------------------
export const ScaledFrame: React.FC<{ width: number; children: React.ReactNode; className?: string }> = ({
  width,
  children,
  className = '',
}) => {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [height, setHeight] = useState<number | undefined>(undefined);

  useLayoutEffect(() => {
    const measure = () => {
      if (!outer.current || !inner.current) return;
      const s = outer.current.clientWidth / width;
      setScale(s);
      setHeight(inner.current.offsetHeight * s);
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (outer.current) ro.observe(outer.current);
    if (inner.current) ro.observe(inner.current);
    return () => ro.disconnect();
  }, [width]);

  return (
    <div ref={outer} className={`relative w-full overflow-hidden ${className}`} style={{ height }} aria-hidden>
      <div
        ref={inner}
        className="pointer-events-none absolute left-0 top-0 origin-top-left select-none"
        style={{ width, transform: `scale(${scale})` }}
      >
        {children}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------
// Dados de exemplo
// ---------------------------------------------------------------------
const SAMPLE_PATIENTS = [
  { name: 'Juliana Alves', code: 'JA7K2Q', kg: '68,4', imc: '24,4', goal: 'Emagrecimento', unread: 1, pinned: true },
  { name: 'Rafael Costa', code: 'RC4M9T', kg: '82,1', imc: '26,8', goal: 'Hipertrofia', unread: 0, pinned: false },
  { name: 'Marina Souza', code: 'MS8P3D', kg: '57,9', imc: '21,3', goal: 'Reeducação alimentar', unread: 0, pinned: false },
  { name: 'Carlos Lima', code: 'CL2W6H', kg: '91,5', imc: '29,1', goal: 'Controle glicêmico', unread: 0, pinned: false },
];

const SAMPLE_AGENDA = [
  { time: '08:30', title: 'Juliana Alves', type: 'Retorno' },
  { time: '10:00', title: 'Rafael Costa', type: 'Consulta' },
  { time: '14:00', title: 'Carlos Lima', type: 'Teleconsulta' },
];

// ---------------------------------------------------------------------
// Peças reaproveitadas (mesmas classes das telas reais)
// ---------------------------------------------------------------------
export const PatientRow: React.FC<{ p: (typeof SAMPLE_PATIENTS)[number]; compact?: boolean }> = ({ p, compact }) => (
  <li className="flex items-center gap-3 px-5 py-4">
    <div className="flex min-w-0 flex-1 items-center gap-3.5 text-left">
      <div className="relative">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-100 text-[14px] font-semibold text-brand-800">
          {p.name.charAt(0)}
        </div>
        {p.unread > 0 && (
          <span className="tabular absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-copper-600 px-1 text-[10px] font-semibold text-white ring-2 ring-white">
            {p.unread}
          </span>
        )}
      </div>
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="truncate font-medium text-ink">{p.name}</span>
          {p.pinned && <Pin className="h-3 w-3 shrink-0 rotate-45 fill-copper-500 text-copper-500" />}
        </div>
        <div className="mt-0.5 truncate text-[12.5px] text-slate-500">
          <span className="font-mono">{p.code}</span> · {p.kg} kg · IMC {p.imc}
          {!compact && ` · ${p.goal}`}
        </div>
      </div>
    </div>
    {!compact && (
      <div className="flex shrink-0 items-center gap-1">
        <span className="rounded-full p-2 text-slate-300">
          <Pin className="h-4 w-4" />
        </span>
        <span className="rounded-full p-2 text-slate-300">
          <Trash2 className="h-4 w-4" />
        </span>
        <span className="btn-secondary ml-1 px-3.5 py-2 text-[13px]">
          Abrir <ChevronRight className="h-3.5 w-3.5" />
        </span>
      </div>
    )}
  </li>
);

export const AgendaRow: React.FC<{ a: (typeof SAMPLE_AGENDA)[number] }> = ({ a }) => (
  <div className="flex w-full items-start gap-3 rounded-xl px-2 py-2.5 text-left">
    <span className="tabular w-11 shrink-0 pt-0.5 text-[13px] font-medium text-ink">{a.time}</span>
    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${getCategoryStyle(a.type).dotClass}`} />
    <span className="min-w-0">
      <span className="block truncate text-[14px] text-ink">{a.title}</span>
      <span className="block truncate text-[12px] text-slate-500">{a.type}</span>
    </span>
  </div>
);

export { SAMPLE_PATIENTS, SAMPLE_AGENDA };

// ---------------------------------------------------------------------
// Painel do profissional (tela "Início") — versão computador
// ---------------------------------------------------------------------
const NAV = ['Início', 'Pacientes', 'Nova consulta', 'Agenda', 'Calculadora', 'Receitas'];

export const DashboardPreview: React.FC = () => {
  const stats = [
    { label: 'Pacientes', value: 4, hint: '11 consultas registradas', icon: Users },
    { label: 'Hoje na agenda', value: 3, hint: 'compromissos', icon: Calendar },
    { label: 'Mensagens', value: 1, hint: 'aguardando resposta', icon: MessageCircle, highlight: true },
    { label: 'Receitas salvas', value: 12, hint: 'no seu acervo', icon: UtensilsCrossed },
  ];

  return (
    <div className="bg-cream pb-8 text-slate-900">
      {/* Navbar */}
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-6">
        <Brand size="sm" />
        <nav className="mx-auto flex items-center gap-0.5">
          {NAV.map((n, i) => (
            <span
              key={n}
              className={`relative whitespace-nowrap rounded-full px-3.5 py-2 text-[13.5px] font-medium ${
                i === 0 ? 'bg-white text-ink shadow-sm ring-1 ring-slate-900/5' : 'text-slate-500'
              }`}
            >
              {n}
            </span>
          ))}
        </nav>
        <span className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-800 text-[12px] font-semibold text-white">
            AR
          </span>
          <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
        </span>
      </div>

      <div className="mx-auto max-w-7xl px-6 pt-10">
        {/* Saudação */}
        <div className="flex items-end justify-between gap-5">
          <div>
            <p className="text-[14px] text-slate-500">Terça-feira, 15 de dezembro</p>
            <h1 className="font-display mt-1 text-[42px] leading-tight text-ink">
              Bom dia, <span className="text-brand-700">Dra. Ana Ribeiro</span>
            </h1>
          </div>
          <div className="flex shrink-0 gap-2 whitespace-nowrap">
            <span className="btn-secondary">
              <Calculator className="h-4 w-4" /> Calculadora
            </span>
            <span className="btn-primary">
              <Plus className="h-4 w-4" /> Nova consulta
            </span>
          </div>
        </div>

        {/* Números */}
        <div className="mt-8 grid grid-cols-4 gap-3">
          {stats.map((st) => (
            <div key={st.label} className="card relative p-5 text-left">
              <div className="flex items-center justify-between">
                <span className="text-[13px] text-slate-500">{st.label}</span>
                <st.icon className={`h-4 w-4 ${st.highlight ? 'text-copper-600' : 'text-slate-300'}`} />
              </div>
              <div className={`tabular font-display mt-3 text-[34px] leading-none ${st.highlight ? 'text-copper-700' : 'text-ink'}`}>
                {st.value}
              </div>
              <div className="mt-2 text-[12.5px] text-slate-400">{st.hint}</div>
            </div>
          ))}
        </div>

        <div className="mt-6 grid grid-cols-12 items-start gap-4">
          {/* Pacientes */}
          <div className="card col-span-8">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 p-5">
              <div className="flex items-baseline gap-2">
                <h2 className="text-[17px] font-semibold tracking-tight text-ink">Pacientes</h2>
                <span className="tabular text-[13px] text-slate-400">4</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative w-56">
                  <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <div className="field py-2 pl-9 text-[13px] text-slate-400">Buscar paciente</div>
                </div>
                <span className="btn-secondary px-3 py-2 text-[13px]">
                  <ArrowUpDown className="h-3.5 w-3.5" /> Mais recentes
                  <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                </span>
              </div>
            </div>
            <ul className="divide-y divide-slate-100">
              {SAMPLE_PATIENTS.map((p) => (
                <PatientRow key={p.code} p={p} />
              ))}
            </ul>
            <div className="flex w-full items-center justify-center gap-1.5 border-t border-slate-100 py-3.5 text-[13px] font-medium text-brand-700">
              Ver evolução de todos os pacientes <ArrowRight className="h-3.5 w-3.5" />
            </div>
          </div>

          {/* Agenda */}
          <div className="card col-span-4 p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[17px] font-semibold tracking-tight text-ink">Agenda</h2>
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[12px] font-semibold text-slate-700">
                <Calendar className="h-3.5 w-3.5 text-purple-600" /> 15/12/2026
              </span>
            </div>
            <p className="mt-1 text-[13px] text-slate-500">Hoje · 3 compromissos</p>
            <div className="mt-5 space-y-1">
              {SAMPLE_AGENDA.map((a) => (
                <AgendaRow key={a.time} a={a} />
              ))}
            </div>
            <span className="btn-secondary mt-5 w-full text-[13px]">Abrir agenda</span>
          </div>
        </div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------
// Portal do paciente — versão celular
// ---------------------------------------------------------------------
const PORTAL_TABS = [
  { icon: Utensils, idle: '' },
  { icon: Droplets, idle: 'bg-sky-50 text-sky-500 border border-sky-100' },
  { icon: Activity, idle: 'bg-purple-50 text-purple-500 border border-purple-100' },
  { icon: Camera, idle: 'bg-rose-50 text-rose-500 border border-rose-100' },
  { icon: MessageSquare, idle: 'bg-blue-50 text-blue-600 border border-blue-100' },
  { icon: UtensilsCrossed, idle: 'bg-orange-50 text-orange-500 border border-orange-100' },
];

/** Barra do topo do portal (fica parada enquanto o conteúdo rola, como no app). */
export const PortalNavPreview: React.FC = () => (
  <div className="flex h-14 items-center gap-3 bg-cream px-4">
    <Brand size="sm" />
    <span className="ml-auto flex items-center gap-2 rounded-full py-1 pl-1 pr-2">
      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-800 text-[12px] font-semibold text-white">
        JA
      </span>
      <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
    </span>
  </div>
);

export const PatientPortalPreview: React.FC = () => (
  <div className="bg-cream pb-10 text-slate-900">
    <div className="space-y-5 px-4 pt-2">
      {/* Cabeçalho do portal */}
      <div className="relative flex flex-col gap-4 overflow-hidden rounded-[28px] bg-ink px-6 py-7 text-white shadow-xl">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[radial-gradient(closest-side,rgb(95_156_139/0.35),transparent)]" />
        <div className="relative">
          <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-brand-300">Portal do paciente</p>
          <h1 className="font-display mt-2 text-[32px] leading-tight">Olá, Juliana</h1>
          <p className="mt-1 text-[15px] text-white/70">
            Acompanhamento com <b>Dra. Ana Ribeiro</b>
          </p>
          <div className="mt-2 inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/15 px-3 py-1.5 font-mono text-xs font-semibold">
            <span>
              Código: <strong className="font-bold tracking-wider text-white">••••••••</strong>
            </span>
            <Eye className="ml-1 h-3.5 w-3.5 text-sky-200" />
          </div>
        </div>
        <div className="relative grid grid-cols-3 gap-2.5 rounded-2xl border border-white/20 bg-white/10 p-3 text-center">
          <div className="px-1 py-1">
            <span className="block text-[11px] font-bold uppercase text-sky-200">Peso</span>
            <span className="text-lg font-semibold text-white">68,4 kg</span>
            <span className="block text-[11px] font-bold text-emerald-300">-4,6 kg</span>
          </div>
          <div className="border-x border-white/20 px-1 py-1">
            <span className="block text-[11px] font-bold uppercase text-sky-200">IMC</span>
            <span className="text-lg font-semibold text-white">24,4</span>
            <span className="block text-[11px] font-bold text-sky-200">Eutrofia</span>
          </div>
          <div className="px-1 py-1">
            <span className="block text-[11px] font-bold uppercase text-sky-200">Água</span>
            <span className="text-lg font-semibold text-white">2.736 ml</span>
            <span className="block text-[11px] font-bold text-sky-200">por dia</span>
          </div>
        </div>
      </div>

      {/* Abas */}
      <div className="flex w-full items-center gap-1 rounded-2xl border border-slate-200/80 bg-white/90 p-1.5">
        {PORTAL_TABS.map(({ icon: Icon, idle }, i) => {
          const active = i === 0;
          return (
          <div
            key={i}
            className={`flex flex-1 items-center justify-center rounded-xl border py-1.5 ${
              active ? 'border-emerald-300 bg-emerald-50/90' : 'border-transparent'
            }`}
          >
            <div
              className={`flex h-7 w-7 items-center justify-center rounded-xl ${
                active ? 'bg-emerald-500 text-white' : idle
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
            </div>
          </div>
          );
        })}
      </div>

      {/* Plano */}
      <div className="space-y-5 rounded-3xl border border-slate-200 bg-white/95 p-6 shadow-md">
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-xl font-semibold text-slate-900">Seu plano nutricional ativo</h2>
            <p className="mt-0.5 text-xs text-slate-500">Data da consulta: 1 de dezembro de 2026</p>
          </div>
          <span className="flex w-fit items-center gap-1.5 rounded-xl border border-slate-200/80 bg-slate-100 px-3.5 py-2 text-xs font-bold text-slate-700">
            <Printer className="h-4 w-4 text-emerald-600" /> Imprimir / PDF
          </span>
        </div>
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Utensils className="h-4 w-4 text-emerald-600" /> Refeições do dia
            </h3>
            <Copy className="h-4 w-4 text-slate-400" />
          </div>
          <div className="whitespace-pre-wrap rounded-2xl border border-emerald-100 bg-emerald-50/40 p-4 text-[14px] leading-relaxed text-slate-800">
            {`CAFÉ DA MANHÃ (07h)
• 2 fatias de pão integral
• 2 ovos mexidos
• 1 fruta (mamão ou banana)

ALMOÇO (12h30)
• 4 col. de arroz integral
• 1 concha de feijão
• 120 g de frango grelhado
• Salada verde à vontade

LANCHE DA TARDE (16h)
• 1 iogurte natural
• 1 col. de aveia
• 6 morangos

JANTAR (19h30)
• 1 filé de peixe assado
• Legumes no vapor
• 2 col. de purê de batata-doce`}
          </div>
        </div>
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Dumbbell className="h-4 w-4 text-sky-600" /> Treino e atividade física
            </h3>
            <Copy className="h-4 w-4 text-slate-400" />
          </div>
          <div className="rounded-2xl border border-sky-100 bg-sky-50/40 p-4 text-[14px] leading-relaxed text-slate-800">
            Musculação 3x por semana e 30 minutos de caminhada nos outros dias.
          </div>
        </div>
      </div>
    </div>
  </div>
);

// ---------------------------------------------------------------------
// Trechos pequenos para os cartões de recursos
// ---------------------------------------------------------------------
export const SkinfoldSnippet: React.FC = () => (
  <div className="space-y-3 text-xs">
    <div className="grid grid-cols-3 gap-2">
      {[
        ['1. Tríceps', '18'],
        ['2. Subescapular', '16'],
        ['5. Suprailíaca', '14'],
      ].map(([l, v]) => (
        <div key={l}>
          <span className="mb-1 block whitespace-nowrap text-[11px] font-bold tracking-tight text-slate-600">{l}</span>
          <div className="w-full rounded-lg border border-slate-200 bg-slate-50 p-2 text-center font-bold text-slate-800">{v}</div>
        </div>
      ))}
    </div>
    <div className="flex items-center gap-3 rounded-2xl border border-emerald-200/80 bg-emerald-50 p-3">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-[12px] font-semibold text-white">
        %GC
      </div>
      <div className="min-w-0">
        <div className="text-[11px] font-bold leading-tight text-slate-600">Gordura corporal estimada</div>
        <div className="text-lg font-semibold text-emerald-800">27,8%</div>
      </div>
    </div>
  </div>
);

export const MealPlanSnippet: React.FC = () => (
  <div className="whitespace-pre-wrap rounded-2xl border border-emerald-100 bg-emerald-50/40 p-4 text-[13.5px] leading-relaxed text-slate-800">
    {`LANCHE DA TARDE (16h)
• 1 iogurte natural
• 1 col. de aveia
• 6 morangos`}
  </div>
);

export const ExportSnippet: React.FC = () => (
  <div className="flex flex-wrap items-center gap-2">
    <span className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white">
      <Copy className="h-3.5 w-3.5" /> Copiar tudo (WhatsApp)
    </span>
    <span className="flex items-center gap-1.5 rounded-xl bg-slate-800 px-3.5 py-2 text-xs font-bold text-white">
      <Printer className="h-4 w-4 text-emerald-400" /> Imprimir / PDF
    </span>
  </div>
);

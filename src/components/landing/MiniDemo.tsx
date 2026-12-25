import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Calendar, ChevronRight, MessageCircle, Users } from 'lucide-react';
import { Brand } from '../ui/Brand';
import { getCategoryStyle } from '../../lib/agendaCategories';

/*
 * Amostra simples do sistema para a página inicial.
 * De propósito NÃO é o sistema: não tem formulários, cálculos nem gravação.
 * A pessoa só troca de aba, escolhe um paciente ou um dia e vê o visual.
 */

const EASE = [0.22, 1, 0.36, 1] as const;
const TABS = ['Início', 'Pacientes', 'Agenda'] as const;
type Tab = (typeof TABS)[number];

const PATIENTS = [
  { name: 'Juliana Alves', goal: 'Emagrecimento', imc: '24,4', fat: '27,8%', weights: [73, 71.8, 70.6, 69.3, 68.4] },
  { name: 'Rafael Costa', goal: 'Hipertrofia', imc: '26,8', fat: '16,2%', weights: [79.2, 80, 80.8, 81.6, 82.1] },
  { name: 'Marina Souza', goal: 'Reeducação alimentar', imc: '21,3', fat: '23,5%', weights: [59.3, 59, 58.6, 58.1, 57.9] },
];

const DAYS = [
  { d: 'Seg', items: [['08:30', 'Juliana Alves', 'Retorno'], ['10:00', 'Rafael Costa', 'Consulta'], ['14:00', 'Carlos Lima', 'Teleconsulta']] },
  { d: 'Ter', items: [['09:00', 'Marina Souza', 'Retorno'], ['15:30', 'Primeira consulta', 'Consulta']] },
  { d: 'Qua', items: [['11:00', 'Beatriz Nunes', 'Teleconsulta']] },
  { d: 'Qui', items: [['08:00', 'Paulo Reis', 'Consulta'], ['16:00', 'Carlos Lima', 'Retorno']] },
  { d: 'Sex', items: [['10:30', 'Rafael Costa', 'Retorno']] },
];

const kg = (n: number) => `${n.toFixed(1).replace('.', ',')} kg`;

const Avatar: React.FC<{ name: string }> = ({ name }) => (
  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-[13px] font-semibold text-brand-800">
    {name.charAt(0)}
  </span>
);

const Slot: React.FC<{ item: string[] }> = ({ item: [time, title, type] }) => (
  <div className="flex items-center gap-3 py-2">
    <span className="tabular w-10 shrink-0 text-[13px] font-medium text-ink">{time}</span>
    <span className={`h-2 w-2 shrink-0 rounded-full ${getCategoryStyle(type).dotClass}`} />
    <span className="min-w-0 flex-1 text-[13.5px] text-ink">{title}</span>
    <span className="shrink-0 text-[12px] text-slate-500">{type}</span>
  </div>
);

const WeightChart: React.FC<{ values: number[] }> = ({ values }) => {
  const min = Math.min(...values);
  const span = Math.max(...values) - min || 1;
  return (
    <div className="flex h-24 items-end gap-2" aria-hidden>
      {values.map((v, i) => (
        <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
          <span className="tabular text-[11px] text-slate-500">{v.toFixed(1).replace('.', ',')}</span>
          <motion.div
            className={`w-full rounded-md ${i === values.length - 1 ? 'bg-brand-700' : 'bg-brand-200'}`}
            initial={false}
            animate={{ height: 18 + ((v - min) / span) * 46 }}
            transition={{ duration: 0.5, ease: EASE }}
          />
        </div>
      ))}
    </div>
  );
};

export const MiniDemo: React.FC = () => {
  const [tab, setTab] = useState<Tab>('Início');
  const [selected, setSelected] = useState(0);
  const [day, setDay] = useState(0);
  const p = PATIENTS[selected];
  const diff = p.weights[p.weights.length - 1] - p.weights[0];

  const openPatient = (i: number) => {
    setSelected(i);
    setTab('Pacientes');
  };

  return (
    <div className="overflow-hidden rounded-2xl bg-cream text-left shadow-[0_24px_60px_-28px_rgb(27_42_39/0.35)] ring-1 ring-ink/10">
      {/* barra do topo, com o menu no centro exato */}
      <div className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 border-b border-ink/[0.07] bg-white/70 px-3 py-2 sm:grid-cols-[1fr_auto_1fr] sm:px-4">
        <Brand size="sm" />
        <div className="order-3 col-span-2 flex gap-0.5 rounded-full bg-ink/[0.04] p-0.5 sm:order-none sm:col-span-1" role="group" aria-label="Telas da prévia">
          {TABS.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={tab === t}
              onClick={() => setTab(t)}
              className={`relative flex-1 rounded-full px-4 py-1.5 text-[13px] font-medium transition-colors ${
                tab === t ? 'text-ink' : 'text-slate-500 hover:text-ink'
              }`}
            >
              {tab === t && (
                <motion.span
                  layoutId="mini-demo-tab"
                  className="absolute inset-0 rounded-full bg-white shadow-sm ring-1 ring-slate-900/5"
                  transition={{ type: 'spring', stiffness: 420, damping: 36 }}
                />
              )}
              <span className="relative">{t}</span>
            </button>
          ))}
        </div>
        <span className="justify-self-end text-[12px] text-slate-500">Prévia ilustrativa</span>
      </div>

      <div className="p-3 sm:h-[292px] sm:p-4">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={tab}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.22, ease: EASE }}
          >
            {tab === 'Início' && (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-2 sm:gap-3">
                  {[
                    { l: 'Pacientes', v: 24, icon: Users, go: 'Pacientes' as Tab },
                    { l: 'Hoje', v: 3, icon: Calendar, go: 'Agenda' as Tab },
                    { l: 'Mensagens', v: 1, icon: MessageCircle, go: null },
                  ].map(({ l, v, icon: Icon, go }) => {
                    const body = (
                      <>
                        <span className="flex items-center justify-between gap-1 text-[11px] tracking-tight text-slate-500 min-[360px]:text-[12px] sm:text-[13px]">
                          {l} <Icon className="hidden h-4 w-4 text-slate-300 sm:block" />
                        </span>
                        <span className="tabular mt-0.5 block text-2xl font-semibold text-ink">{v}</span>
                      </>
                    );
                    return go ? (
                      <button key={l} type="button" onClick={() => setTab(go)} className="card min-w-0 px-2 py-2 min-[360px]:px-3 text-left transition hover:shadow-md sm:px-4">
                        {body}
                      </button>
                    ) : (
                      <div key={l} className="card min-w-0 px-2 py-2 min-[360px]:px-3 sm:px-4">{body}</div>
                    );
                  })}
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1.5fr_1fr]">
                  <div className="card min-w-0 divide-y divide-slate-100 overflow-hidden">
                    {PATIENTS.map((x, i) => (
                      <button key={x.name} type="button" onClick={() => openPatient(i)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition hover:bg-slate-50 sm:px-4">
                        <Avatar name={x.name} />
                        <span className="min-w-0 flex-1">
                          <span className="block text-[14px] font-medium leading-tight text-ink">{x.name}</span>
                          <span className="block text-[12px] text-slate-500">{x.goal}</span>
                        </span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                      </button>
                    ))}
                  </div>
                  <div className="card hidden min-w-0 px-4 py-2.5 sm:block">
                    <div className="text-[14px] font-semibold text-ink">Agenda de hoje</div>
                    {DAYS[0].items.map((it) => (
                      <Slot key={it[0]} item={it} />
                    ))}
                  </div>
                </div>
              </div>
            )}

            {tab === 'Pacientes' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1.5fr]">
                <div className="flex gap-1.5 sm:flex-col">
                  {PATIENTS.map((x, i) => (
                    <button
                      key={x.name}
                      type="button"
                      aria-pressed={i === selected}
                      onClick={() => setSelected(i)}
                      className={`flex min-w-0 flex-1 items-center justify-center gap-2.5 rounded-xl px-2 py-2 text-[13px] font-medium transition sm:flex-none sm:justify-start sm:px-3 sm:text-[14px] ${
                        i === selected ? 'bg-white text-ink shadow-sm ring-1 ring-brand-600/30' : 'text-slate-600 hover:bg-white/70'
                      }`}
                    >
                      <span className="hidden sm:block"><Avatar name={x.name} /></span>
                      <span className="sm:hidden">{x.name.split(' ')[0]}</span>
                      <span className="hidden sm:inline">{x.name}</span>
                    </button>
                  ))}
                </div>
                <div className="card min-w-0 p-3.5 sm:p-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <span className="text-[15px] font-semibold text-ink">{p.name}</span>
                    <span className="text-[12.5px] text-slate-500">{p.goal}</span>
                  </div>
                  <div className="mt-2.5 grid grid-cols-3 gap-2">
                    {[
                      ['Peso', kg(p.weights[p.weights.length - 1])],
                      ['IMC', p.imc],
                      ['Gordura', p.fat],
                    ].map(([l, v]) => (
                      <div key={l} className="rounded-xl bg-slate-50 px-2.5 py-1.5">
                        <div className="text-[11.5px] text-slate-500">{l}</div>
                        <div className="tabular text-[14px] font-semibold text-ink">{v}</div>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3">
                    <div className="mb-1 flex justify-between text-[12px] text-slate-500">
                      <span>Evolução do peso</span>
                      <span className="tabular font-medium text-brand-700">{diff > 0 ? '+' : '−'}{kg(Math.abs(diff))}</span>
                    </div>
                    <WeightChart values={p.weights} />
                  </div>
                </div>
              </div>
            )}

            {tab === 'Agenda' && (
              <div className="space-y-3">
                <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
                  {DAYS.map((x, i) => (
                    <button
                      key={x.d}
                      type="button"
                      aria-pressed={i === day}
                      onClick={() => setDay(i)}
                      className={`rounded-xl py-2 text-center text-[13px] font-medium transition ${
                        i === day ? 'bg-brand-800 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-900/[0.06] hover:text-ink'
                      }`}
                    >
                      {x.d}
                      <span className={`block text-[11px] font-normal ${i === day ? 'text-white/70' : 'text-slate-400'}`}>{x.items.length}</span>
                    </button>
                  ))}
                </div>
                <div className="card min-h-[136px] divide-y divide-slate-100 px-4 py-1.5">
                  {DAYS[day].items.map((it) => (
                    <Slot key={it[0]} item={it} />
                  ))}
                </div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
};

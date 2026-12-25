import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  UtensilsCrossed,
  Clock,
  Flame,
  Plus,
  Copy,
  Check,
  ChefHat,
  Search,
  Loader2,
  Bookmark,
  Trash2,
  Utensils,
  Coffee,
  Dumbbell,
  Salad,
  WheatOff,
  CakeSlice,
  Lightbulb,
  ChevronDown,
  ClipboardCheck,
} from 'lucide-react';
import { RecipeItem, ReportRecord } from '../types';
import { requestRecipesAI, getRecipeQuota } from '../services/ai';
import { dataStore } from '../services/storage';
import { getAuthState } from '../services/auth';
import { BlockCopyButton } from './BlockCopyButton';
import { CustomSelect } from './CustomSelect';

interface SmartKitchenViewProps {
  /** Consultas: as do paciente logado (portal) ou as de todos os pacientes (profissional). */
  reports: ReportRecord[];
  isPatientPortal?: boolean;
  patientCode?: string;
}

const NO_PATIENT = 'geral';

/** Últimas receitas geradas nesta visita, para não sumirem ao trocar de tela. */
const lastRecipes = new Map<string, RecipeItem[]>();
const memoryKey = (code: string) => `${getAuthState().userId}:${code}`;

const RECIPE_CATEGORIES = [
  { label: 'Populares', query: 'Receitas funcionais populares, equilibradas e práticas para o dia a dia', icon: Flame },
  { label: 'Café & Desjejum', query: 'Café da manhã funcional rico em proteínas e fibras', icon: Coffee },
  { label: 'Almoço & Jantar', query: 'Almoço ou jantar funcional equilibrado, colorido e proteico', icon: UtensilsCrossed },
  { label: 'Pré/Pós Treino', query: 'Opção pós-treino para hipertrofia e rápida recuperação muscular', icon: Dumbbell },
  { label: 'Low Carb', query: 'Prato low carb leve e saciante com vegetais e gorduras boas', icon: Salad },
  { label: 'Sem Glúten & Lactose', query: 'Receita funcional naturalmente sem glúten e sem lactose', icon: WheatOff },
  { label: 'Doce Funcional', query: 'Sobremesa funcional sem açúcar refinado com cacau ou frutas', icon: CakeSlice },
];

const QUICK_PROMPTS = [
  'Café da manhã rico em proteínas',
  'Jantar leve em menos de 20 minutos',
  'Sobremesa sem açúcar refinado',
  'Lanche prático para levar ao trabalho',
  'Refeição pós-treino',
  'Prato vegetariano rico em ferro',
];

/** Valor nutricional sempre visível; ingredientes e preparo abrem ao clicar. */
const RecipeBody: React.FC<{ recipe: RecipeItem }> = ({ recipe }) => (
  <>
    {recipe.motivo && (
      <p className="flex items-start gap-2 text-[13px] leading-relaxed text-slate-600">
        <ClipboardCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
        {recipe.motivo}
      </p>
    )}
    <p className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-900">{recipe.nutricao}</p>
    <details className="group">
      <summary className="flex cursor-pointer list-none items-center gap-1 py-1 text-[13px] font-medium text-brand-700 [&::-webkit-details-marker]:hidden">
        <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" />
        <span className="group-open:hidden">Ver ingredientes e preparo</span>
        <span className="hidden group-open:inline">Fechar receita</span>
      </summary>
      <div className="mt-1.5 space-y-2.5 text-[13px] leading-relaxed text-slate-700">
        <div>
          <h4 className="font-semibold text-ink">Ingredientes</h4>
          <p className="whitespace-pre-wrap">{recipe.ingredientes}</p>
        </div>
        <div>
          <h4 className="font-semibold text-ink">Modo de preparo</h4>
          <p className="whitespace-pre-wrap">{recipe.preparo}</p>
        </div>
      </div>
    </details>
  </>
);

export const SmartKitchenView: React.FC<SmartKitchenViewProps> = ({
  reports,
  isPatientPortal = false,
  patientCode = '',
}) => {
  // Última consulta de cada paciente
  const latestByPatient = useMemo(() => {
    const map = new Map<string, ReportRecord>();
    for (const rep of reports) {
      const code = rep.patientCode.toUpperCase();
      const current = map.get(code);
      if (!current || new Date(rep.date) > new Date(current.date)) map.set(code, rep);
    }
    return map;
  }, [reports]);
  const patientOptions = useMemo(
    () => [
      { value: NO_PATIENT, label: 'Nenhum (receitas gerais)' },
      ...[...latestByPatient.values()]
        .sort((a, b) => a.formData.nome.localeCompare(b.formData.nome, 'pt-BR'))
        .map((rep) => ({ value: rep.patientCode.toUpperCase(), label: rep.formData.nome })),
    ],
    [latestByPatient]
  );

  const [selectedPatient, setSelectedPatient] = useState(isPatientPortal ? patientCode.toUpperCase() : NO_PATIENT);
  const consultation = latestByPatient.get(selectedPatient)?.formData;
  // Descarta a resposta se o profissional trocar de paciente enquanto a IA trabalha
  const requestRef = useRef(0);
  const [activeTab, setActiveTab] = useState<'generator' | 'saved'>('generator');
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  // Limite diário do paciente: quem controla é o servidor (não dá para burlar pelo navegador)
  const [remainingQuota, setRemainingQuota] = useState<number>(4);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  useEffect(() => {
    if (!isPatientPortal) return;
    getRecipeQuota()
      .then((q) => {
        if (typeof q.remaining === 'number') setRemainingQuota(q.remaining);
      })
      .catch(() => {
        /* mantém o valor atual */
      });
  }, [isPatientPortal, patientCode]);

  const isQuotaExhausted = isPatientPortal && remainingQuota <= 0;
  const [recipes, setRecipesState] = useState<RecipeItem[]>(() => lastRecipes.get(memoryKey(selectedPatient)) || []);
  const setRecipes = (list: RecipeItem[]) => {
    lastRecipes.set(memoryKey(selectedPatient), list);
    setRecipesState(list);
  };

  const handleSelectPatient = (code: string) => {
    requestRef.current++;
    setLoading(false);
    setLoadingMore(false);
    setFeedbackNotice(null);
    setSelectedPatient(code);
    setRecipesState(lastRecipes.get(memoryKey(code)) || []);
  };

  const [savedRecipes, setSavedRecipes] = useState<RecipeItem[]>(() => dataStore.getRecipes());

  useEffect(() => {
    const unsub = dataStore.subscribeRecipes((items) => {
      setSavedRecipes(items);
    });
    return () => unsub();
  }, []);

  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [feedbackNotice, setFeedbackNotice] = useState<string | null>(null);

  const isSaved = (recipeName: string) => {
    return savedRecipes.some(
      (r) => r.nome.trim().toLowerCase() === recipeName.trim().toLowerCase()
    );
  };

  const handleToggleSave = async (recipe: RecipeItem) => {
    try {
      if (isSaved(recipe.nome)) {
        await dataStore.deleteRecipe(recipe.nome);
        showToast('Receita removida dos favoritos.');
      } else {
        await dataStore.saveRecipe(recipe);
        showToast('❤️ Receita salva com sucesso nos seus favoritos!');
      }
    } catch (err: any) {
      showToast(err?.message || 'Não foi possível atualizar seus favoritos.');
    }
  };

  /** prompt vazio = receitas com base no plano do paciente */
  const generate = async (prompt: string, extra = false) => {
    if (loading || loadingMore) return;
    if (isQuotaExhausted) {
      setFeedbackNotice('Você já gerou as 4 receitas de hoje. Volte amanhã ou veja suas receitas salvas.');
      return;
    }
    const requestId = ++requestRef.current;
    const setBusy = extra ? setLoadingMore : setLoading;
    setBusy(true);
    setFeedbackNotice(null);
    try {
      const result = await requestRecipesAI({
        prompt: prompt.trim(),
        count: extra ? 1 : isPatientPortal ? Math.min(2, remainingQuota) : 2,
        patientCode: !isPatientPortal && consultation ? selectedPatient : undefined,
        avoid: recipes.map((rec) => rec.nome),
      });
      if (typeof result.remaining === 'number') setRemainingQuota(result.remaining);
      if (requestId !== requestRef.current) return;
      setRecipes(extra ? [...recipes, ...result.recipes] : result.recipes);
      if (result.fallback) {
        setFeedbackNotice('A IA está indisponível agora. Estas são sugestões prontas: confira os ingredientes antes de preparar.');
      }
    } catch (err: any) {
      if (typeof err?.data?.remaining === 'number') setRemainingQuota(err.data.remaining);
      if (requestId === requestRef.current) setFeedbackNotice(err?.message || 'Não foi possível gerar as receitas agora. Tente novamente.');
    } finally {
      if (requestId === requestRef.current) setBusy(false);
    }
  };

  const contextTags = consultation
    ? [
        consultation.objetivo,
        consultation.tipoDieta && !consultation.tipoDieta.startsWith('Padrão') ? consultation.tipoDieta : '',
        consultation.calorias ? `${consultation.calorias.replace(/\D/g, '')} kcal por dia` : '',
      ].filter(Boolean)
    : [];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-3 sm:pt-5 pb-6 space-y-3">
      {/* Top Subheader - Standardized Design System with Integrated Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 gap-3">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <div className="hidden">
            <ChefHat className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-[22px] leading-tight text-ink sm:text-[26px]">Receitas</h1>
            <p className="mt-0.5 text-[13.5px] text-slate-500 truncate">
              {isPatientPortal ? 'Criadas com base na sua consulta' : 'Criadas com base na consulta do paciente'}
            </p>
          </div>
        </div>

        {/* Integrated Navigation Tabs: Gerador vs Receitas Salvas */}
        <div className="flex items-center gap-1 bg-slate-100/90 p-1 rounded-2xl border border-slate-200/80 shadow-2xs shrink-0 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setActiveTab('generator')}
            className={`flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
              activeTab === 'generator'
                ? 'bg-white text-amber-800 shadow-2xs border border-amber-200/60'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
            }`}
          >
            <Utensils className="w-3.5 h-3.5 text-amber-600" />
            <span>Gerador</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('saved')}
            className={`flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
              activeTab === 'saved'
                ? 'bg-white text-rose-700 shadow-2xs border border-rose-200/60'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
            }`}
          >
            <Bookmark className={`w-3.5 h-3.5 ${activeTab === 'saved' ? 'text-rose-600 fill-rose-600' : 'text-slate-500'}`} />
            <span>Receitas Salvas</span>
            {savedRecipes.length > 0 && (
              <span className="ml-0.5 text-[11px] font-semibold px-1.5 py-0.2 rounded-full bg-rose-100 text-rose-700">
                {savedRecipes.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Patient Quota Indicator */}
      {isPatientPortal && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 bg-sky-50/90 border border-sky-200/90 rounded-2xl px-3.5 py-2 text-xs font-semibold text-sky-900 shadow-2xs">
          <div className="flex items-center gap-2">
            <Lightbulb className="w-4 h-4 text-sky-600 shrink-0" />
            <span>
              {isQuotaExhausted
                ? 'Você já gerou as 4 receitas de hoje. Volte amanhã ou veja suas receitas salvas.'
                : 'Receitas criadas a partir do seu plano alimentar'}
            </span>
          </div>
          <span
            className={`self-start sm:self-auto px-2.5 py-0.5 rounded-full text-[12px] font-semibold border ${
              isQuotaExhausted
                ? 'bg-rose-100 text-rose-700 border-rose-200'
                : 'bg-white text-sky-700 border-sky-200 shadow-2xs'
            }`}
          >
            Receitas diárias restantes: {remainingQuota}/4
          </span>
        </div>
      )}

      {/* Feedback Notice */}
      {feedbackNotice && (
        <div className="p-3 bg-amber-50 border border-amber-200 rounded-2xl text-xs text-amber-800 font-semibold flex items-center gap-2">
          <Lightbulb className="w-4 h-4 text-amber-600 shrink-0" />
          <span>{feedbackNotice}</span>
        </div>
      )}

      {/* TAB 1: GERADOR COM IA */}
      {activeTab === 'generator' && (
        <>
          {/* Consulta usada como base */}
          <div className="rounded-2xl border border-brand-200/70 bg-brand-50/60 p-3.5 sm:p-4">
            {!isPatientPortal && (
              <div className="mb-3 sm:max-w-sm">
                <CustomSelect label="Receitas para" value={selectedPatient} onChange={handleSelectPatient} options={patientOptions} />
              </div>
            )}
            {consultation ? (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap gap-1.5">
                    {contextTags.map((tag) => (
                      <span key={tag} className="rounded-full bg-white px-2.5 py-1 text-[12px] font-medium text-slate-700 ring-1 ring-slate-900/5">
                        {tag}
                      </span>
                    ))}
                  </div>
                  <p className="mt-2 break-words text-[13px] leading-relaxed text-slate-600">
                    <strong className="font-semibold text-ink">Restrições:</strong> {consultation.restricoes?.trim() || 'nenhuma informada na consulta'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void generate('')}
                  disabled={loading || loadingMore || isQuotaExhausted}
                  className="btn-primary w-full shrink-0 py-3 sm:w-auto"
                >
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ChefHat className="h-4 w-4" />}
                  {isPatientPortal ? 'Receitas para o meu plano' : 'Receitas para este plano'}
                </button>
              </div>
            ) : (
              <p className="text-[13px] leading-relaxed text-slate-600">
                Escolha um paciente para a IA usar o objetivo, o plano alimentar e as restrições da última consulta dele.
              </p>
            )}
          </div>

          {/* Prompt Search Box & Suggestions */}
          <div className="bg-white/95 backdrop-blur-md rounded-2xl p-3.5 sm:p-4 border border-slate-200 shadow-sm space-y-3.5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (query.trim()) void generate(query);
              }}
              className="flex flex-col sm:flex-row gap-2.5"
            >
              <div className="relative flex-1">
                <input
                  type="text"
                  value={query}
                  disabled={isQuotaExhausted}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={
                    isQuotaExhausted
                      ? 'Limite diário atingido (4/4). Volte amanhã!'
                      : 'O que você gostaria de cozinhar hoje?'
                  }
                  className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold text-slate-800 placeholder-slate-400 focus:bg-white focus:ring-2 focus:ring-amber-500 focus:outline-none transition disabled:opacity-60 disabled:cursor-not-allowed"
                />
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
              </div>

              <button
                type="submit"
                disabled={loading || !query.trim() || isQuotaExhausted}
                className="px-5 py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-semibold text-xs sm:text-sm shadow-sm disabled:opacity-50 flex items-center justify-center gap-2 transition active:scale-95 shrink-0 cursor-pointer disabled:cursor-not-allowed"
                title={isQuotaExhausted ? 'Limite diário de 4 receitas atingido' : 'Gerar receitas com IA'}
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Criando Receitas...
                  </>
                ) : (
                  <>
                    <Lightbulb className="w-4 h-4" />
                    Gerar
                  </>
                )}
              </button>
            </form>

            {/* Category Filter Pills - Responsive 2-line wrap with SVG icons */}
            <div className="space-y-1.5">
              <span className="text-[12px] font-bold text-slate-400 uppercase tracking-wider block">
                Categorias Funcionais:
              </span>
              <div className="flex flex-wrap gap-1.5 sm:gap-2">
                {RECIPE_CATEGORIES.map((cat) => {
                  const Icon = cat.icon;
                  const isSelected = selectedCategory === cat.label;
                  return (
                    <button
                      key={cat.label}
                      type="button"
                      onClick={() => {
                        setSelectedCategory(cat.label);
                        setQuery(cat.query);
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer active:scale-95 ${
                        isSelected
                          ? 'bg-amber-500 text-white shadow-xs border border-amber-600'
                          : 'bg-slate-100 hover:bg-slate-200/80 text-slate-700 border border-slate-200/70'
                      }`}
                      title={`Selecionar categoria ${cat.label}`}
                    >
                      <Icon className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-white' : 'text-amber-600'}`} />
                      <span>{cat.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quick Suggestion Chips */}
            <div>
              <span className="text-[12px] font-bold text-slate-400 uppercase tracking-wider block mb-2">
                Sugestões Rápidas:
              </span>
              <div className="flex flex-wrap gap-2">
                {QUICK_PROMPTS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => {
                      setQuery(p);
                      void generate(p);
                    }}
                    className="text-xs font-semibold px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-amber-50 hover:text-amber-800 border border-slate-200 hover:border-amber-200 text-slate-600 transition cursor-pointer active:scale-95"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            {/* Active Restrictions or Toast Banner */}
            {toastMessage && (
              <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2 animate-in fade-in shadow-2xs">
                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{toastMessage}</span>
              </div>
            )}

          </div>

          {/* Recipes Output Grid */}
          {!loading && recipes.length === 0 && (
            <div className="rounded-2xl border border-dashed border-slate-300 px-5 py-8 text-center">
              <ChefHat className="mx-auto h-7 w-7 text-slate-400" />
              <p className="mt-2 text-[14px] font-medium text-slate-700">Suas receitas aparecem aqui</p>
              <p className="mx-auto mt-1 max-w-sm text-[13px] text-slate-500">
                {consultation ? 'Toque no botão acima ou diga o que você quer cozinhar.' : 'Escolha um paciente ou diga o que você quer cozinhar.'}
              </p>
            </div>
          )}
          {loading && (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2" role="status" aria-label="Criando receitas">
              {[0, 1].map((n) => (
                <div key={n} className="animate-pulse space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="h-5 w-3/4 rounded-lg bg-slate-200/80" />
                  <div className="h-3.5 w-1/4 rounded-lg bg-slate-100" />
                  <div className="h-8 rounded-lg bg-amber-50" />
                  <div className="h-3.5 w-1/2 rounded-lg bg-slate-100" />
                </div>
              ))}
            </div>
          )}
          <div className={`grid grid-cols-1 items-start gap-3 md:grid-cols-2 ${loading ? 'hidden' : ''}`}>
            {recipes.map((recipe) => {
              const saved = isSaved(recipe.nome);
              return (
                <div
                  key={recipe.nome}
                  className="animate-view-transition bg-white/95 backdrop-blur-md rounded-2xl p-3.5 sm:p-4 border border-slate-200 shadow-md hover:shadow-lg transition flex flex-col justify-between"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center font-semibold shadow-xs shrink-0">
                          <UtensilsCrossed className="w-[18px] h-[18px]" />
                        </div>
                        <div>
                          <h3 className="font-semibold text-slate-900 text-base leading-tight">
                            {recipe.nome}
                          </h3>
                          <span className="text-xs font-bold text-amber-700 flex items-center gap-1 mt-0.5">
                            <Clock className="w-3.5 h-3.5" />
                            {recipe.tempo}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleToggleSave(recipe)}
                          className={`p-2 rounded-xl border transition active:scale-95 cursor-pointer ${
                            saved
                              ? 'bg-rose-50 border-rose-200 text-rose-600 hover:bg-rose-100 shadow-2xs'
                              : 'bg-white border-slate-200 text-slate-400 hover:text-rose-500 hover:border-rose-200 hover:bg-rose-50/50'
                          }`}
                          title={saved ? 'Remover dos Favoritos' : 'Salvar Receita'}
                        >
                          <Bookmark className={`w-4 h-4 ${saved ? 'fill-rose-500 text-rose-600' : ''}`} />
                        </button>

                        <BlockCopyButton
                          title={recipe.nome}
                          content={`*TEMPO:* ${recipe.tempo}\n\n*INGREDIENTES:*\n${recipe.ingredientes}\n\n*PREPARO:*\n${recipe.preparo}\n\n*VALOR NUTRICIONAL:*\n${recipe.nutricao}`}
                        />
                      </div>
                    </div>

                    <RecipeBody recipe={recipe} />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Extra Recipe Generator Button */}
          <div className={`pt-2 text-center ${recipes.length === 0 || loading ? 'hidden' : ''}`}>
            <button
              onClick={() => void generate(query, true)}
              disabled={loadingMore || loading}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-white border border-slate-200 hover:border-amber-300 text-slate-700 font-semibold text-xs shadow-sm hover:shadow transition active:scale-95 disabled:opacity-50 cursor-pointer"
            >
              {loadingMore ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-amber-600" />
                  <span>Criando receita...</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4 text-amber-600" />
                  <span>Gerar mais 1 receita</span>
                </>
              )}
            </button>
          </div>
        </>
      )}

      {/* TAB 2: RECEITAS SALVAS */}
      {activeTab === 'saved' && (
        <div className="space-y-4">
          {savedRecipes.length === 0 ? (
            <div className="bg-white/95 backdrop-blur-md rounded-2xl p-6 border border-slate-200 text-center space-y-3 shadow-sm">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-50 border border-amber-200/80 flex items-center justify-center text-amber-600 shadow-2xs">
                <Bookmark className="w-7 h-7" />
              </div>
              <h3 className="text-base font-semibold text-slate-800">Nenhuma receita salva ainda</h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                Ao navegar pelas receitas geradas pela IA, clique no ícone de marcador para salvá-las aqui. Elas ficam salvas de forma permanente para você consultá-las e compartilhá-las a qualquer momento!
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('generator')}
                className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold shadow-xs transition active:scale-95 cursor-pointer"
              >
                Explorar Gerador de Receitas
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 items-start gap-3">
              {savedRecipes.map((recipe, index) => (
                <div
                  key={index}
                  className="bg-white/95 backdrop-blur-md rounded-2xl p-3.5 sm:p-4 border border-rose-100/90 shadow-md hover:shadow-lg transition flex flex-col justify-between relative"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center font-semibold shadow-xs shrink-0">
                          <UtensilsCrossed className="w-[18px] h-[18px]" />
                        </div>
                        <div>
                          <h3 className="font-semibold text-slate-900 text-base leading-tight">
                            {recipe.nome}
                          </h3>
                          <span className="text-xs font-bold text-amber-700 flex items-center gap-1 mt-0.5">
                            <Clock className="w-3.5 h-3.5" />
                            {recipe.tempo}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleToggleSave(recipe)}
                          className="p-2 rounded-xl border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 transition active:scale-95 cursor-pointer shadow-2xs"
                          title="Remover das Receitas Salvas"
                        >
                          <Bookmark className="w-4 h-4 fill-rose-500 text-rose-600" />
                        </button>

                        <BlockCopyButton
                          title={recipe.nome}
                          content={`*TEMPO:* ${recipe.tempo}\n\n*INGREDIENTES:*\n${recipe.ingredientes}\n\n*PREPARO:*\n${recipe.preparo}\n\n*VALOR NUTRICIONAL:*\n${recipe.nutricao}`}
                        />
                      </div>
                    </div>

                    <RecipeBody recipe={recipe} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

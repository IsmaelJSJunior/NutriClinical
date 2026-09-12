import React, { useState } from 'react';
import {
  Stethoscope,
  User,
  Activity,
  Calendar,
  MessageSquare,
  Utensils,
  ArrowRight,
  ClipboardList,
  Heart,
  Droplets,
  Apple,
  CheckCircle2,
  ShieldCheck,
  Flame,
  Scale,
  Clock,
  Award,
  BookOpen,
  Calculator,
  Leaf,
  Brain,
  Sun,
  Moon,
  ChevronRight,
  ChevronLeft,
  HeartPulse,
} from 'lucide-react';

interface LandingViewProps {
  onSelectNutri?: () => void;
  onSelectPatient?: () => void;
  onOpenNutriLogin?: () => void;
  onOpenPatientLogin?: () => void;
  patientCount?: number;
  unreadCount?: number;
}

export const LandingView: React.FC<LandingViewProps> = ({
  onSelectNutri,
  onSelectPatient,
  onOpenNutriLogin,
  onOpenPatientLogin,
  unreadCount = 0,
}) => {
  const handleNutri = onOpenNutriLogin || onSelectNutri || (() => {});
  const handlePatient = onOpenPatientLogin || onSelectPatient || (() => {});

  // Interactive Health Calculator State
  const [calcWeight, setCalcWeight] = useState<number>(70);
  const [activityLevel, setActivityLevel] = useState<'leve' | 'moderado' | 'intenso'>('moderado');

  // Multipliers for hydration (ml per kg)
  const factor = activityLevel === 'intenso' ? 45 : activityLevel === 'moderado' ? 40 : 35;
  const recommendedWater = Math.round(calcWeight * factor);
  const recommendedCups = Math.round(recommendedWater / 250);
  const recommendedFiber = Math.min(42, Math.max(25, Math.round(calcWeight * 0.42)));

  // 5 Everyday Healthy Dishes Carousel State
  const [activeDishIndex, setActiveDishIndex] = useState<number>(0);

  // 5 Everyday Healthy Dishes Showcase Data
  const healthyDishes = [
    {
      id: 1,
      title: 'Prato Feito Saudável',
      shortTitle: 'Prato Feito',
      tag: 'Clássico do Dia a Dia',
      calories: '430 kcal',
      time: '20 min',
      image: '/images/dish_prato_feito.jpg',
      description:
        'Arroz soltinho, feijão carioca com caldo, filé grelhado macio e salada fresca de alface, tomate e cenoura ralada.',
      clinicalNote:
        'Combinação clássica brasileira que fornece aminograma completo de proteínas, fibras solúveis do feijão e betacaroteno da cenoura fresca.',
      macros: '38g Proteína • 46g Carboidratos • 8g Fibras',
    },
    {
      id: 2,
      title: 'Omelete Rápido com Salada',
      shortTitle: 'Omelete Rápido',
      tag: 'Prático e Leve',
      calories: '285 kcal',
      time: '8 min',
      image: '/images/dish_omelete.jpg',
      description:
        'Omelete de 2 ovos com tomate picadinho e orégano, acompanhado de mix de folhas e torrada integral.',
      clinicalNote:
        'Proteína de alto valor biológico com colina para a saúde cerebral, flavonoides do orégano e fibras de folhas verdes para saciedade prolongada.',
      macros: '20g Proteína • 16g Carboidratos • 5g Fibras',
    },
    {
      id: 3,
      title: 'Carne Moída com Purê de Batata',
      shortTitle: 'Carne Moída e Purê',
      tag: 'Conforto e Nutrição',
      calories: '410 kcal',
      time: '25 min',
      image: '/images/dish_carne_moida.jpg',
      description:
        'Patinho moído refogado com legumes picados e purê de batata caseiro simples.',
      clinicalNote:
        'Alta concentração de ferro heme de máxima absorção e zinco, com purê suave de fácil digestão ideal para recuperação energética sem peso gástrico.',
      macros: '35g Proteína • 36g Carboidratos • 6g Fibras',
    },
    {
      id: 4,
      title: 'Crepioca Recheada',
      shortTitle: 'Crepioca Recheada',
      tag: 'Sem Glúten e Rápida',
      calories: '265 kcal',
      time: '6 min',
      image: '/images/dish_crepioca.jpg',
      description:
        'Goma de tapioca batida com ovo, recheada com queijo branco e rodelas de tomate.',
      clinicalNote:
        'Excelente alternativa sem glúten rica em cálcio e licopeno, com liberação equilibrada de glicose que previne picos de insulina.',
      macros: '18g Proteína • 22g Carboidratos • 3g Fibras',
    },
    {
      id: 5,
      title: 'Bowl de Banana com Aveia',
      shortTitle: 'Banana e Aveia',
      tag: 'Energia e Fibras',
      calories: '270 kcal',
      time: '3 min',
      image: '/images/dish_banana_aveia.jpg',
      description:
        'Banana em rodelas, aveia em flocos, iogurte natural e um toque de canela.',
      clinicalNote:
        'Fibras beta-glucana que alimentam a microbiota intestinal saudável, associadas a triptofano para bem-estar e canela para suporte glicêmico.',
      macros: '14g Proteína • 44g Carboidratos • 7g Fibras',
    },
  ];

  return (
    <div className="relative z-10 w-full max-w-5xl mx-auto flex flex-col items-center select-none animate-in fade-in duration-500 pb-16">
      {/* ========================================================================= */}
      {/* 1. BRAND HERO HEADER & LOGIN (MANTIDO EXATAMENTE NO TOPO COMO SOLICITADO)  */}
      {/* ========================================================================= */}
      <div className="relative z-10 text-center mb-6 sm:mb-8 pt-2">
        <div className="flex justify-center mb-3">
          <div className="w-36 h-36 sm:w-44 sm:h-44 md:w-48 md:h-48 rounded-full overflow-hidden shrink-0 border border-emerald-500/20 shadow-lg shadow-emerald-600/10 cursor-pointer transition-all duration-300 ease-out hover:scale-105 bg-white flex items-center justify-center p-0.5 sm:p-1">
            <img
              src="/logo.png"
              alt="NutriClinical Logo"
              className="w-full h-full object-contain filter drop-shadow-sm"
            />
          </div>
        </div>

        <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-emerald-50/90 border border-emerald-200/80 text-emerald-800 text-xs font-semibold mb-2 shadow-2xs">
          <HeartPulse className="w-3.5 h-3.5 text-emerald-600 animate-pulse" />
          <span>Nutrição Clínica de Precisão e Acompanhamento Integrado</span>
        </div>

        <h1 className="text-3xl sm:text-4xl md:text-5xl font-black text-slate-800 tracking-tight leading-tight flex items-center justify-center gap-1">
          <span>Nutri</span>
          <span className="text-emerald-600">Clinical</span>
        </h1>
        <p className="mt-2 text-xs sm:text-sm md:text-base text-slate-600 font-medium leading-relaxed max-w-xl mx-auto px-4 text-center">
          Prescrição personalizada, cálculo antropométrico, planos alimentares individualizados e acompanhamento metabólico contínuo.
        </p>
      </div>

      {/* ========================================================================= */}
      {/* 2. MAIN ACCESS CARDS (LOGIN MANTIDO NO LUGAR DE ORIGEM COM DESIGN REFINADO) */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6 w-full max-w-4xl mb-12 sm:mb-16">
        {/* Nutri Access Card */}
        <div
          onClick={handleNutri}
          className="group relative bg-white/95 backdrop-blur-xl rounded-2xl sm:rounded-3xl p-5 sm:p-6 border border-emerald-200/80 shadow-md hover:shadow-xl hover:shadow-emerald-500/10 hover:border-emerald-400 hover:scale-[1.015] transition-all duration-300 cursor-pointer flex flex-col justify-between overflow-hidden active:scale-98"
        >
          <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-400/15 rounded-full blur-2xl group-hover:scale-150 transition-transform duration-500 pointer-events-none" />

          <div>
            <div className="flex items-center gap-3 mb-3">
              <div className="w-11 h-11 rounded-2xl bg-emerald-100 flex items-center justify-center text-emerald-700 shadow-2xs border border-emerald-200/70 shrink-0 group-hover:scale-110 group-hover:bg-emerald-600 group-hover:text-white transition-all duration-300">
                <Stethoscope className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider text-emerald-800 bg-emerald-100/80 px-2.5 py-0.5 rounded-full border border-emerald-200">
                    Área Médica / Nutri
                  </span>
                  {unreadCount > 0 && (
                    <span className="text-[10px] font-black text-rose-600 bg-rose-50 px-2 py-0.5 rounded-full flex items-center gap-1 border border-rose-100">
                      <MessageSquare className="w-3 h-3" /> {unreadCount}
                    </span>
                  )}
                </div>
                <h2 className="text-base sm:text-lg font-bold text-slate-800 group-hover:text-emerald-700 transition-colors mt-0.5 truncate">
                  Portal da Nutricionista
                </h2>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed font-medium">
              Consultas, anamnese profunda, cálculo de IMC e dobras cutâneas, dietas funcionais e gestão clínica integrada.
            </p>

            <div className="mt-3.5 grid grid-cols-2 gap-2 text-xs font-semibold text-slate-700">
              <div className="flex items-center gap-1.5 bg-slate-50 group-hover:bg-emerald-50/70 p-2 rounded-xl border border-slate-100 transition-colors">
                <ClipboardList className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="truncate">Prescrição Clínica</span>
              </div>
              <div className="flex items-center gap-1.5 bg-slate-50 group-hover:bg-sky-50/70 p-2 rounded-xl border border-slate-100 transition-colors">
                <Activity className="w-4 h-4 text-sky-600 shrink-0" />
                <span className="truncate">Rastreio Metabólico</span>
              </div>
              <div className="flex items-center gap-1.5 bg-slate-50 group-hover:bg-indigo-50/70 p-2 rounded-xl border border-slate-100 transition-colors">
                <Calendar className="w-4 h-4 text-indigo-600 shrink-0" />
                <span className="truncate">Agenda e Retornos</span>
              </div>
              <div className="flex items-center gap-1.5 bg-slate-50 group-hover:bg-amber-50/70 p-2 rounded-xl border border-slate-100 transition-colors">
                <Utensils className="w-4 h-4 text-amber-600 shrink-0" />
                <span className="truncate">Receitas Funcionais</span>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
            <span className="text-xs font-bold text-emerald-700 flex items-center gap-1.5 group-hover:translate-x-1 transition-transform">
              Acessar Consultório <ArrowRight className="w-4 h-4" />
            </span>
            <span className="text-xs font-medium text-slate-400">
              Dra. Maria Eduarda
            </span>
          </div>
        </div>

        {/* Patient Access Card */}
        <div
          onClick={handlePatient}
          className="group relative bg-white/95 backdrop-blur-xl rounded-2xl sm:rounded-3xl p-5 sm:p-6 border border-sky-200/80 shadow-md hover:shadow-xl hover:shadow-sky-500/10 hover:border-sky-400 hover:scale-[1.015] transition-all duration-300 cursor-pointer flex flex-col justify-between overflow-hidden active:scale-98"
        >
          <div className="absolute top-0 right-0 w-32 h-32 bg-sky-400/15 rounded-full blur-2xl group-hover:scale-150 transition-transform duration-500 pointer-events-none" />

          <div>
            <div className="flex items-center gap-3 mb-3">
              <div className="w-11 h-11 rounded-2xl bg-sky-100 flex items-center justify-center text-sky-700 shadow-2xs border border-sky-200/70 shrink-0 group-hover:scale-110 group-hover:bg-sky-600 group-hover:text-white transition-all duration-300">
                <User className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <span className="text-[10px] font-black uppercase tracking-wider text-sky-800 bg-sky-100/80 px-2.5 py-0.5 rounded-full border border-sky-200">
                  Espaço do Paciente
                </span>
                <h2 className="text-base sm:text-lg font-bold text-slate-800 group-hover:text-sky-700 transition-colors mt-0.5 truncate">
                  Portal do Paciente
                </h2>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed font-medium">
              Acesse seu plano alimentar, acompanhe seu peso, visualize treinos prescritos e converse direto com sua nutricionista.
            </p>

            <div className="mt-3.5 grid grid-cols-2 gap-2 text-xs font-semibold text-slate-700">
              <div className="flex items-center gap-1.5 bg-slate-50 group-hover:bg-sky-50/70 p-2 rounded-xl border border-slate-100 transition-colors">
                <Activity className="w-4 h-4 text-sky-600 shrink-0" />
                <span className="truncate">Evolução e Peso</span>
              </div>
              <div className="flex items-center gap-1.5 bg-slate-50 group-hover:bg-emerald-50/70 p-2 rounded-xl border border-slate-100 transition-colors">
                <Utensils className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="truncate">Cardápio do Dia</span>
              </div>
              <div className="flex items-center gap-1.5 bg-slate-50 group-hover:bg-indigo-50/70 p-2 rounded-xl border border-slate-100 transition-colors">
                <MessageSquare className="w-4 h-4 text-indigo-600 shrink-0" />
                <span className="truncate">Chat em Tempo Real</span>
              </div>
              <div className="flex items-center gap-1.5 bg-slate-50 group-hover:bg-amber-50/70 p-2 rounded-xl border border-slate-100 transition-colors">
                <Utensils className="w-4 h-4 text-amber-600 shrink-0" />
                <span className="truncate">Receitas Saudáveis</span>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
            <span className="text-xs font-bold text-sky-700 flex items-center gap-1.5 group-hover:translate-x-1 transition-transform">
              Acessar Meu Plano <ArrowRight className="w-4 h-4" />
            </span>
            <span className="text-xs font-medium text-slate-400">
              Com seu Código de Acesso
            </span>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 3. SECTION: DESTAQUES CLÍNICOS E ESTATÍSTICAS EM TEMPO REAL               */}
      {/* ========================================================================= */}
      <div className="w-full bg-white/80 backdrop-blur-md rounded-2xl sm:rounded-3xl border border-emerald-100 p-4 sm:p-6 shadow-sm mb-12 sm:mb-16">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 divide-y md:divide-y-0 md:divide-x divide-slate-100 text-center">
          <div className="p-2">
            <div className="flex justify-center mb-1 text-emerald-600">
              <Heart className="w-5 h-5" />
            </div>
            <p className="text-xl sm:text-2xl font-black text-slate-800">100%</p>
            <p className="text-xs font-semibold text-slate-500">Planos Individualizados</p>
          </div>
          <div className="p-2">
            <div className="flex justify-center mb-1 text-sky-600">
              <Activity className="w-5 h-5" />
            </div>
            <p className="text-xl sm:text-2xl font-black text-slate-800">+120</p>
            <p className="text-xs font-semibold text-slate-500">Parâmetros Antropométricos</p>
          </div>
          <div className="p-2">
            <div className="flex justify-center mb-1 text-amber-600">
              <Leaf className="w-5 h-5" />
            </div>
            <p className="text-xl sm:text-2xl font-black text-slate-800">Alta Precisão</p>
            <p className="text-xs font-semibold text-slate-500">Metabolismo e Longevidade</p>
          </div>
          <div className="p-2">
            <div className="flex justify-center mb-1 text-teal-600">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <p className="text-xl sm:text-2xl font-black text-slate-800">Segurança</p>
            <p className="text-xs font-semibold text-slate-500">Dados Criptografados</p>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 4. SECTION: PILARES DA NUTRIÇÃO FUNCIONAL & LONGEVIDADE                    */}
      {/* ========================================================================= */}
      <div className="w-full mb-14 sm:mb-20">
        <div className="text-center max-w-2xl mx-auto mb-8 sm:mb-10">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100/70 text-emerald-800 text-xs font-bold mb-2">
            <Leaf className="w-3.5 h-3.5 text-emerald-600" />
            Ciência Aplicada ao Dia a Dia
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-slate-800 tracking-tight">
            Os 4 Pilares da Nutrição Funcional
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-2 leading-relaxed">
            Mais do que contagem de calorias: restauramos o equilíbrio celular, a microbiota intestinal e a vitalidade com nutrientes de alta biodisponibilidade.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
          {/* Pilar 1 */}
          <div className="group bg-gradient-to-br from-white/90 to-emerald-50/50 backdrop-blur-md rounded-2xl p-5 sm:p-6 border border-emerald-100 hover:border-emerald-300 hover:shadow-lg transition-all duration-300">
            <div className="flex items-start gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-700 flex items-center justify-center shrink-0 border border-emerald-200/60 group-hover:bg-emerald-600 group-hover:text-white transition-colors">
                <Apple className="w-6 h-6" />
              </div>
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 bg-emerald-100/60 px-2 py-0.5 rounded-full">
                  Pilar 01
                </span>
                <h3 className="text-base font-bold text-slate-800 mt-1">Alimentação Anti-inflamatória</h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Foco em polifenóis, alimentos ricos em antioxidantes naturais, gorduras ômega-3 e redução de açúcares refinados para neutralizar o estresse oxidativo.
                </p>
                <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] font-semibold text-emerald-800">
                  <span className="bg-emerald-100/50 px-2 py-0.5 rounded-lg">Cúrcuma e Pimenta Preta</span>
                  <span className="bg-emerald-100/50 px-2 py-0.5 rounded-lg">Frutas Silvestres</span>
                  <span className="bg-emerald-100/50 px-2 py-0.5 rounded-lg">Azeite Extravirgem</span>
                </div>
              </div>
            </div>
          </div>

          {/* Pilar 2 */}
          <div className="group bg-gradient-to-br from-white/90 to-sky-50/50 backdrop-blur-md rounded-2xl p-5 sm:p-6 border border-sky-100 hover:border-sky-300 hover:shadow-lg transition-all duration-300">
            <div className="flex items-start gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-sky-500/10 text-sky-700 flex items-center justify-center shrink-0 border border-sky-200/60 group-hover:bg-sky-600 group-hover:text-white transition-colors">
                <Brain className="w-6 h-6" />
              </div>
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-sky-700 bg-sky-100/60 px-2 py-0.5 rounded-full">
                  Pilar 02
                </span>
                <h3 className="text-base font-bold text-slate-800 mt-1">Saúde Intestinal e Microbioma</h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  O intestino produz mais de 90% da serotonina do organismo. Cuidar das bactérias benéficas fortalece a imunidade, a clareza mental e a disposição diária.
                </p>
                <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] font-semibold text-sky-800">
                  <span className="bg-sky-100/50 px-2 py-0.5 rounded-lg">Fibras Prebióticas</span>
                  <span className="bg-sky-100/50 px-2 py-0.5 rounded-lg">Kefir e Fermentados</span>
                  <span className="bg-sky-100/50 px-2 py-0.5 rounded-lg">Glutamina Natural</span>
                </div>
              </div>
            </div>
          </div>

          {/* Pilar 3 */}
          <div className="group bg-gradient-to-br from-white/90 to-amber-50/50 backdrop-blur-md rounded-2xl p-5 sm:p-6 border border-amber-100 hover:border-amber-300 hover:shadow-lg transition-all duration-300">
            <div className="flex items-start gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-700 flex items-center justify-center shrink-0 border border-amber-200/60 group-hover:bg-amber-600 group-hover:text-white transition-colors">
                <Sun className="w-6 h-6" />
              </div>
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-700 bg-amber-100/60 px-2 py-0.5 rounded-full">
                  Pilar 03
                </span>
                <h3 className="text-base font-bold text-slate-800 mt-1">Crononutrição e Ritmo Circadiano</h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Alinhar os horários de alimentação aos picos naturais de sensibilidade à insulina otimiza o gasto energético e previne o acúmulo de gordura visceral.
                </p>
                <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] font-semibold text-amber-800">
                  <span className="bg-amber-100/50 px-2 py-0.5 rounded-lg">Jejum Fisiológico 12h</span>
                  <span className="bg-amber-100/50 px-2 py-0.5 rounded-lg">Proteína Matinal</span>
                  <span className="bg-amber-100/50 px-2 py-0.5 rounded-lg">Jantar Leve Noturno</span>
                </div>
              </div>
            </div>
          </div>

          {/* Pilar 4 */}
          <div className="group bg-gradient-to-br from-white/90 to-teal-50/50 backdrop-blur-md rounded-2xl p-5 sm:p-6 border border-teal-100 hover:border-teal-300 hover:shadow-lg transition-all duration-300">
            <div className="flex items-start gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-teal-500/10 text-teal-700 flex items-center justify-center shrink-0 border border-teal-200/60 group-hover:bg-teal-600 group-hover:text-white transition-colors">
                <Droplets className="w-6 h-6" />
              </div>
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-teal-700 bg-teal-100/60 px-2 py-0.5 rounded-full">
                  Pilar 04
                </span>
                <h3 className="text-base font-bold text-slate-800 mt-1">Hidratação Celular Estruturada</h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  A água não serve apenas para matar a sede: ela conduz eletrólitos, regula a termorregulação e permite o transporte mitocondrial de substratos energéticos.
                </p>
                <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] font-semibold text-teal-800">
                  <span className="bg-teal-100/50 px-2 py-0.5 rounded-lg">35 a 45 ml / kg</span>
                  <span className="bg-teal-100/50 px-2 py-0.5 rounded-lg">Eletrólitos Naturais</span>
                  <span className="bg-teal-100/50 px-2 py-0.5 rounded-lg">Água Mineral / Filtrada</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 5. SECTION: GUIA VISUAL DO PRATO EQUILIBRADO COM FOTOGRAFIA EDITORIAL      */}
      {/* ========================================================================= */}
      <div className="w-full bg-white/90 backdrop-blur-xl rounded-3xl border border-emerald-100/90 p-5 sm:p-8 shadow-lg shadow-emerald-500/5 mb-14 sm:mb-20 overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Left Column: Image with floating badges */}
          <div className="lg:col-span-6 relative">
            <div className="relative rounded-2xl sm:rounded-3xl overflow-hidden shadow-2xl border-4 border-white">
              <img
                src="/images/healthy-dish.jpg"
                alt="Iscas de Frango Grelhado com Arroz Integral e Brócolis no Vapor"
                className="w-full h-[280px] sm:h-[360px] object-cover transition-transform duration-700 hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent pointer-events-none" />

              {/* Floating Highlight Badge */}
              <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between bg-white/95 backdrop-blur-md rounded-2xl p-3 border border-white/80 shadow-lg">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-emerald-100 flex items-center justify-center text-emerald-700">
                    <Utensils className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-black text-slate-800">Prato Saudável do Dia a Dia</p>
                    <p className="text-[10px] text-slate-500 font-medium">Iscas de frango grelhado, arroz integral e brócolis no vapor</p>
                  </div>
                </div>
                <span className="text-[11px] font-black text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-xl border border-emerald-200">
                  440 kcal
                </span>
              </div>
            </div>
          </div>

          {/* Right Column: 50-25-25 Nutritional Rule Breakdown */}
          <div className="lg:col-span-6 space-y-4">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
              <Scale className="w-3.5 h-3.5 text-emerald-600" />
              Método Científico de Composição
            </div>

            <h3 className="text-2xl sm:text-3xl font-black text-slate-800 leading-tight">
              A Regra de Ouro do Prato Saudável: <span className="text-emerald-600">50 • 25 • 25</span>
            </h3>

            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed font-medium">
              Uma das ferramentas mais eficientes ensinadas no consultório da Dra. Maria Eduarda é a proporção visual do prato, eliminando o estresse de pesar alimentos o tempo todo:
            </p>

            <div className="space-y-3 pt-2">
              <div className="flex items-start gap-3 p-3 rounded-2xl bg-emerald-50/70 border border-emerald-100">
                <div className="w-7 h-7 rounded-xl bg-emerald-600 text-white font-black text-xs flex items-center justify-center shrink-0">
                  50%
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-800">Vegetais Coloridos e Folhas Verdes</h4>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    Ricos em fibras solúveis e insolúveis, vitaminas A, C, K e fitoquímicos protetores que promovem saciedade mecânica.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 rounded-2xl bg-sky-50/70 border border-sky-100">
                <div className="w-7 h-7 rounded-xl bg-sky-600 text-white font-black text-xs flex items-center justify-center shrink-0">
                  25%
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-800">Proteínas Nobres de Alta Densidade</h4>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    Frango, peixes, ovos caipiras, tofu ou cortes magros. Essenciais para preservar massa magra e elevar o efeito térmico da digestão.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 rounded-2xl bg-amber-50/70 border border-amber-100">
                <div className="w-7 h-7 rounded-xl bg-amber-600 text-white font-black text-xs flex items-center justify-center shrink-0">
                  25%
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-800">Carboidratos Complexos e Raízes</h4>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    Batata doce, mandioca, arroz integral, quinoa ou lentilhas. Fornecem glicose estável sem causar picos repentinos de insulina.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 6. SECTION: HÁBITOS DIÁRIOS QUE TRANSFORMAM O METABOLISMO                 */}
      {/* ========================================================================= */}
      <div className="w-full mb-14 sm:mb-20">
        <div className="text-center max-w-2xl mx-auto mb-8 sm:mb-10">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-100/70 text-teal-800 text-xs font-bold mb-2">
            <Clock className="w-3.5 h-3.5 text-teal-600" />
            Rotina Funcional
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-slate-800 tracking-tight">
            5 Hábitos Diários de Alto Impacto Metabólico
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-2 leading-relaxed">
            Consistência supera intensidade. Incorporar esses passos na sua rotina matinal e noturna ativa a renovação celular diária.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Habits List */}
          <div className="lg:col-span-7 space-y-3">
            {/* Habit 1 */}
            <div className="bg-white/90 backdrop-blur-md rounded-2xl p-4 border border-slate-100 shadow-2xs hover:border-emerald-300 hover:shadow-md transition-all">
              <div className="flex items-center gap-3">
                <span className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold text-xs shrink-0">
                  01
                </span>
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs sm:text-sm font-bold text-slate-800">
                      Despertar Hídrico com Eletrólitos
                    </h4>
                    <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                      07:00
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Beba 400 a 500ml de água morna com algumas gotas de limão ao acordar. Reativa a motilidade gástrica e compensa as perdas respiratórias do sono.
                  </p>
                </div>
              </div>
            </div>

            {/* Habit 2 */}
            <div className="bg-white/90 backdrop-blur-md rounded-2xl p-4 border border-slate-100 shadow-2xs hover:border-emerald-300 hover:shadow-md transition-all">
              <div className="flex items-center gap-3">
                <span className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center font-bold text-xs shrink-0">
                  02
                </span>
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs sm:text-sm font-bold text-slate-800">
                      30g de Proteína no Café da Manhã
                    </h4>
                    <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">
                      08:30
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Ovos mexidos com cúrcuma, tofu ou iogurte com sementes reduzem o pico vespertino de grelina (hormônio da fome) e mantêm o foco mental aguçado.
                  </p>
                </div>
              </div>
            </div>

            {/* Habit 3 */}
            <div className="bg-white/90 backdrop-blur-md rounded-2xl p-4 border border-slate-100 shadow-2xs hover:border-emerald-300 hover:shadow-md transition-all">
              <div className="flex items-center gap-3">
                <span className="w-8 h-8 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center font-bold text-xs shrink-0">
                  03
                </span>
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs sm:text-sm font-bold text-slate-800">
                      Caminhada Digestiva de 10 a 15 Minutos
                    </h4>
                    <span className="text-[10px] font-semibold text-sky-700 bg-sky-50 px-2 py-0.5 rounded-full">
                      Pós-Almoço
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Estudos clínicos comprovam que uma caminhada leve após a principal refeição reduz a glicemia pós-prandial em até 32% por captação muscular via GLUT-4.
                  </p>
                </div>
              </div>
            </div>

            {/* Habit 4 */}
            <div className="bg-white/90 backdrop-blur-md rounded-2xl p-4 border border-slate-100 shadow-2xs hover:border-emerald-300 hover:shadow-md transition-all">
              <div className="flex items-center gap-3">
                <span className="w-8 h-8 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center font-bold text-xs shrink-0">
                  04
                </span>
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs sm:text-sm font-bold text-slate-800">
                      Mastigação Consciente e Pausa nas Telas
                    </h4>
                    <span className="text-[10px] font-semibold text-teal-700 bg-teal-50 px-2 py-0.5 rounded-full">
                      Refeições
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Comer sem olhar para smartphones permite que o cérebro processe a leptina (sinal de saciedade) 20 minutos após a primeira garfada, evitando excessos.
                  </p>
                </div>
              </div>
            </div>

            {/* Habit 5 */}
            <div className="bg-white/90 backdrop-blur-md rounded-2xl p-4 border border-slate-100 shadow-2xs hover:border-emerald-300 hover:shadow-md transition-all">
              <div className="flex items-center gap-3">
                <span className="w-8 h-8 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-xs shrink-0">
                  05
                </span>
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs sm:text-sm font-bold text-slate-800">
                      Higiene do Sono e Janela de Jejum Noturno
                    </h4>
                    <span className="text-[10px] font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full">
                      21:30
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Encerrar o jantar 2 a 3 horas antes de deitar permite que o fígado concentre energia na autofagia e regeneração tecidual profunda enquanto você dorme.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Right Image */}
          <div className="lg:col-span-5">
            <div className="relative rounded-2xl sm:rounded-3xl overflow-hidden shadow-xl border border-white/80 dark:border-slate-800/80 group">
              <img
                src="/images/wellness-habits.jpg"
                alt="Rotina e Hábitos Saudáveis"
                className="w-full h-[320px] sm:h-[400px] object-cover rounded-2xl sm:rounded-3xl transition-transform duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-0 rounded-2xl sm:rounded-3xl bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-transparent pointer-events-none" />
              <div className="absolute bottom-5 left-5 right-5 text-white">
                <span className="inline-block px-2.5 py-0.5 rounded-full bg-emerald-500/20 backdrop-blur-xs border border-emerald-400/30 text-[10px] font-bold text-emerald-300 uppercase tracking-wider mb-1.5">
                  Mindset Nutricional
                </span>
                <p className="text-sm sm:text-base font-bold leading-snug text-white drop-shadow-xs">
                  "Sua saúde é o reflexo direto dos hábitos que você pratica todos os dias com carinho e consistência."
                </p>
                <p className="text-[11px] text-emerald-200/90 font-medium mt-1">Dra. Maria Eduarda • Nutricionista Clínica</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 7. SECTION: CALCULADORA INTERATIVA DE HIDRATAÇÃO & FIBRAS                 */}
      {/* ========================================================================= */}
      <div className="w-full bg-gradient-to-br from-emerald-500/10 via-teal-500/5 to-white/90 backdrop-blur-xl rounded-3xl border border-emerald-200/80 p-6 sm:p-8 shadow-xl mb-14 sm:mb-20">
        <div className="max-w-3xl mx-auto">
          <div className="flex items-center gap-2.5 text-emerald-700 mb-2">
            <div className="w-8 h-8 rounded-xl bg-emerald-100 flex items-center justify-center font-bold">
              <Calculator className="w-4 h-4 text-emerald-700" />
            </div>
            <span className="text-xs font-black uppercase tracking-wider">
              Simulador Clínico Rápido
            </span>
          </div>

          <h3 className="text-xl sm:text-2xl font-black text-slate-800">
            Descubra sua Necessidade Hídrica e de Fibras Diária
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 mt-1 mb-6">
            Ajuste seu peso corporal e nível de atividade física para calcular a meta de ingestão recomendada:
          </p>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
            {/* Controls */}
            <div className="md:col-span-7 space-y-5 bg-white/80 p-5 rounded-2xl border border-emerald-100">
              {/* Weight Slider */}
              <div>
                <div className="flex justify-between items-center mb-1.5">
                  <label className="text-xs font-bold text-slate-700">Seu Peso Atual:</label>
                  <span className="text-base font-black text-emerald-700 bg-emerald-50 px-3 py-0.5 rounded-xl border border-emerald-200">
                    {calcWeight} kg
                  </span>
                </div>
                <input
                  type="range"
                  min="40"
                  max="150"
                  step="1"
                  value={calcWeight}
                  onChange={(e) => setCalcWeight(Number(e.target.value))}
                  className="w-full h-2.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-emerald-600"
                />
                <div className="flex justify-between text-[10px] text-slate-400 font-semibold mt-1">
                  <span>40 kg</span>
                  <span>70 kg</span>
                  <span>100 kg</span>
                  <span>150 kg</span>
                </div>
              </div>

              {/* Activity Level Selector */}
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1.5">
                  Nível de Atividade Física:
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setActivityLevel('leve')}
                    className={`py-2 px-2.5 rounded-xl text-xs font-bold transition-all border ${
                      activityLevel === 'leve'
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    Leve
                  </button>
                  <button
                    type="button"
                    onClick={() => setActivityLevel('moderado')}
                    className={`py-2 px-2.5 rounded-xl text-xs font-bold transition-all border ${
                      activityLevel === 'moderado'
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    Moderado
                  </button>
                  <button
                    type="button"
                    onClick={() => setActivityLevel('intenso')}
                    className={`py-2 px-2.5 rounded-xl text-xs font-bold transition-all border ${
                      activityLevel === 'intenso'
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    Intenso
                  </button>
                </div>
              </div>
            </div>

            {/* Results Cards */}
            <div className="md:col-span-5 space-y-3">
              {/* Water Metric */}
              <div className="bg-gradient-to-br from-teal-500 to-emerald-600 text-white p-4 rounded-2xl shadow-md">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-bold text-teal-100 flex items-center gap-1.5">
                    <Droplets className="w-4 h-4" /> Água Recomendada
                  </span>
                  <span className="text-[10px] bg-white/20 px-2 py-0.5 rounded-full font-semibold">
                    Diário
                  </span>
                </div>
                <div className="flex items-baseline gap-1.5 mt-1">
                  <span className="text-3xl font-black">{recommendedWater}</span>
                  <span className="text-sm font-bold text-teal-100">ml / dia</span>
                </div>
                <p className="text-[11px] text-teal-100 mt-1 font-medium">
                  Aproximadamente <span className="font-bold text-white">{recommendedCups} copos</span> de 250ml distribuídos ao longo do dia.
                </p>
              </div>

              {/* Fiber Metric */}
              <div className="bg-white p-4 rounded-2xl border border-emerald-100 shadow-sm">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <Apple className="w-4 h-4 text-emerald-600" /> Fibras Alimentares
                  </span>
                  <span className="text-[10px] bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full font-semibold border border-emerald-200">
                    Microbiota
                  </span>
                </div>
                <div className="flex items-baseline gap-1.5 mt-1">
                  <span className="text-2xl font-black text-slate-800">{recommendedFiber}</span>
                  <span className="text-xs font-bold text-slate-500">g / dia</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  Chia, linhaça, aveia em flocos e vegetais crus para saciedade contínua.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 8. SECTION: CARROSSEL & VITRINE DE PRATOS SAUDÁVEIS DO DIA A DIA          */}
      {/* ========================================================================= */}
      <div className="w-full mb-14 sm:mb-20">
        <div className="text-center max-w-2xl mx-auto mb-8 sm:mb-10">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold mb-2 shadow-2xs">
            <Utensils className="w-3.5 h-3.5 text-emerald-600" />
            Nutrição Prática e Acessível
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-slate-800 tracking-tight">
            Vitrine de Pratos Saudáveis do Cotidiano
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-2 leading-relaxed">
            Comer bem não exige receitas complexas ou ingredientes caros. Conheça 5 opções práticas, econômicas e fáceis de fazer com alimentos do dia a dia:
          </p>
        </div>

        {/* Dish Selector Tabs */}
        <div className="flex items-center justify-center gap-1.5 sm:gap-2 mb-6 overflow-x-auto pb-2 px-2 scrollbar-none">
          {healthyDishes.map((dish, idx) => (
            <button
              key={dish.id}
              onClick={() => setActiveDishIndex(idx)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all duration-200 cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                activeDishIndex === idx
                  ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/25 scale-102'
                  : 'bg-white/90 hover:bg-emerald-50 text-slate-600 border border-slate-200/80 hover:border-emerald-300'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${activeDishIndex === idx ? 'bg-white' : 'bg-emerald-500'}`} />
              <span>{dish.shortTitle}</span>
            </button>
          ))}
        </div>

        {/* Featured Dish Card with Carousel Controls */}
        <div className="relative bg-white/95 backdrop-blur-xl rounded-3xl border border-emerald-100 shadow-xl overflow-hidden mb-6">
          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Image Side */}
            <div className="lg:col-span-6 relative h-64 sm:h-80 lg:h-auto min-h-[260px] overflow-hidden">
              <img
                src={healthyDishes[activeDishIndex].image}
                alt={healthyDishes[activeDishIndex].title}
                className="w-full h-full object-cover transition-all duration-500 hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-transparent pointer-events-none" />

              {/* Badges on Image */}
              <div className="absolute top-4 left-4 flex flex-wrap gap-2">
                <span className="px-2.5 py-1 rounded-full bg-slate-900/80 backdrop-blur-md text-white text-[11px] font-bold border border-white/20">
                  ⏱️ {healthyDishes[activeDishIndex].time}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-emerald-600 text-white text-[11px] font-bold shadow-sm">
                  {healthyDishes[activeDishIndex].calories}
                </span>
              </div>

              <div className="absolute bottom-4 left-4 right-4 text-white">
                <span className="text-[10px] uppercase font-black tracking-wider px-2 py-0.5 rounded-md bg-white/20 backdrop-blur-md text-emerald-200">
                  {healthyDishes[activeDishIndex].tag}
                </span>
                <h3 className="text-xl sm:text-2xl font-black mt-1 text-white drop-shadow-sm">
                  {healthyDishes[activeDishIndex].title}
                </h3>
              </div>
            </div>

            {/* Content Side */}
            <div className="lg:col-span-6 p-6 sm:p-8 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-3 mb-4">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200/80">
                    Prato {activeDishIndex + 1} de {healthyDishes.length}
                  </span>

                  {/* Carousel Prev/Next Navigation */}
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() =>
                        setActiveDishIndex((prev) => (prev === 0 ? healthyDishes.length - 1 : prev - 1))
                      }
                      className="w-8 h-8 rounded-full bg-slate-100 hover:bg-emerald-50 border border-slate-200 flex items-center justify-center text-slate-700 hover:text-emerald-700 transition cursor-pointer active:scale-95"
                      title="Prato anterior"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() =>
                        setActiveDishIndex((prev) => (prev === healthyDishes.length - 1 ? 0 : prev + 1))
                      }
                      className="w-8 h-8 rounded-full bg-slate-100 hover:bg-emerald-50 border border-slate-200 flex items-center justify-center text-slate-700 hover:text-emerald-700 transition cursor-pointer active:scale-95"
                      title="Próximo prato"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <h4 className="text-base sm:text-lg font-bold text-slate-800 mb-1.5">
                  Ingredientes e Preparo Prático
                </h4>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed font-medium mb-4">
                  {healthyDishes[activeDishIndex].description}
                </p>

                <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-100/90 mb-4">
                  <div className="flex items-center gap-2 text-xs font-bold text-emerald-800 mb-1">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Benefício Clínico e Digestibilidade</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {healthyDishes[activeDishIndex].clinicalNote}
                  </p>
                </div>
              </div>

              <div>
                <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-slate-700">
                    <span className="text-slate-400 font-normal">Macros estimados: </span>
                    <span className="text-emerald-700">{healthyDishes[activeDishIndex].macros}</span>
                  </div>
                  <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-lg">
                    Preparo simples
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 5 Quick Cards Grid to allow direct click & overview */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
          {healthyDishes.map((dish, idx) => (
            <div
              key={dish.id}
              onClick={() => setActiveDishIndex(idx)}
              className={`group bg-white/90 backdrop-blur-md rounded-2xl overflow-hidden border transition-all duration-300 cursor-pointer flex flex-col ${
                activeDishIndex === idx
                  ? 'border-emerald-500 shadow-md ring-2 ring-emerald-500/20 scale-[1.02]'
                  : 'border-slate-200/80 hover:border-emerald-300 hover:shadow-md'
              }`}
            >
              <div className="relative h-24 sm:h-28 overflow-hidden">
                <img
                  src={dish.image}
                  alt={dish.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <span className="absolute top-1.5 right-1.5 bg-slate-900/80 text-white text-[9px] font-black px-1.5 py-0.5 rounded-md">
                  {dish.calories}
                </span>
              </div>
              <div className="p-2.5 flex-1 flex flex-col justify-between">
                <div>
                  <span className="text-[9px] font-bold text-emerald-700 uppercase tracking-wider">
                    {dish.tag}
                  </span>
                  <h5 className="text-xs font-bold text-slate-800 line-clamp-2 mt-0.5 group-hover:text-emerald-700 transition-colors">
                    {dish.title}
                  </h5>
                </div>
                <div className="mt-2 text-[10px] font-semibold text-slate-500 flex items-center justify-between">
                  <span>⏱️ {dish.time}</span>
                  <span className="text-emerald-600 font-bold">Ver detalhes →</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 9. SECTION: POR QUE O ACOMPANHAMENTO CLÍNICO É EFICAZ                      */}
      {/* ========================================================================= */}
      <div className="w-full bg-white/95 backdrop-blur-xl rounded-3xl border border-emerald-100 p-6 sm:p-10 shadow-lg mb-12 sm:mb-16">
        <div className="text-center max-w-2xl mx-auto mb-8">
          <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
            Diferencial NutriClinical
          </span>
          <h3 className="text-2xl sm:text-3xl font-black text-slate-800 mt-2">
            A Diferença Entre Uma Dieta Genérica e Uma Prescrição Clínica
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            Dietas restritivas da internet falham porque desconsideram a individualidade bioquímica.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="p-5 rounded-2xl bg-slate-50/80 border border-slate-100">
            <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center mb-3">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <h4 className="text-sm font-bold text-slate-800">Avaliação Antropométrica 360°</h4>
            <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
              Mapeamento de composição corporal, percentual de gordura, taxa metabólica basal e curvas reais de evolução no consultório.
            </p>
          </div>

          <div className="p-5 rounded-2xl bg-slate-50/80 border border-slate-100">
            <div className="w-9 h-9 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center mb-3">
              <HeartPulse className="w-5 h-5" />
            </div>
            <h4 className="text-sm font-bold text-slate-800">Prescrição Clínica e Calibração Contínua</h4>
            <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
              Ajustes baseados em individualidade bioquímica, biomarcadores e resposta metabólica real do paciente para adesão sustentável.
            </p>
          </div>

          <div className="p-5 rounded-2xl bg-slate-50/80 border border-slate-100">
            <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center mb-3">
              <MessageSquare className="w-5 h-5" />
            </div>
            <h4 className="text-sm font-bold text-slate-800">Canal Direto Sem Barreiras</h4>
            <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
              Dúvidas no mercado ou restaurante? O paciente conta com chat direto para tirar dúvidas sobre substituições em tempo real.
            </p>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 10. RODAPÉ INSTITUCIONAL ELEGANTE E COMPLETO                               */}
      {/* ========================================================================= */}
      <footer className="w-full border-t border-slate-200/80 pt-8 mt-4 text-center">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 max-w-4xl mx-auto px-4 mb-6">
          <div className="flex items-center gap-2 text-slate-800">
            <div className="w-6 h-6 rounded-full overflow-hidden border border-emerald-500/30">
              <img src="/logo.png" alt="NutriClinical" className="w-full h-full object-cover" />
            </div>
            <span className="font-extrabold text-sm tracking-tight">
              Nutri<span className="text-emerald-600">Clinical</span>
            </span>
          </div>

          <div className="flex items-center gap-4 text-xs font-semibold text-slate-500">
            <button onClick={handleNutri} className="hover:text-emerald-600 transition-colors">
              Área da Nutricionista
            </button>
            <span>•</span>
            <button onClick={handlePatient} className="hover:text-sky-600 transition-colors">
              Área do Paciente
            </button>
            <span>•</span>
            <span className="text-slate-400">CRN-3 / CRM Ativo</span>
          </div>
        </div>

        <p className="text-[11px] sm:text-xs font-medium text-slate-400 tracking-wide max-w-xl mx-auto px-4">
          © 2026 NutriClinical • Dra. Maria Eduarda • Nutrição Clínica Funcional e Esportiva • Todos os direitos reservados.
        </p>
      </footer>
    </div>
  );
};

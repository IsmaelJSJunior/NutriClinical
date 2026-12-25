/**
 * SERVIDOR DO NUTRICLINICAL (contas de acesso e inteligência artificial)
 *
 * Este arquivo só define as rotas. Quem o coloca no ar é:
 *  - server.ts     -> no seu computador (npm run dev / npm start)
 *  - api/index.ts  -> na Vercel (site publicado)
 */
import express from "express";
import { GoogleGenAI, Type, ThinkingLevel } from "@google/genai";
import dotenv from "dotenv";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import type { Request, Response, NextFunction } from "express";
import {
  normalizePatientCode,
  isValidPatientCode,
  patientEmailFromCode,
  MIN_PASSWORD_LENGTH,
} from "../src/lib/patientAccount.js";

dotenv.config();

// =====================================================================
// SUPABASE (lado do servidor)
// A chave "service_role" dá acesso total ao banco: ela fica SÓ aqui no
// servidor (arquivo .env) e nunca vai para o navegador.
// =====================================================================
const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "";
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
/** Limite diário de pedidos de IA por profissional (protege o custo da chave do Gemini). */
const PROFESSIONAL_DAILY_AI_LIMIT = Math.max(1, parseInt(process.env.PROFESSIONAL_DAILY_AI_LIMIT || "60", 10) || 60);
const PATIENT_DAILY_RECIPE_LIMIT = 4;

const supabaseAdmin: SupabaseClient | null =
  SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY
    ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null;

if (!supabaseAdmin) {
  console.warn(
    "[NutriClinical] SUPABASE_URL/VITE_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY não definidos. " +
      "As rotas de IA e de contas de paciente ficarão bloqueadas."
  );
}

interface AuthedUser {
  id: string;
  role: "admin" | "nutri" | "patient";
  patientCode: string | null;
  /** Profissional dono dos dados (o próprio profissional, ou o profissional do paciente). */
  ownerId: string | null;
  /** Nome do profissional para usar nos textos da IA. */
  professionalName: string;
  professionalTitle: string;
}

/** Confere o token de login enviado pelo app e descobre quem é o usuário. */
async function requireUser(req: Request, res: Response, next: NextFunction) {
  if (!supabaseAdmin) {
    return res.status(503).json({ error: "Servidor sem configuração do Supabase. Veja CONFIGURAR-SUPABASE.md." });
  }
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return res.status(401).json({ error: "Faça login para usar este recurso." });

  try {
    const { data, error } = await supabaseAdmin.auth.getUser(token);
    if (error || !data.user) return res.status(401).json({ error: "Sessão expirada. Entre novamente." });

    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("role, patient_code, nutri_id, display_name, full_name, profession, active")
      .eq("id", data.user.id)
      .maybeSingle();
    if (!profile) return res.status(403).json({ error: "Usuário sem perfil de acesso." });
    if (profile.active === false) return res.status(403).json({ error: "Conta desativada pelo administrador." });

    const role = profile.role === "admin" ? "admin" : profile.role === "nutri" ? "nutri" : "patient";
    let pro: any = role === "patient" ? null : profile;
    if (role === "patient" && profile.nutri_id) {
      const { data: owner } = await supabaseAdmin
        .from("profiles")
        .select("display_name, full_name, profession, active")
        .eq("id", profile.nutri_id)
        .maybeSingle();
      if (!owner || owner.active === false) {
        return res.status(403).json({ error: "O acesso do seu profissional está suspenso no momento." });
      }
      pro = owner;
    }

    (req as any).user = {
      id: data.user.id,
      role,
      patientCode: profile.patient_code ? normalizePatientCode(profile.patient_code) : null,
      ownerId: role === "patient" ? profile.nutri_id || null : data.user.id,
      professionalName: (pro?.display_name || pro?.full_name || "").trim() || "Seu profissional de saúde",
      professionalTitle: (pro?.profession || "").trim() || "Profissional de saúde",
    } as AuthedUser;
    next();
  } catch (e: any) {
    console.error("[auth] Falha ao validar token:", e?.message || e);
    res.status(500).json({ error: "Falha ao validar sua sessão." });
  }
}

function requireNutri(req: Request, res: Response, next: NextFunction) {
  // O administrador também atende os próprios pacientes
  if (!["nutri", "admin"].includes((req as any).user?.role)) {
    return res.status(403).json({ error: "Recurso exclusivo do profissional." });
  }
  next();
}

function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if ((req as any).user?.role !== "admin") {
    return res.status(403).json({ error: "Recurso exclusivo do administrador da plataforma." });
  }
  next();
}

/** Conta 1 uso de IA do profissional no dia; responde 429 quando passa do limite. */
async function consumeProfessionalAi(req: Request, res: Response, next: NextFunction) {
  const user = (req as any).user as AuthedUser;
  if (user.role === "patient") return next();
  try {
    const key = `pro:${user.id}`;
    const used = await getRecipeUsage(key);
    if (used >= PROFESSIONAL_DAILY_AI_LIMIT) {
      return res.status(429).json({
        error: `Você atingiu o limite de ${PROFESSIONAL_DAILY_AI_LIMIT} usos da IA por hoje. O limite renova à meia-noite.`,
      });
    }
    await addRecipeUsage(key, 1);
  } catch (e: any) {
    console.warn("[ai] Falha ao contar uso da IA:", e?.message || e);
  }
  next();
}

// Limite simples de pedidos por usuário (protege a cota/custo da IA).
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${(req as any).user?.id || req.ip}:${req.path}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || bucket.resetAt < now) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (bucket.count >= maxRequests) {
      const waitMin = Math.ceil((bucket.resetAt - now) / 60000);
      return res.status(429).json({ error: `Muitos pedidos seguidos. Aguarde cerca de ${waitMin} minuto(s).` });
    }
    bucket.count++;
    next();
  };
}
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of rateBuckets) if (v.resetAt < now) rateBuckets.delete(k);
}, 10 * 60 * 1000).unref();

/** Texto seguro: converte para string e corta no tamanho máximo. */
function str(value: unknown, max = 2000): string {
  if (value === undefined || value === null) return "";
  return String(value).slice(0, max);
}

function todayInBrazil(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
}

async function getRecipeUsage(patientCode: string): Promise<number> {
  const { data } = await supabaseAdmin!
    .from("ai_usage")
    .select("count")
    .eq("patient_code", patientCode)
    .eq("day", todayInBrazil())
    .maybeSingle();
  return data?.count ?? 0;
}

async function addRecipeUsage(patientCode: string, amount: number): Promise<number> {
  const current = await getRecipeUsage(patientCode);
  const next = current + amount;
  await supabaseAdmin!
    .from("ai_usage")
    .upsert({ patient_code: patientCode, day: todayInBrazil(), count: next });
  return next;
}

const app = express();

app.disable("x-powered-by");
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  next();
});
app.use(express.json({ limit: "1mb" }));

// Todas as rotas de IA exigem login e têm limite de uso
app.use("/api/ai", requireUser, rateLimit(30, 10 * 60 * 1000));
app.post("/api/ai/*", consumeProfessionalAi);

// Lazy initializer for Google Gen AI
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
      timeout: 120000,
    },
  });
}

// Health check endpoint
app.get("/api/health", (_req, res) => {
  // Diz só SE cada parte está configurada (nunca mostra o valor das chaves).
  res.json({
    status: "ok",
    banco: supabaseAdmin ? "configurado" : "faltando",
    ia: process.env.GEMINI_API_KEY ? "configurada" : "faltando",
    timestamp: new Date().toISOString(),
  });
});

// Fallback Generators for Maximum Resilience
function generateFallbackMealPlan(body: any) {
  const { nome, sexo, peso, altura, percentualGordura, objetivo, tipoDieta, calorias, sintomas, agua } = body;
  const dietName = tipoDieta && tipoDieta !== "Padrão (IA Livre)" ? tipoDieta : "Equilibrada Funcional";
  const cal = str(calorias, 30);
  const calText = cal ? (cal.includes("kcal") ? cal : `${cal} kcal`) : "1800 kcal";
  const pesoKg = parseFloat(String(peso || "").replace(",", "."));
  // Meta hídrica padronizada: 40 ml/kg (mesma regra das telas do app)
  const waterText = pesoKg > 0 ? `${Math.round(pesoKg * 40)} ml/dia` : agua ? `${agua} L/dia` : "2.5 L/dia";
  
  return {
    // Avisa o app que este NÃO é um plano personalizado pela IA
    fallback: true,
    mealPlan: `⚠️ MODELO GENÉRICO — a IA estava indisponível. Este plano NÃO considera restrições/alergias do paciente; revise antes de entregar.\n\n🎯 Dieta baseada em: ${dietName} | Meta Calórica: ${calText}\n\n🌅 Café da Manhã (07:30)\n• 2 ovos mexidos com cúrcuma e azeite extravirgem (ou 1 porção de tofu grelhado com gergelim)\n• 1 fatia de pão 100% integral ou 80g de mandioca/batata-doce cozida\n• 1 xícara de café preto sem açúcar ou chá verde com limão\n• 1 fatia de mamão papaya com 1 colher de semente de chia\n\n🍽️ Almoço (12:30)\n• 150g de filé de frango grelhado ou filé de peixe assado com ervas finas\n• 4 colheres de sopa de arroz integral ou batata doce cozida\n• 1 concha média de feijão preto ou lentilha cozida\n• Salada verde à vontade (rúcula, alface, tomate, pepino) com azeite extravirgem e gotas de limão\n• Legumes cozidos no vapor (brócolis e cenoura)\n\n🍎 Lanche da Tarde (16:00)\n• 1 iogurte natural desnatado (ou versão sem lactose) com 1 colher de farelo de aveia\n• 1 maçã média picada com canela em pó\n• 4 castanhas-do-pará ou 10 amêndoas cruas\n\n🌙 Jantar (19:30)\n• 1 prato de sopa de legumes nutritiva com carne magra desfiada OU 1 omelete de 2 ovos com espinafre e tomate\n• Salada de folhas verdes com 1 colher de sobremesa de azeite de oliva\n\n🍵 Ceia (21:30 - Opcional)\n• 1 xícara de chá de camomila ou melissa com gotas de própolis`,
    training: `🏃‍♂️ Plano de Exercícios Personalizado:\n• Frequência: 4 a 5x por semana (45 a 60 minutos por sessão)\n• Musculação / Treinamento de Força: Foco em progressão de carga e grandes grupos musculares\n• Exercício Cardiovascular: 20 a 25 min de caminhada rápida ou bicicleta após o treino com intensidade moderada\n• Alongamento e mobilidade articular no início e término dos treinos`,
    supplements: `💊 Suplementação Clínica Estratégica:\n• Creatina Monohidratada: 3g a 5g ao dia em qualquer horário com água\n• Ômega-3 (EPA/DHA concentrado): 1 cápsula de 1000mg após o almoço\n• Vitamina D3 (2000 UI) + K2 (MK-7 100mcg): 1 cápsula após a primeira refeição contendo lipídios bons\n• Magnésio Bisglicinato (200mg a 300mg): 1 cápsula 40 minutos antes de dormir para relaxamento neuromuscular e sono`,
    deficiencias: sintomas && sintomas.trim() !== ""
      ? `A queixa clínica relatada ("${sintomas}") indica necessidade de atenção metabólica preventiva. Sugere-se rastreio laboratorial preventivo incluindo: Hemograma completo, Ferritina sérica, 25-OH Vitamina D, TSH, T4 Livre, Glicemia de jejum, Perfil lipídico e Magnésio sérico.`
      : `Sem indicativos clínicos urgentes de carências nutricionais baseados no relato inicial. Manter excelente hidratação diária (${waterText}) e consumo variado de micronutrientes antioxidantes.`
  };
}

function generateFallbackRecipes(promptQuery: string, count: number = 2) {
  const isSweet = /doce|sobremesa|panqueca|banana|cacau|fruta|bolo/i.test(promptQuery);
  
  if (isSweet) {
    return [
      {
        nome: "Bowl Funcional de Frutas Vermelhas com Creme de Chia",
        tempo: "10 min",
        ingredientes: "• 150ml de leite vegetal ou iogurte natural\n• 2 colheres de sopa de sementes de chia\n• 1 xícara de frutas vermelhas (morangos, mirtilos)\n• 1 colher de sobremesa de mel ou xilitol\n• 1 colher de sopa de lâminas de amêndoas tostadas",
        preparo: "1. Misture a chia com o leite vegetal e deixe hidratar por 5 minutos até formar um creme espesso.\n2. Em uma taça ou bowl, coloque a base de chia hidratada.\n3. Cubra com as frutas vermelhas frescas e decore com as amêndoas tostadas e um fio de mel.",
        nutricao: "Aprox. 240 kcal • 9g Proteínas • 28g Carboidratos • 10g Gorduras Boas • 7g Fibras"
      },
      {
        nome: "Muffin Rápido de Banana com Cacau 70% e Aveia",
        tempo: "18 min",
        ingredientes: "• 1 banana média madura amassada\n• 1 ovo inteiro\n• 3 colheres de sopa de farinha de aveia\n• 1 colher de sopa de cacau em pó 100%\n• 1 colher de chá de fermento em pó",
        preparo: "1. Misture todos os ingredientes em uma tigela até a massa ficar uniforme.\n2. Despeje em forminhas de silicone.\n3. Asse na Airfryer a 160°C por 10 a 12 minutos (ou forno a 180°C por 15 min).\n4. Sirva morno com uma xícara de café.",
        nutricao: "Aprox. 195 kcal • 8g Proteínas • 27g Carboidratos • 6g Gorduras Boas • 5g Fibras"
      }
    ].slice(0, count);
  }

  return [
    {
      nome: "Omelete Mediterrânea Proteica com Espinafre e Queijo Branco",
      tempo: "12 min",
      ingredientes: "• 2 ovos inteiros + 1 clara\n• 1 xícara de folhas de espinafre fresco\n• 50g de queijo branco (ricota ou minas frescal) em cubos\n• 4 tomates-cereja cortados ao meio\n• 1 colher de chá de azeite de oliva extravirgem\n• Orégano, sal marinho e pimenta-do-reino a gosto",
      preparo: "1. Bata os ovos e a clara com um garfo e tempere com sal e pimenta.\n2. Aqueça o azeite em frigideira antiaderente e refogue o espinafre e os tomates por 1 minuto.\n3. Despeje os ovos batidos e distribua o queijo branco.\n4. Deixe dourar em fogo baixo com a frigideira tampada por 3 minutos e dobre ao meio antes de servir.",
      nutricao: "Aprox. 230 kcal • 21g Proteínas • 5g Carboidratos • 14g Gorduras Boas • 2g Fibras"
    },
    {
      nome: "Frango Selado ao Molho de Laranja e Gengibre com Purê Rústico",
      tempo: "22 min",
      ingredientes: "• 150g de filé de peito de frango cortado em tiras\n• Suco de 1 laranja pera fresca\n• 1 colher de chá de gengibre ralado\n• 1 colher de sopa de azeite de oliva\n• 150g de mandioquinha ou batata doce cozida e amassada\n• Alecrim fresco e sal a gosto",
      preparo: "1. Tempere o frango com sal, pimenta e gengibre ralado.\n2. Aqueça o azeite e doure as tiras de frango em frigideira quente por 5 minutos.\n3. Acrescente o suco de laranja e deixe reduzir em fogo baixo até formar um molho brilhante.\n4. Sirva acompanhado do purê rústico aromatizado com alecrim.",
      nutricao: "Aprox. 340 kcal • 35g Proteínas • 32g Carboidratos • 8g Gorduras Boas • 4g Fibras"
    }
  ].slice(0, count);
}

// Nome do modelo pode ser trocado no .env (GEMINI_MODEL) sem mexer no código.
const GEMINI_MODEL = process.env.GEMINI_MODEL?.trim() || "gemini-3.6-flash";

// Helper to call Gemini with retry and exponential backoff
async function generateWithRetry(ai: GoogleGenAI, params: any, maxRetries = 2) {
  const delays = [1000, 2000];
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await ai.models.generateContent(params);
    } catch (err: any) {
      console.warn(`[Gemini API] Tentativa ${i + 1}/${maxRetries} falhou:`, err?.message || err);
      if (i === maxRetries - 1) throw err;
      await new Promise((r) => setTimeout(r, delays[i]));
    }
  }
  throw new Error("Falha em todas as tentativas com Gemini API");
}

// 1. Generate Full Nutrition Plan & Clinical Tracking
app.post("/api/ai/meal-plan", requireNutri, async (req, res) => {
  try {
    const ai = getGeminiClient();
    if (!ai) {
      return res.json(generateFallbackMealPlan(req.body));
    }

    const b = req.body || {};
    const nome = str(b.nome, 120);
    const idade = str(b.idade, 10);
    const sexo = str(b.sexo, 20);
    const peso = str(b.peso, 10);
    const altura = str(b.altura, 10);
    const objetivo = str(b.objetivo, 200);
    const exercicio = str(b.exercicio, 200);
    const restricoes = str(b.restricoes, 1500);
    const sintomas = str(b.sintomas, 1500);
    const tipoDieta = str(b.tipoDieta, 200);
    const calorias = str(b.calorias, 30);
    const agua = str(b.agua, 10);
    const percentualGordura = str(b.percentualGordura, 10);
    const classificacaoGordura = str(b.classificacaoGordura, 60);
    const densidadeCorporal = str(b.densidadeCorporal, 10);
    const cintura = str(b.cintura, 10);
    const abdomen = str(b.abdomen, 10);
    const quadril = str(b.quadril, 10);
    const observacoes = str(b.observacoes, 2000);
    const instrucoesIA = str(b.instrucoesIA, 2000);

    const sexoDesc = sexo === "M" ? "Masculino" : sexo === "F" ? "Feminino" : (sexo || "Não informado");
    const compCorporal = percentualGordura ? ` | % Gordura Corporal: ${percentualGordura}% (${classificacaoGordura || "estimada"})` : "";
    const densidadeDesc = densidadeCorporal ? ` | Densidade: ${densidadeCorporal} g/cm³` : "";
    const medidasDesc = (cintura || abdomen || quadril) ? ` | Circunferências (cm): Cintura ${cintura || "--"}, Abdômen ${abdomen || "--"}, Quadril ${quadril || "--"}` : "";
    const aguaDesc = agua ? ` | Consumo Hídrico Atual: ${agua} L/dia` : "";

    const prompt = `Crie uma prescrição nutricional e clínica completa, personalizada e baseada em evidências para o paciente:
Nome: ${nome || "Paciente"} | Sexo Biológico: ${sexoDesc} | Idade: ${idade || "Não informada"} | Peso: ${peso}kg | Altura: ${altura}cm${compCorporal}${densidadeDesc}${medidasDesc}${aguaDesc}
Objetivo Clínico: ${objetivo || "Emagrecimento"}
Nível de Atividade Física: ${exercicio || "Sedentário"}
Restrições/Alergias Alimentares: ${restricoes || "Nenhuma relatada"}
Sintomas / Queixas Clínicas: ${sintomas || "Nenhuma queixa relatada"}
Estratégia Nutricional Selecionada: ${tipoDieta || "Padrão (IA Livre)"}
Meta Calórica Estipulada: ${calorias ? (calorias.includes("kcal") ? calorias : `${calorias} kcal`) : "1800 kcal"}
Observações do Paciente: ${observacoes || "Nenhuma"}
Instruções Adicionais do Profissional: ${instrucoesIA || "Prescrição padrão balanceada"}

DIRETRIZES OBRIGATÓRIAS:
1. No campo "mealPlan", OBRIGATORIAMENTE inicie o texto com a seguinte linha de cabeçalho exata:
"🎯 Dieta baseada em: ${tipoDieta ? tipoDieta : "Padrão (IA Livre)"} | Meta Calórica: ${calorias ? (calorias.includes("kcal") ? calorias : `${calorias} kcal`) : "1800 kcal"}\n\n"
2. Estruture as refeições detalhadas em tópicos compactos. OBRIGATORIAMENTE inclua o horário sugerido ao lado do título de cada refeição entre parênteses (ex: 🌅 Café da Manhã (07:30), 🍽️ Almoço (12:30), 🍎 Lanche da Tarde (16:00), 🌙 Jantar (19:30), 🍵 Ceia (21:30)). Todas as refeições prescritas devem conter horários sugeridos.
3. Liste os alimentos logo a seguir com o marcador "• " (um alimento por linha), com quantidades claras (gramas, colheres ou unidades) e opções de substituição fáceis. NÃO use asteriscos duplos (**) ou formatação markdown complexa no texto; mantenha limpo, direto e legível. Pule apenas uma linha entre cada refeição.
4. Respeite com rigor absoluto quaisquer restrições alimentares ou alergias relatadas (${restricoes || "Nenhuma"}).
5. No campo "training", sugira uma rotina de exercícios físicos personalizada, frequência e intensidade perfeitamente alinhadas ao nível atual e ao objetivo (${objetivo}).
6. No campo "supplements", elabore uma lista de suplementação estratégica em tópicos com "• ", dosagens recomendadas e melhor horário de consumo (ex: creatina, ômega-3, vitaminas e minerais relevantes).
7. No campo "deficiencias", faça uma análise preditiva e inteligente de possíveis carências nutricionais (vitaminas, minerais, eletrólitos, desequilíbrios hormonais/metabólicos) com base estrita nas queixas clínicas e sintomas relatados ("${sintomas || "Nenhum"}"). Adote um tom clínico de alerta preventivo (ex.: "A queixa de fadiga e queda capilar pode sugerir carência de Ferritina/Ferro, Vitamina D3 ou Zinco. Recomenda-se solicitação de exames complementares: Hemograma completo, Ferritina sérica e 25-OH Vitamina D."). Se não houver sintomas, retorne: "Sem indicativos clínicos de carências nutricionais urgentes baseados no relato inicial. Manter excelente hidratação diária e ingestão balanceada de micronutrientes."`;

    const response = await generateWithRetry(ai, {
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        systemInstruction:
          "Nutricionista Clínica Especialista. Retorne exclusivamente JSON estruturado, denso e direto em tópicos, sem introduções ou preâmbulos fora do JSON.",
        responseMimeType: "application/json",
        temperature: 0.2,
        thinkingConfig: {
          thinkingLevel: ThinkingLevel.LOW,
        },
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            mealPlan: { type: Type.STRING, description: "Plano alimentar detalhado formatado com tópicos e cabeçalho" },
            training: { type: Type.STRING, description: "Recomendação de exercícios e treino" },
            supplements: { type: Type.STRING, description: "Lista de suplementação e dosagens" },
            deficiencias: { type: Type.STRING, description: "Análise preditiva de sintomas, possíveis carências e exames sugeridos" },
          },
          required: ["mealPlan", "training", "supplements", "deficiencias"],
        },
      },
    });

    const text = response.text?.trim();
    if (!text) {
      return res.json(generateFallbackMealPlan(req.body));
    }

    const data = JSON.parse(text);
    return res.json({ ...data, fallback: false });
  } catch (error: any) {
    console.error("Erro ao gerar plano nutricional, usando plano funcional seguro:", error?.message || error);
    return res.json(generateFallbackMealPlan(req.body));
  }
});

// 2. Refine Plan with AI ("Revisão Mágica")
app.post("/api/ai/refine-plan", requireNutri, async (req, res) => {
  try {
    const ai = getGeminiClient();
    const objetivo = str(req.body?.objetivo, 200);
    const restricoes = str(req.body?.restricoes, 1500);
    const instruction = str(req.body?.instruction, 2000);
    const cp = req.body?.currentPlan || {};
    const currentPlan = {
      mealPlan: str(cp.mealPlan, 12000),
      training: str(cp.training, 4000),
      supplements: str(cp.supplements, 4000),
      deficiencias: str(cp.deficiencias, 4000),
    };

    if (!ai) {
      return res.json({ ...currentPlan, fallback: true });
    }

    const prompt = `Ajuste clínico de conduta nutricional.
OBJETIVO: ${objetivo || "Manutenção"}
RESTRIÇÕES: ${restricoes || "Nenhuma"}

PLANO ATUAL:
[Plano Alimentar]: ${currentPlan?.mealPlan || ""}
[Treino]: ${currentPlan?.training || ""}
[Suplementação]: ${currentPlan?.supplements || ""}
[Rastreamento Clínico]: ${currentPlan?.deficiencias || ""}

INSTRUÇÃO DE AJUSTE:
"${instruction}"

Reescreva o plano aplicando com exatidão as alterações solicitadas, preservando os marcadores "•", cabeçalho e tópicos compactos. Não use asteriscos duplos.`;

    const response = await generateWithRetry(ai, {
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        systemInstruction: "Retorne o plano clínico revisado estritamente em formato JSON estruturado, direto e sem preâmbulos.",
        responseMimeType: "application/json",
        temperature: 0.2,
        thinkingConfig: {
          thinkingLevel: ThinkingLevel.LOW,
        },
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            mealPlan: { type: Type.STRING },
            training: { type: Type.STRING },
            supplements: { type: Type.STRING },
            deficiencias: { type: Type.STRING },
          },
          required: ["mealPlan", "training", "supplements", "deficiencias"],
        },
      },
    });

    const text = response.text?.trim();
    if (!text) {
      return res.json({ ...currentPlan, fallback: true });
    }
    const data = JSON.parse(text);
    return res.json({ ...data, fallback: false });
  } catch (error: any) {
    console.error("Erro na revisão mágica, mantendo base do plano:", error?.message || error);
    // Devolve o plano original sem alterações e avisa que a IA falhou
    return res.status(502).json({ error: "A IA não conseguiu revisar o plano agora. Nada foi alterado; tente novamente." });
  }
});

// 3. Smart Kitchen (Receitas Saudáveis)
// Quantas receitas o paciente ainda pode gerar hoje
app.get("/api/ai/recipes/quota", async (req, res) => {
  const user = (req as any).user as AuthedUser;
  if (user.role !== "patient" || !user.patientCode) {
    return res.json({ limit: null, used: 0, remaining: null });
  }
  const used = await getRecipeUsage(user.patientCode);
  return res.json({ limit: PATIENT_DAILY_RECIPE_LIMIT, used, remaining: Math.max(0, PATIENT_DAILY_RECIPE_LIMIT - used) });
});

app.post("/api/ai/recipes", async (req, res) => {
  const user = (req as any).user as AuthedUser;
  const recipeQuery = str(req.body?.prompt, 500);
  const objetivo = str(req.body?.objetivo, 200);
  const restricoes = str(req.body?.restricoes, 1500);
  let count = Math.min(4, Math.max(1, parseInt(String(req.body?.count ?? 2), 10) || 2));

  // Paciente: limite diário conferido AQUI no servidor (não dá para burlar pelo navegador)
  let remaining: number | null = null;
  if (user.role === "patient") {
    if (!user.patientCode) return res.status(403).json({ error: "Paciente sem código vinculado." });
    const used = await getRecipeUsage(user.patientCode);
    remaining = Math.max(0, PATIENT_DAILY_RECIPE_LIMIT - used);
    if (remaining <= 0) {
      return res.status(429).json({
        error: `Você atingiu o limite de ${PATIENT_DAILY_RECIPE_LIMIT} receitas por hoje. Volte amanhã!`,
        remaining: 0,
      });
    }
    count = Math.min(count, remaining);
  }

  const finish = async (recipes: any[], fallback: boolean) => {
    if (user.role === "patient" && user.patientCode && !fallback) {
      const used = await addRecipeUsage(user.patientCode, recipes.length);
      remaining = Math.max(0, PATIENT_DAILY_RECIPE_LIMIT - used);
    }
    return res.json({ recipes, fallback, remaining });
  };

  try {
    const ai = getGeminiClient();

    if (!ai) {
      return finish(generateFallbackRecipes(recipeQuery || "", count), true);
    }

    const prompt = `Chef gourmet funcional e nutricionista.
Objetivo: ${objetivo || "Alimentação Saudável e Equilibrada"}
Restrições: ${restricoes || "Nenhuma"}
Pedido: "${recipeQuery}"
Quantidade exata: ${count}

Crie ${count} receitas inovadoras, práticas e funcionais.
Para cada receita:
- nome apetitoso
- tempo estimado (ex: 15 min)
- ingredientes em lista com marcadores "• "
- modo de preparo passo a passo direto
- informação nutricional aproximada (calorias, proteínas, carboidratos, gorduras boas e fibras).
Sem asteriscos de markdown (**).`;

    const response = await generateWithRetry(ai, {
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        systemInstruction: "Retorne exclusivamente a lista JSON com as receitas solicitadas, sem preâmbulos.",
        responseMimeType: "application/json",
        temperature: 0.2,
        thinkingConfig: {
          thinkingLevel: ThinkingLevel.LOW,
        },
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            recipes: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  nome: { type: Type.STRING },
                  tempo: { type: Type.STRING },
                  ingredientes: { type: Type.STRING },
                  preparo: { type: Type.STRING },
                  nutricao: { type: Type.STRING },
                },
                required: ["nome", "tempo", "ingredientes", "preparo", "nutricao"],
              },
            },
          },
          required: ["recipes"],
        },
      },
    });

    const text = response.text?.trim();
    if (!text) {
      return finish(generateFallbackRecipes(recipeQuery || "", count), true);
    }
    const data = JSON.parse(text);
    const recipes = Array.isArray(data?.recipes) ? data.recipes.slice(0, count) : [];
    return finish(recipes, false);
  } catch (error: any) {
    console.error("Erro ao gerar receitas com Gemini, aplicando receitas funcionais:", error?.message || error);
    return finish(generateFallbackRecipes(recipeQuery || "", count), true);
  }
});

// Intent-aware and dynamic fallback generator
function getFallbackByIntent(pName: string, pIntent?: string, pMode?: string) {
  const name = pName || "";
  if (pMode === "patient-direct") {
    return `Olá, ${name}! Estou analisando seu plano alimentar ativo. Lembre-se de manter uma excelente hidratação ao longo do dia e seguir as porções recomendadas. Caso precise de uma substituição imediata, priorize fontes com perfil nutricional equivalente! ✨`;
  }
  switch (pIntent) {
    case "substitution":
      return `Olá ${name}! Para substituições no seu cardápio, priorize opções do mesmo grupo alimentar e com aporte calórico e proteico semelhante (ex.: trocar ovos por queijo magro tipo ricota ou tofu temperado; arroz por mandioca ou batata-doce). Me conte o que você tem disponível na sua cozinha para definirmos a melhor alternativa! 🥑✨`;
    case "motivation":
      return `Olá ${name}! Fico muito feliz em ver seu empenho e dedicação! Lembre-se que cada escolha saudável diária constrói seu resultado a longo prazo. Consistência e paciência superam qualquer perfeição. Estou 100% com você nessa jornada! 💪✨`;
    case "symptoms":
      return `Olá ${name}! Essa queixa que você relatou pode ocorrer em fases de adaptação metabólica ou ajustes de fibras. Beba bastante água ao longo do dia, mastigue devagar e evite alimentos ultraprocessados. Se o desconforto continuar, vamos investigar mais a fundo na consulta! 💧🌿`;
    case "schedule":
      return `Olá ${name}! Entendo perfeitamente que imprevistos na rotina acontecem. Podemos ajustar os horários das suas refeições para se encaixarem melhor no seu dia, mantendo os intervalos entre 3h e 4h e priorizando lanches fáceis de transportar. Como está sua rotina hoje? ⏰✨`;
    default:
      return `Olá ${name}! Analisei sua mensagem com atenção. É muito importante mantermos esse alinhamento constante para garantir que seu plano alimentar seja prazeroso e sustentável. Conte comigo para tirar qualquer dúvida ou ajustar detalhes! ✨`;
  }
}

// 4. Smart Chat Suggestion & AI Virtual Assistant for Nutritionist and Patient
app.post("/api/ai/chat-suggest", requireNutri, async (req, res) => {
  const user = (req as any).user as AuthedUser;
  try {
    const ai = getGeminiClient();
    const b = req.body || {};
    const lastPatientMessage = str(b.lastPatientMessage, 1000);
    const patientName = str(b.patientName, 120);
    const objetivo = str(b.objetivo, 200);
    const restricoes = str(b.restricoes, 1500);
    const sintomas = str(b.sintomas, 1500);
    const lastMealPlanSummary = str(b.lastMealPlanSummary, 600);
    const recentMessages = Array.isArray(b.recentMessages) ? b.recentMessages.slice(-5) : [];
    const mode = b.mode === "patient-direct" ? "patient-direct" : "nutri-suggestion";
    const intent = ["substitution", "motivation", "symptoms", "schedule", "general"].includes(b.intent) ? b.intent : "general";

    const defaultFallback = getFallbackByIntent(patientName, intent, mode);

    if (!ai) {
      return res.json({ suggestion: defaultFallback, fallback: true });
    }

    // Format recent conversation context (up to last 5 messages)
    const contextLines = Array.isArray(recentMessages) && recentMessages.length > 0
      ? recentMessages
          .slice(-5)
          .map((m: any) => `${m.sender === "patient" ? (patientName || "Paciente") : user.professionalName}: "${str(m?.text, 600).replace(/\n/g, " ")}"`)
          .join("\n")
      : "";

    let intentInstruction = "";
    if (intent === "substitution") {
      intentInstruction = `FOCO DA RESPOSTA (SUBSTITUIÇÃO DE ALIMENTOS & TROCAS PRÁTICAS):
- O paciente tem dúvida sobre o que comer ou trocar.
- Apresente 2 a 3 opções práticas e equivalentes do mesmo grupo de nutrientes (ex: proteína por proteína de valor biológico semelhante, carbo complexo por carbo complexo).
- Indique porções claras e práticas (ex: gramas, colheres ou unidades).
- Respeite RIGOROSAMENTE as restrições alimentares do paciente (${restricoes || "nenhuma restrição relatada"}).
- Incentive dizendo que flexibilidade inteligente garante constância e prazer no plano!`;
    } else if (intent === "motivation") {
      intentInstruction = `FOCO DA RESPOSTA (MOTIVAÇÃO, REFORÇO POSITIVO & ADESÃO):
- O paciente precisa de incentivo, acolhimento ou celebração de progresso.
- Elogie o compromisso de manter o contato e o foco no objetivo (${objetivo || "saúde e qualidade de vida"}).
- Traga uma mensagem inspiradora, lembrando que a consistência diária vence o imediatismo.
- Finalize com energia acolhedora e palavras de encorajamento profissional!`;
    } else if (intent === "symptoms") {
      intentInstruction = `FOCO DA RESPOSTA (ESCLARECER SINTOMA / QUEIXA CLÍNICA):
- O paciente está relatando desconforto, adaptação metabólica, inchaço, intestino preso, dor de cabeça leve ou fraqueza.
- Acolha a queixa e explique com clareza a fisiologia habitual em fases de mudança alimentar.
- Destaque o papel fundamental da hidratação com água, mastigação calma e reposição de eletrólitos/fibras.
- Oriente com segurança clínica quando procurar atendimento presencial caso o sintoma persista ou se intensifique.`;
    } else if (intent === "schedule") {
      intentInstruction = `FOCO DA RESPOSTA (AJUSTE DE HORÁRIOS & ROTINA DE TRABALHO):
- O paciente tem rotina corrida, reuniões, viagens ou horários variáveis de estudo/trabalho.
- Dê orientações práticas para adaptar o horário das refeições sem pular nutrientes importantes.
- Sugira preparações fáceis "para levar" ou opções que não estraguem com facilidade fora da geladeira.
- Enfatize a tranquilidade de adaptar a dieta à vida real do paciente, e não o oposto.`;
    } else {
      intentInstruction = `FOCO DA RESPOSTA (RESPOSTA COMPLETA & ORIENTAÇÃO NUTRICIONAL GERAL):
- Responda de forma abrangente, empática e acolhedora à última mensagem do paciente.
- Conecte suas orientações ao objetivo clínico do paciente (${objetivo || "saúde e qualidade de vida"}).`;
    }

    const isPatientDirect = mode === "patient-direct";
    const entropyId = `${Date.now()}-${Math.floor(Math.random() * 100000)}`;

    const prompt = `Você é ${user.professionalName} (${user.professionalTitle}), profissional de saúde especialista em nutrição.
[Atendimento clínico ID: ${entropyId}]
${isPatientDirect ? "O paciente está interagindo no portal para tirar uma dúvida imediata." : "O profissional quer enviar uma resposta profissional, humana, acolhedora e personalizada para o paciente no chat."}

DADOS DO PACIENTE:
- Nome: ${patientName || "Paciente"}
- Objetivo Clínico: ${objetivo || "Saúde e bem-estar"}
- Restrições Alimentares / Alergias: ${restricoes || "Nenhuma relatada"}
- Sintomas / Queixas Clínicas: ${sintomas || "Nenhum"}
- Resumo do Plano Alimentar Ativo: ${lastMealPlanSummary || "Plano nutricional ativo balanceado"}

${contextLines ? `HISTÓRICO RECENTE DO CHAT:\n${contextLines}\n` : ""}
ÚLTIMA MENSAGEM DO PACIENTE:
"${lastPatientMessage || "Olá Dra! Gostaria de tirar uma dúvida sobre meu plano alimentar."}"

${intentInstruction}

DIRETRIZES OBRIGATÓRIAS:
1. Responda em português do Brasil com tom acolhedor, altamente profissional, empático, claro e seguro. Use 1 a 3 emojis pertinentes.
2. Seja DINÂMICA, NATURAL e ESPECÍFICA para a mensagem recebida. NUNCA use respostas genéricas de robô ou frases clichês repetitivas. Varie a construção das frases e as saudações.
3. ATENÇÃO MÁXIMA ÀS RESTRIÇÕES: NUNCA sugira alimentos que violem as restrições alimentares ou alergias do paciente (${restricoes || "nenhuma"}).
4. Se o paciente enviou ou mencionou foto de prato/refeição, elogie a escolha, comente sobre a composição de cores, vegetais e fontes proteicas.
5. Mantenha a resposta com tamanho ideal para mensagem de chat (máximo de 2 a 3 parágrafos concisos e agradáveis de ler).`;

    const response = await generateWithRetry(ai, {
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        systemInstruction:
          `${user.professionalTitle} ${user.professionalName}. Retorne exclusivamente JSON com o campo 'suggestion'. Forneça sempre respostas clínicas únicas, empáticas, bem estruturadas e diretamente alinhadas ao foco clínico solicitado.`,
        responseMimeType: "application/json",
        temperature: 0.7,
        thinkingConfig: {
          thinkingLevel: ThinkingLevel.LOW,
        },
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            suggestion: { type: Type.STRING },
          },
          required: ["suggestion"],
        },
      },
    });

    const text = response.text?.trim();
    if (text) {
      try {
        const parsed = JSON.parse(text);
        if (parsed.suggestion) {
          return res.json({ suggestion: parsed.suggestion.trim() });
        }
      } catch {
        return res.json({ suggestion: text });
      }
    }

    return res.json({ suggestion: defaultFallback, fallback: true });
  } catch (error: any) {
    console.error("Erro ao sugerir resposta de chat:", error?.message || error);
    const fallback = getFallbackByIntent(str(req.body?.patientName, 120), req.body?.intent, req.body?.mode);
    return res.json({ suggestion: fallback, fallback: true });
  }
});

// =====================================================================
// CONTAS DE PACIENTE
// O profissional define a senha do paciente; o servidor cria/atualiza a
// conta no Supabase Auth. A senha NÃO fica salva no prontuário.
// =====================================================================
async function findAuthUserIdByEmail(email: string): Promise<string | null> {
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await supabaseAdmin!.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const users = (data?.users || []) as Array<{ id: string; email?: string }>;
    const found = users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
    if (found) return found.id;
    if (users.length < 200) return null;
  }
  return null;
}

app.post(
  "/api/patients/account",
  requireUser,
  requireNutri,
  rateLimit(60, 10 * 60 * 1000),
  async (req, res) => {
    let code = normalizePatientCode(str(req.body?.patientCode, 40));
    const password = typeof req.body?.password === "string" ? req.body.password : "";

    if (!isValidPatientCode(code)) {
      return res.status(400).json({ error: "Código inválido: use só letras e números (3 a 20 caracteres)." });
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      return res.status(400).json({ error: `A senha precisa ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.` });
    }

    try {
      if (req.body?.autoCode === true) {
        const free = await findFreePatientCode(code);
        if (!free) return res.status(409).json({ error: "Este código já está em uso. Digite outro código para o paciente." });
        code = free;
      }
      const email = patientEmailFromCode(code);
      const requester = (req as any).user as AuthedUser;
      const { data: profile } = await supabaseAdmin!
        .from("profiles")
        .select("id, nutri_id")
        .eq("patient_code", code)
        .maybeSingle();

      // O código é único na plataforma: não pode pertencer a outro profissional
      const { data: patientRow } = await supabaseAdmin!
        .from("patients")
        .select("nutri_id")
        .eq("code", code)
        .maybeSingle();
      if (
        (profile && profile.nutri_id && profile.nutri_id !== requester.id) ||
        (patientRow && patientRow.nutri_id && patientRow.nutri_id !== requester.id)
      ) {
        return res.status(409).json({ error: "Este código já está em uso na plataforma. Gere um novo código para o paciente." });
      }

      let userId = profile?.id as string | undefined;

      if (userId) {
        const { error } = await supabaseAdmin!.auth.admin.updateUserById(userId, { password });
        if (error) throw error;
        return res.json({ ok: true, created: false, code });
      }

      const { data: created, error: createError } = await supabaseAdmin!.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { patient_code: code, account_type: "patient" },
      });
      if (createError) {
        // Conta já existia sem perfil: reaproveita
        userId = (await findAuthUserIdByEmail(email)) || undefined;
        if (!userId) throw createError;
        const { error } = await supabaseAdmin!.auth.admin.updateUserById(userId, { password });
        if (error) throw error;
      } else {
        userId = created.user.id;
      }

      const { error: profileError } = await supabaseAdmin!
        .from("profiles")
        .upsert({ id: userId, role: "patient", patient_code: code, nutri_id: requester.id, active: true });
      if (profileError) throw profileError;

      return res.json({ ok: true, created: true, code });
    } catch (e: any) {
      console.error("[patients/account] Erro:", e?.message || e);
      return res.status(500).json({ error: "Não foi possível criar/atualizar o acesso do paciente." });
    }
  }
);

// =====================================================================
// PAINEL DO ADMINISTRADOR
// Só o administrador da plataforma cria, edita e desativa profissionais.
// =====================================================================
const ADMIN_BAN_DURATION = "876000h"; // ~100 anos = conta bloqueada até ser reativada

function cleanProfessionalInput(body: any) {
  return {
    full_name: str(body?.fullName, 120).trim(),
    display_name: str(body?.displayName, 80).trim(),
    profession: str(body?.profession, 60).trim(),
    council: str(body?.council, 40).trim(),
    phone: str(body?.phone, 30).trim(),
  };
}

/** Primeiro código livre a partir do sugerido: CAMILALIMA, CAMILALIMA2, CAMILALIMA3... */
async function findFreePatientCode(code: string): Promise<string | null> {
  const base = code.replace(/\d+$/, "").slice(0, 17) || code.slice(0, 17);
  const start = code.startsWith(base) ? Number(code.slice(base.length)) || 1 : 1;
  const candidates = [code, ...Array.from({ length: 200 }, (_, i) => `${base}${start + i + 1}`)];
  const [profiles, patients] = await Promise.all([
    supabaseAdmin!.from("profiles").select("patient_code").in("patient_code", candidates),
    supabaseAdmin!.from("patients").select("code").in("code", candidates),
  ]);
  if (profiles.error) throw profiles.error;
  if (patients.error) throw patients.error;
  const taken = new Set([
    ...(profiles.data || []).map((p: any) => p.patient_code),
    ...(patients.data || []).map((p: any) => p.code),
  ]);
  return candidates.find((c) => !taken.has(c)) || null;
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

app.get("/api/admin/professionals", requireUser, requireAdmin, async (_req, res) => {
  try {
    const { data: pros, error } = await supabaseAdmin!
      .from("profiles")
      .select("id, full_name, display_name, profession, council, phone, active, created_at")
      .eq("role", "nutri")
      .order("created_at", { ascending: false });
    if (error) throw error;

    const { data: patients } = await supabaseAdmin!.from("patients").select("nutri_id");
    const counts = new Map<string, number>();
    (patients || []).forEach((p: any) => p.nutri_id && counts.set(p.nutri_id, (counts.get(p.nutri_id) || 0) + 1));

    const emails = new Map<string, { email: string; lastSignIn: string | null }>();
    for (let page = 1; page <= 20; page++) {
      const { data, error: listError } = await supabaseAdmin!.auth.admin.listUsers({ page, perPage: 200 });
      if (listError) throw listError;
      const users = (data?.users || []) as Array<{ id: string; email?: string; last_sign_in_at?: string }>;
      users.forEach((u) => emails.set(u.id, { email: u.email || "", lastSignIn: u.last_sign_in_at || null }));
      if (users.length < 200) break;
    }

    res.json({
      professionals: (pros || []).map((p: any) => ({
        id: p.id,
        fullName: p.full_name,
        displayName: p.display_name,
        profession: p.profession,
        council: p.council,
        phone: p.phone,
        active: p.active !== false,
        createdAt: p.created_at,
        email: emails.get(p.id)?.email || "",
        lastSignIn: emails.get(p.id)?.lastSignIn || null,
        patientCount: counts.get(p.id) || 0,
      })),
    });
  } catch (e: any) {
    console.error("[admin] Erro ao listar profissionais:", e?.message || e);
    res.status(500).json({ error: "Não foi possível carregar os profissionais." });
  }
});

app.post("/api/admin/professionals", requireUser, requireAdmin, rateLimit(30, 10 * 60 * 1000), async (req, res) => {
  const email = str(req.body?.email, 200).trim().toLowerCase();
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  const info = cleanProfessionalInput(req.body);

  if (!isValidEmail(email)) return res.status(400).json({ error: "Informe um e-mail válido." });
  if (email.endsWith("@pacientes.nutriclinical.app")) return res.status(400).json({ error: "Este domínio de e-mail é reservado." });
  if (!info.full_name) return res.status(400).json({ error: "Informe o nome completo do profissional." });
  if (password.length < 8) return res.status(400).json({ error: "A senha inicial precisa ter pelo menos 8 caracteres." });

  try {
    const { data: created, error } = await supabaseAdmin!.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { account_type: "professional" },
    });
    if (error) {
      if (/already|exists|registered/i.test(error.message)) {
        return res.status(409).json({ error: "Já existe uma conta com este e-mail." });
      }
      throw error;
    }
    const { error: profileError } = await supabaseAdmin!.from("profiles").insert({
      id: created.user.id,
      role: "nutri",
      active: true,
      ...info,
      display_name: info.display_name || info.full_name,
    });
    if (profileError) {
      await supabaseAdmin!.auth.admin.deleteUser(created.user.id); // desfaz para não sobrar conta sem perfil
      throw profileError;
    }
    res.json({ ok: true, id: created.user.id });
  } catch (e: any) {
    console.error("[admin] Erro ao criar profissional:", e?.message || e);
    res.status(500).json({ error: "Não foi possível criar a conta do profissional." });
  }
});

app.patch("/api/admin/professionals/:id", requireUser, requireAdmin, rateLimit(60, 10 * 60 * 1000), async (req, res) => {
  const id = str(req.params.id, 60);
  try {
    const { data: target } = await supabaseAdmin!.from("profiles").select("id, role").eq("id", id).maybeSingle();
    if (!target || target.role !== "nutri") return res.status(404).json({ error: "Profissional não encontrado." });

    const body = req.body || {};
    if (typeof body.password === "string" && body.password) {
      if (body.password.length < 8) return res.status(400).json({ error: "A nova senha precisa ter pelo menos 8 caracteres." });
      const { error } = await supabaseAdmin!.auth.admin.updateUserById(id, { password: body.password });
      if (error) throw error;
    }
    if (typeof body.active === "boolean") {
      const { error } = await supabaseAdmin!.auth.admin.updateUserById(id, {
        ban_duration: body.active ? "none" : ADMIN_BAN_DURATION,
      } as any);
      if (error) throw error;
      const { error: pErr } = await supabaseAdmin!.from("profiles").update({ active: body.active }).eq("id", id);
      if (pErr) throw pErr;
    }
    if (body.fullName !== undefined || body.displayName !== undefined || body.profession !== undefined || body.council !== undefined || body.phone !== undefined) {
      const info = cleanProfessionalInput(body);
      if (!info.full_name) return res.status(400).json({ error: "O nome completo não pode ficar vazio." });
      const { error } = await supabaseAdmin!
        .from("profiles")
        .update({ ...info, display_name: info.display_name || info.full_name })
        .eq("id", id);
      if (error) throw error;
    }
    res.json({ ok: true });
  } catch (e: any) {
    console.error("[admin] Erro ao atualizar profissional:", e?.message || e);
    res.status(500).json({ error: "Não foi possível atualizar o profissional." });
  }
});

// Qualquer outro endereço de /api responde em JSON (nunca com a página do site)
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "Recurso não encontrado." });
});

export default app;

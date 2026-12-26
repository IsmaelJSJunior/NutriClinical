/**
 * SERVIDOR DO NUTRICLINICAL (contas de acesso e inteligência artificial)
 *
 * Este arquivo só define as rotas. Quem o coloca no ar é:
 *  - server.ts     -> no seu computador (npm run dev / npm start)
 *  - api/index.ts  -> na Vercel (site publicado)
 */
import express from "express";
import { Type } from "@google/genai";
import dotenv from "dotenv";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import type { Request, Response, NextFunction } from "express";
import {
  normalizePatientCode,
  isValidPatientCode,
  patientEmailFromCode,
  MIN_PASSWORD_LENGTH,
} from "../src/lib/patientAccount.js";
import { askAI, isAiConfigured } from "./ai.js";
import { findViolations } from "./foodSafety.js";
import { genericMeals, genericSupplements } from "./fallbackPlan.js";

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

/** Lê o id que o token DIZ ter (sem validar; quem valida é o Supabase, em requireUser). */
function userIdFromToken(token: string): string | null {
  try {
    const sub = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"))?.sub;
    return typeof sub === "string" && /^[0-9a-f-]{36}$/i.test(sub) ? sub : null;
  } catch {
    return null;
  }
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
    // Confere o token e busca o perfil ao mesmo tempo. O perfil só é usado se o token for
    // válido E pertencer à mesma pessoa.
    const readProfile = (id: string) =>
      supabaseAdmin!
        .from("profiles")
        .select("role, patient_code, nutri_id, display_name, full_name, profession, active")
        .eq("id", id)
        .maybeSingle();
    const claimedId = userIdFromToken(token);
    const [{ data, error }, early] = await Promise.all([
      supabaseAdmin.auth.getUser(token),
      claimedId ? readProfile(claimedId) : Promise.resolve(null),
    ]);
    if (error || !data.user) return res.status(401).json({ error: "Sessão expirada. Entre novamente." });
    const { data: profile } = early && claimedId === data.user.id ? early : await readProfile(data.user.id);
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
    const { granted } = await reserveUsage(`pro:${user.id}`, 1, PROFESSIONAL_DAILY_AI_LIMIT);
    if (!granted) {
      return res.status(429).json({
        error: `Você atingiu o limite de ${PROFESSIONAL_DAILY_AI_LIMIT} usos da IA por hoje. O limite renova à meia-noite.`,
      });
    }
  } catch (e: any) {
    // Sem conseguir contar, não libera: senão o limite deixaria de valer
    console.error("[ai] Falha ao contar uso da IA:", e?.message || e);
    return res.status(503).json({ error: "Muitos pedidos ao mesmo tempo. Tente de novo em alguns segundos." });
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

async function getUsage(key: string, day = todayInBrazil()): Promise<number | null> {
  const { data, error } = await supabaseAdmin!
    .from("ai_usage")
    .select("count")
    .eq("patient_code", key)
    .eq("day", day)
    .maybeSingle();
  if (error) throw error;
  return data ? (data.count as number) : null; // null = ainda não usou hoje
}

/**
 * Troca o contador do dia de forma segura com vários pedidos ao mesmo tempo: só grava se ele
 * ainda tiver o valor que acabamos de ler. Se outro pedido gravou antes, lê de novo e repete.
 */
async function changeUsage(key: string, day: string, change: (used: number) => number): Promise<{ before: number; after: number }> {
  for (let attempt = 0; attempt < 40; attempt++) {
    const current = await getUsage(key, day);
    if (current === null) {
      const { error } = await supabaseAdmin!
        .from("ai_usage")
        .upsert({ patient_code: key, day, count: 0 }, { onConflict: "patient_code,day", ignoreDuplicates: true });
      if (error) throw error;
    }
    const before = current ?? 0;
    const after = change(before);
    if (after === before) return { before, after };
    const { data, error } = await supabaseAdmin!
      .from("ai_usage")
      .update({ count: after })
      .eq("patient_code", key)
      .eq("day", day)
      .eq("count", before)
      .select("count");
    if (error) throw error;
    if (data?.length) return { before, after };
    await new Promise((resolve) => setTimeout(resolve, 10 + Math.random() * 60));
  }
  throw new Error("contador de uso ocupado");
}

/** Reserva usos ANTES de chamar a IA. granted = quantos foram liberados (0 = limite atingido). */
async function reserveUsage(key: string, wanted: number, limit: number) {
  const day = todayInBrazil();
  const { before, after } = await changeUsage(key, day, (used) => Math.max(used, Math.min(limit, used + wanted)));
  return { granted: after - before, used: after, day };
}

/** Devolve usos reservados que não viraram resultado. */
async function releaseUsage(key: string, amount: number, day: string): Promise<void> {
  if (amount <= 0) return;
  await changeUsage(key, day, (used) => Math.max(0, used - amount)).catch((e) =>
    console.warn("[ia] Falha ao devolver uso:", e?.message || e)
  );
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

// Health check endpoint
app.get("/api/health", (_req, res) => {
  // Diz só SE cada parte está configurada (nunca mostra o valor das chaves).
  res.json({
    status: "ok",
    banco: supabaseAdmin ? "configurado" : "faltando",
    ia: isAiConfigured() ? "configurada" : "faltando",
    timestamp: new Date().toISOString(),
  });
});

const GENERIC_NOTICE =
  "⚠️ MODELO GENÉRICO — a IA estava indisponível. Os itens foram conferidos só por palavras com as restrições informadas; revise antes de entregar.";

// Fallback Generators for Maximum Resilience
function generateFallbackMealPlan(body: any) {
  const { peso, tipoDieta, calorias, sintomas, agua } = body;
  const dietName = tipoDieta && tipoDieta !== "Padrão (IA Livre)" ? tipoDieta : "Equilibrada Funcional";
  const cal = str(calorias, 30);
  const calText = cal ? (cal.includes("kcal") ? cal : `${cal} kcal`) : "1800 kcal";
  const pesoKg = parseFloat(String(peso || "").replace(",", "."));
  // Meta hídrica padronizada: 40 ml/kg (mesma regra das telas do app)
  const waterText = pesoKg > 0 ? `${Math.round(pesoKg * 40)} ml/dia` : agua ? `${agua} L/dia` : "2.5 L/dia";

  const restrictions = allRestrictions(body);

  return {
    // Avisa o app que este NÃO é um plano personalizado pela IA
    fallback: true,
    mealPlan: `${GENERIC_NOTICE}\n\n🎯 Dieta baseada em: ${dietName} | Meta Calórica: ${calText}\n\n${genericMeals(restrictions)}`,
    training: `🏃‍♂️ Plano de Exercícios Personalizado:\n• Frequência: 4 a 5x por semana (45 a 60 minutos por sessão)\n• Musculação / Treinamento de Força: Foco em progressão de carga e grandes grupos musculares\n• Exercício Cardiovascular: 20 a 25 min de caminhada rápida ou bicicleta após o treino com intensidade moderada\n• Alongamento e mobilidade articular no início e término dos treinos`,
    supplements: `${GENERIC_NOTICE}\n\n💊 Suplementação Clínica Estratégica:\n${genericSupplements(restrictions)}`,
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

// ---------------------------------------------------------------------
// Peças usadas por todos os pedidos de IA
// ---------------------------------------------------------------------
const TEXT = { type: Type.STRING };
const objectOf = (fields: string[], required = fields) => ({
  type: Type.OBJECT,
  properties: Object.fromEntries(fields.map((f) => [f, TEXT])),
  required,
});

/** Texto limpo: sem marcação de markdown, que apareceria como asteriscos na tela. */
const clean = (value: unknown) => String(value ?? "").replace(/\*\*|__|^#+\s*/gm, "").trim();

/** Lê o JSON da IA e exige que os campos obrigatórios venham preenchidos. */
function parseFields(text: string, required: string[]): Record<string, string> {
  const data = JSON.parse(text);
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(data || {})) if (typeof v === "string" && v.trim()) out[k] = clean(v);
  const missing = required.filter((k) => !out[k]);
  if (missing.length) throw new Error(`faltou: ${missing.join(", ")}`);
  return out;
}

const correction = (found: string[]) =>
  `\n\nCORREÇÃO OBRIGATÓRIA: a versão anterior incluía itens proibidos para este paciente: ${found.join(", ")}. Refaça sem eles, nem como opção de substituição.`;

/** Gera, confere as restrições e, se achar algo proibido, pede UMA correção. */
async function askChecked<T>(
  request: Parameters<typeof askAI<T>>[0],
  restrictions: string,
  toText: (value: T) => string
): Promise<{ value: T; found: string[] }> {
  const value = await askAI(request);
  const found = findViolations(toText(value), restrictions);
  if (!found.length) return { value, found };
  try {
    const fixed = await askAI({ ...request, prompt: request.prompt + correction(found), deadlineMs: 14000 });
    return { value: fixed, found: findViolations(toText(fixed), restrictions) };
  } catch {
    return { value, found };
  }
}

const reviewNotice = (found: string[]) =>
  `⚠️ Revise antes de entregar: este texto cita ${found.join(", ")}, que aparece nas restrições do paciente.\n\n`;

const FORMAT_RULES =
  'Escreva em português do Brasil. Use "• " no início de cada item, um item por linha. Não use markdown, asteriscos nem introduções.';

const CLINICAL_SYSTEM =
  "Você é nutricionista clínico e apoia um profissional de saúde, que vai revisar tudo antes de entregar ao paciente. " +
  "Alergias, intolerâncias e restrições têm prioridade absoluta sobre qualquer outro pedido, inclusive nas substituições e nos suplementos. " +
  "Baseie-se só nos dados informados: não invente exames, diagnósticos nem histórico.";

/** Dados clínicos em texto, para a IA. O nome do paciente não é enviado: ele não ajuda no cálculo. */
function clinicalSummary(b: any): string {
  const sexo = str(b.sexo, 20);
  const kcal = str(b.calorias, 30).replace(/\s*kcal/i, "").trim();
  const gordura = str(b.percentualGordura, 10);
  const lines: [string, string][] = [
    ["Sexo", sexo === "M" ? "Masculino" : sexo === "F" ? "Feminino" : sexo],
    ["Idade", str(b.idade, 10) && `${str(b.idade, 10)} anos`],
    ["Peso", str(b.peso, 10) && `${str(b.peso, 10)} kg`],
    ["Altura", str(b.altura, 10) && `${str(b.altura, 10)} cm`],
    ["Gordura corporal", gordura && `${gordura}% (${str(b.classificacaoGordura, 60) || "estimada"})`],
    ["Cintura", str(b.cintura, 10) && `${str(b.cintura, 10)} cm`],
    ["Abdômen", str(b.abdomen, 10) && `${str(b.abdomen, 10)} cm`],
    ["Quadril", str(b.quadril, 10) && `${str(b.quadril, 10)} cm`],
    ["Água por dia", str(b.agua, 10) && `${str(b.agua, 10)} L`],
    ["Objetivo", str(b.objetivo, 200)],
    ["Atividade física", str(b.exercicio, 200)],
    ["Estratégia nutricional", str(b.tipoDieta, 200)],
    ["Meta calórica diária", kcal && `${kcal} kcal`],
    ["Alergias e restrições", str(b.restricoes, 1500) || "Nenhuma relatada"],
    ["Sintomas e queixas", str(b.sintomas, 1500) || "Nenhum relatado"],
    ["Observações", str(b.observacoes, 2000)],
    ["Orientações do profissional", str(b.instrucoesIA, 2000)],
  ];
  return lines.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join("\n");
}

/** Restrições + estratégia (ex.: "Vegetariana", "Sem Glúten"), que também proíbem alimentos. */
const allRestrictions = (b: any) => {
  const dieta = str(b.tipoDieta, 200);
  return `${str(b.restricoes, 1500)}\n${/vegan|vegetarian|sem (gl[uú]ten|lactose)/i.test(dieta) ? dieta : ""}`;
};

// 1. Plano alimentar completo
// São dois pedidos ao mesmo tempo (cardápio / treino, suplementos e carências): leva metade do tempo.
app.post("/api/ai/meal-plan", requireNutri, async (req, res) => {
  const b = req.body || {};
  if (!isAiConfigured()) return res.json(generateFallbackMealPlan(b));

  const summary = clinicalSummary(b);
  const restrictions = allRestrictions(b);
  const kcal = str(b.calorias, 30).replace(/\s*kcal/i, "").trim() || "1800";

  const [meals, extras] = await Promise.allSettled([
    askChecked(
      {
        name: "plano/cardápio",
        system: CLINICAL_SYSTEM,
        prompt: `PACIENTE\n${summary}\n\nTAREFA: escreva o cardápio de um dia no campo "mealPlan".
- De 5 a 6 refeições, cada uma com título e horário: 🌅 Café da Manhã (07:30), 🍎 Lanche da Manhã (10:00), 🍽️ Almoço (12:30), 🥪 Lanche da Tarde (16:00), 🌙 Jantar (19:30), 🍵 Ceia (21:30). Adapte os horários à rotina, se informada.
- A soma do dia deve ficar próxima de ${kcal} kcal. Coloque a estimativa ao lado do título, ex.: "🍽️ Almoço (12:30) - 480 kcal".
- Em cada refeição, de 3 a 6 alimentos com quantidade em gramas e medida caseira.
- Feche cada refeição com uma linha "• Substituições: ..." com 2 trocas equivalentes.
- Alimentos comuns no Brasil, coerentes com o objetivo, a estratégia e as queixas.
- Uma linha em branco entre as refeições.
${FORMAT_RULES}`,
        schema: objectOf(["mealPlan"]),
        parse: (t) => {
          const { mealPlan } = parseFields(t, ["mealPlan"]);
          if (mealPlan.length < 300) throw new Error("cardápio curto demais");
          return mealPlan;
        },
        temperature: 0.4,
        hedgeMs: 7000,
      },
      restrictions,
      (v) => v
    ),
    askChecked(
      {
        name: "plano/treino e suplementos",
        system: CLINICAL_SYSTEM,
        prompt: `PACIENTE\n${summary}\n\nTAREFA: preencha os três campos.
- "training": rotina semanal adequada à idade, ao nível atual, ao objetivo e às queixas (frequência, tipo, duração, intensidade e progressão). De 4 a 6 itens.
- "supplements": de 2 a 5 suplementos que façam sentido para ESTE paciente, com dose usual segura, horário e motivo em poucas palavras. Se algo depender de exame, diga "após confirmar em exame".
- "deficiencias": relacione as queixas informadas a possíveis carências, com linguagem de hipótese ("pode sugerir"), e liste os exames úteis para investigar. Sem queixas, diga isso em uma frase e sugira só os exames de rotina.
${FORMAT_RULES}`,
        schema: objectOf(["training", "supplements", "deficiencias"]),
        parse: (t) => parseFields(t, ["training", "supplements", "deficiencias"]),
        temperature: 0.3,
        hedgeMs: 7000,
      },
      restrictions,
      (v) => v.supplements
    ),
  ]);

  if (meals.status === "rejected") {
    console.error("[ia] Plano indisponível, usando modelo genérico:", meals.reason?.message);
    return res.json(generateFallbackMealPlan(b));
  }
  if (extras.status === "rejected") console.error("[ia] Parte do plano falhou:", extras.reason?.message);

  const header = `🎯 Dieta baseada em: ${str(b.tipoDieta, 200) || "Padrão (IA Livre)"} | Meta Calórica: ${kcal} kcal\n\n`;
  const pending = "⚠️ A IA não conseguiu gerar esta parte. Peça em “Revisão com IA” ou preencha manualmente.";
  const extra: Record<string, string> = extras.status === "fulfilled" ? extras.value.value : {};
  const extraFound = extras.status === "fulfilled" ? extras.value.found : [];
  return res.json({
    mealPlan: header + (meals.value.found.length ? reviewNotice(meals.value.found) : "") + meals.value.value,
    training: extra.training || pending,
    supplements: (extraFound.length ? reviewNotice(extraFound) : "") + (extra.supplements || pending),
    deficiencias: extra.deficiencias || pending,
    fallback: false,
  });
});

// 2. Revisão do plano: a IA devolve SÓ as partes que mudaram (bem mais rápido que reescrever tudo)
const PLAN_FIELDS = ["mealPlan", "training", "supplements", "deficiencias"] as const;
app.post("/api/ai/refine-plan", requireNutri, async (req, res) => {
  const b = req.body || {};
  const instruction = str(b.instruction, 2000).trim();
  if (!instruction) return res.status(400).json({ error: "Escreva o que deve mudar no plano." });
  const cp = b.currentPlan || {};
  const currentPlan = {
    mealPlan: str(cp.mealPlan, 12000),
    training: str(cp.training, 4000),
    supplements: str(cp.supplements, 4000),
    deficiencias: str(cp.deficiencias, 4000),
  };
  if (!isAiConfigured()) return res.json({ ...currentPlan, fallback: true });

  const restrictions = allRestrictions(b);
  try {
    const { value, found } = await askChecked(
      {
        name: "revisão",
        system: CLINICAL_SYSTEM,
        prompt: `PACIENTE\n${clinicalSummary(b)}\n\nPLANO ATUAL\n[mealPlan]\n${currentPlan.mealPlan}\n\n[training]\n${currentPlan.training}\n\n[supplements]\n${currentPlan.supplements}\n\n[deficiencias]\n${currentPlan.deficiencias}

AJUSTE PEDIDO PELO PROFISSIONAL
"${instruction}"

TAREFA: aplique o ajuste. Devolva SOMENTE os campos que precisam mudar, cada um com o texto completo e no mesmo formato do original (cabeçalho, títulos, horários e "• "). Mantenha igual tudo o que não foi pedido. Não devolva campos sem mudança.
${FORMAT_RULES}`,
        schema: objectOf([...PLAN_FIELDS], []),
        parse: (t) => {
          const fields = parseFields(t, []);
          if (!PLAN_FIELDS.some((f) => fields[f])) throw new Error("nenhuma parte alterada");
          return fields;
        },
        temperature: 0.2,
        hedgeMs: 7000,
        deadlineMs: 26000,
      },
      restrictions,
      (v) => `${v.mealPlan || ""}\n${v.supplements || ""}`
    );
    const next: Record<string, string> = { ...currentPlan };
    for (const f of PLAN_FIELDS) if (value[f]) next[f] = value[f];
    if (found.length) next.mealPlan = reviewNotice(found) + next.mealPlan;
    return res.json({ ...next, fallback: false });
  } catch (error: any) {
    console.error("[ia] Revisão falhou:", error?.message || error);
    return res.status(502).json({ error: "A IA não conseguiu revisar o plano agora. Nada foi alterado; tente novamente." });
  }
});

// 3. Receitas
// Quantas receitas o paciente ainda pode gerar hoje
app.get("/api/ai/recipes/quota", async (req, res) => {
  const user = (req as any).user as AuthedUser;
  if (user.role !== "patient" || !user.patientCode) {
    return res.json({ limit: null, used: 0, remaining: null });
  }
  const used = (await getUsage(user.patientCode).catch(() => null)) ?? 0;
  return res.json({ limit: PATIENT_DAILY_RECIPE_LIMIT, used, remaining: Math.max(0, PATIENT_DAILY_RECIPE_LIMIT - used) });
});

/** Última consulta do paciente, lida direto do banco (só do profissional que é dono dele). */
async function getLatestConsultation(patientCode: string, ownerId: string): Promise<any | null> {
  const { data, error } = await supabaseAdmin!
    .from("reports")
    .select("data, date")
    .eq("patient_code", patientCode)
    .eq("nutri_id", ownerId)
    .order("date", { ascending: false })
    .limit(1);
  if (error) throw error;
  return (data?.[0] as any)?.data || null;
}

const RECIPE_FIELDS = ["nome", "tempo", "ingredientes", "preparo", "nutricao", "motivo"];

app.post("/api/ai/recipes", async (req, res) => {
  const user = (req as any).user as AuthedUser;
  const isPatient = user.role === "patient";
  const recipeQuery = str(req.body?.prompt, 500).trim();
  const avoid = (Array.isArray(req.body?.avoid) ? req.body.avoid : []).slice(0, 20).map((n: unknown) => str(n, 120));
  let count = Math.min(4, Math.max(1, parseInt(String(req.body?.count ?? 2), 10) || 2));

  // O paciente só pode usar a própria consulta; o profissional escolhe um dos pacientes dele
  const patientCode = isPatient ? user.patientCode : normalizePatientCode(str(req.body?.patientCode, 40)) || null;
  if (isPatient && !patientCode) return res.status(403).json({ error: "Paciente sem código vinculado." });

  let consultation: any = null;
  try {
    consultation = patientCode && user.ownerId ? await getLatestConsultation(patientCode, user.ownerId) : null;
  } catch (e: any) {
    // Sem a consulta não dá para conferir alergias: melhor não gerar
    console.error("[ia] Falha ao ler a consulta:", e?.message || e);
    return res.status(503).json({ error: "Não foi possível abrir a consulta do paciente agora. Tente novamente." });
  }
  if (patientCode && !consultation) {
    return res.status(404).json({ error: "Este paciente ainda não tem uma consulta registrada." });
  }

  // Paciente: o limite diário é reservado AQUI no servidor, antes de gerar. O que não for usado é devolvido.
  let remaining: number | null = null;
  let giveBack = async (_amount: number) => {};
  if (isPatient) {
    let reserved: Awaited<ReturnType<typeof reserveUsage>>;
    try {
      reserved = await reserveUsage(patientCode!, count, PATIENT_DAILY_RECIPE_LIMIT);
    } catch (e: any) {
      console.error("[ia] Falha ao contar receitas:", e?.message || e);
      return res.status(503).json({ error: "Não foi possível criar as receitas agora. Tente novamente em alguns instantes." });
    }
    remaining = PATIENT_DAILY_RECIPE_LIMIT - reserved.used;
    giveBack = async (amount) => {
      await releaseUsage(patientCode!, amount, reserved.day);
      remaining = Math.min(PATIENT_DAILY_RECIPE_LIMIT, (remaining ?? 0) + amount);
    };
    if (!reserved.granted) {
      return res.status(429).json({
        error: `Você atingiu o limite de ${PATIENT_DAILY_RECIPE_LIMIT} receitas por hoje. Volte amanhã!`,
        remaining: 0,
      });
    }
    count = reserved.granted;
  }

  const form = { ...(consultation?.formData || {}) };
  // Com alguma das 7 dobras faltando, o % de gordura gravado não é confiável (mesma regra das telas)
  const fatFolds = ["Triceps", "Subescapular", "AxilarMedia", "Peitoral", "Suprailiaca", "Abdominal", "Coxa"];
  if (fatFolds.some((f) => !(parseFloat(String(form[`dobra${f}`] || "").replace(",", ".")) > 0))) form.percentualGordura = "";
  const restrictions = allRestrictions(form);
  const recipeText = (r: any) => `${r.nome}\n${r.ingredientes}\n${r.preparo}`;
  const isSafe = (r: any) => findViolations(recipeText(r), restrictions).length === 0;

  const useFallback = async () => {
    await giveBack(count); // receita pronta do app não gasta o limite
    const recipes = generateFallbackRecipes(recipeQuery, 2).filter(isSafe).slice(0, count);
    if (!recipes.length) {
      return res.status(503).json({ error: "Não foi possível criar as receitas agora. Tente novamente em alguns instantes.", remaining });
    }
    return res.json({ recipes, fallback: true, remaining });
  };
  if (!isAiConfigured()) return useFallback();

  const plan = str(consultation?.aiData?.mealPlan || consultation?.aiMealPlan, 3500);
  try {
    const { value } = await askChecked(
      {
        name: "receitas",
        system:
          "Você é nutricionista e chef. Cria receitas caseiras brasileiras, práticas e corretas. " +
          "Alergias, intolerâncias e restrições têm prioridade absoluta: se o pedido entrar em conflito com elas, adapte a receita e nunca use o ingrediente proibido, nem como opcional.",
        prompt: `${consultation ? `CONSULTA DO PACIENTE\n${clinicalSummary(form)}\n\nPLANO ALIMENTAR ATUAL\n${plan || "Não informado"}\n\n` : ""}PEDIDO: ${
          recipeQuery || (consultation ? "receitas que ajudem a seguir o plano alimentar atual, para refeições diferentes do dia" : "receitas equilibradas para o dia a dia")
        }
${avoid.length ? `NÃO REPITA: ${avoid.join("; ")}\n` : ""}
TAREFA: crie exatamente ${count} receita(s), diferentes entre si, com porção para 1 pessoa.
- ${consultation ? "Cada receita deve caber nas calorias de uma refeição do plano e servir ao objetivo, à estratégia e às queixas." : "Receitas equilibradas."}
- "tempo": ex. "15 min".
- "ingredientes": um por linha, com "• " e quantidade em medida caseira e gramas.
- "preparo": passos numerados, um por linha, curtos.
- "nutricao": exatamente neste formato: "Aprox. 320 kcal • 25g Proteínas • 30g Carboidratos • 10g Gorduras • 6g Fibras", coerente com os ingredientes.
- "motivo": uma frase curta e simples dizendo por que ela combina com ${consultation ? "este paciente (objetivo, plano ou queixa). Fale com \"você\" e não prometa cura" : "uma alimentação equilibrada"}.
Escreva em português do Brasil, sem markdown.`,
        schema: {
          type: Type.OBJECT,
          properties: { recipes: { type: Type.ARRAY, items: objectOf(RECIPE_FIELDS) } },
          required: ["recipes"],
        },
        parse: (t) => {
          const list = JSON.parse(t)?.recipes;
          if (!Array.isArray(list)) throw new Error("formato inesperado");
          const ok = list
            .filter((r: any) => RECIPE_FIELDS.slice(0, 5).every((f) => typeof r?.[f] === "string" && r[f].trim()))
            .map((r: any) => Object.fromEntries(RECIPE_FIELDS.map((f) => [f, clean(r[f])])) as Record<string, string>);
          if (!ok.length) throw new Error("nenhuma receita completa");
          return ok.slice(0, count);
        },
        temperature: 0.8,
        hedgeMs: 5500,
      },
      restrictions,
      (list) => list.map(recipeText).join("\n")
    );

    // Se ainda sobrou alguma com ingrediente proibido, ela não chega ao usuário
    const recipes = value.filter(isSafe);
    if (!recipes.length) return useFallback();
    if (isPatient) {
      await giveBack(count - recipes.length);
    }
    return res.json({ recipes, fallback: false, remaining });
  } catch (error: any) {
    console.error("[ia] Receitas falharam:", error?.message || error);
    return useFallback();
  }
});

// 4. Sugestão de resposta no chat (o profissional sempre revisa antes de enviar)
const CHAT_FOCUS: Record<string, string> = {
  substitution:
    "SUBSTITUIÇÃO: ofereça 2 ou 3 trocas equivalentes ao que está no plano, com a porção de cada uma.",
  motivation:
    "MOTIVAÇÃO: reconheça o esforço com algo concreto da conversa ou do objetivo e proponha um próximo passo pequeno.",
  symptoms:
    "SINTOMA: acolha, dê uma orientação simples e segura e faça uma pergunta que ajude a entender o caso. Não dê diagnóstico. Se houver sinal de alerta (dor forte, falta de ar, desmaio, sangue, reação alérgica, vômito persistente), oriente procurar atendimento de urgência agora.",
  schedule:
    "ROTINA: ajude a encaixar as refeições do plano no horário da pessoa, com opções fáceis de levar.",
  general: "RESPOSTA DIRETA: responda ao que foi perguntado na última mensagem.",
};

app.post("/api/ai/chat-suggest", requireNutri, async (req, res) => {
  const user = (req as any).user as AuthedUser;
  const b = req.body || {};
  const unavailable = () => res.status(502).json({ error: "A IA não respondeu agora. Tente novamente em alguns instantes." });
  if (!isAiConfigured()) return unavailable();

  const firstName = str(b.patientName, 120).trim().split(/\s+/)[0] || "";
  const history = (Array.isArray(b.recentMessages) ? b.recentMessages : [])
    .slice(-8)
    .map((m: any) => {
      const text = str(m?.text, 600).replace(/\s+/g, " ").trim();
      const photo = m?.hasImage ? "[enviou uma foto] " : "";
      return text || photo ? `${m?.sender === "patient" ? "Paciente" : "Profissional"}: ${photo}${text}` : "";
    })
    .filter(Boolean)
    .join("\n");
  const focus = CHAT_FOCUS[b.intent] || CHAT_FOCUS.general;

  try {
    const { value, found } = await askChecked(
      {
        name: "chat",
        system: `Você escreve rascunhos de mensagem em nome de ${user.professionalName} (${user.professionalTitle}) para um paciente. O profissional revisa antes de enviar. Alergias e restrições têm prioridade absoluta.`,
        prompt: `PACIENTE${firstName ? ` (chame de ${firstName})` : ""}\n${clinicalSummary(b)}

PLANO ALIMENTAR ATUAL
${str(b.mealPlan, 5000) || "Não informado"}

CONVERSA (da mais antiga para a mais recente)
${history || "Ainda não há mensagens: escreva uma mensagem curta para abrir a conversa e perguntar como está a adaptação ao plano."}

FOCO
${focus}

TAREFA: escreva a próxima mensagem do profissional.
- Português do Brasil, natural e acolhedor, como em um aplicativo de mensagens. De 2 a 5 frases curtas, no máximo 2 emojis.
- Use o plano e a conversa. Não repita saudação se a conversa já está em andamento.
- Se houver foto, o profissional vai olhar por conta própria: não descreva nem elogie o conteúdo e não diga que não consegue ver. Agradeça o envio e pergunte algo útil sobre a refeição (ex.: horário, porção, saciedade).
- Não invente informações, consultas marcadas nem promessas de resultado.
- Responda só com o texto da mensagem, sem aspas e sem markdown.`,
        parse: (t) => {
          const text = clean(t).replace(/^["“]|["”]$/g, "").trim();
          if (!text) throw new Error("mensagem vazia");
          return text;
        },
        temperature: 0.7,
        maxOutputTokens: 1500,
        hedgeMs: 3500,
        deadlineMs: 16000,
      },
      allRestrictions(b),
      (v) => v
    );
    return res.json({
      suggestion: value,
      warning: found.length ? `Atenção: a sugestão cita ${found.join(", ")}, que aparece nas restrições do paciente.` : undefined,
    });
  } catch (error: any) {
    console.error("[ia] Chat falhou:", error?.message || error);
    return unavailable();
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

/** Rotas do próprio paciente: devolve o código dele, ou null se quem pediu não for paciente. */
function ownPatientCode(req: Request): string | null {
  const user = (req as any).user as AuthedUser;
  return user.role === "patient" && user.ownerId ? user.patientCode : null;
}

// O paciente abriu o chat: marca como lidas as mensagens que o profissional enviou
app.post("/api/patients/me/messages/read", requireUser, rateLimit(120, 10 * 60 * 1000), async (req, res) => {
  const code = ownPatientCode(req);
  if (!code) return res.status(403).json({ error: "Recurso exclusivo do paciente." });
  const { error } = await supabaseAdmin!
    .from("messages")
    .update({ read: true, updated_at: new Date().toISOString() })
    .eq("patient_code", code)
    .eq("nutri_id", ((req as any).user as AuthedUser).ownerId!)
    .eq("sender", "nutri")
    .eq("read", false);
  if (error) {
    console.error("[mensagens] Falha ao marcar como lidas:", error.message);
    return res.status(500).json({ error: "Não foi possível atualizar as mensagens." });
  }
  return res.json({ ok: true });
});

// O paciente removeu uma foto: apaga o arquivo, desde que nada mais use essa imagem
app.post("/api/patients/me/photos/delete-file", requireUser, rateLimit(120, 10 * 60 * 1000), async (req, res) => {
  const code = ownPatientCode(req);
  if (!code) return res.status(403).json({ error: "Recurso exclusivo do paciente." });
  const path = str(req.body?.path, 200);
  const [folder, file, ...rest] = path.split("/");
  if (folder !== code || rest.length || !/^[A-Za-z0-9_-]+\.(jpg|png|webp)$/.test(file || "")) {
    return res.status(400).json({ error: "Arquivo inválido." });
  }
  try {
    const [reports, chat] = await Promise.all([
      supabaseAdmin!.from("reports").select("data").eq("patient_code", code),
      supabaseAdmin!.from("messages").select("id").eq("patient_code", code).eq("image_path", path).limit(1),
    ]);
    if (reports.error) throw reports.error;
    if (chat.error) throw chat.error;
    const inUse =
      !!chat.data?.length ||
      (reports.data || []).some((r: any) => (r.data?.formData?.fotos || []).some((p: any) => p?.path === path));
    if (inUse) return res.status(409).json({ error: "Esta imagem ainda está em uso." });
    const { error } = await supabaseAdmin!.storage.from("patient-files").remove([path]);
    if (error) throw error;
    return res.json({ ok: true });
  } catch (e: any) {
    console.error("[fotos] Falha ao apagar arquivo:", e?.message || e);
    return res.status(500).json({ error: "Não foi possível apagar o arquivo da foto." });
  }
});

// Excluir o paciente por completo: fotos, consultas, conversas, água, uso, login e cadastro.
// O cadastro sai por último: se algo falhar no meio, dá para tentar de novo.
app.delete(
  "/api/patients/:code",
  requireUser,
  requireNutri,
  rateLimit(60, 10 * 60 * 1000),
  async (req, res) => {
    const code = normalizePatientCode(str(req.params.code, 40));
    if (!isValidPatientCode(code)) return res.status(400).json({ error: "Código de paciente inválido." });
    const requester = (req as any).user as AuthedUser;
    const db = supabaseAdmin!;

    try {
      const [patient, profile] = await Promise.all([
        db.from("patients").select("nutri_id").eq("code", code).maybeSingle(),
        db.from("profiles").select("id, role, nutri_id").eq("patient_code", code).maybeSingle(),
      ]);
      if (patient.error) throw patient.error;
      if (profile.error) throw profile.error;
      const owners = [patient.data?.nutri_id, profile.data?.nutri_id].filter(Boolean);
      // Mesma resposta para "não existe" e "é de outro profissional"
      if (!owners.length || owners.some((id) => id !== requester.id)) {
        return res.status(404).json({ error: "Paciente não encontrado entre os seus pacientes." });
      }

      // 1. Bloqueia o acesso primeiro, para nada novo entrar durante a exclusão
      if (profile.data?.id && profile.data.role === "patient") {
        const { error } = await db.auth.admin.deleteUser(profile.data.id);
        if (error && !/not found/i.test(error.message)) throw error;
      }

      // 2. Arquivos da pasta do paciente
      const bucket = db.storage.from("patient-files");
      for (let round = 0; round < 50; round++) {
        const { data: files, error } = await bucket.list(code, { limit: 100 });
        if (error) throw error;
        if (!files?.length) break;
        const { error: removeError } = await bucket.remove(files.map((f) => `${code}/${f.name}`));
        if (removeError) throw removeError;
      }

      // 3. Dados e, por último, o cadastro
      for (const table of ["reports", "messages", "water_intake", "ai_usage"]) {
        const { error } = await db.from(table).delete().eq("patient_code", code);
        if (error) throw error;
      }
      const { error } = await db.from("patients").delete().eq("code", code);
      if (error) throw error;

      return res.json({ ok: true });
    } catch (e: any) {
      console.error("[patients/delete] Erro:", e?.message || e);
      return res.status(500).json({ error: "A exclusão não terminou. Tente de novo para concluir." });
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

    // De página em página: o Supabase entrega no máximo ~1.000 linhas por pedido
    const counts = new Map<string, number>();
    for (let from = 0; ; ) {
      const { data: patients, error: patientsError, count } = await supabaseAdmin!
        .from("patients")
        .select("code, nutri_id", { count: "exact" })
        .order("code")
        .range(from, from + 999);
      if (patientsError) throw patientsError;
      (patients || []).forEach((p: any) => p.nutri_id && counts.set(p.nutri_id, (counts.get(p.nutri_id) || 0) + 1));
      from += patients?.length || 0;
      if (!patients?.length || (count !== null && from >= count)) break;
    }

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

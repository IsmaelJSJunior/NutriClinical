import { AiNutritionPlan, PatientFormData, RecipeItem } from '../types';
import { getAccessToken } from './supabase';

/** Erro vindo do servidor (ex.: 401 sem login, 429 limite atingido). Não adianta repetir. */
class ApiError extends Error {
  constructor(message: string, public status: number, public data: any) {
    super(message);
  }
}

async function fetchWithRetry(url: string, options: RequestInit, retries = 2): Promise<any> {
  const delays = [800, 1500];

  for (let i = 0; i < retries; i++) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 35000); // 35s max timeout per attempt

    try {
      // Envia o "crachá" de login para o servidor conferir quem está pedindo
      const token = await getAccessToken();
      const response = await fetch(url, {
        ...options,
        headers: {
          ...(options.headers || {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new ApiError(errorData.error || `Erro de rede HTTP: ${response.status}`, response.status, errorData);
      }
      return await response.json();
    } catch (error: any) {
      clearTimeout(timeoutId);
      if (error instanceof ApiError && error.status >= 400 && error.status < 500) throw error;
      if (i === retries - 1) {
        console.warn(`[NutriClinical AI] Falha na requisição para ${url}:`, error?.message || error);
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, delays[i]));
    }
  }
}

/** Plano devolvido pela IA. fallback = true quando é o modelo genérico (IA indisponível). */
export type AiPlanResult = AiNutritionPlan & { fallback?: boolean };

export async function requestMealPlanAI(formData: PatientFormData): Promise<AiPlanResult> {
  // Enriched clinical payload with full anthropometric and biological variables
  const compactPayload = {
    nome: formData.nome?.trim(),
    idade: formData.idade?.trim(),
    sexo: formData.sexo,
    peso: formData.peso?.trim(),
    altura: formData.altura?.trim(),
    objetivo: formData.objetivo?.trim(),
    exercicio: formData.exercicio?.trim(),
    restricoes: formData.restricoes?.trim(),
    sintomas: formData.sintomas?.trim(),
    tipoDieta: formData.tipoDieta?.trim(),
    calorias: formData.calorias?.trim(),
    agua: formData.agua?.trim(),
    percentualGordura: formData.percentualGordura?.trim(),
    classificacaoGordura: formData.classificacaoGordura?.trim(),
    densidadeCorporal: formData.densidadeCorporal?.trim(),
    cintura: formData.cintura?.trim(),
    abdomen: formData.abdomen?.trim(),
    quadril: formData.quadril?.trim(),
    observacoes: formData.observacoes?.trim(),
    instrucoesIA: formData.instrucoesIA?.trim(),
  };

  const data = await fetchWithRetry('/api/ai/meal-plan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(compactPayload),
  });
  return data;
}

export async function requestRefinePlanAI(
  objetivo: string,
  restricoes: string,
  currentPlan: AiNutritionPlan,
  instruction: string
): Promise<AiPlanResult> {
  const data = await fetchWithRetry('/api/ai/refine-plan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      objetivo: objetivo?.trim(),
      restricoes: restricoes?.trim(),
      currentPlan,
      instruction: instruction?.trim(),
    }),
  });
  return data;
}

export interface RecipesResult {
  recipes: RecipeItem[];
  fallback: boolean;
  /** Receitas que o paciente ainda pode gerar hoje (null para o profissional). */
  remaining: number | null;
}

export async function requestRecipesAI(
  prompt: string,
  objetivo?: string,
  restricoes?: string,
  count: number = 2
): Promise<RecipesResult> {
  const data = await fetchWithRetry('/api/ai/recipes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt: prompt?.trim(),
      objetivo: objetivo?.trim(),
      restricoes: restricoes?.trim(),
      count,
    }),
  });
  return {
    recipes: Array.isArray(data.recipes) ? data.recipes : [],
    fallback: !!data.fallback,
    remaining: typeof data.remaining === 'number' ? data.remaining : null,
  };
}

/** Consulta quantas receitas o paciente ainda pode gerar hoje. */
export async function getRecipeQuota(): Promise<{ limit: number | null; used: number; remaining: number | null }> {
  return fetchWithRetry('/api/ai/recipes/quota', { method: 'GET' }, 1);
}

/** Cria ou atualiza a conta de acesso do paciente (senha) — só o profissional pode. */
/**
 * autoCode = o código foi sugerido pelo app: se já estiver em uso na plataforma, o servidor
 * escolhe o próximo livre e devolve em `code`.
 */
export async function setPatientAccess(
  patientCode: string,
  password: string,
  autoCode = false
): Promise<{ created: boolean; code?: string }> {
  return fetchWithRetry(
    '/api/patients/account',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ patientCode, password, autoCode }),
    },
    1
  );
}

export interface ChatAiOptions {
  restricoes?: string;
  sintomas?: string;
  recentMessages?: { sender: string; text: string }[];
  mode?: 'nutri-suggestion' | 'patient-direct';
  intent?: 'substitution' | 'motivation' | 'symptoms' | 'schedule' | 'general';
}

export async function requestChatSuggestionAI(
  lastPatientMessage: string,
  patientName: string,
  objetivo?: string,
  lastMealPlanSummary?: string,
  options?: ChatAiOptions
): Promise<string> {
  const data = await fetchWithRetry('/api/ai/chat-suggest', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      lastPatientMessage: (lastPatientMessage || '').trim().slice(-600),
      patientName: (patientName || '').trim(),
      objetivo: (objetivo || '').trim(),
      restricoes: (options?.restricoes || '').trim(),
      sintomas: (options?.sintomas || '').trim(),
      lastMealPlanSummary: (lastMealPlanSummary || '').trim().slice(0, 400),
      recentMessages: options?.recentMessages || [],
      mode: options?.mode || 'nutri-suggestion',
      intent: options?.intent || 'general',
    }),
  });
  return data.suggestion || 'Olá! Como posso ajudar você hoje? ✨';
}

export async function requestPatientDirectAIAnswer(
  question: string,
  patientName: string,
  objetivo?: string,
  lastMealPlanSummary?: string,
  options?: ChatAiOptions
): Promise<string> {
  return requestChatSuggestionAI(question, patientName, objetivo, lastMealPlanSummary, {
    ...options,
    mode: 'patient-direct',
  });
}


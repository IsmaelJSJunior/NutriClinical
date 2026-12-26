import { AiNutritionPlan, PatientFormData, RecipeItem } from '../types';
import { withReliableBodyFat } from '../lib/bodyComposition';
import { getAccessToken } from './supabase';

/** Erro vindo do servidor (ex.: 401 sem login, 429 limite atingido). Não adianta repetir. */
class ApiError extends Error {
  constructor(message: string, public status: number, public data: any) {
    super(message);
  }
}

async function fetchWithRetry(url: string, options: RequestInit, retries = 2): Promise<any> {
  for (let i = 0; ; i++) {
    const controller = new AbortController();
    // O servidor já troca de modelo sozinho quando um demora; aqui é só o limite final
    const timeoutId = setTimeout(() => controller.abort(), 50000);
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
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new ApiError(errorData.error || 'O servidor não respondeu como esperado. Tente novamente.', response.status, errorData);
      }
      return await response.json();
    } catch (error: any) {
      // Resposta do servidor é definitiva; só repete quando a internet falhou no meio do caminho
      if (error instanceof ApiError) throw error;
      if (controller.signal.aborted) throw new Error('A resposta demorou demais. Tente novamente.');
      if (i >= retries - 1) {
        console.warn(`[NutriClinical] Falha na requisição para ${url}:`, error?.message || error);
        throw new Error('Sem conexão com o servidor. Verifique sua internet e tente novamente.');
      }
      await new Promise((resolve) => setTimeout(resolve, 800));
    } finally {
      clearTimeout(timeoutId);
    }
  }
}

/** Plano devolvido pela IA. fallback = true quando é o modelo genérico (IA indisponível). */
export type AiPlanResult = AiNutritionPlan & { fallback?: boolean };

/** Dados da consulta que ajudam a IA (sem nome, telefone, e-mail, senha ou fotos). */
function clinicalContext(data: PatientFormData) {
  const formData = withReliableBodyFat(data);
  return {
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
}

export async function requestMealPlanAI(formData: PatientFormData): Promise<AiPlanResult> {
  return fetchWithRetry('/api/ai/meal-plan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(clinicalContext(formData)),
  });
}

export async function requestRefinePlanAI(
  formData: PatientFormData,
  currentPlan: AiNutritionPlan,
  instruction: string
): Promise<AiPlanResult> {
  return fetchWithRetry('/api/ai/refine-plan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...clinicalContext(formData), currentPlan, instruction: instruction?.trim() }),
  });
}

export interface RecipesResult {
  recipes: RecipeItem[];
  fallback: boolean;
  /** Receitas que o paciente ainda pode gerar hoje (null para o profissional). */
  remaining: number | null;
}

export interface RecipesRequest {
  /** Vazio = "receitas para o plano do paciente" */
  prompt?: string;
  count?: number;
  /** Só para o profissional. O servidor lê a consulta direto do banco. */
  patientCode?: string;
  /** Nomes que já estão na tela, para não repetir */
  avoid?: string[];
}

export async function requestRecipesAI(request: RecipesRequest): Promise<RecipesResult> {
  const data = await fetchWithRetry('/api/ai/recipes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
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

/**
 * Cria ou atualiza a conta de acesso do paciente (senha) — só o profissional pode.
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

/** Exclui o paciente por completo. Só o profissional dono do paciente pode; não tem volta. */
export async function deletePatientAccount(patientCode: string): Promise<void> {
  await fetchWithRetry(`/api/patients/${encodeURIComponent(patientCode)}`, { method: 'DELETE' }, 1);
}

/** O paciente abriu o chat: marca como lidas as mensagens do profissional. */
export async function markProfessionalMessagesRead(): Promise<void> {
  await fetchWithRetry('/api/patients/me/messages/read', { method: 'POST' }, 1);
}

/** Apaga o arquivo de uma foto que o paciente já tirou da evolução. */
export async function deleteMyPhotoFile(path: string): Promise<void> {
  await fetchWithRetry('/api/patients/me/photos/delete-file', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path }),
  });
}

export type ChatIntent = 'substitution' | 'motivation' | 'symptoms' | 'schedule' | 'general';

export async function requestChatSuggestionAI(request: {
  patientName: string;
  formData?: PatientFormData;
  mealPlan?: string;
  recentMessages: { sender: string; text: string; hasImage: boolean }[];
  intent: ChatIntent;
}): Promise<{ suggestion: string; warning?: string }> {
  return fetchWithRetry('/api/ai/chat-suggest', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...(request.formData ? clinicalContext(request.formData) : {}),
      patientName: request.patientName.trim(),
      mealPlan: (request.mealPlan || '').slice(0, 5000),
      recentMessages: request.recentMessages,
      intent: request.intent,
    }),
  });
}

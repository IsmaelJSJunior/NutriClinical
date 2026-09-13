import { AiNutritionPlan, PatientFormData, RecipeItem } from '../types';

async function fetchWithRetry(url: string, options: RequestInit, retries = 2): Promise<any> {
  const delays = [800, 1500];
  
  for (let i = 0; i < retries; i++) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 35000); // 35s max timeout per attempt

    try {
      const response = await fetch(url, {
        ...options,
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `Erro de rede HTTP: ${response.status}`);
      }
      return await response.json();
    } catch (error: any) {
      clearTimeout(timeoutId);
      if (i === retries - 1) {
        console.warn(`[NutriClinical AI] Falha na requisição para ${url}:`, error?.message || error);
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, delays[i]));
    }
  }
}

export async function requestMealPlanAI(formData: PatientFormData): Promise<AiNutritionPlan> {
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
): Promise<AiNutritionPlan> {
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

export async function requestRecipesAI(
  prompt: string,
  objetivo?: string,
  restricoes?: string,
  count: number = 2
): Promise<RecipeItem[]> {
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
  return data.recipes || [];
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


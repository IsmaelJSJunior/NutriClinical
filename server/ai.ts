/**
 * MOTOR DE IA (Google Gemini)
 * Usa primeiro o modelo mais rápido. Se ele der erro ou demorar, chama o próximo sem esperar;
 * vale a primeira resposta boa e os outros pedidos são cancelados.
 */
import { GoogleGenAI, ThinkingLevel } from "@google/genai";

const MODELS = [
  ...new Set([
    process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite",
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
    "gemini-3.6-flash",
  ]),
];

let client: GoogleGenAI | null = null;
function getClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return (client ??= new GoogleGenAI({ apiKey }));
}

export const isAiConfigured = () => !!process.env.GEMINI_API_KEY;

export interface AiRequest<T> {
  /** Nome para o registro (log). Nunca vai dado de paciente para o log. */
  name: string;
  system: string;
  prompt: string;
  /** Com schema a resposta vem em JSON; sem schema, texto puro. */
  schema?: object;
  /** Confere e converte a resposta. Se lançar erro, conta como falha e o próximo modelo assume. */
  parse: (text: string) => T;
  temperature?: number;
  maxOutputTokens?: number;
  /** Quanto esperar antes de chamar o próximo modelo em paralelo. */
  hedgeMs?: number;
  /** Tempo máximo no total. */
  deadlineMs?: number;
}

export function askAI<T>(request: AiRequest<T>): Promise<T> {
  const ai = getClient();
  if (!ai) return Promise.reject(new Error("GEMINI_API_KEY não configurada"));
  const { hedgeMs = 5000, deadlineMs = 22000 } = request;
  const startedAt = Date.now();

  return new Promise<T>((resolve, reject) => {
    const controllers: AbortController[] = [];
    const errors: string[] = [];
    let next = 0;
    let running = 0;
    let done = false;
    let hedge: ReturnType<typeof setTimeout> | undefined;

    const finish = (action: () => void) => {
      if (done) return;
      done = true;
      clearTimeout(hedge);
      clearTimeout(deadline);
      controllers.forEach((c) => c.abort());
      action();
    };
    const fail = (reason: string) => finish(() => reject(new Error(`[${request.name}] ${reason}: ${errors.join(" | ")}`)));
    const deadline = setTimeout(() => fail("tempo esgotado"), deadlineMs);

    const launch = () => {
      if (done || next >= MODELS.length) return;
      const model = MODELS[next++];
      const controller = new AbortController();
      controllers.push(controller);
      running++;
      clearTimeout(hedge);
      hedge = setTimeout(launch, hedgeMs);

      ai.models
        .generateContent({
          model,
          contents: request.prompt,
          config: {
            systemInstruction: request.system,
            temperature: request.temperature ?? 0.3,
            maxOutputTokens: request.maxOutputTokens ?? 6000,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            abortSignal: controller.signal,
            ...(request.schema ? { responseMimeType: "application/json", responseSchema: request.schema } : {}),
          },
        })
        .then((response) => {
          const text = response.text?.trim();
          if (!text) throw new Error("resposta vazia");
          const value = request.parse(text);
          finish(() => {
            console.log(`[ia] ${request.name}: ${model} em ${Date.now() - startedAt} ms`);
            resolve(value);
          });
        })
        .catch((e: any) => {
          if (done) return;
          running--;
          errors.push(`${model}: ${String(e?.status || "")} ${String(e?.message || e).slice(0, 120)}`);
          if (next < MODELS.length) launch();
          else if (running === 0) fail("todos os modelos falharam");
        });
    };
    launch();
  });
}

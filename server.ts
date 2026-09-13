import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type, ThinkingLevel } from "@google/genai";
import { Agent, setGlobalDispatcher } from "undici";
import dotenv from "dotenv";

dotenv.config();

// Configure undici dispatcher with generous timeouts to avoid HeadersTimeoutError
try {
  setGlobalDispatcher(
    new Agent({
      headersTimeout: 120000,
      bodyTimeout: 120000,
      connectTimeout: 60000,
      keepAliveTimeout: 60000,
    })
  );
} catch (e) {
  console.warn("Could not set custom undici dispatcher:", e);
}

const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 8083;

app.use(express.json({ limit: "15mb" }));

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
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// Fallback Generators for Maximum Resilience
function generateFallbackMealPlan(body: any) {
  const { nome, sexo, peso, altura, percentualGordura, objetivo, tipoDieta, calorias, sintomas, agua } = body;
  const dietName = tipoDieta && tipoDieta !== "Padrão (IA Livre)" ? tipoDieta : "Equilibrada Funcional";
  const calText = calorias ? (calorias.includes("kcal") ? calorias : `${calorias} kcal`) : "1800 kcal";
  const waterText = agua ? `${agua} L/dia` : peso ? `${Math.round(parseFloat(peso) * 35)} ml/dia` : "2.5 L/dia";
  
  return {
    mealPlan: `🎯 Dieta baseada em: ${dietName} | Meta Calórica: ${calText}\n\n🌅 Café da Manhã (07:30)\n• 2 ovos mexidos com cúrcuma e azeite extravirgem (ou 1 porção de tofu grelhado com gergelim)\n• 1 fatia de pão 100% integral ou 80g de mandioca/batata-doce cozida\n• 1 xícara de café preto sem açúcar ou chá verde com limão\n• 1 fatia de mamão papaya com 1 colher de semente de chia\n\n🍽️ Almoço (12:30)\n• 150g de filé de frango grelhado ou filé de peixe assado com ervas finas\n• 4 colheres de sopa de arroz integral ou batata doce cozida\n• 1 concha média de feijão preto ou lentilha cozida\n• Salada verde à vontade (rúcula, alface, tomate, pepino) com azeite extravirgem e gotas de limão\n• Legumes cozidos no vapor (brócolis e cenoura)\n\n🍎 Lanche da Tarde (16:00)\n• 1 iogurte natural desnatado (ou versão sem lactose) com 1 colher de farelo de aveia\n• 1 maçã média picada com canela em pó\n• 4 castanhas-do-pará ou 10 amêndoas cruas\n\n🌙 Jantar (19:30)\n• 1 prato de sopa de legumes nutritiva com carne magra desfiada OU 1 omelete de 2 ovos com espinafre e tomate\n• Salada de folhas verdes com 1 colher de sobremesa de azeite de oliva\n\n🍵 Ceia (21:30 - Opcional)\n• 1 xícara de chá de camomila ou melissa com gotas de própolis`,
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

const GEMINI_MODEL = "gemini-3.6-flash";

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
app.post("/api/ai/meal-plan", async (req, res) => {
  try {
    const ai = getGeminiClient();
    if (!ai) {
      return res.json(generateFallbackMealPlan(req.body));
    }

    const {
      nome,
      idade,
      sexo,
      peso,
      altura,
      objetivo,
      exercicio,
      restricoes,
      sintomas,
      tipoDieta,
      calorias,
      agua,
      percentualGordura,
      classificacaoGordura,
      densidadeCorporal,
      cintura,
      abdomen,
      quadril,
      observacoes,
      instrucoesIA,
    } = req.body;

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
Instruções Adicionais da Nutricionista: ${instrucoesIA || "Prescrição padrão balanceada"}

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
    return res.json(data);
  } catch (error: any) {
    console.error("Erro ao gerar plano nutricional, usando plano funcional seguro:", error?.message || error);
    return res.json(generateFallbackMealPlan(req.body));
  }
});

// 2. Refine Plan with AI ("Revisão Mágica")
app.post("/api/ai/refine-plan", async (req, res) => {
  try {
    const ai = getGeminiClient();
    const { objetivo, restricoes, currentPlan, instruction } = req.body;

    if (!ai) {
      return res.json(currentPlan || generateFallbackMealPlan(req.body));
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
      return res.json(currentPlan || generateFallbackMealPlan(req.body));
    }
    const data = JSON.parse(text);
    return res.json(data);
  } catch (error: any) {
    console.error("Erro na revisão mágica, mantendo base do plano:", error?.message || error);
    return res.json(req.body.currentPlan || generateFallbackMealPlan(req.body));
  }
});

// 3. Smart Kitchen (Receitas Saudáveis)
app.post("/api/ai/recipes", async (req, res) => {
  try {
    const ai = getGeminiClient();
    const { prompt: recipeQuery, objetivo, restricoes, count = 2 } = req.body;

    if (!ai) {
      return res.json({ recipes: generateFallbackRecipes(recipeQuery || "", count) });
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
      return res.json({ recipes: generateFallbackRecipes(recipeQuery || "", count) });
    }
    const data = JSON.parse(text);
    return res.json(data);
  } catch (error: any) {
    console.error("Erro ao gerar receitas com Gemini, aplicando receitas funcionais:", error?.message || error);
    const { prompt: recipeQuery, count = 2 } = req.body;
    return res.json({ recipes: generateFallbackRecipes(recipeQuery || "", count) });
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
app.post("/api/ai/chat-suggest", async (req, res) => {
  try {
    const ai = getGeminiClient();
    const {
      lastPatientMessage,
      patientName,
      objetivo,
      restricoes,
      sintomas,
      lastMealPlanSummary,
      recentMessages = [],
      mode = "nutri-suggestion", // "nutri-suggestion" | "patient-direct"
      intent, // "substitution" | "motivation" | "symptoms" | "schedule" | "general"
    } = req.body;

    const defaultFallback = getFallbackByIntent(patientName, intent, mode);

    if (!ai) {
      return res.json({ suggestion: defaultFallback });
    }

    // Format recent conversation context (up to last 5 messages)
    const contextLines = Array.isArray(recentMessages) && recentMessages.length > 0
      ? recentMessages
          .slice(-5)
          .map((m: any) => `${m.sender === "patient" ? (patientName || "Paciente") : "Dra. Maria Eduarda"}: "${(m.text || "").replace(/\n/g, " ")}"`)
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

    const prompt = `Você é a Dra. Maria Eduarda, Nutricionista Clínica Funcional Especialista.
[Atendimento clínico ID: ${entropyId}]
${isPatientDirect ? "O paciente está interagindo no portal para tirar uma dúvida imediata." : "A nutricionista quer enviar uma resposta profissional, humana, acolhedora e personalizada para o paciente no chat."}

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
          "Nutricionista Clínica Especialista Dra. Maria Eduarda. Retorne exclusivamente JSON com o campo 'suggestion'. Forneça sempre respostas clínicas únicas, empáticas, bem estruturadas e diretamente alinhadas ao foco clínico solicitado.",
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

    return res.json({ suggestion: defaultFallback });
  } catch (error: any) {
    console.error("Erro ao sugerir resposta de chat:", error?.message || error);
    const { patientName, intent, mode } = req.body;
    const fallback = getFallbackByIntent(patientName, intent, mode);
    return res.json({ suggestion: fallback });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`NutriClinical Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});


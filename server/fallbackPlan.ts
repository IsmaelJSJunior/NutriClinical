import { findViolations } from "./foodSafety.js";

/**
 * MODELO GENÉRICO DO PLANO (usado quando a IA está indisponível)
 * Cada item tem opções em ordem de preferência. Entra a primeira que não bate com as
 * restrições do paciente; se todas baterem, o item fica de fora.
 */
const MEALS: { title: string; items: string[][] }[] = [
  {
    title: "🌅 Café da Manhã (07:30)",
    items: [
      [
        "2 ovos mexidos com cúrcuma e azeite extravirgem (ou 1 porção de tofu grelhado com gergelim)",
        "2 ovos mexidos com cúrcuma e azeite extravirgem",
        "1 porção (100g) de tofu grelhado com azeite extravirgem",
        "2 colheres de sopa de pasta de grão-de-bico",
        "3 colheres de sopa de feijão amassado com azeite extravirgem",
      ],
      ["1 fatia de pão 100% integral ou 80g de mandioca/batata-doce cozida", "80g de mandioca cozida", "80g de batata-doce cozida", "80g de inhame cozido"],
      ["1 xícara de café preto sem açúcar ou chá verde com limão", "1 xícara de chá de camomila sem açúcar"],
      ["1 fatia de mamão papaya com 1 colher de semente de chia", "1 fatia de mamão papaya", "1 maçã média", "1 pera média"],
    ],
  },
  {
    title: "🍽️ Almoço (12:30)",
    items: [
      [
        "150g de filé de frango grelhado ou filé de peixe assado com ervas finas",
        "150g de filé de frango grelhado com ervas finas",
        "150g de filé de peixe assado com ervas finas",
        "150g de tofu grelhado com ervas finas",
        "1 concha cheia de grão-de-bico cozido com ervas finas",
      ],
      ["4 colheres de sopa de arroz integral ou batata doce cozida", "4 colheres de sopa de arroz integral", "4 colheres de sopa de batata-doce cozida", "4 colheres de sopa de inhame cozido"],
      ["1 concha média de feijão preto ou lentilha cozida", "1 concha média de lentilha cozida", "1 concha média de feijão preto"],
      ["Salada verde à vontade (rúcula, alface, tomate, pepino) com azeite extravirgem e gotas de limão", "Salada verde à vontade (rúcula e alface) com azeite extravirgem"],
      ["Legumes cozidos no vapor (brócolis e cenoura)", "Abobrinha e chuchu cozidos no vapor"],
    ],
  },
  {
    title: "🍎 Lanche da Tarde (16:00)",
    items: [
      [
        "1 iogurte natural desnatado (ou versão sem lactose) com 1 colher de farelo de aveia",
        "1 iogurte zero lactose",
        "1 iogurte vegetal de coco",
        "1 fatia de melão",
      ],
      ["1 maçã média picada com canela em pó", "1 maçã média picada", "1 pera média"],
      ["4 castanhas-do-pará ou 10 amêndoas cruas", "2 colheres de sopa de sementes de abóbora", "2 colheres de sopa de abacate"],
    ],
  },
  {
    title: "🌙 Jantar (19:30)",
    items: [
      [
        "1 prato de sopa de legumes nutritiva com carne magra desfiada OU 1 omelete de 2 ovos com espinafre e tomate",
        "1 prato de sopa de legumes nutritiva com carne magra desfiada",
        "1 omelete de 2 ovos com espinafre",
        "1 prato de sopa de legumes com lentilha",
        "1 prato de sopa de legumes",
      ],
      ["Salada de folhas verdes com 1 colher de sobremesa de azeite de oliva"],
    ],
  },
  {
    title: "🍵 Ceia (21:30 - Opcional)",
    items: [["1 xícara de chá de camomila ou melissa com gotas de própolis", "1 xícara de chá de camomila ou melissa"]],
  },
];

const SUPPLEMENTS: string[][] = [
  ["Creatina Monohidratada: 3g a 5g ao dia em qualquer horário com água"],
  ["Ômega-3 (EPA/DHA concentrado): 1 cápsula de 1000mg após o almoço", "Ômega-3 vegetal, de algas (DHA): 1 cápsula após o almoço"],
  ["Vitamina D3 (2000 UI) + K2 (MK-7 100mcg): 1 cápsula após a primeira refeição contendo lipídios bons"],
  ["Magnésio Bisglicinato (200mg a 300mg): 1 cápsula 40 minutos antes de dormir para relaxamento neuromuscular e sono"],
];

/** Primeira opção de cada item que não bate com as restrições. */
function pick(items: string[][], restrictions: string): string[] {
  return items
    .map((options) => options.find((o) => findViolations(o, restrictions).length === 0))
    .filter((o): o is string => !!o);
}

const bullets = (lines: string[]) => lines.map((l) => `• ${l}`).join("\n");

export function genericMeals(restrictions: string): string {
  return MEALS.map((m) => ({ title: m.title, lines: pick(m.items, restrictions) }))
    .filter((m) => m.lines.length > 0)
    .map((m) => `${m.title}\n${bullets(m.lines)}`)
    .join("\n\n");
}

export function genericSupplements(restrictions: string): string {
  return bullets(pick(SUPPLEMENTS, restrictions));
}

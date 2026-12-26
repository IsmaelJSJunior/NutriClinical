/**
 * CONFERENTE DE RESTRIÇÕES
 * Relê o que a IA escreveu e aponta alimentos que batem com as alergias/restrições do paciente.
 * É uma segunda barreira (por palavras-chave): não substitui a revisão do profissional.
 */
interface Rule {
  label: string;
  /** Aparece no texto de restrições do paciente */
  trigger: RegExp;
  /** Não pode aparecer no plano/receita */
  foods: RegExp;
  /** Versões permitidas, retiradas do texto antes da conferência */
  safe?: RegExp;
}

const PLANT_DAIRY =
  /\b(leite|bebida|iogurte|queijo|manteiga|creme|requeijao|kefir|ricota)s?(\s+[a-z]+)?\s+(vegetal|vegetais|vegan[oa]s?|(de|a base de)\s+(coco|amendoas?|aveia|soja|arroz|castanhas?|amendoim|cacau|tofu|inhame))/g;
const DAIRY =
  /\b(leite|queijos?|iogurtes?|manteiga|requeijao|creme de leite|ricota|whey|mussarela|mozarela|parmesao|cottage|kefir|coalhada)\b/;
const EGG = /\b(ovos?|omeletes?|maionese|gemas?|claras? de ovos?)\b/;
const FISH =
  /\b(peixes?|salmao|atum|sardinhas?|tilapia|bacalhau|merluza|pescada|truta|anchovas?)\b|\bomega[- ]?3\b[^.;\n]{0,30}\b(epa|dha|capsulas?|\d+ ?m?g)\b/;
/** Ômega-3 que não vem de peixe */
const PLANT_OMEGA = /omega[- ]?3[^.;\n]{0,20}\b(vegetal|vegan[oa]|alg(a|as)|linhaca|chia)[^.;\n]{0,30}/g;
const SEAFOOD = /\b(camaro(es)?|camarao|lagosta|siri|caranguejo|lulas?|polvo|mariscos?|mexilhao|mexilhoes|ostras?|frutos do mar)\b/;
const MEAT = /\b(carnes?|frango|peru|patinho|bifes?|presunto|bacon|linguica|salsicha|porco|suin[oa]|costela|alcatra|file mignon|gelatina)\b/;
const PLANT_MEAT = /\b(carne|bife|hamburguer|file|linguica|salsicha)s?\s+(vegetal|vegan[oa]|vegetarian[oa]|de\s+(soja|jaca|caju|berinjela|couve-flor|lentilha|grao[- ]de[- ]bico|tofu|cogumelos?))/g;

const RULES: Rule[] = [
  {
    label: 'lactose',
    trigger: /lactose|laticin|derivados d[eo] leite/,
    foods: DAIRY,
    safe: new RegExp(
      `${PLANT_DAIRY.source}|\\b(leite|queijos?|iogurtes?|manteiga|requeijao|creme de leite|ricota|cottage|whey|mussarela|parmesao|kefir|coalhada)[^,;.\\n]{0,40}?\\b(sem|zero|0%|isent[oa] de|livre de|baixo teor de)\\s*lactose|whey[^,;.\\n]{0,15}(isolad|hidrolisad)[a-z]+`,
      'g'
    ),
  },
  { label: 'leite', trigger: /alergi[a-z]*[^.;]*\bleite|aplv|caseina|proteina do leite|^(?!.*(lactose|derivados)).*\bleite\b/, foods: DAIRY, safe: PLANT_DAIRY },
  {
    label: 'glúten',
    trigger: /gluten|celiac|\btrigo\b/,
    foods: /\b(trigo|pao|paes|macarrao|espaguete|cevada|centeio|cerveja|seitan|semolina|torradas?|biscoitos?|bolachas?|pizzas?|granola|aveia|cuscuz marroquino)\b/,
    safe: /[^,;.\n]{0,40}\b(sem|zero|livre de|isent[oa] de)\s+gluten|\bpa(o|es) de queijo|trigo sarraceno|\b(macarrao|espaguete|pao|torradas?|biscoitos?)\s+(integral\s+)?de\s+(arroz|milho|quinoa|abobrinha|pupunha|lentilha|grao[- ]de[- ]bico)/g,
  },
  { label: 'amendoim', trigger: /amendoi[mn]/, foods: /amendoi[mn]|pacoca/ },
  {
    label: 'castanhas e nozes',
    trigger: /castanha|\bnoz(es)?\b|oleaginosa|amendoas?/,
    foods: /castanhas?|\bnoz(es)?\b(?![- ]moscada)|amendoas?|avelas?|pistache|macadamia|oleaginosas/,
  },
  { label: 'frutos do mar', trigger: /frutos? do mar|camarao|camaroes|crustace|marisco/, foods: SEAFOOD },
  // Quem escreve "frutos do mar" muitas vezes inclui peixe: na dúvida, barra também
  { label: 'peixe', trigger: /\bpeixes?\b|salmao|\batum\b|frutos? do mar/, foods: FISH, safe: PLANT_OMEGA },
  { label: 'ovo', trigger: /\bovos?\b/, foods: EGG, safe: /maionese vegan[a-z]+|omeletes? (vegan[a-z]+|de grao[- ]de[- ]bico)/g },
  { label: 'soja', trigger: /\bsoja\b/, foods: /\bsoja\b|tofu|shoyu|\bmisso\b|edamame|tempeh/ },
  { label: 'carne de porco', trigger: /porco|suin[oa]/, foods: /porco|suin[oa]|bacon|presunto|linguica|pernil|torresmo/, safe: /(linguica|presunto|bacon) de (frango|peru)/g },
  { label: 'carnes (vegetariano)', trigger: /vegetarian|vegan/, foods: new RegExp(`${MEAT.source}|${FISH.source}|${SEAFOOD.source}`), safe: PLANT_MEAT },
  { label: 'origem animal (vegano)', trigger: /vegan/, foods: new RegExp(`${DAIRY.source}|${EGG.source}|\\bmel\\b`), safe: PLANT_DAIRY },
];

const normalize = (t: string) =>
  (t || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** Nomes diferentes do mesmo alimento (o que o paciente escreve -> o que procurar no plano). */
const SAME_FOOD: [RegExp, string][] = [
  [/^citric/, 'laranjas?|limao|limoes|tangerinas?|mexericas?|bergamotas?|abacaxi|acerola|citric[oa]s?'],
  [/^cafeina|^cafe$/, 'cafe|cafeina|cha (verde|preto|mate)|energeticos?|guarana'],
  [/^cacau|^chocolate/, 'cacau|chocolates?'],
  [/^pimenta/, 'pimentas?'],
  [/^leguminosa/, 'feijao|feijoes|lentilhas?|grao[- ]de[- ]bico|ervilhas?'],
  [/^grao[- ]de[- ]bico/, 'grao[- ]de[- ]bico|homus'],
  [/^mandioca|^aipim|^macaxeira/, 'mandioca|aipim|macaxeira|tapioca|polvilho'],
  [/^acucar/, 'acucar|mel|doce de leite|leite condensado'],
];

/** Alimentos que, escritos sozinhos no campo de restrições ("Morango"), já valem como proibidos. */
const COMMON_FOODS =
  /^(morangos?|milho|kiwis?|bananas?|abacaxi|gergelim|abacates?|mamao|mangas?|uvas?|macas?|laranjas?|limao|citric[oa]s?|tomates?|berinjelas?|pimentas?|pimentao|cebolas?|alho|coentro|canela|cacau|chocolates?|cafe|cafeina|mel|feijao|lentilhas?|grao[- ]de[- ]bico|ervilhas?|leguminosas?|mostarda|aipo|tremoco|linhaca|chia|aveia|arroz|batatas?|mandioca|aipim|coco|frango|melancia|melao|pessegos?|beterrabas?|cenouras?|abobora|cogumelos?|quinoa|corantes?|acucar|pepino|couve|brocolis|espinafre|inhame|goiaba|maracuja|ameixas?|figos?|jaca|caju)$/;

/** Palavras que vêm depois de "alergia a..." mas não são o nome do alimento. */
const NOT_FOOD =
  /^(a|o|as|os|ao|aos|de|do|da|dos|das|em|no|na|um|uma|e|ou|com|por|para|que|muit[oa]s?|algum[a-z]*|alimentos?|alimentar(es)?|frutas?|consumo|ingestao|comer|proteina|derivados?|qualquer|tip[oa]s?|leve|grave|severa?|forte|cru[as]?|excesso)$/;

/** Assunto da frase continua depois da vírgula: "Alergia a ovo, leite e morango". */
const CONTEXT = /^.*?\b(alergi[a-z]*|intoleran[a-z]*|sensibilidade|nao (?:pode|come|comer|consome|consumir|toma|tomar|bebe|tolera|ingere)|evita[r]?|proibid[oa]s?|sem)\b/;
const KEYWORD = /alergi|intoleran|sensibilidade|celiac|vegetarian|vegan|lactose|gluten|aplv|\bnao\b|\bevit|\bsem\b|proibid|restric/;
const SERIOUS = /alergi|intoleran|celiac|aplv|\bnao (pode|come|consome|toma|bebe|tolera|ingere)/;
const SOFT = /excesso|moderar|reduzir|prefer|gosta|adora|\bcome\b|consome|\btoma\b|\bbebe\b|a noite/;
/** "Nega alergias", "sem restrições", "não possui nenhuma intolerância"... e o que vem logo depois. */
const DENIAL =
  /^\s*(?:paciente\s+)?(?:sem|nenhuma?|nega|nao (?:ha|tem|possui|apresenta|relata|e))\s+(?:(?:qualquer|nenhuma?|outr[ao]s?|historico|relato|presenca|de|ter|possuir)\s+)*(?:restric|alergi|intoleran|doenca)[a-z]*(.*)$/;

/**
 * Separa o texto em trechos e fica só com os que valem de verdade.
 * Ignora "sem restrições" e "evitar excesso de...", mas NÃO o que vem depois:
 * em "Nega alergias, intolerância à lactose" a lactose conta.
 */
function activeParts(restrictions: string): string[] {
  const active: string[] = [];
  for (const sentence of normalize(restrictions).split(/[.;\n]/)) {
    let prefix = '';
    let mode: 'active' | 'soft' | 'denied' = 'active';
    const parts = sentence
      .replace(PLANT_DAIRY, ' ')
      .split(/,|\/|:|\b(?:mas|porem|exceto|salvo|apenas|somente|alem d[eo])\b|(?<!nao )\be\s+(?=(?:e\s+)?(?:alergi|intoleran|vegetarian|vegan|celiac|nao |evita|sem ))/);
    for (const raw of parts) {
      const part = raw.trim();
      if (!part) continue;
      const denial = DENIAL.exec(part);
      if (denial) {
        // "nega alergia a leite, ovo": o que segue também está negado. "nega alergias, ...": não.
        mode = /\b(a|ao|aos|as)\s+[a-z]/.test(denial[1]) ? 'denied' : 'active';
        prefix = '';
        continue;
      }
      if (KEYWORD.test(part)) {
        mode = SOFT.test(part) && !SERIOUS.test(part) ? 'soft' : 'active';
        prefix = CONTEXT.exec(part)?.[1] ?? '';
        if (mode === 'active') active.push(part);
        continue;
      }
      if (SOFT.test(part)) {
        mode = 'soft';
        prefix = '';
      }
      if (mode === 'active') active.push(prefix ? `${prefix} a ${part}` : part);
    }
  }
  return active;
}

/** Alimentos citados que não têm uma regra pronta acima (morango, milho, corante...). */
function otherFoods(parts: string[]): Rule[] {
  const rules = new Map<string, Rule>();
  for (const part of parts) {
    const text = part.replace(/\(.*?(\)|$)/g, ' ');
    const context = CONTEXT.exec(text);
    const direct = !!context && context[1] !== 'sem';
    const list = context ? text.slice(context[0].length) : text;
    for (const chunk of list.split(/\s(?:e|ou|nem)\s/)) {
      const words = chunk.trim().split(/\s+/).filter((w) => /^[a-z][a-z-]+$/.test(w) && !NOT_FOOD.test(w));
      const food = /grao[- ]de[- ]bico/.test(chunk) ? 'grao-de-bico' : words[0];
      if (!food || food.length < 3) continue;
      // Sem "alergia/não come" antes, só vale se for mesmo o nome de um alimento conhecido
      if (!direct && !(COMMON_FOODS.test(food) && words.length <= 2)) continue;
      if (RULES.some((r) => r.trigger.test(`alergia a ${food}`))) continue;
      const root = food.replace(/(oes|aos|aes)$/, 'ao').replace(/([a-z]{3,})s$/, '$1');
      const forms = root.endsWith('ao') ? `${root.slice(0, -2)}(ao|aos|oes|aes)` : `${root}(s|es)?`;
      const known = SAME_FOOD.find(([re]) => re.test(root))?.[1];
      rules.set(root, { label: root, trigger: /./, foods: new RegExp(`\\b(${known ?? forms})\\b`) });
    }
  }
  return [...rules.values()];
}

/** Regras que valem para este paciente. */
function activeRules(restrictions: string): Rule[] {
  const parts = activeParts(restrictions);
  return [...RULES.filter((r) => parts.some((p) => r.trigger.test(p))), ...otherFoods(parts)];
}

/** Tira frases do tipo "sem leite", "evite amendoim", "no lugar do queijo". */
const NEGATED =
  /\b(?:(?:sem|zero|livre de|isent[oa] de)\s+(?:adicao de |uso de )?(?:gluten|lactose|acucar|sal|gordura|casca|pele|sementes?)\b|(sem|zero|evit[a-z]+|nao (?:use|usar|consum[a-z]+|inclu[a-z]+|cont[a-z]+)|livre de|isent[oa] de|alergi[a-z]+ (?:a|ao|aos|as)|intoleran[a-z]+ (?:a|ao)|(?:em vez|no lugar|ausencia|restricao) d[aeo]s?|substitu[a-z]+ (?:o|a|os|as))\s+(?:adicao de |uso de )?(?:(?:o|a|os|as|de|do|da)\s+)?[a-z-]+(?:(?:,| e| ou| nem)\s+[a-z-]+)?)/g;

/** Lista o que foi encontrado, ex.: ["amendoim", "lactose (iogurte)"]. Vazio = nada encontrado. */
export function findViolations(text: string, restrictions: string): string[] {
  const found: string[] = [];
  // "Café da manhã" é o nome da refeição, não a bebida
  const base = normalize(text).replace(/\bcafe da manha\b/g, ' ');
  for (const rule of activeRules(restrictions)) {
    const cleaned = (rule.safe ? base.replace(rule.safe, ' ') : base).replace(NEGATED, ' ');
    const hit = rule.foods.exec(cleaned);
    if (!hit) continue;
    const item = hit[0].startsWith('omega') ? 'ômega-3' : hit[0];
    found.push(normalize(rule.label) === item ? rule.label : `${rule.label} (${item})`);
  }
  return found;
}

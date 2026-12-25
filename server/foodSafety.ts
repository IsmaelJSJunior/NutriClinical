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
const FISH = /\b(peixes?|salmao|atum|sardinhas?|tilapia|bacalhau|merluza|pescada|truta|anchovas?)\b/;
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
  { label: 'leite', trigger: /alergi[a-z]*[^.;]*\bleite|aplv|caseina|proteina do leite/, foods: DAIRY, safe: PLANT_DAIRY },
  {
    label: 'glúten',
    trigger: /gluten|celiac|\btrigo\b/,
    foods: /\b(trigo|pao|paes|macarrao|espaguete|cevada|centeio|cerveja|seitan|semolina|torradas?|biscoitos?|cuscuz marroquino)\b/,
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
  { label: 'peixe', trigger: /\bpeixes?\b|salmao|\batum\b|frutos? do mar/, foods: FISH },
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

/** Restrições que valem de verdade (ignora "sem restrições", "evitar excesso de..."). */
function activeRules(restrictions: string): Rule[] {
  const clauses = normalize(restrictions)
    .split(/[.;\n]/)
    .filter((c) => {
      const serious = /alergi|intoleran|celiac/.test(c);
      if (/^\s*(sem|nenhuma?|nao (ha|tem|possui)|nega)\b[^,]*(restric|alergi|intoleran)/.test(c)) return false;
      return serious || !/excesso|moderar|reduzir|prefer|gosta|a noite/.test(c);
    });
  return RULES.filter((r) => clauses.some((c) => r.trigger.test(c)));
}

/** Tira frases do tipo "sem leite", "evite amendoim", "no lugar do queijo". */
const NEGATED =
  /\b(sem|zero|evit[a-z]+|nao (?:use|usar|consum[a-z]+|inclu[a-z]+|cont[a-z]+)|livre de|isent[oa] de|alergi[a-z]+ (?:a|ao|aos|as)|intoleran[a-z]+ (?:a|ao)|(?:em vez|no lugar|ausencia|restricao) d[aeo]s?|substitu[a-z]+ (?:o|a|os|as))\s+(?:adicao de |uso de )?(?:(?:o|a|os|as|de|do|da)\s+)?[a-z-]+(?:(?:,| e| ou| nem)\s+[a-z-]+)?/g;

/** Lista o que foi encontrado, ex.: ["amendoim", "lactose (iogurte)"]. Vazio = nada encontrado. */
export function findViolations(text: string, restrictions: string): string[] {
  const found: string[] = [];
  const base = normalize(text);
  for (const rule of activeRules(restrictions)) {
    const cleaned = (rule.safe ? base.replace(rule.safe, ' ') : base).replace(NEGATED, ' ');
    const hit = rule.foods.exec(cleaned);
    if (hit) found.push(normalize(rule.label) === hit[0] ? rule.label : `${rule.label} (${hit[0]})`);
  }
  return found;
}

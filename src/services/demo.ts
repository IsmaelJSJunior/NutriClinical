import type { AuthState } from './auth';
import type { AiNutritionPlan, Appointment, ChatMessage, PatientFormData, RecipeItem, ReportRecord } from '../types';

/**
 * MODO DEMONSTRAÇÃO (endereço do site + "?demo=1")
 *
 * É o próprio sistema rodando com pacientes fictícios, dentro da janela da página inicial.
 * Nada é gravado: as mudanças ficam só na memória e somem ao recarregar.
 * Nenhuma chamada sai daqui para o banco de dados nem para a IA.
 */
export const isDemo =
  typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('demo') === '1';

export const DEMO_BLOCKED = 'Esta é uma demonstração: esta ação só funciona na conta real.';

export const DEMO_AUTH: AuthState = {
  loading: false,
  role: 'nutri',
  userId: 'demo',
  patientCode: null,
  professional: {
    displayName: 'Dra. Ana Ribeiro',
    fullName: 'Ana Ribeiro',
    profession: 'Nutricionista',
    council: 'CRN-3 00000',
    phone: '',
  },
  passwordRecovery: false,
};

const daysAgo = (n: number, h = 9): Date => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(h, 0, 0, 0);
  return d;
};
const dateISO = (offset: number): string => {
  const d = daysAgo(-offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const br = (n: number, digits = 1) => n.toFixed(digits).replace('.', ',');

const PLAN: AiNutritionPlan = {
  mealPlan: `CAFÉ DA MANHÃ (07h)
• 2 fatias de pão integral
• 2 ovos mexidos
• 1 fruta (mamão ou banana)

ALMOÇO (12h30)
• 4 col. de arroz integral
• 1 concha de feijão
• 120 g de frango grelhado
• Salada verde à vontade

LANCHE DA TARDE (16h)
• 1 iogurte natural
• 1 col. de aveia
• 6 morangos

JANTAR (19h30)
• 1 filé de peixe assado
• Legumes no vapor
• 2 col. de purê de batata-doce`,
  training: 'Musculação 3x por semana e 30 minutos de caminhada nos outros dias.',
  supplements: 'Conforme exames e avaliação do profissional.',
  deficiencias: 'Acompanhar vitamina D e ferritina no próximo retorno.',
};

interface DemoPatient {
  nome: string;
  code: string;
  sexo: 'F' | 'M';
  idade: string;
  altura: string;
  objetivo: string;
  calorias: string;
  /** Do atendimento mais antigo para o mais recente */
  pesos: number[];
  cintura: number;
  gordura: number;
  classe: string;
  lastDaysAgo: number;
}

const PATIENTS: DemoPatient[] = [
  { nome: 'Juliana Alves', code: 'JA7K2Q', sexo: 'F', idade: '34', altura: '167', objetivo: 'Emagrecimento', calorias: '1650', pesos: [73, 70.6, 68.4], cintura: 78, gordura: 27.8, classe: 'Média', lastDaysAgo: 14 },
  { nome: 'Rafael Costa', code: 'RC4M9T', sexo: 'M', idade: '29', altura: '175', objetivo: 'Hipertrofia', calorias: '2900', pesos: [79.2, 80.8, 82.1], cintura: 84, gordura: 16.2, classe: 'Bom', lastDaysAgo: 21 },
  { nome: 'Marina Souza', code: 'MS8P3D', sexo: 'F', idade: '41', altura: '165', objetivo: 'Reeducação alimentar', calorias: '1800', pesos: [59.3, 57.9], cintura: 71, gordura: 23.5, classe: 'Bom', lastDaysAgo: 28 },
  { nome: 'Carlos Lima', code: 'CL2W6H', sexo: 'M', idade: '52', altura: '177', objetivo: 'Controle glicêmico', calorias: '2000', pesos: [94.8, 93, 91.5], cintura: 101, gordura: 27.1, classe: 'Acima da média', lastDaysAgo: 35 },
];

function formFor(p: DemoPatient, i: number): PatientFormData {
  const back = p.pesos.length - 1 - i; // consultas atrás
  const grow = p.pesos[i] - p.pesos[p.pesos.length - 1];
  const cm = (n: number) => br(n + grow * 0.7);
  return {
    nome: p.nome, idade: p.idade, sexo: p.sexo, telefone: '(11) 90000-0000', email: '',
    peso: br(p.pesos[i]), altura: p.altura,
    cintura: cm(p.cintura), abdomen: cm(p.cintura + 6), quadril: cm(p.cintura + 22),
    bracoDireitoRelaxado: cm(29), bracoEsquerdoRelaxado: cm(28.6), bracoDireitoContraido: cm(31), bracoEsquerdoContraido: cm(30.5),
    ombros: cm(108), peitoral: cm(92), coxaDireita: cm(56), coxaEsquerda: cm(55.5), panturrilhaDireita: cm(36.5), panturrilhaEsquerda: cm(36.2),
    dobraTriceps: '18', dobraSubescapular: '16', dobraAxilarMedia: '14', dobraPeitoral: '12', dobraSuprailiaca: '17',
    dobraAbdominal: '21', dobraCoxa: '24', dobraPanturrilha: '15', dobraBiceps: '9',
    percentualGordura: br(p.gordura + back * 0.9), classificacaoGordura: p.classe, densidadeCorporal: '', fotos: [],
    objetivo: p.objetivo, restricoes: 'Nenhuma', sintomas: '', agua: br((p.pesos[i] * 40) / 1000),
    exercicio: 'Musculação 3x por semana', observacoes: 'Boa adesão ao plano.', instrucoesIA: '',
    patientCode: p.code, tipoDieta: 'Equilibrada', calorias: p.calorias,
  };
}

export function demoData() {
  const reports: ReportRecord[] = PATIENTS.flatMap((p) =>
    p.pesos.map((_, i) => ({
      id: `demo_${p.code}_${i}`,
      date: daysAgo(p.lastDaysAgo + (p.pesos.length - 1 - i) * 35).toISOString(),
      patientCode: p.code,
      formData: formFor(p, i),
      aiData: PLAN,
      aiMealPlan: PLAN.mealPlan,
      fichaNumber: i + 1,
    }))
  ).sort((a, b) => b.date.localeCompare(a.date));

  const minutesAgo = (m: number) => new Date(Date.now() - m * 60000).toISOString();
  const messages: ChatMessage[] = [
    { id: 'demo_m1', patientCode: 'RC4M9T', sender: 'patient', text: 'Consegui bater a meta de proteína a semana toda!', timestamp: minutesAgo(1500), read: true },
    { id: 'demo_m2', patientCode: 'RC4M9T', sender: 'nutri', text: 'Excelente, Rafael! Vamos manter até o retorno.', timestamp: minutesAgo(1440), read: true },
    { id: 'demo_m3', patientCode: 'JA7K2Q', sender: 'patient', text: 'Posso trocar o arroz por batata-doce no almoço?', timestamp: minutesAgo(25), read: false },
  ];

  const appt = (id: number, offset: number, time: string, title: string, type: string): Appointment => ({
    id: `demo_a${id}`, date: dateISO(offset), time, title, type, notes: '',
  });
  const agenda: Appointment[] = [
    appt(1, 0, '08:30', 'Juliana Alves', 'Retorno'),
    appt(2, 0, '10:00', 'Rafael Costa', 'Consulta'),
    appt(3, 0, '14:00', 'Carlos Lima', 'Teleconsulta'),
    appt(4, 1, '09:00', 'Marina Souza', 'Retorno'),
    appt(5, 3, '15:30', 'Primeira consulta', 'Consulta'),
  ];

  const recipes: RecipeItem[] = [
    { nome: 'Panqueca de banana e aveia', tempo: '15 min', ingredientes: '1 banana madura\n1 ovo\n3 colheres de aveia\nCanela a gosto', preparo: 'Amasse a banana, misture os outros ingredientes e doure dos dois lados em frigideira antiaderente.', nutricao: 'Valores aproximados: 260 kcal' },
    { nome: 'Salada morna de grão-de-bico', tempo: '20 min', ingredientes: '1 xícara de grão-de-bico cozido\n1 cenoura\n1 punhado de espinafre\nAzeite e limão', preparo: 'Refogue a cenoura, junte o grão-de-bico e o espinafre e finalize com azeite e limão.', nutricao: 'Valores aproximados: 320 kcal' },
  ];

  return { reports, messages, agenda, recipes, pinned: ['JA7K2Q'] };
}

/** Respostas prontas no lugar da IA e do servidor. */
export async function demoResponse(url: string): Promise<any> {
  await new Promise((r) => setTimeout(r, 900));
  const plan = { ...PLAN, mealPlan: `EXEMPLO DA DEMONSTRAÇÃO (texto pronto, não gerado pela IA)\n\n${PLAN.mealPlan}` };
  if (url.includes('/quota')) return { limit: null, used: 0, remaining: null };
  if (url.includes('/meal-plan') || url.includes('/refine-plan')) return plan;
  if (url.includes('/recipes')) return { recipes: demoData().recipes, fallback: false, remaining: null };
  if (url.includes('/chat-suggest')) {
    return { suggestion: 'Pode sim! Troque 4 colheres de arroz por 150 g de batata-doce cozida. (resposta de exemplo)' };
  }
  if (url.includes('/patients/account')) return { created: true };
  throw new Error(DEMO_BLOCKED);
}

/**
 * Enquanto a pessoa não clica na prévia, ela não "prende" a rolagem: a roda do mouse
 * (ou o dedo) continua rolando a página inicial. Depois do primeiro clique, a rolagem
 * passa a ser da prévia, até o mouse sair dela.
 */
export function setupDemoFrame(): void {
  if (!isDemo || window.parent === window) return;
  const root = document.documentElement;
  root.classList.add('demo-frame', 'demo-idle');
  window.addEventListener('pointerdown', () => root.classList.remove('demo-idle'), true);
  window.addEventListener('message', (e) => {
    if (e.origin === window.location.origin && e.data === 'nc-demo-idle') root.classList.add('demo-idle');
  });
  requestAnimationFrame(() =>
    requestAnimationFrame(() => window.parent.postMessage('nc-demo-ready', window.location.origin))
  );
}

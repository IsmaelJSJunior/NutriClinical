import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  ClipboardEdit,
  ArrowLeft,
  User,
  Scale,
  Ruler,
  Activity,
  HeartPulse,
  Flame,
  AlertTriangle,
  FileCheck,
  RotateCcw,
  CheckCircle2,
  Loader2,
  Calendar,
  Layers,
  Lock,
  Eye,
  EyeOff,
  KeyRound,
  Dice5,
  Camera,
  Upload,
  Trash2,
  Image as ImageIcon,
  Percent,
  Droplets,
  Plus,
  Check,
  Lightbulb,
} from 'lucide-react';
import { PatientFormData, ReportRecord, AiNutritionPlan, PatientPhoto } from '../types';
import { calculateIMC, generatePatientCode, parseNum, parseHeightCm, heightLooksLikeMeters } from '../lib/utils';
import { calculateSkinfolds, missingFatFolds } from '../lib/bodyComposition';
import { requestMealPlanAI, setPatientAccess } from '../services/ai';
import { rememberPatientPassword } from '../lib/sessionSecrets';
import { isValidPatientCode, MIN_PASSWORD_LENGTH } from '../lib/patientAccount';
import { dataStore } from '../services/storage';
import { usePatients } from '../hooks/useData';
import { CustomSelect } from './CustomSelect';
import { ConfirmModal } from './ConfirmModal';
import { createTestPhotos } from '../lib/testPhotos';
import { carriedFromLastVisit, mergeWithTyped } from '../lib/returnVisit';
import { useUnsavedChanges } from '../lib/unsavedChanges';

interface ClinicalFormViewProps {
  existingReports: ReportRecord[];
  initialPatientCode?: string;
  /** Mostra o botão de dados fictícios (só para o administrador). */
  canFillTestData?: boolean;
  onPlanGenerated: (report: ReportRecord) => void;
  onBack: () => void;
}

const DIET_STRATEGIES = [
  'Padrão (IA Livre)',
  'Projeto Verão',
  'Restrição de Carboidratos (Low Carb)',
  'Sem Lactose',
  'Sem Glúten',
  'Protocolo GLP-1 (Ozempic / Mounjaro / Rybelsus)',
  'Dieta Bariátrica (Fase Adaptativa)',
  'Manejo de Endometriose & Anti-inflamatória',
  'Hipertrofia Limpa',
  'Dieta Cetogênica (Keto)',
  'Vegetariana / Plant-Based',
];

const PRESET_CALORIES = ['1200', '1500', '1800', '2000', '2200', '2500'];

/**
 * Meta calórica automática — Harris-Benedict (mesma equação da Calculadora).
 * Homens:   66,47 + (13,75 × P) + (5 × A) − (6,76 × I)
 * Mulheres: 655,1 + (9,56 × P) + (1,85 × A) − (4,68 × I)
 * Retorna null se faltar sexo, idade, peso ou altura (não "chuta" valores).
 */
export function estimateCalorieNeeds(
  pesoStr: string,
  alturaStr: string,
  idadeStr: string,
  sexo: string | undefined,
  exercicioStr: string,
  objetivoStr: string
): number | null {
  const peso = parseNum(pesoStr);
  const altura = parseHeightCm(alturaStr);
  const idade = parseNum(idadeStr);
  if (!(peso > 0) || !(altura > 0) || !(idade > 0) || (sexo !== 'M' && sexo !== 'F')) return null;

  const bmr =
    sexo === 'M'
      ? 66.47 + 13.75 * peso + 5 * altura - 6.76 * idade
      : 655.1 + 9.56 * peso + 1.85 * altura - 4.68 * idade;

  let factor = 1.2;
  if (exercicioStr.includes('Leve')) factor = 1.375;
  else if (exercicioStr.includes('Moderado')) factor = 1.55;
  else if (exercicioStr.includes('Intenso')) factor = 1.725;

  let tdee = bmr * factor;

  if (objetivoStr.includes('Emagrecimento')) {
    tdee -= 450;
  } else if (objetivoStr.includes('Hipertrofia')) {
    tdee += 350;
  } else if (objetivoStr.includes('Definição')) {
    tdee -= 200;
  }

  return Math.round(Math.max(1200, Math.min(4500, tdee)) / 50) * 50;
}

const OBJECTIVE_OPTIONS = [
  { value: 'Emagrecimento', label: 'Emagrecimento / Perda de Gordura' },
  { value: 'Hipertrofia', label: 'Ganho de Massa Muscular (Hipertrofia)' },
  { value: 'Definição', label: 'Definição Corporal / Recomposição' },
  { value: 'Saúde e Longevidade', label: 'Saúde Geral & Longevidade' },
  { value: 'Desempenho Esportivo', label: 'Performance Esportiva' },
  { value: 'Controle Glicêmico / Metabólico', label: 'Controle de Glicemia e Colesterol' },
];

const ACTIVITY_OPTIONS = [
  { value: 'Sedentário (Nenhum ou muito pouco)', label: 'Sedentário (Nenhum ou muito pouco)' },
  { value: 'Leve (1 a 2 vezes por semana)', label: 'Leve (1 a 2 vezes por semana)' },
  { value: 'Moderado (3 a 4 vezes por semana)', label: 'Moderado (3 a 4 vezes por semana)' },
  { value: 'Intenso (5 a 7 vezes por semana)', label: 'Intenso (5 a 7 vezes por semana)' },
];

/** Retrato do que foi preenchido (as calorias automáticas não contam como edição). */
function formSnapshot(data: PatientFormData): string {
  return JSON.stringify({ ...data, calorias: '', fotos: (data.fotos || []).map((p) => [p.id, p.label]) });
}

export const ClinicalFormView: React.FC<ClinicalFormViewProps> = ({
  existingReports,
  initialPatientCode,
  canFillTestData = false,
  onPlanGenerated,
  onBack,
}) => {
  const [formData, setFormData] = useState<PatientFormData>({
    nome: '',
    idade: '',
    sexo: '',
    telefone: '',
    email: '',
    senha: '',
    peso: '',
    altura: '',
    // Circunferências Corporais Bilaterais
    braco: '',
    bracoDireitoRelaxado: '',
    bracoEsquerdoRelaxado: '',
    bracoDireitoContraido: '',
    bracoEsquerdoContraido: '',
    ombros: '',
    peito: '',
    peitoral: '',
    cintura: '',
    abdomen: '',
    quadril: '',
    coxa: '',
    coxaDireita: '',
    coxaEsquerda: '',
    panturrilha: '',
    panturrilhaDireita: '',
    panturrilhaEsquerda: '',
    // 9 Pregas Cutâneas (mm)
    dobraTriceps: '',
    dobraSubescapular: '',
    dobraAxilarMedia: '',
    dobraPeitoral: '',
    dobraSuprailiaca: '',
    dobraAbdominal: '',
    dobraCoxa: '',
    dobraPanturrilha: '',
    dobraBiceps: '',
    // Composição Corporal
    densidadeCorporal: '',
    percentualGordura: '',
    classificacaoGordura: '',
    // Galeria de Fotos
    fotos: [],
    // Campos Clínicos
    objetivo: 'Emagrecimento',
    restricoes: '',
    sintomas: '',
    agua: '2.0',
    exercicio: 'Sedentário (Nenhum ou muito pouco)',
    observacoes: '',
    instrucoesIA: '',
    patientCode: '',
    tipoDieta: 'Padrão (IA Livre)',
    calorias: '1800',
  });

  const [calorieMode, setCalorieMode] = useState<'ai' | 'preset' | 'custom'>('ai');
  const [customCalorie, setCustomCalorie] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Dynamic AI Calorie Estimation
  const calculatedAiCalories = useMemo(() => {
    return estimateCalorieNeeds(
      formData.peso,
      formData.altura,
      formData.idade,
      formData.sexo,
      formData.exercicio,
      formData.objetivo
    );
  }, [formData.peso, formData.altura, formData.idade, formData.sexo, formData.exercicio, formData.objetivo]);

  // Keep formData.calorias in sync when in 'ai' mode
  useEffect(() => {
    if (calorieMode === 'ai') {
      setFormData((prev) => ({
        ...prev,
        calorias: calculatedAiCalories ? String(calculatedAiCalories) : '',
      }));
    }
  }, [calorieMode, calculatedAiCalories]);

  // Dynamic Hydration Goal (40 ml/kg)
  const recommendedWaterMl = useMemo(() => {
    const peso = parseNum(formData.peso);
    if (!peso || peso <= 0) return null;
    return Math.round(peso * 40);
  }, [formData.peso]);

  // 9 Skinfold Protocol & Siri Equation for % Body Fat
  const skinfoldMetrics = useMemo(() => calculateSkinfolds(formData), [
    formData.dobraTriceps,
    formData.dobraSubescapular,
    formData.dobraAxilarMedia,
    formData.dobraPeitoral,
    formData.dobraSuprailiaca,
    formData.dobraAbdominal,
    formData.dobraCoxa,
    formData.dobraPanturrilha,
    formData.dobraBiceps,
    formData.idade,
    formData.sexo,
  ]);

  // Client-side Canvas Image Compression
  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    Array.from(files).forEach((file: File) => {
      const reader = new FileReader();
      reader.onload = (event) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const MAX_SIZE = 800;
          let width = img.width;
          let height = img.height;

          if (width > height) {
            if (width > MAX_SIZE) {
              height = Math.round((height * MAX_SIZE) / width);
              width = MAX_SIZE;
            }
          } else {
            if (height > MAX_SIZE) {
              width = Math.round((width * MAX_SIZE) / height);
              height = MAX_SIZE;
            }
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, width, height);
            const compressed = canvas.toDataURL('image/jpeg', 0.75);
            const newPhoto: PatientPhoto = {
              id: 'photo_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
              label: 'Frente',
              dataUrl: compressed,
              date: new Date().toISOString(),
            };
            setFormData((prev) => ({
              ...prev,
              fotos: [...(prev.fotos || []), newPhoto],
            }));
          }
        };
        img.src = event.target?.result as string;
      };
      reader.readAsDataURL(file);
    });

    if (e.target) e.target.value = '';
  };

  const handleRemovePhoto = (photoId: string) => {
    setFormData((prev) => ({
      ...prev,
      fotos: (prev.fotos || []).filter((p) => p.id !== photoId),
    }));
  };

  const handleChangePhotoLabel = (photoId: string, newLabel: string) => {
    setFormData((prev) => ({
      ...prev,
      fotos: (prev.fotos || []).map((p) => (p.id === photoId ? { ...p, label: newLabel } : p)),
    }));
  };

  // Dados fictícios e aleatórios para testes
  // Último código sugerido a partir do nome (enquanto o profissional não digitar outro)
  const autoCodeRef = useRef('');
  const testNameRef = useRef<string | null>(null);
  const [confirmTestData, setConfirmTestData] = useState(false);
  // Pede confirmação antes de trocar algo digitado à mão (ou um retorno de paciente real).
  const handleTestDataClick = () => {
    const isTest = testNameRef.current !== null && formData.nome === testNameRef.current;
    const hasContent = [formData.nome, formData.idade, formData.peso, formData.altura, formData.telefone, formData.restricoes, formData.sintomas].some(
      (v) => v?.trim()
    ) || (formData.fotos || []).length > 0;
    if (hasContent && !isTest) setConfirmTestData(true);
    else handleFillTestData();
  };

  const handleFillTestData = () => {
    const pick = <T,>(list: T[]): T => list[Math.floor(Math.random() * list.length)];
    const FEMALE_NAMES = ['Mariana', 'Beatriz', 'Camila', 'Helena', 'Fernanda', 'Larissa', 'Gabriela', 'Rafaela', 'Amanda', 'Letícia'];
    const MALE_NAMES = ['Lucas', 'Eduardo', 'Rodrigo', 'Rafael', 'Matheus', 'Thiago', 'Felipe', 'Daniel', 'Bruno', 'Leonardo'];
    const SURNAMES = ['Duarte', 'Albuquerque', 'Ferreira', 'Moraes', 'Ribeiro', 'Azevedo', 'Barbosa', 'Mendes', 'Prado', 'Neves'];

    const COMPLAINTS = [
      'Inchaço abdominal no fim do dia, sono agitado e vontade de doce pós-almoço.',
      'Dificuldade para ganho de massa muscular em membros inferiores e fadiga matinal.',
      'Episódios de compulsão alimentar noturna, refluxo e sensação constante de estufamento.',
      'Metabolismo lento percebido pós-30 anos, retenção hídrica pré-menstrual e ansiedade.',
      'Baixo rendimento nos treinos de crossfit, recuperação muscular lenta e câimbras.',
      'Constipação intestinal crônica, baixa ingestão hídrica espontânea e estresse rotineiro.',
    ];

    const RESTRICTIONS = [
      'Sem restrições severas; evitar excesso de glúten e laticínios à noite.',
      'Intolerância leve a lactose (desconforto com leite puro) e sensibilidade a pimenta.',
      'Sem restrições alimentares declaradas. Preferência por comida de verdade e preparos simples.',
      'Sensibilidade a cafeína após as 15h. Evitar frituras por refluxo.',
      'Alergia a frutos do mar e amendoim. Não consome carne de porco.',
    ];

    const INSTRUCTIONS = [
      'Priorizar adesão, fracionamento adequado e densidade nutricional.',
      'Preparos rápidos, de até 20 minutos, e marmitas para o almoço no trabalho.',
      'Incluir fontes vegetais de ferro e uma ceia leve antes de dormir.',
      'Usar alimentos regionais e de baixo custo, com opções de substituição.',
      'Distribuir proteína em todas as refeições e reforçar o pré-treino.',
    ];

    const isFemale = Math.random() > 0.45;
    // O sobrenome "Teste" deixa claro na lista que o paciente é fictício.
    const firstName = pick(isFemale ? FEMALE_NAMES : MALE_NAMES);
    const name = `${firstName} ${pick(SURNAMES)} Teste`;
    const sex = isFemale ? 'F' : 'M';
    const age = String(Math.floor(20 + Math.random() * 52));

    // Height & Weight
    const heightNum = isFemale
      ? Math.floor(155 + Math.random() * 19)
      : Math.floor(168 + Math.random() * 23);
    const targetBmi = 20.5 + Math.random() * 7.5;
    const weightNum = (targetBmi * Math.pow(heightNum / 100, 2)).toFixed(1);

    // Circumferences
    const armRelaxed = isFemale
      ? (25 + Math.random() * 6).toFixed(1)
      : (31 + Math.random() * 8).toFixed(1);
    const armDiff = (0.2 + Math.random() * 0.4).toFixed(1);
    const armContractedDiff = (2.8 + Math.random() * 1.5).toFixed(1);

    const shoulders = isFemale
      ? (94 + Math.random() * 12).toFixed(1)
      : (108 + Math.random() * 16).toFixed(1);
    const chest = isFemale
      ? (86 + Math.random() * 12).toFixed(1)
      : (96 + Math.random() * 16).toFixed(1);
    const waist = isFemale
      ? (66 + Math.random() * 14).toFixed(1)
      : (78 + Math.random() * 16).toFixed(1);
    const abdomen = (parseFloat(waist) + 4 + Math.random() * 6).toFixed(1);
    const hips = isFemale
      ? (95 + Math.random() * 16).toFixed(1)
      : (92 + Math.random() * 12).toFixed(1);
    const thigh = isFemale
      ? (54 + Math.random() * 10).toFixed(1)
      : (52 + Math.random() * 12).toFixed(1);
    const calf = (33 + Math.random() * 7).toFixed(1);

    // 9 Skinfolds (mm)
    const dTriceps = isFemale
      ? (14 + Math.random() * 12).toFixed(1)
      : (8 + Math.random() * 9).toFixed(1);
    const dSubescapular = (10 + Math.random() * 10).toFixed(1);
    const dAxilarMedia = (9 + Math.random() * 8).toFixed(1);
    const dPeitoral = isFemale
      ? (8 + Math.random() * 6).toFixed(1)
      : (7 + Math.random() * 10).toFixed(1);
    const dSuprailiaca = (11 + Math.random() * 12).toFixed(1);
    const dAbdominal = (14 + Math.random() * 14).toFixed(1);
    const dCoxa = isFemale
      ? (18 + Math.random() * 12).toFixed(1)
      : (10 + Math.random() * 10).toFixed(1);
    const dPanturrilha = (9 + Math.random() * 8).toFixed(1);
    const dBiceps = (5 + Math.random() * 7).toFixed(1);

    const mockCode = generatePatientCode(name, existingReports.map((r) => r.patientCode));
    autoCodeRef.current = mockCode;
    const mockPass = 'Nutri' + Math.floor(100 + Math.random() * 900) + '@';

    const obj = pick(OBJECTIVE_OPTIONS).value;
    const diet = pick(DIET_STRATEGIES.filter((d) => isFemale || !d.includes('Endometriose')));
    const exer = pick(ACTIVITY_OPTIONS).value;
    const comp = pick(COMPLAINTS);
    const restr = pick(RESTRICTIONS);
    const water = (1.8 + Math.random() * 1.5).toFixed(1);

    const mockData: PatientFormData = {
      nome: name,
      idade: age,
      sexo: sex,
      telefone: `(00) 90000-${Math.floor(1000 + Math.random() * 9000)}`, // DDD 00 não existe
      email: `${firstName.toLowerCase().normalize('NFD').replace(/[^a-z]/g, '')}.teste@example.com`,
      senha: mockPass,
      peso: weightNum,
      altura: String(heightNum),
      // Bilateral
      braco: armRelaxed,
      bracoDireitoRelaxado: armRelaxed,
      bracoEsquerdoRelaxado: (parseFloat(armRelaxed) + parseFloat(armDiff)).toFixed(1),
      bracoDireitoContraido: (parseFloat(armRelaxed) + parseFloat(armContractedDiff)).toFixed(1),
      bracoEsquerdoContraido: (parseFloat(armRelaxed) + parseFloat(armContractedDiff) + 0.2).toFixed(1),
      ombros: shoulders,
      peito: chest,
      peitoral: chest,
      cintura: waist,
      abdomen: abdomen,
      quadril: hips,
      coxa: thigh,
      coxaDireita: thigh,
      coxaEsquerda: (parseFloat(thigh) + 0.3).toFixed(1),
      panturrilha: calf,
      panturrilhaDireita: calf,
      panturrilhaEsquerda: calf,
      // 9 Dobras
      dobraTriceps: dTriceps,
      dobraSubescapular: dSubescapular,
      dobraAxilarMedia: dAxilarMedia,
      dobraPeitoral: dPeitoral,
      dobraSuprailiaca: dSuprailiaca,
      dobraAbdominal: dAbdominal,
      dobraCoxa: dCoxa,
      dobraPanturrilha: dPanturrilha,
      dobraBiceps: dBiceps,
      // Campos clínicos
      objetivo: obj,
      restricoes: restr,
      sintomas: comp,
      agua: water,
      exercicio: exer,
      observacoes: `Paciente busca acompanhamento nutricional com foco em ${obj.toLowerCase()}.`,
      instrucoesIA: pick(INSTRUCTIONS),
      patientCode: mockCode,
      tipoDieta: diet,
      calorias: '1800',
      fotos: createTestPhotos(isFemale),
    };

    setFormData(mockData);
    setCalorieMode('ai');
    setErrorMessage(null);
    setShowPassword(true);
    testNameRef.current = name;
  };

  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Código que o profissional escolheu de propósito (retorno, "Vincular" ou confirmação)
  const [linkedCode, setLinkedCode] = useState('');
  const [codeOwnerToConfirm, setCodeOwnerToConfirm] = useState<{ code: string; name: string } | null>(null);
  const allPatients = usePatients();
  const prefilledCodeRef = useRef<string | null>(null);
  const [savedSnapshot, setSavedSnapshot] = useState(() => formSnapshot(formData));

  // If initialPatientCode was passed, pre-fill with latest report
  useEffect(() => {
    if (initialPatientCode && prefilledCodeRef.current !== initialPatientCode) {
      const patientReports = existingReports.filter(
        (r) => r.patientCode.toUpperCase() === initialPatientCode.toUpperCase()
      );
      if (patientReports.length > 0) {
        // Só uma vez por paciente: atualizações que chegam depois não podem apagar o que foi digitado
        prefilledCodeRef.current = initialPatientCode;
        const latest = patientReports[0];
        const next = { ...formData, ...carriedFromLastVisit(latest.formData), patientCode: latest.patientCode };
        setFormData(next);
        setLinkedCode(latest.patientCode.toUpperCase());
        setSavedSnapshot(formSnapshot(next));
      }
    }
  }, [initialPatientCode, existingReports]);

  // Última consulta do paciente deste código (mostra o peso anterior no retorno)
  const lastVisit = useMemo(() => {
    const code = (formData.patientCode || '').trim().toUpperCase();
    return code ? existingReports.find((r) => r.patientCode.toUpperCase() === code) || null : null;
  }, [formData.patientCode, existingReports]);

  // Avisa antes de sair com algo preenchido e não salvo
  useUnsavedChanges(formSnapshot(formData) !== savedSnapshot);

  // Return patient detector: check if name matches any existing patient
  const matchingPatient = useMemo(() => {
    if (!formData.nome || formData.nome.trim().length < 3) return null;
    const match = existingReports.find(
      (r) => r.formData.nome.trim().toLowerCase() === formData.nome.trim().toLowerCase()
    );
    return match || null;
  }, [formData.nome, existingReports]);

  const handleApplyExistingPatient = (existing: ReportRecord) => {
    setLinkedCode(existing.patientCode.toUpperCase());
    setFormData((prev) => ({
      ...mergeWithTyped(prev, existing.formData),
      patientCode: existing.patientCode,
      senha: '', // paciente já cadastrado: em branco mantém a senha atual
    }));
  };

  // Live IMC calculation
  const imcResult = useMemo(() => {
    return calculateIMC(formData.peso, formData.altura);
  }, [formData.peso, formData.altura]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    if (name === 'nome') {
      // O código acompanha o nome, a menos que já tenha sido escolhido à mão ou seja de um retorno
      const previous = autoCodeRef.current;
      const suggestion = generatePatientCode(value, existingReports.map((r) => r.patientCode));
      const follow = !formData.patientCode || formData.patientCode === previous;
      if (follow) autoCodeRef.current = suggestion;
      setFormData((prev) => ({ ...prev, nome: value, ...(follow ? { patientCode: suggestion } : {}) }));
      return;
    }
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitForm();
  };

  /** confirmedCode = código de outro cadastro que o profissional confirmou usar. */
  const submitForm = async (confirmedCode?: string) => {
    if (!formData.nome.trim()) {
      setErrorMessage('Por favor, informe o nome do paciente.');
      return;
    }
    if (formData.sexo !== 'M' && formData.sexo !== 'F') {
      setErrorMessage('Selecione o sexo biológico do paciente.');
      return;
    }
    if (!(parseNum(formData.idade) > 0)) {
      setErrorMessage('Informe a idade do paciente.');
      return;
    }
    if (!(parseNum(formData.peso) > 0) || !(parseHeightCm(formData.altura) > 0)) {
      setErrorMessage('Peso e altura são obrigatórios para o cálculo nutricional.');
      return;
    }
    if (!formData.patientCode?.trim()) {
      setErrorMessage('Por favor, defina o Código Localizador do Paciente.');
      return;
    }
    const typedCode = formData.patientCode.trim().toUpperCase();
    if (!isValidPatientCode(typedCode)) {
      setErrorMessage('O código do paciente deve ter de 3 a 20 letras ou números (sem espaços).');
      return;
    }
    const isExistingPatient = existingReports.some((r) => r.patientCode.toUpperCase() === typedCode);
    // Código já usado por um paciente seu e que não foi escolhido de propósito: pergunta antes,
    // para a consulta (e a senha) não ir parar no prontuário de outra pessoa.
    if (typedCode !== linkedCode && typedCode !== confirmedCode) {
      const isSuggestion = typedCode === autoCodeRef.current; // nesse caso o servidor já troca se estiver em uso
      const ownerName = lastVisit?.formData.nome ?? (isSuggestion ? undefined : allPatients.find((p) => p.code.toUpperCase() === typedCode)?.nome);
      if (ownerName !== undefined) {
        setErrorMessage(null);
        setCodeOwnerToConfirm({ code: typedCode, name: ownerName || 'outro paciente' });
        return;
      }
    }
    const newPassword = (formData.senha || '').trim();
    if (!isExistingPatient && !newPassword) {
      setErrorMessage('Por favor, defina a Senha de Acesso do Paciente para o portal.');
      return;
    }
    if (newPassword && newPassword.length < MIN_PASSWORD_LENGTH) {
      setErrorMessage(`A senha do paciente precisa ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`);
      return;
    }

    setLoading(true);
    setErrorMessage(null);

    // Assign or preserve patient code
    let pCode = typedCode;

    const clinicalData: PatientFormData = {
      ...formData,
      senha: undefined, // a senha vai só para o servidor de login, nunca para o prontuário
      densidadeCorporal: skinfoldMetrics.dc || '',
      percentualGordura: skinfoldMetrics.gc || '',
      classificacaoGordura: skinfoldMetrics.classificacao || '',
    };

    try {
      setLoadingStep('A IA está montando o plano alimentar...');
      // O plano e o acesso do paciente são feitos ao mesmo tempo, para não somar as esperas
      const createAccess = async () => {
        if (!newPassword) return;
        const isSuggestion = !isExistingPatient && typedCode === autoCodeRef.current;
        const access = await setPatientAccess(typedCode, newPassword, isSuggestion);
        if (access.code && access.code !== typedCode) {
          pCode = access.code;
          setFormData((p) => ({ ...p, patientCode: access.code! }));
        }
        // Já foi criado: se a IA falhar e o profissional tentar de novo, mantém este mesmo código
        autoCodeRef.current = '';
        setLinkedCode(pCode);
        rememberPatientPassword(pCode, newPassword);
      };
      const [plan] = await Promise.all([requestMealPlanAI(clinicalData), createAccess()]);
      const { fallback: _fallback, ...aiResponse } = plan;
      const payload: PatientFormData = { ...clinicalData, patientCode: pCode };

      setLoadingStep('Salvando a consulta...');

      const newReport: ReportRecord = {
        // ID único na plataforma inteira (vários profissionais gravam na mesma tabela)
        id: `rep_${Date.now()}_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`,
        date: new Date().toISOString(),
        patientCode: pCode,
        formData: payload,
        aiData: aiResponse,
        aiMealPlan: aiResponse.mealPlan,
        fichaNumber: existingReports.filter((r) => r.patientCode === pCode).length + 1,
      };

      await dataStore.saveReport(newReport);
      setLoading(false);
      onPlanGenerated(newReport);
    } catch (err: any) {
      console.error('Erro na criação da ficha:', err);
      setLoading(false);
      setErrorMessage(err?.message || 'Falha ao processar com a IA. Verifique sua conexão e tente novamente.');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-3 sm:pt-5 pb-6 space-y-3">
      {/* Top Header Card - Standardized Design System */}
      <div className="pb-2 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 sm:gap-3">
          <div className="hidden">
            <ClipboardEdit className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div>
            <h1 className="font-display text-[22px] leading-tight text-ink sm:text-[26px]">Nova consulta</h1>
            <p className="mt-0.5 text-[13.5px] text-slate-500">
              Anamnese, avaliação antropométrica e plano alimentar
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Botão de dados fictícios: só aparece para o administrador */}
          {canFillTestData && (
          <button
            type="button"
            onClick={handleTestDataClick}
            className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200/80 font-bold text-xs shadow-2xs transition active:scale-95 cursor-pointer group"
            title="Preencher todos os campos com dados fictícios"
          >
            <Dice5 className="w-4 h-4 text-amber-600 group-hover:rotate-12 transition-transform" />
            <span className="whitespace-nowrap">Dados fictícios</span>
          </button>
          )}
        </div>
      </div>

      <ConfirmModal
        isOpen={confirmTestData}
        title="Trocar pelos dados fictícios?"
        message="O que já está preenchido nesta consulta será substituído. Isso não altera nada que já foi salvo."
        confirmText="Trocar"
        isDestructive={false}
        icon="warning"
        onConfirm={() => {
          handleFillTestData();
          setConfirmTestData(false);
        }}
        onClose={() => setConfirmTestData(false)}
      />

      {/* Existing Patient Matched Banner */}
      {matchingPatient && matchingPatient.patientCode !== formData.patientCode && (
        <div className="p-3.5 rounded-2xl bg-sky-50 border border-sky-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 animate-in fade-in">
          <div className="flex items-center gap-3">
            <div className="h-8 max-w-[45%] truncate px-2.5 leading-8 sm:max-w-none rounded-xl bg-sky-200 text-sky-800 flex items-center justify-center font-semibold text-xs shrink-0">
              {matchingPatient.patientCode}
            </div>
            <div>
              <h4 className="text-xs font-bold text-sky-900">
                Paciente já cadastrado: {matchingPatient.formData.nome}
              </h4>
              <p className="text-[12px] text-sky-700">
                Deseja vincular ao código existente para manter a evolução temporal?
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleApplyExistingPatient(matchingPatient)}
            className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs shadow-2xs transition active:scale-95 cursor-pointer shrink-0"
          >
            Vincular ({matchingPatient.patientCode})
          </button>
        </div>
      )}

      <ConfirmModal
        isOpen={!!codeOwnerToConfirm}
        title={`Este código já é de ${codeOwnerToConfirm?.name}`}
        message={`Se continuar, esta consulta entra no prontuário de ${codeOwnerToConfirm?.name} (${codeOwnerToConfirm?.code})${
          formData.senha?.trim() ? ', e a senha de acesso dessa pessoa será trocada' : ''
        }. Se for outro paciente, volte e mude o código.`}
        confirmText="É a mesma pessoa"
        cancelText="Voltar e mudar"
        isDestructive={false}
        icon="warning"
        onConfirm={() => {
          const code = codeOwnerToConfirm?.code;
          setCodeOwnerToConfirm(null);
          if (!code) return;
          setLinkedCode(code);
          void submitForm(code);
        }}
        onClose={() => setCodeOwnerToConfirm(null)}
      />

      {/* Código digitado que já pertence a outro cadastro */}
      {lastVisit && !loading && lastVisit.patientCode.toUpperCase() !== linkedCode && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-[13px] leading-relaxed text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <p>
            O código <b>{lastVisit.patientCode}</b> já é de <b>{lastVisit.formData.nome}</b>. Se for outra pessoa, use um código diferente.
          </p>
        </div>
      )}

      {/* Retorno: medidas do dia começam em branco */}
      {lastVisit && lastVisit.patientCode.toUpperCase() === linkedCode && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-sky-200 bg-sky-50 p-3.5 text-[13px] leading-relaxed text-sky-900">
          <Scale className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
          <p>
            <b>Consulta de retorno.</b> Cadastro e restrições vieram da consulta de{' '}
            {new Date(lastVisit.date).toLocaleDateString('pt-BR')}. Preencha o peso e as medidas de hoje; o que ficar em
            branco não é copiado da consulta anterior.
          </p>
        </div>
      )}

      {/* Main Anamnese Form */}
      <form onSubmit={handleSubmit} noValidate className="space-y-3">
        {/* Section 1: Identificação & Credenciais */}
        <div className="bg-white/95 backdrop-blur-md rounded-2xl p-3.5 sm:p-4 border border-slate-200/80 shadow-sm space-y-3">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <User className="w-4 h-4 text-emerald-600" />
            <h2 className="text-sm font-semibold text-slate-800 uppercase tracking-wider">
              1. Identificação & Acesso do Paciente
            </h2>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div className="col-span-2">
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Nome Completo do Paciente <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                name="nome"
                required
                value={formData.nome}
                onChange={handleChange}
                placeholder="Ex: Carlos Mendes"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none transition"
              />
            </div>

            <div className="col-span-2 sm:col-span-1">
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Sexo Biológico <span className="text-rose-500">*</span>
              </label>
              <div className="grid grid-cols-2 gap-1.5 h-[38px]">
                <button
                  type="button"
                  onClick={() => setFormData((p) => ({ ...p, sexo: 'F' }))}
                  className={`rounded-xl border font-bold text-xs flex items-center justify-center transition cursor-pointer ${
                    formData.sexo === 'F'
                      ? 'bg-rose-50 border-rose-300 text-rose-700 shadow-2xs font-semibold'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  Feminino (F)
                </button>
                <button
                  type="button"
                  onClick={() => setFormData((p) => ({ ...p, sexo: 'M' }))}
                  className={`rounded-xl border font-bold text-xs flex items-center justify-center transition cursor-pointer ${
                    formData.sexo === 'M'
                      ? 'bg-sky-50 border-sky-300 text-sky-700 shadow-2xs font-semibold'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  Masculino (M)
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Idade <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                name="idade"
                value={formData.idade}
                onChange={handleChange}
                placeholder="Ex: 34"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none transition"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Código <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                name="patientCode"
                required
                value={formData.patientCode}
                onChange={(e) => setFormData((p) => ({ ...p, patientCode: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') }))}
                placeholder="Criado pelo nome"
                maxLength={20}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold uppercase tracking-wider text-slate-800 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none transition"
              />
            </div>

            <div className="col-span-2 sm:col-span-1">
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Senha de Acesso do Paciente{' '}
                {existingReports.some((r) => r.patientCode.toUpperCase() === (formData.patientCode || '').toUpperCase()) ? (
                  <span className="text-slate-400 normal-case font-medium">(em branco = manter a atual)</span>
                ) : (
                  <span className="text-rose-500">*</span>
                )}
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  name="senha"
                  autoComplete="new-password"
                  value={formData.senha || ''}
                  onChange={handleChange}
                  placeholder={`Mínimo de ${MIN_PASSWORD_LENGTH} caracteres`}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none transition pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-0 top-1/2 -translate-y-1/2 p-3 text-slate-400 hover:text-slate-600 transition cursor-pointer"
                  title={showPassword ? 'Ocultar senha' : 'Ver senha'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="col-span-2">
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Telefone / WhatsApp
              </label>
              <input
                type="text"
                name="telefone"
                value={formData.telefone}
                onChange={handleChange}
                placeholder="(11) 98765-4321"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-800 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none transition"
              />
            </div>
          </div>
        </div>

        {/* Section 2: Antropometria & Circunferências Corporais Bilaterais */}
        <div className="bg-white/95 backdrop-blur-md rounded-2xl p-3.5 sm:p-4 border border-slate-200/80 shadow-sm space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Scale className="w-4 h-4 text-emerald-600" />
              <h2 className="text-sm font-semibold text-slate-800 uppercase tracking-wider">
                2. Antropometria & Circunferências Bilaterais
              </h2>
            </div>
            <span className="hidden sm:inline-block text-[11px] font-bold text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full">
              Medidas em Centímetros (cm)
            </span>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Peso Atual (kg) <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  type="text"
                  inputMode="decimal"
                  step="0.1"
                  name="peso"
                  required
                  value={formData.peso}
                  onChange={handleChange}
                  placeholder={lastVisit?.formData.peso ? `Anterior: ${lastVisit.formData.peso}` : 'Ex: 82.5'}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-800 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none transition pr-9"
                />
                <span className="absolute right-3 top-[9px] text-xs text-slate-400 font-bold">kg</span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Altura (cm) <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  type="text"
                  inputMode="decimal"
                  name="altura"
                  required
                  value={formData.altura}
                  onChange={handleChange}
                  placeholder="Ex: 175"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-800 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none transition pr-9"
                />
                <span className="absolute right-3 top-[9px] text-xs text-slate-400 font-bold">cm</span>
              </div>
              {heightLooksLikeMeters(formData.altura) && (
                <p className="text-[12px] text-amber-700 font-semibold mt-1">
                  Parece que a altura está em metros. Vamos considerar {Math.round(parseHeightCm(formData.altura))} cm.
                </p>
              )}
            </div>

            {/* Live IMC Widget */}
            <div className="col-span-2 lg:col-span-1 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200/80 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-white shadow-2xs flex items-center justify-center text-emerald-700 font-semibold text-xs">
                  IMC
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-700">
                    IMC: <span className="text-sm font-semibold text-slate-900">{imcResult.value}</span>
                  </div>
                  <span className={`text-[12px] font-semibold ${imcResult.colorClass}`}>
                    {imcResult.classification}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Sub-bloco 1: Braços Bilaterais */}
          <div className="p-2.5 rounded-xl bg-slate-50/70 border border-slate-200/70 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                Membros Superiores: Braços (cm)
              </span>
              <span className="text-[11px] text-slate-400 font-medium">Relaxado vs. Contraído</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div>
                <span className="text-[11px] font-bold text-slate-600 block mb-1">Braço Direito (Relaxado)</span>
                <input
                  type="text"
                  inputMode="decimal"
                  step="0.1"
                  name="bracoDireitoRelaxado"
                  value={formData.bracoDireitoRelaxado || formData.braco || ''}
                  onChange={(e) => {
                    const v = e.target.value;
                    setFormData((p) => ({ ...p, bracoDireitoRelaxado: v, braco: v }));
                  }}
                  placeholder="Ex: 32.5"
                  className="w-full p-2 bg-white border border-slate-200 rounded-lg text-center font-bold text-slate-800 focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <span className="text-[11px] font-bold text-slate-600 block mb-1">Braço Esquerdo (Relaxado)</span>
                <input
                  type="text"
                  inputMode="decimal"
                  step="0.1"
                  name="bracoEsquerdoRelaxado"
                  value={formData.bracoEsquerdoRelaxado || ''}
                  onChange={handleChange}
                  placeholder="Ex: 32.2"
                  className="w-full p-2 bg-white border border-slate-200 rounded-lg text-center font-bold text-slate-800 focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <span className="text-[11px] font-bold text-slate-600 block mb-1">Braço Direito (Contraído)</span>
                <input
                  type="text"
                  inputMode="decimal"
                  step="0.1"
                  name="bracoDireitoContraido"
                  value={formData.bracoDireitoContraido || ''}
                  onChange={handleChange}
                  placeholder="Ex: 35.8"
                  className="w-full p-2 bg-white border border-slate-200 rounded-lg text-center font-bold text-slate-800 focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <span className="text-[11px] font-bold text-slate-600 block mb-1">Braço Esquerdo (Contraído)</span>
                <input
                  type="text"
                  inputMode="decimal"
                  step="0.1"
                  name="bracoEsquerdoContraido"
                  value={formData.bracoEsquerdoContraido || ''}
                  onChange={handleChange}
                  placeholder="Ex: 35.5"
                  className="w-full p-2 bg-white border border-slate-200 rounded-lg text-center font-bold text-slate-800 focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Sub-bloco 2: Tronco */}
          <div className="p-2.5 rounded-xl bg-slate-50/70 border border-slate-200/70 space-y-1.5">
            <span className="text-xs font-semibold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-teal-500" />
              Tronco & Perímetros Centrais (cm)
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
              <div>
                <span className="text-[11px] font-bold text-slate-600 block mb-1">Ombros</span>
                <input
                  type="text"
                  inputMode="decimal"
                  step="0.1"
                  name="ombros"
                  value={formData.ombros || ''}
                  onChange={handleChange}
                  placeholder="Ex: 112"
                  className="w-full p-2 bg-white border border-slate-200 rounded-lg text-center font-bold text-slate-800 focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <span className="text-[11px] font-bold text-slate-600 block mb-1">Peitoral / Tórax</span>
                <input
                  type="text"
                  inputMode="decimal"
                  step="0.1"
                  name="peitoral"
                  value={formData.peitoral || formData.peito || ''}
                  onChange={(e) => {
                    const v = e.target.value;
                    setFormData((p) => ({ ...p, peitoral: v, peito: v }));
                  }}
                  placeholder="Ex: 98"
                  className="w-full p-2 bg-white border border-slate-200 rounded-lg text-center font-bold text-slate-800 focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <span className="text-[11px] font-bold text-slate-600 block mb-1">Cintura</span>
                <input
                  type="text"
                  inputMode="decimal"
                  step="0.1"
                  name="cintura"
                  value={formData.cintura}
                  onChange={handleChange}
                  placeholder="Ex: 78"
                  className="w-full p-2 bg-white border border-slate-200 rounded-lg text-center font-bold text-slate-800 focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <span className="text-[11px] font-bold text-slate-600 block mb-1">Abdômen</span>
                <input
                  type="text"
                  inputMode="decimal"
                  step="0.1"
                  name="abdomen"
                  value={formData.abdomen}
                  onChange={handleChange}
                  placeholder="Ex: 85"
                  className="w-full p-2 bg-white border border-slate-200 rounded-lg text-center font-bold text-slate-800 focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <span className="text-[11px] font-bold text-slate-600 block mb-1">Quadril</span>
                <input
                  type="text"
                  inputMode="decimal"
                  step="0.1"
                  name="quadril"
                  value={formData.quadril}
                  onChange={handleChange}
                  placeholder="Ex: 102"
                  className="w-full p-2 bg-white border border-slate-200 rounded-lg text-center font-bold text-slate-800 focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Sub-bloco 3: Membros Inferiores Bilaterais */}
          <div className="p-2.5 rounded-xl bg-slate-50/70 border border-slate-200/70 space-y-1.5">
            <span className="text-xs font-semibold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-sky-500" />
              Membros Inferiores Bilaterais (cm)
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div>
                <span className="text-[11px] font-bold text-slate-600 block mb-1">Coxa Direita</span>
                <input
                  type="text"
                  inputMode="decimal"
                  step="0.1"
                  name="coxaDireita"
                  value={formData.coxaDireita || formData.coxa || ''}
                  onChange={(e) => {
                    const v = e.target.value;
                    setFormData((p) => ({ ...p, coxaDireita: v, coxa: v }));
                  }}
                  placeholder="Ex: 56.5"
                  className="w-full p-2 bg-white border border-slate-200 rounded-lg text-center font-bold text-slate-800 focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <span className="text-[11px] font-bold text-slate-600 block mb-1">Coxa Esquerda</span>
                <input
                  type="text"
                  inputMode="decimal"
                  step="0.1"
                  name="coxaEsquerda"
                  value={formData.coxaEsquerda || ''}
                  onChange={handleChange}
                  placeholder="Ex: 56.2"
                  className="w-full p-2 bg-white border border-slate-200 rounded-lg text-center font-bold text-slate-800 focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <span className="text-[11px] font-bold text-slate-600 block mb-1">Panturrilha Direita</span>
                <input
                  type="text"
                  inputMode="decimal"
                  step="0.1"
                  name="panturrilhaDireita"
                  value={formData.panturrilhaDireita || formData.panturrilha || ''}
                  onChange={(e) => {
                    const v = e.target.value;
                    setFormData((p) => ({ ...p, panturrilhaDireita: v, panturrilha: v }));
                  }}
                  placeholder="Ex: 37"
                  className="w-full p-2 bg-white border border-slate-200 rounded-lg text-center font-bold text-slate-800 focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <span className="text-[11px] font-bold text-slate-600 block mb-1">Panturrilha Esquerda</span>
                <input
                  type="text"
                  inputMode="decimal"
                  step="0.1"
                  name="panturrilhaEsquerda"
                  value={formData.panturrilhaEsquerda || ''}
                  onChange={handleChange}
                  placeholder="Ex: 37"
                  className="w-full p-2 bg-white border border-slate-200 rounded-lg text-center font-bold text-slate-800 focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Section 3: Protocolo de Pregas Cutâneas & Composição Corporal (9 Dobras em mm) */}
        <div className="bg-white/95 backdrop-blur-md rounded-2xl p-3.5 sm:p-4 border border-slate-200/80 shadow-sm space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Percent className="w-4 h-4 text-emerald-600" />
              <h2 className="text-sm font-semibold text-slate-800 uppercase tracking-wider">
                3. Pregas Cutâneas (Protocolo de 9 Dobras em mm)
              </h2>
            </div>
          </div>

          {/* 9 Dobras Inputs Grid */}
          <div className="grid grid-cols-2 min-[360px]:grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2 text-xs">
            <div>
              <span className="text-[11px] font-bold text-slate-600 block mb-1 truncate" title="Tríceps">
                1. Tríceps
              </span>
              <input
                type="text"
                  inputMode="decimal"
                step="0.1"
                name="dobraTriceps"
                value={formData.dobraTriceps || ''}
                onChange={handleChange}
                placeholder="mm"
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-center font-bold text-slate-800 focus:bg-white focus:ring-1 focus:ring-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <span className="text-[11px] font-bold text-slate-600 block mb-1 truncate" title="Subescapular">
                2. Subescapular
              </span>
              <input
                type="text"
                  inputMode="decimal"
                step="0.1"
                name="dobraSubescapular"
                value={formData.dobraSubescapular || ''}
                onChange={handleChange}
                placeholder="mm"
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-center font-bold text-slate-800 focus:bg-white focus:ring-1 focus:ring-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <span className="text-[11px] font-bold text-slate-600 block mb-1 truncate" title="Axilar Média">
                3. Axilar Média
              </span>
              <input
                type="text"
                  inputMode="decimal"
                step="0.1"
                name="dobraAxilarMedia"
                value={formData.dobraAxilarMedia || ''}
                onChange={handleChange}
                placeholder="mm"
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-center font-bold text-slate-800 focus:bg-white focus:ring-1 focus:ring-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <span className="text-[11px] font-bold text-slate-600 block mb-1 truncate" title="Peitoral">
                4. Peitoral
              </span>
              <input
                type="text"
                  inputMode="decimal"
                step="0.1"
                name="dobraPeitoral"
                value={formData.dobraPeitoral || ''}
                onChange={handleChange}
                placeholder="mm"
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-center font-bold text-slate-800 focus:bg-white focus:ring-1 focus:ring-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <span className="text-[11px] font-bold text-slate-600 block mb-1 truncate" title="Supra-ilíaca">
                5. Supra-ilíaca
              </span>
              <input
                type="text"
                  inputMode="decimal"
                step="0.1"
                name="dobraSuprailiaca"
                value={formData.dobraSuprailiaca || ''}
                onChange={handleChange}
                placeholder="mm"
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-center font-bold text-slate-800 focus:bg-white focus:ring-1 focus:ring-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <span className="text-[11px] font-bold text-slate-600 block mb-1 truncate" title="Abdominal">
                6. Abdominal
              </span>
              <input
                type="text"
                  inputMode="decimal"
                step="0.1"
                name="dobraAbdominal"
                value={formData.dobraAbdominal || ''}
                onChange={handleChange}
                placeholder="mm"
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-center font-bold text-slate-800 focus:bg-white focus:ring-1 focus:ring-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <span className="text-[11px] font-bold text-slate-600 block mb-1 truncate" title="Coxa">
                7. Coxa
              </span>
              <input
                type="text"
                  inputMode="decimal"
                step="0.1"
                name="dobraCoxa"
                value={formData.dobraCoxa || ''}
                onChange={handleChange}
                placeholder="mm"
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-center font-bold text-slate-800 focus:bg-white focus:ring-1 focus:ring-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <span className="text-[11px] font-bold text-slate-600 block mb-1 truncate" title="Panturrilha">
                8. Panturrilha
              </span>
              <input
                type="text"
                  inputMode="decimal"
                step="0.1"
                name="dobraPanturrilha"
                value={formData.dobraPanturrilha || ''}
                onChange={handleChange}
                placeholder="mm"
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-center font-bold text-slate-800 focus:bg-white focus:ring-1 focus:ring-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <span className="text-[11px] font-bold text-slate-600 block mb-1 truncate" title="Bíceps">
                9. Bíceps
              </span>
              <input
                type="text"
                  inputMode="decimal"
                step="0.1"
                name="dobraBiceps"
                value={formData.dobraBiceps || ''}
                onChange={handleChange}
                placeholder="mm"
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-center font-bold text-slate-800 focus:bg-white focus:ring-1 focus:ring-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Real-time Siri & Body Density Highlights Card */}
          <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white font-semibold text-sm flex items-center justify-center shadow-2xs shrink-0">
                %GC
              </div>
              <div>
                <div className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                  Gordura Corporal Estimada
                </div>
                {skinfoldMetrics.gc ? (
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-xl sm:text-2xl font-semibold text-emerald-800">
                      {skinfoldMetrics.gc}%
                    </span>
                    <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border shadow-2xs ${skinfoldMetrics.colorClass}`}>
                      {skinfoldMetrics.classificacao}
                    </span>
                  </div>
                ) : (
                  <span className="text-xs text-slate-400 font-medium">
                    {(formData.sexo !== 'M' && formData.sexo !== 'F') || !(parseNum(formData.idade) > 0)
                      ? 'Informe o sexo e a idade do paciente para calcular o % de gordura'
                      : missingFatFolds(formData) < 7
                      ? `Falta${missingFatFolds(formData) === 1 ? '' : 'm'} ${missingFatFolds(formData)} das 7 primeiras dobras para calcular`
                      : 'Preencha as 7 primeiras dobras para calcular o % de gordura'}
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-3 self-end sm:self-center border-t sm:border-t-0 sm:border-l border-emerald-200/80 pt-2 sm:pt-0 sm:pl-4 text-xs font-mono">
              <div>
                <span className="text-[11px] text-slate-400 block uppercase font-bold">Densidade (DC)</span>
                <span className="font-bold text-slate-700">{skinfoldMetrics.dc ? `${skinfoldMetrics.dc} g/cm³` : '--'}</span>
              </div>
              <div>
                <span className="text-[11px] text-slate-400 block uppercase font-bold">Soma 7 Dobras</span>
                <span className="font-bold text-slate-700">{skinfoldMetrics.soma7} mm</span>
              </div>
              <div>
                <span className="text-[11px] text-slate-400 block uppercase font-bold">Total 9 Dobras</span>
                <span className="font-bold text-slate-700">{skinfoldMetrics.soma9} mm</span>
              </div>
            </div>
          </div>
        </div>

        {/* Section 4: Galeria de Fotos do Paciente (Evolução Visual) */}
        <div className="bg-white/95 backdrop-blur-md rounded-2xl p-3.5 sm:p-4 border border-slate-200/80 shadow-sm space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Camera className="w-4 h-4 text-indigo-600" />
              <h2 className="text-sm font-semibold text-slate-800 uppercase tracking-wider">
                4. Fotos de Acompanhamento & Evolução Visual
              </h2>
            </div>

            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleImageUpload}
                className="hidden"
                id="patient-photo-upload"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold transition active:scale-95 cursor-pointer shadow-2xs"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Anexar Fotos</span>
              </button>
            </div>
          </div>

          {(formData.fotos || []).length === 0 ? (
            <div
              onClick={() => fileInputRef.current?.click()}
              className="py-3 px-4 border border-dashed border-slate-200 hover:border-indigo-300 rounded-2xl text-center cursor-pointer transition bg-slate-50/50 hover:bg-indigo-50/20 group"
            >
              <ImageIcon className="hidden transition-colors" />
              <p className="text-xs font-bold text-slate-600">
                Nenhuma foto anexada para esta consulta
              </p>
              <p className="text-[12px] text-slate-400 mt-0.5">
                Clique para carregar fotos corporais (Frente, Costas, Perfil). Imagens são comprimidas automaticamente no navegador.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
              {(formData.fotos || []).map((photo) => (
                <div
                  key={photo.id}
                  className="relative group rounded-2xl overflow-hidden border border-slate-200 bg-white shadow-2xs flex flex-col"
                >
                  <div className="aspect-3/4 w-full overflow-hidden bg-slate-100 relative">
                    <img
                      src={photo.dataUrl}
                      alt={photo.label}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemovePhoto(photo.id)}
                      className="absolute top-1.5 right-1.5 w-8 h-8 sm:w-6 sm:h-6 rounded-lg bg-rose-600/90 hover:bg-rose-700 text-white flex items-center justify-center transition sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 cursor-pointer shadow-xs"
                      title="Excluir foto"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="p-1.5 bg-white border-t border-slate-100">
                    <CustomSelect
                      value={photo.label}
                      onChange={(label) => handleChangePhotoLabel(photo.id, label)}
                      options={['Frente', 'Costas', 'Perfil Direito', 'Perfil Esquerdo', { value: 'Livre', label: 'Livre / Detalhe' }]}
                      size="sm"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Section 5: Hábitos, Queixas & Estratégia Dietética */}
        <div className="bg-white/95 backdrop-blur-md rounded-2xl p-3.5 sm:p-4 border border-slate-200/80 shadow-sm space-y-3">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <HeartPulse className="w-4 h-4 text-sky-600" />
            <h2 className="text-sm font-semibold text-slate-800 uppercase tracking-wider">
              5. Hábitos, Queixas & Estratégia Nutricional
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <CustomSelect
              label="Objetivo Clínico"
              value={formData.objetivo}
              onChange={(val) => setFormData((p) => ({ ...p, objetivo: val }))}
              options={OBJECTIVE_OPTIONS}
            />

            <CustomSelect
              label="Nível de Atividade Física"
              value={formData.exercicio}
              onChange={(val) => setFormData((p) => ({ ...p, exercicio: val }))}
              options={ACTIVITY_OPTIONS}
            />

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Consumo Médio de Água
              </label>
              <div className="relative">
                <input
                  type="text"
                  name="agua"
                  value={formData.agua}
                  onChange={handleChange}
                  placeholder="Ex: 2.5"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none transition pr-12"
                />
                <span className="absolute right-3 top-[9px] text-xs text-slate-400 font-bold">L/dia</span>
              </div>
              {recommendedWaterMl && recommendedWaterMl > 0 && (
                <div className="mt-1.5 flex items-center gap-1.5 text-[12px] font-bold text-sky-800 bg-sky-50 border border-sky-200/80 px-2.5 py-1 rounded-lg">
                  <Droplets className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                  <span>
                    Recomendado: {recommendedWaterMl.toLocaleString('pt-BR')} ml/dia ({(recommendedWaterMl / 1000).toFixed(1).replace('.', ',')} L)
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <CustomSelect
              label="Estratégia Nutricional"
              value={formData.tipoDieta}
              onChange={(val) => setFormData((p) => ({ ...p, tipoDieta: val }))}
              options={DIET_STRATEGIES}
            />

            {/* 3-Mode Caloric Goal Control (IA, Predefinidas, Digitação Livre) */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                Meta Calórica Estipulada
              </label>

              {/* Mode Selector Tabs */}
              <div className="bg-slate-100/90 p-1 rounded-xl border border-slate-200/80 flex items-center gap-1 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setCalorieMode('ai');
                    setFormData((p) => ({ ...p, calorias: calculatedAiCalories ? String(calculatedAiCalories) : '' }));
                  }}
                  className={`flex-1 py-1.5 px-2 rounded-lg font-bold transition flex items-center justify-center gap-1 cursor-pointer text-[12px] ${
                    calorieMode === 'ai'
                      ? 'bg-white text-emerald-700 shadow-2xs border border-emerald-200/60'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                  title="Cálculo automático baseado no gasto metabólico/antropometria"
                >
                  <Lightbulb className="w-3 h-3 text-emerald-600 shrink-0" />
                  <span>{calculatedAiCalories ? `IA: ${calculatedAiCalories} kcal` : 'IA: preencha sexo, idade, peso e altura'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setCalorieMode('preset');
                    if (!PRESET_CALORIES.includes(formData.calorias)) {
                      setFormData((p) => ({ ...p, calorias: '1800' }));
                    }
                  }}
                  className={`flex-1 py-1.5 px-2 rounded-lg font-bold transition flex items-center justify-center gap-1 cursor-pointer text-[12px] ${
                    calorieMode === 'preset'
                      ? 'bg-white text-emerald-700 shadow-2xs border border-emerald-200/60'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                  title="Opções predefinidas rápidas"
                >
                  <span>Predefinidas</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setCalorieMode('custom');
                    setCustomCalorie(formData.calorias.replace(/\D/g, '') || (calculatedAiCalories ? String(calculatedAiCalories) : ''));
                  }}
                  className={`flex-1 py-1.5 px-2 rounded-lg font-bold transition flex items-center justify-center gap-1 cursor-pointer text-[12px] ${
                    calorieMode === 'custom'
                      ? 'bg-white text-emerald-700 shadow-2xs border border-emerald-200/60'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                  title="Digitação livre personalizada"
                >
                  <span>Digitação Livre</span>
                </button>
              </div>

              {calorieMode === 'preset' && (
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1 pt-0.5">
                  {PRESET_CALORIES.map((cal) => (
                    <button
                      key={cal}
                      type="button"
                      onClick={() => setFormData((p) => ({ ...p, calorias: cal }))}
                      className={`py-1.5 px-1 rounded-lg text-xs font-semibold transition border cursor-pointer ${
                        formData.calorias === cal
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs scale-[1.02]'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {cal}
                    </button>
                  ))}
                </div>
              )}

              {calorieMode === 'custom' && (
                <div className="relative pt-0.5">
                  <input
                    type="number"
                    min="800"
                    max="6000"
                    step="10"
                    value={customCalorie}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCustomCalorie(val);
                      if (val) {
                        setFormData((p) => ({ ...p, calorias: val }));
                      }
                    }}
                    placeholder="Digite o valor exato (Ex: 1730)"
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-bold text-slate-800 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none transition pr-14"
                  />
                  <span className="absolute right-3.5 top-[9px] text-xs text-slate-400 font-bold">kcal</span>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Restrições & Alergias Alimentares
              </label>
              <textarea
                name="restricoes"
                rows={2}
                value={formData.restricoes}
                onChange={handleChange}
                placeholder="Ex: Intolerância à lactose, alergia a frutos do mar..."
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none transition"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Sintomas & Queixas Clínicas (Carências)
              </label>
              <textarea
                name="sintomas"
                rows={2}
                value={formData.sintomas}
                onChange={handleChange}
                placeholder="Ex: Queda de cabelo, fadiga matinal, unhas fracas..."
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none transition"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Diretrizes & Observações Personalizadas
            </label>
            <input
              type="text"
              name="instrucoesIA"
              value={formData.instrucoesIA}
              onChange={handleChange}
              placeholder="Ex: Priorizar fontes vegetais de ferro, prescrever ceia relaxante..."
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none transition"
            />
          </div>
        </div>

        {/* Error Feedback */}
        {errorMessage && (
          <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2 animate-in fade-in">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-500" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Footer Action Buttons */}
        <div className="flex flex-col sm:flex-row items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onBack}
            disabled={loading}
            className="w-full sm:w-auto px-6 py-3 rounded-2xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-sm transition active:scale-95 cursor-pointer shadow-2xs"
          >
            Cancelar
          </button>

          <button
            type="submit"
            disabled={loading}
            className="w-full sm:w-auto px-8 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm shadow-md disabled:opacity-50 flex items-center justify-center gap-2 transition active:scale-95 cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{loadingStep || 'Gerando Ficha...'}</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>Salvar Ficha</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
};


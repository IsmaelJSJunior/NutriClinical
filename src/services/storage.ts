import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase, FILES_BUCKET, isSupabaseConfigured } from './supabase';
import { AuthState, getAuthState, subscribeAuth } from './auth';
import { deleteMyPhotoFile, deletePatientAccount, markProfessionalMessagesRead } from './ai';
import { ReportRecord, ChatMessage, Appointment, RecipeItem, WaterIntakeRecord, PatientPhoto } from '../types';

/**
 * CAMADA DE DADOS DO NUTRICLINICAL (Supabase)
 *
 * - Os dados só são carregados DEPOIS do login, e o banco só entrega o que
 *   cada pessoa pode ver (cada profissional vê só os próprios pacientes;
 *   o paciente vê só o dele).
 * - Nada de prontuário fica guardado no navegador (localStorage).
 * - Fotos e imagens ficam numa pasta privada do Supabase Storage; no banco
 *   fica só o "caminho" do arquivo.
 * - Se uma gravação falhar, a tela volta ao estado anterior e um erro é exibido.
 */

export interface SyncLogEntry {
  id: string;
  action: string;
  description: string;
  timestamp: string;
  status: 'success' | 'syncing' | 'error';
  type: 'report' | 'appointment' | 'chat' | 'recipe' | 'calculator' | 'system';
}

export type SyncStatus = 'synced' | 'connecting' | 'offline';

/** Cadastro resumido do paciente (existe mesmo sem nenhuma consulta). */
export interface PatientSummary {
  code: string;
  nome: string;
}

type TableName = 'reports' | 'patients' | 'messages' | 'appointments' | 'recipes' | 'settings' | 'water_intake';

const SIGNED_URL_TTL_SECONDS = 60 * 60 * 6; // links de imagem valem 6 horas
const PAGE_SIZE = 1000;

/**
 * O Supabase entrega no máximo ~1.000 linhas por pedido. Esta função pede página por página
 * até trazer tudo; sem ela, as linhas que passam do limite simplesmente não apareciam.
 */
async function fetchAllRows(
  page: (from: number, to: number) => PromiseLike<{ data: any[] | null; error: any; count: number | null }>,
  key: string
): Promise<any[]> {
  const rows = new Map<string, any>();
  let from = 0;
  for (;;) {
    const { data, error, count } = await page(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    const batch = data || [];
    batch.forEach((row) => rows.set(String(row[key]), row)); // a chave evita repetição entre páginas
    from += batch.length;
    if (batch.length === 0 || (count !== null && from >= count)) return [...rows.values()];
  }
}

const LEGACY_LOCAL_KEYS = [
  'nutriclinical_reports_v1',
  'nutriclinical_chat_v1',
  'nutriclinical_agenda_v1',
  'nutriclinical_recipes_v1',
  'nutriclinical_calc_session_v1',
  'nutriclinical_pinned_patients_v1',
  'nutriclinical_recipe_quotas_v1',
  'nutriclinical_sync_logs_v1',
  'nutriclinical_water_intake_v1',
  'nutriclinical_patients_cache',
  'nutriclinical_session_role',
  'nutriclinical_session_patient_code',
  'nutrismart_session_role',
  'nutrismart_session_patient_code',
];

// ==========================================
// FUNÇÕES AUXILIARES
// ==========================================
function newId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
  return `${prefix}_${Date.now()}_${rand}`;
}

function recipeKey(nome: string): string {
  return (nome || '').trim().toLowerCase();
}

function isDataUrl(value?: string | null): value is string {
  return !!value && value.startsWith('data:');
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64] = dataUrl.split(',');
  const mime = /data:([^;]+)/.exec(header)?.[1] || 'image/jpeg';
  const bytes = atob(base64);
  const arr = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
  return new Blob([arr], { type: mime });
}

function safeFileId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_-]/g, '_');
}

/** Remove "undefined" e copia o objeto (o banco não aceita undefined dentro de JSON). */
function cleanJson<T>(data: T): T {
  return JSON.parse(JSON.stringify(data ?? null));
}

function friendlyDbError(e: unknown, fallback: string): Error {
  const msg = (e as any)?.message || '';
  if (/já pertence a outro profissional/.test(msg)) return new Error(msg);
  if (/row-level security|permission denied|not authorized|JWT/i.test(msg)) {
    return new Error('Você não tem permissão para esta ação ou sua sessão expirou. Entre novamente.');
  }
  if (/fetch|network|Failed to fetch/i.test(msg)) {
    return new Error('Sem conexão com a nuvem. Verifique sua internet e tente de novo.');
  }
  return new Error(msg ? `${fallback} (${msg})` : fallback);
}

// ==========================================
// DATA STORE CENTRAL
// ==========================================
export class DataStore {
  private reports: ReportRecord[] = [];
  private messages: ChatMessage[] = [];
  private agenda: Appointment[] = [];
  private recipes: RecipeItem[] = [];
  private calculatorState: any = null;
  private syncLogs: SyncLogEntry[] = [];
  private pinnedCodes: string[] = [];
  private waterIntake: Record<string, WaterIntakeRecord> = {};
  private patients: PatientSummary[] = [];

  private reportsListeners = new Set<(data: ReportRecord[]) => void>();
  private messagesListeners = new Set<(data: ChatMessage[]) => void>();
  private agendaListeners = new Set<(data: Appointment[]) => void>();
  private recipesListeners = new Set<(data: RecipeItem[]) => void>();
  private calculatorListeners = new Set<(data: any) => void>();
  private pinnedListeners = new Set<(codes: string[]) => void>();
  private waterIntakeListeners = new Set<(data: Record<string, WaterIntakeRecord>) => void>();
  private patientsListeners = new Set<(data: PatientSummary[]) => void>();
  private statusListeners = new Set<(status: SyncStatus) => void>();
  private syncingListeners = new Set<(isSyncing: boolean) => void>();
  private syncLogsListeners = new Set<(logs: SyncLogEntry[]) => void>();

  private status: SyncStatus = 'connecting';
  private isSyncing = false;
  private syncCount = 0;

  private auth: AuthState = getAuthState();
  private channel: RealtimeChannel | null = null;
  private refetchTimers: Partial<Record<TableName, ReturnType<typeof setTimeout>>> = {};
  private signedUrlCache = new Map<string, { url: string; expiresAt: number }>();
  private loadGeneration = 0;
  /** Tabelas cuja última leitura falhou (enquanto houver alguma, os dados na tela estão incompletos). */
  private failedTables = new Set<TableName>();
  private channelJoined = false;
  private lastRefresh = 0;
  private refreshTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    // Limpa caches antigos da versão Firebase, que guardavam prontuários no navegador.
    if (typeof window !== 'undefined') {
      LEGACY_LOCAL_KEYS.forEach((k) => {
        try {
          localStorage.removeItem(k);
        } catch {
          /* ignora */
        }
      });
    }
    subscribeAuth((s) => this.handleAuthChange(s));
    if (typeof window !== 'undefined') {
      // O que mudou enquanto o celular dormia ou estava sem internet não chega sozinho: busca na volta
      window.addEventListener('online', () => this.refreshAll());
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden && Date.now() - this.lastRefresh > 10_000) this.refreshAll();
      });
      // Rede de segurança: tempo real caído ou leitura com falha, tenta de novo a cada 30 s
      setInterval(() => {
        if (!document.hidden && (!this.channelJoined || this.failedTables.size > 0)) this.refreshAll();
      }, 30_000);
    }
  }

  // ------------------------------------------
  // LOGIN / LOGOUT
  // ------------------------------------------
  private handleAuthChange(next: AuthState): void {
    const prev = this.auth;
    this.auth = next;
    if (next.loading) return;
    const changed = prev.userId !== next.userId || prev.role !== next.role || prev.loading;
    if (!changed) return;

    this.teardownRealtime();
    this.clearMemory();

    if (!isSupabaseConfigured) {
      this.setStatus('offline');
      return;
    }
    if (next.role === 'guest') {
      this.setStatus('synced');
      return;
    }
    void this.loadAll();
    this.setupRealtime();
  }

  private clearMemory(): void {
    this.loadGeneration++;
    this.failedTables.clear();
    this.reports = [];
    this.messages = [];
    this.agenda = [];
    this.recipes = [];
    this.calculatorState = null;
    this.pinnedCodes = [];
    this.waterIntake = {};
    this.patients = [];
    this.syncLogs = [];
    this.signedUrlCache.clear();
    this.emitAll();
  }

  private emitAll(): void {
    this.reportsListeners.forEach((fn) => fn(this.reports));
    this.messagesListeners.forEach((fn) => fn(this.messages));
    this.agendaListeners.forEach((fn) => fn(this.agenda));
    this.recipesListeners.forEach((fn) => fn(this.recipes));
    this.calculatorListeners.forEach((fn) => fn(this.calculatorState));
    this.pinnedListeners.forEach((fn) => fn(this.pinnedCodes));
    this.waterIntakeListeners.forEach((fn) => fn(this.waterIntake));
    this.patientsListeners.forEach((fn) => fn(this.patients));
    this.syncLogsListeners.forEach((fn) => fn(this.syncLogs));
  }

  private isNutri(): boolean {
    return this.auth.role === 'nutri' || this.auth.role === 'admin';
  }

  private requireLogin(): void {
    if (this.auth.role === 'guest' || !this.auth.userId) {
      throw new Error('Sua sessão expirou. Entre novamente para continuar.');
    }
  }

  // ------------------------------------------
  // CARREGAMENTO
  // ------------------------------------------
  private async loadAll(): Promise<void> {
    this.setStatus('connecting');
    const results = await Promise.allSettled(this.myTables().map((t) => this.loadTable(t)));
    const failed = results.filter((r) => r.status === 'rejected');
    if (failed.length > 0) {
      console.warn('NutriClinical: falha ao carregar dados', failed);
      this.setStatus('offline');
      this.addSyncLog({
        action: 'Falha ao carregar dados',
        description: 'Verifique a conexão com a internet',
        status: 'error',
        type: 'system',
      });
    } else {
      this.setStatus('synced');
      this.addSyncLog({
        action: 'Sincronização em nuvem ativa',
        description: 'Supabase conectado em tempo real',
        status: 'success',
        type: 'system',
      });
    }
  }

  private myTables(): TableName[] {
    return this.isNutri()
      ? ['reports', 'patients', 'messages', 'appointments', 'recipes', 'settings']
      : ['reports', 'messages', 'recipes', 'water_intake'];
  }

  /** Lê a tabela e anota se deu certo. */
  private async loadTable(table: TableName): Promise<void> {
    const generation = this.loadGeneration;
    try {
      await this.fetchTable(table);
      if (generation === this.loadGeneration) this.failedTables.delete(table);
    } catch (e) {
      if (generation === this.loadGeneration) this.failedTables.add(table);
      throw e;
    }
  }

  /** "Salvo/online" só quando nenhuma leitura está com falha. */
  private markOnline(): void {
    this.setStatus(this.failedTables.size > 0 ? 'offline' : 'synced');
  }

  /** Busca tudo de novo, sem piscar a tela. */
  public refreshAll(): void {
    if (!isSupabaseConfigured || this.auth.loading || this.auth.role === 'guest') return;
    if (this.refreshTimer) return;
    // Espera uma gravação em andamento terminar, para não trazer a versão antiga por cima
    this.refreshTimer = setTimeout(async () => {
      this.refreshTimer = null;
      if (this.auth.role === 'guest') return;
      if (this.isSyncing) return this.refreshAll();
      this.lastRefresh = Date.now();
      const generation = this.loadGeneration;
      await Promise.allSettled(this.myTables().map((t) => this.loadTable(t)));
      if (generation === this.loadGeneration) this.markOnline();
    }, this.isSyncing ? 1500 : 200);
  }

  private async fetchTable(table: TableName): Promise<void> {
    const generation = this.loadGeneration;
    const stillCurrent = () => generation === this.loadGeneration;

    switch (table) {
      case 'reports': {
        const data = await fetchAllRows(
          (from, to) =>
            supabase.from('reports').select('id, patient_code, date, data', { count: 'exact' }).order('id').range(from, to),
          'id'
        );
        const list: ReportRecord[] = data.map((row: any) => ({
          ...(row.data || {}),
          id: row.id,
          patientCode: row.patient_code,
          date: row.data?.date || row.date,
        }));
        list.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        await this.resolveReportPhotos(list);
        if (!stillCurrent()) return;
        this.reports = list;
        this.reportsListeners.forEach((fn) => fn(this.reports));
        return;
      }
      case 'messages': {
        const data = await fetchAllRows(
          (from, to) =>
            supabase
              .from('messages')
              .select('id, patient_code, sender, text, image_path, timestamp, read', { count: 'exact' })
              .order('timestamp', { ascending: true })
              .order('id')
              .range(from, to),
          'id'
        );
        const list: ChatMessage[] = data.map((row: any) => ({
          id: row.id,
          patientCode: row.patient_code,
          sender: row.sender,
          text: row.text || '',
          imagePath: row.image_path || null,
          imageUrl: null,
          timestamp: row.timestamp,
          read: row.read,
        }));
        await this.resolveMessageImages(list);
        if (!stillCurrent()) return;
        this.messages = list;
        this.messagesListeners.forEach((fn) => fn(this.messages));
        return;
      }
      case 'appointments': {
        const data = await fetchAllRows(
          (from, to) => supabase.from('appointments').select('id, data', { count: 'exact' }).order('id').range(from, to),
          'id'
        );
        const list: Appointment[] = data.map((row: any) => ({ ...(row.data || {}), id: row.id }));
        list.sort(
          (a, b) =>
            new Date(`${a.date}T${a.time || '00:00'}`).getTime() - new Date(`${b.date}T${b.time || '00:00'}`).getTime()
        );
        if (!stillCurrent()) return;
        this.agenda = list;
        this.agendaListeners.forEach((fn) => fn(this.agenda));
        return;
      }
      case 'recipes': {
        const data = await fetchAllRows(
          (from, to) =>
            supabase
              .from('recipes')
              .select('id, data, updated_at', { count: 'exact' })
              .order('updated_at', { ascending: false })
              .order('id')
              .range(from, to),
          'id'
        );
        if (!stillCurrent()) return;
        this.recipes = data.map((row: any) => row.data as RecipeItem);
        this.recipesListeners.forEach((fn) => fn(this.recipes));
        return;
      }
      case 'settings': {
        const { data, error } = await supabase.from('settings').select('id, data');
        if (error) throw error;
        if (!stillCurrent()) return;
        const pinned = (data || []).find((r: any) => r.id === 'pinned_patients');
        const calc = (data || []).find((r: any) => r.id === 'calculator');
        this.pinnedCodes = Array.isArray(pinned?.data?.codes)
          ? pinned!.data.codes.map((c: any) => String(c).trim().toUpperCase()).filter(Boolean)
          : [];
        this.calculatorState = calc?.data ?? null;
        this.pinnedListeners.forEach((fn) => fn(this.pinnedCodes));
        this.calculatorListeners.forEach((fn) => fn(this.calculatorState));
        return;
      }
      case 'water_intake': {
        const data = await fetchAllRows(
          (from, to) => supabase.from('water_intake').select('id, data', { count: 'exact' }).order('id').range(from, to),
          'id'
        );
        if (!stillCurrent()) return;
        const map: Record<string, WaterIntakeRecord> = {};
        data.forEach((row: any) => {
          map[row.id] = { ...(row.data || {}), id: row.id };
        });
        this.waterIntake = map;
        this.waterIntakeListeners.forEach((fn) => fn(this.waterIntake));
        return;
      }
      case 'patients': {
        const data = await fetchAllRows(
          (from, to) => supabase.from('patients').select('code, nome', { count: 'exact' }).order('code').range(from, to),
          'code'
        );
        if (!stillCurrent()) return;
        this.patients = data.map((row: any) => ({ code: row.code, nome: row.nome || '' }));
        this.patientsListeners.forEach((fn) => fn(this.patients));
        return;
      }
    }
  }

  // ------------------------------------------
  // TEMPO REAL
  // ------------------------------------------
  private setupRealtime(): void {
    const tables: TableName[] = ['reports', 'patients', 'messages', 'appointments', 'recipes', 'settings', 'water_intake'];
    let channel = supabase.channel(`nutriclinical-${this.auth.userId}`);
    tables.forEach((table) => {
      channel = channel.on('postgres_changes', { event: '*', schema: 'public', table }, () =>
        this.scheduleRefetch(table)
      );
    });
    this.channel = channel;
    let joinedBefore = false;
    channel.subscribe((status) => {
      if (this.channel !== channel) return; // canal de um login anterior
      this.channelJoined = status === 'SUBSCRIBED';
      if (status === 'SUBSCRIBED') {
        // Reconectou: busca o que chegou durante a queda
        if (joinedBefore) this.refreshAll();
        joinedBefore = true;
      }
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        console.warn('NutriClinical: tempo real indisponível:', status);
      }
    });
  }

  private teardownRealtime(): void {
    this.channelJoined = false;
    if (this.channel) {
      void supabase.removeChannel(this.channel);
      this.channel = null;
    }
    Object.values(this.refetchTimers).forEach((t) => t && clearTimeout(t));
    this.refetchTimers = {};
  }

  /** Recarrega a tabela alterada (agrupando várias mudanças seguidas em uma só leitura). */
  private scheduleRefetch(table: TableName): void {
    if (table === 'settings' && !this.isNutri()) return;
    if (table === 'appointments' && !this.isNutri()) return;
    if (table === 'patients' && !this.isNutri()) return;
    if (table === 'water_intake' && this.isNutri()) return; // só o portal do paciente mostra a água
    const existing = this.refetchTimers[table];
    if (existing) clearTimeout(existing);
    this.refetchTimers[table] = setTimeout(() => {
      delete this.refetchTimers[table];
      this.loadTable(table)
        .then(() => this.markOnline())
        .catch((e) => {
          console.warn(`NutriClinical: erro ao atualizar ${table}`, e);
          this.setStatus('offline');
        });
    }, 350);
  }

  // ------------------------------------------
  // IMAGENS (Supabase Storage)
  // ------------------------------------------
  private async signPaths(paths: string[]): Promise<Map<string, string>> {
    const result = new Map<string, string>();
    const now = Date.now();
    const missing: string[] = [];
    for (const p of new Set(paths)) {
      const cached = this.signedUrlCache.get(p);
      if (cached && cached.expiresAt - now > 10 * 60 * 1000) result.set(p, cached.url);
      else missing.push(p);
    }
    for (let i = 0; i < missing.length; i += 100) {
      const chunk = missing.slice(i, i + 100);
      const { data, error } = await supabase.storage.from(FILES_BUCKET).createSignedUrls(chunk, SIGNED_URL_TTL_SECONDS);
      if (error) {
        console.warn('NutriClinical: falha ao gerar links das imagens', error);
        continue;
      }
      (data || []).forEach((item) => {
        if (item.path && item.signedUrl) {
          result.set(item.path, item.signedUrl);
          this.signedUrlCache.set(item.path, { url: item.signedUrl, expiresAt: now + SIGNED_URL_TTL_SECONDS * 1000 });
        }
      });
    }
    return result;
  }

  private async resolveReportPhotos(list: ReportRecord[]): Promise<void> {
    const paths: string[] = [];
    list.forEach((r) => (r.formData?.fotos || []).forEach((p) => p.path && paths.push(p.path)));
    if (paths.length === 0) return;
    const urls = await this.signPaths(paths);
    list.forEach((r) => {
      if (!r.formData?.fotos) return;
      r.formData.fotos = r.formData.fotos.map((p) => (p.path ? { ...p, dataUrl: urls.get(p.path) || '' } : p));
    });
  }

  private async resolveMessageImages(list: ChatMessage[]): Promise<void> {
    const paths = list.map((m) => m.imagePath).filter((p): p is string => !!p);
    if (paths.length === 0) return;
    const urls = await this.signPaths(paths);
    list.forEach((m) => {
      if (m.imagePath) m.imageUrl = urls.get(m.imagePath) || null;
    });
  }

  private async uploadImage(patientCode: string, fileId: string, dataUrl: string): Promise<string> {
    const path = `${patientCode.toUpperCase()}/${safeFileId(fileId)}.jpg`;
    const { error } = await supabase.storage
      .from(FILES_BUCKET)
      .upload(path, dataUrlToBlob(dataUrl), { upsert: false, contentType: 'image/jpeg' });
    // Cada arquivo tem nome único; "já existe" significa que um envio anterior já deu certo.
    if (error && !/already exists|duplicate/i.test(error.message)) throw error;
    return path;
  }

  /** Envia as fotos novas (que ainda estão só no navegador) e devolve a lista pronta para o banco. */
  private async uploadNewPhotos(patientCode: string, fotos: PatientPhoto[] = []): Promise<PatientPhoto[]> {
    const out: PatientPhoto[] = [];
    for (const photo of fotos) {
      if (!photo.path && isDataUrl(photo.dataUrl)) {
        const path = await this.uploadImage(patientCode, photo.id, photo.dataUrl);
        out.push({ ...photo, path });
      } else {
        out.push(photo);
      }
    }
    return out;
  }

  private photosForDb(fotos: PatientPhoto[] = []): Omit<PatientPhoto, 'dataUrl'>[] {
    return fotos
      .filter((p) => !!p.path)
      .map((p) => ({ id: p.id, label: p.label, date: p.date, path: p.path }));
  }

  // ------------------------------------------
  // STATUS / LOGS
  // ------------------------------------------
  public getStatus(): SyncStatus {
    return this.status;
  }
  public getIsSyncing(): boolean {
    return this.isSyncing;
  }
  public getSyncLogs(): SyncLogEntry[] {
    return this.syncLogs;
  }

  public subscribeSyncLogs(fn: (logs: SyncLogEntry[]) => void): () => void {
    this.syncLogsListeners.add(fn);
    fn(this.syncLogs);
    return () => this.syncLogsListeners.delete(fn);
  }

  public addSyncLog(entry: Omit<SyncLogEntry, 'id' | 'timestamp'> & { timestamp?: string }): void {
    const newEntry: SyncLogEntry = {
      id: newId('log'),
      timestamp: entry.timestamp || new Date().toISOString(),
      ...entry,
    };
    // Fica só na memória (contém nomes de pacientes), no máximo 20 itens.
    this.syncLogs = [newEntry, ...this.syncLogs].slice(0, 20);
    this.syncLogsListeners.forEach((fn) => fn(this.syncLogs));
  }

  public subscribeStatus(fn: (status: SyncStatus) => void): () => void {
    this.statusListeners.add(fn);
    fn(this.status);
    return () => this.statusListeners.delete(fn);
  }

  public subscribeSyncing(fn: (isSyncing: boolean) => void): () => void {
    this.syncingListeners.add(fn);
    fn(this.isSyncing);
    return () => this.syncingListeners.delete(fn);
  }

  private setSyncing(syncing: boolean): void {
    this.syncCount = syncing ? this.syncCount + 1 : Math.max(0, this.syncCount - 1);
    const current = this.syncCount > 0;
    if (this.isSyncing !== current) {
      this.isSyncing = current;
      this.syncingListeners.forEach((fn) => fn(this.isSyncing));
    }
  }

  private setStatus(newStatus: SyncStatus): void {
    if (this.status !== newStatus) {
      this.status = newStatus;
      this.statusListeners.forEach((fn) => fn(this.status));
    }
  }

  /** Executa uma gravação mostrando o indicador "salvando". */
  private async withSync<T>(fn: () => Promise<T>): Promise<T> {
    this.setSyncing(true);
    try {
      const result = await fn();
      this.markOnline();
      return result;
    } finally {
      this.setSyncing(false);
    }
  }

  // ------------------------------------------
  // ASSINATURAS (as telas "escutam" mudanças)
  // ------------------------------------------
  public subscribeReports(fn: (data: ReportRecord[]) => void): () => void {
    this.reportsListeners.add(fn);
    fn(this.reports);
    return () => this.reportsListeners.delete(fn);
  }
  public subscribeChat(fn: (data: ChatMessage[]) => void): () => void {
    this.messagesListeners.add(fn);
    fn(this.messages);
    return () => this.messagesListeners.delete(fn);
  }
  public subscribeAgenda(fn: (data: Appointment[]) => void): () => void {
    this.agendaListeners.add(fn);
    fn(this.agenda);
    return () => this.agendaListeners.delete(fn);
  }
  public subscribeRecipes(fn: (data: RecipeItem[]) => void): () => void {
    this.recipesListeners.add(fn);
    fn(this.recipes);
    return () => this.recipesListeners.delete(fn);
  }
  public subscribeCalculator(fn: (data: any) => void): () => void {
    this.calculatorListeners.add(fn);
    fn(this.calculatorState);
    return () => this.calculatorListeners.delete(fn);
  }
  public subscribePinnedPatients(fn: (codes: string[]) => void): () => void {
    this.pinnedListeners.add(fn);
    fn(this.pinnedCodes);
    return () => this.pinnedListeners.delete(fn);
  }
  public subscribeWaterIntake(fn: (data: Record<string, WaterIntakeRecord>) => void): () => void {
    this.waterIntakeListeners.add(fn);
    fn(this.waterIntake);
    return () => this.waterIntakeListeners.delete(fn);
  }

  public subscribePatients(fn: (data: PatientSummary[]) => void): () => void {
    this.patientsListeners.add(fn);
    fn(this.patients);
    return () => this.patientsListeners.delete(fn);
  }

  // Leitura
  public getReports(): ReportRecord[] {
    return this.reports;
  }
  public getMessages(): ChatMessage[] {
    return this.messages;
  }
  public getAgenda(): Appointment[] {
    return this.agenda;
  }
  public getRecipes(): RecipeItem[] {
    return this.recipes;
  }
  public getCalculatorState(): any {
    return this.calculatorState;
  }
  public getPinnedPatientCodes(): string[] {
    return [...this.pinnedCodes];
  }
  public getWaterIntake(patientCode: string, date: string): WaterIntakeRecord | null {
    return this.waterIntake[`${patientCode.toUpperCase()}_${date}`] || null;
  }

  // ==========================================
  // GRAVAÇÕES
  // ==========================================

  // 1. Salvar ou atualizar prontuário
  public async saveReport(report: (Omit<ReportRecord, 'id'> & { id?: string }) | ReportRecord): Promise<void> {
    this.requireLogin();
    const patientCode = (report.patientCode || report.formData?.patientCode || '').trim().toUpperCase();
    if (!patientCode) throw new Error('Prontuário sem código de paciente.');

    const fullReport: ReportRecord = {
      ...report,
      id: report.id || newId('report'),
      patientCode,
      formData: { ...report.formData },
    };
    delete fullReport.formData.senha; // a senha nunca vai para o banco

    const previous = this.reports;
    const isUpdate = previous.some((r) => r.id === fullReport.id);
    const patientName = fullReport.formData?.nome || 'Paciente';

    // Atualização otimista (a tela muda na hora)
    this.reports = isUpdate
      ? previous.map((r) => (r.id === fullReport.id ? fullReport : r))
      : [fullReport, ...previous];
    this.reportsListeners.forEach((fn) => fn(this.reports));

    try {
      await this.withSync(async () => {
        if (!this.isNutri()) {
          // Paciente só pode alterar as próprias fotos de evolução.
          const fotos = await this.uploadNewPhotos(patientCode, fullReport.formData.fotos);
          fullReport.formData.fotos = fotos;
          const { error } = await supabase.rpc('patient_set_photos', {
            p_report_id: fullReport.id,
            p_photos: this.photosForDb(fotos),
          });
          if (error) throw error;
          return;
        }

        const { formData } = fullReport;
        // 1º o resumo do paciente: é ele que diz ao banco que este código é SEU paciente
        const { error: patientError } = await supabase.from('patients').upsert({
          code: patientCode,
          nutri_id: this.auth.userId,
          nome: formData?.nome || 'Paciente',
          telefone: formData?.telefone || '',
          email: formData?.email || '',
          last_report_id: fullReport.id,
          last_date: fullReport.date || new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });
        if (patientError) {
          if (/row-level security|duplicate key/i.test(patientError.message || '')) {
            throw new Error(`O código ${patientCode} já pertence a outro profissional da plataforma. Gere um novo código.`);
          }
          throw patientError;
        }

        // 2º as fotos (a pasta do paciente só aceita envio depois do passo 1)
        const fotos = await this.uploadNewPhotos(patientCode, formData.fotos);
        fullReport.formData.fotos = fotos;

        const { formData: fd, ...rest } = fullReport;
        const dbData = cleanJson({
          ...rest,
          formData: { ...fd, fotos: this.photosForDb(fotos) },
        });

        const { error } = await supabase.from('reports').upsert({
          id: fullReport.id,
          nutri_id: this.auth.userId,
          patient_code: patientCode,
          date: fullReport.date || new Date().toISOString(),
          data: dbData,
          updated_at: new Date().toISOString(),
        });
        if (error) throw error;
      });

      this.addSyncLog({
        action: isUpdate ? 'Prontuário atualizado' : 'Adicionado prontuário',
        description: `${patientName} (${patientCode})`,
        status: 'success',
        type: 'report',
      });
    } catch (e) {
      this.reports = previous; // desfaz a mudança na tela
      this.reportsListeners.forEach((fn) => fn(this.reports));
      this.addSyncLog({ action: 'Erro ao salvar prontuário', description: `${patientName} (${patientCode})`, status: 'error', type: 'report' });
      throw friendlyDbError(e, 'Não foi possível salvar o prontuário');
    }
  }

  // 2. Excluir prontuário
  public async deleteReport(id: string): Promise<void> {
    this.requireLogin();
    const previous = this.reports;
    const existing = previous.find((r) => r.id === id);
    const desc = existing ? `${existing.formData?.nome || 'Paciente'} (${existing.patientCode})` : `ID: ${id}`;

    this.reports = previous.filter((r) => r.id !== id);
    this.reportsListeners.forEach((fn) => fn(this.reports));

    try {
      await this.withSync(async () => {
        const { error } = await supabase.from('reports').delete().eq('id', id);
        if (error) throw error;
        // Apaga também os arquivos das fotos, menos os que outra consulta ainda usa
        const inUse = new Set(this.reports.flatMap((r) => (r.formData?.fotos || []).map((p) => p.path)));
        const paths = (existing?.formData?.fotos || [])
          .map((p) => p.path)
          .filter((p): p is string => !!p && !inUse.has(p));
        if (paths.length > 0) {
          const { error: rmError } = await supabase.storage.from(FILES_BUCKET).remove(paths);
          if (rmError) console.warn('NutriClinical: fotos não removidas do armazenamento', rmError);
        }
      });
      this.addSyncLog({ action: 'Prontuário excluído', description: desc, status: 'success', type: 'report' });
    } catch (e) {
      this.reports = previous;
      this.reportsListeners.forEach((fn) => fn(this.reports));
      this.addSyncLog({ action: 'Erro ao excluir prontuário', description: desc, status: 'error', type: 'report' });
      throw friendlyDbError(e, 'Não foi possível excluir o prontuário');
    }
  }

  // 2b. Excluir o paciente inteiro (consultas, fotos, conversas, água, cadastro e login)
  public async deletePatient(patientCode: string): Promise<void> {
    this.requireLogin();
    const code = patientCode.trim().toUpperCase();
    await this.withSync(() => deletePatientAccount(code));
    this.reports = this.reports.filter((r) => r.patientCode.toUpperCase() !== code);
    this.messages = this.messages.filter((m) => m.patientCode.toUpperCase() !== code);
    this.patients = this.patients.filter((p) => p.code.toUpperCase() !== code);
    this.reportsListeners.forEach((fn) => fn(this.reports));
    this.messagesListeners.forEach((fn) => fn(this.messages));
    this.patientsListeners.forEach((fn) => fn(this.patients));
    if (this.pinnedCodes.includes(code)) {
      await this.savePinnedPatientCodes(this.pinnedCodes.filter((c) => c !== code));
    }
    this.addSyncLog({ action: 'Paciente excluído', description: `Código ${code}`, status: 'success', type: 'report' });
  }

  // 2c. O paciente remove uma foto: ela sai de TODAS as consultas em que aparece, e o arquivo é apagado
  public async deleteMyPhoto(photo: PatientPhoto): Promise<void> {
    this.requireLogin();
    const same = (p: PatientPhoto) => p.id === photo.id || (!!photo.path && p.path === photo.path);
    const affected = this.reports.filter((r) => (r.formData?.fotos || []).some(same));
    for (const report of affected) {
      await this.saveReport({
        ...report,
        formData: { ...report.formData, fotos: (report.formData.fotos || []).filter((p) => !same(p)) },
      });
    }
    if (!photo.path) return;
    try {
      await deleteMyPhotoFile(photo.path);
    } catch (e) {
      console.warn('NutriClinical: arquivo da foto não apagado', e);
      throw new Error('A foto saiu da sua evolução, mas não foi possível apagar o arquivo agora. Avise o seu profissional.');
    }
  }

  // 3. Enviar mensagem de chat
  public async sendMessage(message: (Omit<ChatMessage, 'id'> & { id?: string }) | ChatMessage): Promise<void> {
    this.requireLogin();
    const fullMsg: ChatMessage = {
      ...message,
      id: message.id || newId('msg'),
      patientCode: message.patientCode.trim().toUpperCase(),
      timestamp: message.timestamp || new Date().toISOString(),
    };
    const senderRole = fullMsg.sender === 'nutri' ? 'Profissional' : 'Paciente';
    const previous = this.messages;

    this.messages = [...previous.filter((m) => m.id !== fullMsg.id), fullMsg];
    this.messagesListeners.forEach((fn) => fn(this.messages));

    try {
      await this.withSync(async () => {
        let imagePath = fullMsg.imagePath || null;
        if (!imagePath && isDataUrl(fullMsg.imageUrl)) {
          imagePath = await this.uploadImage(fullMsg.patientCode, `chat_${fullMsg.id}`, fullMsg.imageUrl);
        }
        const { error } = await supabase.from('messages').upsert({
          id: fullMsg.id,
          patient_code: fullMsg.patientCode,
          sender: fullMsg.sender,
          text: fullMsg.text || '',
          image_path: imagePath,
          timestamp: fullMsg.timestamp,
          read: !!fullMsg.read,
          updated_at: new Date().toISOString(),
        });
        if (error) throw error;
        fullMsg.imagePath = imagePath;
      });
      const preview = fullMsg.text ? (fullMsg.text.length > 25 ? fullMsg.text.slice(0, 25) + '...' : fullMsg.text) : 'Anexo de imagem';
      this.addSyncLog({
        action: 'Mensagem enviada no chat',
        description: `${senderRole} para ${fullMsg.patientCode}: "${preview}"`,
        status: 'success',
        type: 'chat',
      });
    } catch (e) {
      this.messages = previous;
      this.messagesListeners.forEach((fn) => fn(this.messages));
      this.addSyncLog({ action: 'Erro ao enviar mensagem', description: `${senderRole} para ${fullMsg.patientCode}`, status: 'error', type: 'chat' });
      throw friendlyDbError(e, 'Não foi possível enviar a mensagem');
    }
  }

  // 4. Marcar como lidas as mensagens recebidas (o profissional as do paciente; o paciente as do profissional)
  public async markMessagesAsRead(patientCode: string): Promise<void> {
    if (this.auth.role === 'guest') return;
    const received = this.isNutri() ? 'patient' : 'nutri';
    const code = patientCode.trim().toUpperCase();
    const ids = this.messages
      .filter((m) => m.patientCode.toUpperCase() === code && !m.read && m.sender === received)
      .map((m) => m.id);
    if (ids.length === 0) return;

    this.messages = this.messages.map((m) => (ids.includes(m.id) ? { ...m, read: true } : m));
    this.messagesListeners.forEach((fn) => fn(this.messages));

    try {
      await this.withSync(async () => {
        // O paciente não pode alterar mensagens direto no banco: quem marca é o servidor
        if (!this.isNutri()) return markProfessionalMessagesRead();
        const { error } = await supabase
          .from('messages')
          .update({ read: true, updated_at: new Date().toISOString() })
          .in('id', ids);
        if (error) throw error;
      });
    } catch (e) {
      console.warn('Erro ao marcar mensagens como lidas:', e);
    }
  }

  // 5. Salvar / atualizar consulta da agenda
  public async saveAppointment(appointment: (Omit<Appointment, 'id'> & { id?: string }) | Appointment): Promise<void> {
    this.requireLogin();
    const fullAppt: Appointment = { ...appointment, id: appointment.id || newId('appt') };
    const previous = this.agenda;
    const isUpdate = previous.some((a) => a.id === fullAppt.id);

    this.agenda = isUpdate ? previous.map((a) => (a.id === fullAppt.id ? fullAppt : a)) : [...previous, fullAppt];
    this.agendaListeners.forEach((fn) => fn(this.agenda));

    try {
      await this.withSync(async () => {
        const { error } = await supabase.from('appointments').upsert({
          id: fullAppt.id,
          data: cleanJson(fullAppt),
          updated_at: new Date().toISOString(),
        });
        if (error) throw error;
      });
      this.addSyncLog({
        action: isUpdate ? 'Agendamento atualizado' : 'Adicionado agendamento',
        description: `${fullAppt.title} (${fullAppt.date}${fullAppt.time ? ` às ${fullAppt.time}` : ''})`,
        status: 'success',
        type: 'appointment',
      });
    } catch (e) {
      this.agenda = previous;
      this.agendaListeners.forEach((fn) => fn(this.agenda));
      this.addSyncLog({ action: 'Erro ao salvar agendamento', description: fullAppt.title, status: 'error', type: 'appointment' });
      throw friendlyDbError(e, 'Não foi possível salvar o agendamento');
    }
  }

  // 6. Excluir consulta da agenda
  public async deleteAppointment(id: string): Promise<void> {
    this.requireLogin();
    const previous = this.agenda;
    const existing = previous.find((a) => a.id === id);
    const desc = existing ? `${existing.title} (${existing.date})` : `Consulta ID: ${id.substring(0, 8)}`;

    this.agenda = previous.filter((a) => a.id !== id);
    this.agendaListeners.forEach((fn) => fn(this.agenda));

    try {
      await this.withSync(async () => {
        const { error } = await supabase.from('appointments').delete().eq('id', id);
        if (error) throw error;
      });
      this.addSyncLog({ action: 'Agendamento cancelado', description: desc, status: 'success', type: 'appointment' });
    } catch (e) {
      this.agenda = previous;
      this.agendaListeners.forEach((fn) => fn(this.agenda));
      throw friendlyDbError(e, 'Não foi possível excluir o agendamento');
    }
  }

  // 7. Salvar receita (cada usuário tem as próprias)
  public async saveRecipe(recipe: RecipeItem): Promise<void> {
    this.requireLogin();
    const key = recipeKey(recipe.nome);
    const previous = this.recipes;
    const exists = previous.some((r) => recipeKey(r.nome) === key);

    this.recipes = exists ? previous.map((r) => (recipeKey(r.nome) === key ? recipe : r)) : [recipe, ...previous];
    this.recipesListeners.forEach((fn) => fn(this.recipes));

    try {
      await this.withSync(async () => {
        const { error } = await supabase.from('recipes').upsert(
          {
            owner: this.auth.userId,
            nome_key: key,
            data: cleanJson(recipe),
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'owner,nome_key' }
        );
        if (error) throw error;
      });
      this.addSyncLog({ action: exists ? 'Receita atualizada' : 'Adicionada receita', description: recipe.nome, status: 'success', type: 'recipe' });
    } catch (e) {
      this.recipes = previous;
      this.recipesListeners.forEach((fn) => fn(this.recipes));
      throw friendlyDbError(e, 'Não foi possível salvar a receita');
    }
  }

  // 8. Excluir receita salva
  public async deleteRecipe(recipeName: string): Promise<void> {
    this.requireLogin();
    const key = recipeKey(recipeName);
    const previous = this.recipes;

    this.recipes = previous.filter((r) => recipeKey(r.nome) !== key);
    this.recipesListeners.forEach((fn) => fn(this.recipes));

    try {
      await this.withSync(async () => {
        const { error } = await supabase.from('recipes').delete().eq('owner', this.auth.userId).eq('nome_key', key);
        if (error) throw error;
      });
      this.addSyncLog({ action: 'Receita removida', description: recipeName, status: 'success', type: 'recipe' });
    } catch (e) {
      this.recipes = previous;
      this.recipesListeners.forEach((fn) => fn(this.recipes));
      throw friendlyDbError(e, 'Não foi possível remover a receita');
    }
  }

  // 9. Salvar sessão da calculadora (só profissional)
  public async saveCalculatorState(data: any): Promise<void> {
    if (!this.isNutri()) return;
    this.calculatorState = data;
    this.calculatorListeners.forEach((fn) => fn(this.calculatorState));
    try {
      await this.withSync(async () => {
        const { error } = await supabase
          .from('settings')
          .upsert(
            { nutri_id: this.auth.userId, id: 'calculator', data: cleanJson(data), updated_at: new Date().toISOString() },
            { onConflict: 'nutri_id,id' }
          );
        if (error) throw error;
      });
      this.addSyncLog({ action: 'Sessão da calculadora salva', description: 'Distribuição calórica e de macronutrientes', status: 'success', type: 'calculator' });
    } catch (e) {
      console.warn('Erro ao salvar calculadora:', e);
    }
  }

  // 10. Fixar / desafixar paciente no topo
  public async togglePinnedPatientCode(code: string): Promise<string[]> {
    const normalized = code.trim().toUpperCase();
    if (!normalized) return [...this.pinnedCodes];
    const exists = this.pinnedCodes.includes(normalized);
    const updated = exists ? this.pinnedCodes.filter((c) => c !== normalized) : [...this.pinnedCodes, normalized];
    await this.savePinnedPatientCodes(updated);
    this.addSyncLog({
      action: exists ? 'Prontuário desafixado' : 'Prontuário fixado no topo',
      description: `Código ${normalized}`,
      status: 'success',
      type: 'system',
    });
    return [...this.pinnedCodes];
  }

  // 11. Salvar lista completa de fixados
  public async savePinnedPatientCodes(codes: string[]): Promise<void> {
    if (!this.isNutri()) return;
    const previous = this.pinnedCodes;
    const normalizedList = Array.from(new Set(codes.map((c) => String(c).trim().toUpperCase()).filter(Boolean)));

    this.pinnedCodes = normalizedList;
    this.pinnedListeners.forEach((fn) => fn(this.pinnedCodes));

    try {
      await this.withSync(async () => {
        const { error } = await supabase
          .from('settings')
          .upsert(
            { nutri_id: this.auth.userId, id: 'pinned_patients', data: { codes: normalizedList }, updated_at: new Date().toISOString() },
            { onConflict: 'nutri_id,id' }
          );
        if (error) throw error;
      });
    } catch (e) {
      this.pinnedCodes = previous;
      this.pinnedListeners.forEach((fn) => fn(this.pinnedCodes));
      this.addSyncLog({ action: 'Falha ao sincronizar fixação', description: 'Tente novamente', status: 'error', type: 'system' });
    }
  }

  // 12. Registro diário de água
  public async saveWaterIntake(record: WaterIntakeRecord): Promise<void> {
    this.requireLogin();
    const code = record.patientCode.trim().toUpperCase();
    const docId = `${code}_${record.date}`;
    const item: WaterIntakeRecord = { ...record, patientCode: code, id: docId, updatedAt: new Date().toISOString() };
    const previous = this.waterIntake;

    this.waterIntake = { ...previous, [docId]: item };
    this.waterIntakeListeners.forEach((fn) => fn(this.waterIntake));

    try {
      await this.withSync(async () => {
        const { error } = await supabase.from('water_intake').upsert({
          id: docId,
          patient_code: code,
          date: record.date,
          data: cleanJson(item),
          updated_at: new Date().toISOString(),
        });
        if (error) throw error;
      });
      this.addSyncLog({
        action: 'Ingestão hídrica atualizada',
        description: `${item.currentMl} ml de água registrados para ${code}`,
        status: 'success',
        type: 'report',
      });
    } catch (e) {
      this.waterIntake = previous;
      this.waterIntakeListeners.forEach((fn) => fn(this.waterIntake));
      throw friendlyDbError(e, 'Não foi possível salvar o registro de água');
    }
  }

  // 13. Testar conexão
  public async testConnection(): Promise<{ success: boolean; latencyMs: number; message: string }> {
    const start = Date.now();
    this.setSyncing(true);
    try {
      if (!isSupabaseConfigured) throw new Error('Supabase não configurado no arquivo .env');
      const { error } = await supabase.from('reports').select('id', { head: true, count: 'exact' });
      if (error) throw error;
      const latencyMs = Math.max(1, Date.now() - start);
      if (this.failedTables.size > 0) this.refreshAll();
      this.markOnline();
      this.addSyncLog({ action: 'Conexão testada com sucesso', description: `Resposta em ${latencyMs}ms do Supabase`, status: 'success', type: 'system' });
      return { success: true, latencyMs, message: `Conexão ativa (${latencyMs}ms)` };
    } catch (e: any) {
      this.setStatus('offline');
      this.addSyncLog({ action: 'Falha no teste de conexão', description: e?.message || 'Servidor indisponível', status: 'error', type: 'system' });
      return { success: false, latencyMs: 0, message: e?.message || 'Falha ao conectar à nuvem' };
    } finally {
      this.setSyncing(false);
    }
  }

  // ==========================================
  // BACKUP E RESTAURAÇÃO
  // ==========================================
  public exportConsolidatedBackup(): string {
    return JSON.stringify(
      {
        version: '2.0',
        exportedAt: new Date().toISOString(),
        reports: this.reports,
        allMessages: this.messages,
        appointments: this.agenda,
        recipes: this.recipes,
        calculatorState: this.calculatorState,
        pinnedPatients: this.getPinnedPatientCodes(),
      },
      null,
      2
    );
  }

  public async importConsolidatedBackup(jsonString: string): Promise<{ success: boolean; count: number; error?: string }> {
    try {
      return await this.importBackupData(JSON.parse(jsonString));
    } catch (e: any) {
      return { success: false, count: 0, error: e?.message || 'Erro ao processar o arquivo de backup.' };
    }
  }

  /** Restaura TODOS os tipos de dados do backup (prontuários, chat, agenda, receitas, calculadora e fixados). */
  public async importBackupData(data: any): Promise<{ success: boolean; count: number; error?: string }> {
    if (!this.isNutri()) {
      return { success: false, count: 0, error: 'Apenas o profissional pode restaurar backups.' };
    }
    const reports = Array.isArray(data?.reports) ? data.reports : null;
    const msgs = Array.isArray(data?.allMessages) ? data.allMessages : Array.isArray(data?.chatMessages) ? data.chatMessages : null;
    const appts = Array.isArray(data?.appointments) ? data.appointments : Array.isArray(data?.agenda) ? data.agenda : null;
    const recipes = Array.isArray(data?.recipes) ? data.recipes : null;
    const calc = data?.calculatorState || null;

    if (!reports && !msgs && !appts && !recipes && !calc) {
      return { success: false, count: 0, error: 'Formato de arquivo inválido. Backup incompleto ou danificado.' };
    }

    let total = 0;
    const errors: string[] = [];
    const attempt = async (fn: () => Promise<void>) => {
      try {
        await fn();
        total++;
      } catch (e: any) {
        errors.push(e?.message || String(e));
      }
    };

    for (const r of reports || []) {
      // Links temporários de imagem não servem para restaurar: mantém só o caminho salvo.
      const fotos = (r?.formData?.fotos || []).filter((p: PatientPhoto) => p.path || isDataUrl(p.dataUrl));
      await attempt(() => this.saveReport({ ...r, formData: { ...r.formData, fotos } }));
    }
    for (const m of msgs || []) {
      const imageUrl = isDataUrl(m?.imageUrl) ? m.imageUrl : null;
      await attempt(() => this.sendMessage({ ...m, imageUrl }));
    }
    for (const a of appts || []) await attempt(() => this.saveAppointment(a));
    for (const rec of recipes || []) await attempt(() => this.saveRecipe(rec));
    if (calc) await attempt(() => this.saveCalculatorState(calc));
    if (Array.isArray(data?.pinnedPatients)) await this.savePinnedPatientCodes(data.pinnedPatients);

    if (errors.length > 0) {
      return {
        success: total > 0,
        count: total,
        error: `${errors.length} item(ns) não foram importados. Primeiro erro: ${errors[0]}`,
      };
    }
    return { success: true, count: total };
  }

  /** Mantido por compatibilidade: agora restaura tudo. */
  public async restoreBackup(data: any): Promise<void> {
    const result = await this.importBackupData(data);
    if (!result.success) throw new Error(result.error || 'Falha ao restaurar backup.');
    if (result.error) throw new Error(result.error);
  }
}

export const dataStore = new DataStore();

// Atalhos usados por algumas telas
export function getPinnedPatientCodes(): string[] {
  return dataStore.getPinnedPatientCodes();
}
export function togglePinnedPatientCode(code: string): Promise<string[]> {
  return dataStore.togglePinnedPatientCode(code);
}
export function getWaterIntake(patientCode: string, date: string): WaterIntakeRecord | null {
  return dataStore.getWaterIntake(patientCode, date);
}
export async function saveWaterIntake(record: WaterIntakeRecord): Promise<void> {
  return dataStore.saveWaterIntake(record);
}

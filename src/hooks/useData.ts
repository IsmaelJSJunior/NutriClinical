import { useState, useEffect } from 'react';
import { dataStore, SyncStatus, PatientSummary } from '../services/storage';
import { AuthState, getAuthState, subscribeAuth } from '../services/auth';
import { ReportRecord, ChatMessage, Appointment, RecipeItem, WaterIntakeRecord } from '../types';

/** Estado do login (quem está usando o app). */
export function useAuth(): AuthState {
  const [state, setState] = useState<AuthState>(getAuthState());
  useEffect(() => subscribeAuth(setState), []);
  return state;
}

/** Status da conexão com a nuvem e se há algo sendo salvo agora. */
export function useSyncStatus() {
  const [status, setStatus] = useState<SyncStatus>(dataStore.getStatus());
  const [isSyncing, setIsSyncing] = useState<boolean>(dataStore.getIsSyncing());

  useEffect(() => {
    const unsubStatus = dataStore.subscribeStatus(setStatus);
    const unsubSyncing = dataStore.subscribeSyncing(setIsSyncing);
    return () => {
      unsubStatus();
      unsubSyncing();
    };
  }, []);

  return { status, isSyncing };
}

export function useReports() {
  const [reports, setReports] = useState<ReportRecord[]>(() => dataStore.getReports());
  useEffect(() => dataStore.subscribeReports(setReports), []);
  return {
    reports,
    saveReport: dataStore.saveReport.bind(dataStore),
    deleteReport: dataStore.deleteReport.bind(dataStore),
  };
}

export function useAppointments() {
  const [appointments, setAppointments] = useState<Appointment[]>(() => dataStore.getAgenda());
  useEffect(() => dataStore.subscribeAgenda(setAppointments), []);
  return {
    appointments,
    saveAppointment: dataStore.saveAppointment.bind(dataStore),
    deleteAppointment: dataStore.deleteAppointment.bind(dataStore),
  };
}

export function useMessages(patientCode?: string) {
  const [allMessages, setAllMessages] = useState<ChatMessage[]>(() => dataStore.getMessages());
  useEffect(() => dataStore.subscribeChat(setAllMessages), []);
  const messages = patientCode
    ? allMessages.filter((m) => m.patientCode.toUpperCase() === patientCode.trim().toUpperCase())
    : allMessages;
  return {
    messages,
    sendMessage: dataStore.sendMessage.bind(dataStore),
    markAsRead: dataStore.markMessagesAsRead.bind(dataStore),
  };
}

export function useRecipes() {
  const [recipes, setRecipes] = useState<RecipeItem[]>(() => dataStore.getRecipes());
  useEffect(() => dataStore.subscribeRecipes(setRecipes), []);
  return {
    recipes,
    saveRecipe: dataStore.saveRecipe.bind(dataStore),
    deleteRecipe: dataStore.deleteRecipe.bind(dataStore),
  };
}

/** Cadastros de pacientes, inclusive os que estão sem nenhuma consulta. */
export function usePatients(): PatientSummary[] {
  const [patients, setPatients] = useState<PatientSummary[]>([]);
  useEffect(() => dataStore.subscribePatients(setPatients), []);
  return patients;
}

export function useSyncLogs() {
  const [logs, setLogs] = useState(() => dataStore.getSyncLogs());
  useEffect(() => dataStore.subscribeSyncLogs(setLogs), []);
  return logs;
}

export function usePinnedPatientCodes(): string[] {
  const [pinnedCodes, setPinnedCodes] = useState<string[]>(() => dataStore.getPinnedPatientCodes());
  useEffect(() => dataStore.subscribePinnedPatients(setPinnedCodes), []);
  return pinnedCodes;
}

export function useWaterIntake(patientCode: string, date: string) {
  const [intake, setIntake] = useState<WaterIntakeRecord | null>(() => dataStore.getWaterIntake(patientCode, date));

  useEffect(() => {
    if (!patientCode) return;
    return dataStore.subscribeWaterIntake((records) => {
      setIntake(records[`${patientCode.toUpperCase()}_${date}`] || null);
    });
  }, [patientCode, date]);

  const saveWaterIntake = async (record: WaterIntakeRecord) => {
    await dataStore.saveWaterIntake(record);
  };

  return { intake, saveWaterIntake };
}

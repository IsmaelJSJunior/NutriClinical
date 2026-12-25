import { getAccessToken } from './supabase';

/**
 * Chamadas do PAINEL DO ADMINISTRADOR.
 * Tudo passa pelo servidor (server.ts), que confere se quem pediu é o administrador.
 */
export interface AdminProfessional {
  id: string;
  fullName: string;
  displayName: string;
  profession: string;
  council: string;
  phone: string;
  email: string;
  active: boolean;
  createdAt: string;
  lastSignIn: string | null;
  patientCount: number;
}

export interface ProfessionalPayload {
  fullName?: string;
  displayName?: string;
  profession?: string;
  council?: string;
  phone?: string;
  email?: string;
  password?: string;
  active?: boolean;
}

async function adminFetch<T>(url: string, init: RequestInit = {}): Promise<T> {
  const token = await getAccessToken();
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(init.headers || {}),
      },
    });
  } catch {
    throw new Error('Sem conexão com o servidor. Verifique sua internet.');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error || `Erro ${response.status} no servidor.`);
  return data as T;
}

export async function listProfessionals(): Promise<AdminProfessional[]> {
  const data = await adminFetch<{ professionals: AdminProfessional[] }>('/api/admin/professionals');
  return data.professionals || [];
}

export async function createProfessional(payload: ProfessionalPayload): Promise<void> {
  await adminFetch('/api/admin/professionals', { method: 'POST', body: JSON.stringify(payload) });
}

export async function updateProfessional(id: string, payload: ProfessionalPayload): Promise<void> {
  await adminFetch(`/api/admin/professionals/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

/** Gera uma senha inicial forte e fácil de ditar (sem letras parecidas como O/0, l/1). */
export function generateInitialPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const arr = new Uint32Array(10);
  crypto.getRandomValues(arr);
  return Array.from(arr, (n) => chars[n % chars.length]).join('');
}

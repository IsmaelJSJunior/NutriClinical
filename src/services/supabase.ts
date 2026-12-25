import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

/** true quando o .env tem os dados do Supabase preenchidos. */
export const isSupabaseConfigured = Boolean(url && anonKey);

if (!isSupabaseConfigured) {
  console.error(
    'NutriClinical: VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY não foram definidos no arquivo .env. ' +
      'Veja o guia CONFIGURAR-SUPABASE.md.'
  );
}

export const supabase = createClient(url || 'http://localhost:54321', anonKey || 'chave-nao-configurada', {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});

/** Pasta privada onde ficam fotos de evolução e imagens do chat. */
export const FILES_BUCKET = 'patient-files';

/** Token de acesso do usuário logado (enviado ao nosso servidor nas chamadas de IA). */
export async function getAccessToken(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

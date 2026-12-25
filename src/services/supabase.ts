import { createClient } from '@supabase/supabase-js';
import { DEMO_BLOCKED, isDemo } from './demo';

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

/** true quando o .env tem os dados do Supabase preenchidos. */
export const isSupabaseConfigured = Boolean(url && anonKey);

if (!isSupabaseConfigured) {
  console.error(
    'NutriClinical: VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY não foram definidos (arquivo .env ou painel da Vercel). ' +
      'Veja o guia CONFIGURAR-SUPABASE.md.'
  );
}

export const supabase = createClient(url || 'http://localhost:54321', anonKey || 'chave-nao-configurada', {
  auth: {
    // Na demonstração, o login real guardado no navegador não é lido nem alterado.
    persistSession: !isDemo,
    autoRefreshToken: !isDemo,
    // Necessário para o link do e-mail "Esqueci minha senha" abrir a tela de nova senha.
    detectSessionInUrl: !isDemo,
  },
  // Trava extra: na demonstração nenhuma chamada sai para o banco.
  ...(isDemo ? { global: { fetch: async () => { throw new Error(DEMO_BLOCKED); } } } : {}),
});

/** Pasta privada onde ficam fotos de evolução e imagens do chat. */
export const FILES_BUCKET = 'patient-files';

/** Token de acesso do usuário logado (enviado ao nosso servidor nas chamadas de IA). */
export async function getAccessToken(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

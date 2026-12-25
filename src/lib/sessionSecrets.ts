import { useEffect, useState } from 'react';
import { subscribeAuth } from '../services/auth';

/**
 * Senhas de paciente definidas NESTA sessão, guardadas só na memória.
 * Servem para o profissional copiar e enviar ao paciente logo depois de criar.
 * Somem ao recarregar a página ou sair. As senhas nunca ficam salvas no banco.
 */
const passwords = new Map<string, string>();
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((fn) => fn());
}

export function rememberPatientPassword(code: string, password: string): void {
  passwords.set(code.trim().toUpperCase(), password);
  notify();
}

export function getRememberedPatientPassword(code: string): string | null {
  return passwords.get((code || '').trim().toUpperCase()) ?? null;
}

/** Texto para exibir/copiar no lugar da senha. */
export function passwordLabel(code: string): string {
  return getRememberedPatientPassword(code) || 'definida no cadastro';
}

export function useRememberedPasswordsVersion(): number {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const fn = () => setVersion((v) => v + 1);
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }, []);
  return version;
}

// Ao sair da conta, esquece tudo
subscribeAuth((s) => {
  if (s.role === 'guest' && passwords.size > 0) {
    passwords.clear();
    notify();
  }
});

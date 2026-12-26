import { useEffect, useId } from 'react';

/**
 * ALTERAÇÕES NÃO SALVAS
 * Cada tela com algo digitado se registra aqui. O App confere antes de trocar de tela,
 * e o navegador pergunta antes de fechar ou recarregar a página.
 */
const pending = new Set<string>();

export function hasUnsavedChanges(): boolean {
  return pending.size > 0;
}

/** Usado depois que a pessoa confirma que quer sair, ou quando a tela acabou de salvar. */
export function discardUnsavedChanges(): void {
  pending.clear();
}

function askBeforeClosing(e: BeforeUnloadEvent) {
  if (!hasUnsavedChanges()) return;
  e.preventDefault();
  e.returnValue = '';
}

if (typeof window !== 'undefined') window.addEventListener('beforeunload', askBeforeClosing);

/** Marca a tela atual como "tem coisa não salva" enquanto dirty for verdadeiro. */
export function useUnsavedChanges(dirty: boolean): void {
  const id = useId();
  useEffect(() => {
    if (!dirty) return;
    pending.add(id);
    return () => {
      pending.delete(id);
    };
  }, [dirty, id]);
}

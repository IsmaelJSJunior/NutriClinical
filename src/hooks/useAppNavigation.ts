import { useCallback, useEffect, useRef, useState } from 'react';
import { AppView } from '../types';
import { discardUnsavedChanges, hasUnsavedChanges } from '../lib/unsavedChanges';

interface Entry {
  session: string;
  view: AppView;
  depth: number;
}

/**
 * NAVEGAÇÃO ENTRE AS TELAS DO PROFISSIONAL
 * Cada tela vira um passo no histórico do navegador, então a seta do app e o botão "voltar"
 * do celular fazem a mesma coisa. Se houver algo não salvo, pergunta antes de sair.
 *
 * @param sessionKey muda a cada login/logout: recomeça do início
 */
export function useAppNavigation(sessionKey: string, home: AppView, enabled: boolean) {
  const [currentView, setCurrentView] = useState<AppView>(home);
  // Ação esperando a pessoa confirmar que quer sair sem salvar
  const [pendingLeave, setPendingLeave] = useState<{ run: () => void } | null>(null);
  const current = useRef<Entry>({ session: '', view: home, depth: 0 });
  const restoring = useRef(false);

  const show = useCallback((entry: Entry) => {
    current.current = entry;
    setCurrentView(entry.view);
  }, []);

  // Começo de sessão: a tela atual vira o primeiro passo
  useEffect(() => {
    const first: Entry = { session: `${sessionKey}-${Date.now()}`, view: home, depth: 0 };
    if (enabled) window.history.replaceState({ nutriclinical: first }, '');
    show(first);
    setPendingLeave(null);
  }, [sessionKey, home, enabled, show]);

  /** Roda a ação na hora ou, se houver algo não salvo, só depois da confirmação. */
  const guard = useCallback((run: () => void) => {
    if (hasUnsavedChanges()) setPendingLeave({ run });
    else run();
  }, []);

  /** replace = a tela atual não fica no caminho de volta (ex.: formulário que acabou de ser salvo). */
  const go = useCallback(
    (view: AppView, options: { replace?: boolean; before?: () => void } = {}) => {
      const run = () => {
        options.before?.();
        const from = current.current;
        if (from.view === view) return;
        const next: Entry = { ...from, view, depth: options.replace ? from.depth : from.depth + 1 };
        if (options.replace) window.history.replaceState({ nutriclinical: next }, '');
        else window.history.pushState({ nutriclinical: next }, '');
        show(next);
      };
      if (options.replace) run();
      else guard(run);
    },
    [guard, show]
  );

  const back = useCallback(() => {
    guard(() => {
      if (current.current.depth > 0) window.history.back();
      else show({ ...current.current, view: home });
    });
  }, [guard, home, show]);

  // Botão "voltar"/"avançar" do navegador ou do celular
  useEffect(() => {
    if (!enabled) return;
    const onPopState = (e: PopStateEvent) => {
      if (restoring.current) {
        restoring.current = false;
        return;
      }
      const from = current.current;
      const saved = e.state?.nutriclinical as Entry | undefined;
      // Passo de um login ou carregamento anterior: vai para o início
      const target: Entry = saved?.session === from.session ? saved : { ...from, view: home, depth: 0 };
      const steps = target.depth - from.depth;
      if (hasUnsavedChanges() && target.view !== from.view && steps !== 0) {
        // O navegador já andou: volta para a tela atual e pergunta
        restoring.current = true;
        window.history.go(-steps);
        setPendingLeave({ run: () => window.history.go(steps) });
        return;
      }
      if (saved?.session !== from.session) window.history.replaceState({ nutriclinical: target }, '');
      show(target);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [enabled, home, show]);

  return {
    currentView,
    go,
    back,
    guard,
    leavePrompt: {
      isOpen: pendingLeave !== null,
      stay: () => setPendingLeave(null),
      leave: () => {
        const action = pendingLeave;
        discardUnsavedChanges();
        setPendingLeave(null);
        action?.run();
      },
    },
  };
}

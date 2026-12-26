import React, { useEffect, useState } from 'react';
import { Loader2, WifiOff } from 'lucide-react';
import { retryProfile } from '../services/auth';

/** Aparece quando a pessoa está logada, mas a internet falhou ao abrir a conta. */
export const ConnectionRetry: React.FC = () => {
  const [trying, setTrying] = useState(false);

  const retry = async () => {
    setTrying(true);
    await retryProfile();
    setTrying(false);
  };

  // Tenta sozinho quando a internet volta e a cada 15 segundos
  useEffect(() => {
    const auto = () => void retryProfile();
    window.addEventListener('online', auto);
    const timer = setInterval(auto, 15000);
    return () => {
      window.removeEventListener('online', auto);
      clearInterval(timer);
    };
  }, []);

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-sm flex-col items-center justify-center px-6 text-center">
      <WifiOff className="h-9 w-9 text-slate-400" strokeWidth={1.6} />
      <h1 className="font-display mt-4 text-[22px] leading-tight text-ink">Não foi possível abrir sua conta</h1>
      <p className="mt-2 text-[14px] leading-relaxed text-slate-500">
        Você continua conectado. Verifique sua internet; assim que ela voltar, sua conta abre sozinha.
      </p>
      <button
        type="button"
        onClick={retry}
        disabled={trying}
        className="mt-5 flex h-11 items-center gap-2 rounded-full bg-brand-800 px-6 text-[14px] font-semibold text-white transition hover:bg-brand-900 active:scale-95 disabled:opacity-60"
      >
        {trying && <Loader2 className="h-4 w-4 animate-spin" />}
        Tentar de novo
      </button>
    </div>
  );
};

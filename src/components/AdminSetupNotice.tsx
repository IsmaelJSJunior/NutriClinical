import React, { useEffect, useState } from 'react';
import { Check, Copy, DatabaseZap } from 'lucide-react';
import { supabase } from '../services/supabase';
import sql from '../../supabase/liberar-admin.sql?raw';

/**
 * Aviso só para o administrador: aparece enquanto o banco ainda não foi
 * atualizado para deixar essa conta atender pacientes. Some sozinho depois.
 */
export const AdminSetupNotice: React.FC = () => {
  const [pending, setPending] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showSql, setShowSql] = useState(false);

  const check = async () => {
    const { data, error } = await supabase.rpc('is_nutri');
    if (!error) setPending(data === false);
  };

  useEffect(() => {
    void check();
    // Ao voltar da aba do Supabase, confere de novo
    const onFocus = () => void check();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, []);

  if (!pending) return null;
  return (
    <div className="mx-auto max-w-7xl px-4 pt-3 sm:px-6">
      <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-copper-100 text-copper-800">
          <DatabaseZap className="h-[18px] w-[18px]" />
        </span>
        <div className="min-w-0 flex-1 text-[14px] text-slate-600">
          <p className="font-semibold text-ink">Falta um passo para você atender pacientes com esta conta</p>
          <p className="mt-0.5">
            Copie o comando, abra o Supabase em SQL Editor, cole e toque em Run. Até lá, o que você cadastrar aqui não será salvo.
          </p>
          {showSql && (
            <textarea readOnly value={sql} rows={6} aria-label="Comando para o Supabase" onFocus={(e) => e.target.select()} className="field mt-2 text-[12px]" />
          )}
        </div>
        <button
          type="button"
          className="btn-primary shrink-0"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(sql);
              setCopied(true);
              setTimeout(() => setCopied(false), 2500);
            } catch {
              setShowSql(true); // sem permissão para copiar: mostra o texto
            }
          }}
        >
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          {copied ? 'Copiado' : 'Copiar comando'}
        </button>
      </div>
    </div>
  );
};

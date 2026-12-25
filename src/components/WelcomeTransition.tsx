import React from 'react';
import { AnimatePresence, motion } from 'motion/react';

const EASE = [0.22, 1, 0.36, 1] as const;

/** Espera máxima (ms) pela cortina, caso o aparelho atrase ou pause a animação. */
export const WELCOME_COVER_LIMIT_MS = 1200;
/** Tempo (ms) que o nome fica na tela depois da troca. */
export const WELCOME_HOLD_MS = 750;

/** Passagem depois do login: a cor se abre do centro, saúda a pessoa e revela o painel. */
export const WelcomeTransition: React.FC<{
  greeting: string | null;
  name?: string;
  /** A cortina terminou de cobrir a tela: já dá para trocar o que está atrás. */
  onCovered: () => void;
}> = ({ greeting, name, onCovered }) => (
  <AnimatePresence>
    {greeting && (
      <motion.div
        className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-brand-900 px-6 text-center"
        initial={{ clipPath: 'circle(0% at 50% 50%)' }}
        animate={{ clipPath: 'circle(125% at 50% 50%)' }}
        exit={{ opacity: 0 }}
        transition={{ clipPath: { duration: 0.65, ease: [0.65, 0, 0.35, 1] }, opacity: { duration: 0.55, ease: EASE } }}
        onAnimationComplete={onCovered}
        role="status"
      >
        <motion.img
          src="/brand/logo-128.webp"
          alt=""
          width={76}
          height={76}
          className="h-[76px] w-[76px] rounded-full bg-white p-1"
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ scale: 1.08, transition: { duration: 0.5, ease: EASE } }}
          transition={{ duration: 0.7, delay: 0.25, ease: EASE }}
        />
        <motion.p
          className="mt-5 text-[15px] text-white/70"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.38, ease: EASE }}
        >
          {greeting}
        </motion.p>
        {name && (
          <motion.p
            className="font-display mt-0.5 text-[26px] leading-tight text-white sm:text-[32px]"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.46, ease: EASE }}
          >
            {name}
          </motion.p>
        )}
      </motion.div>
    )}
  </AnimatePresence>
);

import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';

interface SplashScreenProps {
  onFinish: () => void;
  /** Tempo mínimo na tela (ms). Some assim que esse tempo passa e o login foi verificado. */
  durationMs?: number;
  ready?: boolean;
}

/** Abertura curta: o logo aparece, uma linha fina carrega e a tela se dissolve. */
export const SplashScreen: React.FC<SplashScreenProps> = ({ onFinish, durationMs = 900, ready = true }) => {
  const [minTimePassed, setMinTimePassed] = useState(false);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const t = setTimeout(() => setMinTimePassed(true), durationMs);
    return () => clearTimeout(t);
  }, [durationMs]);

  useEffect(() => {
    if (minTimePassed && ready) setVisible(false);
  }, [minTimePassed, ready]);

  return (
    <AnimatePresence onExitComplete={onFinish}>
      {visible && (
        <motion.div
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-cream"
          exit={{ opacity: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          role="status"
          aria-label="Carregando NutriClinical"
        >
          <motion.img
            src="/brand/logo-128.webp"
            srcSet="/brand/logo-128.webp 1x, /brand/logo-256.webp 2x"
            alt=""
            width={88}
            height={88}
            className="h-[88px] w-[88px]"
            initial={{ opacity: 0, scale: 0.92, filter: 'blur(6px)' }}
            animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          />
          <motion.div
            className="font-display mt-5 text-[26px] tracking-tight text-ink"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          >
            Nutri<span className="text-brand-600">Clinical</span>
          </motion.div>
          <div className="mt-7 h-px w-28 overflow-hidden rounded-full bg-slate-200">
            <motion.div
              className="h-full w-full origin-left bg-brand-600"
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: durationMs / 1000, ease: [0.65, 0, 0.35, 1] }}
            />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

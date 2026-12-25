import React from 'react';

/** Fundo do app: creme quente com uma luz muito suave no topo (sem manchas coloridas). */
export const BackgroundDecoration: React.FC = () => (
  <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-cream print:hidden">
    <div className="absolute inset-x-0 top-0 h-[520px] bg-[radial-gradient(60%_100%_at_50%_0%,rgb(63_128_112/0.07),transparent_70%)]" />
  </div>
);

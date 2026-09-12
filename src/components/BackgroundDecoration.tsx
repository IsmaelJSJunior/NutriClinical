import React from 'react';

interface BackgroundDecorationProps {
  bgImage?: string;
}

export const BackgroundDecoration: React.FC<BackgroundDecorationProps> = () => {
  return (
    <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden print:hidden w-full h-full bg-[#f8fafc]">
      {/* 1. Rich Organic Mesh Gradients (Lively & Natural) */}
      <div className="absolute -top-[20%] -left-[10%] w-[65vw] h-[65vw] max-w-[850px] max-h-[850px] rounded-full bg-gradient-to-br from-emerald-300/35 via-teal-200/25 to-transparent blur-3xl" />
      <div className="absolute top-[30%] -right-[15%] w-[60vw] h-[60vw] max-w-[750px] max-h-[750px] rounded-full bg-gradient-to-bl from-green-300/30 via-emerald-200/20 to-transparent blur-3xl" />
      <div className="absolute top-[70%] left-[5%] w-[55vw] h-[55vw] max-w-[700px] max-h-[700px] rounded-full bg-gradient-to-tr from-teal-200/30 via-emerald-100/25 to-transparent blur-3xl" />
      <div className="absolute top-[10%] left-[40%] w-[45vw] h-[45vw] max-w-[600px] max-h-[600px] rounded-full bg-gradient-to-r from-amber-200/20 via-emerald-200/15 to-transparent blur-3xl" />

      {/* 2. Soft Ambient Radial Light Overlay */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(16,185,129,0.08)_0%,transparent_65%)]" />

      {/* 3. Subtle Modern Geometric Micro-Grid Pattern */}
      <div 
        className="absolute inset-0 opacity-[0.035]" 
        style={{
          backgroundImage: `radial-gradient(#059669 1px, transparent 1px)`,
          backgroundSize: '32px 32px'
        }}
      />
    </div>
  );
};

import { PatientPhoto } from '../types';

/** Desenha uma silhueta simples (não é foto de ninguém) para testar o envio de fotos. */
function drawSilhouette(label: string, hue: number): string {
  const canvas = document.createElement('canvas');
  canvas.width = 600;
  canvas.height = 800;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const bg = ctx.createLinearGradient(0, 0, 0, 800);
  bg.addColorStop(0, `hsl(${hue} 30% 94%)`);
  bg.addColorStop(1, `hsl(${hue} 28% 82%)`);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 600, 800);

  const side = label.startsWith('Perfil');
  ctx.strokeStyle = ctx.fillStyle = `hsl(${hue} 26% 38%)`;
  ctx.lineCap = ctx.lineJoin = 'round';
  const line = (width: number, points: number[][]) => {
    ctx.lineWidth = width;
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  };

  ctx.beginPath();
  ctx.arc(300, 150, 52, 0, Math.PI * 2);
  ctx.fill();
  line(34, [[300, 190], [300, 250]]);
  if (side) {
    line(92, [[300, 280], [300, 430]]);
    line(58, [[300, 440], [300, 660]]);
  } else {
    line(110, [[285, 285], [285, 420], [315, 420], [315, 285]]);
    line(34, [[222, 265], [196, 380], [190, 465]]);
    line(34, [[378, 265], [404, 380], [410, 465]]);
    line(54, [[268, 450], [262, 660]]);
    line(54, [[332, 450], [338, 660]]);
  }

  ctx.textAlign = 'center';
  ctx.font = '600 30px Inter, sans-serif';
  ctx.fillText(`${label} · imagem de teste`, 300, 755);
  return canvas.toDataURL('image/jpeg', 0.75);
}

export function createTestPhotos(): PatientPhoto[] {
  const hue = Math.floor(Math.random() * 360);
  return ['Frente', 'Costas', 'Perfil Direito', 'Perfil Esquerdo'].map((label, i) => ({
    id: `photo_${Date.now()}_t${i}${Math.random().toString(36).substring(2, 6)}`,
    label,
    dataUrl: drawSilhouette(label, hue),
    date: new Date().toISOString(),
  }));
}

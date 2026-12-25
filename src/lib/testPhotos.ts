import { PatientPhoto } from '../types';

/**
 * Ilustrações de corpo humano para o botão "Dados fictícios".
 * São desenhadas na hora (não são fotos de ninguém) e servem só para testar as fotos.
 */
type Point = [number, number];

const SKINS = [
  ['#f3cdb0', '#d9a682'],
  ['#e3b08c', '#c48a64'],
  ['#c48b62', '#a06a45'],
  ['#8f5d3f', '#6d432b'],
];
const HAIRS = ['#2b211d', '#4a3124', '#6e4a30', '#1f1c1f'];
const OUTFITS = [
  ['#2f5d54', '#24483f'],
  ['#3d5673', '#2f445c'],
  ['#5c4a6b', '#483955'],
  ['#4a5259', '#383f45'],
];

const pick = <T,>(list: T[]): T => list[Math.floor(Math.random() * list.length)];

/** Contorno fechado e suave passando por todos os pontos. */
function smooth(points: Point[]): Path2D {
  const path = new Path2D();
  const n = points.length;
  const at = (i: number) => points[(i + n) % n];
  path.moveTo(...at(0));
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    path.bezierCurveTo(
      p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6,
      p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6,
      p2[0], p2[1]
    );
  }
  path.closePath();
  return path;
}

const mirror = (points: Point[]): Point[] => points.map(([x, y]) => [-x, y]);

function drawBody(label: string, female: boolean, skin: string[], hair: string, outfit: string[]): string {
  const canvas = document.createElement('canvas');
  canvas.width = 600;
  canvas.height = 800;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Fundo de estúdio
  const bg = ctx.createLinearGradient(0, 0, 0, 800);
  bg.addColorStop(0, '#f4f3ef');
  bg.addColorStop(0.86, '#e6e4dd');
  bg.addColorStop(0.9, '#d8d5cc');
  bg.addColorStop(1, '#e2dfd7');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 600, 800);

  ctx.translate(300, 52);
  const shadow = ctx.createRadialGradient(0, 0, 4, 0, 0, 110);
  shadow.addColorStop(0, 'rgba(40,35,30,.34)');
  shadow.addColorStop(1, 'rgba(40,35,30,0)');
  ctx.save();
  ctx.translate(0, 688);
  ctx.scale(1, 0.14);
  ctx.fillStyle = shadow;
  ctx.fillRect(-120, -120, 240, 240);
  ctx.restore();

  const shade = (half: number) => {
    const g = ctx.createLinearGradient(-half, 0, half, 0);
    g.addColorStop(0, skin[1]);
    g.addColorStop(0.35, skin[0]);
    g.addColorStop(0.65, skin[0]);
    g.addColorStop(1, skin[1]);
    return g;
  };
  const cloth = (half: number) => {
    const g = ctx.createLinearGradient(-half, 0, half, 0);
    g.addColorStop(0, outfit[1]);
    g.addColorStop(0.4, outfit[0]);
    g.addColorStop(0.6, outfit[0]);
    g.addColorStop(1, outfit[1]);
    return g;
  };
  const line = (points: Point[], width = 2, color = skin[1]) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    ctx.quadraticCurveTo(...points[1], ...points[2]);
    ctx.stroke();
  };

  if (label.startsWith('Perfil')) {
    // Desenhado olhando para a direita; o outro perfil é o espelho
    if (label === 'Perfil Esquerdo') ctx.scale(-1, 1);
    const c = female ? 3 : 0;
    const body = smooth([
      [12, 84], [13, 108], [22, 126], [36 + c, 158], [41 + c, 184], [35, 214], [29, 258], [33, 300], [30, 344],
      [37, 392], [34, 448], [27, 500], [25, 526], [21, 566], [11, 622], [9, 652], [24, 670], [48, 680], [46, 689],
      [12, 689], [-20, 689], [-23, 674], [-13, 648], [-19, 606], [-31, 560], [-19, 510], [-28, 450],
      [-36, 396], [-43 - c, 354], [-38 - c, 316], [-27, 270], [-30, 226], [-40, 180], [-36, 142], [-23, 114], [-21, 84],
    ]);
    ctx.fillStyle = shade(52);
    ctx.fill(body);
    ctx.save();
    ctx.clip(body);
    ctx.fillStyle = cloth(52);
    ctx.fill(smooth([[-60, 150], [-30, 138], [-8, 150], [14, 150], [30, 142], [70, 170], [70, 300], [0, 304], [-70, 300]]));
    ctx.fillRect(-80, 286, 160, 118);
    ctx.fillStyle = 'rgba(0,0,0,.16)';
    ctx.fillRect(-80, 286, 160, 5);
    ctx.fillRect(-80, 401, 160, 3);
    ctx.restore();

    const head = smooth([
      [-4, 0], [18, 5], [31, 20], [34, 38], [35, 47], [43, 60], [36, 65], [38, 72], [36, 78], [35, 88], [24, 95],
      [6, 90], [-14, 88], [-34, 70], [-40, 44], [-30, 14],
    ]);
    ctx.fillStyle = shade(46);
    ctx.fill(head);
    ctx.fillStyle = hair;
    ctx.fill(
      female
        ? smooth([[-4, -5], [20, 0], [33, 18], [24, 25], [8, 32], [2, 50], [-6, 74], [-16, 104], [-32, 128], [-46, 112], [-47, 70], [-45, 32], [-30, 6]])
        : smooth([[-4, -5], [20, 0], [34, 20], [22, 22], [8, 30], [4, 46], [-6, 50], [-14, 66], [-26, 82], [-40, 66], [-44, 38], [-32, 8]])
    );
    ctx.fillStyle = skin[1];
    ctx.beginPath();
    ctx.ellipse(-3, 54, 5, 9, -0.15, 0, Math.PI * 2);
    ctx.fill();
    line([[23, 40], [28, 37], [32, 39]], 2.4, hair);
    ctx.fillStyle = '#2d2420';
    ctx.beginPath();
    ctx.ellipse(28, 47, 2, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    line([[29, 74], [33, 75], [37, 73]], 1.8, '#a65f52');

    const k = female ? 0.86 : 1;
    const arm = smooth(
      ([
        [-4, 134], [14, 144], [19, 172], [15, 214], [14, 250], [21, 296], [23, 338], [30, 362], [29, 386], [20, 404],
        [11, 392], [9, 362], [8, 338], [-2, 300], [-10, 258], [-17, 214], [-21, 172], [-17, 146],
      ] as Point[]).map(([x, y]) => [x * k - 4, y])
    );
    ctx.save();
    ctx.shadowColor = 'rgba(40,20,10,.35)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 5;
    ctx.fillStyle = shade(30);
    ctx.fill(arm);
    ctx.restore();
    return canvas.toDataURL('image/jpeg', 0.85);
  }

  // Frente e costas
  const back = label === 'Costas';
  const s = female ? 0.86 : 1; // ombros e braços
  const waist = female ? 53 : 62;
  const hip = female ? 72 : 67;
  const side: Point[] = [
    [19, 84], [20, 106], [40 * s, 120], [74 * s, 130], [84 * s, 150], [77 * s, 186], [female ? 62 : 72, 222],
    [waist, 264], [hip - 5, 306], [hip, 346], [hip - 1, 394], [62, 450], [51, 504], [53, 548], [47, 598], [34, 648],
    [38, 672], [45, 685], [30, 690], [15, 686], [16, 664], [17, 646], [15, 598], [11, 548], [15, 504], [9, 456], [3, 414],
  ];
  const torso = smooth([...side, [0, 404], ...mirror(side).reverse()]);
  const arm: Point[] = ([
    [66, 129], [90, 134], [104, 154], [107, 188], [105, 226], [110, 262], [117, 298], [117, 338], [124, 362], [121, 390],
    [112, 408], [104, 398], [105, 380], [101, 362], [103, 340], [96, 300], [89, 264], [84, 226], [80, 186], [70, 150],
  ] as Point[]).map(([x, y]) => [x * s + (female ? 1 : 0), y]);

  [arm, mirror(arm)].forEach((a, i) => {
    const xs = a.map(([x]) => x);
    const [min, max] = [Math.min(...xs), Math.max(...xs)];
    const g = ctx.createLinearGradient(min, 0, max, 0);
    g.addColorStop(i ? 0 : 1, skin[1]);
    g.addColorStop(0.5, skin[0]);
    g.addColorStop(i ? 1 : 0, skin[0]);
    ctx.fillStyle = g;
    ctx.fill(smooth(a));
  });
  ctx.fillStyle = shade(130);
  ctx.fill(torso);

  ctx.save();
  ctx.clip(torso);
  // Sombra entre as pernas e volume dos joelhos
  [-1, 1].forEach((d) => {
    line([[d * 24, 498], [d * 33, back ? 506 : 516], [d * 43, 498]], 2.5);
    line([[d * 22, 560], [d * 26, 590], [d * 23, 618]], 2);
  });
  // Regata e short
  ctx.fillStyle = cloth(84);
  const neck = back ? 128 : 152;
  ctx.fill(
    smooth([
      [-52 * s, 108], [-36 * s, 112], [-24 * s, neck - 10], [0, neck], [24 * s, neck - 10], [36 * s, 112], [52 * s, 108],
      [62 * s, 150], [82 * s, 190], [90, 240], [90, 300], [0, 304], [-90, 300], [-90, 240], [-82 * s, 190], [-62 * s, 150],
    ])
  );
  ctx.fillRect(-100, 286, 200, 118);
  ctx.fillStyle = 'rgba(0,0,0,.16)';
  ctx.fillRect(-100, 286, 200, 5);
  ctx.fillRect(-100, 401, 200, 3);
  ctx.restore();
  line([[0, 368], [1, 386], [0, 402]], 2.5, outfit[1]);
  if (back) line([[0, 150], [2, 210], [0, 270]], 2.5, outfit[1]);
  else [-1, 1].forEach((d) => line([[d * 12, 125], [d * 24, 121], [d * 34, 120]], 2));

  // Cabeça
  if (female && !back) {
    ctx.fillStyle = hair;
    ctx.fill(smooth([[0, -6], [30, 4], [40, 36], [40, 80], [44, 118], [26, 126], [0, 90], [-26, 126], [-44, 118], [-40, 80], [-40, 36], [-30, 4]]));
    ctx.fillStyle = shade(30);
    ctx.fill(smooth([[-17, 80], [17, 80], [19, 106], [30, 118], [0, 128], [-30, 118], [-19, 106]]));
  }
  ctx.fillStyle = skin[1];
  [-1, 1].forEach((d) => {
    ctx.beginPath();
    ctx.ellipse(d * 34, 50, 5, 10, d * 0.15, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.fillStyle = 'rgba(60,30,15,.2)';
  if (!back) ctx.fill(smooth([[-18, 86], [18, 86], [17, 100], [0, 107], [-17, 100]]));
  ctx.fillStyle = shade(42);
  ctx.fill(smooth([[0, 0], [24, 8], [34, 34], [32, 60], [21, 84], [0, 94], [-21, 84], [-32, 60], [-34, 34], [-24, 8]]));

  ctx.fillStyle = hair;
  if (back) {
    ctx.fill(
      female
        ? smooth([[0, -6], [30, 4], [40, 36], [40, 80], [38, 120], [20, 138], [0, 142], [-20, 138], [-38, 120], [-40, 80], [-40, 36], [-30, 4]])
        : smooth([[0, -6], [28, 3], [38, 34], [33, 62], [20, 80], [0, 84], [-20, 80], [-33, 62], [-38, 34], [-28, 3]])
    );
  } else {
    ctx.fill(
      female
        ? smooth([[0, -6], [28, 3], [39, 34], [35, 56], [26, 28], [6, 15], [-14, 24], [-30, 40], [-36, 56], [-39, 34], [-28, 3]])
        : smooth([[0, -6], [27, 2], [37, 28], [34, 44], [28, 26], [12, 18], [-12, 17], [-28, 26], [-34, 44], [-37, 28], [-27, 2]])
    );
    [-1, 1].forEach((d) => {
      line([[d * 8, 41], [d * 14, 37], [d * 21, 41]], 2.6, hair);
      ctx.fillStyle = '#2d2420';
      ctx.beginPath();
      ctx.ellipse(d * 14, 48, 3, 2.6, 0, 0, Math.PI * 2);
      ctx.fill();
    });
    line([[-4, 63], [0, 66], [4, 63]], 2);
    line([[-9, 74], [0, 79], [9, 74]], 2.4, '#a65f52');
  }
  return canvas.toDataURL('image/jpeg', 0.85);
}

export function createTestPhotos(female: boolean): PatientPhoto[] {
  const skin = pick(SKINS);
  const hair = pick(HAIRS);
  const outfit = pick(OUTFITS);
  return ['Frente', 'Costas', 'Perfil Direito', 'Perfil Esquerdo'].map((label, i) => ({
    id: `photo_${Date.now()}_t${i}${Math.random().toString(36).substring(2, 6)}`,
    label,
    dataUrl: drawBody(label, female, skin, hair, outfit),
    date: new Date().toISOString(),
  }));
}

import sharp from 'sharp';
import fs from 'fs';
import path from 'path';

// Healthy Life Green Heart SVG (Coração Verde Puro - Sem Folhas)
// Features:
// - Maximized heart filling 92% of the canvas for instant visibility in tabs (16x16 / 32x32)
// - No leaves on top (pure heart silhouette requested by user)
// - Bold, thick ECG vitality heartbeat line for maximum clarity and contrast
// - Ultra-vibrant emerald gradient with soft gloss for premium aesthetics
const svgHealthyHeart = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="100%" height="100%">
  <defs>
    <!-- Ultra-vibrant Emerald Gradient -->
    <linearGradient id="heartGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#34D399" />
      <stop offset="25%" stop-color="#10B981" />
      <stop offset="70%" stop-color="#059669" />
      <stop offset="100%" stop-color="#047857" />
    </linearGradient>

    <!-- Deep Ambient Glow Shadow -->
    <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="16" stdDeviation="18" flood-color="#064E3B" flood-opacity="0.35" />
    </filter>
  </defs>

  <!-- Maximized Bold Heart without leaves -->
  <g filter="url(#shadow)">
    <!-- Heart Path: Fully fills the canvas for maximum visibility -->
    <path d="M 256, 475
             C 232, 452 48, 330 18, 218
             C -10, 114 68, 32 170, 32
             C 218, 32 248, 62 256, 85
             C 264, 62 294, 32 342, 32
             C 444, 32 522, 114 494, 218
             C 464, 330 280, 452 256, 475 Z" 
          fill="url(#heartGrad)" />

    <!-- Soft Glossy Curve on Upper-Left Shoulder -->
    <path d="M 65, 185 C 50, 130 92, 60 162, 48 C 120, 72 82, 125 76, 185 Z" 
          fill="#FFFFFF" opacity="0.32" />

    <!-- Maximized Bold Vitality ECG Rhythm Pulse Line -->
    <path d="M 68, 256 
             L 160, 256 
             L 196, 205 
             L 230, 315 
             L 272, 150 
             L 314, 355 
             L 344, 256 
             L 444, 256" 
          fill="none" 
          stroke="#FFFFFF" 
          stroke-width="38" 
          stroke-linecap="round" 
          stroke-linejoin="round" />
  </g>
</svg>`;

const outDir = path.resolve('public');

async function generateFavicons() {
  console.log('Generating Healthy Green Heart Favicons...');
  const svgBuffer = Buffer.from(svgHealthyHeart);

  // 1. Vector SVG favicon (highest quality, sharp on all devices)
  fs.writeFileSync(path.join(outDir, 'favicon.svg'), svgHealthyHeart);
  console.log('✓ Created public/favicon.svg');

  // 2. High-res 512x512 PNG
  const p512 = await sharp(svgBuffer).resize(512, 512).png().toBuffer();
  fs.writeFileSync(path.join(outDir, 'favicon.png'), p512);
  console.log('✓ Created public/favicon.png (512x512)');

  // 3. Apple Touch Icon 180x180
  const p180 = await sharp(svgBuffer).resize(180, 180).png().toBuffer();
  fs.writeFileSync(path.join(outDir, 'apple-touch-icon.png'), p180);
  console.log('✓ Created public/apple-touch-icon.png (180x180)');

  // 4. Standard 32x32 Favicon
  const p32 = await sharp(svgBuffer).resize(32, 32).png().toBuffer();
  fs.writeFileSync(path.join(outDir, 'favicon-32x32.png'), p32);
  console.log('✓ Created public/favicon-32x32.png (32x32)');

  // 5. Standard 16x16 Favicon
  const p16 = await sharp(svgBuffer).resize(16, 16).png().toBuffer();
  fs.writeFileSync(path.join(outDir, 'favicon-16x16.png'), p16);
  console.log('✓ Created public/favicon-16x16.png (16x16)');

  // 6. Favicon 48x48 for Windows/Browsers
  const p48 = await sharp(svgBuffer).resize(48, 48).png().toBuffer();

  // 7. Multi-size ICO file (16x16, 32x32, 48x48)
  const images = [
    { width: 16, height: 16, buffer: p16 },
    { width: 32, height: 32, buffer: p32 },
    { width: 48, height: 48, buffer: p48 }
  ];

  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // Reserved
  header.writeUInt16LE(1, 2); // Type 1 = ICO
  header.writeUInt16LE(images.length, 4); // Number of images

  let offset = 6 + (images.length * 16);
  const entryBuffers = [];
  const dataBuffers = [];

  for (const img of images) {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(img.width, 0);
    entry.writeUInt8(img.height, 1);
    entry.writeUInt8(0, 2); // Colors (0 = no palette)
    entry.writeUInt8(0, 3); // Reserved
    entry.writeUInt16LE(1, 4); // Color planes
    entry.writeUInt16LE(32, 6); // Bits per pixel
    entry.writeUInt32LE(img.buffer.length, 8); // Size of image data
    entry.writeUInt32LE(offset, 12); // Offset of image data
    entryBuffers.push(entry);
    dataBuffers.push(img.buffer);
    offset += img.buffer.length;
  }

  const icoBuffer = Buffer.concat([header, ...entryBuffers, ...dataBuffers]);
  fs.writeFileSync(path.join(outDir, 'favicon.ico'), icoBuffer);
  console.log('✓ Created public/favicon.ico (16, 32, 48px multi-layer ICO)');

  // Clean up temporary test file if present
  if (fs.existsSync(path.resolve('scripts/test_svg.mjs'))) {
    fs.unlinkSync(path.resolve('scripts/test_svg.mjs'));
  }

  console.log('All favicons successfully generated!');
}

generateFavicons().catch(console.error);

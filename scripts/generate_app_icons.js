const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// Ensure assets directory exists
const assetsDir = path.join(__dirname, '..', 'assets');
if (!fs.existsSync(assetsDir)) {
  fs.mkdirSync(assetsDir, { recursive: true });
}

// 1. Generate master vector SVG for ExpenseHub
const svgContent = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
  <defs>
    <!-- Background Gradient -->
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0F172A" />
      <stop offset="50%" stop-color="#1E1B4B" />
      <stop offset="100%" stop-color="#090D16" />
    </linearGradient>

    <!-- Brand Vibrant Gradient -->
    <linearGradient id="hubGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#818CF8" />
      <stop offset="45%" stop-color="#4F46E5" />
      <stop offset="100%" stop-color="#10B981" />
    </linearGradient>

    <!-- Emerald Asset Gradient -->
    <linearGradient id="emeraldGrad" x1="0%" y1="100%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#059669" />
      <stop offset="100%" stop-color="#34D399" />
    </linearGradient>

    <!-- Coral Highlight Gradient -->
    <linearGradient id="coralGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#F43F5E" />
      <stop offset="100%" stop-color="#FB7185" />
    </linearGradient>

    <!-- Ambient Outer Glow -->
    <radialGradient id="ambientGlow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#6366F1" stop-opacity="0.35" />
      <stop offset="70%" stop-color="#10B981" stop-opacity="0.12" />
      <stop offset="100%" stop-color="#000000" stop-opacity="0" />
    </radialGradient>

    <!-- Drop Shadow Filter -->
    <filter id="hubShadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="16" stdDeviation="24" flood-color="#000000" flood-opacity="0.6" />
    </filter>
  </defs>

  <!-- Background Base Canvas -->
  <rect width="1024" height="1024" rx="224" fill="url(#bgGrad)" />

  <!-- Ambient Glow Behind Icon -->
  <circle cx="512" cy="512" r="420" fill="url(#ambientGlow)" />

  <!-- Outer Orbit Rings -->
  <circle cx="512" cy="512" r="360" fill="none" stroke="#334155" stroke-width="3" stroke-dasharray="16 12" opacity="0.6" />
  <circle cx="512" cy="512" r="300" fill="none" stroke="#4F46E5" stroke-width="4" opacity="0.3" />

  <!-- Floating Collaboration Nodes -->
  <circle cx="280" cy="280" r="28" fill="url(#emeraldGrad)" filter="url(#hubShadow)" />
  <text x="280" y="290" font-family="Arial, sans-serif" font-size="28" font-weight="900" fill="#FFFFFF" text-anchor="middle">₹</text>

  <circle cx="744" cy="280" r="28" fill="url(#coralGrad)" filter="url(#hubShadow)" />
  <text x="744" y="290" font-family="Arial, sans-serif" font-size="28" font-weight="900" fill="#FFFFFF" text-anchor="middle">⇄</text>

  <circle cx="512" cy="760" r="30" fill="url(#hubGrad)" filter="url(#hubShadow)" />
  <text x="512" y="772" font-family="Arial, sans-serif" font-size="28" font-weight="900" fill="#FFFFFF" text-anchor="middle">0</text>

  <!-- Connector Arc Lines to Hub Center -->
  <path d="M 280 280 Q 380 400 512 512" fill="none" stroke="#10B981" stroke-width="6" stroke-linecap="round" opacity="0.7" />
  <path d="M 744 280 Q 644 400 512 512" fill="none" stroke="#F43F5E" stroke-width="6" stroke-linecap="round" opacity="0.7" />
  <path d="M 512 760 Q 512 620 512 512" fill="none" stroke="#6366F1" stroke-width="6" stroke-linecap="round" opacity="0.7" />

  <!-- Central Monogram: Stylized 'E' & 'H' Interchange -->
  <g filter="url(#hubShadow)">
    <!-- Main Hub Hexagon Card -->
    <rect x="332" y="332" width="360" height="360" rx="64" fill="#FFFFFF" stroke="#0F172A" stroke-width="12" />

    <!-- 'E' Structure (Left) -->
    <rect x="382" y="392" width="36" height="240" rx="18" fill="url(#hubGrad)" />
    <!-- Top Bar -->
    <rect x="382" y="392" width="130" height="32" rx="16" fill="url(#hubGrad)" />
    <!-- Middle Bar (Bridge to H) -->
    <rect x="382" y="496" width="260" height="32" rx="16" fill="url(#hubGrad)" />
    <!-- Bottom Bar -->
    <rect x="382" y="600" width="130" height="32" rx="16" fill="url(#hubGrad)" />

    <!-- 'H' Structure (Right) -->
    <rect x="606" y="392" width="36" height="240" rx="18" fill="url(#emeraldGrad)" />

    <!-- Glowing Center Hub Node -->
    <circle cx="512" cy="512" r="32" fill="#FFFFFF" stroke="#0F172A" stroke-width="8" />
    <circle cx="512" cy="512" r="18" fill="url(#hubGrad)" />
  </g>
</svg>`;

fs.writeFileSync(path.join(assetsDir, 'icon.svg'), svgContent, 'utf8');
console.log('✓ Created assets/icon.svg');

// 2. Pure Node.js PNG encoder helper
function createPNG(width, height, pixelShader) {
  // RGBA buffer with filter byte per scanline
  const rowBytes = width * 4;
  const rawData = Buffer.alloc(height * (1 + rowBytes));

  for (let y = 0; y < height; y++) {
    const rowOffset = y * (1 + rowBytes);
    rawData[rowOffset] = 0; // Filter: None

    for (let x = 0; x < width; x++) {
      const [r, g, b, a] = pixelShader(x / width, y / height, x, y, width, height);
      const pixelOffset = rowOffset + 1 + x * 4;
      rawData[pixelOffset] = r;
      rawData[pixelOffset + 1] = g;
      rawData[pixelOffset + 2] = b;
      rawData[pixelOffset + 3] = a;
    }
  }

  const deflated = zlib.deflateSync(rawData, { level: 9 });

  // PNG structure
  function makeChunk(type, data) {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);

    const typeAndData = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = crc32(typeAndData);
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc >>> 0, 0);

    return Buffer.concat([len, typeAndData, crcBuf]);
  }

  // CRC32 table & calculator
  function crc32(buf) {
    let table = crc32.table;
    if (!table) {
      table = crc32.table = new Uint32Array(256);
      for (let i = 0; i < 256; i++) {
        let c = i;
        for (let k = 0; k < 8; k++) {
          c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        }
        table[i] = c;
      }
    }
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      c = table[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  // IHDR
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // 8-bit depth
  ihdr[9] = 6; // Color type 6 (RGBA)
  ihdr[10] = 0; // Compression Deflate
  ihdr[11] = 0; // Filter
  ihdr[12] = 0; // Interlace: None

  const header = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdrChunk = makeChunk('IHDR', ihdr);
  const idatChunk = makeChunk('IDAT', deflated);
  const iendChunk = makeChunk('IEND', Buffer.alloc(0));

  return Buffer.concat([header, ihdrChunk, idatChunk, iendChunk]);
}

// 3. Pixel rendering function for ExpenseHub Icon
function renderExpenseHubIcon(u, v, x, y, width, height, isAdaptive = false) {
  const cx = 0.5;
  const cy = 0.5;
  const dx = u - cx;
  const dy = v - cy;
  const dist = Math.sqrt(dx * dx + dy * dy);

  // If standard icon (not adaptive), render squircle mask
  if (!isAdaptive) {
    const cornerRadius = 0.22;
    const ax = Math.abs(dx);
    const ay = Math.abs(dy);
    const cornerX = 0.5 - cornerRadius;
    const cornerY = 0.5 - cornerRadius;

    if (ax > cornerX && ay > cornerY) {
      const cDist = Math.sqrt((ax - cornerX) ** 2 + (ay - cornerY) ** 2);
      if (cDist > cornerRadius) {
        return [0, 0, 0, 0]; // Transparent outside squircle
      }
    }
  }

  // Background Gradient: Deep slate / indigo
  const bgT = (u + v) * 0.5;
  let r = Math.round(15 * (1 - bgT) + 30 * bgT);
  let g = Math.round(23 * (1 - bgT) + 27 * bgT);
  let b = Math.round(42 * (1 - bgT) + 75 * bgT);
  let a = 255;

  // Ambient radial glow in center
  if (dist < 0.42) {
    const glow = (1 - dist / 0.42) * 0.45;
    r = Math.min(255, r + Math.round(99 * glow));
    g = Math.min(255, g + Math.round(102 * glow));
    b = Math.min(255, b + Math.round(241 * glow));
  }

  // Central Card: [x: 0.32 to 0.68, y: 0.32 to 0.68]
  const cardLeft = 0.32;
  const cardRight = 0.68;
  const cardTop = 0.32;
  const cardBottom = 0.68;
  const cardRadius = 0.07;

  const inCardX = u >= cardLeft && u <= cardRight;
  const inCardY = v >= cardTop && v <= cardBottom;

  if (inCardX && inCardY) {
    const cax = Math.abs(u - 0.5);
    const cay = Math.abs(v - 0.5);
    const halfW = 0.18;
    const halfH = 0.18;
    const innerCornerX = halfW - cardRadius;
    const innerCornerY = halfH - cardRadius;

    let insideCard = true;
    if (cax > innerCornerX && cay > innerCornerY) {
      const cd = Math.sqrt((cax - innerCornerX) ** 2 + (cay - innerCornerY) ** 2);
      if (cd > cardRadius) {
        insideCard = false;
      }
    }

    if (insideCard) {
      // White Card Surface
      r = 255;
      g = 255;
      b = 255;

      // Card Border check (thickness ~ 0.012)
      const borderThick = 0.012;
      let isBorder = false;
      if (
        u < cardLeft + borderThick ||
        u > cardRight - borderThick ||
        v < cardTop + borderThick ||
        v > cardBottom - borderThick
      ) {
        isBorder = true;
      } else if (cax > innerCornerX && cay > innerCornerY) {
        const cd = Math.sqrt((cax - innerCornerX) ** 2 + (cay - innerCornerY) ** 2);
        if (cd > cardRadius - borderThick) isBorder = true;
      }

      if (isBorder) {
        r = 15;
        g = 23;
        b = 42; // Dark ink border
      } else {
        // Glyphs inside White Card:
        // 1. Left Vertical Pillar of E: [x: 0.37 to 0.41, y: 0.38 to 0.62]
        const inLeftPillar = u >= 0.37 && u <= 0.41 && v >= 0.38 && v <= 0.62;
        // 2. Right Vertical Pillar of H: [x: 0.59 to 0.63, y: 0.38 to 0.62]
        const inRightPillar = u >= 0.59 && u <= 0.63 && v >= 0.38 && v <= 0.62;
        // 3. Top Horizontal of E: [x: 0.37 to 0.51, y: 0.38 to 0.42]
        const inTopBar = u >= 0.37 && u <= 0.51 && v >= 0.38 && v <= 0.42;
        // 4. Middle Cross Bridge: [x: 0.37 to 0.63, y: 0.48 to 0.52]
        const inMidBridge = u >= 0.37 && u <= 0.63 && v >= 0.48 && v <= 0.52;
        // 5. Bottom Horizontal of E: [x: 0.37 to 0.51, y: 0.58 to 0.62]
        const inBottomBar = u >= 0.37 && u <= 0.51 && v >= 0.58 && v <= 0.62;

        if (inLeftPillar || inTopBar || inBottomBar || inMidBridge) {
          // Electric Indigo Gradient
          const t = (u - 0.37) / 0.26;
          r = Math.round(99 * (1 - t) + 79 * t);
          g = Math.round(102 * (1 - t) + 70 * t);
          b = Math.round(241 * (1 - t) + 229 * t);
        }

        if (inRightPillar) {
          // Emerald Green Gradient for H right pillar
          const t = (v - 0.38) / 0.24;
          r = Math.round(16 * (1 - t) + 5 * t);
          g = Math.round(185 * (1 - t) + 150 * t);
          b = Math.round(129 * (1 - t) + 105 * t);
        }

        // Center Node circle [center: (0.5, 0.5), radius: 0.035]
        const cdist = Math.sqrt((u - 0.5) ** 2 + (v - 0.5) ** 2);
        if (cdist <= 0.035) {
          if (cdist > 0.026) {
            r = 15;
            g = 23;
            b = 42; // Node dark outline
          } else if (cdist > 0.020) {
            r = 255;
            g = 255;
            b = 255; // Node white halo
          } else {
            // Emerald center core
            r = 16;
            g = 185;
            b = 129;
          }
        }
      }
    }
  }

  // Floating nodes outside the card
  // Top-Left Emerald Token: (0.28, 0.28), radius: 0.032
  const tlDist = Math.sqrt((u - 0.28) ** 2 + (v - 0.28) ** 2);
  if (tlDist <= 0.032) {
    if (tlDist > 0.028) {
      r = 15;
      g = 23;
      b = 42;
    } else {
      r = 16;
      g = 185;
      b = 129;
    }
  }

  // Top-Right Coral Token: (0.72, 0.28), radius: 0.032
  const trDist = Math.sqrt((u - 0.72) ** 2 + (v - 0.28) ** 2);
  if (trDist <= 0.032) {
    if (trDist > 0.028) {
      r = 15;
      g = 23;
      b = 42;
    } else {
      r = 239;
      g = 68;
      b = 68;
    }
  }

  return [r, g, b, a];
}

// 4. Generate all required icon files
console.log('Generating high-resolution ExpenseHub app icons...');

// Master icon 1024x1024
const icon1024 = createPNG(1024, 1024, (u, v, x, y, w, h) =>
  renderExpenseHubIcon(u, v, x, y, w, h, false)
);
fs.writeFileSync(path.join(assetsDir, 'icon.png'), icon1024);
console.log('✓ Created assets/icon.png (1024x1024)');

// Adaptive icon (full bleed)
const adaptive1024 = createPNG(1024, 1024, (u, v, x, y, w, h) =>
  renderExpenseHubIcon(u, v, x, y, w, h, true)
);
fs.writeFileSync(path.join(assetsDir, 'adaptive-icon.png'), adaptive1024);
console.log('✓ Created assets/adaptive-icon.png (1024x1024)');

// Splash icon 512x512
const splash512 = createPNG(512, 512, (u, v, x, y, w, h) =>
  renderExpenseHubIcon(u, v, x, y, w, h, false)
);
fs.writeFileSync(path.join(assetsDir, 'splash-icon.png'), splash512);
console.log('✓ Created assets/splash-icon.png (512x512)');

// Favicon 64x64
const favicon64 = createPNG(64, 64, (u, v, x, y, w, h) =>
  renderExpenseHubIcon(u, v, x, y, w, h, false)
);
fs.writeFileSync(path.join(assetsDir, 'favicon.png'), favicon64);
console.log('✓ Created assets/favicon.png (64x64)');

console.log('All ExpenseHub app icons generated successfully!');


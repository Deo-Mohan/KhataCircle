const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const assetsDir = path.join(__dirname, '..', 'assets');

// 1. Create SVG vector hero illustration
const heroSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 360" width="600" height="360">
  <defs>
    <linearGradient id="cardGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#4F46E5" />
      <stop offset="60%" stop-color="#4338CA" />
      <stop offset="100%" stop-color="#1E1B4B" />
    </linearGradient>

    <linearGradient id="assetGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#10B981" />
      <stop offset="100%" stop-color="#059669" />
    </linearGradient>

    <linearGradient id="payGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#EF4444" />
      <stop offset="100%" stop-color="#DC2626" />
    </linearGradient>

    <linearGradient id="goldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FCD34D" />
      <stop offset="100%" stop-color="#F59E0B" />
    </linearGradient>

    <radialGradient id="glow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#6366F1" stop-opacity="0.25" />
      <stop offset="100%" stop-color="#000000" stop-opacity="0" />
    </radialGradient>

    <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#0F172A" flood-opacity="0.25" />
    </filter>
  </defs>

  <!-- Ambient Glow -->
  <circle cx="300" cy="180" r="160" fill="url(#glow)" />

  <!-- Dotted Connection Grid -->
  <path d="M 120 180 Q 200 130 300 170 T 480 180" fill="none" stroke="#CBD5E1" stroke-width="2.5" stroke-dasharray="8 6" />

  <!-- Floating Left User Node (You Received / Asset) -->
  <g filter="url(#shadow)" transform="translate(100, 140)">
    <circle cx="30" cy="30" r="28" fill="#FFFFFF" stroke="#0F172A" stroke-width="3" />
    <circle cx="30" cy="30" r="22" fill="#D1FAE5" />
    <text x="30" y="38" font-family="Arial, sans-serif" font-size="22" font-weight="900" fill="#059669" text-anchor="middle">👤</text>
    <rect x="-10" y="66" width="80" height="26" rx="8" fill="url(#assetGrad)" stroke="#0F172A" stroke-width="2" />
    <text x="30" y="83" font-family="Arial, sans-serif" font-size="11" font-weight="900" fill="#FFFFFF" text-anchor="middle">+₹1,250</text>
  </g>

  <!-- Central Smart Card (ExpenseHub) -->
  <g filter="url(#shadow)" transform="translate(210, 80)">
    <rect x="0" y="0" width="180" height="200" rx="20" fill="url(#cardGrad)" stroke="#0F172A" stroke-width="3.5" />

    <!-- Card Header Chip -->
    <rect x="20" y="24" width="36" height="28" rx="6" fill="url(#goldGrad)" stroke="#0F172A" stroke-width="2" />
    <circle cx="150" cy="38" r="10" fill="#10B981" />

    <!-- Card Logo / Title -->
    <text x="20" y="80" font-family="Arial, sans-serif" font-size="16" font-weight="900" fill="#FFFFFF" letter-spacing="1">EXPENSEHUB</text>
    <text x="20" y="98" font-family="Arial, sans-serif" font-size="11" font-weight="600" fill="#A5B4FC">Zero-Debt Split Engine</text>

    <!-- Balance Pill on Card -->
    <rect x="20" y="118" width="140" height="36" rx="10" fill="#FFFFFF" stroke="#0F172A" stroke-width="2" />
    <text x="32" y="141" font-family="Arial, sans-serif" font-size="12" font-weight="800" fill="#64748B">SETTLED</text>
    <text x="148" y="142" font-family="Arial, sans-serif" font-size="15" font-weight="900" fill="#10B981" text-anchor="end">₹0.00</text>

    <!-- Sparkle Stars -->
    <text x="24" y="184" font-family="Arial, sans-serif" font-size="12" fill="#FCD34D">✦ ✦ ✦</text>
    <text x="145" y="184" font-family="Arial, sans-serif" font-size="11" font-weight="900" fill="#A5B4FC">LOCAL</text>
  </g>

  <!-- Floating Right User Node (You Gave / Liability) -->
  <g filter="url(#shadow)" transform="translate(420, 140)">
    <circle cx="30" cy="30" r="28" fill="#FFFFFF" stroke="#0F172A" stroke-width="3" />
    <circle cx="30" cy="30" r="22" fill="#FEE2E2" />
    <text x="30" y="38" font-family="Arial, sans-serif" font-size="22" font-weight="900" fill="#EF4444" text-anchor="middle">👥</text>
    <rect x="-10" y="66" width="80" height="26" rx="8" fill="url(#payGrad)" stroke="#0F172A" stroke-width="2" />
    <text x="30" y="83" font-family="Arial, sans-serif" font-size="11" font-weight="900" fill="#FFFFFF" text-anchor="middle">-₹625</text>
  </g>

  <!-- Security Shield Badge Bottom Center -->
  <g filter="url(#shadow)" transform="translate(250, 260)">
    <rect x="0" y="0" width="100" height="30" rx="15" fill="#FFFFFF" stroke="#0F172A" stroke-width="2" />
    <text x="50" y="20" font-family="Arial, sans-serif" font-size="11" font-weight="900" fill="#0F172A" text-anchor="middle">🛡️ 100% PRIVATE</text>
  </g>
</svg>`;

fs.writeFileSync(path.join(assetsDir, 'signin-hero.svg'), heroSvg, 'utf8');
console.log('✓ Created assets/signin-hero.svg');

// 2. Pure Node PNG encoder
function createPNG(width, height, pixelShader) {
  const rowBytes = width * 4;
  const rawData = Buffer.alloc(height * (1 + rowBytes));

  for (let y = 0; y < height; y++) {
    const rowOffset = y * (1 + rowBytes);
    rawData[rowOffset] = 0;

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

  function makeChunk(type, data) {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);

    const typeAndData = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = crc32(typeAndData);
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc >>> 0, 0);

    return Buffer.concat([len, typeAndData, crcBuf]);
  }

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

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const header = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdrChunk = makeChunk('IHDR', ihdr);
  const idatChunk = makeChunk('IDAT', deflated);
  const iendChunk = makeChunk('IEND', Buffer.alloc(0));

  return Buffer.concat([header, ihdrChunk, idatChunk, iendChunk]);
}

// 3. Render Hero Illustration PNG (600x360)
const heroPng = createPNG(600, 360, (u, v) => {
  // Transparent base
  let r = 0, g = 0, b = 0, a = 0;

  // Center radial glow
  const cx = 0.5;
  const cy = 0.48;
  const dist = Math.sqrt((u - cx) ** 2 + (v - cy) ** 2);
  if (dist < 0.45) {
    const glow = (1 - dist / 0.45) * 0.22;
    r = 79;
    g = 70;
    b = 229;
    a = Math.round(glow * 255);
  }

  // Central Card: [u: 0.35 to 0.65, v: 0.22 to 0.78]
  const cardLeft = 0.35;
  const cardRight = 0.65;
  const cardTop = 0.22;
  const cardBottom = 0.78;
  const cardR = 0.045;

  if (u >= cardLeft && u <= cardRight && v >= cardTop && v <= cardBottom) {
    const cax = Math.abs(u - 0.5);
    const cay = Math.abs(v - 0.5);
    const cornerX = 0.15 - cardR;
    const cornerY = 0.28 - cardR;

    let inCard = true;
    if (cax > cornerX && cay > cornerY) {
      if (Math.sqrt((cax - cornerX) ** 2 + (cay - cornerY) ** 2) > cardR) {
        inCard = false;
      }
    }

    if (inCard) {
      // Border check (thickness 0.008)
      if (u < cardLeft + 0.008 || u > cardRight - 0.008 || v < cardTop + 0.008 || v > cardBottom - 0.008) {
        r = 15; g = 23; b = 42; a = 255;
      } else {
        // Indigo Card Gradient
        const t = (u - cardLeft) / 0.3;
        r = Math.round(79 * (1 - t) + 30 * t);
        g = Math.round(70 * (1 - t) + 27 * t);
        b = Math.round(229 * (1 - t) + 75 * t);
        a = 255;

        // Card Chip [u: 0.38 to 0.44, v: 0.28 to 0.36]
        if (u >= 0.38 && u <= 0.44 && v >= 0.28 && v <= 0.36) {
          r = 250; g = 204; b = 21; a = 255; // Gold chip
        }

        // Inner White Balance Pill [u: 0.38 to 0.62, v: 0.54 to 0.64]
        if (u >= 0.38 && u <= 0.62 && v >= 0.54 && v <= 0.64) {
          r = 255; g = 255; b = 255; a = 255;
          // Emerald text indicator on right
          if (u >= 0.52 && u <= 0.60 && v >= 0.56 && v <= 0.62) {
            r = 16; g = 185; b = 129;
          }
        }
      }
    }
  }

  // Left Node (Green Asset): [u: 0.16 to 0.26, v: 0.38 to 0.58]
  const lDist = Math.sqrt((u - 0.21) ** 2 + (v - 0.48) ** 2);
  if (lDist <= 0.055) {
    if (lDist > 0.048) {
      r = 15; g = 23; b = 42; a = 255;
    } else if (lDist > 0.038) {
      r = 255; g = 255; b = 255; a = 255;
    } else {
      r = 16; g = 185; b = 129; a = 255; // Emerald avatar
    }
  }

  // Right Node (Coral Liability): [u: 0.74 to 0.84, v: 0.38 to 0.58]
  const rDist = Math.sqrt((u - 0.79) ** 2 + (v - 0.48) ** 2);
  if (rDist <= 0.055) {
    if (rDist > 0.048) {
      r = 15; g = 23; b = 42; a = 255;
    } else if (rDist > 0.038) {
      r = 255; g = 255; b = 255; a = 255;
    } else {
      r = 239; g = 68; b = 68; a = 255; // Coral avatar
    }
  }

  // Security Shield Badge at bottom: [u: 0.42 to 0.58, v: 0.82 to 0.90]
  if (u >= 0.42 && u <= 0.58 && v >= 0.82 && v <= 0.90) {
    r = 255; g = 255; b = 255; a = 255;
    if (u < 0.426 || u > 0.574 || v < 0.826 || v > 0.894) {
      r = 15; g = 23; b = 42;
    }
  }

  return [r, g, b, a];
});

fs.writeFileSync(path.join(assetsDir, 'signin-hero.png'), heroPng);
console.log('✓ Created assets/signin-hero.png (600x360)');


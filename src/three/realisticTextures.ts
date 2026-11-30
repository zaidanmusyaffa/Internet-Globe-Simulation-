import * as THREE from 'three';

export interface RealisticTextureLibrary {
  woodAlbedo: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  woodNormal: THREE.CanvasTexture;
  officeFloorAlbedo: THREE.CanvasTexture;
  officeFloorNormal: THREE.CanvasTexture;
  officeFloorRoughness: THREE.CanvasTexture;
  grassAlbedo: THREE.CanvasTexture;
  grassNormal: THREE.CanvasTexture;
  asphaltAlbedo: THREE.CanvasTexture;
  asphaltNormal: THREE.CanvasTexture;
  asphaltRoughness: THREE.CanvasTexture;
  facadeAlbedo: THREE.CanvasTexture;
  facadeEmissive: THREE.CanvasTexture;
  facadeRoughness: THREE.CanvasTexture;
  facadeNormal: THREE.CanvasTexture;
  brushedMetalAlbedo: THREE.CanvasTexture;
  brushedMetalNormal: THREE.CanvasTexture;
  laptopScreenMap: THREE.CanvasTexture;
  phoneScreenMap: THREE.CanvasTexture;
  serverRackAlbedo: THREE.CanvasTexture;
  serverRackEmissive: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  glowSpriteMap: THREE.CanvasTexture;
  dispose: () => void;
}

function hash2d(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function valueNoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2d(ix, iy);
  const b = hash2d(ix + 1, iy);
  const c = hash2d(ix, iy + 1);
  const d = hash2d(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number, octaves = 3): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    val += amp * valueNoise(x * freq, y * freq);
    freq *= 2.02;
    amp *= 0.5;
  }
  return val;
}

function makeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Fast Sobel height-to-tangent-space Normal Map generator.
 * Runs once on initialization -> zero per-frame runtime cost.
 */
function heightToNormalCanvas(
  heightCanvas: HTMLCanvasElement,
  strength = 2.4
): HTMLCanvasElement {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d')!;
  const src = srcCtx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d')!;
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sample = (x: number, y: number) => {
    const cx = (x + w) % w;
    const cy = (y + h) % h;
    return src[(cy * w + cx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(outImg, 0, 0);
  return outCanvas;
}

export function createRealisticTextureLibrary(maxAnisotropy: number): RealisticTextureLibrary {
  const aniso = Math.max(1, maxAnisotropy);

  // =========================================================================
  // 1. PHOTOREALISTIC AMERICAN WALNUT WOODGRAIN (PAN Studio Desk)
  // =========================================================================
  const woodC = document.createElement('canvas');
  woodC.width = 512;
  woodC.height = 512;
  const wCtx = woodC.getContext('2d')!;
  const wImg = wCtx.createImageData(512, 512);

  const woodH = document.createElement('canvas');
  woodH.width = 256;
  woodH.height = 256;
  const whCtx = woodH.getContext('2d')!;
  const whImg = whCtx.createImageData(256, 256);

  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 512; x++) {
      // Multi-plank join every 128px vertically
      const plankIdx = Math.floor(y / 128);
      const plankEdge = y % 128;
      const seamFactor = plankEdge < 2 || plankEdge > 126 ? 0.62 : 1.0;
      const plankShift = plankIdx * 37.5;

      const n1 = fbm((x + plankShift) * 0.008, (y + plankShift) * 0.045, 3);
      const ring = Math.sin((y * 0.14 + n1 * 12.0 + plankIdx * 1.9)) * 0.5 + 0.5;
      const finePore = hash2d(x * 0.7, Math.floor(y * 0.5)) * 0.12;
      const grain = Math.pow(ring, 0.75) * 0.72 + n1 * 0.28 - finePore;

      const r = Math.max(18, Math.min(255, Math.round((56 + grain * 58) * seamFactor)));
      const g = Math.max(12, Math.min(255, Math.round((35 + grain * 39) * seamFactor)));
      const b = Math.max(8, Math.min(255, Math.round((23 + grain * 24) * seamFactor)));

      const i = (y * 512 + x) * 4;
      wImg.data[i] = r;
      wImg.data[i + 1] = g;
      wImg.data[i + 2] = b;
      wImg.data[i + 3] = 255;

      if ((x & 1) === 0 && (y & 1) === 0) {
        const hi = ((y >> 1) * 256 + (x >> 1)) * 4;
        const hv = Math.max(0, Math.min(255, Math.round((110 + grain * 95) * seamFactor)));
        whImg.data[hi] = hv;
        whImg.data[hi + 1] = hv;
        whImg.data[hi + 2] = hv;
        whImg.data[hi + 3] = 255;
      }
    }
  }
  wCtx.putImageData(wImg, 0, 0);
  whCtx.putImageData(whImg, 0, 0);
  const woodAlbedo = makeTexture(woodC, true, aniso, 2, 1);
  const woodBump = makeTexture(woodH, false, aniso, 2, 1);
  const woodNormal = makeTexture(heightToNormalCanvas(woodH, 1.8), false, aniso, 2, 1);

  // =========================================================================
  // 2. ARCHITECTURAL VEINED PORCELAIN SLATE FLOOR (LAN Office)
  // =========================================================================
  const floorC = document.createElement('canvas');
  floorC.width = 512;
  floorC.height = 512;
  const fCtx = floorC.getContext('2d')!;

  const floorH = document.createElement('canvas');
  floorH.width = 256;
  floorH.height = 256;
  const fhCtx = floorH.getContext('2d')!;
  fhCtx.fillStyle = '#d8d8d8';
  fhCtx.fillRect(0, 0, 256, 256);

  const floorRoughC = document.createElement('canvas');
  floorRoughC.width = 256;
  floorRoughC.height = 256;
  const frCtx = floorRoughC.getContext('2d')!;
  frCtx.fillStyle = '#4e4e4e';
  frCtx.fillRect(0, 0, 256, 256);

  const tile = 128;
  fCtx.fillStyle = '#121a28';
  fCtx.fillRect(0, 0, 512, 512);
  for (let gx = 0; gx < 4; gx++) {
    for (let gy = 0; gy < 4; gy++) {
      const shade = 29 + ((gx * 7 + gy * 11) % 6);
      const grad = fCtx.createLinearGradient(
        gx * tile,
        gy * tile,
        (gx + 1) * tile,
        (gy + 1) * tile
      );
      grad.addColorStop(0, `rgb(${shade + 4}, ${shade + 11}, ${shade + 22})`);
      grad.addColorStop(1, `rgb(${shade - 2}, ${shade + 5}, ${shade + 14})`);
      fCtx.fillStyle = grad;
      fCtx.fillRect(gx * tile + 2, gy * tile + 2, tile - 4, tile - 4);

      // Subtle mineral porcelain veining
      fCtx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
      fCtx.lineWidth = 1.4;
      fCtx.beginPath();
      fCtx.moveTo(gx * tile + 12, gy * tile + 24 + ((gx * 19) % 50));
      fCtx.bezierCurveTo(
        gx * tile + 48,
        gy * tile + 40,
        gx * tile + 82,
        gy * tile + 76,
        gx * tile + 118,
        gy * tile + 92
      );
      fCtx.stroke();
    }
  }
  // Grout channels in height & roughness maps
  fhCtx.strokeStyle = '#303030';
  fhCtx.lineWidth = 3;
  frCtx.strokeStyle = '#dcdcdc';
  frCtx.lineWidth = 3;
  for (let i = 0; i <= 4; i++) {
    const p = i * 64;
    fhCtx.beginPath();
    fhCtx.moveTo(p, 0);
    fhCtx.lineTo(p, 256);
    fhCtx.moveTo(0, p);
    fhCtx.lineTo(256, p);
    fhCtx.stroke();

    frCtx.beginPath();
    frCtx.moveTo(p, 0);
    frCtx.lineTo(p, 256);
    frCtx.moveTo(0, p);
    frCtx.lineTo(256, p);
    frCtx.stroke();
  }
  const officeFloorAlbedo = makeTexture(floorC, true, aniso, 4, 4);
  const officeFloorNormal = makeTexture(heightToNormalCanvas(floorH, 2.5), false, aniso, 4, 4);
  const officeFloorRoughness = makeTexture(floorRoughC, false, aniso, 4, 4);

  // =========================================================================
  // 3. ORGANIC LANDSCAPED CAMPUS QUAD & GRANITE PAVERS (CAN)
  // =========================================================================
  const grassC = document.createElement('canvas');
  grassC.width = 512;
  grassC.height = 512;
  const gCtx = grassC.getContext('2d')!;
  const gImg = gCtx.createImageData(512, 512);

  const grassH = document.createElement('canvas');
  grassH.width = 256;
  grassH.height = 256;
  const ghCtx = grassH.getContext('2d')!;
  const ghImg = ghCtx.createImageData(256, 256);

  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 512; x++) {
      const n = fbm(x * 0.035, y * 0.035, 3);
      const blade = hash2d(x, y) * 0.16;
      const mowStripe = Math.sin((x + y) * 0.085) * 0.05;
      const v = n * 0.78 + blade + mowStripe;

      const idx = (y * 512 + x) * 4;
      gImg.data[idx] = Math.round(22 + v * 26);
      gImg.data[idx + 1] = Math.round(52 + v * 46);
      gImg.data[idx + 2] = Math.round(35 + v * 22);
      gImg.data[idx + 3] = 255;

      if ((x & 1) === 0 && (y & 1) === 0) {
        const hi = ((y >> 1) * 256 + (x >> 1)) * 4;
        const hv = Math.round(105 + v * 90);
        ghImg.data[hi] = hv;
        ghImg.data[hi + 1] = hv;
        ghImg.data[hi + 2] = hv;
        ghImg.data[hi + 3] = 255;
      }
    }
  }
  gCtx.putImageData(gImg, 0, 0);
  ghCtx.putImageData(ghImg, 0, 0);

  // Granite campus walkways + circular central courtyard plaza with paving joints
  const drawWalkway = (ctx: CanvasRenderingContext2D, scale: number, fill: string, curb: string) => {
    ctx.fillStyle = fill;
    ctx.fillRect(230 * scale, 0, 52 * scale, 512 * scale);
    ctx.fillRect(0, 230 * scale, 512 * scale, 52 * scale);
    ctx.beginPath();
    ctx.arc(256 * scale, 256 * scale, 64 * scale, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = curb;
    ctx.lineWidth = 3 * scale;
    ctx.strokeRect(230 * scale, 0, 52 * scale, 512 * scale);
    ctx.strokeRect(0, 230 * scale, 512 * scale, 52 * scale);
    ctx.beginPath();
    ctx.arc(256 * scale, 256 * scale, 64 * scale, 0, Math.PI * 2);
    ctx.stroke();

    // Fine stone paver grid lines
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.28)';
    ctx.lineWidth = 1 * scale;
    for (let i = 0; i < 512; i += 16) {
      ctx.beginPath();
      ctx.moveTo(230 * scale, i * scale);
      ctx.lineTo(282 * scale, i * scale);
      ctx.moveTo(i * scale, 230 * scale);
      ctx.lineTo(i * scale, 282 * scale);
      ctx.stroke();
    }
  };
  drawWalkway(gCtx, 1, '#3b4759', '#64748b');
  drawWalkway(ghCtx, 0.5, '#d4d4d4', '#f8f8f8');

  const grassAlbedo = makeTexture(grassC, true, aniso, 1, 1);
  const grassNormal = makeTexture(heightToNormalCanvas(grassH, 2.0), false, aniso, 1, 1);

  // =========================================================================
  // 4. PHOTOREALISTIC METROPOLITAN ASPHALT, CROSSWALKS & CURBS (MAN)
  // =========================================================================
  const roadC = document.createElement('canvas');
  roadC.width = 512;
  roadC.height = 512;
  const rCtx = roadC.getContext('2d')!;
  const rImg = rCtx.createImageData(512, 512);

  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 512; x++) {
      const grain = hash2d(x, y) * 14 + fbm(x * 0.05, y * 0.05, 2) * 12;
      const i = (y * 512 + x) * 4;
      rImg.data[i] = Math.round(16 + grain * 0.7);
      rImg.data[i + 1] = Math.round(21 + grain * 0.75);
      rImg.data[i + 2] = Math.round(31 + grain * 0.85);
      rImg.data[i + 3] = 255;
    }
  }
  rCtx.putImageData(rImg, 0, 0);

  const roadH = document.createElement('canvas');
  roadH.width = 256;
  roadH.height = 256;
  const rhCtx = roadH.getContext('2d')!;
  rhCtx.fillStyle = '#484848';
  rhCtx.fillRect(0, 0, 256, 256);

  const roadR = document.createElement('canvas');
  roadR.width = 256;
  roadR.height = 256;
  const rrCtx = roadR.getContext('2d')!;
  rrCtx.fillStyle = '#8c8c8c'; // Asphalt semi-matte sheen
  rrCtx.fillRect(0, 0, 256, 256);

  // Raised concrete city sidewalk blocks + bevel curbs
  for (let bx = 0; bx < 4; bx++) {
    for (let by = 0; by < 4; by++) {
      const x0 = bx * 128 + 16;
      const y0 = by * 128 + 16;
      rCtx.fillStyle = '#253145';
      rCtx.fillRect(x0, y0, 96, 96);
      rCtx.strokeStyle = '#475569';
      rCtx.lineWidth = 2.5;
      rCtx.strokeRect(x0, y0, 96, 96);

      // Inner courtyard concrete plaza
      rCtx.fillStyle = '#1c2638';
      rCtx.fillRect(x0 + 8, y0 + 8, 80, 80);

      // Raised sidewalk in height & matte concrete in roughness
      rhCtx.fillStyle = '#d0d0d0';
      rhCtx.fillRect(x0 * 0.5, y0 * 0.5, 48, 48);
      rrCtx.fillStyle = '#d4d4d4';
      rrCtx.fillRect(x0 * 0.5, y0 * 0.5, 48, 48);

      // Crisp zebra crosswalks at intersections
      rCtx.fillStyle = 'rgba(226, 232, 240, 0.34)';
      for (let z = 0; z < 4; z++) {
        rCtx.fillRect(bx * 128 + 3 + z * 3, y0 - 11, 2, 7);
        rCtx.fillRect(x0 - 11, by * 128 + 3 + z * 3, 7, 2);
      }
    }
  }
  // Dual center amber road markings
  rCtx.strokeStyle = 'rgba(251, 191, 36, 0.44)';
  rCtx.lineWidth = 1.6;
  rCtx.setLineDash([8, 8]);
  for (let i = 0; i <= 4; i++) {
    const p = i * 128;
    rCtx.beginPath();
    rCtx.moveTo(p, 0);
    rCtx.lineTo(p, 512);
    rCtx.moveTo(0, p);
    rCtx.lineTo(512, p);
    rCtx.stroke();
  }
  rCtx.setLineDash([]);

  const asphaltAlbedo = makeTexture(roadC, true, aniso, 2, 2);
  const asphaltNormal = makeTexture(heightToNormalCanvas(roadH, 2.8), false, aniso, 2, 2);
  const asphaltRoughness = makeTexture(roadR, false, aniso, 2, 2);

  // =========================================================================
  // 5. ARCHITECTURAL CURTAIN-WALL GLASS SKYSCRAPER FACADE (CAN & MAN)
  // =========================================================================
  const facC = document.createElement('canvas');
  facC.width = 512;
  facC.height = 512;
  const faCtx = facC.getContext('2d')!;
  faCtx.fillStyle = '#151e2e';
  faCtx.fillRect(0, 0, 512, 512);

  const facEmC = document.createElement('canvas');
  facEmC.width = 512;
  facEmC.height = 512;
  const feCtx = facEmC.getContext('2d')!;
  feCtx.fillStyle = '#000000';
  feCtx.fillRect(0, 0, 512, 512);

  const facRoughC = document.createElement('canvas');
  facRoughC.width = 256;
  facRoughC.height = 256;
  const fRoughCtx = facRoughC.getContext('2d')!;
  fRoughCtx.fillStyle = '#a8a8a8';
  fRoughCtx.fillRect(0, 0, 256, 256);

  const facH = document.createElement('canvas');
  facH.width = 256;
  facH.height = 256;
  const fhFacCtx = facH.getContext('2d')!;
  fhFacCtx.fillStyle = '#e4e4e4'; // Raised mullions & spandrels
  fhFacCtx.fillRect(0, 0, 256, 256);

  const cols = 10;
  const rows = 14;
  const cw = 512 / cols;
  const rh = 512 / rows;

  for (let r = 0; r < rows; r++) {
    const isMechFloor = r === 6 || r === 13;
    // Horizontal anodized aluminum spandrel band between floors
    faCtx.fillStyle = isMechFloor ? '#1e293b' : '#263449';
    faCtx.fillRect(0, r * rh, 512, isMechFloor ? rh * 0.85 : rh * 0.28);

    if (isMechFloor) {
      // Dark horizontal HVAC louver slats
      faCtx.fillStyle = '#0f172a';
      for (let l = 2; l < rh - 4; l += 4) {
        faCtx.fillRect(4, r * rh + l, 504, 1.5);
      }
      continue;
    }

    for (let c = 0; c < cols; c++) {
      const px = c * cw + 3;
      const py = r * rh + rh * 0.28;
      const pw = cw - 6;
      const ph = rh * 0.68;

      const hVal = hash2d(c * 3.1, r * 5.7);
      const officeLit = hVal > 0.56;
      const warmOffice = hVal > 0.78;
      const blindsDown = hash2d(c + 11, r + 3) > 0.65;

      // Sky-tinted reflective glass pane gradient
      const glassGrad = faCtx.createLinearGradient(px, py, px, py + ph);
      if (officeLit) {
        glassGrad.addColorStop(0, warmOffice ? '#7a6f5d' : '#4a6b8a');
        glassGrad.addColorStop(0.55, warmOffice ? '#4d463e' : '#2b445e');
        glassGrad.addColorStop(1, '#1e2c3f');
      } else {
        glassGrad.addColorStop(0, '#2a415e');
        glassGrad.addColorStop(0.45, '#192a40');
        glassGrad.addColorStop(1, '#101c2d');
      }
      faCtx.fillStyle = glassGrad;
      faCtx.fillRect(px, py, pw, ph);

      // Subtle architectural interior ceiling light bar & blinds in emissive map
      if (officeLit) {
        const emGrad = feCtx.createLinearGradient(px, py, px, py + ph);
        if (warmOffice) {
          emGrad.addColorStop(0, 'rgba(255, 228, 168, 0.78)');
          emGrad.addColorStop(0.45, 'rgba(245, 188, 102, 0.34)');
          emGrad.addColorStop(1, 'rgba(180, 120, 60, 0.12)');
        } else {
          emGrad.addColorStop(0, 'rgba(186, 230, 253, 0.68)');
          emGrad.addColorStop(0.45, 'rgba(96, 165, 250, 0.26)');
          emGrad.addColorStop(1, 'rgba(56, 189, 248, 0.08)');
        }
        feCtx.fillStyle = emGrad;
        const litH = blindsDown ? ph * 0.55 : ph;
        feCtx.fillRect(px + 1, py + 1, pw - 2, litH - 1);
      }

      // Glossy recessed glass pane in roughness & height maps
      fRoughCtx.fillStyle = '#1a1a1a';
      fRoughCtx.fillRect(px * 0.5, py * 0.5, pw * 0.5, ph * 0.5);
      fhFacCtx.fillStyle = '#383838';
      fhFacCtx.fillRect(px * 0.5, py * 0.5, pw * 0.5, ph * 0.5);
    }
  }

  const facadeAlbedo = makeTexture(facC, true, aniso, 1, 1);
  const facadeEmissive = makeTexture(facEmC, true, aniso, 1, 1);
  const facadeRoughness = makeTexture(facRoughC, false, aniso, 1, 1);
  const facadeNormal = makeTexture(heightToNormalCanvas(facH, 2.2), false, aniso, 1, 1);

  // =========================================================================
  // 6. ANODIZED BRUSHED ALUMINUM / TITANIUM + NORMAL RELIEF
  // =========================================================================
  const metalC = document.createElement('canvas');
  metalC.width = 256;
  metalC.height = 256;
  const mCtx = metalC.getContext('2d')!;
  const metalH = document.createElement('canvas');
  metalH.width = 128;
  metalH.height = 128;
  const mhCtx = metalH.getContext('2d')!;

  for (let y = 0; y < 256; y++) {
    const streak = ((y * 37) % 19) - 9;
    const v = 156 + streak;
    mCtx.fillStyle = `rgb(${v}, ${v + 4}, ${v + 9})`;
    mCtx.fillRect(0, y, 256, 1);
    if ((y & 1) === 0) {
      const hv = 128 + streak * 3;
      mhCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
      mhCtx.fillRect(0, y >> 1, 128, 1);
    }
  }
  const brushedMetalAlbedo = makeTexture(metalC, true, aniso, 1, 1);
  const brushedMetalNormal = makeTexture(heightToNormalCanvas(metalH, 1.0), false, aniso, 1, 1);

  // =========================================================================
  // 7. HIGH-DPI PROCEDURAL DISPLAY UI SCREENS (LAPTOP, PHONE, SERVER RACKS)
  // =========================================================================
  const lapC = document.createElement('canvas');
  lapC.width = 512;
  lapC.height = 320;
  const lCtx = lapC.getContext('2d')!;
  const lapBg = lCtx.createLinearGradient(0, 0, 512, 320);
  lapBg.addColorStop(0, '#091529');
  lapBg.addColorStop(1, '#0f2847');
  lCtx.fillStyle = lapBg;
  lCtx.fillRect(0, 0, 512, 320);
  // Top menu bar
  lCtx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  lCtx.fillRect(0, 0, 512, 22);
  // Editor / Network Graph window
  lCtx.fillStyle = '#0d1829';
  lCtx.fillRect(24, 38, 286, 228);
  lCtx.strokeStyle = '#334155';
  lCtx.lineWidth = 2;
  lCtx.strokeRect(24, 38, 286, 228);
  // Syntax lines
  const codeColors = ['#38bdf8', '#a78bfa', '#34d399', '#facc15', '#cbd5e1'];
  for (let i = 0; i < 12; i++) {
    lCtx.fillStyle = codeColors[i % codeColors.length];
    lCtx.fillRect(42 + (i % 3) * 14, 58 + i * 16, 70 + ((i * 37) % 140), 5);
  }
  // Right telemetry waveform panel
  lCtx.fillStyle = '#0d1829';
  lCtx.fillRect(326, 38, 162, 228);
  lCtx.strokeRect(326, 38, 162, 228);
  lCtx.strokeStyle = '#22d3ee';
  lCtx.lineWidth = 2.5;
  lCtx.beginPath();
  for (let x = 0; x < 140; x += 6) {
    const yy = 148 + Math.sin(x * 0.12) * 32 + Math.cos(x * 0.25) * 14;
    if (x === 0) lCtx.moveTo(336 + x, yy);
    else lCtx.lineTo(336 + x, yy);
  }
  lCtx.stroke();
  // Bottom dock
  lCtx.fillStyle = 'rgba(30, 41, 59, 0.9)';
  lCtx.fillRect(140, 286, 232, 24);
  for (let d = 0; d < 7; d++) {
    lCtx.fillStyle = codeColors[d % codeColors.length];
    lCtx.fillRect(154 + d * 30, 291, 16, 14);
  }
  const laptopScreenMap = makeTexture(lapC, true, aniso, 1, 1);

  const phC = document.createElement('canvas');
  phC.width = 256;
  phC.height = 512;
  const pCtx = phC.getContext('2d')!;
  const phBg = pCtx.createLinearGradient(0, 0, 256, 512);
  phBg.addColorStop(0, '#1e1b4b');
  phBg.addColorStop(0.55, '#0f172a');
  phBg.addColorStop(1, '#082f49');
  pCtx.fillStyle = phBg;
  pCtx.fillRect(0, 0, 256, 512);
  // Dynamic island pill
  pCtx.fillStyle = '#020617';
  pCtx.fillRect(88, 18, 80, 18);
  // Clock & Bluetooth PAN widgets
  pCtx.fillStyle = '#e2e8f0';
  pCtx.font = 'bold 46px sans-serif';
  pCtx.textAlign = 'center';
  pCtx.fillText('09:41', 128, 128);
  // Connectivity widget cards
  pCtx.fillStyle = 'rgba(56, 189, 248, 0.24)';
  pCtx.fillRect(24, 172, 208, 74);
  pCtx.fillStyle = 'rgba(167, 139, 250, 0.26)';
  pCtx.fillRect(24, 264, 208, 74);
  pCtx.fillStyle = 'rgba(52, 211, 153, 0.24)';
  pCtx.fillRect(24, 356, 208, 74);
  const phoneScreenMap = makeTexture(phC, true, aniso, 1, 1);

  // Enterprise 42U Server Rack Panel
  const srvC = document.createElement('canvas');
  srvC.width = 256;
  srvC.height = 512;
  const svCtx = srvC.getContext('2d')!;
  svCtx.fillStyle = '#0f172a';
  svCtx.fillRect(0, 0, 256, 512);

  const srvE = document.createElement('canvas');
  srvE.width = 256;
  srvE.height = 512;
  const sveCtx = srvE.getContext('2d')!;
  sveCtx.fillStyle = '#000000';
  sveCtx.fillRect(0, 0, 256, 512);

  for (let u = 0; u < 16; u++) {
    const uy = 10 + u * 30;
    svCtx.fillStyle = u % 4 === 0 ? '#1e293b' : '#162032';
    svCtx.fillRect(14, uy, 228, 24);
    svCtx.strokeStyle = '#334155';
    svCtx.lineWidth = 1;
    svCtx.strokeRect(14, uy, 228, 24);
    // Perforated vent slots
    svCtx.fillStyle = '#090e1a';
    for (let v = 0; v < 12; v++) {
      svCtx.fillRect(24 + v * 13, uy + 5, 8, 14);
    }
    // Crisp drive activity micro-LEDs
    sveCtx.fillStyle = u % 3 === 0 ? '#38bdf8' : '#34d399';
    sveCtx.fillRect(194, uy + 8, 6, 6);
    sveCtx.fillStyle = u % 5 === 0 ? '#facc15' : '#22d3ee';
    sveCtx.fillRect(210, uy + 8, 6, 6);
  }
  const serverRackAlbedo = makeTexture(srvC, true, aniso, 1, 1);
  const serverRackEmissive = makeTexture(srvE, true, aniso, 1, 1);

  // =========================================================================
  // 8. SOFT CONTACT SHADOW & REFINED GLOW SPRITE
  // =========================================================================
  const shadC = document.createElement('canvas');
  shadC.width = 128;
  shadC.height = 128;
  const sCtx = shadC.getContext('2d')!;
  const sg = sCtx.createRadialGradient(64, 64, 6, 64, 64, 62);
  sg.addColorStop(0, 'rgba(0, 0, 0, 0.78)');
  sg.addColorStop(0.52, 'rgba(0, 0, 0, 0.36)');
  sg.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
  sCtx.fillStyle = sg;
  sCtx.fillRect(0, 0, 128, 128);
  const contactShadowMap = new THREE.CanvasTexture(shadC);

  const glowC = document.createElement('canvas');
  glowC.width = 128;
  glowC.height = 128;
  const glCtx = glowC.getContext('2d')!;
  const gg = glCtx.createRadialGradient(64, 64, 2, 64, 64, 60);
  gg.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  gg.addColorStop(0.24, 'rgba(255, 255, 255, 0.65)');
  gg.addColorStop(0.58, 'rgba(255, 255, 255, 0.16)');
  gg.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
  glCtx.fillStyle = gg;
  glCtx.fillRect(0, 0, 128, 128);
  const glowSpriteMap = new THREE.CanvasTexture(glowC);
  glowSpriteMap.colorSpace = THREE.SRGBColorSpace;

  return {
    woodAlbedo,
    woodBump,
    woodNormal,
    officeFloorAlbedo,
    officeFloorNormal,
    officeFloorRoughness,
    grassAlbedo,
    grassNormal,
    asphaltAlbedo,
    asphaltNormal,
    asphaltRoughness,
    facadeAlbedo,
    facadeEmissive,
    facadeRoughness,
    facadeNormal,
    brushedMetalAlbedo,
    brushedMetalNormal,
    laptopScreenMap,
    phoneScreenMap,
    serverRackAlbedo,
    serverRackEmissive,
    contactShadowMap,
    glowSpriteMap,
    dispose: () => {
      woodAlbedo.dispose();
      woodBump.dispose();
      woodNormal.dispose();
      officeFloorAlbedo.dispose();
      officeFloorNormal.dispose();
      officeFloorRoughness.dispose();
      grassAlbedo.dispose();
      grassNormal.dispose();
      asphaltAlbedo.dispose();
      asphaltNormal.dispose();
      asphaltRoughness.dispose();
      facadeAlbedo.dispose();
      facadeEmissive.dispose();
      facadeRoughness.dispose();
      facadeNormal.dispose();
      brushedMetalAlbedo.dispose();
      brushedMetalNormal.dispose();
      laptopScreenMap.dispose();
      phoneScreenMap.dispose();
      serverRackAlbedo.dispose();
      serverRackEmissive.dispose();
      contactShadowMap.dispose();
      glowSpriteMap.dispose();
    },
  };
}

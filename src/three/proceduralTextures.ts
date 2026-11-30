import * as THREE from 'three';

export interface ProceduralTextureSet {
  gridFloorMap: THREE.CanvasTexture;
  gridFloorNormal: THREE.CanvasTexture;
  oceanSurfaceMap: THREE.CanvasTexture;
  oceanNormalMap: THREE.CanvasTexture;
  brushedMetalBump: THREE.CanvasTexture;
  brushedMetalNormal: THREE.CanvasTexture;
  serverRackFrontMap: THREE.CanvasTexture;
  glassFacadeMap: THREE.CanvasTexture;
  glassFacadeNormal: THREE.CanvasTexture;
  woodDeskMap: THREE.CanvasTexture;
  laptopScreenMap: THREE.CanvasTexture;
  goldFoilNormal: THREE.CanvasTexture;
  solarCellMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  glowSpriteMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not acquire 2D canvas context for procedural texture');
  }
  return [canvas, ctx];
}

function heightCanvasToNormalTexture(
  srcCanvas: HTMLCanvasElement,
  strength: number,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  const srcCtx = srcCanvas.getContext('2d')!;
  const srcData = srcCtx.getImageData(0, 0, w, h).data;

  const [nCanvas, nCtx] = makeCanvas(w, h);
  const nImg = nCtx.createImageData(w, h);
  const nd = nImg.data;

  const sample = (x: number, y: number) => {
    const cx = ((x % w) + w) % w;
    const cy = ((y % h) + h) % h;
    return srcData[(cy * w + cx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (sample(x + 1, y) - sample(x - 1, y)) * strength;
      const dy = (sample(x, y + 1) - sample(x, y - 1)) * strength;
      const dz = 1.0;
      const inv = 1 / Math.hypot(dx, dy, dz);
      const idx = (y * w + x) * 4;
      nd[idx] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      nd[idx + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
      nd[idx + 2] = Math.round((dz * inv * 0.5 + 0.5) * 255);
      nd[idx + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);

  const tex = new THREE.CanvasTexture(nCanvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  // 1. Architectural Basalt / Technical Floor + Sobel Normal Map (512x512)
  const [gridCanvas, gCtx] = makeCanvas(512, 512);
  gCtx.fillStyle = '#060c18';
  gCtx.fillRect(0, 0, 512, 512);

  // Subtle architectural stone / anti-static floor micro-grain
  for (let i = 0; i < 1600; i++) {
    const h1 = Math.sin(i * 12.9898) * 43758.5453;
    const h2 = Math.sin(i * 78.233) * 43758.5453;
    const px = (h1 - Math.floor(h1)) * 512;
    const py = (h2 - Math.floor(h2)) * 512;
    gCtx.fillStyle = i % 2 === 0 ? 'rgba(148, 163, 184, 0.032)' : 'rgba(2, 6, 17, 0.25)';
    gCtx.fillRect(px, py, 3, 3);
  }

  // Subtle recessed tile panel joints
  gCtx.strokeStyle = 'rgba(30, 58, 95, 0.28)';
  gCtx.lineWidth = 1;
  for (let i = 0; i <= 512; i += 64) {
    gCtx.beginPath();
    gCtx.moveTo(i + 0.5, 0);
    gCtx.lineTo(i + 0.5, 512);
    gCtx.stroke();
    gCtx.beginPath();
    gCtx.moveTo(0, i + 0.5);
    gCtx.lineTo(512, i + 0.5);
    gCtx.stroke();
  }

  // Crisp major raised-floor deck seams + corner registration marks
  gCtx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
  gCtx.lineWidth = 2;
  gCtx.strokeRect(1, 1, 510, 510);
  gCtx.fillStyle = 'rgba(56, 189, 248, 0.48)';
  gCtx.fillRect(0, 0, 10, 2);
  gCtx.fillRect(0, 0, 2, 10);

  const gridFloorMap = new THREE.CanvasTexture(gridCanvas);
  gridFloorMap.colorSpace = THREE.SRGBColorSpace;
  gridFloorMap.wrapS = THREE.RepeatWrapping;
  gridFloorMap.wrapT = THREE.RepeatWrapping;
  gridFloorMap.repeat.set(22, 14);
  gridFloorMap.anisotropy = maxAnisotropy;

  const [floorHCanvas, fhCtx] = makeCanvas(256, 256);
  fhCtx.fillStyle = '#909090';
  fhCtx.fillRect(0, 0, 256, 256);
  fhCtx.strokeStyle = '#383838';
  fhCtx.lineWidth = 2;
  for (let i = 0; i <= 256; i += 32) {
    fhCtx.beginPath();
    fhCtx.moveTo(i, 0);
    fhCtx.lineTo(i, 256);
    fhCtx.stroke();
    fhCtx.beginPath();
    fhCtx.moveTo(0, i);
    fhCtx.lineTo(256, i);
    fhCtx.stroke();
  }
  const gridFloorNormal = heightCanvasToNormalTexture(floorHCanvas, 1.8, maxAnisotropy, 22, 14);

  // 2. Realistic Ocean Surface Map + Wave Caustic Normal Map (512x512 / 256x256)
  const [oceanCanvas, oCtx] = makeCanvas(512, 512);
  const oGrad = oCtx.createLinearGradient(0, 0, 512, 512);
  oGrad.addColorStop(0, '#04223b');
  oGrad.addColorStop(0.5, '#073b61');
  oGrad.addColorStop(1, '#031d33');
  oCtx.fillStyle = oGrad;
  oCtx.fillRect(0, 0, 512, 512);

  // Subtle organic ocean wave swells & caustic foam wisps
  for (let y = 0; y < 512; y += 16) {
    oCtx.strokeStyle = y % 32 === 0 ? 'rgba(56, 189, 248, 0.22)' : 'rgba(125, 211, 252, 0.11)';
    oCtx.lineWidth = y % 32 === 0 ? 1.8 : 1.0;
    oCtx.beginPath();
    for (let x = 0; x <= 512; x += 8) {
      const waveY =
        y +
        Math.sin((x / 512) * Math.PI * 6 + y * 0.08) * 6 +
        Math.cos((x / 512) * Math.PI * 10 - y * 0.05) * 2.5;
      if (x === 0) oCtx.moveTo(x, waveY);
      else oCtx.lineTo(x, waveY);
    }
    oCtx.stroke();
  }
  const oceanSurfaceMap = new THREE.CanvasTexture(oceanCanvas);
  oceanSurfaceMap.colorSpace = THREE.SRGBColorSpace;
  oceanSurfaceMap.wrapS = THREE.RepeatWrapping;
  oceanSurfaceMap.wrapT = THREE.RepeatWrapping;
  oceanSurfaceMap.repeat.set(2, 3);
  oceanSurfaceMap.anisotropy = maxAnisotropy;

  const [oceanHCanvas, ohCtx] = makeCanvas(256, 256);
  const ohImg = ohCtx.createImageData(256, 256);
  const ohd = ohImg.data;
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const u = (x / 256) * Math.PI * 2;
      const v = (y / 256) * Math.PI * 2;
      const wVal =
        0.5 +
        0.26 * Math.sin(v * 2 + Math.sin(u * 2) * 0.7) +
        0.14 * Math.cos(u * 3 - v * 2) +
        0.06 * Math.sin(u * 5 + v * 4);
      const b = Math.max(0, Math.min(255, Math.round(wVal * 255)));
      const idx = (y * 256 + x) * 4;
      ohd[idx] = b;
      ohd[idx + 1] = b;
      ohd[idx + 2] = b;
      ohd[idx + 3] = 255;
    }
  }
  ohCtx.putImageData(ohImg, 0, 0);
  const oceanNormalMap = heightCanvasToNormalTexture(oceanHCanvas, 1.25, maxAnisotropy, 1.5, 2);

  // 3. Brushed Anodized Metal Bump & Sobel Normal Map
  const [bumpCanvas, bCtx] = makeCanvas(256, 256);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    const shade = 110 + ((y * 19) % 36);
    bCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
    bCtx.fillRect(0, y, 256, 1);
  }
  bCtx.strokeStyle = '#4a4a4a';
  bCtx.lineWidth = 2;
  for (let y = 20; y < 256; y += 28) {
    bCtx.beginPath();
    bCtx.moveTo(8, y);
    bCtx.lineTo(248, y);
    bCtx.stroke();
  }
  const brushedMetalBump = new THREE.CanvasTexture(bumpCanvas);
  brushedMetalBump.wrapS = THREE.RepeatWrapping;
  brushedMetalBump.wrapT = THREE.RepeatWrapping;
  brushedMetalBump.anisotropy = maxAnisotropy;

  const brushedMetalNormal = heightCanvasToNormalTexture(bumpCanvas, 2.2, maxAnisotropy, 1, 1);

  // 4. High-DPI 42U Perforated Server Cabinet Front Texture (256x512)
  const [rackCanvas, rkCtx] = makeCanvas(256, 512);
  rkCtx.fillStyle = '#090e1a';
  rkCtx.fillRect(0, 0, 256, 512);
  // Outer brushed aluminum frame rail
  rkCtx.strokeStyle = '#334155';
  rkCtx.lineWidth = 10;
  rkCtx.strokeRect(5, 5, 246, 502);
  // 12 detailed server blade units with perforated mesh vents & patch ports
  for (let u = 0; u < 12; u++) {
    const uy = 18 + u * 40;
    rkCtx.fillStyle = u % 4 === 0 ? '#111b2e' : '#0d1526';
    rkCtx.fillRect(16, uy, 224, 34);
    rkCtx.strokeStyle = '#1e293b';
    rkCtx.lineWidth = 1.5;
    rkCtx.strokeRect(16, uy, 224, 34);

    // Perforated cooling grille slots
    rkCtx.fillStyle = '#040812';
    for (let gx = 26; gx < 176; gx += 10) {
      rkCtx.fillRect(gx, uy + 7, 6, 20);
    }
    // Drive bay latches & fiber SFP ports on right side
    rkCtx.fillStyle = '#334155';
    rkCtx.fillRect(184, uy + 8, 46, 18);
    rkCtx.fillStyle = u % 3 === 0 ? '#22d3ee' : '#10b981';
    rkCtx.fillRect(190, uy + 14, 8, 5);
    rkCtx.fillStyle = '#38bdf8';
    rkCtx.fillRect(204, uy + 14, 8, 5);
    rkCtx.fillStyle = u % 2 === 0 ? '#f59e0b' : '#22c55e';
    rkCtx.fillRect(218, uy + 14, 6, 5);
  }
  const serverRackFrontMap = new THREE.CanvasTexture(rackCanvas);
  serverRackFrontMap.colorSpace = THREE.SRGBColorSpace;
  serverRackFrontMap.anisotropy = maxAnisotropy;

  // 5. Architectural Glass Curtain-Wall Facade Map & Mullion Normal Map (512x512)
  const [facCanvas, fCtx] = makeCanvas(512, 512);
  fCtx.fillStyle = '#0f1b2e';
  fCtx.fillRect(0, 0, 512, 512);
  const rows = 8;
  const cols = 6;
  const cw = 512 / cols;
  const ch = 512 / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const litSeed = Math.sin(r * 13.7 + c * 29.3) * 43758.5453;
      const frac = litSeed - Math.floor(litSeed);
      const x = c * cw + 5;
      const y = r * ch + 6;
      const wg = fCtx.createLinearGradient(x, y, x, y + ch - 12);
      if (frac > 0.62) {
        wg.addColorStop(0, '#38bdf8');
        wg.addColorStop(0.45, '#0c4a6e');
        wg.addColorStop(1, '#082f49');
      } else if (frac > 0.32) {
        wg.addColorStop(0, '#1e3a5f');
        wg.addColorStop(1, '#0b192e');
      } else {
        wg.addColorStop(0, '#132238');
        wg.addColorStop(1, '#07101f');
      }
      fCtx.fillStyle = wg;
      fCtx.fillRect(x, y, cw - 10, ch - 12);

      // Subtle architectural interior ceiling light bar
      if (frac > 0.52) {
        fCtx.fillStyle = frac > 0.8 ? 'rgba(253, 224, 71, 0.38)' : 'rgba(125, 211, 252, 0.42)';
        fCtx.fillRect(x + 6, y + 6, cw - 22, 4);
      }
    }
    // Concrete/aluminum horizontal spandrel beam
    fCtx.fillStyle = '#1e293b';
    fCtx.fillRect(0, r * ch, 512, 6);
  }
  const glassFacadeMap = new THREE.CanvasTexture(facCanvas);
  glassFacadeMap.colorSpace = THREE.SRGBColorSpace;
  glassFacadeMap.anisotropy = maxAnisotropy;

  const [facHCanvas, fhc] = makeCanvas(256, 256);
  fhc.fillStyle = '#404040';
  fhc.fillRect(0, 0, 256, 256);
  fhc.fillStyle = '#d8d8d8';
  for (let r = 0; r < rows; r++) {
    fhc.fillRect(0, Math.round((r * 256) / rows), 256, 4);
  }
  for (let c = 0; c < cols; c++) {
    fhc.fillRect(Math.round((c * 256) / cols), 0, 4, 256);
  }
  const glassFacadeNormal = heightCanvasToNormalTexture(facHCanvas, 2.5, maxAnisotropy, 1, 1);

  // 6. Warm Walnut Wood Desk Map (256x256)
  const [woodCanvas, wCtx] = makeCanvas(256, 256);
  wCtx.fillStyle = '#5c3c24';
  wCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    const wave = Math.sin(y * 0.14) * 12 + Math.cos(y * 0.33) * 6;
    const r = Math.max(55, Math.min(125, Math.round(92 + wave)));
    const g = Math.max(35, Math.min(82, Math.round(60 + wave * 0.65)));
    const b = Math.max(20, Math.min(54, Math.round(36 + wave * 0.4)));
    wCtx.fillStyle = `rgb(${r},${g},${b})`;
    wCtx.fillRect(0, y, 256, 2);
  }
  const woodDeskMap = new THREE.CanvasTexture(woodCanvas);
  woodDeskMap.colorSpace = THREE.SRGBColorSpace;
  woodDeskMap.anisotropy = maxAnisotropy;

  // 7. High-DPI End-User Laptop Browser & Network UI Screen (256x160)
  const [lapCanvas, lCtx] = makeCanvas(256, 160);
  lCtx.fillStyle = '#071122';
  lCtx.fillRect(0, 0, 256, 160);
  lCtx.fillStyle = '#0f1f3a';
  lCtx.fillRect(0, 0, 256, 22);
  // Browser dots + URL bar
  lCtx.fillStyle = '#f87171';
  lCtx.beginPath();
  lCtx.arc(12, 11, 3.5, 0, Math.PI * 2);
  lCtx.fill();
  lCtx.fillStyle = '#facc15';
  lCtx.beginPath();
  lCtx.arc(24, 11, 3.5, 0, Math.PI * 2);
  lCtx.fill();
  lCtx.fillStyle = '#34d399';
  lCtx.beginPath();
  lCtx.arc(36, 11, 3.5, 0, Math.PI * 2);
  lCtx.fill();
  lCtx.fillStyle = '#1e293b';
  lCtx.fillRect(50, 5, 165, 12);
  lCtx.fillStyle = '#38bdf8';
  lCtx.fillRect(56, 9, 82, 4);
  // Content cards & mini chart line
  lCtx.fillStyle = '#0c1c36';
  lCtx.fillRect(14, 34, 146, 74);
  lCtx.fillRect(168, 34, 74, 112);
  lCtx.fillRect(14, 116, 146, 30);
  lCtx.strokeStyle = '#22d3ee';
  lCtx.lineWidth = 2.5;
  lCtx.beginPath();
  lCtx.moveTo(22, 92);
  lCtx.lineTo(48, 76);
  lCtx.lineTo(76, 82);
  lCtx.lineTo(106, 56);
  lCtx.lineTo(148, 62);
  lCtx.stroke();
  lCtx.fillStyle = '#34d399';
  lCtx.fillRect(178, 46, 52, 8);
  lCtx.fillStyle = '#38bdf8';
  lCtx.fillRect(178, 64, 42, 6);
  lCtx.fillRect(178, 78, 48, 6);
  const laptopScreenMap = new THREE.CanvasTexture(lapCanvas);
  laptopScreenMap.colorSpace = THREE.SRGBColorSpace;
  laptopScreenMap.anisotropy = maxAnisotropy;

  // 8. Crinkled Gold Kapton MLI Foil Normal Map for LEO Satellite (128x128)
  const [foilCanvas, fc] = makeCanvas(128, 128);
  const fImg = fc.createImageData(128, 128);
  const fd = fImg.data;
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 128; x++) {
      const v =
        0.5 +
        0.25 * Math.sin(x * 0.27 + Math.cos(y * 0.21) * 2.2) +
        0.2 * Math.cos(y * 0.34 - Math.sin(x * 0.19) * 1.8);
      const b = Math.max(0, Math.min(255, Math.round(v * 255)));
      const idx = (y * 128 + x) * 4;
      fd[idx] = b;
      fd[idx + 1] = b;
      fd[idx + 2] = b;
      fd[idx + 3] = 255;
    }
  }
  fc.putImageData(fImg, 0, 0);
  const goldFoilNormal = heightCanvasToNormalTexture(foilCanvas, 3.6, maxAnisotropy, 2, 2);

  // 9. Photovoltaic Solar Cell Map for LEO Satellite (256x256)
  const [solarCanvas, sCtx] = makeCanvas(256, 256);
  sCtx.fillStyle = '#091d40';
  sCtx.fillRect(0, 0, 256, 256);
  sCtx.fillStyle = '#143c7a';
  for (let x = 4; x < 256; x += 32) {
    for (let y = 4; y < 256; y += 64) {
      sCtx.fillRect(x, y, 25, 56);
      // Fine silver micro-busbars
      sCtx.fillStyle = 'rgba(186, 230, 253, 0.25)';
      sCtx.fillRect(x + 12, y, 1.5, 56);
      sCtx.fillStyle = '#143c7a';
    }
  }
  sCtx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
  sCtx.lineWidth = 1.5;
  for (let x = 0; x <= 256; x += 32) {
    sCtx.beginPath();
    sCtx.moveTo(x, 0);
    sCtx.lineTo(x, 256);
    sCtx.stroke();
  }
  for (let y = 0; y <= 256; y += 64) {
    sCtx.beginPath();
    sCtx.moveTo(0, y);
    sCtx.lineTo(256, y);
    sCtx.stroke();
  }
  const solarCellMap = new THREE.CanvasTexture(solarCanvas);
  solarCellMap.colorSpace = THREE.SRGBColorSpace;
  solarCellMap.anisotropy = maxAnisotropy;

  // 10. Radial Contact Shadow Disc
  const [shadowCanvas, shCtx] = makeCanvas(128, 128);
  const shGrad = shCtx.createRadialGradient(64, 64, 8, 64, 64, 62);
  shGrad.addColorStop(0, 'rgba(0, 0, 0, 0.76)');
  shGrad.addColorStop(0.58, 'rgba(0, 0, 0, 0.34)');
  shGrad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadowMap = new THREE.CanvasTexture(shadowCanvas);

  // 11. Soft Additive Glow Halo Sprite
  const [glowCanvas, glCtx] = makeCanvas(128, 128);
  const glGrad = glCtx.createRadialGradient(64, 64, 2, 64, 64, 62);
  glGrad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  glGrad.addColorStop(0.28, 'rgba(255, 255, 255, 0.75)');
  glGrad.addColorStop(0.62, 'rgba(255, 255, 255, 0.18)');
  glGrad.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
  glCtx.fillStyle = glGrad;
  glCtx.fillRect(0, 0, 128, 128);
  const glowSpriteMap = new THREE.CanvasTexture(glowCanvas);
  glowSpriteMap.colorSpace = THREE.SRGBColorSpace;

  return {
    gridFloorMap,
    gridFloorNormal,
    oceanSurfaceMap,
    oceanNormalMap,
    brushedMetalBump,
    brushedMetalNormal,
    serverRackFrontMap,
    glassFacadeMap,
    glassFacadeNormal,
    woodDeskMap,
    laptopScreenMap,
    goldFoilNormal,
    solarCellMap,
    contactShadowMap,
    glowSpriteMap,
    dispose: () => {
      gridFloorMap.dispose();
      gridFloorNormal.dispose();
      oceanSurfaceMap.dispose();
      oceanNormalMap.dispose();
      brushedMetalBump.dispose();
      brushedMetalNormal.dispose();
      serverRackFrontMap.dispose();
      glassFacadeMap.dispose();
      glassFacadeNormal.dispose();
      woodDeskMap.dispose();
      laptopScreenMap.dispose();
      goldFoilNormal.dispose();
      solarCellMap.dispose();
      contactShadowMap.dispose();
      glowSpriteMap.dispose();
    },
  };
}

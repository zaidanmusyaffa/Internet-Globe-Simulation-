import * as THREE from 'three';

export interface EarthTextureBundle {
  albedoMap: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  cloudMap: THREE.CanvasTexture;
  glowSpriteMap: THREE.CanvasTexture;
  solarCellMap: THREE.CanvasTexture;
  dispose: () => void;
}

type LonLat = [number, number];

// High-detail geographic landmass polygons ([lon, lat] degrees)
// Refined coastlines for Nusantara/Indonesia, SE Asia, East Asia, Europe, Africa, Americas, Oceania, Polar
const LAND_POLYGONS: LonLat[][] = [
  // North America + Central America + Alaska + Hudson Bay + Baja + Florida
  [
    [-166, 65], [-162, 69], [-156, 71.3], [-142, 70], [-132, 69.5], [-122, 69.5],
    [-108, 68.5], [-96, 69.5], [-88, 66], [-94, 62], [-92, 57], [-82, 54], [-79, 52],
    [-78, 62], [-66, 60], [-61, 56], [-55, 52], [-60, 46], [-66, 44.5], [-70, 42],
    [-74, 40.5], [-75.5, 36], [-80, 32], [-80.2, 25.2], [-82.5, 27.5], [-84, 30],
    [-89.5, 29.2], [-95, 29], [-97.2, 26], [-96.5, 19.5], [-91, 18.5], [-89.5, 21.3],
    [-86.8, 21.2], [-88.2, 16], [-83.5, 15], [-83.2, 10], [-79.5, 9], [-77.5, 8],
    [-80.5, 7.5], [-84.5, 9.8], [-88.5, 13.2], [-93.5, 16], [-100, 16.8], [-105.5, 20.5],
    [-109.2, 25.5], [-113.5, 31], [-110.2, 24], [-112.5, 26.5], [-115.5, 30], [-117.2, 32.6],
    [-120.5, 34.5], [-122.5, 37.8], [-124.4, 41.8], [-124.2, 48.2], [-129, 53], [-136, 58],
    [-146, 60.5], [-152, 59], [-159, 56], [-164, 55], [-161, 59], [-165, 62],
  ],
  // Baffin Island & Canadian Arctic Archipelago
  [
    [-80, 72], [-72, 71], [-64, 66], [-68, 62.5], [-77, 65], [-85, 70],
  ],
  [
    [-116, 73], [-104, 73.5], [-100, 69.5], [-114, 69],
  ],
  // Cuba & Hispaniola
  [
    [-84.5, 21.8], [-80, 23.1], [-74.5, 20.2], [-77.5, 19.9], [-82.5, 22.3],
  ],
  [
    [-74, 18.5], [-68.5, 18.4], [-69.5, 19.8], [-73.5, 19.8],
  ],
  // Greenland
  [
    [-51.5, 60], [-43, 60.2], [-37, 65.5], [-24, 70], [-18, 76], [-17, 81.5],
    [-33, 83.2], [-50, 82.2], [-64, 80.5], [-70, 76.5], [-56, 71], [-53, 64],
  ],
  // Iceland
  [
    [-24, 64], [-19, 63.5], [-14, 65], [-16, 66.4], [-22, 66],
  ],
  // South America
  [
    [-78, 9], [-75, 11], [-71, 12], [-62, 10.5], [-52, 4.5], [-49.5, 0.5],
    [-42, -2.8], [-35, -5.8], [-35, -9.5], [-38.5, -13], [-39.5, -18], [-41, -22.5],
    [-48, -26], [-53.5, -34], [-58, -38.5], [-64, -42], [-67.5, -51], [-67, -54.8],
    [-72, -54], [-75, -48], [-73.5, -38], [-71.5, -30], [-70.5, -18.5], [-77, -12],
    [-81.2, -5], [-80, -1], [-78.5, 2.5],
  ],
  // Continental Europe (Iberia, France, Italy boot, Balkans, Scandinavia, Eastern Europe)
  [
    [-9.2, 37], [-9.3, 42.8], [-2, 43.4], [-4.5, 48.2], [1.8, 51], [6.5, 53.5],
    [8.5, 55.5], [10.5, 57.6], [8.5, 58.2], [5, 60.5], [7, 63], [14, 68], [20, 70],
    [29, 71], [41, 67.5], [44, 66], [58, 69], [61, 52], [47, 46], [39, 44.5],
    [33, 45.5], [29, 41.2], [26, 39], [23, 36.6], [20, 39.5], [14, 45], [12.5, 44],
    [16.2, 41.2], [18.4, 40.2], [16, 38], [13.5, 41], [9, 44.4], [5, 43.2],
    [3, 42.2], [0, 39], [-5.5, 36],
  ],
  // Great Britain & Ireland & Sicily/Sardinia
  [
    [-5.6, 50.1], [1.4, 51.2], [1.7, 52.8], [-1.5, 55.5], [-2.1, 57.6], [-4.8, 58.6],
    [-5.8, 56.5], [-4.5, 54.5], [-5.2, 51.8],
  ],
  [
    [-10.2, 51.8], [-6.2, 52.2], [-5.8, 55.2], [-9.8, 54.4],
  ],
  [
    [12.5, 37.8], [15.6, 38.2], [15.2, 36.8],
  ],
  // Africa
  [
    [-17.4, 14.8], [-16, 21], [-13, 27.5], [-9.5, 32], [-5.6, 35.8], [3, 36.8],
    [10.8, 37.1], [11.5, 33], [20, 32.5], [25, 31.5], [32.6, 31.2], [35, 26],
    [39.5, 18], [43.3, 12.6], [51.3, 11.8], [49, 6], [42, -1], [40.5, -10.5],
    [40.6, -15.2], [35, -20], [33, -26], [28, -33], [20, -34.8], [18.2, -33.8],
    [15.2, -26], [12.2, -17], [13, -8.5], [9.4, 0.5], [9.2, 4.2], [3.4, 6.4],
    [-3, 5.2], [-8, 4.5], [-13.5, 9], [-16.6, 12],
  ],
  // Madagascar
  [
    [43.8, -25.2], [47.2, -25.0], [49.8, -15.5], [49.2, -12.0], [46.5, -15.5], [44.2, -20.2],
  ],
  // Asia (Anatolia, Arabia, Iran, India, Indochina, Malay Peninsula, China, Korea, Russia, Kamchatka)
  [
    [26.5, 40], [35, 41.8], [41, 41.5], [49, 40.5], [53, 45], [61, 52], [58, 69],
    [72, 72.5], [88, 73.5], [104, 77.2], [124, 73], [146, 71.5], [170, 69.5],
    [179, 66], [170, 60.5], [162, 60], [160, 52], [156, 51], [155, 58], [142, 59],
    [141, 53.5], [136, 45], [131, 42.5], [129.3, 35.2], [126.2, 34.8], [126, 38],
    [124, 40], [121, 39], [118, 39], [122.2, 37.2], [120, 35], [121.8, 31],
    [120.5, 27], [116.5, 23.2], [110, 20.5], [108, 21.4], [106, 18.5], [109.3, 13],
    [105.2, 8.8], [102.5, 12.5], [100.5, 13.5], [100, 9.5], [103.8, 1.3], [101.2, 3.2],
    [98.8, 8], [97.5, 16.2], [94.3, 16.2], [92, 21.5], [88.5, 22], [85, 19.5],
    [80.2, 13], [77.5, 8.1], [74.5, 14.5], [72.6, 20.5], [69, 22.8], [66.5, 25],
    [59, 25.3], [56.3, 27], [51, 29.8], [48.5, 29.5], [51, 25.5], [56.2, 26],
    [59.6, 22.5], [54, 17], [44, 12.8], [40, 20], [35, 28], [35.5, 36.8], [29, 36.5],
  ],
  // Sri Lanka
  [
    [79.8, 6.0], [81.8, 6.8], [81.2, 9.6], [79.9, 8.5],
  ],
  // Japan Archipelago (Honshu, Hokkaido, Kyushu)
  [
    [130.8, 33.9], [133.5, 34.4], [136.8, 34.5], [139.8, 35.2], [140.8, 36.5],
    [141.8, 39.8], [141.3, 41.4], [139.8, 40.5], [139.2, 38], [136.8, 37.2],
    [133.5, 35.6], [131.0, 34.4],
  ],
  [
    [140.1, 41.8], [143.2, 42.3], [145.6, 43.3], [144.8, 44.3], [141.8, 45.4],
    [141.1, 43.4],
  ],
  [
    [129.8, 31.3], [131.5, 31.8], [131.8, 33.5], [129.9, 33.4],
  ],
  // Taiwan & Philippines (Luzon, Visayas, Mindanao)
  [
    [120.2, 22.1], [121.6, 22.8], [121.9, 25.2], [120.8, 24.8], [120.1, 23.2],
  ],
  [
    [120.1, 14.3], [122.8, 13.4], [124.1, 12.9], [122.4, 16.5], [122.2, 18.5],
    [120.5, 18.3], [119.8, 16.0],
  ],
  [
    [122.0, 6.9], [125.5, 5.8], [126.4, 7.6], [125.6, 9.6], [123.5, 8.6], [122.3, 7.8],
  ],
  // Indonesia: Sumatra
  [
    [95.3, 5.5], [97.8, 4.6], [99.6, 3.2], [102.2, 1.4], [104.2, -1.2],
    [105.8, -5.8], [104.4, -5.9], [102.3, -3.9], [100.3, -1.2], [98.2, 1.5], [96.2, 3.8],
  ],
  // Indonesia: Java, Bali & Nusa Tenggara
  [
    [105.2, -6.1], [106.9, -6.1], [108.6, -6.5], [111.5, -6.8], [114.4, -7.8],
    [114.4, -8.5], [112.0, -8.3], [109.2, -7.8], [106.4, -7.3], [105.4, -6.8],
  ],
  [
    [114.6, -8.2], [117.5, -8.5], [120.5, -8.7], [123.5, -9.8], [122.2, -10.3],
    [118.8, -9.0], [115.2, -8.7],
  ],
  // Borneo (Kalimantan, Sabah, Sarawak)
  [
    [108.9, 1.6], [111.5, 2.5], [114.6, 4.8], [117.2, 6.9], [119.1, 5.2],
    [118.0, 2.2], [118.9, 1.0], [117.4, -1.2], [116.2, -3.8], [114.4, -3.5],
    [111.4, -3.4], [109.9, -2.5], [109.1, -0.5],
  ],
  // Indonesia: Sulawesi (authentic K-shape)
  [
    [119.2, -5.6], [120.4, -5.5], [120.3, -3.5], [121.6, -3.3], [122.6, -4.6],
    [122.9, -3.6], [121.8, -2.2], [123.2, -0.9], [121.6, -1.1], [120.7, -0.8],
    [121.2, 0.5], [125.1, 1.6], [124.2, 1.2], [120.8, 1.2], [119.8, 0.3],
    [118.8, -2.6], [119.3, -4.1],
  ],
  // New Guinea (Papua & PNG)
  [
    [131.0, -1.1], [134.2, -1.0], [136.5, -2.4], [140.8, -2.6], [145.2, -4.2],
    [148.0, -6.6], [150.7, -10.3], [147.2, -9.5], [143.5, -8.2], [140.5, -8.4],
    [138.0, -6.5], [135.2, -4.6], [132.5, -3.5], [132.2, -2.2],
  ],
  // Australia + Tasmania
  [
    [113.5, -22.2], [118.8, -20.2], [122.5, -17.2], [126.5, -14.2], [131.0, -11.8],
    [136.6, -12.4], [136.8, -15.5], [140.8, -17.5], [142.5, -10.8], [145.6, -16.5],
    [149.2, -21.2], [153.5, -27.8], [151.3, -33.9], [149.8, -37.5], [145.0, -38.4],
    [140.2, -37.8], [137.8, -35.2], [135.5, -34.5], [131.0, -31.8], [124.0, -33.2],
    [115.1, -34.4], [115.6, -31.5], [113.4, -26.2],
  ],
  [
    [144.8, -41.0], [148.3, -41.0], [147.5, -43.4], [145.2, -42.8],
  ],
  // New Zealand (North & South Islands)
  [
    [172.7, -34.5], [175.8, -36.8], [178.4, -37.7], [176.2, -40.8], [174.8, -41.4],
    [173.8, -39.2], [174.4, -36.8],
  ],
  [
    [172.8, -40.6], [174.2, -41.5], [171.2, -44.6], [168.4, -46.6], [166.5, -45.8],
    [169.8, -43.0],
  ],
  // Antarctica polar shelf
  [
    [-180, -72], [-150, -75], [-120, -73.5], [-90, -72.5], [-62, -64.5], [-56, -65],
    [-42, -76], [-10, -71], [25, -70], [65, -67.5], [105, -66.5], [145, -67.5],
    [172, -72], [180, -72], [180, -90], [-180, -90],
  ],
];

// Realistic metropolitan city-light clusters & arterial corridors ([lon, lat, intensity])
const CITY_LIGHTS: [number, number, number][] = [
  // Indonesia & Southeast Asia (dense Java corridor + Singapore/KL/Bangkok/Manila/HCMC)
  [106.85, -6.21, 1.0], [107.61, -6.91, 0.85], [109.13, -6.87, 0.6], [110.42, -6.99, 0.78],
  [110.36, -7.79, 0.72], [112.75, -7.25, 0.92], [115.21, -8.65, 0.65], [98.67, 3.59, 0.7],
  [104.76, -2.99, 0.58], [119.43, -5.14, 0.65], [116.83, -1.26, 0.52],
  [103.82, 1.35, 1.0], [101.68, 3.14, 0.92], [100.33, 5.41, 0.68], [100.5, 13.75, 0.96],
  [106.66, 10.82, 0.88], [105.85, 21.03, 0.82], [121.0, 14.6, 0.92], [123.89, 10.31, 0.6],
  // East Asia (Tokaido megaregion, Seoul, Shanghai, Beijing, Pearl River Delta, Taipei)
  [139.65, 35.68, 1.0], [136.9, 35.18, 0.92], [135.5, 34.69, 0.98], [130.4, 33.59, 0.82],
  [141.35, 43.06, 0.72], [126.97, 37.56, 1.0], [129.07, 35.18, 0.84], [121.47, 31.23, 1.0],
  [120.15, 30.27, 0.86], [118.79, 32.06, 0.84], [116.4, 39.9, 1.0], [117.2, 39.12, 0.9],
  [114.17, 22.32, 1.0], [113.26, 23.13, 0.96], [121.56, 25.03, 0.92], [104.06, 30.57, 0.82],
  [114.3, 30.59, 0.84], [108.94, 34.34, 0.76],
  // South Asia & Middle East (Indo-Gangetic plain, Mumbai, Bengaluru, Dubai, Nile Valley)
  [77.2, 28.61, 1.0], [72.87, 19.07, 1.0], [73.85, 18.52, 0.82], [77.59, 12.97, 0.9],
  [80.27, 13.08, 0.85], [78.48, 17.38, 0.85], [88.36, 22.57, 0.9], [74.35, 31.52, 0.88],
  [67.01, 24.86, 0.85], [90.41, 23.81, 0.82],
  [55.27, 25.2, 0.96], [51.53, 25.29, 0.82], [46.67, 24.71, 0.86], [39.17, 21.49, 0.78],
  [51.39, 35.69, 0.88], [31.23, 30.04, 0.98], [30.8, 27.2, 0.65], [28.97, 41.01, 0.95],
  [34.78, 32.08, 0.84],
  // Europe (Blue Banana: London-Benelux-Rhine-Milan, Paris, Madrid, Berlin, Moscow)
  [-0.13, 51.51, 1.0], [-2.24, 53.48, 0.86], [2.35, 48.85, 0.98], [4.9, 52.37, 0.95],
  [4.35, 50.85, 0.94], [6.96, 50.94, 0.92], [8.68, 50.11, 0.96], [11.58, 48.13, 0.86],
  [13.4, 52.52, 0.9], [9.19, 45.46, 0.94], [12.49, 41.9, 0.88], [14.26, 40.85, 0.82],
  [-3.7, 40.42, 0.92], [2.17, 41.38, 0.86], [-9.14, 38.72, 0.78], [16.37, 48.2, 0.82],
  [21.01, 52.23, 0.84], [18.06, 59.33, 0.76], [30.31, 59.93, 0.82], [37.62, 55.75, 0.96],
  // Americas (BosWash, Midwest, Texas, California, Mexico City, São Paulo-Rio, Buenos Aires)
  [-74.0, 40.71, 1.0], [-71.06, 42.36, 0.9], [-75.16, 39.95, 0.92], [-77.03, 38.9, 0.96],
  [-77.49, 39.04, 0.98], [-84.39, 33.75, 0.88], [-80.19, 25.76, 0.9], [-87.63, 41.88, 0.95],
  [-83.05, 42.33, 0.86], [-79.38, 43.65, 0.92], [-73.57, 45.5, 0.84], [-96.8, 32.78, 0.92],
  [-95.37, 29.76, 0.92], [-104.99, 39.74, 0.8], [-112.07, 33.45, 0.85], [-118.24, 34.05, 1.0],
  [-122.42, 37.77, 0.96], [-121.89, 37.34, 0.96], [-122.33, 47.61, 0.86], [-99.13, 19.43, 0.96],
  [-103.35, 20.66, 0.78], [-74.07, 4.71, 0.78], [-77.04, -12.04, 0.74], [-46.63, -23.55, 0.98],
  [-43.17, -22.91, 0.9], [-58.38, -34.6, 0.92], [-70.66, -33.45, 0.8],
  // Oceania & Sub-Saharan Africa
  [151.21, -33.87, 0.96], [144.96, -37.81, 0.9], [153.02, -27.47, 0.82], [115.86, -31.95, 0.74],
  [174.76, -36.85, 0.76], [28.04, -26.2, 0.88], [18.42, -33.92, 0.76], [3.38, 6.52, 0.86],
  [36.82, -1.29, 0.72],
];

// Fast deterministic periodic 2D value noise + FBM (runs in ~15ms for 1024x512!)
const PERM = new Uint8Array(512);
(() => {
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  let seed = 13379;
  for (let i = 255; i > 0; i--) {
    seed = (seed * 16807) % 2147483647;
    const j = seed % (i + 1);
    const tmp = p[i];
    p[i] = p[j];
    p[j] = tmp;
  }
  for (let i = 0; i < 512; i++) PERM[i] = p[i & 255];
})();

function hash2Periodic(ix: number, iy: number, periodX: number): number {
  const px = ((ix % periodX) + periodX) % periodX;
  const py = iy & 255;
  return PERM[(PERM[px & 255] + py) & 255] * (1 / 255);
}

function valueNoisePeriodic(x: number, y: number, periodX: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2Periodic(ix, iy, periodX);
  const b = hash2Periodic(ix + 1, iy, periodX);
  const c = hash2Periodic(ix, iy + 1, periodX);
  const d = hash2Periodic(ix + 1, iy + 1, periodX);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbmPeriodic(u: number, v: number, baseFreqX: number, octaves: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freqX = baseFreqX;
  let freqY = baseFreqX * 0.5;
  for (let o = 0; o < octaves; o++) {
    sum += amp * valueNoisePeriodic(u * freqX, v * freqY, freqX);
    norm += amp;
    amp *= 0.5;
    freqX *= 2;
    freqY *= 2;
  }
  return sum / norm;
}

function lonToX(lon: number, width: number): number {
  return ((lon + 180) / 360) * width;
}

function latToY(lat: number, height: number): number {
  return ((90 - lat) / 180) * height;
}

function tracePoly(ctx: CanvasRenderingContext2D, poly: LonLat[], w: number, h: number): void {
  const n = poly.length;
  if (n < 3) return;
  const isAntarctica = poly[0][1] <= -60 && poly[n - 1][1] <= -85;
  ctx.beginPath();
  if (isAntarctica) {
    poly.forEach(([lon, lat], idx) => {
      const x = lonToX(lon, w);
      const y = latToY(lat, h);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    return;
  }

  const pts = poly.map(([lon, lat]) => [lonToX(lon, w), latToY(lat, h)] as const);
  const startX = (pts[n - 1][0] + pts[0][0]) * 0.5;
  const startY = (pts[n - 1][1] + pts[0][1]) * 0.5;
  ctx.moveTo(startX, startY);
  for (let i = 0; i < n; i++) {
    const curr = pts[i];
    const next = pts[(i + 1) % n];
    const midX = (curr[0] + next[0]) * 0.5;
    const midY = (curr[1] + next[1]) * 0.5;
    ctx.quadraticCurveTo(curr[0], curr[1], midX, midY);
  }
  ctx.closePath();
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

export function createEarthTextures(maxAnisotropy: number): EarthTextureBundle {
  // High-resolution satellite maps (2048x1024 Albedo/Emissive, 1024x512 Relief/Roughness/Normal)
  const W = 2048;
  const H = 1024;
  const S = W / 1024;
  const LW = 1024;
  const LH = 512;

  // -------------------------------------------------------------------------
  // 0. LAND MASK & COASTAL SHELF DISTANCE FIELD (1024x512)
  // -------------------------------------------------------------------------
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = LW;
  maskCanvas.height = LH;
  const mCtx = maskCanvas.getContext('2d')!;
  mCtx.fillStyle = '#000000';
  mCtx.fillRect(0, 0, LW, LH);

  // Subtle natural continental shelf transition (stored in Blue channel)
  mCtx.save();
  mCtx.lineJoin = 'round';
  mCtx.strokeStyle = 'rgb(0, 0, 72)';
  mCtx.lineWidth = 7;
  for (const poly of LAND_POLYGONS) {
    tracePoly(mCtx, poly, LW, LH);
    mCtx.stroke();
  }
  mCtx.strokeStyle = 'rgb(0, 0, 148)';
  mCtx.lineWidth = 3;
  for (const poly of LAND_POLYGONS) {
    tracePoly(mCtx, poly, LW, LH);
    mCtx.stroke();
  }
  mCtx.restore();

  // Solid land interior (stored in Red + Green channels)
  mCtx.fillStyle = 'rgb(255, 255, 255)';
  for (const poly of LAND_POLYGONS) {
    tracePoly(mCtx, poly, LW, LH);
    mCtx.fill();
  }

  // Mountain ranges height overlay (stored in Green channel elevation boost)
  const mountainRanges: [number, number, number, number, number, number][] = [
    // [lon, lat, rx, ry, rot, strength]
    [86, 31, 64, 16, -0.18, 1.0], // Himalayas & Tibetan Plateau
    [71, 37, 26, 14, 0.25, 0.85], // Hindu Kush & Pamirs
    [-70, -18, 12, 68, 0.14, 0.95], // Andes Spine
    [-113, 44, 17, 50, -0.22, 0.82], // Rocky Mountains & Sierra Nevada
    [10, 46.2, 22, 9, -0.08, 0.78], // European Alps
    [43, 42.8, 18, 7, 0.15, 0.72], // Caucasus
    [38, 8, 14, 24, 0.18, 0.68], // Ethiopian Highlands / East African Rift
    [138, -4.2, 24, 6, 0.12, 0.75], // New Guinea Central Range (Puncak Jaya)
    [138, 36.5, 9, 14, 0.35, 0.65], // Japanese Alps
    [101, -1.5, 6, 22, -0.58, 0.55], // Bukit Barisan Sumatra
    [110, -7.4, 18, 4, 0.08, 0.5], // Java Volcanic Arc
    [116, 2, 10, 12, 0.2, 0.52], // Borneo Interior Highlands
    [-100, 21, 14, 22, -0.45, 0.62], // Sierra Madre
    [14, 62, 10, 22, 0.32, 0.65], // Scandinavian Mountains
  ];

  const mtnCanvas = document.createElement('canvas');
  mtnCanvas.width = LW;
  mtnCanvas.height = LH;
  const mtnCtx = mtnCanvas.getContext('2d')!;
  mtnCtx.fillStyle = '#000000';
  mtnCtx.fillRect(0, 0, LW, LH);
  for (const [lon, lat, rx, ry, rot, str] of mountainRanges) {
    const cx = lonToX(lon, LW);
    const cy = latToY(lat, LH);
    mtnCtx.save();
    mtnCtx.translate(cx, cy);
    mtnCtx.rotate(rot);
    mtnCtx.scale(rx, ry);
    const mg = mtnCtx.createRadialGradient(0, 0, 0.04, 0, 0, 1);
    mg.addColorStop(0, `rgba(255,255,255,${str})`);
    mg.addColorStop(0.48, `rgba(175,175,175,${str * 0.52})`);
    mg.addColorStop(1, 'rgba(0,0,0,0)');
    mtnCtx.fillStyle = mg;
    mtnCtx.beginPath();
    mtnCtx.arc(0, 0, 1, 0, Math.PI * 2);
    mtnCtx.fill();
    mtnCtx.restore();
  }

  // Arid desert regions mask (Sahara, Arabia, Outback, Gobi, SW US, Atacama, Kalahari)
  const desertCanvas = document.createElement('canvas');
  desertCanvas.width = LW;
  desertCanvas.height = LH;
  const dCtx = desertCanvas.getContext('2d')!;
  dCtx.fillStyle = '#000000';
  dCtx.fillRect(0, 0, LW, LH);
  const aridZones: [number, number, number, number, number][] = [
    [13, 23, 108, 36, 1.0], // Sahara
    [46, 23, 46, 26, 0.95], // Arabian Desert
    [60, 32, 34, 20, 0.78], // Iranian / Thar Desert
    [92, 42, 68, 24, 0.82], // Gobi & Taklamakan
    [133, -25, 62, 30, 0.92], // Australian Outback
    [-111, 34, 38, 24, 0.76], // Mojave / Sonoran
    [19, -24, 24, 20, 0.72], // Kalahari & Namib
    [-69, -22, 12, 24, 0.72], // Atacama
  ];
  for (const [lon, lat, rx, ry, str] of aridZones) {
    const cx = lonToX(lon, LW);
    const cy = latToY(lat, LH);
    dCtx.save();
    dCtx.translate(cx, cy);
    dCtx.scale(rx, ry);
    const g = dCtx.createRadialGradient(0, 0, 0.05, 0, 0, 1);
    g.addColorStop(0, `rgba(255,255,255,${str})`);
    g.addColorStop(0.55, `rgba(185,185,185,${str * 0.45})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    dCtx.fillStyle = g;
    dCtx.beginPath();
    dCtx.arc(0, 0, 1, 0, Math.PI * 2);
    dCtx.fill();
    dCtx.restore();
  }

  const maskData = mCtx.getImageData(0, 0, LW, LH).data;
  const mtnData = mtnCtx.getImageData(0, 0, LW, LH).data;
  const desertData = dCtx.getImageData(0, 0, LW, LH).data;

  // -------------------------------------------------------------------------
  // 1. GOOGLE EARTH SATELLITE ALBEDO + HEIGHT + ROUGHNESS SYNTHESIS (1024x512 -> upscaled + crisped to 2048x1024)
  // -------------------------------------------------------------------------
  const satCanvas = document.createElement('canvas');
  satCanvas.width = LW;
  satCanvas.height = LH;
  const satCtx = satCanvas.getContext('2d')!;
  const satImg = satCtx.createImageData(LW, LH);
  const sd = satImg.data;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = LW;
  roughCanvas.height = LH;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(LW, LH);
  const rd = rImg.data;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = LW;
  bumpCanvas.height = LH;
  const bCtx = bumpCanvas.getContext('2d')!;
  const bImg = bCtx.createImageData(LW, LH);
  const bd = bImg.data;

  const heightField = new Float32Array(LW * LH);

  for (let y = 0; y < LH; y++) {
    const v = y / LH;
    const lat = 90 - v * 180;
    const absLat = Math.abs(lat);
    const polarFactor = Math.max(0, Math.min(1, (absLat - 65) / 14));
    const antarcticaIce = lat < -64 ? Math.min(1, (-64 - lat) / 8) : 0;

    for (let x = 0; x < LW; x++) {
      const u = x / LW;
      const idx = (y * LW + x) * 4;
      const pIdx = y * LW + x;

      const landBase = maskData[idx] / 255;
      const shelfVal = maskData[idx + 2] / 255;
      const mtnMask = mtnData[idx] / 255;
      const desertMask = desertData[idx] / 255;

      // Multi-octave natural FBM noise for coastlines, terrain biomes, and ocean bathymetry
      const nMacro = fbmPeriodic(u, v, 16, 4);
      const nDetail = fbmPeriodic(u + 0.37, v + 0.19, 64, 3);
      const ridge = 1 - Math.abs(fbmPeriodic(u + 0.11, v + 0.53, 32, 3) * 2 - 1);

      // Subtle fractal coastline edge modulation so borders feel photographic, never polygonal
      const coastPerturb = (nDetail - 0.5) * 0.24 + (nMacro - 0.5) * 0.12;
      const isLand = landBase + coastPerturb > 0.52;

      let r = 0;
      let g = 0;
      let b = 0;
      let rough = 0.22;
      let height = 0.08;

      if (!isLand) {
        // --- GOOGLE EARTH REALISTIC OCEAN BATHYMETRY ---
        // Mid-ocean ridges + deep abyssal plains + luminous turquoise continental shelves
        const lon = u * 360 - 180;
        const midAtlantic =
          Math.exp(-Math.pow((lon + 32 - Math.sin(v * Math.PI * 3) * 8) / 8, 2)) *
          (absLat < 62 ? 0.22 : 0.0);
        const pacificRise =
          Math.exp(-Math.pow((lon + 112) / 12, 2)) * (lat < 15 && lat > -55 ? 0.18 : 0.0);
        const bathy = Math.min(1, Math.max(0, nMacro * 0.45 + ridge * 0.28 + midAtlantic + pacificRise));

        // Subtle natural coastal turquoise shelf (Sunda Shelf, Caribbean, coasts — zero neon halo)
        const shelf = Math.max(0, Math.min(1, shelfVal * (0.65 + nMacro * 0.45)));

        // Deep abyssal navy -> royal pelagic blue -> subtle marine coastal teal
        r = 5 + bathy * 11 + shelf * 8;
        g = 21 + bathy * 24 + shelf * 36;
        b = 54 + bathy * 42 + shelf * 46;

        // Subtle polar sea-ice edge tint
        if (absLat > 74) {
          const iceSea = Math.min(0.65, (absLat - 74) / 14);
          r = r * (1 - iceSea) + 170 * iceSea;
          g = g * (1 - iceSea) + 205 * iceSea;
          b = b * (1 - iceSea) + 228 * iceSea;
          rough = 0.24 + iceSea * 0.35;
        } else {
          rough = 0.18 + shelf * 0.09 + (nDetail - 0.5) * 0.04;
        }
        height = 0.06 + bathy * 0.05 + shelf * 0.04;
      } else {
        // --- GOOGLE EARTH SATELLITE CONTINENTAL BIOMES ---
        // Base biome by latitude (equatorial rainforest -> temperate woods -> boreal taiga -> tundra)
        const eqWeight = Math.exp(-Math.pow(absLat / 16, 2));
        const tempWeight = Math.exp(-Math.pow((absLat - 42) / 18, 2));
        const taigaWeight = Math.exp(-Math.pow((absLat - 60) / 10, 2));

        // Rainforest deep emerald-olive
        let lr = 24 * eqWeight + 46 * tempWeight + 42 * taigaWeight + 56 * (1 - eqWeight - tempWeight - taigaWeight);
        let lg = 76 * eqWeight + 86 * tempWeight + 66 * taigaWeight + 76 * (1 - eqWeight - tempWeight - taigaWeight);
        let lb = 34 * eqWeight + 44 * tempWeight + 46 * taigaWeight + 46 * (1 - eqWeight - tempWeight - taigaWeight);

        // Organic forest / agricultural / grassland canopy texture modulation
        const canopyVar = (nMacro - 0.5) * 34 + (nDetail - 0.5) * 26;
        lr += canopyVar * 0.9;
        lg += canopyVar * 1.1;
        lb += canopyVar * 0.55;

        // Blend realistic arid deserts (Sahara sand ochre, Australian red outback, Gobi dust)
        const arid = Math.max(0, Math.min(1, desertMask * (0.72 + nMacro * 0.55)));
        if (arid > 0.02) {
          const isOutback = lat < -10 && u > 0.78;
          const dr = (isOutback ? 178 : 196) + (nDetail - 0.5) * 34;
          const dg = (isOutback ? 114 : 162) + (nDetail - 0.5) * 26;
          const db = (isOutback ? 74 : 112) + (nDetail - 0.5) * 20;
          lr = lr * (1 - arid) + dr * arid;
          lg = lg * (1 - arid) + dg * arid;
          lb = lb * (1 - arid) + db * arid;
        }

        // Mountain relief & elevation
        const elev = Math.min(
          1,
          0.26 + nMacro * 0.16 + mtnMask * (0.42 + ridge * 0.42) + nDetail * 0.08
        );
        height = elev;

        // Exposed alpine rock & sunlit snow ridges on high peaks (Himalayas, Andes, Rockies, Alps)
        if (elev > 0.56) {
          const rockT = Math.min(1, (elev - 0.56) / 0.2);
          const rockR = 114 + (nDetail - 0.5) * 26;
          const rockG = 106 + (nDetail - 0.5) * 24;
          const rockB = 98 + (nDetail - 0.5) * 22;
          lr = lr * (1 - rockT) + rockR * rockT;
          lg = lg * (1 - rockT) + rockG * rockT;
          lb = lb * (1 - rockT) + rockB * rockT;
        }
        if (elev > 0.74) {
          const snowT = Math.min(1, (elev - 0.74) / 0.16);
          lr = lr * (1 - snowT) + 236 * snowT;
          lg = lg * (1 - snowT) + 242 * snowT;
          lb = lb * (1 - snowT) + 248 * snowT;
        }

        // Greenland & Polar Ice Sheets
        const isGreenland = lat > 59 && u > 0.28 && u < 0.46;
        const iceMix = Math.max(
          antarcticaIce,
          isGreenland ? Math.min(1, 0.78 + nMacro * 0.25) : polarFactor * (0.65 + nDetail * 0.45)
        );
        if (iceMix > 0.05) {
          const iceR = 222 + (nDetail - 0.5) * 18;
          const iceG = 232 + (nDetail - 0.5) * 16;
          const iceB = 242 + (nDetail - 0.5) * 14;
          lr = lr * (1 - iceMix) + iceR * iceMix;
          lg = lg * (1 - iceMix) + iceG * iceMix;
          lb = lb * (1 - iceMix) + iceB * iceMix;
        }

        r = lr;
        g = lg;
        b = lb;
        rough = iceMix > 0.5 ? 0.54 : 0.84 + (nDetail - 0.5) * 0.1;
      }

      heightField[pIdx] = height;
      sd[idx] = clampByte(r);
      sd[idx + 1] = clampByte(g);
      sd[idx + 2] = clampByte(b);
      sd[idx + 3] = 255;

      const rByte = clampByte(rough * 255);
      rd[idx] = rByte;
      rd[idx + 1] = rByte;
      rd[idx + 2] = rByte;
      rd[idx + 3] = 255;

      const bByte = clampByte(height * 255);
      bd[idx] = bByte;
      bd[idx + 1] = bByte;
      bd[idx + 2] = bByte;
      bd[idx + 3] = 255;
    }
  }

  // Bake subtle Google Earth directional hillshade into satellite albedo & compute Sobel Normal Map
  const normCanvas = document.createElement('canvas');
  normCanvas.width = LW;
  normCanvas.height = LH;
  const nCtx = normCanvas.getContext('2d')!;
  const nImg = nCtx.createImageData(LW, LH);
  const nd = nImg.data;

  const sampleH = (x: number, y: number): number => {
    const cx = (x + LW) % LW;
    const cy = y < 0 ? 0 : y >= LH ? LH - 1 : y;
    return heightField[cy * LW + cx];
  };

  for (let y = 0; y < LH; y++) {
    for (let x = 0; x < LW; x++) {
      const hL = sampleH(x - 1, y);
      const hR = sampleH(x + 1, y);
      const hU = sampleH(x, y - 1);
      const hD = sampleH(x, y + 1);
      const dx = (hR - hL) * 4.4;
      const dy = (hD - hU) * 4.4;
      const dz = 1.0;
      const inv = 1 / Math.hypot(dx, dy, dz);

      const idx = (y * LW + x) * 4;
      nd[idx] = clampByte((-dx * inv * 0.5 + 0.5) * 255);
      nd[idx + 1] = clampByte((-dy * inv * 0.5 + 0.5) * 255);
      nd[idx + 2] = clampByte((dz * inv * 0.5 + 0.5) * 255);
      nd[idx + 3] = 255;

      // Subtle directional NW-to-SE hillshade micro-contrast on land relief
      if (heightField[y * LW + x] > 0.2) {
        const shade = 1 + (-dx * 0.14 - dy * 0.12);
        sd[idx] = clampByte(sd[idx] * shade);
        sd[idx + 1] = clampByte(sd[idx + 1] * shade);
        sd[idx + 2] = clampByte(sd[idx + 2] * shade);
      }
    }
  }

  satCtx.putImageData(satImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  nCtx.putImageData(nImg, 0, 0);

  // Upscale satellite imagery cleanly into 2048x1024 Albedo Canvas + subtle crisp coastline shoreline & rivers
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = W;
  albedoCanvas.height = H;
  const aCtx = albedoCanvas.getContext('2d')!;
  aCtx.imageSmoothingEnabled = true;
  aCtx.imageSmoothingQuality = 'high';
  aCtx.drawImage(satCanvas, 0, 0, W, H);

  // Subtle natural river basins (Amazon, Nile, Congo, Yangtze, Mississippi)
  const drawRiver = (pts: LonLat[], widthPx: number) => {
    aCtx.beginPath();
    pts.forEach(([lon, lat], i) => {
      const rx = lonToX(lon, W);
      const ry = latToY(lat, H);
      if (i === 0) aCtx.moveTo(rx, ry);
      else aCtx.lineTo(rx, ry);
    });
    aCtx.strokeStyle = 'rgba(18, 72, 108, 0.42)';
    aCtx.lineWidth = widthPx * S;
    aCtx.lineCap = 'round';
    aCtx.lineJoin = 'round';
    aCtx.stroke();
  };
  drawRiver([[-73, -4], [-65, -3], [-58, -2.5], [-50, 0]], 1.4); // Amazon
  drawRiver([[32.5, 15.5], [31.5, 22], [32.6, 26], [31.2, 30.8]], 1.2); // Nile
  drawRiver([[25, 0.5], [21, 1.5], [16, -3], [12.5, -6]], 1.1); // Congo
  drawRiver([[104, 30], [112, 30.5], [118, 31.8], [121.5, 31.3]], 1.1); // Yangtze
  drawRiver([[-93, 44], [-90, 38], [-91, 33], [-89.5, 29.2]], 1.1); // Mississippi

  const albedoMap = new THREE.CanvasTexture(albedoCanvas);
  albedoMap.colorSpace = THREE.SRGBColorSpace;
  albedoMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = maxAnisotropy;

  const normalMap = new THREE.CanvasTexture(normCanvas);
  normalMap.anisotropy = maxAnisotropy;

  // -------------------------------------------------------------------------
  // 2. ULTRA-CRISP SATELLITE NIGHT CITY LIGHTS (2048x1024 — Black Marble style)
  // -------------------------------------------------------------------------
  const emCanvas = document.createElement('canvas');
  emCanvas.width = W;
  emCanvas.height = H;
  const eCtx = emCanvas.getContext('2d')!;
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, W, H);

  // Subtle arterial glowing highway filaments between major regional metro pairs
  const lightCorridors: [LonLat, LonLat, number][] = [
    [[106.85, -6.21], [112.75, -7.25], 0.5], // Java Trans-Toll
    [[103.82, 1.35], [101.68, 3.14], 0.55], // SG - KL
    [[139.65, 35.68], [135.5, 34.69], 0.65], // Tokyo - Osaka
    [[121.47, 31.23], [116.4, 39.9], 0.45], // Shanghai - Beijing
    [[77.2, 28.61], [88.36, 22.57], 0.45], // Delhi - Kolkata
    [[31.23, 30.04], [32.6, 25.7], 0.55], // Nile River Valley
    [[-0.13, 51.51], [8.68, 50.11], 0.5], // London - Frankfurt
    [[8.68, 50.11], [9.19, 45.46], 0.48], // Frankfurt - Milan
    [[-71.06, 42.36], [-77.49, 39.04], 0.6], // US BosWash
    [[-122.42, 37.77], [-118.24, 34.05], 0.52], // California I-5
  ];
  for (const [[lon1, lat1], [lon2, lat2], alpha] of lightCorridors) {
    eCtx.strokeStyle = `rgba(251, 191, 36, ${alpha * 0.45})`;
    eCtx.lineWidth = 1.6 * S;
    eCtx.beginPath();
    eCtx.moveTo(lonToX(lon1, W), latToY(lat1, H));
    eCtx.lineTo(lonToX(lon2, W), latToY(lat2, H));
    eCtx.stroke();
  }

  for (const [lon, lat, intensity] of CITY_LIGHTS) {
    const cx = lonToX(lon, W);
    const cy = latToY(lat, H);
    const r = (4.2 + intensity * 6.8) * S;
    const g = eCtx.createRadialGradient(cx, cy, 0.3 * S, cx, cy, r);
    g.addColorStop(0, `rgba(255, 250, 212, ${0.95 * intensity})`);
    g.addColorStop(0.24, `rgba(251, 191, 36, ${0.42 * intensity})`);
    g.addColorStop(0.62, `rgba(234, 88, 12, ${0.12 * intensity})`);
    g.addColorStop(1, 'rgba(234, 88, 12, 0.0)');
    eCtx.fillStyle = g;
    eCtx.beginPath();
    eCtx.arc(cx, cy, r, 0, Math.PI * 2);
    eCtx.fill();

    // Fine satellite town constellations around metropolitan areas
    for (let s = 0; s < 14; s++) {
      const ang = (lon * 1.9 + lat * 2.7 + s * 0.87) % (Math.PI * 2);
      const dist = (1.6 + ((s * 2.3) % 7.5)) * S;
      const px = cx + Math.cos(ang) * dist;
      const py = cy + Math.sin(ang) * dist;
      eCtx.fillStyle =
        s % 3 === 0 ? 'rgba(255, 251, 224, 0.8)' : 'rgba(245, 158, 11, 0.45)';
      eCtx.beginPath();
      eCtx.arc(px, py, (0.55 + (s % 2) * 0.35) * S, 0, Math.PI * 2);
      eCtx.fill();
    }
  }

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.anisotropy = maxAnisotropy;

  // -------------------------------------------------------------------------
  // 3. GOOGLE EARTH VOLUMETRIC-STYLE SWIRLING CLOUD SYSTEM (1024x512 FBM)
  // -------------------------------------------------------------------------
  const CW = 1024;
  const CH = 512;
  const cloudCanvas = document.createElement('canvas');
  cloudCanvas.width = CW;
  cloudCanvas.height = CH;
  const cCtx = cloudCanvas.getContext('2d')!;
  const cImg = cCtx.createImageData(CW, CH);
  const cd = cImg.data;

  for (let y = 0; y < CH; y++) {
    const v = y / CH;
    const lat = 90 - v * 180;
    const absLat = Math.abs(lat);
    // Natural latitude cloud belt density: Equatorial ITCZ + 35-65 deg Atlantic/mid-lat frontal streaks
    const itcz = Math.exp(-Math.pow((lat - 3) / 10, 2)) * 0.2;
    const stormBelt = Math.exp(-Math.pow((absLat - 48) / 16, 2)) * 0.34;
    const polarFade = absLat > 78 ? Math.max(0, 1 - (absLat - 78) / 12) : 1;

    for (let x = 0; x < CW; x++) {
      const u = x / CW;
      // Domain-warped jet-stream streaks & cyclonic swirls matching orbital Earth photography
      const warpX = fbmPeriodic(u, v, 7, 2) * 0.11;
      const warpY = fbmPeriodic(u + 0.42, v + 0.28, 7, 2) * 0.055;
      const cloudMacro = fbmPeriodic(u + warpX, v + warpY, 10, 4);
      const streakWisps = fbmPeriodic(u * 2.2 - warpY * 1.4, v * 1.15 + warpX, 20, 3);
      const fineFeathers = fbmPeriodic(u * 3.0 + warpX, v * 2.4 - warpY, 36, 2);

      // Keep Sahara / Arabian desert belt predominantly clear like reference Earth photo
      const lon = u * 360 - 180;
      const saharaClear =
        Math.exp(-Math.pow((lat - 23) / 13, 2)) *
        Math.exp(-Math.pow((lon - 20) / 34, 2)) *
        0.34;

      const raw =
        cloudMacro * 0.56 +
        streakWisps * 0.3 +
        fineFeathers * 0.14 +
        itcz +
        stormBelt -
        saharaClear -
        0.52;
      const density = raw * 2.95 * polarFade;
      const alpha = Math.max(0, Math.min(1, density));
      const idx = (y * CW + x) * 4;
      const shade = 242 + Math.round(alpha * 13);
      cd[idx] = shade;
      cd[idx + 1] = Math.min(255, shade + 2);
      cd[idx + 2] = Math.min(255, shade + 5);
      cd[idx + 3] = clampByte(Math.pow(alpha, 1.35) * 238);
    }
  }
  cCtx.putImageData(cImg, 0, 0);

  const cloudMap = new THREE.CanvasTexture(cloudCanvas);
  cloudMap.colorSpace = THREE.SRGBColorSpace;
  cloudMap.wrapS = THREE.RepeatWrapping;
  cloudMap.anisotropy = maxAnisotropy;

  // -------------------------------------------------------------------------
  // 4. GLOW SPRITE & SOLAR CELL TEXTURES
  // -------------------------------------------------------------------------
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = 128;
  glowCanvas.height = 128;
  const glCtx = glowCanvas.getContext('2d')!;
  const glGrad = glCtx.createRadialGradient(64, 64, 2, 64, 64, 60);
  glGrad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  glGrad.addColorStop(0.24, 'rgba(255, 255, 255, 0.7)');
  glGrad.addColorStop(0.6, 'rgba(255, 255, 255, 0.15)');
  glGrad.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
  glCtx.fillStyle = glGrad;
  glCtx.fillRect(0, 0, 128, 128);
  const glowSpriteMap = new THREE.CanvasTexture(glowCanvas);
  glowSpriteMap.colorSpace = THREE.SRGBColorSpace;

  const solarCanvas = document.createElement('canvas');
  solarCanvas.width = 128;
  solarCanvas.height = 128;
  const sCtx = solarCanvas.getContext('2d')!;
  sCtx.fillStyle = '#0a1f44';
  sCtx.fillRect(0, 0, 128, 128);
  sCtx.fillStyle = '#1e40af';
  for (let x = 3; x < 128; x += 20) {
    for (let y = 3; y < 128; y += 32) {
      sCtx.fillRect(x, y, 15, 26);
    }
  }
  sCtx.strokeStyle = 'rgba(191, 219, 254, 0.45)';
  sCtx.lineWidth = 1;
  for (let x = 0; x <= 128; x += 20) {
    sCtx.beginPath();
    sCtx.moveTo(x, 0);
    sCtx.lineTo(x, 128);
    sCtx.stroke();
  }
  const solarCellMap = new THREE.CanvasTexture(solarCanvas);
  solarCellMap.colorSpace = THREE.SRGBColorSpace;

  return {
    albedoMap,
    emissiveMap,
    roughnessMap,
    bumpMap,
    normalMap,
    cloudMap,
    glowSpriteMap,
    solarCellMap,
    dispose: () => {
      albedoMap.dispose();
      emissiveMap.dispose();
      roughnessMap.dispose();
      bumpMap.dispose();
      normalMap.dispose();
      cloudMap.dispose();
      glowSpriteMap.dispose();
      solarCellMap.dispose();
    },
  };
}

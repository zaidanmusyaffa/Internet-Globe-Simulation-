import { EARTH_RADIUS, latLonToVec3 } from './globeData';

export type GeoLabelKind = 'country' | 'province' | 'city';

export interface GeoLabelEntry {
  id: string;
  name: string;
  kind: GeoLabelKind;
  lat: number;
  lon: number;
  /** 1 = top priority (major countries & megacities), 2 = regional / secondary */
  tier: 1 | 2;
  /** Approximate pixel width for deterministic 2D collision culling */
  approxWidthPx: number;
}

/**
 * Lightweight, accurate global country border polylines ([lat, lon] chains).
 * Covers major international terrestrial boundaries across all continents so zooming into
 * Asia, Indonesia, Europe, Africa, the Middle East, or the Americas renders crisp white borders.
 */
export const COUNTRY_BORDER_PATHS: [number, number][][] = [
  // --- SOUTHEAST ASIA & MARITIME ---
  // Indonesia / Malaysia (Borneo / Kalimantan)
  [[1.95, 109.65], [1.12, 110.45], [1.28, 111.55], [1.55, 112.95], [2.45, 114.65], [3.65, 115.65], [4.38, 116.15], [4.22, 117.85]],
  // Indonesia / Papua New Guinea (141°E Meridian)
  [[-2.6, 141.0], [-4.8, 141.0], [-6.8, 141.0], [-9.1, 141.0]],
  // Indonesia / Timor-Leste
  [[-8.95, 124.95], [-9.35, 125.1], [-9.45, 124.9]],
  // Thailand / Malaysia
  [[6.45, 100.12], [6.62, 100.85], [5.75, 101.15], [6.22, 102.08]],
  // Thailand / Myanmar
  [[20.45, 100.08], [19.4, 98.1], [17.9, 97.7], [15.4, 98.5], [12.0, 99.6], [10.0, 98.6]],
  // Thailand / Laos / Cambodia
  [[20.35, 100.15], [18.1, 102.6], [17.4, 104.8], [15.2, 105.6], [14.35, 105.2], [14.3, 103.4], [13.5, 102.4], [11.65, 102.9]],
  // Vietnam / Laos / Cambodia
  [[22.4, 102.15], [20.5, 104.5], [18.4, 105.1], [16.5, 106.6], [14.7, 107.6], [12.3, 107.5], [11.0, 106.0], [10.4, 104.45]],
  // China / Vietnam / Laos / Myanmar
  [[21.55, 108.05], [22.8, 106.7], [22.5, 103.9], [22.4, 102.15], [21.2, 101.2], [21.6, 100.0], [23.8, 98.7], [25.8, 98.6], [28.2, 97.4]],

  // --- EAST & SOUTH ASIA ---
  // China / India / Nepal / Bhutan
  [[28.2, 97.4], [27.9, 92.2], [27.4, 88.9], [28.0, 86.9], [29.8, 81.0], [31.6, 78.8], [34.5, 78.6], [35.9, 76.2]],
  // India / Pakistan
  [[35.9, 76.2], [32.7, 74.7], [30.1, 73.9], [27.9, 70.5], [24.7, 71.1], [23.8, 68.2]],
  // India / Bangladesh
  [[26.4, 88.2], [25.2, 89.8], [25.1, 92.2], [23.4, 91.2], [21.7, 89.1]],
  // China / Mongolia
  [[49.2, 87.8], [46.5, 91.0], [42.8, 96.5], [41.9, 105.0], [44.0, 111.8], [46.5, 119.5], [49.8, 116.7]],
  // Russia / Mongolia
  [[49.2, 87.8], [50.4, 92.5], [51.6, 99.0], [50.3, 106.5], [49.8, 116.7]],
  // Russia / China (Amur & Manchuria)
  [[49.8, 116.7], [53.3, 121.5], [50.2, 127.5], [48.4, 134.9], [45.0, 133.2], [42.4, 130.6]],
  // China / Kazakhstan & Kyrgyzstan
  [[49.2, 87.8], [46.8, 82.8], [44.5, 80.2], [42.2, 79.9], [40.2, 74.8], [37.4, 74.9]],
  // Russia / Kazakhstan
  [[49.2, 87.8], [51.0, 81.2], [54.4, 74.0], [54.8, 67.5], [51.2, 60.5], [51.3, 51.5], [46.6, 48.2]],
  // North Korea / South Korea (DMZ)
  [[37.8, 126.7], [38.25, 127.3], [38.6, 128.35]],

  // --- MIDDLE EAST ---
  // Saudi Arabia / Yemen / Oman / UAE / Jordan / Iraq
  [[29.35, 34.95], [32.15, 39.2], [29.1, 46.55], [26.0, 50.1], [24.1, 51.6], [22.7, 55.2], [19.0, 52.0], [17.4, 47.0], [16.4, 42.8]],
  // Iran / Iraq / Turkey / Afghanistan / Pakistan
  [[39.7, 44.8], [37.1, 44.8], [34.5, 45.6], [30.0, 48.0]],
  [[39.7, 44.8], [37.2, 42.4], [36.8, 36.6]],
  [[35.6, 61.2], [30.0, 60.9], [25.2, 61.5]],
  // Egypt / Israel / Palestine / Jordan
  [[31.3, 34.2], [29.5, 34.9]],

  // --- EUROPE ---
  // Spain / Portugal
  [[41.9, -8.8], [41.8, -6.5], [39.7, -7.5], [37.2, -7.4]],
  // Spain / France (Pyrenees)
  [[43.35, -1.78], [42.65, 0.5], [42.43, 3.16]],
  // France / Belgium / Germany / Switzerland / Italy
  [[51.08, 2.55], [49.9, 4.8], [49.5, 6.2], [49.0, 8.2], [47.58, 7.58], [46.2, 6.0], [45.85, 6.86], [43.78, 7.5]],
  // Germany / Poland / Czechia / Austria / Netherlands / Denmark
  [[54.85, 8.6], [54.82, 9.45]],
  [[53.2, 7.2], [51.8, 6.0], [50.75, 6.02]],
  [[53.9, 14.2], [52.3, 14.6], [50.87, 14.82], [50.3, 12.1], [48.77, 13.84], [47.55, 13.0], [47.55, 9.75]],
  // Italy / Switzerland / Austria / Slovenia
  [[45.85, 6.86], [46.5, 9.5], [47.0, 12.2], [46.52, 13.71], [45.58, 13.72]],
  // Poland / Ukraine / Belarus / Slovakia
  [[54.35, 22.8], [52.1, 23.6], [50.1, 23.4], [49.08, 22.55], [49.5, 18.85]],
  // Ukraine / Russia / Belarus / Romania
  [[52.1, 23.6], [52.1, 31.8], [50.3, 36.2], [47.2, 38.2]],
  [[48.2, 22.9], [47.9, 25.9], [45.3, 29.6]],
  // Norway / Sweden / Finland
  [[59.0, 11.4], [61.5, 12.3], [64.5, 14.0], [68.4, 18.1], [69.06, 20.55], [70.1, 28.0]],
  [[69.06, 20.55], [67.8, 23.5], [65.8, 24.15]],
  // Finland / Russia
  [[69.8, 29.0], [66.5, 29.8], [62.5, 31.2], [60.5, 27.8]],

  // --- AFRICA ---
  // Morocco / Algeria / Tunisia / Libya / Egypt
  [[35.1, -2.2], [32.0, -1.2], [27.7, -8.7]],
  [[37.0, 8.6], [33.5, 9.0], [30.2, 9.5]],
  [[33.1, 11.5], [30.2, 9.5], [23.5, 11.9], [20.0, 15.0], [19.5, 24.0]],
  [[31.6, 25.1], [22.0, 25.0], [22.0, 36.8]],
  // Sahel & West Africa (Mali, Niger, Chad, Sudan, Nigeria)
  [[27.7, -8.7], [25.0, -4.8], [20.5, 1.0], [19.2, 4.2], [23.5, 11.9]],
  [[19.2, 4.2], [14.5, 4.0], [13.5, 13.8]],
  [[13.5, 13.8], [13.5, 2.7], [6.4, 2.7]],
  [[20.0, 15.0], [15.0, 22.5], [10.0, 22.8]],
  [[22.0, 25.0], [15.5, 22.8], [9.5, 24.0], [9.5, 33.8], [14.2, 36.5], [18.0, 38.5]],
  // East & Southern Africa (Ethiopia, Kenya, Tanzania, DRC, South Africa, Namibia, Botswana)
  [[14.8, 37.0], [12.0, 42.3], [8.0, 47.0], [4.2, 41.8], [4.5, 35.8]],
  [[4.5, 35.8], [0.5, 34.0], [-1.0, 34.0], [-4.6, 39.2]],
  [[-1.0, 34.0], [-4.5, 29.6], [-8.8, 31.1], [-11.5, 35.0], [-10.5, 40.4]],
  [[4.8, 18.5], [4.0, 28.0], [-1.5, 29.5], [-8.5, 29.0], [-12.2, 29.5], [-11.0, 24.0], [-7.5, 20.0], [-5.8, 12.2]],
  [[-17.3, 11.8], [-17.8, 21.0], [-22.0, 20.0], [-28.5, 20.0], [-28.6, 16.5]],
  [[-18.0, 25.2], [-22.2, 29.3], [-25.7, 25.7], [-26.8, 20.6]],
  [[-22.2, 29.3], [-22.4, 31.3], [-26.8, 32.8]],

  // --- AMERICAS ---
  // USA / Canada (49th parallel & Great Lakes & Alaska)
  [[49.0, -123.2], [49.0, -110.0], [49.0, -95.2], [48.0, -89.5], [45.0, -82.5], [42.5, -82.8], [43.6, -79.0], [45.0, -74.7], [45.0, -71.5], [47.3, -69.0], [44.8, -67.0]],
  [[69.6, -141.0], [60.3, -141.0], [56.0, -130.0]],
  // USA / Mexico
  [[32.53, -117.12], [31.33, -111.0], [31.78, -106.5], [29.2, -103.5], [25.95, -97.15]],
  // Brazil / Colombia / Peru / Bolivia / Paraguay / Argentina / Uruguay
  [[4.0, -60.0], [1.2, -66.8], [-4.2, -70.0], [-7.4, -73.8], [-10.9, -69.5], [-13.5, -60.5], [-19.8, -58.0], [-24.0, -54.3], [-25.6, -54.6], [-30.2, -57.6], [-33.7, -53.4]],
  // Argentina / Chile (Andes)
  [[-22.8, -67.2], [-27.5, -68.9], [-33.0, -70.1], [-38.5, -71.0], [-45.0, -71.8], [-51.5, -72.5], [-54.8, -68.6]],
  // Argentina / Bolivia / Paraguay / Uruguay
  [[-22.8, -67.2], [-22.0, -62.6], [-25.3, -57.6], [-27.4, -55.9], [-30.2, -57.6], [-34.0, -58.4]],
  // Colombia / Venezuela / Ecuador / Peru
  [[11.8, -71.3], [7.0, -72.0], [6.2, -67.4], [1.2, -66.8]],
  [[1.4, -78.8], [0.0, -75.2], [-4.8, -78.0], [-3.4, -80.3]],
  [[-10.9, -69.5], [-17.5, -69.5], [-18.3, -70.4]],
];

/**
 * Dashed internal province / state boundary lines shown only at regional-to-close zoom
 * (opacity fades cleanly from 0 -> 0.35).
 */
export const PROVINCE_BORDER_PATHS: [number, number][][] = [
  // Indonesia internal provinces (Java, Sumatra, Kalimantan, Sulawesi)
  [[-6.0, 106.5], [-6.9, 106.4]], // Banten / Jawa Barat
  [[-6.8, 108.8], [-7.7, 108.8]], // Jawa Barat / Jawa Tengah
  [[-6.7, 111.6], [-8.2, 111.0]], // Jawa Tengah / Jawa Timur
  [[3.5, 98.0], [1.5, 100.3]], // Aceh / Sumut / Riau
  [[0.5, 100.5], [-1.5, 101.8]], // Sumbar / Jambi
  [[-1.6, 103.5], [-3.8, 102.3]], // Jambi / Sumsel / Bengkulu
  [[-4.1, 104.2], [-5.2, 105.8]], // Sumsel / Lampung
  [[0.8, 113.8], [-2.8, 111.6]], // Kalbar / Kalteng
  [[0.8, 114.2], [-1.8, 115.6]], // Kalteng / Kaltim / Kalsel
  [[-1.8, 119.3], [-3.0, 121.0]], // Sulteng / Sulsel / Sultra

  // United States major internal state boundaries
  [[42.0, -124.2], [42.0, -111.0], [42.0, -104.0]], // CA/OR/ID/WY
  [[42.0, -120.0], [39.0, -120.0], [35.0, -114.6]], // CA / NV
  [[37.0, -114.0], [37.0, -102.0], [37.0, -94.6]], // UT/AZ/CO/NM/KS/OK
  [[36.5, -103.0], [32.0, -103.0], [32.0, -106.6]], // TX / NM
  [[34.0, -94.5], [29.7, -93.8]], // TX / LA
  [[41.0, -104.0], [41.0, -95.8], [41.7, -87.5]], // CO/NE/IA/IL
  [[39.7, -80.5], [39.7, -75.5]], // PA / MD
  [[42.0, -79.8], [42.0, -73.5]], // NY / PA

  // Brazil major states (Amazonas, Pará, Rondônia, Mato Grosso, MS, SP, MG, Bahia, Paraná)
  [[-20.0, -51.0], [-20.5, -47.2], [-22.8, -44.7]], // SP / MG
  [[-22.8, -44.7], [-21.2, -41.0]], // RJ / MG
  [[-10.0, -67.0], [-2.0, -58.0], [-9.0, -58.0]], // Amazonas / Pará / Mato Grosso
  [[-9.0, -60.5], [-13.5, -60.5]], // Rondônia / Mato Grosso
  [[-9.5, -60.5], [-9.8, -50.2]], // Mato Grosso / Pará / Tocantins
  [[-17.8, -57.6], [-18.0, -51.0], [-20.0, -51.0]], // Mato Grosso / Mato Grosso do Sul
  [[-22.5, -54.2], [-23.8, -49.5], [-25.5, -48.5]], // Paraná / SP / MS
  [[-10.0, -46.0], [-14.0, -46.0], [-18.0, -40.0]], // Bahia / MG

  // Argentina & Paraguay provinces (Buenos Aires, Córdoba, Mendoza, Patagonia)
  [[-33.5, -63.4], [-40.8, -63.4]], // Buenos Aires W
  [[-30.0, -65.0], [-35.0, -65.0]], // Córdoba / San Luis
  [[-38.0, -70.5], [-41.0, -63.0]], // Río Negro / Neuquén

  // Australia states
  [[-11.0, 129.0], [-31.7, 129.0]], // WA / NT / SA
  [[-26.0, 129.0], [-26.0, 141.0]], // NT / SA
  [[-26.0, 138.0], [-16.8, 138.0]], // NT / QLD
  [[-29.0, 141.0], [-28.2, 153.5]], // QLD / NSW
  [[-34.0, 141.0], [-37.5, 149.9]], // NSW / VIC

  // Europe internal regions (France / Germany / Italy / Spain)
  [[50.5, 7.0], [50.5, 12.2]], // Germany N/S (NRW / Bavaria)
  [[47.5, 0.0], [45.8, 6.2]], // France central
  [[44.5, 8.8], [44.2, 12.5]], // Northern Italy
  [[40.6, -6.5], [40.2, 0.2]], // Central Spain

  // China / India internal provincial bands
  [[32.0, 102.0], [32.0, 120.5]], // Yangtze divide
  [[26.0, 105.0], [26.0, 119.0]], // Southern China provinces
  [[23.5, 73.0], [23.5, 86.0]], // Central India states
];

/**
 * Curated global geographic labels (Countries, Provinces/Regions, and Major Cities)
 * formatted in clean Google Earth typographic hierarchy.
 */
export const GEO_LABELS: GeoLabelEntry[] = [
  // --- COUNTRIES (Clean Google Earth Title Case, Tier 1 & 2) ---
  { id: 'c-id', name: 'Indonesia', kind: 'country', lat: -2.2, lon: 117.5, tier: 1, approxWidthPx: 76 },
  { id: 'c-my', name: 'Malaysia', kind: 'country', lat: 4.1, lon: 102.3, tier: 2, approxWidthPx: 68 },
  { id: 'c-th', name: 'Thailand', kind: 'country', lat: 15.2, lon: 101.2, tier: 2, approxWidthPx: 66 },
  { id: 'c-vn', name: 'Vietnam', kind: 'country', lat: 16.4, lon: 107.6, tier: 2, approxWidthPx: 62 },
  { id: 'c-ph', name: 'Philippines', kind: 'country', lat: 12.4, lon: 122.8, tier: 2, approxWidthPx: 76 },
  { id: 'c-jp', name: 'Japan', kind: 'country', lat: 36.4, lon: 138.2, tier: 1, approxWidthPx: 50 },
  { id: 'c-kr', name: 'South Korea', kind: 'country', lat: 36.3, lon: 127.8, tier: 2, approxWidthPx: 82 },
  { id: 'c-cn', name: 'China', kind: 'country', lat: 35.4, lon: 103.8, tier: 1, approxWidthPx: 50 },
  { id: 'c-in', name: 'India', kind: 'country', lat: 21.8, lon: 79.0, tier: 1, approxWidthPx: 48 },
  { id: 'c-au', name: 'Australia', kind: 'country', lat: -25.2, lon: 134.0, tier: 1, approxWidthPx: 74 },
  { id: 'c-ru', name: 'Russia', kind: 'country', lat: 61.5, lon: 94.0, tier: 1, approxWidthPx: 56 },
  { id: 'c-kz', name: 'Kazakhstan', kind: 'country', lat: 48.0, lon: 67.2, tier: 2, approxWidthPx: 82 },
  { id: 'c-sa', name: 'Saudi Arabia', kind: 'country', lat: 24.0, lon: 44.8, tier: 1, approxWidthPx: 86 },
  { id: 'c-ir', name: 'Iran', kind: 'country', lat: 32.5, lon: 53.7, tier: 2, approxWidthPx: 42 },
  { id: 'c-tr', name: 'Turkey', kind: 'country', lat: 39.0, lon: 35.2, tier: 1, approxWidthPx: 56 },
  { id: 'c-eg', name: 'Egypt', kind: 'country', lat: 26.8, lon: 30.2, tier: 1, approxWidthPx: 50 },
  { id: 'c-dz', name: 'Algeria', kind: 'country', lat: 28.0, lon: 2.6, tier: 1, approxWidthPx: 60 },
  { id: 'c-ly', name: 'Libya', kind: 'country', lat: 27.0, lon: 17.5, tier: 2, approxWidthPx: 48 },
  { id: 'c-ma', name: 'Morocco', kind: 'country', lat: 31.8, lon: -6.5, tier: 2, approxWidthPx: 68 },
  { id: 'c-ng', name: 'Nigeria', kind: 'country', lat: 9.4, lon: 8.1, tier: 1, approxWidthPx: 58 },
  { id: 'c-ke', name: 'Kenya', kind: 'country', lat: 0.4, lon: 37.9, tier: 2, approxWidthPx: 50 },
  { id: 'c-cd', name: 'DR Congo', kind: 'country', lat: -2.8, lon: 23.6, tier: 2, approxWidthPx: 68 },
  { id: 'c-za', name: 'South Africa', kind: 'country', lat: -29.2, lon: 24.4, tier: 1, approxWidthPx: 86 },
  { id: 'c-fr', name: 'France', kind: 'country', lat: 46.6, lon: 2.4, tier: 1, approxWidthPx: 58 },
  { id: 'c-de', name: 'Germany', kind: 'country', lat: 51.2, lon: 10.4, tier: 1, approxWidthPx: 66 },
  { id: 'c-es', name: 'Spain', kind: 'country', lat: 40.3, lon: -3.7, tier: 1, approxWidthPx: 48 },
  { id: 'c-it', name: 'Italy', kind: 'country', lat: 42.8, lon: 12.6, tier: 1, approxWidthPx: 46 },
  { id: 'c-uk', name: 'United Kingdom', kind: 'country', lat: 54.4, lon: -2.4, tier: 1, approxWidthPx: 98 },
  { id: 'c-pl', name: 'Poland', kind: 'country', lat: 52.1, lon: 19.3, tier: 2, approxWidthPx: 56 },
  { id: 'c-ua', name: 'Ukraine', kind: 'country', lat: 49.0, lon: 31.4, tier: 2, approxWidthPx: 62 },
  { id: 'c-se', name: 'Sweden', kind: 'country', lat: 62.5, lon: 15.8, tier: 2, approxWidthPx: 60 },
  { id: 'c-no', name: 'Norway', kind: 'country', lat: 61.5, lon: 8.5, tier: 2, approxWidthPx: 60 },
  { id: 'c-gl', name: 'Greenland', kind: 'country', lat: 72.0, lon: -42.0, tier: 1, approxWidthPx: 76 },
  { id: 'c-us', name: 'United States', kind: 'country', lat: 39.2, lon: -98.5, tier: 1, approxWidthPx: 94 },
  { id: 'c-ca', name: 'Canada', kind: 'country', lat: 56.8, lon: -106.0, tier: 1, approxWidthPx: 60 },
  { id: 'c-mx', name: 'Mexico', kind: 'country', lat: 23.6, lon: -102.5, tier: 1, approxWidthPx: 56 },
  { id: 'c-br', name: 'Brasil', kind: 'country', lat: -10.8, lon: -53.2, tier: 1, approxWidthPx: 54 },
  { id: 'c-bo', name: 'Bolivia', kind: 'country', lat: -16.8, lon: -64.5, tier: 2, approxWidthPx: 56 },
  { id: 'c-py', name: 'Paraguay', kind: 'country', lat: -23.4, lon: -58.2, tier: 2, approxWidthPx: 68 },
  { id: 'c-uy', name: 'Uruguay', kind: 'country', lat: -32.8, lon: -55.8, tier: 2, approxWidthPx: 62 },
  { id: 'c-ar', name: 'Argentina', kind: 'country', lat: -35.8, lon: -64.5, tier: 1, approxWidthPx: 74 },
  { id: 'c-cl', name: 'Chile', kind: 'country', lat: -33.2, lon: -71.0, tier: 2, approxWidthPx: 46 },
  { id: 'c-co', name: 'Colombia', kind: 'country', lat: 4.3, lon: -73.6, tier: 2, approxWidthPx: 68 },
  { id: 'c-pe', name: 'Peru', kind: 'country', lat: -9.5, lon: -75.4, tier: 2, approxWidthPx: 44 },

  // --- PROVINCES & REGIONS (small uppercase, regional-to-close zoom) ---
  { id: 'p-jabar', name: 'JAWA BARAT', kind: 'province', lat: -7.0, lon: 107.6, tier: 1, approxWidthPx: 78 },
  { id: 'p-jatim', name: 'JAWA TIMUR', kind: 'province', lat: -7.7, lon: 112.6, tier: 1, approxWidthPx: 78 },
  { id: 'p-bali', name: 'BALI', kind: 'province', lat: -8.35, lon: 115.15, tier: 1, approxWidthPx: 42 },
  { id: 'p-sumut', name: 'SUMATERA UTARA', kind: 'province', lat: 2.2, lon: 99.1, tier: 1, approxWidthPx: 100 },
  { id: 'p-kaltim', name: 'KALIMANTAN TIMUR', kind: 'province', lat: 0.5, lon: 116.4, tier: 1, approxWidthPx: 110 },
  { id: 'p-sulsel', name: 'SULAWESI SELATAN', kind: 'province', lat: -4.1, lon: 119.9, tier: 1, approxWidthPx: 108 },
  { id: 'p-papua', name: 'PAPUA', kind: 'province', lat: -4.2, lon: 138.2, tier: 1, approxWidthPx: 52 },
  { id: 'p-ca', name: 'CALIFORNIA', kind: 'province', lat: 36.8, lon: -119.4, tier: 1, approxWidthPx: 76 },
  { id: 'p-tx', name: 'TEXAS', kind: 'province', lat: 31.4, lon: -99.3, tier: 1, approxWidthPx: 50 },
  { id: 'p-ny', name: 'NEW YORK', kind: 'province', lat: 42.9, lon: -75.5, tier: 1, approxWidthPx: 68 },
  { id: 'p-am', name: 'AMAZONAS', kind: 'province', lat: -4.4, lon: -64.0, tier: 1, approxWidthPx: 74 },
  { id: 'p-pa', name: 'PARÁ', kind: 'province', lat: -4.8, lon: -52.8, tier: 1, approxWidthPx: 44 },
  { id: 'p-ro', name: 'RONDÔNIA', kind: 'province', lat: -10.8, lon: -63.0, tier: 2, approxWidthPx: 68 },
  { id: 'p-mt', name: 'MATO GROSSO', kind: 'province', lat: -13.2, lon: -55.8, tier: 1, approxWidthPx: 88 },
  { id: 'p-ms', name: 'MATO GROSSO DO SUL', kind: 'province', lat: -20.5, lon: -54.8, tier: 2, approxWidthPx: 118 },
  { id: 'p-sp', name: 'SÃO PAULO', kind: 'province', lat: -22.2, lon: -48.6, tier: 1, approxWidthPx: 74 },
  { id: 'p-ba', name: 'BUENOS AIRES', kind: 'province', lat: -36.8, lon: -60.1, tier: 1, approxWidthPx: 88 },
  { id: 'p-bav', name: 'BAVARIA', kind: 'province', lat: 48.8, lon: 11.4, tier: 2, approxWidthPx: 60 },
  { id: 'p-idf', name: 'ÎLE-DE-FRANCE', kind: 'province', lat: 48.6, lon: 2.5, tier: 2, approxWidthPx: 86 },
  { id: 'p-nsw', name: 'NEW SOUTH WALES', kind: 'province', lat: -32.2, lon: 147.0, tier: 2, approxWidthPx: 108 },
  { id: 'p-qld', name: 'QUEENSLAND', kind: 'province', lat: -22.2, lon: 144.5, tier: 2, approxWidthPx: 82 },
  { id: 'p-honshu', name: 'HONSHU', kind: 'province', lat: 36.2, lon: 137.8, tier: 2, approxWidthPx: 60 },
  { id: 'p-on', name: 'ONTARIO', kind: 'province', lat: 50.0, lon: -85.5, tier: 2, approxWidthPx: 62 },

  // --- MAJOR CITIES (white dot + crisp sans-serif label) ---
  { id: 'ct-jkt', name: 'Jakarta', kind: 'city', lat: -6.2, lon: 106.85, tier: 1, approxWidthPx: 64 },
  { id: 'ct-sg', name: 'Singapura', kind: 'city', lat: 1.35, lon: 103.82, tier: 1, approxWidthPx: 76 },
  { id: 'ct-sby', name: 'Surabaya', kind: 'city', lat: -7.25, lon: 112.75, tier: 1, approxWidthPx: 70 },
  { id: 'ct-bdg', name: 'Bandung', kind: 'city', lat: -6.91, lon: 107.61, tier: 2, approxWidthPx: 68 },
  { id: 'ct-mdn', name: 'Medan', kind: 'city', lat: 3.59, lon: 98.67, tier: 2, approxWidthPx: 58 },
  { id: 'ct-mks', name: 'Makassar', kind: 'city', lat: -5.14, lon: 119.43, tier: 2, approxWidthPx: 72 },
  { id: 'ct-dps', name: 'Denpasar', kind: 'city', lat: -8.65, lon: 115.22, tier: 2, approxWidthPx: 70 },
  { id: 'ct-kl', name: 'Kuala Lumpur', kind: 'city', lat: 3.14, lon: 101.69, tier: 1, approxWidthPx: 92 },
  { id: 'ct-bkk', name: 'Bangkok', kind: 'city', lat: 13.76, lon: 100.5, tier: 1, approxWidthPx: 66 },
  { id: 'ct-sgn', name: 'Ho Chi Minh City', kind: 'city', lat: 10.82, lon: 106.63, tier: 2, approxWidthPx: 106 },
  { id: 'ct-han', name: 'Hanoi', kind: 'city', lat: 21.03, lon: 105.85, tier: 2, approxWidthPx: 54 },
  { id: 'ct-mnl', name: 'Manila', kind: 'city', lat: 14.6, lon: 120.98, tier: 1, approxWidthPx: 58 },
  { id: 'ct-tyo', name: 'Tokyo', kind: 'city', lat: 35.68, lon: 139.69, tier: 1, approxWidthPx: 56 },
  { id: 'ct-sel', name: 'Seoul', kind: 'city', lat: 37.56, lon: 126.98, tier: 2, approxWidthPx: 54 },
  { id: 'ct-sha', name: 'Shanghai', kind: 'city', lat: 31.23, lon: 121.47, tier: 1, approxWidthPx: 72 },
  { id: 'ct-bjs', name: 'Beijing', kind: 'city', lat: 39.9, lon: 116.4, tier: 2, approxWidthPx: 60 },
  { id: 'ct-hkg', name: 'Hong Kong', kind: 'city', lat: 22.32, lon: 114.17, tier: 2, approxWidthPx: 78 },
  { id: 'ct-syd', name: 'Sydney', kind: 'city', lat: -33.87, lon: 151.21, tier: 1, approxWidthPx: 62 },
  { id: 'ct-mel', name: 'Melbourne', kind: 'city', lat: -37.81, lon: 144.96, tier: 2, approxWidthPx: 76 },
  { id: 'ct-bom', name: 'Mumbai', kind: 'city', lat: 19.08, lon: 72.88, tier: 1, approxWidthPx: 64 },
  { id: 'ct-del', name: 'New Delhi', kind: 'city', lat: 28.61, lon: 77.21, tier: 2, approxWidthPx: 76 },
  { id: 'ct-dxb', name: 'Dubai', kind: 'city', lat: 25.2, lon: 55.27, tier: 1, approxWidthPx: 54 },
  { id: 'ct-cai', name: 'Cairo', kind: 'city', lat: 30.04, lon: 31.24, tier: 1, approxWidthPx: 52 },
  { id: 'ct-ist', name: 'Istanbul', kind: 'city', lat: 41.01, lon: 28.98, tier: 2, approxWidthPx: 66 },
  { id: 'ct-lon', name: 'London', kind: 'city', lat: 51.51, lon: -0.13, tier: 1, approxWidthPx: 62 },
  { id: 'ct-par', name: 'Paris', kind: 'city', lat: 48.86, lon: 2.35, tier: 1, approxWidthPx: 52 },
  { id: 'ct-fra', name: 'Frankfurt', kind: 'city', lat: 50.11, lon: 8.68, tier: 2, approxWidthPx: 70 },
  { id: 'ct-mad', name: 'Madrid', kind: 'city', lat: 40.42, lon: -3.7, tier: 2, approxWidthPx: 60 },
  { id: 'ct-rom', name: 'Rome', kind: 'city', lat: 41.9, lon: 12.5, tier: 2, approxWidthPx: 54 },
  { id: 'ct-lag', name: 'Lagos', kind: 'city', lat: 6.52, lon: 3.38, tier: 1, approxWidthPx: 56 },
  { id: 'ct-nbo', name: 'Nairobi', kind: 'city', lat: -1.29, lon: 36.82, tier: 2, approxWidthPx: 62 },
  { id: 'ct-cpt', name: 'Cape Town', kind: 'city', lat: -33.92, lon: 18.42, tier: 1, approxWidthPx: 78 },
  { id: 'ct-nyc', name: 'New York', kind: 'city', lat: 40.71, lon: -74.01, tier: 1, approxWidthPx: 72 },
  { id: 'ct-sfo', name: 'San Francisco', kind: 'city', lat: 37.77, lon: -122.42, tier: 1, approxWidthPx: 92 },
  { id: 'ct-mex', name: 'Mexico City', kind: 'city', lat: 19.43, lon: -99.13, tier: 1, approxWidthPx: 82 },
  { id: 'ct-mao', name: 'Manaus', kind: 'city', lat: -3.12, lon: -60.02, tier: 2, approxWidthPx: 62 },
  { id: 'ct-sao', name: 'São Paulo', kind: 'city', lat: -23.55, lon: -46.63, tier: 1, approxWidthPx: 76 },
  { id: 'ct-rio', name: 'Rio de Janeiro', kind: 'city', lat: -22.91, lon: -43.17, tier: 2, approxWidthPx: 96 },
  { id: 'ct-cwb', name: 'Curitiba', kind: 'city', lat: -25.43, lon: -49.27, tier: 2, approxWidthPx: 62 },
  { id: 'ct-bue', name: 'Buenos Aires', kind: 'city', lat: -34.6, lon: -58.38, tier: 1, approxWidthPx: 90 },
  { id: 'ct-scl', name: 'Santiago', kind: 'city', lat: -33.45, lon: -70.67, tier: 2, approxWidthPx: 68 },
];

/**
 * Converts [lat, lon] polylines into packed Float32Array line-segment pairs hugging the sphere.
 * Optionally generates dashed sub-segments for province/state administrative borders.
 */
export function buildBorderSegmentPositions(
  paths: [number, number][][],
  altitudeOffset: number = 0.018,
  dashed: boolean = false
): Float32Array {
  const radius = EARTH_RADIUS + altitudeOffset;
  const coords: number[] = [];

  for (let p = 0; p < paths.length; p++) {
    const chain = paths[p];
    for (let i = 0; i < chain.length - 1; i++) {
      const [latA, lonA] = chain[i];
      const [latB, lonB] = chain[i + 1];
      const distDeg = Math.hypot(latB - latA, lonB - lonA);
      const subSteps = Math.max(2, Math.ceil(distDeg / (dashed ? 0.55 : 1.4)));

      for (let s = 0; s < subSteps; s++) {
        // For dashed administrative borders, emit alternating segments cleanly
        if (dashed && s % 2 === 1) continue;
        const t0 = s / subSteps;
        const t1 = (s + 1) / subSteps;
        const p0 = latLonToVec3(
          latA + (latB - latA) * t0,
          lonA + (lonB - lonA) * t0,
          radius
        );
        const p1 = latLonToVec3(
          latA + (latB - latA) * t1,
          lonA + (lonB - lonA) * t1,
          radius
        );
        coords.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2]);
      }
    }
  }

  return new Float32Array(coords);
}

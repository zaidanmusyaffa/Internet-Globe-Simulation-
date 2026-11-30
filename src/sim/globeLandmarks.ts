import type { Vec3Tuple } from './networkData';
import { EARTH_RADIUS, latLonToVec3 } from './globeData';

export type GlobeLandmarkId =
  | 'sahara-desert'
  | 'european-alps'
  | 'nile-delta'
  | 'greenland-ice'
  | 'arabian-peninsula';

export interface GlobeLandmarkSpec {
  id: GlobeLandmarkId;
  name: string;
  shortLabel: string;
  region: string;
  lat: number;
  lon: number;
  elevation: string;
  biome: string;
  summary: string;
  connectivityNote: string;
  focusDistance: number;
  accentHex: string;
}

export interface GlobeLayerVisibility {
  clouds: boolean;
  atmosphere: boolean;
  landmarks: boolean;
  starfield: boolean;
}

export const DEFAULT_GLOBE_LAYERS: GlobeLayerVisibility = {
  clouds: true,
  atmosphere: true,
  landmarks: true,
  starfield: true,
};

export interface GlobeRenderProfile {
  isMobile: boolean;
  earthSegments: number;
  cloudSegments: number;
  atmoSegments: number;
  pixelRatio: number;
}

/**
 * Computes responsive Three.js globe geometry LOD & DPR cap:
 * - Desktop GPU: 128x128 Earth sphere, pixelRatio capped at 2.0
 * - Mobile viewport (<768px or coarse touch): 64x64 Earth sphere, pixelRatio capped at 1.5
 * - Software WebGL: keeps identical scene LOD while capping pixelRatio at 1.0
 */
export function getGlobeRenderProfile(
  viewportWidth: number,
  isCoarsePointer: boolean,
  isSoftwareGl: boolean,
  devicePixelRatio: number
): GlobeRenderProfile {
  const isMobile = viewportWidth < 768 || isCoarsePointer;
  const safeDpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  const maxDpr = isSoftwareGl ? 1 : isMobile ? 1.5 : 2;
  return {
    isMobile,
    earthSegments: isMobile ? 64 : 128,
    cloudSegments: isMobile ? 48 : 96,
    atmoSegments: isMobile ? 48 : 80,
    pixelRatio: Math.min(safeDpr, maxDpr),
  };
}

/**
 * Default solar azimuth (degrees) that brightly illuminates Europe, Africa, the Middle East,
 * and Greenland from the upper-right to match the reference Earth hemisphere lighting.
 */
export const DEFAULT_GLOBE_SUN_AZIMUTH_DEG = 46;

/**
 * Converts a solar azimuth angle (0..360 deg, where longitude 0 faces Prime Meridian / Europe-Africa)
 * into a 3D world-space position matching Three.js SphereGeometry's latLonToVec3 convention.
 */
export function computeSunPositionFromAzimuth(
  azimuthDeg: number,
  elevationDeg: number = 22,
  distance: number = 42
): Vec3Tuple {
  const wrappedLon = ((((azimuthDeg + 180) % 360) + 360) % 360) - 180;
  return latLonToVec3(elevationDeg, wrappedLon, distance);
}

/**
 * Maps Day/Night simulation hour (0..24) to a solar azimuth angle so the Day/Night clock
 * and manual Sun Position slider stay synchronized seamlessly.
 */
export function dayHourToSunAzimuthDeg(timeHours: number): number {
  // At 12:00 UTC solar noon is near lon 0..15 (Europe/Africa); at 10:00 it's ~45°E (reference look)
  const norm = ((timeHours % 24) + 24) % 24;
  return (((13.1 - norm) * 15) % 360 + 360) % 360;
}

export function sunAzimuthDegToDayHour(azimuthDeg: number): number {
  const norm = ((azimuthDeg % 360) + 360) % 360;
  const rawHour = 13.1 - norm / 15;
  return ((rawHour % 24) + 24) % 24;
}

export const GLOBE_LANDMARKS: Record<GlobeLandmarkId, GlobeLandmarkSpec> = {
  'sahara-desert': {
    id: 'sahara-desert',
    name: 'Sahara Desert',
    shortLabel: 'Sahara Desert',
    region: 'North Africa · Algeria / Libya / Niger',
    lat: 23.4,
    lon: 11.2,
    elevation: '400 – 3,415 m (Tibesti & Ahaggar)',
    biome: 'Hyper-Arid Sand Erg & Stone Plateau',
    summary:
      'The world’s largest hot desert, spanning 9.2 million km² across North Africa with golden sandstone ergs, dark basaltic plateaus, and vast solar reflectance.',
    connectivityNote:
      'Traversed by the Trans-Saharan Optical Fiber Backbone (TSB) linking Algiers, Tamanrasset, and West African metro hubs.',
    focusDistance: 21.5,
    accentHex: '#f59e0b',
  },
  'european-alps': {
    id: 'european-alps',
    name: 'European Alps',
    shortLabel: 'European Alps',
    region: 'Central Europe · Switzerland / Italy / Austria',
    lat: 46.5,
    lon: 9.8,
    elevation: 'Up to 4,808 m (Mont Blanc)',
    biome: 'Alpine Snow Peaks & Glacial Valleys',
    summary:
      'Europe’s highest mountain crescent stretching 1,200 km from the Mediterranean coast to Vienna, separating lush temperate northern plains from the Italian peninsula.',
    connectivityNote:
      'High-capacity low-latency terrestrial DWDM fiber tunnels through Gotthard and Mont Blanc link Frankfurt (DE-CIX), Zurich, and Milan (MIX).',
    focusDistance: 19.2,
    accentHex: '#38bdf8',
  },
  'nile-delta': {
    id: 'nile-delta',
    name: 'Nile Delta & Suez',
    shortLabel: 'Nile Delta',
    region: 'Northeast Africa · Egypt / Mediterranean',
    lat: 30.8,
    lon: 31.2,
    elevation: '0 – 18 m (Alluvial Fan)',
    biome: 'Fertile River Delta & Coastal Basin',
    summary:
      'One of Earth’s most recognizable verdant river deltas from orbit, fanning into the eastern Mediterranean Sea beside the Sinai Peninsula and Red Sea.',
    connectivityNote:
      'Critical global internet choke point: over 16 major Europe–Asia submarine cables (including SEA-ME-WE 6 & 2Africa) transit Egypt via Alexandria and Suez.',
    focusDistance: 19.5,
    accentHex: '#10b981',
  },
  'greenland-ice': {
    id: 'greenland-ice',
    name: 'Greenland Ice Sheet',
    shortLabel: 'Greenland Ice Sheet',
    region: 'North Atlantic · Arctic',
    lat: 72.0,
    lon: -42.0,
    elevation: 'Up to 3,216 m (Ice Dome)',
    biome: 'Polar Continental Ice Sheet',
    summary:
      'Covering roughly 80% of Greenland’s landmass, this bright high-albedo glacial dome anchors the upper North Atlantic weather systems and polar circulation.',
    connectivityNote:
      'Connected to Iceland, Europe, and North America via the Greenland Connect submarine fiber optic cable system landing at Nuuk and Qaqortoq.',
    focusDistance: 21.8,
    accentHex: '#bae6fd',
  },
  'arabian-peninsula': {
    id: 'arabian-peninsula',
    name: 'Arabian Peninsula',
    shortLabel: 'Arabian Peninsula',
    region: 'Middle East · Red Sea & Persian Gulf',
    lat: 23.8,
    lon: 45.1,
    elevation: '500 – 3,000 m (Hejaz & Rub’ al Khali)',
    biome: 'Arid Desert Shield & Coastal Escarpments',
    summary:
      'Framed by the narrow Red Sea rift on the west and the turquoise Persian Gulf on the east, featuring bright wind-sculpted desert plains and coastal mountain ridges.',
    connectivityNote:
      'Major intercontinental subsea relay corridor connecting Jeddah, Fujairah, and Muscat directly to Europe, East Africa, and South Asia.',
    focusDistance: 21.0,
    accentHex: '#fbbf24',
  },
};

export const GLOBE_LANDMARK_IDS: GlobeLandmarkId[] = Object.keys(
  GLOBE_LANDMARKS
) as GlobeLandmarkId[];

export function getLandmarkSurfacePosition(
  id: GlobeLandmarkId,
  altitudeOffset: number = 0.04
): Vec3Tuple {
  const lm = GLOBE_LANDMARKS[id];
  return latLonToVec3(lm.lat, lm.lon, EARTH_RADIUS + altitudeOffset);
}

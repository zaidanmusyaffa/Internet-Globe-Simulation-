import { EARTH_RADIUS, latLonToVec3 } from './globeData';
import type { Vec3Tuple } from './networkData';

export interface MajorSubmarineCableDef {
  id: string;
  name: string;
  corridor: string;
  capacityTbps: number;
  colorHex: number;
  pulseColorHex: number;
  /** Marine [lat, lon] waypoints routed through real ocean basins and straits */
  waypoints: [number, number][];
  /** If true, reacts visually when the primary Trans-Pacific cable cut is triggered */
  isTransPacificPrimary?: boolean;
  /** If true, intensifies optical pulse activity during Trans-Pacific failover */
  isFailoverEurasiaTrunk?: boolean;
}

/**
 * 8 Iconic Major Global Submarine Fiber-Optic Trunk Systems (ocean-routed waypoints).
 * Kept intentionally focused on primary intercontinental backbones for visual clarity and high FPS.
 */
export const MAJOR_SUBMARINE_CABLES: MajorSubmarineCableDef[] = [
  {
    id: 'seamewe-6',
    name: 'SEA-ME-WE 6',
    corridor: 'Singapura – India – Suez – Eropa',
    capacityTbps: 126,
    colorHex: 0x14b8a6,
    pulseColorHex: 0x5eead4,
    isFailoverEurasiaTrunk: true,
    waypoints: [
      [1.35, 103.82],   // Singapore
      [5.5, 98.8],      // Malacca Strait
      [6.5, 80.2],      // Sri Lanka / Indian Ocean
      [18.9, 72.8],     // Mumbai
      [13.0, 48.0],     // Gulf of Aden
      [12.7, 43.3],     // Bab el-Mandeb
      [21.5, 38.2],     // Red Sea
      [29.9, 32.5],     // Suez
      [33.5, 24.0],     // Eastern Mediterranean
      [37.2, 12.5],     // Sicily Strait
      [43.3, 5.37],     // Marseille
    ],
  },
  {
    id: 'faster-jupiter',
    name: 'FASTER / JUPITER',
    corridor: 'Tokyo – Samudra Pasifik – Pantai Barat AS',
    capacityTbps: 120,
    colorHex: 0x06b6d4,
    pulseColorHex: 0x67e8f9,
    isTransPacificPrimary: true,
    waypoints: [
      [35.68, 139.65],  // Tokyo / Chiba
      [38.5, 156.0],    // NW Pacific
      [42.2, 178.0],    // Mid North Pacific
      [43.8, -160.0],   // Central Pacific
      [42.5, -138.0],   // NE Pacific
      [37.34, -121.89], // San Jose / California Landing
    ],
  },
  {
    id: 'marea-dunant',
    name: 'MAREA / Dunant',
    corridor: 'AS Timur (Virginia) – Atlantik Utara – Eropa Barat',
    capacityTbps: 250,
    colorHex: 0x38bdf8,
    pulseColorHex: 0x7dd3fc,
    isFailoverEurasiaTrunk: true,
    waypoints: [
      [37.0, -75.8],    // Virginia Beach (Ashburn landing)
      [39.5, -58.0],    // West Atlantic
      [44.2, -38.0],    // Mid-Atlantic Ridge
      [47.8, -18.0],    // East Atlantic
      [50.1, -5.6],     // Cornwall / UK Landing
      [51.51, -0.13],   // London
    ],
  },
  {
    id: 'sjc2-apg',
    name: 'SJC2 / APG',
    corridor: 'Jakarta – Singapura – Laut Cina Selatan – Tokyo',
    capacityTbps: 144,
    colorHex: 0x22d3ee,
    pulseColorHex: 0xa5f3fc,
    waypoints: [
      [-6.21, 106.85],  // Jakarta
      [-2.0, 106.4],    // Bangka Strait
      [1.35, 103.82],   // Singapore
      [7.8, 108.5],     // South China Sea
      [16.5, 113.5],    // Central SCS
      [22.3, 114.2],    // Hong Kong
      [24.5, 122.4],    // East of Taiwan
      [30.5, 132.0],    // Philippine Sea
      [35.68, 139.65],  // Tokyo
    ],
  },
  {
    id: 'indigo-subsea',
    name: 'Indigo West & Central',
    corridor: 'Singapura – Jakarta – Perth – Sydney',
    capacityTbps: 36,
    colorHex: 0x10b981,
    pulseColorHex: 0x6ee7b7,
    waypoints: [
      [1.35, 103.82],   // Singapore
      [-5.9, 105.8],    // Sunda Strait
      [-6.21, 106.85],  // Jakarta
      [-12.5, 107.2],   // Java Trench
      [-24.0, 110.5],   // Indian Ocean East
      [-32.0, 115.6],   // Perth
      [-37.5, 128.0],   // Great Australian Bight
      [-39.8, 144.0],   // Bass Strait
      [-33.87, 151.21], // Sydney
    ],
  },
  {
    id: 'southern-cross-next',
    name: 'Southern Cross NEXT',
    corridor: 'Sydney – Pasifik Selatan – Los Angeles',
    capacityTbps: 72,
    colorHex: 0x2dd4bf,
    pulseColorHex: 0x99f6e4,
    waypoints: [
      [-33.87, 151.21], // Sydney
      [-35.5, 168.0],   // Tasman Sea
      [-18.2, 178.4],   // Fiji
      [-4.0, -168.0],   // Equatorial Pacific
      [14.0, -148.0],   // Central East Pacific
      [28.5, -131.0],   // Approach California
      [34.0, -118.5],   // Los Angeles
    ],
  },
  {
    id: '2africa-trunk',
    name: '2Africa Subsea Ring',
    corridor: 'Eropa – Atlantik Afrika – Tanjung Harapan – Samudra Hindia',
    capacityTbps: 180,
    colorHex: 0x60a5fa,
    pulseColorHex: 0xbfdbfe,
    waypoints: [
      [36.0, -6.2],     // Gibraltar / Cadiz
      [26.0, -16.5],    // Canary Basin
      [14.6, -18.2],    // Dakar Offshore
      [3.5, -8.0],      // Gulf of Guinea West
      [2.8, 4.5],       // Lagos Offshore
      [-12.0, 10.5],    // Angola Basin
      [-34.5, 17.8],    // Cape Town
      [-31.0, 32.5],    // Durban Offshore
      [-12.0, 42.5],    // Mozambique Channel
      [-3.5, 41.2],     // Mombasa
      [11.8, 52.0],     // Horn of Africa
      [13.0, 48.0],     // Gulf of Aden junction
    ],
  },
  {
    id: 'monet-ellalink',
    name: 'Monet & EllaLink',
    corridor: 'AS Timur – Brasil (São Paulo) – Atlantik Selatan – Eropa',
    capacityTbps: 100,
    colorHex: 0x818cf8,
    pulseColorHex: 0xc7d2fe,
    waypoints: [
      [37.0, -75.8],    // Virginia / US-East
      [25.7, -79.2],    // Miami Offshore
      [15.5, -62.0],    // Caribbean East
      [3.5, -45.5],     // Equatorial Atlantic
      [-3.7, -38.5],    // Fortaleza
      [-13.5, -37.2],   // Salvador Offshore
      [-23.55, -46.63], // São Paulo / Santos
    ],
  },
];

/**
 * Generates smooth spherical great-circle surface points along a multi-waypoint
 * submarine cable corridor, hugging the ocean surface cleanly just above EARTH_RADIUS.
 */
export function buildSubmarineCableSurfacePoints(
  waypoints: [number, number][],
  surfaceRadius: number = EARTH_RADIUS + 0.036,
  segmentsPerLeg: number = 10
): Vec3Tuple[] {
  if (waypoints.length < 2) return [];
  const points: Vec3Tuple[] = [];

  for (let leg = 0; leg < waypoints.length - 1; leg++) {
    const [latA, lonA] = waypoints[leg];
    const [latB, lonB] = waypoints[leg + 1];
    const [ax, ay, az] = latLonToVec3(latA, lonA, 1);
    const [bx, by, bz] = latLonToVec3(latB, lonB, 1);

    const dot = Math.max(-1, Math.min(1, ax * bx + ay * by + az * bz));
    const omega = Math.acos(dot);
    const sinOmega = Math.sin(omega);

    const startStep = leg === 0 ? 0 : 1;
    for (let s = startStep; s <= segmentsPerLeg; s++) {
      const t = s / segmentsPerLeg;
      let nx: number;
      let ny: number;
      let nz: number;
      if (sinOmega < 1e-4) {
        nx = ax + (bx - ax) * t;
        ny = ay + (by - ay) * t;
        nz = az + (bz - az) * t;
      } else {
        const w1 = Math.sin((1 - t) * omega) / sinOmega;
        const w2 = Math.sin(t * omega) / sinOmega;
        nx = ax * w1 + bx * w2;
        ny = ay * w1 + by * w2;
        nz = az * w1 + bz * w2;
      }
      const len = Math.hypot(nx, ny, nz) || 1;
      points.push([
        (nx / len) * surfaceRadius,
        (ny / len) * surfaceRadius,
        (nz / len) * surfaceRadius,
      ]);
    }
  }

  return points;
}

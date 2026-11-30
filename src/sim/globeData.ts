import type { ScenarioId, Vec3Tuple } from './networkData';

export const EARTH_RADIUS = 10;

export type GlobeHubId =
  | 'jakarta'
  | 'singapore'
  | 'tokyo'
  | 'sanjose'
  | 'ashburn'
  | 'london'
  | 'frankfurt'
  | 'sydney'
  | 'saopaulo'
  | 'leo-orbit';

export type GlobeCameraPresetId =
  | 'europe-africa'
  | 'mediterranean'
  | 'global'
  | 'asia-pacific'
  | 'europe-atlantic'
  | 'americas-dc';

export type GlobeRoleKind =
  | 'end-user'
  | 'ixp'
  | 'dns'
  | 'datacenter'
  | 'access'
  | 'satellite';

export type GlobeRouteId =
  | 'jkt-to-sgp'
  | 'sgp-to-jkt'
  | 'sgp-to-tyo'
  | 'tyo-to-sgp'
  | 'tyo-to-sjc'
  | 'sjc-to-tyo'
  | 'sjc-to-iad'
  | 'iad-to-sjc'
  | 'sgp-to-fra'
  | 'fra-to-sgp'
  | 'fra-to-lon'
  | 'lon-to-fra'
  | 'lon-to-iad'
  | 'iad-to-lon'
  | 'sgp-to-syd'
  | 'syd-to-sgp'
  | 'iad-to-gru'
  | 'gru-to-iad'
  | 'sgp-to-leo'
  | 'leo-to-sgp'
  | 'leo-to-iad'
  | 'iad-to-leo';

export interface GlobeHubSpec {
  id: GlobeHubId;
  shortLabel: string;
  name: string;
  city: string;
  country: string;
  address: string;
  lat: number;
  lon: number;
  ipRange: string;
  roleKind: GlobeRoleKind;
  zone: string;
  role: string;
  protocols: string[];
  latencyEstimate: string;
  capacity: string;
  accentHex: string;
  altitudeOffset?: number;
}

export interface GlobeCameraPreset {
  id: GlobeCameraPresetId;
  label: string;
  lat: number;
  lon: number;
  distance: number;
}

/**
 * Converts geographic latitude & longitude (degrees) into right-handed 3D
 * Cartesian coordinates matching Three.js SphereGeometry equirectangular UV mapping.
 */
export function latLonToVec3(
  latDeg: number,
  lonDeg: number,
  radius: number = EARTH_RADIUS
): Vec3Tuple {
  const phi = ((90 - latDeg) * Math.PI) / 180;
  const theta = ((lonDeg + 180) * Math.PI) / 180;

  const x = -radius * Math.sin(phi) * Math.cos(theta);
  const y = radius * Math.cos(phi);
  const z = radius * Math.sin(phi) * Math.sin(theta);

  return [x, y, z];
}

/**
 * Generates smooth elevated great-circle geodesic arc points between two surface points
 * so subsea cables and intercontinental links hug the curved Earth without ever clipping inside.
 */
export function createGeodesicArcPoints(
  fromLat: number,
  fromLon: number,
  toLat: number,
  toLon: number,
  surfaceRadius: number = EARTH_RADIUS,
  peakAltitude: number = 0.45,
  segments: number = 24
): Vec3Tuple[] {
  const [ax, ay, az] = latLonToVec3(fromLat, fromLon, 1);
  const [bx, by, bz] = latLonToVec3(toLat, toLon, 1);

  const dot = Math.max(-1, Math.min(1, ax * bx + ay * by + az * bz));
  const omega = Math.acos(dot);
  const sinOmega = Math.sin(omega);

  const points: Vec3Tuple[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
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
    const elevation = Math.sin(Math.PI * t) * peakAltitude;
    const r = surfaceRadius + 0.06 + elevation;
    points.push([(nx / len) * r, (ny / len) * r, (nz / len) * r]);
  }
  return points;
}

export const GLOBE_HUBS: Record<GlobeHubId, GlobeHubSpec> = {
  jakarta: {
    id: 'jakarta',
    shortLabel: 'Jakarta (ID)',
    name: 'Jakarta End-User & IIX Access Hub',
    city: 'Jakarta',
    country: 'Indonesia',
    address: 'Jl. Kuningan Barat No. 8 (Gedung Cyber), Jakarta Selatan 12710',
    lat: -6.21,
    lon: 106.85,
    ipRange: '103.28.148.42',
    roleKind: 'end-user',
    zone: 'Asia Tenggara · End-User & ISP',
    role: 'Titik awal permintaan perangkat pengguna di Indonesia (Wi-Fi/5G & ISP lokal) yang mengagregasi trafik domestik menuju gerbang kabel bawah laut internasional.',
    protocols: ['HTTPS / TLS 1.3', '5G NR / GPON', 'TCP/IP', 'BGP Edge'],
    latencyEstimate: '1–8 ms (domestik)',
    capacity: '12+ Tbps peering domestik',
    accentHex: '#38bdf8',
  },
  singapore: {
    id: 'singapore',
    shortLabel: 'Singapura (SGIX)',
    name: 'Singapura Core Backbone & Subsea IXP',
    city: 'Singapura',
    country: 'Singapura',
    address: '20 Ayer Rajah Crescent, Equinix SG1 / SGIX, Singapore 139964',
    lat: 1.35,
    lon: 103.82,
    ipRange: '103.16.102.1',
    roleKind: 'ixp',
    zone: 'Asia Tenggara · Core Backbone IXP',
    role: 'Simpul pertukaran trafik utama Asia-Pasifik tempat puluhan kabel bawah laut lintas Samudra Hindia dan Pasifik bertemu dan melakukan peering BGP global.',
    protocols: ['BGP-4 Peering', 'DWDM Optical', 'MPLS-TE', '400G/800G Ethernet'],
    latencyEstimate: '12–16 ms dari Jakarta',
    capacity: '180+ Tbps gerbang regional',
    accentHex: '#22d3ee',
  },
  tokyo: {
    id: 'tokyo',
    shortLabel: 'Tokyo (DNS & BBIX)',
    name: 'Tokyo Anycast DNS Resolver & Pacific Hub',
    city: 'Tokyo',
    country: 'Jepang',
    address: 'Otemachi Financial City, Chiyoda-ku, Tokyo 100-0004, Japan',
    lat: 35.68,
    lon: 139.65,
    ipRange: '1.1.1.1',
    roleKind: 'dns',
    zone: 'Asia Timur · DNS Resolver & Trans-Pacific',
    role: 'Node Recursive & Root DNS Anycast berkecepatan tinggi sekaligus stasiun pendaratan kabel fiber bawah laut Trans-Pasifik (FASTER / JUPITER) menuju Amerika Utara.',
    protocols: ['DNS (UDP/53)', 'DNS-over-HTTPS (DoH)', 'DNSSEC', 'Anycast BGP'],
    latencyEstimate: '70–85 ms dari Jakarta',
    capacity: 'Jutaan DNS query/detik',
    accentHex: '#facc15',
  },
  sanjose: {
    id: 'sanjose',
    shortLabel: 'San Jose (US-West)',
    name: 'Silicon Valley Trans-Pacific Cloud Edge',
    city: 'San Jose, CA',
    country: 'Amerika Serikat',
    address: '11 Great Oaks Blvd, Equinix SV1, San Jose, CA 95119, USA',
    lat: 37.34,
    lon: -121.89,
    ipRange: '198.51.100.24',
    roleKind: 'access',
    zone: 'Amerika Utara · West Coast Edge',
    role: 'Gerbang pendaratan kabel bawah laut Pasifik di pantai barat AS yang meneruskan paket berkecepatan tinggi melintasi tulang punggung fiber lintas benua ke US-East.',
    protocols: ['HTTP/3 (QUIC)', 'BGP Transit', 'DWDM Terrestrial', 'Anycast CDN'],
    latencyEstimate: '165–185 ms dari Jakarta',
    capacity: '220+ Tbps lintas benua',
    accentHex: '#2dd4bf',
  },
  ashburn: {
    id: 'ashburn',
    shortLabel: 'Ashburn (Data Center)',
    name: 'Ashburn Hyperscale Data Center Alley',
    city: 'Ashburn, VA',
    country: 'Amerika Serikat',
    address: '21715 Filigree Ct, Data Center Alley, Ashburn, VA 20147, USA',
    lat: 39.04,
    lon: -77.49,
    ipRange: '93.184.216.34',
    roleKind: 'datacenter',
    zone: 'Amerika Utara · Hyperscale Cloud',
    role: 'Pusat komputasi Hyperscale terbesar dunia tempat server web, klaster basis data, dan load balancer memproses permintaan aplikasi serta mengirimkan data respons.',
    protocols: ['HTTPS / TLS 1.3', 'gRPC / HTTP/2', 'EVPN-VXLAN', 'Anycast LB'],
    latencyEstimate: '210–235 ms dari Jakarta',
    capacity: 'Multi-Petabit internal fabric',
    accentHex: '#3b82f6',
  },
  frankfurt: {
    id: 'frankfurt',
    shortLabel: 'Frankfurt (DE-CIX)',
    name: 'Frankfurt DE-CIX European Backbone',
    city: 'Frankfurt',
    country: 'Jerman',
    address: 'Kleyerstraße 90, Interxion / DE-CIX, 60326 Frankfurt am Main, Germany',
    lat: 50.11,
    lon: 8.68,
    ipRange: '80.81.192.10',
    roleKind: 'ixp',
    zone: 'Eropa Tengah · Core IXP',
    role: 'Titik pertukaran internet terbesar di Eropa yang menghubungkan kabel bawah laut Eurasia (SEA-ME-WE) dengan jalur cadangan Transatlantik menuju Amerika Serikat.',
    protocols: ['BGP-4 Route Server', 'MPLS / SRv6', 'Ethernet 400G', 'RPKI'],
    latencyEstimate: '155–175 ms dari Jakarta',
    capacity: '16+ Tbps trafik puncak IXP',
    accentHex: '#06b6d4',
  },
  london: {
    id: 'london',
    shortLabel: 'London (LINX)',
    name: 'London LINX Transatlantic Gateway',
    city: 'London',
    country: 'Inggris',
    address: 'Telehouse North, Coriander Ave, Docklands, London E14 2AA, UK',
    lat: 51.51,
    lon: -0.13,
    ipRange: '195.66.224.8',
    roleKind: 'ixp',
    zone: 'Eropa Barat · Transatlantic Peering',
    role: 'Hub finansial & peering utama Inggris yang menjadi gerbang kabel fiber optik bawah laut Samudra Atlantik (MAREA / Grace Hopper) ke pantai timur AS.',
    protocols: ['BGP Peering', 'DWDM Subsea', 'OTN G.709', 'IPv6'],
    latencyEstimate: '165–185 ms dari Jakarta',
    capacity: '140+ Tbps lintas Atlantik',
    accentHex: '#60a5fa',
  },
  sydney: {
    id: 'sydney',
    shortLabel: 'Sydney (AU)',
    name: 'Sydney Oceania Subsea & Cloud Hub',
    city: 'Sydney',
    country: 'Australia',
    address: '639 Gardeners Rd, Mascot NSW 2020, Sydney, Australia',
    lat: -33.87,
    lon: 151.21,
    ipRange: '203.0.113.19',
    roleKind: 'access',
    zone: 'Oseania · Regional Hub',
    role: 'Simpul akses utama Australia dan Selandia Baru yang terhubung ke Asia Tenggara melalui sistem kabel bawah laut Indigo dan ASC.',
    protocols: ['BGP Edge', 'HTTP/3', 'DWDM Indigo Cable', 'IPv6'],
    latencyEstimate: '95–115 ms dari Jakarta',
    capacity: '64+ Tbps regional',
    accentHex: '#34d399',
  },
  saopaulo: {
    id: 'saopaulo',
    shortLabel: 'São Paulo (IX.br)',
    name: 'São Paulo South America IX.br Hub',
    city: 'São Paulo',
    country: 'Brasil',
    address: 'Av. Paulista / Equinix SP4, Bela Vista, São Paulo - SP, Brazil',
    lat: -23.55,
    lon: -46.63,
    ipRange: '187.16.216.12',
    roleKind: 'ixp',
    zone: 'Amerika Selatan · Core IXP',
    role: 'Salah satu IXP tersibuk di dunia yang melayani Amerika Selatan dan terhubung ke US-East melalui kabel bawah laut Monet dan SAm-1.',
    protocols: ['BGP-4', 'EVPN', 'DWDM Subsea', 'Anycast DNS'],
    latencyEstimate: '310–340 ms dari Jakarta',
    capacity: '30+ Tbps puncak IX.br',
    accentHex: '#a78bfa',
  },
  'leo-orbit': {
    id: 'leo-orbit',
    shortLabel: 'Satelit LEO',
    name: 'Konstelasi Satelit LEO (Laser Backhaul)',
    city: 'Orbit Bumi Rendah (~550 km)',
    country: 'Lintas Samudra Pasifik & Hindia',
    address: 'Inklinasi 53° · Ketinggian 550 km di atas permukaan laut',
    lat: 24.0,
    lon: 175.0,
    ipRange: '100.64.250.1',
    roleKind: 'satellite',
    zone: 'Orbit Rendah · Jalur Cadangan Failover',
    role: 'Menyediakan tautan failover optik antar-satelit (OISL) dan gelombang Ka-band saat kabel bawah laut utama lintas samudra mengalami gangguan atau terputus.',
    protocols: ['Ka-Band RF', 'Optical Inter-Satellite Link', 'BGP Fast Reroute'],
    latencyEstimate: '35–75 ms (hop orbital)',
    capacity: '100 Gbps laser antar-satelit',
    accentHex: '#fb923c',
    altitudeOffset: 2.15,
  },
};

export const GLOBE_HUB_IDS: GlobeHubId[] = Object.keys(GLOBE_HUBS) as GlobeHubId[];

export const GLOBE_CAMERA_PRESETS: GlobeCameraPreset[] = [
  {
    id: 'europe-africa',
    label: 'Reference View: Europe & Africa',
    lat: 30,
    lon: 12,
    distance: 30.8,
  },
  {
    id: 'mediterranean',
    label: 'Mediterranean Close-Up',
    lat: 35,
    lon: 18,
    distance: 19.6,
  },
  {
    id: 'global',
    label: 'Full Globe',
    lat: 16,
    lon: 24,
    distance: 38.5,
  },
  {
    id: 'asia-pacific',
    label: 'Asia-Pasifik',
    lat: 16,
    lon: 132,
    distance: 29.0,
  },
  {
    id: 'americas-dc',
    label: 'Amerika & Data Center',
    lat: 22,
    lon: -86,
    distance: 28.5,
  },
];

export interface GlobeCableLinkDef {
  id: GlobeRouteId;
  reverseId: GlobeRouteId;
  from: GlobeHubId;
  to: GlobeHubId;
  name: string;
  colorHex: number;
  peakAltitude: number;
  isPrimaryFailoverTarget?: boolean;
  isBackupCable?: boolean;
  isSatelliteLink?: boolean;
}

export const GLOBE_LINKS: GlobeCableLinkDef[] = [
  {
    id: 'jkt-to-sgp',
    reverseId: 'sgp-to-jkt',
    from: 'jakarta',
    to: 'singapore',
    name: 'B2JS / SKKL Jawa-Singapura',
    colorHex: 0x38bdf8,
    peakAltitude: 0.25,
  },
  {
    id: 'sgp-to-tyo',
    reverseId: 'tyo-to-sgp',
    from: 'singapore',
    to: 'tokyo',
    name: 'SJC2 Asia-Pacific Subsea',
    colorHex: 0xfacc15,
    peakAltitude: 0.65,
  },
  {
    id: 'tyo-to-sjc',
    reverseId: 'sjc-to-tyo',
    from: 'tokyo',
    to: 'sanjose',
    name: 'FASTER Trans-Pacific (Jalur Utama)',
    colorHex: 0x06b6d4,
    peakAltitude: 1.45,
    isPrimaryFailoverTarget: true,
  },
  {
    id: 'sjc-to-iad',
    reverseId: 'iad-to-sjc',
    from: 'sanjose',
    to: 'ashburn',
    name: 'US Terrestrial DWDM Backbone',
    colorHex: 0x22d3ee,
    peakAltitude: 0.55,
  },
  {
    id: 'sgp-to-fra',
    reverseId: 'fra-to-sgp',
    from: 'singapore',
    to: 'frankfurt',
    name: 'SEA-ME-WE 6 Eurasia (Kabel Cadangan)',
    colorHex: 0x10b981,
    peakAltitude: 1.35,
    isBackupCable: true,
  },
  {
    id: 'fra-to-lon',
    reverseId: 'lon-to-fra',
    from: 'frankfurt',
    to: 'london',
    name: 'North Sea Fiber Ring',
    colorHex: 0x10b981,
    peakAltitude: 0.22,
    isBackupCable: true,
  },
  {
    id: 'lon-to-iad',
    reverseId: 'iad-to-lon',
    from: 'london',
    to: 'ashburn',
    name: 'MAREA Transatlantic Cable',
    colorHex: 0x34d399,
    peakAltitude: 1.05,
    isBackupCable: true,
  },
  {
    id: 'sgp-to-syd',
    reverseId: 'syd-to-sgp',
    from: 'singapore',
    to: 'sydney',
    name: 'Indigo West & Central Subsea',
    colorHex: 0x2dd4bf,
    peakAltitude: 0.85,
  },
  {
    id: 'iad-to-gru',
    reverseId: 'gru-to-iad',
    from: 'ashburn',
    to: 'saopaulo',
    name: 'Monet Americas Subsea',
    colorHex: 0xa78bfa,
    peakAltitude: 1.1,
  },
  {
    id: 'sgp-to-leo',
    reverseId: 'leo-to-sgp',
    from: 'singapore',
    to: 'leo-orbit',
    name: 'LEO Ka-Band Uplink Asia',
    colorHex: 0xfb923c,
    peakAltitude: 1.15,
    isSatelliteLink: true,
  },
  {
    id: 'leo-to-iad',
    reverseId: 'iad-to-leo',
    from: 'leo-orbit',
    to: 'ashburn',
    name: 'LEO OISL Downlink US-East',
    colorHex: 0xfb923c,
    peakAltitude: 1.25,
    isSatelliteLink: true,
  },
];

export function buildGlobeRoutePoints(link: GlobeCableLinkDef): Vec3Tuple[] {
  const fromHub = GLOBE_HUBS[link.from];
  const toHub = GLOBE_HUBS[link.to];

  if (link.isSatelliteLink) {
    const startR = EARTH_RADIUS + (fromHub.altitudeOffset ?? 0.08);
    const endR = EARTH_RADIUS + (toHub.altitudeOffset ?? 0.08);
    const baseArc = createGeodesicArcPoints(
      fromHub.lat,
      fromHub.lon,
      toHub.lat,
      toHub.lon,
      EARTH_RADIUS,
      0,
      24
    );
    return baseArc.map(([x, y, z], idx) => {
      const t = idx / (baseArc.length - 1);
      const len = Math.hypot(x, y, z) || 1;
      const r = startR + (endR - startR) * t + Math.sin(Math.PI * t) * 0.75;
      return [(x / len) * r, (y / len) * r, (z / len) * r];
    });
  }

  return createGeodesicArcPoints(
    fromHub.lat,
    fromHub.lon,
    toHub.lat,
    toHub.lon,
    EARTH_RADIUS,
    link.peakAltitude,
    28
  );
}

export function formatLatLon(lat: number, lon: number): string {
  const latDir = lat >= 0 ? 'LU' : 'LS';
  const lonDir = lon >= 0 ? 'BT' : 'BB';
  return `${Math.abs(lat).toFixed(2)}° ${latDir}, ${Math.abs(lon).toFixed(2)}° ${lonDir}`;
}

export type GlobeScenarioConfig = {
  id: ScenarioId;
};

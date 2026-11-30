export type Vec3Tuple = [number, number, number];

export type NodeId =
  | 'end-user-device'
  | 'access-point'
  | 'network-switch'
  | 'wifi-router'
  | 'modem-ont'
  | 'tower-5g'
  | 'isp-local'
  | 'dns-resolver'
  | 'ixp-backbone'
  | 'subsea-primary'
  | 'subsea-backup'
  | 'leo-satellite'
  | 'data-center';

export type ScenarioId = 'normal' | 'failover' | 'idle';

export type CameraPresetId = 'overview' | 'end-user' | 'backbone' | 'data-center';

export type RouteSegmentId =
  | 'device-to-ap'
  | 'ap-to-device'
  | 'ap-to-switch'
  | 'switch-to-ap'
  | 'switch-to-router'
  | 'router-to-switch'
  | 'router-to-modem'
  | 'modem-to-router'
  | 'modem-to-isp'
  | 'isp-to-modem'
  | 'device-to-router'
  | 'router-to-device'
  | 'router-to-isp'
  | 'isp-to-router'
  | 'device-to-5g'
  | '5g-to-device'
  | '5g-to-isp'
  | 'isp-to-5g'
  | 'isp-to-dns'
  | 'dns-to-isp'
  | 'isp-to-ixp'
  | 'ixp-to-isp'
  | 'ixp-to-dc-primary'
  | 'dc-to-ixp-primary'
  | 'ixp-to-dc-backup'
  | 'dc-to-ixp-backup'
  | 'ixp-to-leo'
  | 'leo-to-dc'
  | 'dc-to-leo'
  | 'leo-to-ixp';

export interface NodeSpec {
  id: NodeId;
  shortLabel: string;
  name: string;
  zone: string;
  role: string;
  protocols: string[];
  latencyEstimate: string;
  capacity: string;
  accentHex: string;
  labelAnchor: Vec3Tuple;
  focusCamera: {
    position: Vec3Tuple;
    target: Vec3Tuple;
  };
}

export interface CameraPreset {
  id: CameraPresetId;
  label: string;
  position: Vec3Tuple;
  target: Vec3Tuple;
}

export const NODE_SPECS: Record<NodeId, NodeSpec> = {
  'end-user-device': {
    id: 'end-user-device',
    shortLabel: 'Perangkat Pengguna',
    name: 'Perangkat Pengguna (Laptop & Smartphone)',
    zone: 'Zona End-User (PoV)',
    role: 'Titik awal dan akhir komunikasi internet. Browser membungkus permintaan halaman web menjadi paket data, lalu merender respons HTML/CSS/JS yang diterima.',
    protocols: ['HTTPS / TLS 1.3', 'HTTP/3 (QUIC)', 'TCP/IP', 'Wi-Fi 6E / 5G NR'],
    latencyEstimate: '< 1 ms (lokal)',
    capacity: '1–2,4 Gbps',
    accentHex: '#38bdf8',
    labelAnchor: [-24.3, 4.2, 1.3],
    focusCamera: {
      position: [-26.4, 6.8, 9.2],
      target: [-24.0, 1.8, 1.3],
    },
  },
  'access-point': {
    id: 'access-point',
    shortLabel: 'Access Point',
    name: 'Wireless Access Point (Wi-Fi 6E Ceiling AP)',
    zone: 'Jaringan Lokal (LAN)',
    role: 'Memancarkan sinyal radio Wi-Fi 6E (OFDMA/MU-MIMO) untuk menghubungkan laptop dan smartphone ke jaringan kabel Ethernet secara aman menggunakan enkripsi WPA3.',
    protocols: ['IEEE 802.11ax (Wi-Fi 6E)', 'WPA3-SAE', 'PoE+ (802.3at)', 'CAPWAP'],
    latencyEstimate: '0,8–2 ms (nirkabel)',
    capacity: '5,4 Gbps tri-band',
    accentHex: '#22d3ee',
    labelAnchor: [-21.6, 5.0, -0.15],
    focusCamera: {
      position: [-23.4, 7.2, 6.8],
      target: [-21.6, 2.8, -0.15],
    },
  },
  'network-switch': {
    id: 'network-switch',
    shortLabel: 'Switch / Hub',
    name: 'Managed Gigabit Switch / Hub (24-Port L2)',
    zone: 'Jaringan Lokal (LAN)',
    role: 'Menghubungkan Access Point dan perangkat kabel LAN, membaca alamat MAC tujuan pada tabel CAM (Layer 2), serta meneruskan frame Ethernet secara paralel tanpa tabrakan sinyal.',
    protocols: ['IEEE 802.3 Ethernet', 'VLAN (802.1Q)', 'STP / RSTP', 'ARP / MAC Switching'],
    latencyEstimate: '< 0,1 ms (switching)',
    capacity: '48 Gbps switching fabric',
    accentHex: '#60a5fa',
    labelAnchor: [-19.9, 3.7, 2.2],
    focusCamera: {
      position: [-21.2, 6.2, 8.8],
      target: [-19.9, 1.5, 2.2],
    },
  },
  'wifi-router': {
    id: 'wifi-router',
    shortLabel: 'Edge Router',
    name: 'Home / Enterprise Edge Router (NAT Gateway)',
    zone: 'Gerbang Jaringan (L3)',
    role: 'Menentukan rute paket antar jaringan (Layer 3), membagikan alamat IP lokal (DHCP), melakukan translasi IP privat ke IP publik (NAT), serta menyaring trafik lewat firewall SPI.',
    protocols: ['IPv4 / IPv6 Routing', 'NAT / PAT', 'DHCP Server', 'SPI Firewall'],
    latencyEstimate: '1–2 ms',
    capacity: '2,5–10 Gbps forwarding',
    accentHex: '#2dd4bf',
    labelAnchor: [-16.5, 3.8, 2.3],
    focusCamera: {
      position: [-17.6, 6.2, 8.9],
      target: [-16.5, 1.5, 2.3],
    },
  },
  'modem-ont': {
    id: 'modem-ont',
    shortLabel: 'Modem / ONT',
    name: 'Fiber ONT / DOCSIS Modem (Demarcation)',
    zone: 'Jaringan Akses (Layer 1)',
    role: 'Memodulasi dan mendemodulasi frame digital Ethernet dari Router menjadi pulsa cahaya laser serat optik (GPON) agar dapat ditransmisikan jarak jauh ke kantor ISP.',
    protocols: ['GPON / XGS-PON', 'PPPoE / IPoE', 'Optical 1490/1310 nm', 'OMCI'],
    latencyEstimate: '1–3 ms (akses optik)',
    capacity: '1–10 Gbps simetris',
    accentHex: '#34d399',
    labelAnchor: [-13.8, 3.6, 2.4],
    focusCamera: {
      position: [-14.4, 6.0, 9.2],
      target: [-13.8, 1.5, 2.4],
    },
  },
  'tower-5g': {
    id: 'tower-5g',
    shortLabel: 'Menara 5G',
    name: 'Menara Pemancar 5G (gNodeB)',
    zone: 'Jaringan Akses',
    role: 'Menyediakan konektivitas seluler berkecepatan tinggi melalui gelombang radio mmWave/Sub-6GHz dan meneruskannya ke jaringan inti ISP lewat tautan fiber atau gelombang mikro.',
    protocols: ['5G NR (3GPP)', 'eCPRI Backhaul', 'GTP-U', 'IPv6'],
    latencyEstimate: '4–12 ms',
    capacity: '10–20 Gbps/sel',
    accentHex: '#f87171',
    labelAnchor: [-12.6, 10.2, -3.8],
    focusCamera: {
      position: [-14, 12, 10],
      target: [-12.4, 4.5, -3.5],
    },
  },
  'isp-local': {
    id: 'isp-local',
    shortLabel: 'ISP Lokal',
    name: 'Gedung ISP Lokal (Access Aggregator)',
    zone: 'Jaringan Akses',
    role: 'Mengagregasi ribuan koneksi rumah dan seluler, memverifikasi autentikasi pelanggan, melakukan caching DNS awal, serta merutekan trafik menuju Internet Exchange Point (IXP).',
    protocols: ['MPLS', 'OSPF / IS-IS', 'BGP Edge', 'RADIUS'],
    latencyEstimate: '5–15 ms',
    capacity: '400 Gbps – 4 Tbps',
    accentHex: '#38bdf8',
    labelAnchor: [-10.6, 7.6, 2.8],
    focusCamera: {
      position: [-12, 11, 14],
      target: [-10.8, 3.2, 2.2],
    },
  },
  'dns-resolver': {
    id: 'dns-resolver',
    shortLabel: 'DNS Resolver',
    name: 'Recursive DNS Resolver Node',
    zone: 'Layanan Resolusi Nama',
    role: 'Menerjemahkan nama domain yang mudah dibaca manusia (seperti example.com) menjadi alamat IP numerik tujuan agar router dapat menentukan rute paket di jaringan global.',
    protocols: ['DNS (UDP/TCP 53)', 'DNS-over-HTTPS (DoH)', 'DNSSEC', 'Anycast'],
    latencyEstimate: '8–25 ms (cache hit < 10 ms)',
    capacity: 'Jutaan query/detik',
    accentHex: '#facc15',
    labelAnchor: [-9.5, 6.8, -10.5],
    focusCamera: {
      position: [-12, 10, -0.5],
      target: [-9.5, 2.8, -10.5],
    },
  },
  'ixp-backbone': {
    id: 'ixp-backbone',
    shortLabel: 'Core Backbone & IXP',
    name: 'Core Backbone Router & IXP',
    zone: 'Tulang Punggung Global',
    role: 'Titik pertukaran trafik berkecepatan sangat tinggi tempat berbagai ISP dan penyedia konten saling terhubung (peering) dan menentukan rute lintas benua terbaik menggunakan BGP.',
    protocols: ['BGP-4 (Peering)', 'DWDM Optical', 'SRv6 / MPLS', 'Ethernet 400G/800G'],
    latencyEstimate: '1–5 ms (switching)',
    capacity: '100+ Tbps agregat',
    accentHex: '#22d3ee',
    labelAnchor: [-2.0, 6.8, 0.0],
    focusCamera: {
      position: [-2, 13, 16],
      target: [-2, 2.2, 0],
    },
  },
  'subsea-primary': {
    id: 'subsea-primary',
    shortLabel: 'Kabel Bawah Laut',
    name: 'Kabel Fiber Optik Bawah Laut (Jalur Utama)',
    zone: 'Tulang Punggung Samudra',
    role: 'Membawa lebih dari 98% trafik data antarbenua melalui pulsa laser di dalam serat kaca berlapis baja di dasar samudra, diperkuat repeater optik setiap ~80 km.',
    protocols: ['DWDM Optical Fiber', 'OTN (G.709)', 'SDH / SONET', 'MPLS-TE'],
    latencyEstimate: '40–85 ms (lintas samudra)',
    capacity: '250+ Tbps per sistem kabel',
    accentHex: '#06b6d4',
    labelAnchor: [7.6, 2.1, 2.8],
    focusCamera: {
      position: [7.6, 11.0, 16.5],
      target: [7.6, 1.0, 0.4],
    },
  },
  'subsea-backup': {
    id: 'subsea-backup',
    shortLabel: 'Kabel Cadangan',
    name: 'Kabel Fiber Bawah Laut Cadangan (Redundant Path)',
    zone: 'Tulang Punggung Samudra',
    role: 'Jalur proteksi terpisah secara geografis yang mengambil alih trafik secara otomatis melalui konvergensi BGP saat kabel utama terputus akibat jangkar kapal atau gempa bawah laut.',
    protocols: ['BGP Fast Reroute', 'DWDM Optical', 'GMPLS Protection'],
    latencyEstimate: '55–105 ms (rute alternatif)',
    capacity: '180 Tbps kapasitas proteksi',
    accentHex: '#34d399',
    labelAnchor: [7.6, 2.1, -4.3],
    focusCamera: {
      position: [7.6, 12.0, 12],
      target: [7.6, 1.0, -3.5],
    },
  },
  'leo-satellite': {
    id: 'leo-satellite',
    shortLabel: 'Satelit LEO',
    name: 'Satelit Orbit Bumi Rendah (LEO Constellation)',
    zone: 'Jalur Cadangan Orbital',
    role: 'Menyediakan jalur failover nirkabel lintas benua melalui tautan gelombang Ka-band dan laser antar-satelit pada ketinggian ~550 km saat infrastruktur kabel darat/laut terganggu.',
    protocols: ['Ka-Band RF', 'Optical Inter-Satellite Link (OISL)', 'DVB-S2X', 'BGP Failover'],
    latencyEstimate: '25–55 ms (orbit rendah)',
    capacity: '20–100 Gbps per tautan',
    accentHex: '#fb923c',
    labelAnchor: [7.5, 12.6, -1.8],
    focusCamera: {
      position: [7.5, 14.5, 14.5],
      target: [7.5, 9.8, -1.5],
    },
  },
  'data-center': {
    id: 'data-center',
    shortLabel: 'Hyperscale Data Center',
    name: 'Hyperscale Data Center & Cloud',
    zone: 'Zona Cloud & Tujuan Akhir',
    role: 'Kompleks ribuan server komputasi, load balancer, dan basis data terdistribusi yang memproses permintaan aplikasi web dan mengirimkan data respons kembali ke pengguna.',
    protocols: ['HTTPS / TLS 1.3', 'gRPC / HTTP/2', 'Anycast Load Balancing', 'EVPN-VXLAN'],
    latencyEstimate: '2–10 ms (pemrosesan server)',
    capacity: 'Multi-Petabit internal fabric',
    accentHex: '#3b82f6',
    labelAnchor: [19.5, 7.6, 0.0],
    focusCamera: {
      position: [26, 12, 14.5],
      target: [19.5, 2.4, 0.0],
    },
  },
};

export const NODE_IDS: NodeId[] = Object.keys(NODE_SPECS) as NodeId[];

export const CAMERA_PRESETS: CameraPreset[] = [
  {
    id: 'overview',
    label: 'Overview',
    position: [0.5, 22.0, 36.5],
    target: [0, 1.8, -1],
  },
  {
    id: 'end-user',
    label: 'End-User',
    position: [-21.5, 10.5, 16.2],
    target: [-18.6, 1.9, 1.5],
  },
  {
    id: 'backbone',
    label: 'Backbone & Kabel Laut',
    position: [5.5, 14.0, 21],
    target: [5.5, 2.8, -0.8],
  },
  {
    id: 'data-center',
    label: 'Data Center',
    position: [26.5, 11.5, 14.5],
    target: [19.2, 2.4, 0.0],
  },
];

// Spatial anchor points used to build CatmullRomCurve3 segments
const P_DEVICE: Vec3Tuple = [-24.2, 1.55, 1.3];
const P_AP: Vec3Tuple = [-21.6, 2.75, -0.15];
const P_SWITCH: Vec3Tuple = [-19.9, 1.45, 2.2];
const P_ROUTER: Vec3Tuple = [-16.5, 1.45, 2.3];
const P_MODEM: Vec3Tuple = [-13.8, 1.45, 2.4];
const P_5G_TOP: Vec3Tuple = [-12.6, 7.2, -3.8];
const P_5G_BASE: Vec3Tuple = [-12.6, 1.2, -3.8];
const P_ISP: Vec3Tuple = [-10.6, 2.0, 2.6];
const P_DNS: Vec3Tuple = [-9.5, 3.1, -10.5];
const P_IXP: Vec3Tuple = [-2.0, 2.1, 0.0];
const P_SHORE_W_MAIN: Vec3Tuple = [1.4, 0.65, 1.4];
const P_SHORE_E_MAIN: Vec3Tuple = [13.8, 0.65, 1.4];
const P_SHORE_W_BAK: Vec3Tuple = [1.4, 0.65, -2.5];
const P_SHORE_E_BAK: Vec3Tuple = [13.8, 0.65, -2.5];
const P_LEO: Vec3Tuple = [7.5, 10.8, -1.8];
const P_DC: Vec3Tuple = [18.5, 2.0, 0.0];

function reversePoints(pts: Vec3Tuple[]): Vec3Tuple[] {
  return [...pts].reverse();
}

const DEVICE_TO_AP: Vec3Tuple[] = [
  P_DEVICE,
  [-22.9, 2.55, 0.55],
  P_AP,
];

const AP_TO_SWITCH: Vec3Tuple[] = [
  P_AP,
  [-20.6, 2.35, 0.9],
  P_SWITCH,
];

const SWITCH_TO_ROUTER: Vec3Tuple[] = [
  P_SWITCH,
  [-18.2, 1.05, 2.25],
  P_ROUTER,
];

const ROUTER_TO_MODEM: Vec3Tuple[] = [
  P_ROUTER,
  [-15.15, 1.05, 2.35],
  P_MODEM,
];

const MODEM_TO_ISP: Vec3Tuple[] = [
  P_MODEM,
  [-12.2, 1.25, 2.5],
  P_ISP,
];

const DEVICE_TO_ROUTER: Vec3Tuple[] = [
  P_DEVICE,
  [-21.2, 2.35, 1.75],
  [-18.6, 1.8, 2.1],
  P_ROUTER,
];

const ROUTER_TO_ISP: Vec3Tuple[] = [
  P_ROUTER,
  [-15.0, 1.15, 2.45],
  [-12.8, 1.25, 2.55],
  P_ISP,
];

const DEVICE_TO_5G: Vec3Tuple[] = [
  [-23.2, 1.7, 0.7],
  [-18.2, 5.4, -1.7],
  P_5G_TOP,
];

const TOWER_5G_TO_ISP: Vec3Tuple[] = [
  P_5G_BASE,
  [-11.8, 0.9, -0.6],
  P_ISP,
];

const ISP_TO_DNS: Vec3Tuple[] = [
  [-10.6, 2.2, 1.4],
  [-10.2, 2.6, -3.2],
  [-9.8, 2.9, -7.2],
  P_DNS,
];

const ISP_TO_IXP: Vec3Tuple[] = [
  [-9.4, 1.8, 2.2],
  [-6.4, 1.6, 1.4],
  [-4.2, 1.9, 0.5],
  P_IXP,
];

// Primary subsea fiber cable: curves gracefully across the seabed above y=0 under translucent ocean surface
const IXP_TO_DC_PRIMARY: Vec3Tuple[] = [
  [-0.8, 1.65, 0.5],
  P_SHORE_W_MAIN,
  [4.5, 0.32, 2.6],
  [7.6, 0.28, 3.2],
  [10.8, 0.32, 2.6],
  P_SHORE_E_MAIN,
  [16.2, 1.45, 0.7],
  P_DC,
];

// Backup subsea fiber cable: northern ocean route
const IXP_TO_DC_BACKUP: Vec3Tuple[] = [
  [-0.8, 1.65, -0.7],
  P_SHORE_W_BAK,
  [4.5, 0.32, -3.9],
  [7.6, 0.28, -4.6],
  [10.8, 0.32, -3.9],
  P_SHORE_E_BAK,
  [16.2, 1.45, -0.9],
  P_DC,
];

// LEO Satellite uplink & downlink paths
const IXP_TO_LEO: Vec3Tuple[] = [
  [-1.6, 3.2, -0.3],
  [2.5, 7.6, -1.1],
  P_LEO,
];

const LEO_TO_DC: Vec3Tuple[] = [
  P_LEO,
  [13.0, 7.6, -0.9],
  [18.6, 3.3, -0.2],
];

export const ROUTE_WAYPOINTS: Record<RouteSegmentId, Vec3Tuple[]> = {
  'device-to-ap': DEVICE_TO_AP,
  'ap-to-device': reversePoints(DEVICE_TO_AP),
  'ap-to-switch': AP_TO_SWITCH,
  'switch-to-ap': reversePoints(AP_TO_SWITCH),
  'switch-to-router': SWITCH_TO_ROUTER,
  'router-to-switch': reversePoints(SWITCH_TO_ROUTER),
  'router-to-modem': ROUTER_TO_MODEM,
  'modem-to-router': reversePoints(ROUTER_TO_MODEM),
  'modem-to-isp': MODEM_TO_ISP,
  'isp-to-modem': reversePoints(MODEM_TO_ISP),
  'device-to-router': DEVICE_TO_ROUTER,
  'router-to-device': reversePoints(DEVICE_TO_ROUTER),
  'router-to-isp': ROUTER_TO_ISP,
  'isp-to-router': reversePoints(ROUTER_TO_ISP),
  'device-to-5g': DEVICE_TO_5G,
  '5g-to-device': reversePoints(DEVICE_TO_5G),
  '5g-to-isp': TOWER_5G_TO_ISP,
  'isp-to-5g': reversePoints(TOWER_5G_TO_ISP),
  'isp-to-dns': ISP_TO_DNS,
  'dns-to-isp': reversePoints(ISP_TO_DNS),
  'isp-to-ixp': ISP_TO_IXP,
  'ixp-to-isp': reversePoints(ISP_TO_IXP),
  'ixp-to-dc-primary': IXP_TO_DC_PRIMARY,
  'dc-to-ixp-primary': reversePoints(IXP_TO_DC_PRIMARY),
  'ixp-to-dc-backup': IXP_TO_DC_BACKUP,
  'dc-to-ixp-backup': reversePoints(IXP_TO_DC_BACKUP),
  'ixp-to-leo': IXP_TO_LEO,
  'leo-to-ixp': reversePoints(IXP_TO_LEO),
  'leo-to-dc': LEO_TO_DC,
  'dc-to-leo': reversePoints(LEO_TO_DC),
};

import type { Vec3Tuple } from './networkData';
import type { LogEntry, LogLevel, PacketHeaderDetails, PacketKind } from './networkEngine';
import { classifyPacketProtocol, type TransportProtocol } from './protocolFilter';

export type NetworkScopeId = 'pan' | 'lan' | 'can' | 'man' | 'wan';

export const SCOPE_IDS: NetworkScopeId[] = ['pan', 'lan', 'can', 'man', 'wan'];

export interface ScopeDeviceSpec {
  id: string;
  shortLabel: string;
  name: string;
  role: string;
  protocol: string;
  ipOrAddress: string;
  position: Vec3Tuple;
  labelOffsetY: number;
  accentHex: string;
}

export interface ScopeRouteSpec {
  id: string;
  from: string;
  to: string;
  points: Vec3Tuple[];
  protocol: string;
  kind: PacketKind;
  colorHex: string;
  linkLabel: string;
  medium: string;
}

export interface NetworkScopeSpec {
  id: NetworkScopeId;
  code: string;
  title: string;
  subtitle: string;
  rangeLabel: string;
  rangeMetersMax: number;
  typicalLatency: string;
  bandwidth: string;
  technologies: string[];
  realWorldExample: string;
  summary: string;
  coverageRadius3D: number;
  accentHex: string;
  cameraPosition: Vec3Tuple;
  cameraTarget: Vec3Tuple;
  devices: ScopeDeviceSpec[];
  routes: ScopeRouteSpec[];
}

export const NETWORK_SCOPES: Record<NetworkScopeId, NetworkScopeSpec> = {
  pan: {
    id: 'pan',
    code: 'PAN',
    title: 'Personal Area Network',
    subtitle: 'Jaringan Perangkat Pribadi',
    rangeLabel: '1 – 10 meter',
    rangeMetersMax: 10,
    typicalLatency: '1 – 15 ms',
    bandwidth: '2 – 50 Mbps (Bluetooth) / 40 Gbps (USB4)',
    technologies: ['Bluetooth 5.3 LE', 'NFC', 'Zigbee', 'USB-C / UWB'],
    realWorldExample: 'Meja kerja pribadi: Smartphone, Laptop, Smartwatch, dan TWS Earbuds',
    summary:
      'Menghubungkan perangkat personal di sekitar satu individu dalam jarak beberapa meter tanpa memerlukan router atau infrastruktur kabel eksternal.',
    coverageRadius3D: 5.2,
    accentHex: '#a78bfa',
    cameraPosition: [7.6, 5.4, 8.6],
    cameraTarget: [0, 1.0, 0],
    devices: [
      {
        id: 'pan-phone',
        shortLabel: 'Smartphone (Host)',
        name: 'Smartphone Personal Hub',
        role: 'Perangkat pusat PAN yang melakukan tethering, sinkronisasi notifikasi, dan streaming audio nirkabel ke perangkat wearable.',
        protocol: 'Bluetooth 5.3 / UWB / NFC',
        ipOrAddress: 'BT MAC 4A:8F:19:C0:2B:11',
        position: [-2.1, 1.35, 1.15],
        labelOffsetY: 1.0,
        accentHex: '#a78bfa',
      },
      {
        id: 'pan-laptop',
        shortLabel: 'Laptop Kerja',
        name: 'Laptop Workstation (USB-C / BT)',
        role: 'Menerima berbagi file cepat (AirDrop/Nearby Share), hotspot seluler, dan sinkronisasi clipboard dari smartphone.',
        protocol: 'Bluetooth 5.3 / Wi-Fi Direct / USB4',
        ipOrAddress: '172.20.10.2 (PAN Tethering)',
        position: [0.3, 1.55, -0.35],
        labelOffsetY: 1.45,
        accentHex: '#38bdf8',
      },
      {
        id: 'pan-watch',
        shortLabel: 'Smartwatch',
        name: 'Smartwatch Biometrik (BLE)',
        role: 'Mengirim telemetri detak jantung, langkah, dan menerima notifikasi instan menggunakan Bluetooth Low Energy hemat daya.',
        protocol: 'Bluetooth Low Energy (GATT)',
        ipOrAddress: 'BLE Addr E4:12:9A:04:77:8C',
        position: [-2.55, 1.35, -1.05],
        labelOffsetY: 1.05,
        accentHex: '#f472b6',
      },
      {
        id: 'pan-earbuds',
        shortLabel: 'TWS Earbuds',
        name: 'Wireless Audio Earbuds (LE Audio)',
        role: 'Menerima aliran audio stereo latensi rendah dari smartphone atau laptop melalui kanal Bluetooth Isochronous.',
        protocol: 'Bluetooth LE Audio (LC3)',
        ipOrAddress: 'BT Audio 9C:55:21:DF:08:3A',
        position: [2.45, 1.32, 1.15],
        labelOffsetY: 0.95,
        accentHex: '#34d399',
      },
    ],
    routes: [
      {
        id: 'pan-phone-laptop',
        from: 'pan-phone',
        to: 'pan-laptop',
        points: [
          [-2.1, 1.55, 1.15],
          [-0.95, 2.55, 0.45],
          [0.3, 1.95, -0.35],
        ],
        protocol: 'Bluetooth 5.3 / Wi-Fi Direct',
        kind: 'http',
        colorHex: '#38bdf8',
        linkLabel: 'Sinkronisasi & Tethering PAN',
        medium: 'Radio 2.4 GHz (Jarak 0.8 m)',
      },
      {
        id: 'pan-phone-watch',
        from: 'pan-phone',
        to: 'pan-watch',
        points: [
          [-2.1, 1.55, 1.15],
          [-2.8, 2.25, 0.05],
          [-2.55, 1.55, -1.05],
        ],
        protocol: 'BLE GATT Telemetry',
        kind: 'dns',
        colorHex: '#f472b6',
        linkLabel: 'BLE Biometric Sync',
        medium: 'Bluetooth Low Energy (Jarak 0.5 m)',
      },
      {
        id: 'pan-laptop-earbuds',
        from: 'pan-laptop',
        to: 'pan-earbuds',
        points: [
          [0.3, 1.95, -0.35],
          [1.5, 2.75, 0.4],
          [2.45, 1.5, 1.15],
        ],
        protocol: 'Bluetooth LE Audio',
        kind: 'response',
        colorHex: '#34d399',
        linkLabel: 'LE Audio Stereo Stream',
        medium: 'Bluetooth 5.3 Audio (Jarak 0.9 m)',
      },
      {
        id: 'pan-phone-earbuds',
        from: 'pan-phone',
        to: 'pan-earbuds',
        points: [
          [-2.1, 1.5, 1.15],
          [0.15, 2.15, 1.85],
          [2.45, 1.5, 1.15],
        ],
        protocol: 'Bluetooth A2DP / LC3',
        kind: 'failover',
        colorHex: '#a78bfa',
        linkLabel: 'Audio Multipoint PAN',
        medium: 'Radio 2.4 GHz (Jarak 1.2 m)',
      },
    ],
  },

  lan: {
    id: 'lan',
    code: 'LAN',
    title: 'Local Area Network',
    subtitle: 'Jaringan Ruangan, Rumah & Kantor',
    rangeLabel: '10 – 100 meter',
    rangeMetersMax: 100,
    typicalLatency: '0.3 – 3 ms',
    bandwidth: '1 – 10 Gbps (Ethernet / Wi-Fi 6E)',
    technologies: ['Gigabit Ethernet (Cat6A)', 'Wi-Fi 6E (802.11ax)', 'VLAN 802.1Q', 'ARP / DHCP'],
    realWorldExample: 'Kantor modern / rumah pintar: Switch Managed, Wi-Fi AP, PC Workstation, NAS, & Printer',
    summary:
      'Menghubungkan komputer, server lokal, printer, dan perangkat Wi-Fi dalam satu rumah, lantai kantor, atau laboratorium dengan kecepatan sangat tinggi dan latensi sub-milidetik.',
    coverageRadius3D: 8.6,
    accentHex: '#38bdf8',
    cameraPosition: [12.5, 9.2, 13.5],
    cameraTarget: [0, 1.2, 0],
    devices: [
      {
        id: 'lan-switch',
        shortLabel: 'Switch & Wi-Fi 6E',
        name: 'Managed Gigabit Switch & Wi-Fi 6E AP',
        role: 'Pusat distribusi frame Layer-2 (Ethernet) dan gelombang radio Wi-Fi 6E untuk seluruh workstation di ruangan kantor.',
        protocol: 'IEEE 802.3ab / Wi-Fi 6E / DHCP',
        ipOrAddress: '192.168.10.1 (Gateway LAN)',
        position: [0, 1.1, -3.5],
        labelOffsetY: 2.35,
        accentHex: '#38bdf8',
      },
      {
        id: 'lan-pc-a',
        shortLabel: 'Workstation Divisi A',
        name: 'PC Workstation Desainer (Cat6A)',
        role: 'Mengakses file proyek langsung dari NAS lokal melalui kabel Ethernet Gigabit tanpa membebani jalur internet.',
        protocol: 'SMB 3.1 / TCP/IP / Ethernet 1G',
        ipOrAddress: '192.168.10.24',
        position: [-4.2, 1.2, 0.8],
        labelOffsetY: 1.6,
        accentHex: '#22d3ee',
      },
      {
        id: 'lan-pc-b',
        shortLabel: 'Workstation Divisi B',
        name: 'Laptop & Desktop Analisis (Wi-Fi 6E)',
        role: 'Terhubung nirkabel berkecepatan tinggi melalui kanal 6 GHz untuk kolaborasi internal dan akses printer jaringan.',
        protocol: '802.11ax (Wi-Fi 6E) / IPP',
        ipOrAddress: '192.168.10.37',
        position: [4.2, 1.2, 0.8],
        labelOffsetY: 1.6,
        accentHex: '#60a5fa',
      },
      {
        id: 'lan-nas',
        shortLabel: 'Server NAS Lokal',
        name: 'Network Attached Storage (10GbE)',
        role: 'Menyimpan cadangan data terpusat dan repositori lokal yang dapat diakses bersama oleh seluruh perangkat LAN.',
        protocol: '10GBASE-T / NFS / SMB',
        ipOrAddress: '192.168.10.5',
        position: [-3.4, 0.9, -3.1],
        labelOffsetY: 1.65,
        accentHex: '#34d399',
      },
      {
        id: 'lan-printer',
        shortLabel: 'Printer Jaringan',
        name: 'Enterprise Network Multifunction Printer',
        role: 'Melayani antrean cetak dokumen dari seluruh komputer maupun smartphone dalam satu subnet LAN.',
        protocol: 'IPP / mDNS / TCP 9100',
        ipOrAddress: '192.168.10.50',
        position: [3.6, 0.9, -2.9],
        labelOffsetY: 1.55,
        accentHex: '#facc15',
      },
    ],
    routes: [
      {
        id: 'lan-pca-switch',
        from: 'lan-pc-a',
        to: 'lan-switch',
        points: [
          [-4.2, 1.0, 0.8],
          [-2.8, 0.28, -1.6],
          [0, 1.15, -3.5],
        ],
        protocol: 'Gigabit Ethernet (Cat6A)',
        kind: 'http',
        colorHex: '#22d3ee',
        linkLabel: 'Kabel Cat6A Workstation A',
        medium: 'UTP Cat6A 1 Gbps (14 m)',
      },
      {
        id: 'lan-switch-nas',
        from: 'lan-switch',
        to: 'lan-nas',
        points: [
          [0, 1.15, -3.5],
          [-1.7, 0.45, -3.35],
          [-3.4, 0.95, -3.1],
        ],
        protocol: 'SMB 3.1 / 10GbE',
        kind: 'response',
        colorHex: '#34d399',
        linkLabel: 'Uplink 10GbE ke NAS',
        medium: 'Fiber DAC / Cat6A (4 m)',
      },
      {
        id: 'lan-pcb-switch',
        from: 'lan-pc-b',
        to: 'lan-switch',
        points: [
          [4.2, 1.5, 0.8],
          [2.4, 3.4, -1.3],
          [0, 2.25, -3.5],
        ],
        protocol: 'Wi-Fi 6E (6 GHz)',
        kind: 'http',
        colorHex: '#60a5fa',
        linkLabel: 'Tautan Nirkabel Wi-Fi 6E',
        medium: 'Gelombang Radio 6 GHz (12 m)',
      },
      {
        id: 'lan-switch-printer',
        from: 'lan-switch',
        to: 'lan-printer',
        points: [
          [0, 1.15, -3.5],
          [1.8, 0.4, -3.2],
          [3.6, 0.95, -2.9],
        ],
        protocol: 'IPP Print Job',
        kind: 'dns',
        colorHex: '#facc15',
        linkLabel: 'Antrean Cetak LAN',
        medium: 'Ethernet Cat6 (5 m)',
      },
    ],
  },

  can: {
    id: 'can',
    code: 'CAN',
    title: 'Campus Area Network',
    subtitle: 'Jaringan Antar-Gedung Kampus & Kawasan',
    rangeLabel: '100 meter – 5 km',
    rangeMetersMax: 5000,
    typicalLatency: '1 – 5 ms',
    bandwidth: '10 – 40 Gbps (Multi-Mode Fiber)',
    technologies: ['Fiber Optik 10G/40G', 'OSPF / Layer-3 Core', 'Redundant Ring', 'Eduroam Wi-Fi'],
    realWorldExample: 'Kawasan universitas / tech-park: Gedung NOC, Fakultas Teknik, Perpustakaan, & Lab Riset',
    summary:
      'Menghubungkan beberapa jaringan LAN di gedung-gedung berdekatan dalam satu kawasan terpadu (kampus universitas, kompleks rumah sakit, atau kawasan industri) memakai tulang punggung serat optik privat.',
    coverageRadius3D: 11.8,
    accentHex: '#10b981',
    cameraPosition: [16.5, 12.2, 17.5],
    cameraTarget: [0, 1.6, 0],
    devices: [
      {
        id: 'can-noc',
        shortLabel: 'Gedung Rektorat & NOC',
        name: 'Core Campus NOC & Data Hub',
        role: 'Pusat kendali jaringan kampus yang menyatukan VLAN semua fakultas, firewall kampus, dan gerbang menuju ISP/MAN.',
        protocol: '40GBASE-SR4 / OSPF / BGP Edge',
        ipOrAddress: '10.40.0.1 (Campus Core)',
        position: [0, 3.6, -5.2],
        labelOffsetY: 1.7,
        accentHex: '#10b981',
      },
      {
        id: 'can-eng',
        shortLabel: 'Fakultas Teknik',
        name: 'Gedung Fakultas Teknik & Komputasi',
        role: 'Menampung puluhan ruang kelas dan klaster komputasi dengan ratusan titik akses Wi-Fi kampus terhubung via fiber optik.',
        protocol: '10GBASE-LR / 802.1X / VLAN 110',
        ipOrAddress: '10.40.10.0/24',
        position: [-6.4, 2.8, 1.4],
        labelOffsetY: 1.5,
        accentHex: '#38bdf8',
      },
      {
        id: 'can-lib',
        shortLabel: 'Perpustakaan Digital',
        name: 'Gedung Perpustakaan & Repositori',
        role: 'Menyediakan jurnal ilmiah lokal, ruang baca pintar, dan server katalog digital yang diakses dari seluruh gedung kampus.',
        protocol: '10GBASE-SR / HTTPS / LDAP',
        ipOrAddress: '10.40.20.0/24',
        position: [6.4, 2.5, 1.2],
        labelOffsetY: 1.5,
        accentHex: '#facc15',
      },
      {
        id: 'can-lab',
        shortLabel: 'Laboratorium Riset',
        name: 'Pusat Riset AI & Jaringan',
        role: 'Mengalirkan dataset penelitian berukuran terabita antar gedung melalui cincin fiber optik 40 Gbps redundan.',
        protocol: '40G Fiber Ring / RDMA / RoCEv2',
        ipOrAddress: '10.40.30.0/24',
        position: [0, 2.3, 6.2],
        labelOffsetY: 1.5,
        accentHex: '#2dd4bf',
      },
    ],
    routes: [
      {
        id: 'can-noc-eng',
        from: 'can-noc',
        to: 'can-eng',
        points: [
          [0, 1.2, -5.2],
          [-4.2, 0.35, -2.5],
          [-6.4, 1.2, 1.4],
        ],
        protocol: '10G Fiber Conduit',
        kind: 'http',
        colorHex: '#38bdf8',
        linkLabel: 'Backbone Fiber NOC ↔ Teknik',
        medium: 'Fiber Optik OM4 (480 m)',
      },
      {
        id: 'can-noc-lib',
        from: 'can-noc',
        to: 'can-lib',
        points: [
          [0, 1.2, -5.2],
          [4.2, 0.35, -2.6],
          [6.4, 1.2, 1.2],
        ],
        protocol: '10G Fiber Conduit',
        kind: 'dns',
        colorHex: '#facc15',
        linkLabel: 'Backbone Fiber NOC ↔ Perpustakaan',
        medium: 'Fiber Optik OM4 (520 m)',
      },
      {
        id: 'can-eng-lab',
        from: 'can-eng',
        to: 'can-lab',
        points: [
          [-6.4, 1.2, 1.4],
          [-3.8, 0.35, 4.6],
          [0, 1.2, 6.2],
        ],
        protocol: '40G Redundant Ring',
        kind: 'response',
        colorHex: '#10b981',
        linkLabel: 'Cincin Fiber Teknik ↔ Lab Riset',
        medium: 'Fiber Single-Mode OS2 (650 m)',
      },
      {
        id: 'can-lib-lab',
        from: 'can-lib',
        to: 'can-lab',
        points: [
          [6.4, 1.2, 1.2],
          [3.8, 0.35, 4.5],
          [0, 1.2, 6.2],
        ],
        protocol: '40G Redundant Ring',
        kind: 'response',
        colorHex: '#2dd4bf',
        linkLabel: 'Cincin Fiber Perpus ↔ Lab Riset',
        medium: 'Fiber Single-Mode OS2 (610 m)',
      },
    ],
  },

  man: {
    id: 'man',
    code: 'MAN',
    title: 'Metropolitan Area Network',
    subtitle: 'Jaringan Tulang Punggung Skala Kota',
    rangeLabel: '5 – 50 km',
    rangeMetersMax: 50000,
    typicalLatency: '3 – 12 ms',
    bandwidth: '40 – 400 Gbps (Metro Fiber Ring)',
    technologies: ['Metro Ethernet (MEF)', 'DWDM Optical Ring', 'MPLS', '5G Backhaul'],
    realWorldExample: 'Kota metropolitan (mis. Jabodetabek): Central ISP, Distrik Bisnis, Kampus, RS Kota, & Metro IXP',
    summary:
      'Menghubungkan berbagai jaringan LAN dan CAN di seluruh distrik dalam satu kota besar melalui cincin serat optik berkapasitas tinggi (Metro Ring) dan menara backhaul 5G.',
    coverageRadius3D: 13.8,
    accentHex: '#f59e0b',
    cameraPosition: [19.5, 14.5, 20.5],
    cameraTarget: [0, 2.2, 0],
    devices: [
      {
        id: 'man-ixp',
        shortLabel: 'Metro IXP & Data Center',
        name: 'Metropolitan IXP & Regional DC',
        role: 'Simpul utama kota tempat ISP lokal, instansi pemerintah, dan korporasi bertukar trafik domestik tanpa perlu keluar kota.',
        protocol: '400G DWDM / BGP Peering / EVPN',
        ipOrAddress: '103.28.148.1 (Metro Core)',
        position: [0, 4.8, -6.5],
        labelOffsetY: 2.0,
        accentHex: '#22d3ee',
      },
      {
        id: 'man-cbd',
        shortLabel: 'Distrik Bisnis (CBD)',
        name: 'Menara Perkantoran & Finansial CBD',
        role: 'Mengagregasi ribuan koneksi fiber korporasi dan perbankan dengan jaminan SLA tinggi melalui cincin optik ganda.',
        protocol: 'Metro Ethernet 100G / MPLS VPN',
        ipOrAddress: '103.28.149.12',
        position: [-7.5, 5.2, 1.5],
        labelOffsetY: 1.9,
        accentHex: '#f59e0b',
      },
      {
        id: 'man-5g',
        shortLabel: 'Menara 5G Kota',
        name: 'Stasiun Backhaul 5G Metropolitan',
        role: 'Menyalurkan trafik seluler ribuan pengguna jalan raya dan permukiman kota ke jaringan serat optik Metro Ring.',
        protocol: '5G NR Backhaul / eCPRI / Microwave',
        ipOrAddress: '100.64.40.1',
        position: [7.6, 5.4, -0.5],
        labelOffsetY: 1.8,
        accentHex: '#fb923c',
      },
      {
        id: 'man-civic',
        shortLabel: 'RS & Pusat Pemerintahan',
        name: 'Hub Rumah Sakit & Layanan Publik',
        role: 'Menghubungkan layanan darurat kota, CCTV lalu lintas pintar, dan rekam medis terintegrasi lintas kecamatan.',
        protocol: 'MPLS QoS / Metro Fiber 40G',
        ipOrAddress: '103.28.152.8',
        position: [0.6, 3.6, 7.2],
        labelOffsetY: 1.7,
        accentHex: '#34d399',
      },
    ],
    routes: [
      {
        id: 'man-ixp-cbd',
        from: 'man-ixp',
        to: 'man-cbd',
        points: [
          [0, 0.45, -6.5],
          [-5.6, 0.45, -4.4],
          [-7.5, 0.45, 1.5],
        ],
        protocol: 'DWDM Metro Ring 400G',
        kind: 'http',
        colorHex: '#22d3ee',
        linkLabel: 'Metro Ring Utara-Barat',
        medium: 'Serat Optik Bawah Tanah (12 km)',
      },
      {
        id: 'man-cbd-civic',
        from: 'man-cbd',
        to: 'man-civic',
        points: [
          [-7.5, 0.45, 1.5],
          [-4.8, 0.45, 6.1],
          [0.6, 0.45, 7.2],
        ],
        protocol: 'Metro Ethernet MPLS',
        kind: 'dns',
        colorHex: '#f59e0b',
        linkLabel: 'Metro Ring Barat-Selatan',
        medium: 'Serat Optik Bawah Tanah (15 km)',
      },
      {
        id: 'man-civic-5g',
        from: 'man-civic',
        to: 'man-5g',
        points: [
          [0.6, 0.45, 7.2],
          [6.1, 0.45, 4.8],
          [7.6, 0.45, -0.5],
        ],
        protocol: '5G Optical Backhaul',
        kind: 'response',
        colorHex: '#34d399',
        linkLabel: 'Metro Ring Selatan-Timur',
        medium: 'Serat Optik Kota (14 km)',
      },
      {
        id: 'man-5g-ixp',
        from: 'man-5g',
        to: 'man-ixp',
        points: [
          [7.6, 4.9, -0.5],
          [4.2, 6.2, -3.8],
          [0, 4.4, -6.5],
        ],
        protocol: 'Microwave / mmWave Backhaul',
        kind: 'failover',
        colorHex: '#fb923c',
        linkLabel: 'Tautan Backhaul Udara 5G',
        medium: 'Gelombang Mikro 28 GHz (11 km)',
      },
    ],
  },

  wan: {
    id: 'wan',
    code: 'WAN',
    title: 'Wide Area Network',
    subtitle: 'Jaringan Lintas Negara, Samudra & Global',
    rangeLabel: '> 50 km – 40.000+ km (Global)',
    rangeMetersMax: 40075000,
    typicalLatency: '25 – 240 ms',
    bandwidth: '100 Gbps – Multi-Tbps (Kabel Laut & LEO)',
    technologies: ['BGP-4 Global Routing', 'Kabel Fiber Bawah Laut', 'Satelit LEO', 'MPLS / SD-WAN'],
    realWorldExample: 'Internet Global: Kabel bawah laut lintas benua menghubungkan Jakarta, Singapura, Tokyo, Eropa, & AS',
    summary:
      'Skala jaringan terbesar yang menghubungkan ribuan MAN dan Data Center lintas pulau, negara, dan benua melalui sistem kabel fiber optik bawah laut serta konstelasi satelit orbit rendah (LEO).',
    coverageRadius3D: 8.6,
    accentHex: '#06b6d4',
    cameraPosition: [-10.8, 7.6, -19.2],
    cameraTarget: [0, 0.5, 0],
    devices: [
      {
        id: 'wan-jakarta',
        shortLabel: 'Jakarta (ID)',
        name: 'Gerbang WAN Indonesia (IIX)',
        role: 'Menghubungkan jaringan MAN di Indonesia ke tulang punggung serat optik internasional menuju Asia, Eropa, dan Amerika.',
        protocol: 'BGP-4 / DWDM Subsea',
        ipOrAddress: '103.28.148.42 · 6.21° LS, 106.85° BT',
        position: [0, 0, 0], // Dynamically bound to mini-Earth surface in scene
        labelOffsetY: 0.75,
        accentHex: '#38bdf8',
      },
      {
        id: 'wan-tokyo',
        shortLabel: 'Tokyo (DNS)',
        name: 'Tokyo Anycast DNS & Pacific Hub',
        role: 'Resolver DNS global dan simpul pendaratan kabel bawah laut lintas Samudra Pasifik berkecepatan Multi-Tbps.',
        protocol: 'Anycast DNS / FASTER Subsea',
        ipOrAddress: '1.1.1.1 · 35.68° LU, 139.65° BT',
        position: [0, 0, 0],
        labelOffsetY: 0.75,
        accentHex: '#facc15',
      },
      {
        id: 'wan-frankfurt',
        shortLabel: 'Frankfurt (DE-CIX)',
        name: 'Eurasia Backbone IXP (Eropa)',
        role: 'Simpul utama Eropa yang meneruskan trafik Eurasia (SEA-ME-WE) menuju jalur kabel Transatlantik.',
        protocol: 'BGP-4 / MPLS / 400G',
        ipOrAddress: '80.81.192.10 · 50.11° LU, 8.68° BT',
        position: [0, 0, 0],
        labelOffsetY: 0.75,
        accentHex: '#10b981',
      },
      {
        id: 'wan-ashburn',
        shortLabel: 'Ashburn (Cloud DC)',
        name: 'Ashburn Hyperscale Data Center (AS)',
        role: 'Pusat server global di Amerika Serikat yang melayani aplikasi cloud dan web ke seluruh penjuru dunia.',
        protocol: 'HTTPS TLS 1.3 / Anycast CDN',
        ipOrAddress: '93.184.216.34 · 39.04° LU, 77.49° BB',
        position: [0, 0, 0],
        labelOffsetY: 0.75,
        accentHex: '#3b82f6',
      },
      {
        id: 'wan-leo',
        shortLabel: 'Satelit LEO',
        name: 'Konstelasi Satelit Orbit Rendah (~550 km)',
        role: 'Menyediakan konektivitas WAN lintas samudra dan daerah terpencil lewat laser optik antar-satelit.',
        protocol: 'Ka-Band / Optical Inter-Satellite',
        ipOrAddress: '100.64.250.1 · Orbit 550 km',
        position: [0, 0, 0],
        labelOffsetY: 0.85,
        accentHex: '#fb923c',
      },
    ],
    routes: [
      {
        id: 'wan-jkt-tyo',
        from: 'wan-jakarta',
        to: 'wan-tokyo',
        points: [], // Populated geodesically in NetworkScopeScene
        protocol: 'DNS / SJC2 Subsea Fiber',
        kind: 'dns',
        colorHex: '#facc15',
        linkLabel: 'Kabel Bawah Laut Asia-Pasifik',
        medium: 'Fiber Bawah Laut (5.800 km)',
      },
      {
        id: 'wan-tyo-ashburn',
        from: 'wan-tokyo',
        to: 'wan-ashburn',
        points: [],
        protocol: 'HTTPS / FASTER Trans-Pacific',
        kind: 'http',
        colorHex: '#06b6d4',
        linkLabel: 'Kabel Trans-Pasifik Utama',
        medium: 'Fiber Bawah Laut (11.500 km)',
      },
      {
        id: 'wan-jkt-fra',
        from: 'wan-jakarta',
        to: 'wan-frankfurt',
        points: [],
        protocol: 'BGP / SEA-ME-WE Eurasia',
        kind: 'response',
        colorHex: '#10b981',
        linkLabel: 'Kabel Bawah Laut Eurasia',
        medium: 'Fiber Bawah Laut (11.100 km)',
      },
      {
        id: 'wan-jkt-leo',
        from: 'wan-jakarta',
        to: 'wan-leo',
        points: [],
        protocol: 'LEO Laser Backhaul',
        kind: 'failover',
        colorHex: '#fb923c',
        linkLabel: 'Uplink Satelit LEO Global',
        medium: 'Ka-Band / Laser Optik (550 km)',
      },
    ],
  },
};

export interface ScopePacket {
  id: number;
  scopeId: NetworkScopeId;
  routeIndex: number;
  t: number;
  speed: number;
  direction: 1 | -1;
  colorHex: string;
  kind: PacketKind;
  transportProtocol: TransportProtocol;
  protocol: string;
  fromDeviceId: string;
  toDeviceId: string;
  linkLabel: string;
}

export interface ScopeSimulationState {
  activeScope: NetworkScopeId;
  isPlaying: boolean;
  speed: number;
  autoTour: boolean;
  tourElapsed: number;
  simClockSeconds: number;
  packets: ScopePacket[];
  nextPacketId: number;
  logs: LogEntry[];
  nextLogId: number;
  spawnAccumulator: number;
}

const MAX_SCOPE_LOGS = 24;
export const AUTO_TOUR_STEP_SECONDS = 7.5;

function formatClock(seconds: number): string {
  const total = Math.floor(seconds);
  const mins = Math.floor((total / 60) % 60);
  const secs = total % 60;
  return `10:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`.slice(0, 5);
}

function pushScopeLog(state: ScopeSimulationState, level: LogLevel, message: string): void {
  state.logs = [
    ...state.logs.slice(-(MAX_SCOPE_LOGS - 1)),
    {
      id: state.nextLogId++,
      timestamp: formatClock(state.simClockSeconds),
      level,
      message,
    },
  ];
}

function seedScopePackets(state: ScopeSimulationState, scopeId: NetworkScopeId): void {
  const spec = NETWORK_SCOPES[scopeId];
  state.packets = [];
  spec.routes.forEach((route, idx) => {
    // Guarantee clean TCP/UDP mix even in PAN (where Bluetooth links default to UDP)
    const transportProtocol: TransportProtocol =
      scopeId === 'pan' && idx === 0
        ? 'TCP'
        : classifyPacketProtocol(route.kind, route.protocol);
    state.packets.push({
      id: state.nextPacketId++,
      scopeId,
      routeIndex: idx,
      t: (idx * 0.23) % 0.85,
      speed: 0.34 + (idx % 3) * 0.07,
      direction: idx % 2 === 0 ? 1 : -1,
      colorHex: route.colorHex,
      kind: route.kind,
      transportProtocol,
      protocol: route.protocol,
      fromDeviceId: route.from,
      toDeviceId: route.to,
      linkLabel: route.linkLabel,
    });
  });

  // Always seed an active ICMP diagnostic ping probe in every scope so all 3 protocol filters work live
  const probeRouteIdx = Math.min(1, Math.max(0, spec.routes.length - 1));
  const probeRoute = spec.routes[probeRouteIdx];
  if (probeRoute) {
    state.packets.push({
      id: state.nextPacketId++,
      scopeId,
      routeIndex: probeRouteIdx,
      t: 0.42,
      speed: 0.44,
      direction: 1,
      colorHex: '#e879f9',
      kind: 'icmp',
      transportProtocol: 'ICMP',
      protocol: 'ICMPv4 Echo Ping',
      fromDeviceId: probeRoute.from,
      toDeviceId: probeRoute.to,
      linkLabel: `Ping Diagnostik · ${probeRoute.linkLabel}`,
    });
  }
}

export function createInitialScopeState(
  initialScope: NetworkScopeId = 'pan'
): ScopeSimulationState {
  const state: ScopeSimulationState = {
    activeScope: initialScope,
    isPlaying: true,
    speed: 1.0,
    autoTour: false,
    tourElapsed: 0,
    simClockSeconds: 0,
    packets: [],
    nextPacketId: 1,
    logs: [],
    nextLogId: 1,
    spawnAccumulator: 0,
  };
  const spec = NETWORK_SCOPES[initialScope];
  pushScopeLog(
    state,
    'system',
    `Mode ${spec.code} (${spec.title}) — jangkauan ${spec.rangeLabel}.`
  );
  seedScopePackets(state, initialScope);
  return state;
}

export function setActiveScope(
  state: ScopeSimulationState,
  nextScope: NetworkScopeId
): void {
  if (state.activeScope === nextScope && state.packets.length > 0) return;
  state.activeScope = nextScope;
  state.tourElapsed = 0;
  state.spawnAccumulator = 0;
  const spec = NETWORK_SCOPES[nextScope];
  pushScopeLog(
    state,
    nextScope === 'wan' ? 'http' : nextScope === 'man' ? 'reroute' : 'response',
    `${spec.code}: ${spec.title} (${spec.rangeLabel}) · ${spec.technologies[0]}`
  );
  seedScopePackets(state, nextScope);
}

export function getNextScopeId(current: NetworkScopeId): NetworkScopeId {
  const idx = SCOPE_IDS.indexOf(current);
  return SCOPE_IDS[(idx + 1) % SCOPE_IDS.length];
}

export function stepScopeSimulation(
  state: ScopeSimulationState,
  dtSeconds: number,
  onJunctionHop?: (protocol: TransportProtocol, isFailover: boolean) => void
): { scopeChangedTo: NetworkScopeId | null } {
  let scopeChangedTo: NetworkScopeId | null = null;
  if (!state.isPlaying) return { scopeChangedTo };

  const dt = Math.min(Math.max(dtSeconds, 0), 0.1) * state.speed;
  state.simClockSeconds += dt;

  // Guided educational auto-tour through PAN -> LAN -> CAN -> MAN -> WAN
  if (state.autoTour) {
    state.tourElapsed += Math.min(Math.max(dtSeconds, 0), 0.1);
    if (state.tourElapsed >= AUTO_TOUR_STEP_SECONDS) {
      const next = getNextScopeId(state.activeScope);
      setActiveScope(state, next);
      scopeChangedTo = next;
      return { scopeChangedTo };
    }
  }

  const spec = NETWORK_SCOPES[state.activeScope];
  const remaining: ScopePacket[] = [];

  for (const pkt of state.packets) {
    pkt.t += dt * pkt.speed;
    if (pkt.t >= 1) {
      onJunctionHop?.(pkt.transportProtocol, pkt.kind === 'failover');
      // Bounce packet in reverse or recycle along next route for lively educational flow
      const route = spec.routes[pkt.routeIndex];
      const nextDir: 1 | -1 = pkt.direction === 1 ? -1 : 1;
      remaining.push({
        ...pkt,
        id: state.nextPacketId++,
        t: 0,
        direction: nextDir,
        fromDeviceId: nextDir === 1 ? route.from : route.to,
        toDeviceId: nextDir === 1 ? route.to : route.from,
      });
    } else {
      remaining.push(pkt);
    }
  }

  // Keep 6–8 lively concurrent packets on screen for clear visual reading
  state.spawnAccumulator += dt;
  if (remaining.length < 7 && state.spawnAccumulator >= 1.35) {
    state.spawnAccumulator = 0;
    const routeIndex = state.nextPacketId % spec.routes.length;
    const route = spec.routes[routeIndex];
    const spawnIcmp = !remaining.some((p) => p.transportProtocol === 'ICMP');
    remaining.push({
      id: state.nextPacketId++,
      scopeId: state.activeScope,
      routeIndex,
      t: 0,
      speed: 0.36 + (routeIndex % 2) * 0.08,
      direction: 1,
      colorHex: spawnIcmp ? '#e879f9' : route.colorHex,
      kind: spawnIcmp ? 'icmp' : route.kind,
      transportProtocol: spawnIcmp
        ? 'ICMP'
        : classifyPacketProtocol(route.kind, route.protocol),
      protocol: spawnIcmp ? 'ICMPv4 Echo Ping' : route.protocol,
      fromDeviceId: route.from,
      toDeviceId: route.to,
      linkLabel: spawnIcmp ? `Ping Diagnostik · ${route.linkLabel}` : route.linkLabel,
    });
  }

  state.packets = remaining.slice(0, 12);
  return { scopeChangedTo };
}

export function buildScopePacketHeader(packet: ScopePacket): PacketHeaderDetails {
  const spec = NETWORK_SCOPES[packet.scopeId];
  const route = spec.routes[packet.routeIndex] ?? spec.routes[0];
  const fromDev =
    spec.devices.find((d) => d.id === packet.fromDeviceId) ?? spec.devices[0];
  const toDev =
    spec.devices.find((d) => d.id === packet.toDeviceId) ?? spec.devices[1] ?? spec.devices[0];

  const baseTtl =
    packet.scopeId === 'pan'
      ? 1
      : packet.scopeId === 'lan'
        ? 64
        : packet.scopeId === 'can'
          ? 62
          : packet.scopeId === 'man'
            ? 58
            : 52;
  const payloadBytes =
    packet.scopeId === 'pan'
      ? 128
      : packet.scopeId === 'lan'
        ? 1460
        : packet.scopeId === 'can'
          ? 4096
          : packet.scopeId === 'man'
            ? 9000
            : 1440;

  const checksumNum = (0x2f10 + packet.id * 0x151 + packet.routeIndex * 0x3b) & 0xffff;
  const checksum = `0x${checksumNum.toString(16).padStart(4, '0')}`;

  return {
    packetId: packet.id,
    kind: packet.kind,
    label: `${spec.code} · ${packet.linkLabel}`,
    colorHex: packet.colorHex,
    version: packet.scopeId === 'pan' ? 'BLE 5.3 / L2CAP' : 'IPv4',
    sourceIp: fromDev.ipOrAddress.split(' ')[0],
    destinationIp: toDev.ipOrAddress.split(' ')[0],
    sourcePort: 49152 + ((packet.id * 97) % 15000),
    destinationPort:
      packet.scopeId === 'pan'
        ? 0
        : packet.scopeId === 'lan'
          ? 445
          : packet.scopeId === 'can'
            ? 443
            : packet.scopeId === 'man'
              ? 179
              : 443,
    protocol: packet.protocol,
    ttl: Math.max(1, baseTtl - Math.round(packet.t * 2)),
    hopIndex: packet.routeIndex + 1,
    totalHops: spec.routes.length,
    currentSegment: `${fromDev.shortLabel} → ${toDev.shortLabel}`,
    payloadSizeBytes: payloadBytes,
    flags: packet.scopeId === 'pan' ? 'LE-ENC / SYNC' : 'PSH, ACK (DF)',
    checksum,
    payloadSummary: `${spec.title} (${spec.rangeLabel}) · ${route.medium}`,
  };
}

/**
 * Computes a responsive camera distance multiplier so 3D scenes never clip horizontally
 * on portrait mobile (390x844) or tablet (768x1024) screens.
 */
export function computeResponsiveDistanceScale(width: number, height: number): number {
  if (width <= 0 || height <= 0) return 1.0;
  const aspect = width / height;
  if (aspect >= 1.25) return 1.0;
  if (aspect >= 0.9) return 1.15;
  // Portrait tablet / mobile: smoothly pull camera back so full width of diorama/globe stays framed
  return Math.min(1.72, 1.0 + (1.18 - aspect) * 0.85);
}

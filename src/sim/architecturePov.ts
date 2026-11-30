import type { NodeId, RouteSegmentId, Vec3Tuple } from './networkData';
import type { PacketKind } from './networkEngine';

export interface ArchPovCameraPose {
  position: Vec3Tuple;
  target: Vec3Tuple;
}

export interface ArchPovStep {
  index: number;
  code: string;
  title: string;
  componentLabel: string;
  focusNodeId: NodeId;
  failoverFocusNodeId?: NodeId;
  osiLayer: string;
  protocol: string;
  durationSec: number;
  packetKind: PacketKind;
  segments: RouteSegmentId[];
  failoverSegments?: RouteSegmentId[];
  description: string;
  camera: ArchPovCameraPose;
  failoverCamera?: ArchPovCameraPose;
}

/**
 * 9-stage End-User Point-of-View walkthrough of how the Internet works,
 * guiding the 3D camera step-by-step onto each networking hardware component.
 */
export const ARCH_POV_STEPS: readonly ArchPovStep[] = [
  {
    index: 0,
    code: '01',
    title: 'Browser End-User',
    componentLabel: 'Perangkat Pengguna',
    focusNodeId: 'end-user-device',
    osiLayer: 'Layer 7 · Application',
    protocol: 'HTTPS / TLS 1.3',
    durationSec: 4.2,
    packetKind: 'dns',
    segments: ['device-to-ap'],
    description:
      'Pengguna mengetik URL example.com di browser laptop. Sistem operasi membuat permintaan DNS dan enkapsulasi frame Wi-Fi.',
    camera: {
      position: [-26.2, 6.2, 8.8],
      target: [-23.8, 1.8, 1.4],
    },
  },
  {
    index: 1,
    code: '02',
    title: 'Sinyal Wi-Fi ke Access Point',
    componentLabel: 'Access Point (Wi-Fi 6E)',
    focusNodeId: 'access-point',
    osiLayer: 'Layer 1–2 · Wireless MAC',
    protocol: 'IEEE 802.11ax (Wi-Fi 6E)',
    durationSec: 4.0,
    packetKind: 'dns',
    segments: ['device-to-ap', 'ap-to-switch'],
    description:
      'Access Point menangkap gelombang radio OFDMA dari laptop dan menjembatani frame nirkabel ke kabel Ethernet LAN.',
    camera: {
      position: [-23.4, 7.2, 6.8],
      target: [-21.4, 2.7, -0.3],
    },
  },
  {
    index: 2,
    code: '03',
    title: 'Switching Frame di Switch / Hub',
    componentLabel: 'Switch / Hub (Gigabit L2)',
    focusNodeId: 'network-switch',
    osiLayer: 'Layer 2 · Data Link',
    protocol: 'Ethernet 802.3 · MAC Table',
    durationSec: 4.0,
    packetKind: 'http',
    segments: ['ap-to-switch', 'switch-to-router'],
    description:
      'Switch membaca alamat MAC tujuan pada tabel CAM dan meneruskan frame Ethernet dengan latensi mikrodetik menuju port uplink Router.',
    camera: {
      position: [-20.8, 5.8, 8.6],
      target: [-19.6, 1.5, 2.1],
    },
  },
  {
    index: 3,
    code: '04',
    title: 'NAT & Routing di Edge Router',
    componentLabel: 'Edge Router (NAT/DHCP)',
    focusNodeId: 'wifi-router',
    osiLayer: 'Layer 3 · Network',
    protocol: 'IPv4/IPv6 · NAT · DHCP',
    durationSec: 4.2,
    packetKind: 'http',
    segments: ['switch-to-router', 'router-to-modem'],
    description:
      'Router memeriksa tabel routing, menerjemahkan IP privat 192.168.1.42 ke IP publik (NAT), lalu meneruskan paket keluar menuju Modem.',
    camera: {
      position: [-17.4, 5.8, 8.8],
      target: [-16.4, 1.5, 2.2],
    },
  },
  {
    index: 4,
    code: '05',
    title: 'Modulasi Optik di Modem / ONT',
    componentLabel: 'Modem / ONT Fiber',
    focusNodeId: 'modem-ont',
    osiLayer: 'Layer 1 · Physical',
    protocol: 'GPON / Optical Laser',
    durationSec: 4.2,
    packetKind: 'http',
    segments: ['router-to-modem', 'modem-to-isp'],
    description:
      'Modem/ONT memodulasi sinyal listrik Ethernet menjadi pulsa cahaya laser fiber optik agar dapat melaju melalui jaringan akses ISP.',
    camera: {
      position: [-14.2, 5.7, 9.0],
      target: [-13.6, 1.5, 2.3],
    },
  },
  {
    index: 5,
    code: '06',
    title: 'ISP Lokal & Resolusi DNS',
    componentLabel: 'ISP Lokal & DNS Resolver',
    focusNodeId: 'dns-resolver',
    osiLayer: 'Layer 7 · Naming Service',
    protocol: 'DNS UDP/53 · DoH',
    durationSec: 4.6,
    packetKind: 'dns',
    segments: ['modem-to-isp', 'isp-to-dns', 'dns-to-isp'],
    description:
      'ISP mengarahkan query ke Recursive DNS Resolver yang menerjemahkan nama domain example.com menjadi alamat IP 93.184.216.34.',
    camera: {
      position: [-14.2, 10.6, 1.2],
      target: [-9.8, 2.8, -8.5],
    },
  },
  {
    index: 6,
    code: '07',
    title: 'BGP Peering di Core Backbone IXP',
    componentLabel: 'Core Backbone & IXP',
    focusNodeId: 'ixp-backbone',
    osiLayer: 'Layer 3 · Inter-AS Routing',
    protocol: 'BGP-4 · MPLS 400GbE',
    durationSec: 4.4,
    packetKind: 'http',
    segments: ['isp-to-ixp'],
    description:
      'Router inti di Internet Exchange Point memilih rute BGP tercepat antar-negara menuju gerbang kabel fiber bawah laut internasional.',
    camera: {
      position: [-2.4, 11.2, 12.8],
      target: [-2.0, 2.3, 0.0],
    },
  },
  {
    index: 7,
    code: '08',
    title: 'Transmisi Kabel Bawah Laut',
    componentLabel: 'Kabel Fiber Bawah Laut',
    focusNodeId: 'subsea-primary',
    failoverFocusNodeId: 'leo-satellite',
    osiLayer: 'Layer 1 · Subsea Optical',
    protocol: 'DWDM Optical · BGP FRR',
    durationSec: 4.8,
    packetKind: 'http',
    segments: ['ixp-to-dc-primary'],
    failoverSegments: ['ixp-to-leo', 'leo-to-dc'],
    description:
      'Pulsa cahaya DWDM melintasi samudra melalui kabel fiber bawah laut (atau otomatis berpindah ke Satelit LEO saat jalur utama putus).',
    camera: {
      position: [7.6, 10.2, 15.2],
      target: [7.6, 1.0, 1.8],
    },
    failoverCamera: {
      position: [4.2, 15.8, 15.4],
      target: [7.5, 10.2, -1.8],
    },
  },
  {
    index: 8,
    code: '09',
    title: 'Hyperscale Data Center & Respons',
    componentLabel: 'Hyperscale Data Center',
    focusNodeId: 'data-center',
    osiLayer: 'Layer 7 · Origin Server',
    protocol: 'HTTP/3 200 OK · TLS 1.3',
    durationSec: 5.0,
    packetKind: 'response',
    segments: [
      'dc-to-ixp-primary',
      'ixp-to-isp',
      'isp-to-modem',
      'modem-to-router',
      'router-to-switch',
      'switch-to-ap',
      'ap-to-device',
    ],
    failoverSegments: [
      'dc-to-leo',
      'leo-to-ixp',
      'ixp-to-isp',
      'isp-to-modem',
      'modem-to-router',
      'router-to-switch',
      'switch-to-ap',
      'ap-to-device',
    ],
    description:
      'Server cloud memproses permintaan, menghasilkan respons HTTP/3 200 OK, dan mengirim data halaman web kembali hingga tampil di layar End-User.',
    camera: {
      position: [25.0, 10.8, 13.8],
      target: [19.5, 2.6, 0.0],
    },
  },
];

export function getArchPovStep(stepIndex: number): ArchPovStep {
  const safeIdx = ((stepIndex % ARCH_POV_STEPS.length) + ARCH_POV_STEPS.length) % ARCH_POV_STEPS.length;
  return ARCH_POV_STEPS[safeIdx];
}

export function getArchPovStepCamera(stepIndex: number, isCableCut: boolean): ArchPovCameraPose {
  const step = getArchPovStep(stepIndex);
  if (isCableCut && step.failoverCamera) {
    return step.failoverCamera;
  }
  return step.camera;
}

export function getArchPovStepFocusNode(stepIndex: number, isCableCut: boolean): NodeId {
  const step = getArchPovStep(stepIndex);
  if (isCableCut && step.failoverFocusNodeId) {
    return step.failoverFocusNodeId;
  }
  return step.focusNodeId;
}

export function getArchPovStepSegments(stepIndex: number, isCableCut: boolean): RouteSegmentId[] {
  const step = getArchPovStep(stepIndex);
  if (isCableCut && step.failoverSegments) {
    return step.failoverSegments;
  }
  return step.segments;
}

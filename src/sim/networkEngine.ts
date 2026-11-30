import type { RouteSegmentId, ScenarioId } from './networkData';
import { classifyPacketProtocol, type TransportProtocol } from './protocolFilter';

export type PacketKind = 'dns' | 'http' | 'response' | 'failover' | 'icmp';

export type LogLevel = 'dns' | 'http' | 'response' | 'alert' | 'reroute' | 'system';

export interface LogEntry {
  id: number;
  timestamp: string;
  level: LogLevel;
  message: string;
}

export interface SimPacket {
  id: number;
  kind: PacketKind;
  transportProtocol: TransportProtocol;
  colorHex: string;
  segments: RouteSegmentId[];
  segmentIndex: number;
  /** 0..1 progress along current segment */
  t: number;
  /** base speed in segments/sec */
  speed: number;
  /** optional hook fired when reaching specific segment or end */
  tag?: string;
}

export type NormalPhase =
  | 'dns_query_out'
  | 'dns_query_return'
  | 'http_request'
  | 'response_data';

export interface SimulationState {
  scenario: ScenarioId;
  isPlaying: boolean;
  speed: number;
  simTime: number;
  isPrimaryCableCut: boolean;
  leoBeamActive: boolean;
  backupCableActive: boolean;
  normalPhase: NormalPhase;
  phaseLabel: string;
  packets: SimPacket[];
  logs: LogEntry[];
  nextPacketId: number;
  nextLogId: number;
  spawnAccumulator: number;
  failoverUseLeoNext: boolean;
  idleCounter: number;
}

export const PACKET_COLORS: Record<PacketKind, string> = {
  dns: '#facc15',
  http: '#22d3ee',
  response: '#34d399',
  failover: '#fb923c',
  icmp: '#e879f9',
};

const MAX_LOGS = 40;
const MAX_PACKETS = 18;

export function formatSimTimestamp(simTimeSeconds: number): string {
  const totalSec = Math.floor(simTimeSeconds);
  const baseMin = 10 + Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${String(baseMin).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export function appendSimLog(
  state: SimulationState,
  level: LogLevel,
  message: string
): void {
  const entry: LogEntry = {
    id: state.nextLogId++,
    timestamp: formatSimTimestamp(state.simTime),
    level,
    message,
  };
  state.logs = [...state.logs.slice(-(MAX_LOGS - 1)), entry];
}

function appendLog(
  state: SimulationState,
  level: LogLevel,
  message: string
): void {
  appendSimLog(state, level, message);
}

export function spawnCustomPacket(
  state: SimulationState,
  kind: PacketKind,
  segments: RouteSegmentId[],
  speed: number,
  tag?: string
): void {
  if (state.packets.length >= MAX_PACKETS) {
    state.packets.shift();
  }
  state.packets.push({
    id: state.nextPacketId++,
    kind,
    transportProtocol: classifyPacketProtocol(kind, undefined, tag),
    colorHex: PACKET_COLORS[kind],
    segments,
    segmentIndex: 0,
    t: 0,
    speed,
    tag,
  });
}

function spawnPacket(
  state: SimulationState,
  kind: PacketKind,
  segments: RouteSegmentId[],
  speed: number,
  tag?: string
): void {
  spawnCustomPacket(state, kind, segments, speed, tag);
}

export function createInitialSimulationState(): SimulationState {
  const state: SimulationState = {
    scenario: 'idle',
    isPlaying: true,
    speed: 1.0,
    simTime: 0,
    isPrimaryCableCut: false,
    leoBeamActive: false,
    backupCableActive: false,
    normalPhase: 'dns_query_out',
    phaseLabel: 'Trafik Global Aktif',
    packets: [],
    logs: [],
    nextPacketId: 1,
    nextLogId: 1,
    spawnAccumulator: 0,
    failoverUseLeoNext: true,
    idleCounter: 0,
  };

  appendLog(
    state,
    'system',
    'Simulator aktif — mode Trafik Global berjalan secara real-time.'
  );
  // Seed initial TCP, UDP, and ICMP packets so the viewport looks alive on frame 1
  spawnIdleBurst(state, 0);
  spawnIdleBurst(state, 1);
  spawnIdleBurst(state, 2);
  spawnIdleBurst(state, 3);
  if (state.packets[0]) state.packets[0].t = 0.35;
  if (state.packets[1]) state.packets[1].t = 0.6;
  if (state.packets[2]) state.packets[2].t = 0.2;
  if (state.packets[3]) state.packets[3].t = 0.48;

  return state;
}

const LOCAL_OUT_SEGMENTS: RouteSegmentId[] = [
  'device-to-ap',
  'ap-to-switch',
  'switch-to-router',
  'router-to-modem',
  'modem-to-isp',
];

const LOCAL_BACK_SEGMENTS: RouteSegmentId[] = [
  'isp-to-modem',
  'modem-to-router',
  'router-to-switch',
  'switch-to-ap',
  'ap-to-device',
];

function spawnNormalDnsQuery(state: SimulationState): void {
  state.normalPhase = 'dns_query_out';
  state.phaseLabel = 'Fase 1: DNS Query (AP -> Switch -> Router -> Modem -> DNS)';
  appendLog(state, 'dns', 'DNS Query: Laptop -> AP -> Switch -> Router -> Modem -> Recursive DNS');
  spawnPacket(
    state,
    'dns',
    [...LOCAL_OUT_SEGMENTS, 'isp-to-dns'],
    1.55,
    'normal_dns_out'
  );
}

function spawnFailoverPacket(state: SimulationState): void {
  const useLeo = state.failoverUseLeoNext;
  state.failoverUseLeoNext = !state.failoverUseLeoNext;

  if (useLeo) {
    state.leoBeamActive = true;
    state.phaseLabel = 'Failover: BGP Reroute via Satelit LEO';
    appendLog(
      state,
      'reroute',
      'BGP Reroute via Satelit LEO (Ka-Band Uplink -> Data Center)'
    );
    spawnPacket(
      state,
      'failover',
      [...LOCAL_OUT_SEGMENTS, 'isp-to-ixp', 'ixp-to-leo', 'leo-to-dc'],
      1.22,
      'failover_leo_out'
    );
  } else {
    state.backupCableActive = true;
    state.phaseLabel = 'Failover: BGP Reroute via Kabel Cadangan';
    appendLog(
      state,
      'reroute',
      'BGP Reroute via Kabel Fiber Bawah Laut Cadangan (Northern Path)'
    );
    spawnPacket(
      state,
      'failover',
      [...LOCAL_OUT_SEGMENTS, 'isp-to-ixp', 'ixp-to-dc-backup'],
      1.22,
      'failover_backup_out'
    );
  }
}

function spawnIdleBurst(state: SimulationState, index: number): void {
  const mod = index % 6;
  if (mod === 0) {
    spawnPacket(
      state,
      'http',
      [...LOCAL_OUT_SEGMENTS, 'isp-to-ixp', 'ixp-to-dc-primary'],
      1.12
    );
    appendLog(state, 'http', 'HTTPS Stream: Client -> AP/Switch/Router/Modem -> IXP -> Cloud');
  } else if (mod === 1) {
    spawnPacket(
      state,
      'response',
      ['dc-to-ixp-primary', 'ixp-to-isp', ...LOCAL_BACK_SEGMENTS],
      1.18
    );
  } else if (mod === 2) {
    spawnPacket(
      state,
      'dns',
      ['device-to-5g', '5g-to-isp', 'isp-to-dns'],
      0.82,
      'idle_dns_out'
    );
    appendLog(state, 'dns', '5G Mobile DNS Lookup: api.cloud-global.net');
  } else if (mod === 3) {
    spawnPacket(
      state,
      'icmp',
      [...LOCAL_OUT_SEGMENTS, 'isp-to-ixp', 'ixp-to-dc-primary'],
      1.24,
      'idle_icmp_out'
    );
    appendLog(state, 'system', 'ICMP Echo Request: ping 93.184.216.34 (TTL=64)');
  } else if (mod === 4) {
    spawnPacket(
      state,
      'http',
      ['device-to-5g', '5g-to-isp', 'isp-to-ixp', 'ixp-to-dc-backup'],
      0.66
    );
  } else {
    spawnPacket(
      state,
      'response',
      ['dc-to-leo', 'leo-to-ixp', 'ixp-to-isp', 'isp-to-5g', '5g-to-device'],
      0.68
    );
    appendLog(state, 'response', 'Satellite Telemetry Sync: Cloud -> LEO -> 5G');
  }
}

export function setSimulationScenario(
  state: SimulationState,
  scenario: ScenarioId
): SimulationState {
  state.scenario = scenario;
  state.packets = [];
  state.spawnAccumulator = 0;

  if (scenario === 'normal') {
    state.isPrimaryCableCut = false;
    state.leoBeamActive = false;
    state.backupCableActive = false;
    appendLog(
      state,
      'system',
      'Skenario dimulai: Buka Website (Alur Normal 3 Fase).'
    );
    spawnNormalDnsQuery(state);
  } else if (scenario === 'failover') {
    state.isPrimaryCableCut = true;
    state.leoBeamActive = true;
    state.backupCableActive = true;
    state.failoverUseLeoNext = true;
    state.phaseLabel = 'Kabel Utama Putus — BGP Failover Aktif';
    appendLog(
      state,
      'alert',
      'ALARM: Kabel Bawah Laut Utama terputus! Mengaktifkan BGP Fast Reroute...'
    );
    spawnFailoverPacket(state);
  } else {
    state.isPrimaryCableCut = false;
    state.leoBeamActive = false;
    state.backupCableActive = false;
    state.phaseLabel = 'Trafik Global Aktif';
    appendLog(state, 'system', 'Mode Trafik Global (Idle): aliran multi-rute aktif.');
    spawnIdleBurst(state, state.idleCounter++);
    spawnIdleBurst(state, state.idleCounter++);
  }

  return state;
}

function handlePacketCompleted(state: SimulationState, packet: SimPacket): void {
  if (state.scenario === 'normal') {
    if (packet.tag === 'normal_dns_out') {
      state.normalPhase = 'dns_query_return';
      state.phaseLabel = 'Fase 1: DNS Response (IP 93.184.216.34)';
      appendLog(
        state,
        'dns',
        'DNS Resolved: example.com -> 93.184.216.34 (mengirim balik ke perangkat)'
      );
      spawnPacket(
        state,
        'dns',
        ['dns-to-isp', ...LOCAL_BACK_SEGMENTS],
        1.65,
        'normal_dns_return'
      );
    } else if (packet.tag === 'normal_dns_return') {
      state.normalPhase = 'http_request';
      state.phaseLabel = 'Fase 2: HTTP/HTTPS Request ke Data Center';
      appendLog(
        state,
        'http',
        'HTTPS GET /index.html -> AP/Switch/Router/Modem -> IXP -> Kabel Laut -> Data Center'
      );
      spawnPacket(
        state,
        'http',
        [...LOCAL_OUT_SEGMENTS, 'isp-to-ixp', 'ixp-to-dc-primary'],
        1.42,
        'normal_http_out'
      );
    } else if (packet.tag === 'normal_http_out') {
      state.normalPhase = 'response_data';
      state.phaseLabel = 'Fase 3: Response Data (200 OK) ke Pengguna';
      appendLog(
        state,
        'response',
        'HTTP/3 200 OK: Data Center mengirim paket halaman web kembali ke perangkat'
      );
      spawnPacket(
        state,
        'response',
        ['dc-to-ixp-primary', 'ixp-to-isp', ...LOCAL_BACK_SEGMENTS],
        1.5,
        'normal_response_back'
      );
    } else if (packet.tag === 'normal_response_back') {
      appendLog(
        state,
        'response',
        'Halaman example.com selesai dirender (RTT ~58 ms). Mengulang siklus...'
      );
      spawnNormalDnsQuery(state);
    }
    return;
  }

  if (state.scenario === 'failover') {
    if (packet.tag === 'failover_leo_out') {
      appendLog(
        state,
        'response',
        'Data Center merespons via Satelit LEO -> IXP -> Modem/Router/Switch/AP (RTT ~74 ms)'
      );
      spawnPacket(
        state,
        'response',
        ['dc-to-leo', 'leo-to-ixp', 'ixp-to-isp', ...LOCAL_BACK_SEGMENTS],
        1.32
      );
    } else if (packet.tag === 'failover_backup_out') {
      appendLog(
        state,
        'response',
        'Data Center merespons via Kabel Cadangan -> IXP -> Modem/Router/Switch/AP (RTT ~82 ms)'
      );
      spawnPacket(
        state,
        'response',
        ['dc-to-ixp-backup', 'ixp-to-isp', ...LOCAL_BACK_SEGMENTS],
        1.32
      );
    }
    return;
  }

  if (state.scenario === 'idle' && packet.tag === 'idle_dns_out') {
    spawnPacket(state, 'dns', ['dns-to-isp', 'isp-to-5g', '5g-to-device'], 0.85);
  } else if (state.scenario === 'idle' && packet.tag === 'idle_icmp_out') {
    spawnPacket(
      state,
      'icmp',
      ['dc-to-ixp-primary', 'ixp-to-isp', ...LOCAL_BACK_SEGMENTS],
      1.3,
      'idle_icmp_reply'
    );
  }
}

export function stepSimulation(
  state: SimulationState,
  deltaSeconds: number,
  onJunctionHop?: (protocol: TransportProtocol, isFailover: boolean) => void
): void {
  if (!state.isPlaying || deltaSeconds <= 0) return;

  const clampedDt = Math.min(deltaSeconds, 0.1) * state.speed;
  state.simTime += clampedDt;

  const completed: SimPacket[] = [];
  const remaining: SimPacket[] = [];

  for (const pkt of state.packets) {
    pkt.t += pkt.speed * clampedDt;
    while (pkt.t >= 1 && pkt.segmentIndex < pkt.segments.length - 1) {
      pkt.t -= 1;
      pkt.segmentIndex += 1;
      onJunctionHop?.(pkt.transportProtocol, pkt.kind === 'failover');
    }
    if (pkt.t >= 1 && pkt.segmentIndex >= pkt.segments.length - 1) {
      onJunctionHop?.(pkt.transportProtocol, pkt.kind === 'failover');
      completed.push(pkt);
    } else {
      remaining.push(pkt);
    }
  }

  state.packets = remaining;

  for (const pkt of completed) {
    handlePacketCompleted(state, pkt);
  }

  // Periodic spawners for failover and idle modes
  if (state.scenario === 'failover') {
    state.spawnAccumulator += clampedDt;
    if (state.spawnAccumulator >= 2.2) {
      state.spawnAccumulator = 0;
      spawnFailoverPacket(state);
    }
  } else if (state.scenario === 'idle') {
    state.spawnAccumulator += clampedDt;
    if (state.spawnAccumulator >= 1.35) {
      state.spawnAccumulator = 0;
      spawnIdleBurst(state, state.idleCounter++);
    }
  } else if (state.scenario === 'normal' && state.packets.length === 0) {
    // Safety recovery if ever emptied
    spawnNormalDnsQuery(state);
  }

  // Track dynamic beam activity in idle mode
  if (state.scenario === 'idle') {
    state.leoBeamActive = state.packets.some(
      (p) =>
        p.segments[p.segmentIndex] === 'ixp-to-leo' ||
        p.segments[p.segmentIndex] === 'leo-to-dc' ||
        p.segments[p.segmentIndex] === 'dc-to-leo' ||
        p.segments[p.segmentIndex] === 'leo-to-ixp'
    );
    state.backupCableActive = state.packets.some(
      (p) =>
        p.segments[p.segmentIndex] === 'ixp-to-dc-backup' ||
        p.segments[p.segmentIndex] === 'dc-to-ixp-backup'
    );
  }
}

export interface ProjectedLabel2D {
  x: number;
  y: number;
  visible: boolean;
}

/**
 * Pure NDC (-1..1) to viewport pixel conversion used by 3D-to-2D labels.
 */
export function ndcToScreen(
  ndcX: number,
  ndcY: number,
  ndcZ: number,
  viewportWidth: number,
  viewportHeight: number
): ProjectedLabel2D {
  const inFront = ndcZ >= -1 && ndcZ <= 1;
  const x = (ndcX * 0.5 + 0.5) * viewportWidth;
  const y = (-ndcY * 0.5 + 0.5) * viewportHeight;
  const withinBounds =
    inFront &&
    x >= -60 &&
    x <= viewportWidth + 60 &&
    y >= -40 &&
    y <= viewportHeight + 40;
  return { x, y, visible: withinBounds };
}

export interface PacketHeaderDetails {
  packetId: number;
  kind: PacketKind;
  colorHex: string;
  label: string;
  version: string;
  sourceIp: string;
  destinationIp: string;
  protocol: string;
  sourcePort: number;
  destinationPort: number;
  ttl: number;
  hopIndex: number;
  totalHops: number;
  currentSegment: RouteSegmentId | string;
  payloadSizeBytes: number;
  flags: string;
  checksum: string;
  payloadSummary: string;
}

const SEGMENT_LABELS: Record<string, string> = {
  'device-to-ap': 'Perangkat -> Access Point (Wi-Fi 6E)',
  'ap-to-device': 'Access Point -> Perangkat (Wi-Fi 6E)',
  'ap-to-switch': 'Access Point -> Switch / Hub (LAN)',
  'switch-to-ap': 'Switch / Hub -> Access Point (LAN)',
  'switch-to-router': 'Switch / Hub -> Edge Router (Uplink)',
  'router-to-switch': 'Edge Router -> Switch / Hub (LAN)',
  'router-to-modem': 'Edge Router -> Modem / ONT (WAN)',
  'modem-to-router': 'Modem / ONT -> Edge Router (WAN)',
  'modem-to-isp': 'Modem / ONT -> ISP Lokal (Fiber GPON)',
  'isp-to-modem': 'ISP Lokal -> Modem / ONT (Fiber GPON)',
  'device-to-router': 'Perangkat -> Edge Router',
  'router-to-device': 'Edge Router -> Perangkat',
  'router-to-isp': 'Edge Router -> ISP Lokal',
  'isp-to-router': 'ISP Lokal -> Edge Router',
  'device-to-5g': 'Smartphone -> Menara 5G',
  '5g-to-device': 'Menara 5G -> Smartphone',
  '5g-to-isp': 'Menara 5G -> ISP Lokal',
  'isp-to-5g': 'ISP Lokal -> Menara 5G',
  'isp-to-dns': 'ISP Lokal -> DNS Resolver',
  'dns-to-isp': 'DNS Resolver -> ISP Lokal',
  'isp-to-ixp': 'ISP Lokal -> Core Backbone IXP',
  'ixp-to-isp': 'Core Backbone IXP -> ISP Lokal',
  'ixp-to-dc-primary': 'IXP -> Kabel Bawah Laut Utama -> Data Center',
  'dc-to-ixp-primary': 'Data Center -> Kabel Bawah Laut Utama -> IXP',
  'ixp-to-dc-backup': 'IXP -> Kabel Cadangan -> Data Center',
  'dc-to-ixp-backup': 'Data Center -> Kabel Cadangan -> IXP',
  'ixp-to-leo': 'IXP -> Uplink Satelit LEO',
  'leo-to-ixp': 'Satelit LEO -> Downlink IXP',
  'leo-to-dc': 'Satelit LEO -> Downlink Data Center',
  'dc-to-leo': 'Data Center -> Uplink Satelit LEO',
};

export function getSegmentDisplayLabel(segment: RouteSegmentId | string): string {
  return SEGMENT_LABELS[segment] ?? segment;
}

export function buildPacketHeader(packet: SimPacket): PacketHeaderDetails {
  const seg = packet.segments[packet.segmentIndex] ?? packet.segments[0];
  const ephemeralPort = 49152 + ((packet.id * 7919) % 14000);
  const checksumNum = (0x1a2b + packet.id * 0x137 + packet.segmentIndex * 0x51) & 0xffff;
  const checksum = `0x${checksumNum.toString(16).padStart(4, '0')}`;

  if (packet.kind === 'icmp') {
    const isReply = packet.tag === 'idle_icmp_reply' || packet.segments[0] === 'dc-to-ixp-primary';
    return {
      packetId: packet.id,
      kind: packet.kind,
      colorHex: packet.colorHex,
      label: isReply ? 'ICMP Echo Reply (Pong)' : 'ICMP Echo Request (Ping)',
      version: 'IPv4',
      sourceIp: isReply ? '93.184.216.34' : '192.168.1.42',
      destinationIp: isReply ? '192.168.1.42' : '93.184.216.34',
      protocol: isReply ? 'ICMPv4 (Echo Reply)' : 'ICMPv4 (Echo Request)',
      sourcePort: 0,
      destinationPort: 0,
      ttl: Math.max(1, (isReply ? 56 : 64) - packet.segmentIndex),
      hopIndex: packet.segmentIndex + 1,
      totalHops: packet.segments.length,
      currentSegment: seg,
      payloadSizeBytes: 64,
      flags: isReply ? 'Type=0, Code=0 (Echo Reply)' : 'Type=8, Code=0 (Echo Request)',
      checksum,
      payloadSummary: isReply
        ? '64 bytes from 93.184.216.34: icmp_seq=1 rtt=58.2 ms'
        : 'PING 93.184.216.34 (example.com): 56 data bytes',
    };
  }

  if (packet.kind === 'dns') {
    const isReturn =
      packet.segments[0] === 'dns-to-isp' || packet.tag === 'normal_dns_return';
    return {
      packetId: packet.id,
      kind: packet.kind,
      colorHex: packet.colorHex,
      label: isReturn ? 'DNS Response Packet' : 'DNS Query Packet',
      version: 'IPv4',
      sourceIp: isReturn ? '1.1.1.1' : '192.168.1.42',
      destinationIp: isReturn ? '192.168.1.42' : '1.1.1.1',
      protocol: 'UDP / DNS',
      sourcePort: isReturn ? 53 : ephemeralPort,
      destinationPort: isReturn ? ephemeralPort : 53,
      ttl: Math.max(1, 64 - packet.segmentIndex),
      hopIndex: packet.segmentIndex + 1,
      totalHops: packet.segments.length,
      currentSegment: seg,
      payloadSizeBytes: isReturn ? 128 : 74,
      flags: isReturn ? 'QR=1, RD=1, RA=1 (NOERROR)' : 'QR=0, RD=1 (STANDARD QUERY)',
      checksum,
      payloadSummary: isReturn
        ? 'A example.com -> 93.184.216.34 (TTL 300s)'
        : 'QUERY A example.com IN',
    };
  }

  if (packet.kind === 'response') {
    return {
      packetId: packet.id,
      kind: packet.kind,
      colorHex: packet.colorHex,
      label: 'HTTPS Server Response',
      version: 'IPv4',
      sourceIp: '93.184.216.34',
      destinationIp: '192.168.1.42',
      protocol: 'TCP / HTTPS (TLS 1.3)',
      sourcePort: 443,
      destinationPort: ephemeralPort,
      ttl: Math.max(1, 56 - packet.segmentIndex),
      hopIndex: packet.segmentIndex + 1,
      totalHops: packet.segments.length,
      currentSegment: seg,
      payloadSizeBytes: 1460,
      flags: 'PSH, ACK',
      checksum,
      payloadSummary: 'HTTP/3 200 OK (text/html; charset=utf-8)',
    };
  }

  if (packet.kind === 'failover') {
    const viaLeo = packet.segments.includes('ixp-to-leo');
    return {
      packetId: packet.id,
      kind: packet.kind,
      colorHex: packet.colorHex,
      label: viaLeo ? 'BGP Failover (LEO Satellite)' : 'BGP Failover (Backup Cable)',
      version: 'IPv4',
      sourceIp: '192.168.1.42',
      destinationIp: '93.184.216.34',
      protocol: 'TCP / HTTPS (BGP Fast Reroute)',
      sourcePort: ephemeralPort,
      destinationPort: 443,
      ttl: Math.max(1, 60 - packet.segmentIndex),
      hopIndex: packet.segmentIndex + 1,
      totalHops: packet.segments.length,
      currentSegment: seg,
      payloadSizeBytes: 1380,
      flags: 'SYN, ACK, FRR-ACTIVE',
      checksum,
      payloadSummary: viaLeo
        ? 'Rerouted via LEO Ka-Band Uplink (AS64512 -> AS15133)'
        : 'Rerouted via Redundant Northern Subsea Fiber',
    };
  }

  // Default: HTTP/HTTPS Request
  return {
    packetId: packet.id,
    kind: packet.kind,
    colorHex: packet.colorHex,
    label: 'HTTPS Request Packet',
    version: 'IPv4',
    sourceIp: '192.168.1.42',
    destinationIp: '93.184.216.34',
    protocol: 'TCP / HTTPS (TLS 1.3)',
    sourcePort: ephemeralPort,
    destinationPort: 443,
    ttl: Math.max(1, 64 - packet.segmentIndex),
    hopIndex: packet.segmentIndex + 1,
    totalHops: packet.segments.length,
    currentSegment: seg,
    payloadSizeBytes: 512,
    flags: 'PSH, ACK',
    checksum,
    payloadSummary: 'GET /index.html Host: example.com',
  };
}

export function formatPacketHeaderBlock(header: PacketHeaderDetails): string {
  return [
    `PACKET_ID      : #${String(header.packetId).padStart(4, '0')} (${header.label})`,
    `IP_VERSION     : ${header.version}`,
    `SOURCE_IP      : ${header.sourceIp}:${header.sourcePort}`,
    `DESTINATION_IP : ${header.destinationIp}:${header.destinationPort}`,
    `PROTOCOL       : ${header.protocol}`,
    `TTL            : ${header.ttl} (Hop ${header.hopIndex}/${header.totalHops})`,
    `FLAGS          : ${header.flags}`,
    `PAYLOAD_LEN    : ${header.payloadSizeBytes} bytes`,
    `CHECKSUM       : ${header.checksum}`,
    `ACTIVE_LINK    : ${getSegmentDisplayLabel(header.currentSegment)}`,
    `PAYLOAD        : ${header.payloadSummary}`,
  ].join('\n');
}


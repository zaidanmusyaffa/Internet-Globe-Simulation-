import type { ScenarioId } from './networkData';
import {
  formatSimTimestamp,
  PACKET_COLORS,
  type LogEntry,
  type LogLevel,
  type NormalPhase,
  type PacketHeaderDetails,
  type PacketKind,
} from './networkEngine';
import { GLOBE_HUBS, type GlobeRouteId } from './globeData';
import {
  computeJourneyAccumulatedLatency,
  getJourneySegmentsForStep,
  GLOBE_JOURNEYS,
  type GlobeJourneyId,
  type GlobeJourneyLiveStatus,
} from './globeJourneys';
import { classifyPacketProtocol, type TransportProtocol } from './protocolFilter';

export interface GlobePacket {
  id: number;
  kind: PacketKind;
  transportProtocol: TransportProtocol;
  colorHex: string;
  segments: GlobeRouteId[];
  segmentIndex: number;
  t: number;
  speed: number;
  tag?: string;
}

export interface GlobeSimulationState {
  scenario: ScenarioId;
  isPlaying: boolean;
  speed: number;
  simTime: number;
  isPrimaryCableCut: boolean;
  leoBeamActive: boolean;
  backupCableActive: boolean;
  normalPhase: NormalPhase;
  phaseLabel: string;
  packets: GlobePacket[];
  logs: LogEntry[];
  nextPacketId: number;
  nextLogId: number;
  spawnAccumulator: number;
  failoverUseLeoNext: boolean;
  idleCounter: number;
  activeJourney: GlobeJourneyId | null;
  journeyStepIndex: number;
  journeyStepProgress: number;
  journeyCompletedCycles: number;
}

const MAX_LOGS = 40;
const MAX_PACKETS = 18;

const GLOBE_SEGMENT_LABELS: Record<GlobeRouteId, string> = {
  'jkt-to-sgp': 'Jakarta (ID) -> Singapura (SGIX)',
  'sgp-to-jkt': 'Singapura (SGIX) -> Jakarta (ID)',
  'sgp-to-tyo': 'Singapura -> Tokyo (DNS & Pacific)',
  'tyo-to-sgp': 'Tokyo -> Singapura (SGIX)',
  'tyo-to-sjc': 'Tokyo -> San Jose (FASTER Trans-Pacific)',
  'sjc-to-tyo': 'San Jose -> Tokyo (FASTER Trans-Pacific)',
  'sjc-to-iad': 'San Jose -> Ashburn (US-East Data Center)',
  'iad-to-sjc': 'Ashburn -> San Jose (US Backbone)',
  'sgp-to-fra': 'Singapura -> Frankfurt (SEA-ME-WE 6)',
  'fra-to-sgp': 'Frankfurt -> Singapura (SEA-ME-WE 6)',
  'fra-to-lon': 'Frankfurt (DE-CIX) -> London (LINX)',
  'lon-to-fra': 'London (LINX) -> Frankfurt (DE-CIX)',
  'lon-to-iad': 'London -> Ashburn (MAREA Transatlantic)',
  'iad-to-lon': 'Ashburn -> London (MAREA Transatlantic)',
  'sgp-to-syd': 'Singapura -> Sydney (Indigo Subsea)',
  'syd-to-sgp': 'Sydney -> Singapura (Indigo Subsea)',
  'iad-to-gru': 'Ashburn -> São Paulo (Monet Subsea)',
  'gru-to-iad': 'São Paulo -> Ashburn (Monet Subsea)',
  'sgp-to-leo': 'Singapura -> Uplink Satelit LEO',
  'leo-to-sgp': 'Satelit LEO -> Downlink Singapura',
  'leo-to-iad': 'Satelit LEO -> Downlink Ashburn (US-East)',
  'iad-to-leo': 'Ashburn -> Uplink Satelit LEO',
};

function appendLog(state: GlobeSimulationState, level: LogLevel, message: string): void {
  const entry: LogEntry = {
    id: state.nextLogId++,
    timestamp: formatSimTimestamp(state.simTime),
    level,
    message,
  };
  state.logs = [...state.logs.slice(-(MAX_LOGS - 1)), entry];
}

function spawnPacket(
  state: GlobeSimulationState,
  kind: PacketKind,
  segments: GlobeRouteId[],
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

function spawnIdleBurst(state: GlobeSimulationState, index: number): void {
  const mod = index % 7;
  if (mod === 0) {
    spawnPacket(state, 'http', ['jkt-to-sgp', 'sgp-to-tyo', 'tyo-to-sjc', 'sjc-to-iad'], 0.52);
    appendLog(state, 'http', 'HTTPS: Jakarta -> SGIX -> Tokyo -> San Jose -> Ashburn DC');
  } else if (mod === 1) {
    spawnPacket(state, 'response', ['iad-to-lon', 'lon-to-fra', 'fra-to-sgp', 'sgp-to-jkt'], 0.52);
  } else if (mod === 2) {
    spawnPacket(state, 'dns', ['jkt-to-sgp', 'sgp-to-tyo'], 0.68, 'idle_dns_out');
    appendLog(state, 'dns', 'DNS Lookup: Jakarta -> Tokyo Anycast Resolver (1.1.1.1)');
  } else if (mod === 3) {
    spawnPacket(state, 'icmp', ['jkt-to-sgp', 'sgp-to-tyo', 'tyo-to-sjc', 'sjc-to-iad'], 0.66, 'idle_icmp_out');
    appendLog(state, 'system', 'ICMP Ping Probe: Jakarta -> Tokyo -> Ashburn (diagnostik RTT)');
  } else if (mod === 4) {
    spawnPacket(state, 'http', ['syd-to-sgp', 'sgp-to-fra', 'fra-to-lon'], 0.56);
    appendLog(state, 'http', 'Eurasia Fiber: Sydney -> Singapura -> Frankfurt -> London');
  } else if (mod === 5) {
    spawnPacket(state, 'response', ['iad-to-gru'], 0.62);
  } else {
    spawnPacket(state, 'response', ['iad-to-leo', 'leo-to-sgp', 'sgp-to-syd'], 0.58);
    appendLog(state, 'response', 'LEO Sync: Ashburn -> Satelit LEO -> Singapura -> Sydney');
  }
}

export function createInitialGlobeState(): GlobeSimulationState {
  const state: GlobeSimulationState = {
    scenario: 'idle',
    isPlaying: true,
    speed: 1.0,
    simTime: 0,
    isPrimaryCableCut: false,
    leoBeamActive: false,
    backupCableActive: false,
    normalPhase: 'dns_query_out',
    phaseLabel: 'Trafik Global Aktif · 9 Hub Dunia',
    packets: [],
    logs: [],
    nextPacketId: 1,
    nextLogId: 1,
    spawnAccumulator: 0,
    failoverUseLeoNext: true,
    idleCounter: 0,
    activeJourney: 'searching',
    journeyStepIndex: 0,
    journeyStepProgress: 0,
    journeyCompletedCycles: 0,
  };

  appendLog(state, 'system', 'Globe Dunia 3D aktif — memantau rute internet lintas benua.');
  setGlobeJourney(state, 'searching', false);

  return state;
}

function spawnNormalDns(state: GlobeSimulationState): void {
  state.normalPhase = 'dns_query_out';
  state.phaseLabel = 'Fase 1: DNS Query (Jakarta -> Tokyo 1.1.1.1)';
  appendLog(state, 'dns', 'DNS Query: Jakarta -> Singapura -> Tokyo Resolver (example.com)');
  spawnPacket(state, 'dns', ['jkt-to-sgp', 'sgp-to-tyo'], 0.72, 'globe_dns_out');
}

function spawnFailoverPacket(state: GlobeSimulationState): void {
  const useLeo = state.failoverUseLeoNext;
  state.failoverUseLeoNext = !state.failoverUseLeoNext;

  if (useLeo) {
    state.leoBeamActive = true;
    state.phaseLabel = 'Failover: BGP Reroute via Satelit LEO ke Ashburn';
    appendLog(
      state,
      'reroute',
      'BGP Reroute via Satelit LEO: Jakarta -> Singapura -> LEO -> Ashburn DC'
    );
    spawnPacket(
      state,
      'failover',
      ['jkt-to-sgp', 'sgp-to-leo', 'leo-to-iad'],
      0.62,
      'globe_failover_leo'
    );
  } else {
    state.backupCableActive = true;
    state.phaseLabel = 'Failover: BGP Reroute via Eurasia (Frankfurt & London)';
    appendLog(
      state,
      'reroute',
      'BGP Reroute via SEA-ME-WE 6 & MAREA: Singapura -> Frankfurt -> London -> Ashburn'
    );
    spawnPacket(
      state,
      'failover',
      ['jkt-to-sgp', 'sgp-to-fra', 'fra-to-lon', 'lon-to-iad'],
      0.62,
      'globe_failover_eurasia'
    );
  }
}

function spawnJourneyStepPacket(state: GlobeSimulationState, stepIndex: number): void {
  if (!state.activeJourney) return;
  const spec = GLOBE_JOURNEYS[state.activeJourney];
  const clamped = Math.max(0, Math.min(spec.steps.length - 1, stepIndex));
  const step = spec.steps[clamped];
  const segs = getJourneySegmentsForStep(
    state.activeJourney,
    clamped,
    state.isPrimaryCableCut
  );

  state.journeyStepIndex = clamped;
  state.journeyStepProgress = 0;

  const isRerouted =
    state.isPrimaryCableCut &&
    (segs.includes('sgp-to-leo') ||
      segs.includes('leo-to-iad') ||
      segs.includes('iad-to-leo') ||
      segs.includes('sgp-to-fra'));
  state.leoBeamActive =
    segs.includes('sgp-to-leo') ||
    segs.includes('leo-to-iad') ||
    segs.includes('iad-to-leo') ||
    segs.includes('leo-to-sgp');
  state.backupCableActive =
    segs.includes('sgp-to-fra') ||
    segs.includes('fra-to-sgp') ||
    segs.includes('lon-to-iad') ||
    segs.includes('iad-to-lon');

  const routeText = GLOBE_SEGMENT_LABELS[segs[0]] ?? segs[0];
  state.phaseLabel = `${spec.shortLabel} · Tahap ${step.stepNumber}/5: ${step.title}`;
  const logLevel: LogLevel = isRerouted
    ? 'reroute'
    : step.packetKind === 'failover'
    ? 'reroute'
    : step.packetKind === 'icmp'
    ? 'system'
    : step.packetKind;
  appendLog(
    state,
    logLevel,
    `[${spec.shortLabel} ${step.stepNumber}/5] ${step.title} (${step.protocol}) · ${routeText}`
  );

  const kindToUse: PacketKind = isRerouted ? 'failover' : step.packetKind;
  // Insert lead journey packet at front so packets[0] always tracks the active journey step
  const leadPacket: GlobePacket = {
    id: state.nextPacketId++,
    kind: kindToUse,
    transportProtocol: classifyPacketProtocol(kindToUse, step.protocol, `journey_step_${clamped}`),
    colorHex: PACKET_COLORS[kindToUse],
    segments: segs,
    segmentIndex: 0,
    t: 0,
    speed: step.packetSpeed,
    tag: `journey_step_${clamped}`,
  };
  state.packets = [leadPacket, ...state.packets.filter((p) => !p.tag?.startsWith('journey_step_'))];
  ensureJourneyAmbientMultiProtocol(state);
}

/**
 * Ensures TCP, UDP, and ICMP background telemetry probes stay alive alongside an active Globe journey
 * so real-time protocol filtering always visibly affects live globe traffic.
 */
function ensureJourneyAmbientMultiProtocol(state: GlobeSimulationState): void {
  const hasTcp = state.packets.some((p) => p.transportProtocol === 'TCP');
  const hasUdp = state.packets.some((p) => p.transportProtocol === 'UDP');
  const hasIcmp = state.packets.some((p) => p.transportProtocol === 'ICMP');

  if (!hasTcp) {
    spawnPacket(state, 'http', ['lon-to-iad', 'iad-to-gru'], 0.48, 'bg_tcp_sync');
  }
  if (!hasUdp) {
    spawnPacket(state, 'dns', ['syd-to-sgp', 'sgp-to-tyo'], 0.58, 'bg_udp_dns');
  }
  if (!hasIcmp) {
    spawnPacket(state, 'icmp', ['jkt-to-sgp', 'sgp-to-fra', 'fra-to-lon'], 0.56, 'bg_icmp_probe');
  }
}

export function setGlobeJourney(
  state: GlobeSimulationState,
  journeyId: GlobeJourneyId,
  preserveCableCut = true
): GlobeSimulationState {
  state.activeJourney = journeyId;
  state.scenario = 'normal';
  state.packets = [];
  state.spawnAccumulator = 0;
  state.journeyCompletedCycles = 0;
  if (!preserveCableCut) {
    state.isPrimaryCableCut = false;
  }
  const spec = GLOBE_JOURNEYS[journeyId];
  appendLog(
    state,
    'system',
    `Memulai alur ${spec.title}: ${spec.userAction} (${
      state.isPrimaryCableCut ? 'Kondisi Kabel Putus / Failover' : 'Kondisi Normal Fiber'
    }).`
  );
  spawnJourneyStepPacket(state, 0);
  return state;
}

export function jumpGlobeJourneyStep(
  state: GlobeSimulationState,
  stepIndex: number
): GlobeSimulationState {
  if (!state.activeJourney) {
    state.activeJourney = 'searching';
  }
  state.packets = [];
  spawnJourneyStepPacket(state, stepIndex);
  return state;
}

export function toggleGlobeCableCut(
  state: GlobeSimulationState,
  forceCut?: boolean
): GlobeSimulationState {
  const nextCut = typeof forceCut === 'boolean' ? forceCut : !state.isPrimaryCableCut;
  state.isPrimaryCableCut = nextCut;
  if (nextCut) {
    appendLog(
      state,
      'alert',
      'KONDISI REAL-TIME: Kabel FASTER Trans-Pasifik terputus! Jalur perjalanan otomatis dialihkan ke Satelit LEO / Eurasia.'
    );
  } else {
    appendLog(
      state,
      'system',
      'KONDISI REAL-TIME: Kabel FASTER Trans-Pasifik pulih — trafik kembali ke jalur fiber optimal.'
    );
  }
  if (state.activeJourney) {
    state.packets = [];
    spawnJourneyStepPacket(state, state.journeyStepIndex);
  } else {
    setGlobeScenario(state, nextCut ? 'failover' : 'normal');
  }
  return state;
}

export function getGlobeJourneyLiveStatus(
  state: GlobeSimulationState
): GlobeJourneyLiveStatus | null {
  if (!state.activeJourney) return null;
  const spec = GLOBE_JOURNEYS[state.activeJourney];
  const step = spec.steps[state.journeyStepIndex] ?? spec.steps[0];
  const segs = getJourneySegmentsForStep(
    state.activeJourney,
    state.journeyStepIndex,
    state.isPrimaryCableCut
  );
  const activePkt =
    state.packets.find((p) => p.tag?.startsWith('journey_step_')) ?? state.packets[0];
  const activeSeg = activePkt
    ? activePkt.segments[activePkt.segmentIndex] ?? segs[0]
    : segs[0];
  const liveTotalLatencyMs = computeJourneyAccumulatedLatency(
    state.activeJourney,
    state.journeyStepIndex,
    state.journeyStepProgress,
    state.isPrimaryCableCut
  );

  return {
    journeyId: state.activeJourney,
    activeStepIndex: state.journeyStepIndex,
    stepProgress: state.journeyStepProgress,
    completedCycles: state.journeyCompletedCycles,
    liveTotalLatencyMs,
    isFailoverActive: state.isPrimaryCableCut,
    activeConditionLabel: state.isPrimaryCableCut
      ? 'Kabel Utama Putus · Reroute LEO / Eurasia'
      : 'Normal · Fiber Bawah Laut Optimal',
    activeRouteLabel: GLOBE_SEGMENT_LABELS[activeSeg] ?? activeSeg,
  };
}

export function setGlobeScenario(
  state: GlobeSimulationState,
  scenario: ScenarioId
): GlobeSimulationState {
  state.activeJourney = null;
  state.scenario = scenario;
  state.packets = [];
  state.spawnAccumulator = 0;

  if (scenario === 'normal') {
    state.isPrimaryCableCut = false;
    state.leoBeamActive = false;
    state.backupCableActive = false;
    appendLog(state, 'system', 'Buka Website: Jakarta -> Tokyo DNS -> Ashburn US-East Data Center.');
    spawnNormalDns(state);
  } else if (scenario === 'failover') {
    state.isPrimaryCableCut = true;
    state.leoBeamActive = true;
    state.backupCableActive = true;
    state.failoverUseLeoNext = true;
    state.phaseLabel = 'ALARM: Kabel FASTER Trans-Pasifik Putus — BGP Failover';
    appendLog(
      state,
      'alert',
      'ALARM: Kabel Trans-Pasifik (Tokyo-San Jose) terputus! Mengalihkan rute BGP...'
    );
    spawnFailoverPacket(state);
  } else {
    state.isPrimaryCableCut = false;
    state.leoBeamActive = false;
    state.backupCableActive = false;
    state.phaseLabel = 'Trafik Global Aktif · 9 Hub Dunia';
    appendLog(state, 'system', 'Trafik Global: streaming multi-benua aktif di seluruh kabel laut.');
    spawnIdleBurst(state, state.idleCounter++);
    spawnIdleBurst(state, state.idleCounter++);
    spawnIdleBurst(state, state.idleCounter++);
  }

  return state;
}

function handlePacketCompleted(state: GlobeSimulationState, packet: GlobePacket): void {
  if (state.activeJourney && packet.tag?.startsWith('journey_step_')) {
    const spec = GLOBE_JOURNEYS[state.activeJourney];
    const nextIdx = state.journeyStepIndex + 1;
    if (nextIdx < spec.steps.length) {
      spawnJourneyStepPacket(state, nextIdx);
    } else {
      state.journeyCompletedCycles += 1;
      const totalMs = computeJourneyAccumulatedLatency(
        state.activeJourney,
        spec.steps.length - 1,
        1,
        state.isPrimaryCableCut
      );
      appendLog(
        state,
        'response',
        `Alur ${spec.shortLabel} selesai (Total RTT real-time ~${totalMs} ms). Memulai siklus baru...`
      );
      spawnJourneyStepPacket(state, 0);
    }
    return;
  }

  if (state.scenario === 'normal') {
    if (packet.tag === 'globe_dns_out') {
      state.normalPhase = 'dns_query_return';
      state.phaseLabel = 'Fase 1: DNS Response (93.184.216.34 -> Jakarta)';
      appendLog(state, 'dns', 'DNS Resolved: Tokyo -> Jakarta (IP tujuan Ashburn 93.184.216.34)');
      spawnPacket(state, 'dns', ['tyo-to-sgp', 'sgp-to-jkt'], 0.78, 'globe_dns_return');
    } else if (packet.tag === 'globe_dns_return') {
      state.normalPhase = 'http_request';
      state.phaseLabel = 'Fase 2: HTTPS Request lintas Pasifik ke Ashburn';
      appendLog(
        state,
        'http',
        'HTTPS GET: Jakarta -> SGIX -> Tokyo -> FASTER -> San Jose -> Ashburn DC'
      );
      spawnPacket(
        state,
        'http',
        ['jkt-to-sgp', 'sgp-to-tyo', 'tyo-to-sjc', 'sjc-to-iad'],
        0.64,
        'globe_http_out'
      );
    } else if (packet.tag === 'globe_http_out') {
      state.normalPhase = 'response_data';
      state.phaseLabel = 'Fase 3: Response Data (200 OK) Ashburn -> Jakarta';
      appendLog(
        state,
        'response',
        'HTTP/3 200 OK: Ashburn Data Center mengirim data respons kembali ke Jakarta'
      );
      spawnPacket(
        state,
        'response',
        ['iad-to-sjc', 'sjc-to-tyo', 'tyo-to-sgp', 'sgp-to-jkt'],
        0.68,
        'globe_response_back'
      );
    } else if (packet.tag === 'globe_response_back') {
      appendLog(state, 'response', 'Transmisi global selesai (RTT ~218 ms). Mengulang siklus...');
      spawnNormalDns(state);
    }
    return;
  }

  if (state.scenario === 'failover') {
    if (packet.tag === 'globe_failover_leo') {
      appendLog(state, 'response', 'Respons Ashburn via Satelit LEO -> Singapura -> Jakarta');
      spawnPacket(state, 'response', ['iad-to-leo', 'leo-to-sgp', 'sgp-to-jkt'], 0.68);
    } else if (packet.tag === 'globe_failover_eurasia') {
      appendLog(state, 'response', 'Respons Ashburn via London -> Frankfurt -> Singapura -> Jakarta');
      spawnPacket(
        state,
        'response',
        ['iad-to-lon', 'lon-to-fra', 'fra-to-sgp', 'sgp-to-jkt'],
        0.68
      );
    }
    return;
  }

  if (packet.tag === 'bg_icmp_probe') {
    spawnPacket(state, 'icmp', ['lon-to-fra', 'fra-to-sgp', 'sgp-to-jkt'], 0.56, 'bg_icmp_reply');
    return;
  }
  if (packet.tag === 'bg_icmp_reply') {
    spawnPacket(state, 'icmp', ['jkt-to-sgp', 'sgp-to-fra', 'fra-to-lon'], 0.56, 'bg_icmp_probe');
    return;
  }
  if (packet.tag === 'bg_udp_dns') {
    spawnPacket(state, 'dns', ['tyo-to-sgp', 'sgp-to-syd'], 0.58, 'bg_udp_dns_reply');
    return;
  }
  if (packet.tag === 'bg_udp_dns_reply') {
    spawnPacket(state, 'dns', ['syd-to-sgp', 'sgp-to-tyo'], 0.58, 'bg_udp_dns');
    return;
  }
  if (packet.tag === 'bg_tcp_sync') {
    spawnPacket(state, 'response', ['gru-to-iad', 'iad-to-lon'], 0.48, 'bg_tcp_reply');
    return;
  }
  if (packet.tag === 'bg_tcp_reply') {
    spawnPacket(state, 'http', ['lon-to-iad', 'iad-to-gru'], 0.48, 'bg_tcp_sync');
    return;
  }

  if (state.scenario === 'idle' && packet.tag === 'idle_dns_out') {
    spawnPacket(state, 'dns', ['tyo-to-sgp', 'sgp-to-jkt'], 0.72);
  } else if (state.scenario === 'idle' && packet.tag === 'idle_icmp_out') {
    spawnPacket(state, 'icmp', ['iad-to-sjc', 'sjc-to-tyo', 'tyo-to-sgp', 'sgp-to-jkt'], 0.68, 'idle_icmp_reply');
  }
}

export function stepGlobeSimulation(
  state: GlobeSimulationState,
  deltaSeconds: number,
  onJunctionHop?: (protocol: TransportProtocol, isFailover: boolean) => void
): void {
  if (!state.isPlaying || deltaSeconds <= 0) return;

  const clampedDt = Math.min(deltaSeconds, 0.1) * state.speed;
  state.simTime += clampedDt;

  const completed: GlobePacket[] = [];
  const remaining: GlobePacket[] = [];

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

  // Update real-time journey progress from the active packet traversing the current step's segments
  if (state.activeJourney) {
    const lead = state.packets.find((p) => p.tag?.startsWith('journey_step_'));
    if (lead && lead.segments.length > 0) {
      state.journeyStepProgress = Math.max(
        0,
        Math.min(1, (lead.segmentIndex + lead.t) / lead.segments.length)
      );
    } else {
      spawnJourneyStepPacket(state, state.journeyStepIndex);
    }
    return;
  }

  if (state.scenario === 'failover') {
    state.spawnAccumulator += clampedDt;
    if (state.spawnAccumulator >= 2.1) {
      state.spawnAccumulator = 0;
      spawnFailoverPacket(state);
    }
  } else if (state.scenario === 'idle') {
    state.spawnAccumulator += clampedDt;
    if (state.spawnAccumulator >= 1.25) {
      state.spawnAccumulator = 0;
      spawnIdleBurst(state, state.idleCounter++);
    }
  } else if (state.scenario === 'normal' && state.packets.length === 0) {
    spawnNormalDns(state);
  }

  if (state.scenario === 'idle') {
    state.leoBeamActive = state.packets.some(
      (p) =>
        p.segments[p.segmentIndex] === 'sgp-to-leo' ||
        p.segments[p.segmentIndex] === 'leo-to-iad' ||
        p.segments[p.segmentIndex] === 'iad-to-leo' ||
        p.segments[p.segmentIndex] === 'leo-to-sgp'
    );
    state.backupCableActive = state.packets.some(
      (p) =>
        p.segments[p.segmentIndex] === 'sgp-to-fra' ||
        p.segments[p.segmentIndex] === 'fra-to-sgp'
    );
  }
}

export function buildGlobePacketHeader(packet: GlobePacket): PacketHeaderDetails {
  const seg = packet.segments[packet.segmentIndex] ?? packet.segments[0];
  const ephemeralPort = 49152 + ((packet.id * 7919) % 14000);
  const checksumNum = (0x2c4a + packet.id * 0x151 + packet.segmentIndex * 0x3d) & 0xffff;
  const checksum = `0x${checksumNum.toString(16).padStart(4, '0')}`;
  const activeRouteText = GLOBE_SEGMENT_LABELS[seg] ?? seg;

  if (packet.kind === 'icmp') {
    const isReply = packet.tag?.includes('reply') ?? false;
    return {
      packetId: packet.id,
      kind: packet.kind,
      colorHex: packet.colorHex,
      label: isReply ? 'ICMP Global Echo Reply' : 'ICMP Global Ping Probe',
      version: 'IPv4',
      sourceIp: isReply ? GLOBE_HUBS.london.ipRange : GLOBE_HUBS.jakarta.ipRange,
      destinationIp: isReply ? GLOBE_HUBS.jakarta.ipRange : GLOBE_HUBS.london.ipRange,
      protocol: isReply ? 'ICMPv4 (Echo Reply)' : 'ICMPv4 (Echo Request)',
      sourcePort: 0,
      destinationPort: 0,
      ttl: Math.max(1, (isReply ? 54 : 64) - packet.segmentIndex),
      hopIndex: packet.segmentIndex + 1,
      totalHops: packet.segments.length,
      currentSegment: 'ixp-to-dc-primary',
      payloadSizeBytes: 64,
      flags: isReply ? 'Type=0, Code=0 (Echo Reply)' : 'Type=8, Code=0 (Echo Request)',
      checksum,
      payloadSummary: `${activeRouteText} · Global RTT Health Probe`,
    };
  }

  if (packet.kind === 'dns') {
    const isReturn = packet.segments[0] === 'tyo-to-sgp';
    return {
      packetId: packet.id,
      kind: packet.kind,
      colorHex: packet.colorHex,
      label: isReturn ? 'DNS Response (Tokyo -> Jakarta)' : 'DNS Query (Jakarta -> Tokyo)',
      version: 'IPv4',
      sourceIp: isReturn ? GLOBE_HUBS.tokyo.ipRange : GLOBE_HUBS.jakarta.ipRange,
      destinationIp: isReturn ? GLOBE_HUBS.jakarta.ipRange : GLOBE_HUBS.tokyo.ipRange,
      protocol: 'UDP / DNS (Anycast)',
      sourcePort: isReturn ? 53 : ephemeralPort,
      destinationPort: isReturn ? ephemeralPort : 53,
      ttl: Math.max(1, 64 - packet.segmentIndex),
      hopIndex: packet.segmentIndex + 1,
      totalHops: packet.segments.length,
      currentSegment: 'isp-to-dns',
      payloadSizeBytes: isReturn ? 128 : 74,
      flags: isReturn ? 'QR=1, RD=1, RA=1' : 'QR=0, RD=1',
      checksum,
      payloadSummary: `${activeRouteText} · example.com -> 93.184.216.34`,
    };
  }

  if (packet.kind === 'failover') {
    const viaLeo = packet.segments.includes('sgp-to-leo');
    return {
      packetId: packet.id,
      kind: packet.kind,
      colorHex: packet.colorHex,
      label: viaLeo ? 'BGP Failover via Satelit LEO' : 'BGP Failover via Eurasia/Atlantik',
      version: 'IPv4',
      sourceIp: GLOBE_HUBS.jakarta.ipRange,
      destinationIp: GLOBE_HUBS.ashburn.ipRange,
      protocol: viaLeo ? 'TCP / HTTPS (LEO OISL)' : 'TCP / HTTPS (BGP Reroute)',
      sourcePort: ephemeralPort,
      destinationPort: 443,
      ttl: Math.max(1, 58 - packet.segmentIndex),
      hopIndex: packet.segmentIndex + 1,
      totalHops: packet.segments.length,
      currentSegment: viaLeo ? 'ixp-to-leo' : 'ixp-to-dc-backup',
      payloadSizeBytes: 1380,
      flags: 'PSH, ACK, BGP-FRR',
      checksum,
      payloadSummary: activeRouteText,
    };
  }

  if (packet.kind === 'response') {
    return {
      packetId: packet.id,
      kind: packet.kind,
      colorHex: packet.colorHex,
      label: 'HTTPS Global Response',
      version: 'IPv4',
      sourceIp: GLOBE_HUBS.ashburn.ipRange,
      destinationIp: GLOBE_HUBS.jakarta.ipRange,
      protocol: 'TCP / HTTPS (TLS 1.3)',
      sourcePort: 443,
      destinationPort: ephemeralPort,
      ttl: Math.max(1, 56 - packet.segmentIndex),
      hopIndex: packet.segmentIndex + 1,
      totalHops: packet.segments.length,
      currentSegment: 'dc-to-ixp-primary',
      payloadSizeBytes: 1460,
      flags: 'PSH, ACK',
      checksum,
      payloadSummary: `${activeRouteText} · HTTP/3 200 OK`,
    };
  }

  return {
    packetId: packet.id,
    kind: packet.kind,
    colorHex: packet.colorHex,
    label: 'HTTPS Intercontinental Request',
    version: 'IPv4',
    sourceIp: GLOBE_HUBS.jakarta.ipRange,
    destinationIp: GLOBE_HUBS.ashburn.ipRange,
    protocol: 'TCP / HTTPS (TLS 1.3)',
    sourcePort: ephemeralPort,
    destinationPort: 443,
    ttl: Math.max(1, 64 - packet.segmentIndex),
    hopIndex: packet.segmentIndex + 1,
    totalHops: packet.segments.length,
    currentSegment: 'ixp-to-dc-primary',
    payloadSizeBytes: 512,
    flags: 'PSH, ACK',
    checksum,
    payloadSummary: `${activeRouteText} · GET /index.html`,
  };
}

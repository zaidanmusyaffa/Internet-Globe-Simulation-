import type { ScenarioId } from './networkData';
import {
  GLOBE_JOURNEYS,
  type GlobeJourneyId,
  type GlobeJourneyLiveStatus,
} from './globeJourneys';

export interface PingSample {
  id: number;
  simTime: number;
  timeLabel: string;
  pingMs: number;
  baselineMs: number;
  jitterMs: number;
  isFailover: boolean;
  routeTag: string;
}

export type PingHealthStatus = 'optimal' | 'elevated' | 'degraded';

export interface PingStats {
  currentMs: number;
  avgMs: number;
  minMs: number;
  maxMs: number;
  jitterMs: number;
  baselineMs: number;
  status: PingHealthStatus;
  statusLabel: string;
}

export interface PingComputationInput {
  simTime: number;
  scenario: ScenarioId;
  activeJourney: GlobeJourneyId | null;
  journeyStatus: GlobeJourneyLiveStatus | null;
  isPrimaryCableCut: boolean;
  leoBeamActive: boolean;
  backupCableActive: boolean;
  activePacketCount: number;
  previousPingMs?: number;
}

export const MAX_PING_HISTORY = 30;

export function formatPingTimeLabel(simTimeSeconds: number): string {
  const totalSec = Math.max(0, Math.floor(simTimeSeconds));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function computeTargetBaselinePing(input: PingComputationInput): {
  baselineMs: number;
  routeTag: string;
} {
  if (input.activeJourney) {
    const spec = GLOBE_JOURNEYS[input.activeJourney];
    const stepIdx = input.journeyStatus?.activeStepIndex ?? 0;
    const step = spec.steps[Math.max(0, Math.min(spec.steps.length - 1, stepIdx))];
    const stepBase =
      step.baseLatencyMs + (input.isPrimaryCableCut ? step.failoverExtraLatencyMs : 0);
    // Reflect instantaneous hop RTT plus real-world continental propagation overhead
    const failoverPenalty = input.isPrimaryCableCut
      ? input.leoBeamActive
        ? 58
        : 44
      : 0;
    const baselineMs = Math.max(12, Math.round(stepBase + 18 + failoverPenalty));
    return {
      baselineMs,
      routeTag: input.isPrimaryCableCut
        ? `${spec.shortLabel} · Failover`
        : `${spec.shortLabel} · T${step.stepNumber}`,
    };
  }

  if (input.isPrimaryCableCut || input.scenario === 'failover') {
    const baselineMs = input.leoBeamActive ? 242 : input.backupCableActive ? 218 : 230;
    return {
      baselineMs,
      routeTag: input.leoBeamActive ? 'Failover LEO' : 'Failover Eurasia',
    };
  }

  if (input.scenario === 'idle') {
    return {
      baselineMs: 54 + Math.min(18, input.activePacketCount * 2),
      routeTag: 'Trafik Global',
    };
  }

  return {
    baselineMs: 118,
    routeTag: 'Fiber Trans-Pasifik',
  };
}

/**
 * Computes realistic real-time ping latency (ms) with deterministic multi-harmonic
 * network micro-jitter, packet-load pressure, and failover spike modeling.
 */
export function computeInstantPingSample(
  input: PingComputationInput,
  sampleId: number
): PingSample {
  const { baselineMs, routeTag } = computeTargetBaselinePing(input);
  const t = input.simTime;

  // Multi-harmonic deterministic jitter (captures queueing + routing variance smoothly)
  const wave1 = Math.sin(t * 2.35 + sampleId * 0.41);
  const wave2 = Math.cos(t * 5.17 + sampleId * 1.13);
  const wave3 = Math.sin(t * 9.83 + sampleId * 2.07);

  const loadFactor = Math.min(1.8, 0.75 + input.activePacketCount * 0.08);
  const jitterAmplitude = input.isPrimaryCableCut
    ? 19 * loadFactor
    : input.leoBeamActive
    ? 14 * loadFactor
    : 7.5 * loadFactor;

  const microSpikes = wave3 > 0.84 ? (input.isPrimaryCableCut ? 26 : 9) : 0;
  const rawPing =
    baselineMs +
    (wave1 * 0.55 + wave2 * 0.3 + wave3 * 0.15) * jitterAmplitude +
    microSpikes;

  // Light smoothing when staying in the same health regime; fast response on failover transition
  let pingMs = Math.round(Math.max(8, rawPing));
  if (typeof input.previousPingMs === 'number') {
    const delta = rawPing - input.previousPingMs;
    const blend = Math.abs(delta) > 55 ? 0.78 : 0.62;
    pingMs = Math.round(Math.max(8, input.previousPingMs + delta * blend));
  }

  const jitterMs =
    typeof input.previousPingMs === 'number'
      ? Math.round(Math.abs(pingMs - input.previousPingMs))
      : Math.max(1, Math.round(Math.abs(pingMs - baselineMs)));

  return {
    id: sampleId,
    simTime: input.simTime,
    timeLabel: formatPingTimeLabel(input.simTime),
    pingMs,
    baselineMs,
    jitterMs,
    isFailover: input.isPrimaryCableCut,
    routeTag,
  };
}

export function appendPingSample(
  history: PingSample[],
  sample: PingSample,
  maxPoints = MAX_PING_HISTORY
): PingSample[] {
  const next = [...history, sample];
  if (next.length > maxPoints) {
    return next.slice(next.length - maxPoints);
  }
  return next;
}

export function createInitialPingHistory(
  activeJourney: GlobeJourneyId | null = 'searching',
  isPrimaryCableCut = false,
  count = 14
): PingSample[] {
  const history: PingSample[] = [];
  let prev: number | undefined;
  for (let i = 0; i < count; i++) {
    const simTime = i * 0.7;
    const sample = computeInstantPingSample(
      {
        simTime,
        scenario: isPrimaryCableCut ? 'failover' : 'normal',
        activeJourney,
        journeyStatus: null,
        isPrimaryCableCut,
        leoBeamActive: isPrimaryCableCut,
        backupCableActive: isPrimaryCableCut,
        activePacketCount: 3,
        previousPingMs: prev,
      },
      i + 1
    );
    prev = sample.pingMs;
    history.push(sample);
  }
  return history;
}

export function computePingStats(history: PingSample[]): PingStats {
  if (history.length === 0) {
    return {
      currentMs: 0,
      avgMs: 0,
      minMs: 0,
      maxMs: 0,
      jitterMs: 0,
      baselineMs: 0,
      status: 'optimal',
      statusLabel: 'Normal Fiber',
    };
  }

  let sum = 0;
  let min = Infinity;
  let max = -Infinity;
  let jitterSum = 0;

  for (let i = 0; i < history.length; i++) {
    const val = history[i].pingMs;
    sum += val;
    if (val < min) min = val;
    if (val > max) max = val;
    if (i > 0) {
      jitterSum += Math.abs(val - history[i - 1].pingMs);
    }
  }

  const latest = history[history.length - 1];
  const avgMs = Math.round(sum / history.length);
  const jitterMs =
    history.length > 1 ? Math.round(jitterSum / (history.length - 1)) : latest.jitterMs;

  let status: PingHealthStatus = 'optimal';
  let statusLabel = 'Optimal · Fiber';
  if (latest.isFailover || latest.pingMs >= 185) {
    status = 'degraded';
    statusLabel = latest.isFailover ? 'Failover · Reroute' : 'Latensi Tinggi';
  } else if (latest.pingMs >= 110) {
    status = 'elevated';
    statusLabel = 'Lintas Samudra';
  }

  return {
    currentMs: latest.pingMs,
    avgMs,
    minMs: min,
    maxMs: max,
    jitterMs,
    baselineMs: latest.baselineMs,
    status,
    statusLabel,
  };
}

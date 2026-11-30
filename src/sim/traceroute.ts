import type { NodeId, RouteSegmentId } from './networkData';
import type { GlobeHubId, GlobeRouteId } from './globeData';

export interface ArchTracerouteHop {
  hopNumber: number;
  nodeId: NodeId;
  label: string;
  ip: string;
  rttMs: number;
  /** Route segment arriving at this hop from the previous hop (null for hop 1). */
  segmentId: RouteSegmentId | null;
}

export interface GlobeTracerouteHop {
  hopNumber: number;
  hubId: GlobeHubId;
  label: string;
  ip: string;
  rttMs: number;
  /** Globe route segment arriving at this hop from the previous hop (null for hop 1). */
  segmentId: GlobeRouteId | null;
}

export type AnyTracerouteHop = ArchTracerouteHop | GlobeTracerouteHop;

export interface TracerouteState<THop extends AnyTracerouteHop = AnyTracerouteHop> {
  active: boolean;
  hops: THop[];
  elapsedSec: number;
  hopDurationSec: number;
  holdDurationSec: number;
  fadeDurationSec: number;
  /** Fraction [0, 1] of the full multi-hop beam currently drawn. */
  drawFraction: number;
  /** Number of hops ignited so far (1..hops.length). */
  reachedHopCount: number;
  /** Global opacity [0, 1] for glowing ribbon and markers (fades out smoothly at tail). */
  opacity: number;
  /** True once the beam has reached the final destination hop. */
  reachedDestination: boolean;
}

export function buildArchitectureTracerouteHops(isCableCut: boolean): ArchTracerouteHop[] {
  const baseHops: ArchTracerouteHop[] = [
    {
      hopNumber: 1,
      nodeId: 'end-user-device',
      label: 'Perangkat Pengguna',
      ip: '192.168.1.42',
      rttMs: 0.4,
      segmentId: null,
    },
    {
      hopNumber: 2,
      nodeId: 'access-point',
      label: 'Access Point (Wi-Fi 6E)',
      ip: '192.168.1.2',
      rttMs: 1.3,
      segmentId: 'device-to-ap',
    },
    {
      hopNumber: 3,
      nodeId: 'network-switch',
      label: 'Switch / Hub (Gigabit L2)',
      ip: '192.168.1.3',
      rttMs: 1.9,
      segmentId: 'ap-to-switch',
    },
    {
      hopNumber: 4,
      nodeId: 'wifi-router',
      label: 'Edge Router (NAT Gateway)',
      ip: '192.168.1.1',
      rttMs: 2.8,
      segmentId: 'switch-to-router',
    },
    {
      hopNumber: 5,
      nodeId: 'modem-ont',
      label: 'Modem / ONT Fiber',
      ip: '100.64.0.1',
      rttMs: 4.9,
      segmentId: 'router-to-modem',
    },
    {
      hopNumber: 6,
      nodeId: 'isp-local',
      label: 'ISP Lokal (AS7713)',
      ip: '103.28.148.1',
      rttMs: 10.6,
      segmentId: 'modem-to-isp',
    },
    {
      hopNumber: 7,
      nodeId: 'ixp-backbone',
      label: 'Core Backbone & IXP',
      ip: '103.16.102.1',
      rttMs: 22.4,
      segmentId: 'isp-to-ixp',
    },
  ];

  if (isCableCut) {
    return [
      ...baseHops,
      {
        hopNumber: 8,
        nodeId: 'leo-satellite',
        label: 'Satelit LEO (BGP Failover)',
        ip: '100.64.250.1',
        rttMs: 54.8,
        segmentId: 'ixp-to-leo',
      },
      {
        hopNumber: 9,
        nodeId: 'data-center',
        label: 'Hyperscale Data Center',
        ip: '93.184.216.34',
        rttMs: 76.2,
        segmentId: 'leo-to-dc',
      },
    ];
  }

  return [
    ...baseHops,
    {
      hopNumber: 8,
      nodeId: 'data-center',
      label: 'Hyperscale Data Center',
      ip: '93.184.216.34',
      rttMs: 58.4,
      segmentId: 'ixp-to-dc-primary',
    },
  ];
}

export function buildGlobeTracerouteHops(isCableCut: boolean): GlobeTracerouteHop[] {
  if (isCableCut) {
    return [
      {
        hopNumber: 1,
        hubId: 'jakarta',
        label: 'Jakarta (IIX)',
        ip: '103.28.148.42',
        rttMs: 2.2,
        segmentId: null,
      },
      {
        hopNumber: 2,
        hubId: 'singapore',
        label: 'Singapura (SGIX)',
        ip: '103.16.102.1',
        rttMs: 15.8,
        segmentId: 'jkt-to-sgp',
      },
      {
        hopNumber: 3,
        hubId: 'frankfurt',
        label: 'Frankfurt (DE-CIX)',
        ip: '80.81.192.10',
        rttMs: 162.4,
        segmentId: 'sgp-to-fra',
      },
      {
        hopNumber: 4,
        hubId: 'london',
        label: 'London (LINX)',
        ip: '195.66.224.8',
        rttMs: 176.1,
        segmentId: 'fra-to-lon',
      },
      {
        hopNumber: 5,
        hubId: 'ashburn',
        label: 'Ashburn (Data Center)',
        ip: '93.184.216.34',
        rttMs: 248.6,
        segmentId: 'lon-to-iad',
      },
    ];
  }

  return [
    {
      hopNumber: 1,
      hubId: 'jakarta',
      label: 'Jakarta (IIX)',
      ip: '103.28.148.42',
      rttMs: 2.1,
      segmentId: null,
    },
    {
      hopNumber: 2,
      hubId: 'singapore',
      label: 'Singapura (SGIX)',
      ip: '103.16.102.1',
      rttMs: 14.9,
      segmentId: 'jkt-to-sgp',
    },
    {
      hopNumber: 3,
      hubId: 'tokyo',
      label: 'Tokyo (DNS & BBIX)',
      ip: '1.1.1.1',
      rttMs: 79.4,
      segmentId: 'sgp-to-tyo',
    },
    {
      hopNumber: 4,
      hubId: 'sanjose',
      label: 'San Jose (US-West)',
      ip: '198.51.100.24',
      rttMs: 174.2,
      segmentId: 'tyo-to-sjc',
    },
    {
      hopNumber: 5,
      hubId: 'ashburn',
      label: 'Ashburn (Data Center)',
      ip: '93.184.216.34',
      rttMs: 218.7,
      segmentId: 'sjc-to-iad',
    },
  ];
}

export function createIdleTracerouteState<THop extends AnyTracerouteHop>(): TracerouteState<THop> {
  return {
    active: false,
    hops: [],
    elapsedSec: 0,
    hopDurationSec: 0.72,
    holdDurationSec: 4.4,
    fadeDurationSec: 1.5,
    drawFraction: 0,
    reachedHopCount: 0,
    opacity: 0,
    reachedDestination: false,
  };
}

export function startTraceroute<THop extends AnyTracerouteHop>(
  hops: THop[],
  hopDurationSec: number = 0.72,
): TracerouteState<THop> {
  if (hops.length === 0) return createIdleTracerouteState<THop>();
  return {
    active: true,
    hops,
    elapsedSec: 0,
    hopDurationSec,
    holdDurationSec: 4.4,
    fadeDurationSec: 1.5,
    drawFraction: 0,
    reachedHopCount: 1,
    opacity: 1,
    reachedDestination: hops.length === 1,
  };
}

export function stepTraceroute<THop extends AnyTracerouteHop>(
  state: TracerouteState<THop>,
  dtSec: number,
): { state: TracerouteState<THop>; newlyReachedHops: THop[] } {
  if (!state.active || state.hops.length === 0 || dtSec <= 0) {
    return { state, newlyReachedHops: [] };
  }

  const safeDt = Math.min(dtSec, 0.15);
  const nextElapsed = state.elapsedSec + safeDt;
  const totalSegments = Math.max(1, state.hops.length - 1);
  const travelDuration = totalSegments * state.hopDurationSec;
  const holdEnd = travelDuration + state.holdDurationSec;
  const totalDuration = holdEnd + state.fadeDurationSec;

  const drawFraction = Math.min(1, nextElapsed / travelDuration);
  const targetReachedCount = Math.min(
    state.hops.length,
    1 + Math.floor(nextElapsed / state.hopDurationSec),
  );

  const newlyReachedHops: THop[] = [];
  if (targetReachedCount > state.reachedHopCount) {
    for (let i = state.reachedHopCount; i < targetReachedCount; i++) {
      newlyReachedHops.push(state.hops[i]);
    }
  }

  let opacity = 1;
  let active = true;
  if (nextElapsed > holdEnd) {
    const fadeProgress = (nextElapsed - holdEnd) / state.fadeDurationSec;
    opacity = Math.max(0, 1 - fadeProgress);
    if (nextElapsed >= totalDuration) {
      active = false;
      opacity = 0;
    }
  }

  return {
    state: {
      ...state,
      active,
      elapsedSec: nextElapsed,
      drawFraction,
      reachedHopCount: Math.max(state.reachedHopCount, targetReachedCount),
      opacity,
      reachedDestination: targetReachedCount >= state.hops.length,
    },
    newlyReachedHops,
  };
}

export function formatTracerouteLog(hop: AnyTracerouteHop): string {
  return `Traceroute Hop ${hop.hopNumber}: ${hop.label} (${hop.ip}) — ${hop.rttMs.toFixed(1)} ms`;
}

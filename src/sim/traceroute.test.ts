import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildArchitectureTracerouteHops,
  buildGlobeTracerouteHops,
  formatTracerouteLog,
  startTraceroute,
  stepTraceroute,
} from './traceroute.ts';

test('buildArchitectureTracerouteHops traverses new hardware chain and adapts to cable cut', () => {
  const normalHops = buildArchitectureTracerouteHops(false);
  const ids = normalHops.map((h) => h.nodeId);
  assert.deepEqual(ids, [
    'end-user-device',
    'access-point',
    'network-switch',
    'wifi-router',
    'modem-ont',
    'isp-local',
    'ixp-backbone',
    'data-center',
  ]);
  assert.equal(normalHops[0].segmentId, null);
  assert.equal(normalHops[normalHops.length - 1].segmentId, 'ixp-to-dc-primary');

  const failoverHops = buildArchitectureTracerouteHops(true);
  assert.ok(failoverHops.some((h) => h.nodeId === 'leo-satellite'));
  assert.equal(failoverHops[failoverHops.length - 1].segmentId, 'leo-to-dc');
});

test('buildGlobeTracerouteHops switches from Trans-Pacific to Eurasia-Transatlantic when primary cable cut', () => {
  const normal = buildGlobeTracerouteHops(false);
  assert.deepEqual(
    normal.map((h) => h.hubId),
    ['jakarta', 'singapore', 'tokyo', 'sanjose', 'ashburn'],
  );

  const failover = buildGlobeTracerouteHops(true);
  assert.deepEqual(
    failover.map((h) => h.hubId),
    ['jakarta', 'singapore', 'frankfurt', 'london', 'ashburn'],
  );
});

test('stepTraceroute animates hop-by-hop, emits newly reached hops, holds, and fades out cleanly', () => {
  const hops = buildGlobeTracerouteHops(false);
  let state = startTraceroute(hops, 0.5);
  assert.equal(state.active, true);
  assert.equal(state.reachedHopCount, 1);

  const emitted: number[] = [];
  for (let i = 0; i < 120; i++) {
    const res = stepTraceroute(state, 0.1);
    state = res.state;
    for (const h of res.newlyReachedHops) {
      emitted.push(h.hopNumber);
    }
  }

  assert.deepEqual(emitted, [2, 3, 4, 5]);
  assert.equal(state.reachedDestination, true);
  assert.equal(state.active, false);
  assert.equal(state.opacity, 0);
  assert.ok(formatTracerouteLog(hops[1]).includes('Singapura'));
});

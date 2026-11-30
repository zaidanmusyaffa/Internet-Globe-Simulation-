import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPacketHeader,
  createInitialSimulationState,
  formatPacketHeaderBlock,
  ndcToScreen,
  setSimulationScenario,
  stepSimulation,
} from './networkEngine';
import { CAMERA_PRESETS, NODE_IDS, NODE_SPECS, ROUTE_WAYPOINTS } from './networkData';

test('NODE_SPECS provides complete metadata for every clickable 3D component', () => {
  assert.ok(NODE_IDS.length >= 9);
  for (const id of NODE_IDS) {
    const spec = NODE_SPECS[id];
    assert.ok(spec.name.length > 0, `Missing name for ${id}`);
    assert.ok(spec.role.length > 10, `Missing role for ${id}`);
    assert.ok(spec.protocols.length >= 2, `Missing protocols for ${id}`);
    assert.ok(spec.latencyEstimate.length > 0, `Missing latency for ${id}`);
  }
  assert.equal(CAMERA_PRESETS.length, 4);
  assert.ok(Object.keys(ROUTE_WAYPOINTS).length >= 16);
});

test('Normal scenario completes all 3 phases: DNS -> HTTP Request -> Response Data', () => {
  const state = createInitialSimulationState();
  setSimulationScenario(state, 'normal');

  assert.equal(state.isPrimaryCableCut, false);
  assert.equal(state.normalPhase, 'dns_query_out');
  assert.equal(state.packets.length, 1);
  assert.equal(state.packets[0].kind, 'dns');

  const seenPhases = new Set<string>([state.normalPhase]);
  const seenKinds = new Set<string>(state.packets.map((p) => p.kind));

  for (let i = 0; i < 400; i++) {
    stepSimulation(state, 0.05);
    seenPhases.add(state.normalPhase);
    for (const pkt of state.packets) {
      seenKinds.add(pkt.kind);
    }
  }

  assert.ok(seenPhases.has('dns_query_out'));
  assert.ok(seenPhases.has('dns_query_return'));
  assert.ok(seenPhases.has('http_request'));
  assert.ok(seenPhases.has('response_data'));
  assert.ok(seenKinds.has('dns'));
  assert.ok(seenKinds.has('http'));
  assert.ok(seenKinds.has('response'));
  assert.ok(state.logs.some((l) => l.level === 'dns'));
  assert.ok(state.logs.some((l) => l.level === 'http'));
  assert.ok(state.logs.some((l) => l.level === 'response'));
});

test('Failover scenario severs primary cable and reroutes strictly via LEO or Backup Cable', () => {
  const state = createInitialSimulationState();
  setSimulationScenario(state, 'failover');

  assert.equal(state.isPrimaryCableCut, true);
  assert.ok(state.logs.some((l) => l.level === 'alert'));

  let sawLeoRoute = false;
  let sawBackupRoute = false;

  for (let i = 0; i < 200; i++) {
    stepSimulation(state, 0.05);
    for (const pkt of state.packets) {
      assert.ok(
        !pkt.segments.includes('ixp-to-dc-primary'),
        'Failover packet must not traverse severed primary outbound cable'
      );
      assert.ok(
        !pkt.segments.includes('dc-to-ixp-primary'),
        'Failover packet must not traverse severed primary return cable'
      );
      if (pkt.segments.includes('ixp-to-leo')) sawLeoRoute = true;
      if (pkt.segments.includes('ixp-to-dc-backup')) sawBackupRoute = true;
    }
  }

  assert.equal(sawLeoRoute, true, 'Expected BGP reroute via LEO Satellite');
  assert.equal(sawBackupRoute, true, 'Expected BGP reroute via Backup Subsea Cable');
  assert.ok(state.logs.some((l) => l.level === 'reroute'));
});

test('Pause freezes simulation and speed multiplier scales packet progress', () => {
  const state = createInitialSimulationState();
  setSimulationScenario(state, 'normal');

  state.isPlaying = false;
  const beforeT = state.packets[0].t;
  const beforeTime = state.simTime;
  stepSimulation(state, 0.1);
  assert.equal(state.packets[0].t, beforeT);
  assert.equal(state.simTime, beforeTime);

  state.isPlaying = true;
  state.speed = 2.5;
  stepSimulation(state, 0.05);
  assert.ok(state.packets[0].t > beforeT);
  assert.ok(Math.abs(state.simTime - 0.125) < 1e-6);
});

test('Idle mode sustains bounded ambient packets across the network', () => {
  const state = createInitialSimulationState();
  setSimulationScenario(state, 'idle');

  for (let i = 0; i < 160; i++) {
    stepSimulation(state, 0.05);
    assert.ok(state.packets.length <= 18);
  }
  assert.ok(state.packets.length > 0, 'Idle mode should keep packets flowing');
});

test('ndcToScreen maps normalized device coordinates accurately to viewport pixels', () => {
  const center = ndcToScreen(0, 0, 0.2, 1440, 900);
  assert.equal(center.x, 720);
  assert.equal(center.y, 450);
  assert.equal(center.visible, true);

  const behindCamera = ndcToScreen(0, 0, 1.4, 1440, 900);
  assert.equal(behindCamera.visible, false);
});

test('buildPacketHeader produces accurate IP, protocol, decrementing TTL, and formatted code block', () => {
  const state = createInitialSimulationState();
  setSimulationScenario(state, 'normal');

  const dnsPkt = state.packets[0];
  const headerHop0 = buildPacketHeader(dnsPkt);
  assert.equal(headerHop0.sourceIp, '192.168.1.42');
  assert.equal(headerHop0.destinationIp, '1.1.1.1');
  assert.equal(headerHop0.protocol, 'UDP / DNS');
  assert.equal(headerHop0.ttl, 64);

  dnsPkt.segmentIndex = 2;
  const headerHop2 = buildPacketHeader(dnsPkt);
  assert.equal(headerHop2.ttl, 62);
  assert.equal(headerHop2.hopIndex, 3);

  const block = formatPacketHeaderBlock(headerHop2);
  assert.ok(block.includes('SOURCE_IP'));
  assert.ok(block.includes('DESTINATION_IP'));
  assert.ok(block.includes('PROTOCOL'));
  assert.ok(block.includes('TTL'));
  assert.ok(block.includes('1.1.1.1:53'));

  // Failover packet header
  setSimulationScenario(state, 'failover');
  const failoverHeader = buildPacketHeader(state.packets[0]);
  assert.ok(failoverHeader.protocol.includes('BGP'));
  assert.equal(failoverHeader.destinationIp, '93.184.216.34');
});

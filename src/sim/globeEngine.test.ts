import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGlobeRoutePoints,
  createGeodesicArcPoints,
  EARTH_RADIUS,
  formatLatLon,
  GLOBE_HUB_IDS,
  GLOBE_HUBS,
  GLOBE_LINKS,
  latLonToVec3,
} from './globeData';
import {
  buildGlobePacketHeader,
  createInitialGlobeState,
  setGlobeScenario,
  stepGlobeSimulation,
} from './globeEngine';

test('latLonToVec3 maps spherical coordinates accurately onto the Earth sphere', () => {
  const [nx, ny, nz] = latLonToVec3(90, 0, EARTH_RADIUS);
  assert.ok(Math.abs(ny - EARTH_RADIUS) < 1e-6);
  assert.ok(Math.hypot(nx, nz) < 1e-5);

  const [sx, sy, sz] = latLonToVec3(-90, 0, EARTH_RADIUS);
  assert.ok(Math.abs(sy + EARTH_RADIUS) < 1e-6);
  assert.ok(Math.hypot(sx, sz) < 1e-5);

  for (const id of GLOBE_HUB_IDS) {
    const hub = GLOBE_HUBS[id];
    const [x, y, z] = latLonToVec3(hub.lat, hub.lon, EARTH_RADIUS);
    const radius = Math.hypot(x, y, z);
    assert.ok(
      Math.abs(radius - EARTH_RADIUS) < 1e-5,
      `Hub ${id} radius mismatch: ${radius}`
    );
    assert.ok(hub.address.length > 10, `Hub ${id} must have a realistic address`);
    assert.ok(hub.city.length > 0);
    assert.ok(hub.country.length > 0);
  }
});

test('createGeodesicArcPoints stays above Earth surface and curves smoothly', () => {
  const pts = createGeodesicArcPoints(35.68, 139.65, 37.34, -121.89, EARTH_RADIUS, 1.4, 20);
  assert.equal(pts.length, 21);
  for (const [x, y, z] of pts) {
    const r = Math.hypot(x, y, z);
    assert.ok(r >= EARTH_RADIUS + 0.05, `Arc point clipped below surface: ${r}`);
  }
  const mid = pts[10];
  const midR = Math.hypot(mid[0], mid[1], mid[2]);
  assert.ok(midR > EARTH_RADIUS + 1.3, 'Midpoint should reach peak arc altitude');

  for (const link of GLOBE_LINKS) {
    const routePts = buildGlobeRoutePoints(link);
    assert.ok(routePts.length >= 20);
  }
  assert.equal(formatLatLon(-6.21, 106.85), '6.21° LS, 106.85° BT');
});

test('Globe normal scenario traverses Jakarta -> Tokyo DNS -> Ashburn Data Center -> Jakarta', () => {
  const state = createInitialGlobeState();
  setGlobeScenario(state, 'normal');

  const seenPhases = new Set<string>([state.normalPhase]);
  for (let i = 0; i < 400; i++) {
    stepGlobeSimulation(state, 0.05);
    seenPhases.add(state.normalPhase);
  }
  assert.ok(seenPhases.has('dns_query_out'));
  assert.ok(seenPhases.has('dns_query_return'));
  assert.ok(seenPhases.has('http_request'));
  assert.ok(seenPhases.has('response_data'));
});

test('Globe failover severs FASTER Trans-Pacific cable and reroutes via LEO or Eurasia', () => {
  const state = createInitialGlobeState();
  setGlobeScenario(state, 'failover');

  assert.equal(state.isPrimaryCableCut, true);
  let sawLeo = false;
  let sawEurasia = false;

  for (let i = 0; i < 240; i++) {
    stepGlobeSimulation(state, 0.05);
    for (const pkt of state.packets) {
      assert.ok(!pkt.segments.includes('tyo-to-sjc'));
      assert.ok(!pkt.segments.includes('sjc-to-tyo'));
      if (pkt.segments.includes('sgp-to-leo')) sawLeo = true;
      if (pkt.segments.includes('sgp-to-fra')) sawEurasia = true;
    }
  }
  assert.equal(sawLeo, true);
  assert.equal(sawEurasia, true);

  const header = buildGlobePacketHeader(state.packets[0]);
  assert.equal(header.sourceIp, GLOBE_HUBS.jakarta.ipRange);
  assert.ok(header.ttl > 0);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUTO_TOUR_STEP_SECONDS,
  buildScopePacketHeader,
  computeResponsiveDistanceScale,
  createInitialScopeState,
  getNextScopeId,
  NETWORK_SCOPES,
  SCOPE_IDS,
  setActiveScope,
  stepScopeSimulation,
} from './scopeData';

test('All 5 network scopes (PAN, LAN, CAN, MAN, WAN) exist in strictly increasing physical range order', () => {
  assert.deepEqual(SCOPE_IDS, ['pan', 'lan', 'can', 'man', 'wan']);
  let prevMax = 0;
  for (const id of SCOPE_IDS) {
    const spec = NETWORK_SCOPES[id];
    assert.ok(spec.title.length > 0);
    assert.ok(spec.rangeLabel.length > 0);
    assert.ok(spec.technologies.length >= 3);
    assert.ok(spec.devices.length >= 4);
    assert.ok(spec.routes.length >= 4);
    assert.ok(
      spec.rangeMetersMax > prevMax,
      `Expected ${id} max range (${spec.rangeMetersMax}) > previous (${prevMax})`
    );
    prevMax = spec.rangeMetersMax;
  }
});

test('Scope simulation steps packets smoothly and cycles Guided Auto-Tour from PAN through WAN', () => {
  const state = createInitialScopeState('pan');
  assert.equal(state.activeScope, 'pan');
  assert.ok(state.packets.length >= 4);

  const initialT = state.packets[0].t;
  stepScopeSimulation(state, 0.08);
  assert.ok(state.packets[0].t > initialT, 'Packet progress should advance while playing');

  state.autoTour = true;
  let transitions = 0;
  for (let i = 0; i < 100; i++) {
    const res = stepScopeSimulation(state, 0.1);
    if (res.scopeChangedTo) {
      transitions++;
      assert.equal(res.scopeChangedTo, 'lan');
      break;
    }
  }
  assert.equal(transitions, 1, `Auto-tour should advance after ${AUTO_TOUR_STEP_SECONDS}s`);
  assert.equal(getNextScopeId('wan'), 'pan');
});

test('Switching scopes updates logs and produces valid scope-specific packet headers', () => {
  const state = createInitialScopeState('pan');
  for (const scopeId of SCOPE_IDS) {
    setActiveScope(state, scopeId);
    assert.equal(state.activeScope, scopeId);
    assert.ok(state.packets.length >= 4);
    const header = buildScopePacketHeader(state.packets[0]);
    assert.ok(header.label.includes(NETWORK_SCOPES[scopeId].code));
    assert.ok(header.protocol.length > 0);
    assert.ok(header.ttl >= 1);
    assert.ok(header.currentSegment.includes('→'));
    assert.ok(header.payloadSizeBytes > 0);
  }
});

test('computeResponsiveDistanceScale pulls camera back smoothly on mobile portrait screens', () => {
  const desktop = computeResponsiveDistanceScale(1440, 900);
  const tablet = computeResponsiveDistanceScale(768, 1024);
  const mobile = computeResponsiveDistanceScale(390, 844);

  assert.equal(desktop, 1.0);
  assert.ok(tablet > desktop, 'Portrait tablet should pull back slightly');
  assert.ok(mobile > tablet && mobile <= 1.72, 'Portrait mobile should pull back within safe clamp');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { EARTH_RADIUS } from './globeData';
import {
  buildSubmarineCableSurfacePoints,
  MAJOR_SUBMARINE_CABLES,
} from './submarineCables';

test('MAJOR_SUBMARINE_CABLES defines 8 distinct iconic global ocean trunks', () => {
  assert.equal(MAJOR_SUBMARINE_CABLES.length, 8);
  const ids = new Set(MAJOR_SUBMARINE_CABLES.map((c) => c.id));
  assert.equal(ids.size, 8);
  for (const cable of MAJOR_SUBMARINE_CABLES) {
    assert.ok(cable.waypoints.length >= 5, `Cable ${cable.id} should have ocean-hugging waypoints`);
    assert.ok(cable.capacityTbps > 20, `Cable ${cable.id} should have realistic Tbps capacity`);
  }
});

test('buildSubmarineCableSurfacePoints hugs Earth ocean radius smoothly without clipping inside', () => {
  const targetRadius = EARTH_RADIUS + 0.036;
  for (const cable of MAJOR_SUBMARINE_CABLES) {
    const pts = buildSubmarineCableSurfacePoints(cable.waypoints, targetRadius, 8);
    assert.ok(pts.length > cable.waypoints.length * 4);
    for (const [x, y, z] of pts) {
      const r = Math.hypot(x, y, z);
      assert.ok(
        Math.abs(r - targetRadius) < 0.005,
        `Point radius ${r} should match surface radius ${targetRadius}`
      );
    }
  }
});

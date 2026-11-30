import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyClampedPan,
  computeScreenSpacePanDelta,
  createEmptyMoveInput,
  hasActiveMoveInput,
} from './cameraNavigation';

test('computeScreenSpacePanDelta translates accurately along screen right/up axes and normalizes diagonals', () => {
  const basis = {
    right: { x: 1, y: 0, z: 0 },
    up: { x: 0, y: 1, z: 0 },
  };

  const idle = createEmptyMoveInput();
  assert.equal(hasActiveMoveInput(idle), false);
  const zero = computeScreenSpacePanDelta(idle, basis, 12, 0.05);
  assert.deepEqual(zero, { x: 0, y: 0, z: 0 });

  const rightDelta = computeScreenSpacePanDelta(
    { up: false, down: false, left: false, right: true },
    basis,
    10,
    0.1
  );
  assert.ok(rightDelta.x > 0 && rightDelta.y === 0 && rightDelta.z === 0);

  const upDelta = computeScreenSpacePanDelta(
    { up: true, down: false, left: false, right: false },
    basis,
    10,
    0.1
  );
  assert.ok(upDelta.y > 0 && upDelta.x === 0);

  const diagDelta = computeScreenSpacePanDelta(
    { up: true, down: false, left: false, right: true },
    basis,
    10,
    0.1
  );
  const diagMag = Math.hypot(diagDelta.x, diagDelta.y);
  assert.ok(Math.abs(diagMag - rightDelta.x) < 1e-6, 'Diagonal pan speed must match cardinal speed');
});

test('applyClampedPan keeps camera target within bounds and moves camera synchronously', () => {
  const bounds = { minX: -10, maxX: 10, minY: -5, maxY: 12, minZ: -10, maxZ: 10 };
  const res = applyClampedPan(
    { x: 0, y: 5, z: 15 },
    { x: 8, y: 10, z: 0 },
    { x: 5, y: 5, z: 0 },
    bounds
  );

  assert.equal(res.nextTarget.x, 10);
  assert.equal(res.nextTarget.y, 12);
  // Camera moves by exact applied delta (+2 on X, +2 on Y) preserving viewing angle
  assert.equal(res.nextCamera.x, 2);
  assert.equal(res.nextCamera.y, 7);
  assert.equal(res.nextCamera.z, 15);
});

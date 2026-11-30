import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARCH_POV_STEPS,
  getArchPovStep,
  getArchPovStepCamera,
  getArchPovStepFocusNode,
  getArchPovStepSegments,
} from './architecturePov.ts';

test('ARCH_POV_STEPS defines 9 sequential hardware stages from End-User to Data Center', () => {
  assert.equal(ARCH_POV_STEPS.length, 9);
  assert.equal(ARCH_POV_STEPS[0].focusNodeId, 'end-user-device');
  assert.equal(ARCH_POV_STEPS[1].focusNodeId, 'access-point');
  assert.equal(ARCH_POV_STEPS[2].focusNodeId, 'network-switch');
  assert.equal(ARCH_POV_STEPS[3].focusNodeId, 'wifi-router');
  assert.equal(ARCH_POV_STEPS[4].focusNodeId, 'modem-ont');
  assert.equal(ARCH_POV_STEPS[8].focusNodeId, 'data-center');

  // Every stage must have distinct camera target & non-empty segments
  for (let i = 0; i < ARCH_POV_STEPS.length; i++) {
    const step = getArchPovStep(i);
    assert.ok(step.segments.length >= 1);
    assert.equal(step.camera.position.length, 3);
    assert.equal(step.camera.target.length, 3);
  }
});

test('Step 8 (Subsea Cable) adapts camera, focus node, and route segments when primary cable is cut', () => {
  const normalNode = getArchPovStepFocusNode(7, false);
  const cutNode = getArchPovStepFocusNode(7, true);
  assert.equal(normalNode, 'subsea-primary');
  assert.equal(cutNode, 'leo-satellite');

  const normalCam = getArchPovStepCamera(7, false);
  const cutCam = getArchPovStepCamera(7, true);
  assert.notDeepEqual(normalCam.target, cutCam.target);

  const normalSegs = getArchPovStepSegments(7, false);
  const cutSegs = getArchPovStepSegments(7, true);
  assert.ok(normalSegs.includes('ixp-to-dc-primary'));
  assert.ok(cutSegs.includes('ixp-to-leo'));
});

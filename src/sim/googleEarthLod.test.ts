import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAltitudeScaledSensitivity,
  computeCompassHeadingDeg,
  computeDynamicScaleBar,
  computeGlobeLodState,
  cullOverlappingLabels,
} from './googleEarthLod';

test('Space view hides borders & labels (opacity 0) and maximizes inner atmospheric haze', () => {
  const space = computeGlobeLodState(31.0, 10, true);
  assert.equal(space.lodTier, 'space');
  assert.equal(space.countryBorderOpacity, 0);
  assert.equal(space.provinceBorderOpacity, 0);
  assert.equal(space.countryLabelOpacity, 0);
  assert.equal(space.provinceLabelOpacity, 0);
  assert.equal(space.cityLabelOpacity, 0);
  assert.ok(space.innerHazeFactor > 0.95);
});

test('Regional and close zoom smoothly fade in borders (0.65 / 0.35), labels, and fade out inner haze', () => {
  const regional = computeGlobeLodState(19.0, 10, true);
  assert.ok(regional.countryBorderOpacity > 0.4 && regional.countryBorderOpacity <= 0.65);
  assert.ok(regional.countryLabelOpacity > 0.7);
  assert.ok(regional.cityLabelOpacity > 0.6);

  const close = computeGlobeLodState(13.0, 10, true);
  assert.equal(close.lodTier, 'close');
  assert.equal(close.countryBorderOpacity, 0.65);
  assert.equal(close.provinceBorderOpacity, 0.35);
  assert.equal(close.countryLabelOpacity, 1);
  assert.equal(close.provinceLabelOpacity, 1);
  assert.equal(close.cityLabelOpacity, 1);
  assert.ok(close.innerHazeFactor < 0.25, 'Inner blue haze should fade near surface');

  const disabled = computeGlobeLodState(13.0, 10, false);
  assert.equal(disabled.countryBorderOpacity, 0);
  assert.equal(disabled.provinceBorderOpacity, 0);
  assert.equal(disabled.countryLabelOpacity, 0);
});

test('Altitude-scaled sensitivity decreases smoothly on close zoom without reaching zero', () => {
  const spaceSens = computeAltitudeScaledSensitivity(36, 10);
  const midSens = computeAltitudeScaledSensitivity(22, 10);
  const closeSens = computeAltitudeScaledSensitivity(12, 10);

  assert.ok(spaceSens.rotateSpeed > midSens.rotateSpeed);
  assert.ok(midSens.rotateSpeed > closeSens.rotateSpeed);
  assert.ok(closeSens.rotateSpeed >= 0.14);
  assert.ok(spaceSens.zoomSpeed > closeSens.zoomSpeed);
  assert.ok(closeSens.zoomSpeed >= 0.32);
});

test('Dynamic cartographic scale bar adapts monotonically with camera altitude', () => {
  const far = computeDynamicScaleBar(34, 10, 42, 900);
  const mid = computeDynamicScaleBar(20, 10, 42, 900);
  const near = computeDynamicScaleBar(12.2, 10, 42, 900);

  assert.ok(far.km > mid.km);
  assert.ok(mid.km > near.km);
  assert.ok(far.label.endsWith('km'));
  assert.ok(near.widthPx >= 44 && near.widthPx <= 156);
});

test('Compass heading reads 0 when North is upright and rotates when tilted', () => {
  assert.equal(computeCompassHeadingDeg([1, 0, 0], [0, 1, 0]), 0);
  const rotated90 = computeCompassHeadingDeg([0, 1, 0], [-1, 0, 0]);
  assert.equal(rotated90, 90);
});

test('Collision culling keeps higher-priority labels and drops overlapping lower-priority labels', () => {
  const kept = cullOverlappingLabels([
    { id: 'country-id', x: 500, y: 400, width: 90, height: 20, priority: 100, opacity: 1 },
    { id: 'city-jkt', x: 510, y: 404, width: 70, height: 18, priority: 60, opacity: 1 },
    { id: 'city-sg', x: 640, y: 400, width: 70, height: 18, priority: 80, opacity: 1 },
    { id: 'hidden', x: 100, y: 100, width: 60, height: 18, priority: 90, opacity: 0 },
  ]);

  assert.equal(kept.has('country-id'), true);
  assert.equal(kept.has('city-jkt'), false);
  assert.equal(kept.has('city-sg'), true);
  assert.equal(kept.has('hidden'), false);
});

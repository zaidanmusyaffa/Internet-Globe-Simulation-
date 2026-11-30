import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSunPositionFromAzimuth,
  dayHourToSunAzimuthDeg,
  DEFAULT_GLOBE_LAYERS,
  DEFAULT_GLOBE_SUN_AZIMUTH_DEG,
  getGlobeRenderProfile,
  getLandmarkSurfacePosition,
  GLOBE_LANDMARK_IDS,
  GLOBE_LANDMARKS,
  sunAzimuthDegToDayHour,
} from './globeLandmarks';
import { EARTH_RADIUS, GLOBE_CAMERA_PRESETS } from './globeData';

test('getGlobeRenderProfile enforces 128x128 desktop and 64x64 / 1.5 DPR cap on mobile', () => {
  const desktop = getGlobeRenderProfile(1440, false, false, 2.5);
  assert.equal(desktop.isMobile, false);
  assert.equal(desktop.earthSegments, 128);
  assert.equal(desktop.pixelRatio, 2);

  const mobile = getGlobeRenderProfile(390, true, false, 3);
  assert.equal(mobile.isMobile, true);
  assert.equal(mobile.earthSegments, 64);
  assert.equal(mobile.pixelRatio, 1.5);

  const software = getGlobeRenderProfile(1440, false, true, 2);
  assert.equal(software.earthSegments, 128);
  assert.equal(software.pixelRatio, 1);
});

test('GLOBE_LANDMARKS includes key Europe, Africa, Middle East, and Greenland hotspots on Earth surface', () => {
  assert.ok(GLOBE_LANDMARK_IDS.includes('sahara-desert'));
  assert.ok(GLOBE_LANDMARK_IDS.includes('european-alps'));
  assert.ok(GLOBE_LANDMARK_IDS.includes('nile-delta'));
  assert.ok(GLOBE_LANDMARK_IDS.includes('greenland-ice'));
  assert.equal(DEFAULT_GLOBE_LAYERS.clouds, true);
  assert.equal(DEFAULT_GLOBE_LAYERS.atmosphere, true);
  assert.equal(DEFAULT_GLOBE_LAYERS.landmarks, true);
  assert.equal(DEFAULT_GLOBE_LAYERS.starfield, true);

  for (const id of GLOBE_LANDMARK_IDS) {
    const lm = GLOBE_LANDMARKS[id];
    assert.ok(lm.summary.length > 20);
    const [x, y, z] = getLandmarkSurfacePosition(id, 0);
    const r = Math.hypot(x, y, z);
    assert.ok(Math.abs(r - EARTH_RADIUS) < 1e-6);
  }
});

test('computeSunPositionFromAzimuth maintains orbital distance and round-trips with day hours', () => {
  const [x, y, z] = computeSunPositionFromAzimuth(DEFAULT_GLOBE_SUN_AZIMUTH_DEG, 22, 42);
  const dist = Math.hypot(x, y, z);
  assert.ok(Math.abs(dist - 42) < 1e-6);
  // Default sun angle (46°E, 22°N) sits in positive X / positive Y hemisphere illuminating Europe & Africa
  assert.ok(x > 20);
  assert.ok(y > 10);

  const hr = sunAzimuthDegToDayHour(DEFAULT_GLOBE_SUN_AZIMUTH_DEG);
  const roundTripped = dayHourToSunAzimuthDeg(hr);
  assert.ok(Math.abs(roundTripped - DEFAULT_GLOBE_SUN_AZIMUTH_DEG) < 0.01);
});

test('GLOBE_CAMERA_PRESETS defaults to Reference View: Europe & Africa and includes Mediterranean Close-Up & Full Globe', () => {
  assert.equal(GLOBE_CAMERA_PRESETS[0].id, 'europe-africa');
  assert.ok(GLOBE_CAMERA_PRESETS.some((p) => p.id === 'mediterranean'));
  assert.ok(GLOBE_CAMERA_PRESETS.some((p) => p.id === 'global'));
});

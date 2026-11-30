import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DAY_NIGHT_PRESETS,
  evaluateDayNightLighting,
  formatClockTime,
  normalizeDayHour,
  stepDayNightTime,
} from './dayNightCycle.ts';

test('normalizeDayHour wraps negative and overflow hours into [0, 24)', () => {
  assert.equal(normalizeDayHour(25.5), 1.5);
  assert.equal(normalizeDayHour(-2), 22);
  assert.equal(normalizeDayHour(0), 0);
});

test('stepDayNightTime advances time when running and freezes when paused', () => {
  const advanced = stepDayNightTime(12.0, 0.2, false, 1.0);
  assert.ok(Math.abs(advanced - 12.2) < 1e-6);

  const paused = stepDayNightTime(12.0, 0.2, true, 1.0);
  assert.equal(paused, 12.0);
});

test('formatClockTime produces zero-padded 24h HH:MM strings', () => {
  assert.equal(formatClockTime(6.25), '06:15');
  assert.equal(formatClockTime(18.5), '18:30');
  assert.equal(formatClockTime(0), '00:00');
});

test('evaluateDayNightLighting produces distinct phases, normalized sunDir, and higher night city lights', () => {
  const noon = evaluateDayNightLighting(12.5);
  const dusk = evaluateDayNightLighting(18.2);
  const night = evaluateDayNightLighting(23.5);
  const dawn = evaluateDayNightLighting(6.25);

  assert.equal(noon.phase, 'day');
  assert.equal(dusk.phase, 'dusk');
  assert.equal(night.phase, 'night');
  assert.equal(dawn.phase, 'dawn');

  // Sun direction should always be unit length
  for (const state of [noon, dusk, night, dawn]) {
    const len = Math.hypot(state.sunDir[0], state.sunDir[1], state.sunDir[2]);
    assert.ok(Math.abs(len - 1) < 1e-5, `Expected unit vector, got ${len}`);
  }

  // Daytime should be brighter than deep night, while Globe city lights shine brighter at night
  assert.ok(noon.keyIntensity > night.keyIntensity);
  assert.ok(night.globeCityLightIntensity > noon.globeCityLightIntensity);
  assert.ok(dusk.twilightFactor > noon.twilightFactor);
  assert.equal(night.isMoonActive, true);
  assert.equal(noon.isMoonActive, false);
  assert.notEqual(noon.fogHex, night.fogHex);
  assert.notEqual(dusk.fogHex, noon.fogHex);
  assert.equal(DAY_NIGHT_PRESETS.length, 4);
});

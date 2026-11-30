import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_STARFIELD_CONFIG,
  generateRealisticStarfield,
} from './starfieldGenerator';

test('generateRealisticStarfield allocates exact typed-array buffers within celestial shell bounds', () => {
  const sf = generateRealisticStarfield();
  assert.equal(sf.count, DEFAULT_STARFIELD_CONFIG.count);
  assert.equal(sf.positions.length, sf.count * 3);
  assert.equal(sf.colors.length, sf.count * 3);
  assert.equal(sf.sizes.length, sf.count);
  assert.equal(sf.intensities.length, sf.count);
  assert.equal(sf.twinklePhases.length, sf.count);

  for (let i = 0; i < sf.count; i++) {
    const x = sf.positions[i * 3];
    const y = sf.positions[i * 3 + 1];
    const z = sf.positions[i * 3 + 2];
    const r = Math.hypot(x, y, z);
    assert.ok(
      r >= DEFAULT_STARFIELD_CONFIG.minRadius - 1e-3 &&
        r <= DEFAULT_STARFIELD_CONFIG.maxRadius + 1e-3,
      `Star ${i} radius ${r} out of expected celestial shell`
    );
  }
});

test('generateRealisticStarfield produces power-law randomized star sizes and intensities', () => {
  const sf = generateRealisticStarfield({ count: 2400 });

  let minSize = Infinity;
  let maxSize = -Infinity;
  let fineCount = 0;
  let brightCount = 0;
  let minIntensity = Infinity;
  let maxIntensity = -Infinity;

  for (let i = 0; i < sf.count; i++) {
    const s = sf.sizes[i];
    const inten = sf.intensities[i];
    if (s < minSize) minSize = s;
    if (s > maxSize) maxSize = s;
    if (s < 2.0) fineCount++;
    if (s > 3.2) brightCount++;
    if (inten < minIntensity) minIntensity = inten;
    if (inten > maxIntensity) maxIntensity = inten;
  }

  // Genuine randomized spread without oversized cartoony circles
  assert.ok(minSize >= 1.2 && minSize < 1.35);
  assert.ok(maxSize > 3.5 && maxSize <= DEFAULT_STARFIELD_CONFIG.maxSizePx + 1e-4);
  // Astronomical skew: majority are fine pinpoints, smaller subset are bright stars
  assert.ok(fineCount > sf.count * 0.55, 'Majority of stars should be fine pinpoints');
  assert.ok(brightCount > 10 && brightCount < sf.count * 0.2, 'Rare bright navigation stars should exist');

  // Realistic intensity range
  assert.ok(minIntensity >= 0.15 && minIntensity < 0.35);
  assert.ok(maxIntensity > 0.85 && maxIntensity <= 1.0);
});

test('generateRealisticStarfield uses subtle non-cartoony stellar colors and deterministic seeding', () => {
  const a = generateRealisticStarfield({ count: 500, seed: 42 });
  const b = generateRealisticStarfield({ count: 500, seed: 42 });
  const c = generateRealisticStarfield({ count: 500, seed: 99 });

  assert.deepEqual(Array.from(a.positions), Array.from(b.positions));
  assert.deepEqual(Array.from(a.sizes), Array.from(b.sizes));
  assert.notDeepEqual(Array.from(a.positions.slice(0, 12)), Array.from(c.positions.slice(0, 12)));

  // Every star color stays natural and unsaturated (all RGB channels >= 0.75)
  for (let i = 0; i < a.count; i++) {
    const r = a.colors[i * 3];
    const g = a.colors[i * 3 + 1];
    const bl = a.colors[i * 3 + 2];
    assert.ok(r >= 0.75 && g >= 0.75 && bl >= 0.75, 'Star colors must remain natural near-white tints');
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeRayleighAtmosphereParams,
  evaluateRayleighPhase,
  evaluateRayleighTransmittance,
  RAYLEIGH_BETA_RGB,
} from './rayleighAtmosphere';

test('RAYLEIGH_BETA_RGB follows physical 1/lambda^4 wavelength ordering (Blue > Green > Red)', () => {
  const [r, g, b] = RAYLEIGH_BETA_RGB;
  assert.ok(b > g && g > r && r > 0);
  assert.ok(b / r >= 3.0, 'Blue should scatter at least 3x more strongly than red');
});

test('evaluateRayleighPhase peaks along forward/backward scatter and stays within [0.75, 1.5]', () => {
  const forward = evaluateRayleighPhase(1.0);
  const perp = evaluateRayleighPhase(0.0);
  const back = evaluateRayleighPhase(-1.0);
  assert.equal(forward, 1.5);
  assert.equal(perp, 0.75);
  assert.equal(back, 1.5);
  assert.ok(evaluateRayleighPhase(0.5) > perp && evaluateRayleighPhase(0.5) < forward);
});

test('evaluateRayleighTransmittance shifts warmer near terminator and attenuates on night side', () => {
  const noon = evaluateRayleighTransmittance(0.95);
  const twilight = evaluateRayleighTransmittance(0.02);
  const night = evaluateRayleighTransmittance(-0.45);

  // At twilight, red transmits more strongly relative to blue than at noon (sunset reddening)
  const noonRedToBlue = noon[0] / Math.max(1e-4, noon[2]);
  const twilightRedToBlue = twilight[0] / Math.max(1e-4, twilight[2]);
  assert.ok(twilightRedToBlue > noonRedToBlue * 1.4, 'Terminator grazing path should redden relative to noon');

  // Night side falls cleanly to zero
  assert.equal(night[0], 0);
  assert.equal(night[1], 0);
  assert.equal(night[2], 0);
});

test('computeRayleighAtmosphereParams transitions sky tint and haze smoothly from space to ground', () => {
  const space = computeRayleighAtmosphereParams(31.0, 10);
  const mid = computeRayleighAtmosphereParams(20.0, 10);
  const ground = computeRayleighAtmosphereParams(12.6, 10);

  assert.equal(space.altitudeNorm, 1);
  assert.ok(mid.altitudeNorm > 0.2 && mid.altitudeNorm < 0.8);
  assert.equal(ground.altitudeNorm, 0);

  // Space has subtle orbital veil & surface scatter; ground clears overhead veil cleanly
  assert.ok(space.orbitalVeilStrength > 0.03);
  assert.equal(ground.orbitalVeilStrength, 0);
  assert.ok(space.surfaceScatterStrength > 0.025);
  assert.equal(ground.surfaceScatterStrength, 0);

  // Ground-approach sky tint lightens toward airy terrestrial sky blue vs deeper orbital azure
  assert.ok(ground.zenithTintRgb[0] > space.zenithTintRgb[0]);
  assert.ok(ground.zenithTintRgb[1] > space.zenithTintRgb[1]);
  assert.ok(ground.horizonTintRgb[0] > space.horizonTintRgb[0]);

  // Tangential Fresnel limb stays subtly active at ground approach for realistic horizon sky
  assert.ok(ground.innerFresnelStrength > 0.3 && space.innerFresnelStrength > ground.innerFresnelStrength);
  assert.ok(ground.outerRimStrength > 0.5 && space.outerRimStrength > ground.outerRimStrength);
});

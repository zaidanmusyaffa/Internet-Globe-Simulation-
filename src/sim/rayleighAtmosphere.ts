import { clamp01, GLOBE_MIN_DISTANCE, smoothstep } from './googleEarthLod';

/**
 * Normalized physical Rayleigh scattering coefficients proportional to 1 / lambda^4
 * for Earth's nitrogen-oxygen atmosphere (R ~650nm, G ~530nm, B ~440nm).
 * Blue scatters ~3.5x-5x more intensely than red.
 */
export const RAYLEIGH_BETA_RGB: readonly [number, number, number] = [0.285, 0.575, 1.0];

export interface RayleighAtmosphereParams {
  /** 0 = close ground approach, 1 = deep orbital space view */
  altitudeNorm: number;
  /** Zenith / overhead atmospheric scattering blue tint (deep orbital blue -> airy sky blue near ground) */
  zenithTintRgb: [number, number, number];
  /** Horizon / grazing limb scattering tint (luminous orbital cyan-blue -> pale lower-atmosphere sky) */
  horizonTintRgb: [number, number, number];
  /** Warm sunset/twilight Rayleigh long-path transmittance tint near terminator */
  twilightTintRgb: [number, number, number];
  /** Inner surface haze Fresnel opacity multiplier */
  innerFresnelStrength: number;
  /** Overhead orbital Rayleigh veil (present from space, clears to 0 near ground so terrain stays razor sharp) */
  orbitalVeilStrength: number;
  /** Outer horizon rim glow opacity multiplier */
  outerRimStrength: number;
  /** Earth surface aerial-perspective blue shift from orbit (0 on ground approach) */
  surfaceScatterStrength: number;
  /** Terminator twilight warmth intensity (subtle orbital sunset band along grazing sun limb) */
  twilightWeight: number;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpRgb(
  ground: readonly [number, number, number],
  space: readonly [number, number, number],
  t: number
): [number, number, number] {
  return [
    Number(lerp(ground[0], space[0], t).toFixed(4)),
    Number(lerp(ground[1], space[1], t).toFixed(4)),
    Number(lerp(ground[2], space[2], t).toFixed(4)),
  ];
}

/**
 * Evaluates normalized Rayleigh phase function:
 * P_R(theta) = 0.75 * (1 + cos^2(theta)), ranging cleanly over [0.75, 1.5].
 */
export function evaluateRayleighPhase(cosTheta: number): number {
  const c = Math.max(-1, Math.min(1, cosTheta));
  return 0.75 * (1 + c * c);
}

/**
 * Evaluates optical-depth wavelength transmittance across a grazing sun angle (sunDot = dot(N, L)):
 * - Noon (sunDot -> 1): short path, high blue & green transmittance
 * - Terminator (sunDot ~ 0): long slant airmass attenuates blue faster than red, producing subtle warm twilight
 * - Deep night (sunDot < -0.28): near-zero direct solar transmittance
 */
export function evaluateRayleighTransmittance(
  sunDot: number
): [number, number, number] {
  const dayMask = smoothstep(-0.28, 0.25, sunDot);
  // Slant optical path increases dramatically near the grazing terminator
  const slantPath = 1.0 / (Math.max(0.06, sunDot + 0.24) + 0.14);
  const opticalDepth = Math.min(4.2, slantPath * 0.42);
  return [
    Number((Math.exp(-RAYLEIGH_BETA_RGB[0] * opticalDepth) * dayMask).toFixed(4)),
    Number((Math.exp(-RAYLEIGH_BETA_RGB[1] * opticalDepth) * dayMask).toFixed(4)),
    Number((Math.exp(-RAYLEIGH_BETA_RGB[2] * opticalDepth) * dayMask).toFixed(4)),
  ];
}

/**
 * Computes physically-motivated Rayleigh scattering atmosphere parameters driven by camera altitude.
 *
 * - Space View (distance >= 28): Deep cobalt-azure Rayleigh blue tint (#428bf5 -> #8bd0ff),
 *   soft orbital Rayleigh veil across the sunlit disc, crisp tight exosphere horizon rim.
 * - Mid-Altitude Descent (16..28): Orbital veil smoothly recedes so terrain & bathymetry sharpen,
 *   while the horizon shifts gently toward lighter sky blue.
 * - Ground Approach (distance -> GLOBE_MIN_DISTANCE): Overhead haze clears cleanly (~0),
 *   leaving a pale, airy terrestrial sky-blue horizon mist along tangential viewing angles.
 */
export function computeRayleighAtmosphereParams(
  cameraDistance: number,
  earthRadius: number = 10
): RayleighAtmosphereParams {
  const minDist = earthRadius + (GLOBE_MIN_DISTANCE - 10);
  const spaceDist = earthRadius + 20.0; // ~30.0 units = full orbital Space View
  const rawAlt = clamp01((cameraDistance - minDist) / Math.max(0.5, spaceDist - minDist));
  // Smooth ease-in-out curve for natural space-to-ground optical sky transition
  const altitudeNorm = smoothstep(0, 1, rawAlt);

  // Ground-approach airy terrestrial sky blue -> Deep orbital Rayleigh cobalt-azure
  const zenithTintRgb = lerpRgb([0.38, 0.72, 1.0], [0.16, 0.46, 0.98], altitudeNorm);
  // Pale terrestrial horizon mist -> Luminous orbital cyan-azure limb
  const horizonTintRgb = lerpRgb([0.74, 0.91, 1.0], [0.46, 0.80, 1.0], altitudeNorm);
  // Physical sunset/twilight amber-coral Rayleigh long-path transmittance along terminator
  const twilightTintRgb = lerpRgb([0.98, 0.56, 0.26], [0.95, 0.46, 0.18], altitudeNorm);

  // Subtle overhead orbital veil preserves crisp deep oceans in space and clears to 0 near ground
  const orbitalVeilStrength = Number((0.042 * smoothstep(0.18, 0.95, altitudeNorm)).toFixed(4));
  // Tangential Fresnel limb remains active at low altitude (terrestrial horizon sky),
  // intensifying along the planetary curvature from orbit
  const innerFresnelStrength = Number((0.38 + 0.40 * altitudeNorm).toFixed(4));
  // Outer BackSide exosphere halo is crisp in orbit and softens gently near ground
  const outerRimStrength = Number((0.64 + 0.50 * altitudeNorm).toFixed(4));
  // Linear-calibrated subtle surface aerial perspective in space -> 0 near ground
  const surfaceScatterStrength = Number((0.036 * smoothstep(0.14, 0.92, altitudeNorm)).toFixed(4));
  // Realistic grazing twilight sunset tint along terminator (stronger near low-altitude horizon)
  const twilightWeight = Number((0.58 - 0.14 * altitudeNorm).toFixed(4));

  return {
    altitudeNorm: Number(altitudeNorm.toFixed(4)),
    zenithTintRgb,
    horizonTintRgb,
    twilightTintRgb,
    innerFresnelStrength,
    orbitalVeilStrength,
    outerRimStrength,
    surfaceScatterStrength,
    twilightWeight,
  };
}

export interface StarfieldConfig {
  /** Total number of stars in the celestial sphere */
  count: number;
  /** Minimum spherical distance from globe center (safely beyond max camera distance) */
  minRadius: number;
  /** Maximum spherical distance from globe center */
  maxRadius: number;
  /** Fraction of stars gently concentrated along a tilted galactic band (0..1) */
  galacticBandRatio: number;
  /** Minimum logical CSS-pixel size for faint background pinpoints */
  minSizePx: number;
  /** Maximum logical CSS-pixel size for rare bright navigation stars */
  maxSizePx: number;
  /** Minimum luminous intensity (0..1) */
  minIntensity: number;
  /** Maximum luminous intensity (0..1) */
  maxIntensity: number;
  /** Deterministic PRNG seed */
  seed: number;
}

export interface StarfieldBuffers {
  count: number;
  positions: Float32Array;
  colors: Float32Array;
  sizes: Float32Array;
  intensities: Float32Array;
  twinklePhases: Float32Array;
}

export const DEFAULT_STARFIELD_CONFIG: StarfieldConfig = {
  count: 5600,
  minRadius: 105,
  maxRadius: 215,
  galacticBandRatio: 0.32,
  minSizePx: 1.25,
  maxSizePx: 4.5,
  minIntensity: 0.28,
  maxIntensity: 1.0,
  seed: 20261130,
};

/**
 * Deterministic Mulberry32 PRNG — produces independent, uncorrelated uniform samples in [0, 1).
 */
function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Realistic blackbody stellar spectral classes (very subtle, non-cartoony unsaturated tints):
 * O/B blue-white, A cool-white, F pure white, G warm ivory, K pale amber-cream.
 */
const STELLAR_SPECTRA: readonly { weight: number; rgb: readonly [number, number, number] }[] = [
  { weight: 0.14, rgb: [0.80, 0.89, 1.0] },   // B/A blue-white
  { weight: 0.26, rgb: [0.92, 0.96, 1.0] },   // A/F cool white
  { weight: 0.34, rgb: [1.0, 1.0, 1.0] },     // F pure white
  { weight: 0.17, rgb: [1.0, 0.97, 0.90] },   // G solar warm white
  { weight: 0.09, rgb: [1.0, 0.91, 0.78] },   // K subtle pale amber
];

function sampleStellarColor(u: number): readonly [number, number, number] {
  let acc = 0;
  for (let i = 0; i < STELLAR_SPECTRA.length; i++) {
    acc += STELLAR_SPECTRA[i].weight;
    if (u <= acc) {
      return STELLAR_SPECTRA[i].rgb;
    }
  }
  return STELLAR_SPECTRA[2].rgb;
}

/**
 * Generates an astronomically realistic, non-cartoony deep-space starfield with:
 * - True spherical uniform distribution + subtle tilted Milky Way band (zero polar pinching)
 * - Power-law randomized star sizes (mostly fine pinpoints, occasional bright stars)
 * - Randomized star intensities softly correlated with magnitude
 * - Subtle realistic blackbody spectral star colors
 */
export function generateRealisticStarfield(
  overrides?: Partial<StarfieldConfig>
): StarfieldBuffers {
  const cfg: StarfieldConfig = { ...DEFAULT_STARFIELD_CONFIG, ...overrides };
  const count = Math.max(1, Math.floor(cfg.count));
  const rand = createMulberry32(cfg.seed);

  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const intensities = new Float32Array(count);
  const twinklePhases = new Float32Array(count);

  const tiltRad = 0.62; // ~35.5° galactic plane inclination
  const cosTilt = Math.cos(tiltRad);
  const sinTilt = Math.sin(tiltRad);
  const yawRad = 0.42;
  const cosYaw = Math.cos(yawRad);
  const sinYaw = Math.sin(yawRad);

  const radiusSpan = Math.max(1, cfg.maxRadius - cfg.minRadius);
  const sizeSpan = Math.max(0.1, cfg.maxSizePx - cfg.minSizePx);
  const intensitySpan = Math.max(0.05, cfg.maxIntensity - cfg.minIntensity);

  for (let i = 0; i < count; i++) {
    const inBand = rand() < cfg.galacticBandRatio;
    const theta = rand() * Math.PI * 2;

    // Uniform cos(phi) on full sphere vs Gaussian-like narrow spread around galactic equator
    let cosPhi: number;
    if (inBand) {
      // Sum of 3 uniforms approximates a smooth bell curve concentrated along the galactic plane
      const gaussianApprox = (rand() + rand() + rand() - 1.5) * 0.24;
      cosPhi = Math.max(-0.98, Math.min(0.98, gaussianApprox));
    } else {
      cosPhi = 2 * rand() - 1;
    }
    const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
    const dist = cfg.minRadius + rand() * radiusSpan;

    let sx = dist * sinPhi * Math.cos(theta);
    let sy = dist * cosPhi;
    let sz = dist * sinPhi * Math.sin(theta);

    if (inBand) {
      // Tilt and yaw the galactic band organically across the celestial sphere
      const ty = sy * cosTilt - sz * sinTilt;
      const tz = sy * sinTilt + sz * cosTilt;
      const rx = sx * cosYaw + tz * sinYaw;
      const rz = -sx * sinYaw + tz * cosYaw;
      sx = rx;
      sy = ty;
      sz = rz;
    }

    positions[i * 3] = sx;
    positions[i * 3 + 1] = sy;
    positions[i * 3 + 2] = sz;

    // Power-law astronomical magnitude distribution:
    // ~75% delicate faint pinpoints, ~20% medium stars, ~5% crisp bright navigation stars
    const rawMag = rand();
    const sizeCurve = Math.pow(rawMag, 3.15);
    const sizePx = cfg.minSizePx + sizeCurve * sizeSpan;
    sizes[i] = sizePx;

    // Independent intensity jitter softly coupled with visual magnitude
    const intensityNoise = rand();
    const intensityCurve = Math.pow(rawMag, 1.45) * 0.72 + intensityNoise * 0.28;
    const clampedIntensity = Math.min(
      cfg.maxIntensity,
      Math.max(cfg.minIntensity, cfg.minIntensity + intensityCurve * intensitySpan)
    );
    // Faint Milky Way dust-band stars are slightly softer so the band looks subtle, not noisy
    intensities[i] = inBand ? clampedIntensity * (0.76 + rand() * 0.24) : clampedIntensity;

    const [r, g, b] = sampleStellarColor(rand());
    colors[i * 3] = r;
    colors[i * 3 + 1] = g;
    colors[i * 3 + 2] = b;

    twinklePhases[i] = rand() * Math.PI * 2;
  }

  return {
    count,
    positions,
    colors,
    sizes,
    intensities,
    twinklePhases,
  };
}

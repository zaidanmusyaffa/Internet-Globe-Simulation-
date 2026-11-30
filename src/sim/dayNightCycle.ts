/**
 * Pure dynamic day/night light-cycle evaluation for 3D environments.
 * Computes smooth solar/lunar orbital direction, key/hemisphere/rim light
 * colors & intensities, atmospheric fog/sky tinting, and Globe night-light gain
 * from a continuous 24-hour clock value [0, 24).
 */

export type DayNightPhaseId = 'dawn' | 'day' | 'dusk' | 'night';

export interface DayNightPreset {
  id: DayNightPhaseId;
  label: string;
  timeHours: number;
}

export const DAY_NIGHT_PRESETS: readonly DayNightPreset[] = [
  { id: 'dawn', label: 'Fajar', timeHours: 6.25 },
  { id: 'day', label: 'Siang', timeHours: 12.5 },
  { id: 'dusk', label: 'Senja', timeHours: 18.2 },
  { id: 'night', label: 'Malam', timeHours: 23.25 },
];

export const DEFAULT_DAY_NIGHT_HOUR = 14.5;
/** Default simulation speed: ~0.42 simulated hours per real second (~57s full 24h cycle). */
export const DEFAULT_DAY_NIGHT_SPEED = 0.42;

export interface RgbTuple {
  r: number;
  g: number;
  b: number;
}

export interface DayNightLighting {
  timeHours: number;
  phase: DayNightPhaseId;
  phaseLabel: string;
  clockText: string;
  /** Normalized elevation of sun in [-1, 1] (-1 = midnight nadir, +1 = noon zenith). */
  sunElevation: number;
  /** 0 at full night, 1 at full midday. */
  dayFactor: number;
  /** 0 at full midday, 1 at deep night (drives Globe city lights & dark contrast). */
  nightFactor: number;
  /** 0 away from horizon, 1 right at sunrise/sunset. */
  twilightFactor: number;
  /** Unit direction vector toward active primary celestial light (sun by day, moon by night). */
  sunDir: [number, number, number];
  /** Orbital angle in radians for Globe directional sunlight (full 360-degree sweep). */
  globeSunAngleRad: number;
  /** Architecture/Scope background & fog hex colors. */
  skyBgHex: number;
  fogHex: number;
  fogDensity: number;
  /** Directional key light color & intensity. */
  keyColorHex: number;
  keyIntensity: number;
  /** Hemisphere fill colors & intensity. */
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensity: number;
  /** Rim light color & intensity. */
  rimColorHex: number;
  rimIntensity: number;
  /** Globe shader & material dynamic targets. */
  globeSunIntensity: number;
  globeSunColorHex: number;
  globeHemiIntensity: number;
  globeCityLightIntensity: number;
  globeAtmoInnerRgb: RgbTuple;
  globeAtmoOuterRgb: RgbTuple;
  globeAtmoOpacity: number;
  /** Celestial orb position on sky dome (scaled in scene units by caller) and color. */
  celestialColorHex: number;
  isMoonActive: boolean;
}

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function hexToRgb(hex: number): RgbTuple {
  return {
    r: ((hex >> 16) & 255) / 255,
    g: ((hex >> 8) & 255) / 255,
    b: (hex & 255) / 255,
  };
}

function rgbToHex(rgb: RgbTuple): number {
  const r = Math.round(clamp01(rgb.r) * 255);
  const g = Math.round(clamp01(rgb.g) * 255);
  const b = Math.round(clamp01(rgb.b) * 255);
  return (r << 16) | (g << 8) | b;
}

function lerpRgb(a: RgbTuple, b: RgbTuple, t: number): RgbTuple {
  const k = clamp01(t);
  return {
    r: lerp(a.r, b.r, k),
    g: lerp(a.g, b.g, k),
    b: lerp(a.b, b.b, k),
  };
}

function lerpHex(hexA: number, hexB: number, t: number): number {
  return rgbToHex(lerpRgb(hexToRgb(hexA), hexToRgb(hexB), t));
}

export function normalizeDayHour(timeHours: number): number {
  if (!Number.isFinite(timeHours)) return DEFAULT_DAY_NIGHT_HOUR;
  const wrapped = timeHours % 24;
  return wrapped < 0 ? wrapped + 24 : wrapped;
}

export function stepDayNightTime(
  timeHours: number,
  dtSec: number,
  isPaused: boolean,
  hoursPerSec: number = DEFAULT_DAY_NIGHT_SPEED,
): number {
  const base = normalizeDayHour(timeHours);
  if (isPaused || !Number.isFinite(dtSec) || dtSec <= 0) {
    return base;
  }
  const safeDt = Math.min(dtSec, 0.25);
  return normalizeDayHour(base + safeDt * hoursPerSec);
}

export function formatClockTime(timeHours: number): string {
  const normalized = normalizeDayHour(timeHours);
  const totalMinutes = Math.floor(normalized * 60 + 0.0001) % (24 * 60);
  const hh = Math.floor(totalMinutes / 60);
  const mm = totalMinutes % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function getDayNightPhase(timeHours: number): { id: DayNightPhaseId; label: string } {
  const h = normalizeDayHour(timeHours);
  if (h >= 5.0 && h < 8.0) return { id: 'dawn', label: 'Fajar' };
  if (h >= 8.0 && h < 16.75) return { id: 'day', label: 'Siang' };
  if (h >= 16.75 && h < 19.75) return { id: 'dusk', label: 'Senja' };
  return { id: 'night', label: 'Malam' };
}

// Curated palette anchors keeping dark high-tech legibility while delivering dramatic atmosphere shifts
const SKY_NIGHT = 0x020612;
const SKY_DAWN = 0x161b33;
const SKY_DAY = 0x0c1e38;
const SKY_DUSK = 0x1f1428;

const FOG_NIGHT = 0x030816;
const FOG_DAWN = 0x26243d;
const FOG_DAY = 0x10294a;
const FOG_DUSK = 0x2f1b2c;

const KEY_NIGHT = 0x7da4e8;
const KEY_DAWN = 0xffb17a;
const KEY_DAY = 0xfff5e4;
const KEY_DUSK = 0xff7b4d;

const HEMI_SKY_NIGHT = 0x243b6b;
const HEMI_SKY_DAWN = 0x9479a6;
const HEMI_SKY_DAY = 0x7dd3fc;
const HEMI_SKY_DUSK = 0xc96b5c;

const HEMI_GND_NIGHT = 0x050914;
const HEMI_GND_DAWN = 0x1e1624;
const HEMI_GND_DAY = 0x102238;
const HEMI_GND_DUSK = 0x1c1220;

const RIM_NIGHT = 0x38bdf8;
const RIM_DAWN = 0xf472b6;
const RIM_DAY = 0x60a5fa;
const RIM_DUSK = 0xfb923c;

const ATMO_INNER_DAY: RgbTuple = { r: 0.42, g: 0.78, b: 1.0 };
const ATMO_INNER_TWILIGHT: RgbTuple = { r: 0.96, g: 0.56, b: 0.34 };
const ATMO_INNER_NIGHT: RgbTuple = { r: 0.16, g: 0.34, b: 0.72 };

const ATMO_OUTER_DAY: RgbTuple = { r: 0.22, g: 0.62, b: 1.0 };
const ATMO_OUTER_TWILIGHT: RgbTuple = { r: 0.85, g: 0.38, b: 0.48 };
const ATMO_OUTER_NIGHT: RgbTuple = { r: 0.11, g: 0.24, b: 0.58 };

export function evaluateDayNightLighting(timeHours: number): DayNightLighting {
  const h = normalizeDayHour(timeHours);
  const { id: phase, label: phaseLabel } = getDayNightPhase(h);

  // Solar angle: 06:00 -> 0 rad (East horizon), 12:00 -> pi/2 (Zenith), 18:00 -> pi (West horizon), 00:00 -> -pi/2
  const solarAngle = ((h - 6) / 24) * Math.PI * 2;
  const sunElevation = Math.sin(solarAngle);
  const sunHorizontal = Math.cos(solarAngle);

  const dayFactor = smoothstep(-0.18, 0.32, sunElevation);
  const nightFactor = 1 - dayFactor;
  // Bell curve peaking right near sunrise (~6h) and sunset (~18h)
  const twilightFactor = clamp01(1 - Math.abs(sunElevation) / 0.36);
  const isDawnSide = h < 12;

  const isMoonActive = sunElevation < -0.05;
  // When sun drops below horizon, swing directional light cleanly to moonlight arc overhead so scene stays legible
  const activeElev = isMoonActive ? Math.max(0.28, -sunElevation * 0.85) : Math.max(0.16, sunElevation);
  const activeHoriz = isMoonActive ? -sunHorizontal : sunHorizontal;
  const rawX = activeHoriz * 0.92;
  const rawY = activeElev;
  const rawZ = 0.42 + Math.cos(solarAngle * 0.5) * 0.16;
  const len = Math.hypot(rawX, rawY, rawZ) || 1;
  const sunDir: [number, number, number] = [rawX / len, rawY / len, rawZ / len];

  // Smoothly blend Night <-> Day, then infuse Dawn or Dusk twilight palette near horizon
  const baseSky = lerpHex(SKY_NIGHT, SKY_DAY, dayFactor);
  const twilightSky = isDawnSide ? SKY_DAWN : SKY_DUSK;
  const skyBgHex = lerpHex(baseSky, twilightSky, twilightFactor * 0.82);

  const baseFog = lerpHex(FOG_NIGHT, FOG_DAY, dayFactor);
  const twilightFog = isDawnSide ? FOG_DAWN : FOG_DUSK;
  const fogHex = lerpHex(baseFog, twilightFog, twilightFactor * 0.85);
  const fogDensity = lerp(0.0145, 0.0088, dayFactor) + twilightFactor * 0.0022;

  const baseKey = lerpHex(KEY_NIGHT, KEY_DAY, dayFactor);
  const twilightKey = isDawnSide ? KEY_DAWN : KEY_DUSK;
  const keyColorHex = lerpHex(baseKey, twilightKey, twilightFactor * 0.9);
  const keyIntensity = lerp(0.85, 2.65, dayFactor) + twilightFactor * 0.38;

  const baseHemiSky = lerpHex(HEMI_SKY_NIGHT, HEMI_SKY_DAY, dayFactor);
  const hemiSkyHex = lerpHex(baseHemiSky, isDawnSide ? HEMI_SKY_DAWN : HEMI_SKY_DUSK, twilightFactor * 0.8);
  const baseHemiGnd = lerpHex(HEMI_GND_NIGHT, HEMI_GND_DAY, dayFactor);
  const hemiGroundHex = lerpHex(baseHemiGnd, isDawnSide ? HEMI_GND_DAWN : HEMI_GND_DUSK, twilightFactor * 0.7);
  const hemiIntensity = lerp(0.48, 1.18, dayFactor) + twilightFactor * 0.14;

  const baseRim = lerpHex(RIM_NIGHT, RIM_DAY, dayFactor);
  const rimColorHex = lerpHex(baseRim, isDawnSide ? RIM_DAWN : RIM_DUSK, twilightFactor * 0.85);
  const rimIntensity = lerp(1.05, 0.82, dayFactor) + twilightFactor * 0.42;

  // Globe solar azimuth sweeps full 360 degrees over 24h so terminator rotates realistically around Earth
  const globeSunAngleRad = ((h - 12) / 24) * Math.PI * 2 + 0.45;
  const globeSunIntensity = lerp(1.85, 3.15, dayFactor) + twilightFactor * 0.25;
  const globeSunColorHex = lerpHex(0xdce8ff, 0xfff4e0, dayFactor);
  const globeHemiIntensity = lerp(0.32, 0.62, dayFactor);
  const globeCityLightIntensity = lerp(0.55, 1.32, nightFactor);

  const innerBase = lerpRgb(ATMO_INNER_NIGHT, ATMO_INNER_DAY, dayFactor);
  const globeAtmoInnerRgb = lerpRgb(innerBase, ATMO_INNER_TWILIGHT, twilightFactor * 0.72);
  const outerBase = lerpRgb(ATMO_OUTER_NIGHT, ATMO_OUTER_DAY, dayFactor);
  const globeAtmoOuterRgb = lerpRgb(outerBase, ATMO_OUTER_TWILIGHT, twilightFactor * 0.68);
  const globeAtmoOpacity = lerp(0.72, 1.05, dayFactor) + twilightFactor * 0.15;

  const celestialColorHex = isMoonActive
    ? 0xdbeafe
    : lerpHex(isDawnSide ? 0xfdba74 : 0xf97316, 0xfffbeb, clamp01(sunElevation * 1.6));

  return {
    timeHours: h,
    phase,
    phaseLabel,
    clockText: formatClockTime(h),
    sunElevation,
    dayFactor,
    nightFactor,
    twilightFactor,
    sunDir,
    globeSunAngleRad,
    skyBgHex,
    fogHex,
    fogDensity,
    keyColorHex,
    keyIntensity,
    hemiSkyHex,
    hemiGroundHex,
    hemiIntensity,
    rimColorHex,
    rimIntensity,
    globeSunIntensity,
    globeSunColorHex,
    globeHemiIntensity,
    globeCityLightIntensity,
    globeAtmoInnerRgb,
    globeAtmoOuterRgb,
    globeAtmoOpacity,
    celestialColorHex,
    isMoonActive,
  };
}

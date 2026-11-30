export const EARTH_RADIUS_KM = 6371;
export const GLOBE_MIN_DISTANCE = 12.6; // EARTH_RADIUS (10) + 2.6 altitude floor (keeps 2K satellite imagery sharp & prevents clipping)
export const GLOBE_MAX_DISTANCE = 64.0;

export interface GlobeLodState {
  cameraDistance: number;
  altitudeUnits: number;
  altitudeKm: number;
  /** 0..1 normalized space altitude (0 = close surface zoom, 1 = deep space) */
  altitudeRatio: number;
  /** Inner #5ca8ff atmospheric haze multiplier: strong in space, fades near surface */
  innerHazeFactor: number;
  /** Outer rim glow multiplier */
  outerRimFactor: number;
  /** Country border line opacity (0 in space -> 0.65 regional/close) */
  countryBorderOpacity: number;
  /** Dashed province/state border opacity (0 in space/far -> 0.35 regional-close) */
  provinceBorderOpacity: number;
  /** Country label opacity (0 in space -> 1.0) */
  countryLabelOpacity: number;
  /** Province label opacity (0 until closer zoom -> 1.0) */
  provinceLabelOpacity: number;
  /** Major city label opacity (0 in space -> 1.0) */
  cityLabelOpacity: number;
  /** Secondary regional city opacity (only close zoom) */
  minorCityLabelOpacity: number;
  lodTier: 'space' | 'continental' | 'regional' | 'close';
}

export interface AltitudeSensitivity {
  rotateSpeed: number;
  zoomSpeed: number;
}

export interface DynamicScaleBar {
  km: number;
  label: string;
  widthPx: number;
}

export interface ScreenLabelCandidate {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  priority: number;
  opacity: number;
}

export function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Computes Google Earth-style zoom-based LOD opacities and atmospheric fade
 * strictly from camera distance to globe center.
 *
 * - Space View (distance >= 26.5): borders & labels hidden (opacity 0), rich inner haze.
 * - Continental/Regional Zoom (26.5 -> 17.0): country borders fade smoothly to 0.65,
 *   country & Tier-1 city labels fade in cleanly.
 * - Close Zoom (< 20.5): dashed province borders fade smoothly to 0.35, province &
 *   secondary cities appear, while inner blue atmospheric haze fades out toward transparent.
 */
export function computeGlobeLodState(
  cameraDistance: number,
  earthRadius: number = 10,
  bordersAndLabelsEnabled: boolean = true
): GlobeLodState {
  const safeDist = Math.max(earthRadius + 0.1, cameraDistance);
  const altitudeUnits = Math.max(0.1, safeDist - earthRadius);
  const altitudeKm = Math.round((altitudeUnits / earthRadius) * EARTH_RADIUS_KM);

  const minAlt = GLOBE_MIN_DISTANCE - earthRadius;
  const maxAlt = GLOBE_MAX_DISTANCE - earthRadius;
  const altitudeRatio = clamp01((altitudeUnits - minAlt) / (maxAlt - minAlt));

  // Inner #5ca8ff atmospheric haze: vivid from space (1.0), fades smoothly when zooming in (0.08)
  const innerHazeFactor = 0.08 + 0.92 * smoothstep(13.2, 26.5, safeDist);
  const outerRimFactor = 0.45 + 0.55 * smoothstep(12.8, 24.0, safeDist);

  // Space View threshold: clean natural Earth with zero borders/labels above ~26.5
  const rawCountryFade = 1 - smoothstep(18.5, 26.2, safeDist);
  const rawProvinceFade = 1 - smoothstep(13.8, 20.2, safeDist);
  const rawCityFade = 1 - smoothstep(17.2, 24.6, safeDist);
  const rawMinorCityFade = 1 - smoothstep(13.2, 17.8, safeDist);

  const mask = bordersAndLabelsEnabled ? 1 : 0;

  const countryBorderOpacity = Number((rawCountryFade * 0.65 * mask).toFixed(4));
  const provinceBorderOpacity = Number((rawProvinceFade * 0.35 * mask).toFixed(4));
  const countryLabelOpacity = Number((rawCountryFade * mask).toFixed(4));
  const provinceLabelOpacity = Number((rawProvinceFade * mask).toFixed(4));
  const cityLabelOpacity = Number((rawCityFade * mask).toFixed(4));
  const minorCityLabelOpacity = Number((rawMinorCityFade * mask).toFixed(4));

  const lodTier: GlobeLodState['lodTier'] =
    safeDist >= 26.2
      ? 'space'
      : safeDist >= 20.2
      ? 'continental'
      : safeDist >= 15.2
      ? 'regional'
      : 'close';

  return {
    cameraDistance: safeDist,
    altitudeUnits,
    altitudeKm,
    altitudeRatio,
    innerHazeFactor,
    outerRimFactor,
    countryBorderOpacity,
    provinceBorderOpacity,
    countryLabelOpacity,
    provinceLabelOpacity,
    cityLabelOpacity,
    minorCityLabelOpacity,
    lodTier,
  };
}

/**
 * Scales OrbitControls rotate & zoom sensitivity continuously with altitude:
 * weighty and fluid from outer space, surgical and stable close to islands/coasts.
 */
export function computeAltitudeScaledSensitivity(
  cameraDistance: number,
  earthRadius: number = 10
): AltitudeSensitivity {
  const minDist = earthRadius + (GLOBE_MIN_DISTANCE - 10);
  const maxDist = GLOBE_MAX_DISTANCE;
  const t = clamp01((cameraDistance - minDist) / (maxDist - minDist));
  // Smooth ease-out curve so close-range sensitivity drops gently without feeling stuck
  const eased = Math.pow(t, 0.78);
  return {
    rotateSpeed: Number((0.14 + eased * 0.62).toFixed(3)),
    zoomSpeed: Number((0.32 + eased * 0.68).toFixed(3)),
  };
}

const NICE_SCALE_KM = [
  1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000,
];

/**
 * Computes a Google Earth-style cartographic scale bar in km matched to camera altitude and FOV.
 */
export function computeDynamicScaleBar(
  cameraDistance: number,
  earthRadius: number = 10,
  fovDeg: number = 42,
  viewportHeight: number = 900,
  targetWidthPx: number = 108
): DynamicScaleBar {
  const surfaceDist = Math.max(0.25, cameraDistance - earthRadius);
  const safeHeight = Math.max(240, viewportHeight);
  const fovRad = (fovDeg * Math.PI) / 180;
  const worldHeightAtSurface = 2 * surfaceDist * Math.tan(fovRad / 2);
  const worldUnitsPerPx = worldHeightAtSurface / safeHeight;
  const kmPerPx = (worldUnitsPerPx / earthRadius) * EARTH_RADIUS_KM;

  const rawKm = Math.max(1, kmPerPx * targetWidthPx);
  let bestKm = NICE_SCALE_KM[NICE_SCALE_KM.length - 1];
  for (let i = 0; i < NICE_SCALE_KM.length; i++) {
    const candidate = NICE_SCALE_KM[i];
    if (candidate >= rawKm * 0.68) {
      bestKm = candidate;
      break;
    }
  }

  const widthPx = Math.max(44, Math.min(156, Math.round(bestKm / Math.max(0.0001, kmPerPx))));
  const label =
    bestKm >= 1000
      ? `${bestKm.toLocaleString('id-ID')} km`
      : `${bestKm} km`;

  return { km: bestKm, label, widthPx };
}

/**
 * Projects world North (+Y) onto the camera image plane to compute compass dial heading (degrees).
 * Returns 0 when North points straight up on screen.
 */
export function computeCompassHeadingDeg(
  camRight: [number, number, number],
  camUp: [number, number, number]
): number {
  // Dot product of world North (0, 1, 0) with camera screen right & up axes
  const northDotRight = camRight[1];
  const northDotUp = camUp[1];
  if (Math.abs(northDotRight) < 1e-4 && Math.abs(northDotUp) < 1e-4) {
    return 0;
  }
  const rad = Math.atan2(northDotRight, northDotUp);
  return Number(((rad * 180) / Math.PI).toFixed(1));
}

/**
 * Priority-based 2D screen-space collision culling for geographic labels.
 * Higher-priority labels (e.g., Countries & Tier-1 Megacities) reserve screen boxes first;
 * lower-priority overlapping labels are suppressed so labels never pile up.
 */
export function cullOverlappingLabels(
  candidates: ScreenLabelCandidate[],
  paddingPx: number = 6
): Set<string> {
  const sorted = [...candidates]
    .filter((c) => c.opacity > 0.03)
    .sort((a, b) => b.priority - a.priority);

  const acceptedIds = new Set<string>();
  const placed: { left: number; right: number; top: number; bottom: number }[] = [];

  for (let i = 0; i < sorted.length; i++) {
    const c = sorted[i];
    const halfW = c.width * 0.5 + paddingPx;
    const halfH = c.height * 0.5 + paddingPx;
    const left = c.x - halfW;
    const right = c.x + halfW;
    const top = c.y - halfH;
    const bottom = c.y + halfH;

    let collides = false;
    for (let j = 0; j < placed.length; j++) {
      const box = placed[j];
      if (!(right < box.left || left > box.right || bottom < box.top || top > box.bottom)) {
        collides = true;
        break;
      }
    }

    if (!collides) {
      acceptedIds.add(c.id);
      placed.push({ left, right, top, bottom });
    }
  }

  return acceptedIds;
}

export function formatAltitudeKm(altitudeKm: number): string {
  if (altitudeKm >= 1000) {
    return `${altitudeKm.toLocaleString('id-ID')} km`;
  }
  return `${Math.max(10, Math.round(altitudeKm))} km`;
}

import * as THREE from 'three';

const THREEJS_PLANETS_BASE =
  'https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/textures/planets';

const EARTH_ALBEDO_URL = `${THREEJS_PLANETS_BASE}/earth_atmos_2048.jpg`;
const EARTH_ALBEDO_FALLBACK_URL =
  'https://unpkg.com/three-globe/example/img/earth-blue-marble.jpg';
const EARTH_NORMAL_URL = `${THREEJS_PLANETS_BASE}/earth_normal_2048.jpg`;
const EARTH_SPECULAR_URL = `${THREEJS_PLANETS_BASE}/earth_specular_2048.jpg`;
const EARTH_LIGHTS_URL = `${THREEJS_PLANETS_BASE}/earth_lights_2048.png`;

export interface RemoteEarthTextureHandle {
  dispose: () => void;
}

/**
 * Converts Three.js's earth_specular_2048.jpg water mask (bright = ocean, dark = land)
 * into a calibrated PBR roughnessMap so oceans catch a soft, natural satellite glint
 * (~0.48 roughness — never mirror-like) while continents stay naturally matte (~0.95).
 */
function buildRoughnessMapFromSpecularImage(
  img: HTMLImageElement | HTMLCanvasElement,
  maxAnisotropy: number
): THREE.CanvasTexture | null {
  try {
    const w = 1024;
    const h = 512;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.drawImage(img, 0, 0, w, h);
    const frame = ctx.getImageData(0, 0, w, h);
    const data = frame.data;
    for (let i = 0; i < data.length; i += 4) {
      const waterMask = data[i] / 255;
      // Subtle satin water reflection (~0.64) vs dry matte terrain (~0.96)
      const roughness = 0.96 * (1 - waterMask) + 0.64 * waterMask;
      const byte = Math.max(0, Math.min(255, Math.round(roughness * 255)));
      data[i] = byte;
      data[i + 1] = byte;
      data[i + 2] = byte;
      data[i + 3] = 255;
    }
    ctx.putImageData(frame, 0, 0);

    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = maxAnisotropy;
    tex.needsUpdate = true;
    return tex;
  } catch {
    return null;
  }
}

/**
 * Asynchronously loads CORS-safe high-resolution satellite Earth textures
 * (albedo + bathymetry, normal relief, ocean specular-to-roughness, and night city lights)
 * with graceful fallback to procedural canvas textures so the globe never renders black.
 */
export function loadPhotorealisticEarthTextures(
  earthMat: THREE.MeshPhysicalMaterial | THREE.MeshStandardMaterial,
  maxAnisotropy: number,
  onLoaded?: (kind: 'albedo' | 'normal' | 'water' | 'lights') => void
): RemoteEarthTextureHandle {
  let cancelled = false;
  const loadedTextures: THREE.Texture[] = [];

  const loader = new THREE.TextureLoader();
  loader.setCrossOrigin('anonymous');

  const applyAlbedo = (tex: THREE.Texture) => {
    if (cancelled) {
      tex.dispose();
      return;
    }
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    tex.needsUpdate = true;
    loadedTextures.push(tex);
    earthMat.map = tex;
    earthMat.needsUpdate = true;
    onLoaded?.('albedo');
  };

  // 1. Cloud-free True-Color Satellite Surface & Bathymetry Albedo
  loader.load(
    EARTH_ALBEDO_URL,
    applyAlbedo,
    undefined,
    () => {
      if (cancelled) return;
      // Secondary CORS-safe fallback before keeping procedural canvas albedo
      loader.load(EARTH_ALBEDO_FALLBACK_URL, applyAlbedo, undefined, () => {
        // Keep procedural fallback map intact
      });
    }
  );

  // 2. High-Resolution Terrestrial Normal Relief Map
  loader.load(
    EARTH_NORMAL_URL,
    (tex) => {
      if (cancelled) {
        tex.dispose();
        return;
      }
      tex.anisotropy = maxAnisotropy;
      tex.needsUpdate = true;
      loadedTextures.push(tex);
      earthMat.normalMap = tex;
      earthMat.normalScale.set(0.95, 0.95);
      // Clear procedural bumpMap once real normalMap is active to prevent double relief
      earthMat.bumpMap = null;
      earthMat.needsUpdate = true;
      onLoaded?.('normal');
    },
    undefined,
    () => {
      // Graceful fallback: keep procedural normal + bump maps intact
    }
  );

  // 3. Ocean Specular Mask -> Calibrated Subtle Satin Roughness Map
  const specImg = new Image();
  specImg.crossOrigin = 'anonymous';
  specImg.onload = () => {
    if (cancelled) return;
    const roughTex = buildRoughnessMapFromSpecularImage(specImg, maxAnisotropy);
    if (!roughTex) return;
    loadedTextures.push(roughTex);
    earthMat.roughnessMap = roughTex;
    earthMat.roughness = 1.0;
    earthMat.needsUpdate = true;
    onLoaded?.('water');
  };
  specImg.onerror = () => {
    // Graceful fallback: keep procedural roughness map intact
  };
  specImg.src = EARTH_SPECULAR_URL;

  // 4. Night-Side City Lights Map (warm #ffaa33 masked strictly to dark/dusk hemisphere)
  loader.load(
    EARTH_LIGHTS_URL,
    (tex) => {
      if (cancelled) {
        tex.dispose();
        return;
      }
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = maxAnisotropy;
      tex.needsUpdate = true;
      loadedTextures.push(tex);
      earthMat.emissiveMap = tex;
      earthMat.needsUpdate = true;
      onLoaded?.('lights');
    },
    undefined,
    () => {
      // Graceful fallback: keep procedural city lights map intact
    }
  );

  return {
    dispose: () => {
      cancelled = true;
      for (const tex of loadedTextures) {
        tex.dispose();
      }
      loadedTextures.length = 0;
    },
  };
}

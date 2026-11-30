import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createGeodesicArcPoints, latLonToVec3 } from '../sim/globeData';
import {
  ndcToScreen,
  type LogEntry,
  type PacketHeaderDetails,
} from '../sim/networkEngine';
import {
  buildScopePacketHeader,
  computeResponsiveDistanceScale,
  createInitialScopeState,
  NETWORK_SCOPES,
  SCOPE_IDS,
  setActiveScope,
  stepScopeSimulation,
  type NetworkScopeId,
  type ScopeDeviceSpec,
  type ScopeSimulationState,
} from '../sim/scopeData';
import {
  type CameraNavMode,
  type MoveInputState,
  type PanBounds,
} from '../sim/cameraNavigation';
import {
  applyControlsNavMode,
  stepCameraMovePan,
  syncCameraOffsetAttr,
} from './cameraMoveHelper';
import { createEarthTextures } from './earthTextures';
import { createRealisticTextureLibrary } from './realisticTextures';
import { ambientAudio } from '../audio/ambientAudioEngine';
import {
  isPacketVisibleForFilter,
  type ProtocolFilterState,
} from '../sim/protocolFilter';
import {
  evaluateDayNightLighting,
  stepDayNightTime,
} from '../sim/dayNightCycle';
import type { SharedDayNightRef } from './InternetScene';

export interface NetworkScopeSceneProps {
  activeScope: NetworkScopeId;
  isPlaying: boolean;
  speed: number;
  autoTour: boolean;
  showLabels: boolean;
  protocolFilter: ProtocolFilterState;
  dayNightRef: React.MutableRefObject<SharedDayNightRef>;
  navMode: CameraNavMode;
  moveInputRef: React.MutableRefObject<MoveInputState>;
  selectedDeviceId: string | null;
  inspectedPacketId: number | null;
  cameraResetNonce: number;
  onScopeChange: (scope: NetworkScopeId) => void;
  onSelectDevice: (device: ScopeDeviceSpec | null) => void;
  onInspectPacket: (header: PacketHeaderDetails) => void;
  onHudUpdate: (payload: {
    logs: LogEntry[];
    phaseLabel: string;
    isPrimaryCableCut: boolean;
    activePacketCount: number;
  }) => void;
}

const SCOPE_PAN_BOUNDS: PanBounds = {
  minX: -16,
  maxX: 16,
  minY: -4,
  maxY: 14,
  minZ: -16,
  maxZ: 16,
};

const PACKET_POOL_SIZE = 14;
const TRAIL_SEGMENTS = 7;
const MINI_EARTH_RADIUS = 5.4;

const WAN_COORDS: Record<string, { lat: number; lon: number; alt?: number }> = {
  'wan-jakarta': { lat: -6.21, lon: 106.85 },
  'wan-tokyo': { lat: 35.68, lon: 139.65 },
  'wan-frankfurt': { lat: 50.11, lon: 8.68 },
  'wan-ashburn': { lat: 39.04, lon: -77.49 },
  'wan-leo': { lat: 24.0, lon: 162.0, alt: 1.55 },
};

// Scratch helpers outside render loop (zero GC)
const _v3A = new THREE.Vector3();
const _v3B = new THREE.Vector3();
const _v3Normal = new THREE.Vector3();
const _v3ToCam = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);
const _ndcMouse = new THREE.Vector2();
const _dummy = new THREE.Object3D();
const _tmpColor = new THREE.Color();
const _sphCur = new THREE.Spherical();
const _sphGoal = new THREE.Spherical();

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export const NetworkScopeScene: React.FC<NetworkScopeSceneProps> = ({
  activeScope,
  isPlaying,
  speed,
  autoTour,
  showLabels,
  protocolFilter,
  dayNightRef,
  navMode,
  moveInputRef,
  selectedDeviceId,
  inspectedPacketId,
  cameraResetNonce,
  onScopeChange,
  onSelectDevice,
  onInspectPacket,
  onHudUpdate,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const labelRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const controlsRef = useRef<OrbitControls | null>(null);
  const canvasElRef = useRef<HTMLCanvasElement | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  const simStateRef = useRef<ScopeSimulationState>(createInitialScopeState(activeScope));
  const showLabelsRef = useRef<boolean>(showLabels);
  const protocolFilterRef = useRef<ProtocolFilterState>(protocolFilter);
  const navModeRef = useRef<CameraNavMode>(navMode);
  const selectedDeviceIdRef = useRef<string | null>(selectedDeviceId);
  const inspectedPacketIdRef = useRef<number | null>(inspectedPacketId);
  const onScopeChangeRef = useRef(onScopeChange);
  const onSelectDeviceRef = useRef(onSelectDevice);
  const onInspectPacketRef = useRef(onInspectPacket);
  const onHudUpdateRef = useRef(onHudUpdate);

  const cameraGoalRef = useRef<{
    active: boolean;
    position: THREE.Vector3;
    target: THREE.Vector3;
  }>({
    active: false,
    position: new THREE.Vector3(...NETWORK_SCOPES[activeScope].cameraPosition),
    target: new THREE.Vector3(...NETWORK_SCOPES[activeScope].cameraTarget),
  });

  useEffect(() => {
    showLabelsRef.current = showLabels;
  }, [showLabels]);

  useEffect(() => {
    protocolFilterRef.current = protocolFilter;
  }, [protocolFilter]);

  useEffect(() => {
    navModeRef.current = navMode;
    if (controlsRef.current) {
      applyControlsNavMode(controlsRef.current, navMode, canvasElRef.current ?? undefined);
    }
  }, [navMode]);

  useEffect(() => {
    selectedDeviceIdRef.current = selectedDeviceId;
  }, [selectedDeviceId]);

  useEffect(() => {
    inspectedPacketIdRef.current = inspectedPacketId;
  }, [inspectedPacketId]);

  useEffect(() => {
    onScopeChangeRef.current = onScopeChange;
  }, [onScopeChange]);

  useEffect(() => {
    onSelectDeviceRef.current = onSelectDevice;
  }, [onSelectDevice]);

  useEffect(() => {
    onInspectPacketRef.current = onInspectPacket;
  }, [onInspectPacket]);

  useEffect(() => {
    onHudUpdateRef.current = onHudUpdate;
  }, [onHudUpdate]);

  useEffect(() => {
    simStateRef.current.isPlaying = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    simStateRef.current.speed = speed;
  }, [speed]);

  useEffect(() => {
    simStateRef.current.autoTour = autoTour;
    simStateRef.current.tourElapsed = 0;
  }, [autoTour]);

  const applyCameraGoalForScope = (scopeId: NetworkScopeId) => {
    const spec = NETWORK_SCOPES[scopeId];
    const w = mountRef.current?.clientWidth || window.innerWidth;
    const h = mountRef.current?.clientHeight || window.innerHeight;
    const scale = computeResponsiveDistanceScale(w, h);
    const [tx, ty, tz] = spec.cameraTarget;
    const [px, py, pz] = spec.cameraPosition;
    cameraGoalRef.current.active = true;
    cameraGoalRef.current.target.set(tx, ty, tz);
    cameraGoalRef.current.position.set(
      tx + (px - tx) * scale,
      ty + (py - ty) * scale,
      tz + (pz - tz) * scale
    );
  };

  useEffect(() => {
    setActiveScope(simStateRef.current, activeScope);
    applyCameraGoalForScope(activeScope);
    const spec = NETWORK_SCOPES[activeScope];
    onHudUpdateRef.current({
      logs: simStateRef.current.logs,
      phaseLabel: `${spec.code} · ${spec.rangeLabel}`,
      isPrimaryCableCut: false,
      activePacketCount: simStateRef.current.packets.length,
    });
  }, [activeScope, cameraResetNonce]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    while (container.firstChild) {
      container.removeChild(container.firstChild);
    }

    const isSoftwareGl = detectSoftwareGl();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('WebGL tidak tersedia di browser ini.');
      return;
    }

    let viewportWidth = container.clientWidth || window.innerWidth;
    let viewportHeight = container.clientHeight || window.innerHeight;

    renderer.setSize(viewportWidth, viewportHeight);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    renderer.domElement.setAttribute('data-testid', 'scope-canvas');
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x040915);
    scene.fog = new THREE.FogExp2(0x040915, 0.0115);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(42, viewportWidth / viewportHeight, 0.15, 220);
    {
      const initSpec = NETWORK_SCOPES[simStateRef.current.activeScope];
      const distScale = computeResponsiveDistanceScale(viewportWidth, viewportHeight);
      const [tx, ty, tz] = initSpec.cameraTarget;
      const [px, py, pz] = initSpec.cameraPosition;
      camera.position.set(
        tx + (px - tx) * distScale,
        ty + (py - ty) * distScale,
        tz + (pz - tz) * distScale
      );
    }

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...NETWORK_SCOPES[simStateRef.current.activeScope].cameraTarget);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.065;
    controls.minDistance = 4.2;
    controls.maxDistance = 52;
    controls.maxPolarAngle = Math.PI * 0.49;
    applyControlsNavMode(controls, navModeRef.current, renderer.domElement);
    controls.update();
    controlsRef.current = controls;
    canvasElRef.current = renderer.domElement;

    const onControlStart = () => {
      cameraGoalRef.current.active = false;
    };
    controls.addEventListener('start', onControlStart);

    // Photorealistic 3-Point Warm/Cool Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0xa5d8ff, 0x0f172a, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4e0, 2.05);
    keyLight.position.set(16, 24, 18);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 75;
      keyLight.shadow.camera.left = -22;
      keyLight.shadow.camera.right = 22;
      keyLight.shadow.camera.top = 22;
      keyLight.shadow.camera.bottom = -22;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 1.38);
    rimLight.position.set(-18, 12, -16);
    scene.add(rimLight);

    // Procedural PBR Textures
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const texLib = createRealisticTextureLibrary(maxAniso);
    const earthTex = createEarthTextures(maxAniso);

    // Shared High-LOD PBR Materials with Sobel Normal Maps
    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      normalMap: texLib.brushedMetalNormal,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughness: 0.32,
      metalness: 0.86,
      envMapIntensity: 0.92,
    });
    const brushedAlumMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: texLib.brushedMetalAlbedo,
      normalMap: texLib.brushedMetalNormal,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.25,
      metalness: 0.9,
      envMapIntensity: 1.05,
    });
    const brassTrimMat = new THREE.MeshStandardMaterial({
      color: 0xd4a359,
      roughness: 0.26,
      metalness: 0.92,
      envMapIntensity: 1.1,
    });
    const matteSlateMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.76,
      metalness: 0.16,
      envMapIntensity: 0.35,
    });
    const facadeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: texLib.facadeAlbedo,
      normalMap: texLib.facadeNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      emissive: 0xffffff,
      emissiveMap: texLib.facadeEmissive,
      emissiveIntensity: 0.96,
      roughnessMap: texLib.facadeRoughness,
      roughness: 0.88,
      metalness: 0.38,
      envMapIntensity: 0.85,
    });
    const serverFaceMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: texLib.serverRackAlbedo,
      emissive: 0xffffff,
      emissiveMap: texLib.serverRackEmissive,
      emissiveIntensity: 1.15,
      roughness: 0.42,
      metalness: 0.72,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x7dd3fc,
      roughness: 0.08,
      metalness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    });

    // Helper: soft radial contact shadow disc for grounded realism
    const shadowDiscGeo = new THREE.PlaneGeometry(1, 1);
    const shadowDiscMat = new THREE.MeshBasicMaterial({
      map: texLib.contactShadowMap,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    const addContactShadow = (parent: THREE.Object3D, x: number, y: number, z: number, sx: number, sz = sx) => {
      const m = new THREE.Mesh(shadowDiscGeo, shadowDiscMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y, z);
      m.scale.set(sx, sz, 1);
      parent.add(m);
    };

    // Subtle Infinite Stage Backdrop Floor (blends smoothly into dark studio horizon)
    const stageFloor = new THREE.Mesh(
      new THREE.CircleGeometry(140, 64),
      new THREE.MeshStandardMaterial({
        color: 0x050a17,
        roughness: 0.92,
        metalness: 0.08,
        envMapIntensity: 0.16,
      })
    );
    stageFloor.rotation.x = -Math.PI / 2;
    stageFloor.position.y = -0.15;
    stageFloor.receiveShadow = true;
    scene.add(stageFloor);

    // Animated Scope Coverage Boundary Ring (morphs smoothly across PAN -> WAN)
    const coverageRingGroup = new THREE.Group();
    coverageRingGroup.position.y = 0.04;
    scene.add(coverageRingGroup);
    const coverageMainRing = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.018, 8, 96),
      new THREE.MeshBasicMaterial({
        color: 0xa78bfa,
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    coverageMainRing.rotation.x = Math.PI / 2;
    const coveragePulseRing = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.012, 8, 96),
      new THREE.MeshBasicMaterial({
        color: 0xa78bfa,
        transparent: true,
        opacity: 0.4,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    coveragePulseRing.rotation.x = Math.PI / 2;
    coverageRingGroup.add(coverageMainRing, coveragePulseRing);

    // Track per-scope groups, clickable proxies, animated elements, and route curves
    const scopeGroups = {} as Record<NetworkScopeId, THREE.Group>;
    const scopeBlend = { pan: 0, lan: 0, can: 0, man: 0, wan: 0 } as Record<NetworkScopeId, number>;
    scopeBlend[simStateRef.current.activeScope] = 1;

    const deviceHitProxies: THREE.Mesh[] = [];
    const deviceWorldAnchors: Record<string, THREE.Vector3> = {};
    const scopeCurves = {} as Record<NetworkScopeId, THREE.CatmullRomCurve3[]>;
    const animatedRings: { mesh: THREE.Mesh; speed: number; phase: number; maxScale: number }[] = [];
    let wanCloudMesh: THREE.Mesh | null = null;
    let wanLeoGroup: THREE.Group | null = null;
    const wanLeoBase = new THREE.Vector3();
    let manBeaconMat: THREE.MeshBasicMaterial | null = null;

    const hitGeo = new THREE.SphereGeometry(0.95, 10, 10);
    const hitMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      colorWrite: false,
    });

    const registerDeviceHit = (
      parent: THREE.Object3D,
      scopeId: NetworkScopeId,
      dev: ScopeDeviceSpec,
      pos: THREE.Vector3,
      hitRadius = 1.0
    ) => {
      const proxy = new THREE.Mesh(hitGeo, hitMat);
      proxy.position.copy(pos);
      proxy.scale.setScalar(hitRadius);
      proxy.userData.scopeId = scopeId;
      proxy.userData.device = dev;
      parent.add(proxy);
      deviceHitProxies.push(proxy);
      deviceWorldAnchors[dev.id] = pos.clone();
    };

    const addCableTube = (
      parent: THREE.Object3D,
      curve: THREE.CatmullRomCurve3,
      colorHex: string,
      radius = 0.045,
      isWireless = false
    ) => {
      const mat = isWireless
        ? new THREE.MeshBasicMaterial({
            color: colorHex,
            transparent: true,
            opacity: 0.34,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        : new THREE.MeshStandardMaterial({
            color: colorHex,
            emissive: colorHex,
            emissiveIntensity: 0.72,
            roughness: 0.28,
            metalness: 0.25,
          });
      const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 36, radius, 8, false), mat);
      parent.add(mesh);
    };

    // =========================================================================
    // DIORAMA 1: PAN (Personal Area Network — High-LOD Walnut Executive Desk)
    // =========================================================================
    const panGroup = new THREE.Group();
    scopeGroups.pan = panGroup;
    scene.add(panGroup);
    {
      addContactShadow(panGroup, 0, 0.01, 0, 12.2, 8.2);
      // Subtle studio rug beneath desk
      const rug = new THREE.Mesh(
        new THREE.BoxGeometry(9.6, 0.04, 6.0),
        new THREE.MeshStandardMaterial({ color: 0x111a2c, roughness: 0.95, metalness: 0.02 })
      );
      rug.position.y = 0.02;
      rug.receiveShadow = true;
      panGroup.add(rug);

      // Walnut tabletop with Sobel wood grain normal map + chamfered brass edge strip
      const walnutMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: texLib.woodAlbedo,
        normalMap: texLib.woodNormal,
        normalScale: new THREE.Vector2(0.65, 0.65),
        bumpMap: texLib.woodBump,
        bumpScale: 0.025,
        roughness: 0.44,
        metalness: 0.08,
        envMapIntensity: 0.65,
      });
      const deskTop = new THREE.Mesh(new THREE.BoxGeometry(8.0, 0.22, 4.6), walnutMat);
      deskTop.position.set(0, 1.15, 0);
      deskTop.castShadow = true;
      deskTop.receiveShadow = true;
      panGroup.add(deskTop);

      const deskBevel = new THREE.Mesh(new THREE.BoxGeometry(8.04, 0.035, 4.64), brassTrimMat);
      deskBevel.position.set(0, 1.04, 0);
      panGroup.add(deskBevel);

      // Steel desk legs + structural crossbar + rubber feet
      const legGeo = new THREE.BoxGeometry(0.14, 1.05, 0.14);
      [
        [-3.6, 0.52, -1.95],
        [3.6, 0.52, -1.95],
        [-3.6, 0.52, 1.95],
        [3.6, 0.52, 1.95],
      ].forEach(([lx, ly, lz]) => {
        const leg = new THREE.Mesh(legGeo, darkMetalMat);
        leg.position.set(lx, ly, lz);
        leg.castShadow = true;
        panGroup.add(leg);
      });
      const crossBar = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.08, 0.08), darkMetalMat);
      crossBar.position.set(0, 0.34, -1.95);
      panGroup.add(crossBar);

      // Stitched dark leather desk mat
      const deskMat = new THREE.Mesh(
        new THREE.BoxGeometry(4.45, 0.03, 2.55),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.84, metalness: 0.05 })
      );
      deskMat.position.set(0.35, 1.275, -0.08);
      deskMat.receiveShadow = true;
      panGroup.add(deskMat);

      // Warm Architectural Studio Desk Lamp (adds realistic focal warm light)
      const lampGrp = new THREE.Group();
      lampGrp.position.set(-3.1, 1.27, -1.55);
      const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.08, 24), darkMetalMat);
      const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.35, 12), brassTrimMat);
      lampStem.position.set(0, 0.68, 0);
      lampStem.rotation.z = -0.14;
      const lampArm = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.85, 12), brassTrimMat);
      lampArm.position.set(0.42, 1.45, 0.18);
      lampArm.rotation.z = -1.15;
      lampArm.rotation.y = -0.35;
      const lampShade = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.34, 20, 1, true), darkMetalMat);
      lampShade.position.set(0.76, 1.46, 0.32);
      lampShade.rotation.z = -0.25;
      const lampBulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 12, 12),
        new THREE.MeshBasicMaterial({ color: 0xffedd5 })
      );
      lampBulb.position.set(0.74, 1.35, 0.32);
      const lampLight = new THREE.PointLight(0xffcf87, 2.2, 8.5, 1.6);
      lampLight.position.set(0.74, 1.24, 0.32);
      lampGrp.add(lampBase, lampStem, lampArm, lampShade, lampBulb, lampLight);
      panGroup.add(lampGrp);

      // High-LOD Composite Laptop (CNC aluminum unibody, hinge, keyboard, glass trackpad, crisp UI screen)
      const laptop = new THREE.Group();
      laptop.position.set(0.3, 1.3, -0.35);
      const lapBase = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.085, 1.48), brushedAlumMat);
      lapBase.castShadow = true;
      const lapKeys = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.022, 0.72), matteSlateMat);
      lapKeys.position.set(0, 0.052, -0.16);
      const lapTrackpad = new THREE.Mesh(
        new THREE.BoxGeometry(0.68, 0.012, 0.42),
        new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.25, metalness: 0.65 })
      );
      lapTrackpad.position.set(0, 0.048, 0.44);
      const lapHinge = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 1.65, 12), darkMetalMat);
      lapHinge.rotation.z = Math.PI / 2;
      lapHinge.position.set(0, 0.055, -0.71);
      const lapLidPivot = new THREE.Group();
      lapLidPivot.position.set(0, 0.055, -0.71);
      lapLidPivot.rotation.x = -0.24;
      const lapLid = new THREE.Mesh(new THREE.BoxGeometry(2.16, 1.36, 0.055), brushedAlumMat);
      lapLid.position.set(0, 0.68, 0);
      lapLid.castShadow = true;
      const lapBezel = new THREE.Mesh(new THREE.BoxGeometry(2.08, 1.28, 0.015), matteSlateMat);
      lapBezel.position.set(0, 0.68, 0.028);
      const lapScreen = new THREE.Mesh(
        new THREE.PlaneGeometry(1.96, 1.16),
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: texLib.laptopScreenMap,
          emissive: 0xffffff,
          emissiveMap: texLib.laptopScreenMap,
          emissiveIntensity: 0.88,
          roughness: 0.14,
          metalness: 0.1,
        })
      );
      lapScreen.position.set(0, 0.68, 0.038);
      lapLidPivot.add(lapLid, lapBezel, lapScreen);
      laptop.add(lapBase, lapKeys, lapTrackpad, lapHinge, lapLidPivot);
      panGroup.add(laptop);

      // Ergonomic Wireless Mouse + Ceramic Coffee Mug (everyday studio realism)
      const mouseBody = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), darkMetalMat);
      mouseBody.scale.set(0.85, 0.46, 1.35);
      mouseBody.position.set(1.92, 1.35, 0.25);
      mouseBody.castShadow = true;
      const mouseWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 10), brushedAlumMat);
      mouseWheel.rotation.z = Math.PI / 2;
      mouseWheel.position.set(1.92, 1.43, 0.12);
      panGroup.add(mouseBody, mouseWheel);

      const mugGrp = new THREE.Group();
      mugGrp.position.set(3.05, 1.27, -1.25);
      const mugBody = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.21, 0.46, 20),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.24, metalness: 0.05 })
      );
      mugBody.position.y = 0.23;
      mugBody.castShadow = true;
      const mugCoffee = new THREE.Mesh(
        new THREE.CylinderGeometry(0.21, 0.21, 0.04, 18),
        new THREE.MeshStandardMaterial({ color: 0x3b1f12, roughness: 0.18 })
      );
      mugCoffee.position.y = 0.42;
      const mugHandle = new THREE.Mesh(
        new THREE.TorusGeometry(0.13, 0.028, 8, 16, Math.PI),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.24 })
      );
      mugHandle.rotation.z = -Math.PI / 2;
      mugHandle.position.set(0.23, 0.24, 0);
      mugGrp.add(mugBody, mugCoffee, mugHandle);
      panGroup.add(mugGrp);

      // High-LOD Composite Smartphone on Angled MagSafe/Qi Stand
      const phoneGrp = new THREE.Group();
      phoneGrp.position.set(-2.1, 1.28, 1.15);
      phoneGrp.rotation.y = 0.35;
      const qiPad = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 0.08, 28), darkMetalMat);
      const qiRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.43, 0.02, 8, 28),
        new THREE.MeshBasicMaterial({ color: 0xa78bfa })
      );
      qiRing.rotation.x = Math.PI / 2;
      qiRing.position.y = 0.045;
      const phoneBody = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.065, 1.16), brushedAlumMat);
      phoneBody.position.y = 0.115;
      phoneBody.castShadow = true;
      const phoneScreen = new THREE.Mesh(
        new THREE.PlaneGeometry(0.52, 1.06),
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: texLib.phoneScreenMap,
          emissive: 0xffffff,
          emissiveMap: texLib.phoneScreenMap,
          emissiveIntensity: 0.9,
          roughness: 0.08,
        })
      );
      phoneScreen.rotation.x = -Math.PI / 2;
      phoneScreen.position.y = 0.15;
      phoneGrp.add(qiPad, qiRing, phoneBody, phoneScreen);
      panGroup.add(phoneGrp);

      for (let i = 0; i < 2; i++) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.5, 0.02, 8, 36),
          new THREE.MeshBasicMaterial({
            color: 0xa78bfa,
            transparent: true,
            opacity: 0.6,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.set(-2.1, 1.45, 1.15);
        panGroup.add(ring);
        animatedRings.push({ mesh: ring, speed: 0.55, phase: i * 0.5, maxScale: 4.5 });
      }

      // Composite Smartwatch on Magnetic Dock
      const watchGrp = new THREE.Group();
      watchGrp.position.set(-2.55, 1.28, -1.05);
      const watchDock = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, 0.12, 24), darkMetalMat);
      const watchBand = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.055, 10, 24), matteSlateMat);
      watchBand.position.y = 0.28;
      const watchCase = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.09, 24), brushedAlumMat);
      watchCase.position.set(0, 0.48, 0.05);
      watchCase.rotation.x = Math.PI / 3;
      const watchFace = new THREE.Mesh(
        new THREE.CylinderGeometry(0.19, 0.19, 0.095, 24),
        new THREE.MeshStandardMaterial({
          color: 0x3b0764,
          emissive: 0xf472b6,
          emissiveIntensity: 0.9,
          roughness: 0.1,
        })
      );
      watchFace.position.set(0, 0.485, 0.055);
      watchFace.rotation.x = Math.PI / 3;
      watchGrp.add(watchDock, watchBand, watchCase, watchFace);
      panGroup.add(watchGrp);

      // Composite TWS Earbuds Case + Buds
      const budsGrp = new THREE.Group();
      budsGrp.position.set(2.45, 1.28, 1.15);
      const budsCase = new THREE.Mesh(
        new THREE.BoxGeometry(0.64, 0.29, 0.44),
        new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.18, metalness: 0.12 })
      );
      budsCase.position.y = 0.145;
      budsCase.castShadow = true;
      const budsSeam = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.015, 0.45), brushedAlumMat);
      budsSeam.position.y = 0.22;
      const budsLed = new THREE.Mesh(
        new THREE.SphereGeometry(0.032, 10, 10),
        new THREE.MeshBasicMaterial({ color: 0x34d399 })
      );
      budsLed.position.set(0, 0.15, 0.225);
      const budL = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 14), brushedAlumMat);
      budL.position.set(-0.22, 0.36, 0);
      const budR = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 14), brushedAlumMat);
      budR.position.set(0.22, 0.36, 0);
      budsGrp.add(budsCase, budsSeam, budsLed, budL, budR);
      panGroup.add(budsGrp);

      scopeCurves.pan = NETWORK_SCOPES.pan.routes.map((rt) => {
        const c = new THREE.CatmullRomCurve3(rt.points.map((p) => new THREE.Vector3(...p)));
        addCableTube(panGroup, c, rt.colorHex, 0.028, true);
        return c;
      });
      NETWORK_SCOPES.pan.devices.forEach((d) =>
        registerDeviceHit(panGroup, 'pan', d, new THREE.Vector3(...d.position), 1.15)
      );
    }

    // =========================================================================
    // DIORAMA 2: LAN (Local Area Network — High-LOD Architectural Office Suite)
    // =========================================================================
    const lanGroup = new THREE.Group();
    scopeGroups.lan = lanGroup;
    scene.add(lanGroup);
    {
      const floorSlab = new THREE.Mesh(
        new THREE.BoxGeometry(12.8, 0.24, 9.8),
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: texLib.officeFloorAlbedo,
          normalMap: texLib.officeFloorNormal,
          normalScale: new THREE.Vector2(0.55, 0.55),
          roughnessMap: texLib.officeFloorRoughness,
          roughness: 0.78,
          metalness: 0.14,
        })
      );
      floorSlab.position.y = 0.02;
      floorSlab.receiveShadow = true;
      lanGroup.add(floorSlab);

      // Architectural rear wall + acoustic wood slat accent panel + brushed aluminum baseboard
      const backWall = new THREE.Mesh(
        new THREE.BoxGeometry(12.6, 3.6, 0.22),
        new THREE.MeshStandardMaterial({ color: 0x111a2c, roughness: 0.82 })
      );
      backWall.position.set(0, 1.94, -4.75);
      backWall.receiveShadow = true;
      lanGroup.add(backWall);

      const baseboard = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.18, 0.26), brushedAlumMat);
      baseboard.position.set(0, 0.22, -4.73);
      lanGroup.add(baseboard);

      // Acoustic wall walnut slats (InstancedMesh — 12 slats, 1 draw call!)
      const slatInst = new THREE.InstancedMesh(
        new THREE.BoxGeometry(0.14, 2.9, 0.08),
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: texLib.woodAlbedo,
          roughness: 0.52,
        }),
        12
      );
      for (let i = 0; i < 12; i++) {
        _dummy.position.set(-5.6 + i * 0.28 + (i >= 6 ? 7.8 : 0), 1.95, -4.6);
        _dummy.scale.set(1, 1, 1);
        _dummy.rotation.set(0, 0, 0);
        _dummy.updateMatrix();
        slatInst.setMatrixAt(i, _dummy.matrix);
      }
      slatInst.computeBoundingSphere();
      lanGroup.add(slatInst);

      // Framed glass partition with vertical aluminum mullions
      const glassDivider = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.55, 4.9), glassMat);
      glassDivider.position.set(0, 1.42, 1.0);
      lanGroup.add(glassDivider);
      const dividerTopFrame = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, 5.0), brushedAlumMat);
      dividerTopFrame.position.set(0, 2.7, 1.0);
      const dividerPostA = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.6, 0.1), brushedAlumMat);
      dividerPostA.position.set(0, 1.42, -1.45);
      const dividerPostB = dividerPostA.clone();
      dividerPostB.position.z = 3.45;
      lanGroup.add(dividerTopFrame, dividerPostA, dividerPostB);

      // High-LOD 42U Managed Gigabit Switch & Server Cabinet + Ceiling Wi-Fi 6E AP
      const switchGrp = new THREE.Group();
      switchGrp.position.set(0, 0.14, -3.5);
      addContactShadow(lanGroup, 0, 0.155, -3.5, 2.4, 2.0);
      const rackCab = new THREE.Mesh(new THREE.BoxGeometry(1.58, 2.25, 1.06), darkMetalMat);
      rackCab.position.y = 1.125;
      rackCab.castShadow = true;
      const rackFrontFace = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 2.08), serverFaceMat);
      rackFrontFace.position.set(0, 1.125, 0.535);
      const apBody = new THREE.Mesh(
        new THREE.CylinderGeometry(0.46, 0.54, 0.16, 28),
        new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.22 })
      );
      apBody.position.y = 2.34;
      const apRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.32, 0.024, 8, 28),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
      );
      apRing.rotation.x = Math.PI / 2;
      apRing.position.y = 2.43;
      switchGrp.add(rackCab, rackFrontFace, apBody, apRing);
      lanGroup.add(switchGrp);

      for (let i = 0; i < 2; i++) {
        const wRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.6, 0.03, 8, 36),
          new THREE.MeshBasicMaterial({
            color: 0x38bdf8,
            transparent: true,
            opacity: 0.65,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        wRing.rotation.x = Math.PI / 2;
        wRing.position.set(0, 2.55, -3.5);
        lanGroup.add(wRing);
        animatedRings.push({ mesh: wRing, speed: 0.5, phase: i * 0.5, maxScale: 6.0 });
      }

      // High-LOD Dual-Monitor Workstations + Ergonomic Office Chairs
      const buildWorkstation = (x: number, z: number) => {
        const grp = new THREE.Group();
        grp.position.set(x, 0.14, z);
        addContactShadow(lanGroup, x, 0.155, z, 3.6, 2.5);
        const top = new THREE.Mesh(
          new THREE.BoxGeometry(2.85, 0.1, 1.5),
          new THREE.MeshStandardMaterial({
            color: 0xffffff,
            map: texLib.woodAlbedo,
            normalMap: texLib.woodNormal,
            normalScale: new THREE.Vector2(0.5, 0.5),
            roughness: 0.48,
          })
        );
        top.position.y = 0.95;
        top.castShadow = true;
        top.receiveShadow = true;
        const standL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.95, 1.25), darkMetalMat);
        standL.position.set(-1.22, 0.47, 0);
        const standR = standL.clone();
        standR.position.x = 1.22;

        // Dual angled monitors on aluminum arm
        const monArm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.62, 10), brushedAlumMat);
        monArm.position.set(-0.22, 1.26, -0.45);
        [-0.64, 0.24].forEach((mx, idx) => {
          const monGrp = new THREE.Group();
          monGrp.position.set(mx, 1.56, -0.34);
          monGrp.rotation.y = idx === 0 ? 0.14 : -0.14;
          const frame = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.56, 0.045), darkMetalMat);
          frame.castShadow = true;
          const scr = new THREE.Mesh(
            new THREE.PlaneGeometry(0.79, 0.49),
            new THREE.MeshStandardMaterial({
              color: 0xffffff,
              map: texLib.laptopScreenMap,
              emissive: 0xffffff,
              emissiveMap: texLib.laptopScreenMap,
              emissiveIntensity: 0.78,
              roughness: 0.15,
            })
          );
          scr.position.z = 0.025;
          monGrp.add(frame, scr);
          grp.add(monGrp);
        });

        // Keyboard + PC Tower with tempered glass LED strip
        const kb = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.03, 0.26), matteSlateMat);
        kb.position.set(-0.22, 1.015, 0.18);
        const tower = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.82, 0.85), matteSlateMat);
        tower.position.set(0.95, 0.42, -0.12);
        tower.castShadow = true;
        const towerLed = new THREE.Mesh(
          new THREE.BoxGeometry(0.04, 0.56, 0.04),
          new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
        );
        towerLed.position.set(0.95, 0.46, 0.31);

        // Ergonomic Swivel Office Chair
        const chair = new THREE.Group();
        chair.position.set(-0.22, 0, 1.15);
        const cBase = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.06, 5), brushedAlumMat);
        cBase.position.y = 0.06;
        const cPost = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.48, 10), darkMetalMat);
        cPost.position.y = 0.3;
        const cSeat = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.1, 0.64), darkMetalMat);
        cSeat.position.y = 0.56;
        cSeat.castShadow = true;
        const cBack = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.76, 0.09), darkMetalMat);
        cBack.position.set(0, 0.98, 0.28);
        cBack.rotation.x = 0.08;
        chair.add(cBase, cPost, cSeat, cBack);

        grp.add(top, standL, standR, monArm, kb, tower, towerLed, chair);
        lanGroup.add(grp);
      };
      buildWorkstation(-4.2, 0.8);
      buildWorkstation(4.2, 0.8);

      // Local 4-Bay RAID NAS Server
      const nasGrp = new THREE.Group();
      nasGrp.position.set(-3.4, 0.14, -3.1);
      addContactShadow(lanGroup, -3.4, 0.155, -3.1, 1.7, 1.5);
      const nasBody = new THREE.Mesh(new THREE.BoxGeometry(1.12, 1.3, 0.94), darkMetalMat);
      nasBody.position.y = 0.65;
      nasBody.castShadow = true;
      const nasFace = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 1.12), serverFaceMat);
      nasFace.position.set(0, 0.65, 0.475);
      nasGrp.add(nasBody, nasFace);
      lanGroup.add(nasGrp);

      // Enterprise Multifunction Network Printer
      const prtGrp = new THREE.Group();
      prtGrp.position.set(3.6, 0.14, -2.9);
      addContactShadow(lanGroup, 3.6, 0.155, -2.9, 1.9, 1.6);
      const prtBase = new THREE.Mesh(
        new THREE.BoxGeometry(1.28, 1.15, 0.96),
        new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.36, metalness: 0.14 })
      );
      prtBase.position.y = 0.58;
      prtBase.castShadow = true;
      const prtTray = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 0.42), matteSlateMat);
      prtTray.position.set(0, 0.88, 0.56);
      const prtScanner = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.18, 1.0), darkMetalMat);
      prtScanner.position.y = 1.24;
      const prtGlow = new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.15, 0.04),
        new THREE.MeshBasicMaterial({ color: 0xfacc15 })
      );
      prtGlow.position.set(0.34, 1.12, 0.51);
      prtGrp.add(prtBase, prtTray, prtScanner, prtGlow);
      lanGroup.add(prtGrp);

      scopeCurves.lan = NETWORK_SCOPES.lan.routes.map((rt) => {
        const c = new THREE.CatmullRomCurve3(rt.points.map((p) => new THREE.Vector3(...p)));
        addCableTube(lanGroup, c, rt.colorHex, rt.id === 'lan-pcb-switch' ? 0.032 : 0.05, rt.id === 'lan-pcb-switch');
        return c;
      });
      NETWORK_SCOPES.lan.devices.forEach((d) =>
        registerDeviceHit(lanGroup, 'lan', d, new THREE.Vector3(...d.position), 1.35)
      );
    }

    // =========================================================================
    // DIORAMA 3: CAN (Campus Area Network — High-LOD Landscaped University Quad)
    // =========================================================================
    const canGroup = new THREE.Group();
    scopeGroups.can = canGroup;
    scene.add(canGroup);
    {
      const campusBase = new THREE.Mesh(
        new THREE.CylinderGeometry(11.8, 12.3, 0.34, 64),
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: texLib.grassAlbedo,
          normalMap: texLib.grassNormal,
          normalScale: new THREE.Vector2(0.7, 0.7),
          roughness: 0.9,
          metalness: 0.04,
        })
      );
      campusBase.position.y = -0.02;
      campusBase.receiveShadow = true;
      canGroup.add(campusBase);

      // Granite central courtyard plaza & reflective architectural monument
      const plazaDisc = new THREE.Mesh(
        new THREE.CylinderGeometry(2.55, 2.65, 0.08, 36),
        new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.68, metalness: 0.18 })
      );
      plazaDisc.position.y = 0.18;
      plazaDisc.receiveShadow = true;
      const fountainPool = new THREE.Mesh(
        new THREE.CylinderGeometry(1.15, 1.25, 0.2, 28),
        new THREE.MeshPhysicalMaterial({ color: 0x0ea5e9, roughness: 0.12, metalness: 0.15, clearcoat: 1 })
      );
      fountainPool.position.y = 0.25;
      const monumentSpire = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), brushedAlumMat);
      monumentSpire.scale.set(0.7, 1.9, 0.7);
      monumentSpire.position.y = 1.05;
      canGroup.add(plazaDisc, fountainPool, monumentSpire);

      // High-LOD Campus Building Builder (stepped plinth, cantilevered glass canopy, solar arrays & HVAC)
      const buildCampusBuilding = (
        x: number,
        z: number,
        w: number,
        h: number,
        d: number,
        accentHex: string
      ) => {
        const bGrp = new THREE.Group();
        bGrp.position.set(x, 0.14, z);
        addContactShadow(canGroup, x, 0.16, z, w + 1.8, d + 1.8);
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.48, 0.28, d + 0.48), darkMetalMat);
        plinth.position.y = 0.14;
        const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), facadeMat);
        body.position.y = h / 2 + 0.28;
        body.castShadow = true;
        body.receiveShadow = true;
        // Cantilevered glass entrance canopy facing plaza center
        const canopyDir = z < 0 ? 1 : -1;
        const canopy = new THREE.Mesh(new THREE.BoxGeometry(w * 0.55, 0.08, 0.72), glassMat);
        canopy.position.set(0, 0.92, canopyDir * (d / 2 + 0.34));
        const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.18, d + 0.2), darkMetalMat);
        roof.position.y = h + 0.36;
        const trim = new THREE.Mesh(
          new THREE.BoxGeometry(w + 0.24, 0.08, d + 0.24),
          new THREE.MeshBasicMaterial({ color: accentHex })
        );
        trim.position.y = h + 0.48;
        const penthouse = new THREE.Mesh(new THREE.BoxGeometry(w * 0.42, 0.52, d * 0.42), brushedAlumMat);
        penthouse.position.set(-w * 0.16, h + 0.72, 0);
        // Rooftop tilted solar array
        const solarPanel = new THREE.Mesh(
          new THREE.BoxGeometry(w * 0.36, 0.05, d * 0.55),
          new THREE.MeshStandardMaterial({
            color: 0xffffff,
            map: earthTex.solarCellMap,
            roughness: 0.24,
            metalness: 0.72,
          })
        );
        solarPanel.position.set(w * 0.24, h + 0.62, 0);
        solarPanel.rotation.x = 0.28;
        bGrp.add(plinth, body, canopy, roof, trim, penthouse, solarPanel);
        canGroup.add(bGrp);
      };

      buildCampusBuilding(0, -5.2, 4.0, 3.35, 2.6, '#10b981');
      buildCampusBuilding(-6.4, 1.4, 3.2, 2.6, 2.8, '#38bdf8');
      buildCampusBuilding(6.4, 1.2, 3.4, 2.35, 2.6, '#facc15');
      buildCampusBuilding(0, 6.2, 3.5, 2.15, 2.4, '#2dd4bf');

      // 3-Tier Realistic Instanced Campus Trees (32 trees = 3 draw calls total!)
      const treeCoords: [number, number][] = [];
      for (let i = 0; i < 32; i++) {
        const ang = (i / 32) * Math.PI * 2 + 0.11;
        const rad = i % 2 === 0 ? 9.6 : 4.35;
        const tx = Math.cos(ang) * rad;
        const tz = Math.sin(ang) * rad;
        if (Math.abs(tx) < 1.35 || Math.abs(tz) < 1.35) continue;
        treeCoords.push([tx, tz]);
      }
      const trunkInst = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(0.07, 0.13, 0.8, 7),
        new THREE.MeshStandardMaterial({ color: 0x4b3621, roughness: 0.92 }),
        treeCoords.length
      );
      const crownLowInst = new THREE.InstancedMesh(
        new THREE.ConeGeometry(0.62, 1.05, 8),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }),
        treeCoords.length
      );
      const crownTopInst = new THREE.InstancedMesh(
        new THREE.ConeGeometry(0.42, 0.92, 8),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82 }),
        treeCoords.length
      );
      treeCoords.forEach(([tx, tz], idx) => {
        const sc = 0.82 + (idx % 4) * 0.14;
        _dummy.position.set(tx, 0.52, tz);
        _dummy.scale.set(sc, sc, sc);
        _dummy.rotation.set(0, idx * 0.7, 0);
        _dummy.updateMatrix();
        trunkInst.setMatrixAt(idx, _dummy.matrix);

        _dummy.position.set(tx, 1.08 * sc, tz);
        _dummy.updateMatrix();
        crownLowInst.setMatrixAt(idx, _dummy.matrix);
        _tmpColor.setHex(idx % 3 === 0 ? 0x166534 : idx % 2 === 0 ? 0x15803d : 0x14532d);
        crownLowInst.setColorAt(idx, _tmpColor);

        _dummy.position.set(tx, 1.62 * sc, tz);
        _dummy.updateMatrix();
        crownTopInst.setMatrixAt(idx, _dummy.matrix);
        _tmpColor.setHex(idx % 2 === 0 ? 0x22c55e : 0x16a34a);
        crownTopInst.setColorAt(idx, _tmpColor);
      });
      trunkInst.computeBoundingSphere();
      crownLowInst.computeBoundingSphere();
      crownTopInst.computeBoundingSphere();
      canGroup.add(trunkInst, crownLowInst, crownTopInst);

      // Instanced Warm Campus Walkway Streetlamps (12 lamps = 2 draw calls!)
      const lampCount = 12;
      const poleInst = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(0.035, 0.05, 1.35, 6),
        darkMetalMat,
        lampCount
      );
      const globeInst = new THREE.InstancedMesh(
        new THREE.SphereGeometry(0.1, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xfde68a }),
        lampCount
      );
      for (let i = 0; i < lampCount; i++) {
        const ang = (i / lampCount) * Math.PI * 2 + 0.25;
        const lx = Math.cos(ang) * 3.1;
        const lz = Math.sin(ang) * 3.1;
        _dummy.position.set(lx, 0.82, lz);
        _dummy.scale.set(1, 1, 1);
        _dummy.rotation.set(0, 0, 0);
        _dummy.updateMatrix();
        poleInst.setMatrixAt(i, _dummy.matrix);
        _dummy.position.set(lx, 1.54, lz);
        _dummy.updateMatrix();
        globeInst.setMatrixAt(i, _dummy.matrix);
      }
      poleInst.computeBoundingSphere();
      globeInst.computeBoundingSphere();
      canGroup.add(poleInst, globeInst);

      scopeCurves.can = NETWORK_SCOPES.can.routes.map((rt) => {
        const c = new THREE.CatmullRomCurve3(rt.points.map((p) => new THREE.Vector3(...p)));
        addCableTube(canGroup, c, rt.colorHex, 0.075, false);
        return c;
      });
      NETWORK_SCOPES.can.devices.forEach((d) =>
        registerDeviceHit(canGroup, 'can', d, new THREE.Vector3(...d.position), 1.85)
      );
    }

    // =========================================================================
    // DIORAMA 4: MAN (Metropolitan Area Network — High-LOD City Skyline + Metro Ring)
    // =========================================================================
    const manGroup = new THREE.Group();
    scopeGroups.man = manGroup;
    scene.add(manGroup);
    {
      const cityBase = new THREE.Mesh(
        new THREE.CylinderGeometry(13.8, 14.4, 0.36, 64),
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: texLib.asphaltAlbedo,
          normalMap: texLib.asphaltNormal,
          normalScale: new THREE.Vector2(0.75, 0.75),
          roughnessMap: texLib.asphaltRoughness,
          roughness: 0.82,
          metalness: 0.16,
        })
      );
      cityBase.position.y = -0.02;
      cityBase.receiveShadow = true;
      manGroup.add(cityBase);

      // Instanced Dense City Skyline Towers + Rooftop Parapets (54 skyscrapers in 2 draw calls!)
      const bgCoords: [number, number, number, number][] = [];
      for (let i = 0; i < 54; i++) {
        const ang = (i / 54) * Math.PI * 2 + 0.07;
        const rad = 2.6 + ((i * 4.13) % 9.4);
        const bx = Math.cos(ang) * rad;
        const bz = Math.sin(ang) * rad;
        const nearHero = NETWORK_SCOPES.man.devices.some(
          (d) => Math.hypot(bx - d.position[0], bz - d.position[2]) < 2.95
        );
        if (nearHero) continue;
        const h = 1.35 + ((i * 2.17) % 4.1);
        const w = 0.82 + (i % 3) * 0.26;
        bgCoords.push([bx, bz, w, h]);
      }
      const bgTowerInst = new THREE.InstancedMesh(
        new THREE.BoxGeometry(1, 1, 1),
        facadeMat,
        bgCoords.length
      );
      const bgCapInst = new THREE.InstancedMesh(
        new THREE.BoxGeometry(1.06, 0.12, 1.06),
        darkMetalMat,
        bgCoords.length
      );
      bgCoords.forEach(([bx, bz, w, h], idx) => {
        const rotY = (idx % 4) * (Math.PI / 2);
        _dummy.position.set(bx, h / 2 + 0.16, bz);
        _dummy.scale.set(w, h, w * 0.88);
        _dummy.rotation.set(0, rotY, 0);
        _dummy.updateMatrix();
        bgTowerInst.setMatrixAt(idx, _dummy.matrix);

        _dummy.position.set(bx, h + 0.2, bz);
        _dummy.scale.set(w, 1, w * 0.88);
        _dummy.updateMatrix();
        bgCapInst.setMatrixAt(idx, _dummy.matrix);
      });
      bgTowerInst.computeBoundingSphere();
      bgCapInst.computeBoundingSphere();
      manGroup.add(bgTowerInst, bgCapInst);

      // Instanced Warm Avenue Streetlights (20 lights = 1 draw call!)
      const manLightInst = new THREE.InstancedMesh(
        new THREE.SphereGeometry(0.09, 6, 6),
        new THREE.MeshBasicMaterial({ color: 0xfef08a }),
        20
      );
      for (let i = 0; i < 20; i++) {
        const ang = (i / 20) * Math.PI * 2;
        const rad = i % 2 === 0 ? 5.2 : 10.6;
        _dummy.position.set(Math.cos(ang) * rad, 0.72, Math.sin(ang) * rad);
        _dummy.scale.set(1, 1, 1);
        _dummy.rotation.set(0, 0, 0);
        _dummy.updateMatrix();
        manLightInst.setMatrixAt(i, _dummy.matrix);
      }
      manLightInst.computeBoundingSphere();
      manGroup.add(manLightInst);

      // Hero Landmark 1: Metro IXP & Regional Data Center (chiller units + twin parabolic dishes)
      const ixpGrp = new THREE.Group();
      ixpGrp.position.set(0, 0.16, -6.5);
      addContactShadow(manGroup, 0, 0.17, -6.5, 4.8, 3.8);
      const ixpBody = new THREE.Mesh(new THREE.BoxGeometry(3.4, 4.35, 2.5), facadeMat);
      ixpBody.position.y = 2.18;
      ixpBody.castShadow = true;
      const ixpCrown = new THREE.Mesh(
        new THREE.BoxGeometry(3.52, 0.14, 2.62),
        new THREE.MeshBasicMaterial({ color: 0x22d3ee })
      );
      ixpCrown.position.y = 4.4;
      const ixpChiller = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.48, 0.9), brushedAlumMat);
      ixpChiller.position.set(-0.75, 4.72, 0);
      const ixpDish = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.14, 0.36, 18), brushedAlumMat);
      ixpDish.position.set(0.75, 4.78, 0);
      ixpDish.rotation.z = -0.35;
      ixpGrp.add(ixpBody, ixpCrown, ixpChiller, ixpDish);
      manGroup.add(ixpGrp);

      // Hero Landmark 2: Stepped CBD Financial Skyscraper Spire + Helipad Ring
      const cbdGrp = new THREE.Group();
      cbdGrp.position.set(-7.5, 0.16, 1.5);
      addContactShadow(manGroup, -7.5, 0.17, 1.5, 4.2, 4.2);
      const cbdBase = new THREE.Mesh(new THREE.BoxGeometry(2.65, 4.6, 2.65), facadeMat);
      cbdBase.position.y = 2.3;
      cbdBase.castShadow = true;
      const cbdTier = new THREE.Mesh(new THREE.BoxGeometry(1.85, 1.55, 1.85), facadeMat);
      cbdTier.position.y = 5.35;
      const cbdTrim = new THREE.Mesh(
        new THREE.BoxGeometry(1.94, 0.1, 1.94),
        new THREE.MeshBasicMaterial({ color: 0xf59e0b })
      );
      cbdTrim.position.y = 6.16;
      const heliRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.55, 0.04, 8, 24),
        new THREE.MeshBasicMaterial({ color: 0xfacc15 })
      );
      heliRing.rotation.x = Math.PI / 2;
      heliRing.position.y = 6.24;
      const cbdSpire = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.14, 1.65, 10), brushedAlumMat);
      cbdSpire.position.y = 7.02;
      cbdGrp.add(cbdBase, cbdTier, cbdTrim, heliRing, cbdSpire);
      manGroup.add(cbdGrp);

      // Hero Landmark 3: 5G Metro Macro Lattice Tower (4 angled legs + 3-sector MIMO antennas + aviation beacon)
      const t5gGrp = new THREE.Group();
      t5gGrp.position.set(7.6, 0.16, -0.5);
      addContactShadow(manGroup, 7.6, 0.17, -0.5, 3.4, 3.4);
      const t5gPad = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.45, 0.36, 8), darkMetalMat);
      t5gPad.position.y = 0.18;
      const t5gCore = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.44, 5.4, 6), brushedAlumMat);
      t5gCore.position.y = 2.9;
      t5gCore.castShadow = true;
      for (let s = 0; s < 3; s++) {
        const ang = (s / 3) * Math.PI * 2;
        const sector = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.92, 0.14), brushedAlumMat);
        sector.position.set(Math.cos(ang) * 0.52, 4.95, Math.sin(ang) * 0.52);
        sector.rotation.y = -ang + Math.PI / 2;
        t5gGrp.add(sector);
      }
      const t5gRing = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.04, 8, 20), darkMetalMat);
      t5gRing.rotation.x = Math.PI / 2;
      t5gRing.position.y = 4.95;
      manBeaconMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
      const t5gBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 12), manBeaconMat);
      t5gBeacon.position.y = 5.82;
      t5gGrp.add(t5gPad, t5gCore, t5gRing, t5gBeacon);
      manGroup.add(t5gGrp);

      // Hero Landmark 4: Civic Hospital & Gov Hub (glass atrium + emerald roof ring)
      const civGrp = new THREE.Group();
      civGrp.position.set(0.6, 0.16, 7.2);
      addContactShadow(manGroup, 0.6, 0.17, 7.2, 4.5, 3.4);
      const civBody = new THREE.Mesh(new THREE.BoxGeometry(3.45, 3.0, 2.4), facadeMat);
      civBody.position.y = 1.5;
      civBody.castShadow = true;
      const civAtrium = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.2, 0.55), glassMat);
      civAtrium.position.set(0, 1.12, -1.35);
      const civTrim = new THREE.Mesh(
        new THREE.BoxGeometry(3.55, 0.12, 2.5),
        new THREE.MeshBasicMaterial({ color: 0x34d399 })
      );
      civTrim.position.y = 3.06;
      civGrp.add(civBody, civAtrium, civTrim);
      manGroup.add(civGrp);

      scopeCurves.man = NETWORK_SCOPES.man.routes.map((rt) => {
        const c = new THREE.CatmullRomCurve3(rt.points.map((p) => new THREE.Vector3(...p)));
        addCableTube(manGroup, c, rt.colorHex, rt.id === 'man-5g-ixp' ? 0.045 : 0.095, rt.id === 'man-5g-ixp');
        return c;
      });
      NETWORK_SCOPES.man.devices.forEach((d) =>
        registerDeviceHit(manGroup, 'man', d, new THREE.Vector3(...d.position), 2.15)
      );
    }

    // =========================================================================
    // DIORAMA 5: WAN (Wide Area Network — High-LOD Mini-Earth + Subsea + LEO)
    // =========================================================================
    const wanGroup = new THREE.Group();
    scopeGroups.wan = wanGroup;
    scene.add(wanGroup);
    {
      const earthCenterY = 0.5;
      const earthSphere = new THREE.Mesh(
        new THREE.SphereGeometry(MINI_EARTH_RADIUS, 64, 48),
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: earthTex.albedoMap,
          normalMap: earthTex.normalMap,
          normalScale: new THREE.Vector2(0.82, 0.82),
          emissive: 0xffffff,
          emissiveMap: earthTex.emissiveMap,
          emissiveIntensity: 0.98,
          roughnessMap: earthTex.roughnessMap,
          roughness: 1.0,
          metalness: 0.15,
          bumpMap: earthTex.bumpMap,
          bumpScale: 0.14,
          envMapIntensity: 0.55,
        })
      );
      earthSphere.position.y = earthCenterY;
      wanGroup.add(earthSphere);

      wanCloudMesh = new THREE.Mesh(
        new THREE.SphereGeometry(MINI_EARTH_RADIUS + 0.085, 48, 32),
        new THREE.MeshStandardMaterial({
          map: earthTex.cloudMap,
          transparent: true,
          opacity: 0.36,
          roughness: 0.9,
          depthWrite: false,
        })
      );
      wanCloudMesh.position.y = earthCenterY;
      wanGroup.add(wanCloudMesh);

      const wanAtmo = new THREE.Mesh(
        new THREE.SphereGeometry(MINI_EARTH_RADIUS + 0.44, 48, 32),
        new THREE.ShaderMaterial({
          vertexShader: `
            varying vec3 vNormal;
            varying vec3 vViewDir;
            void main() {
              vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
              vNormal = normalize(normalMatrix * normal);
              vViewDir = normalize(-mvPos.xyz);
              gl_Position = projectionMatrix * mvPos;
            }
          `,
          fragmentShader: `
            varying vec3 vNormal;
            varying vec3 vViewDir;
            void main() {
              float rim = pow(0.67 - dot(vNormal, vViewDir), 2.65);
              gl_FragColor = vec4(0.18, 0.78, 1.0, 1.0) * clamp(rim, 0.0, 1.0) * 0.9;
            }
          `,
          blending: THREE.AdditiveBlending,
          side: THREE.BackSide,
          transparent: true,
          depthWrite: false,
        })
      );
      wanAtmo.position.y = earthCenterY;
      wanGroup.add(wanAtmo);

      const wanHubPositions: Record<string, THREE.Vector3> = {};
      NETWORK_SCOPES.wan.devices.forEach((dev) => {
        const geo = WAN_COORDS[dev.id];
        const r = MINI_EARTH_RADIUS + (geo.alt ?? 0);
        const [x, y, z] = latLonToVec3(geo.lat, geo.lon, r);
        const pos = new THREE.Vector3(x, y + earthCenterY, z);
        wanHubPositions[dev.id] = pos;

        const normal = new THREE.Vector3(x, y, z).normalize();
        const marker = new THREE.Group();
        marker.position.copy(pos);
        marker.quaternion.setFromUnitVectors(_upAxis, normal);

        if (dev.id === 'wan-leo') {
          wanLeoGroup = marker;
          wanLeoBase.copy(pos);
          const bus = new THREE.Mesh(
            new THREE.CylinderGeometry(0.18, 0.18, 0.4, 8),
            brassTrimMat
          );
          bus.rotation.z = Math.PI / 2;
          const wingGeo = new THREE.BoxGeometry(0.32, 0.025, 0.95);
          const solarMat = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            map: earthTex.solarCellMap,
            emissive: 0x1d4ed8,
            emissiveIntensity: 0.45,
            roughness: 0.22,
            metalness: 0.65,
          });
          const wL = new THREE.Mesh(wingGeo, solarMat);
          wL.position.z = -0.66;
          const wR = new THREE.Mesh(wingGeo, solarMat);
          wR.position.z = 0.66;
          const satDish = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.04, 0.12, 12), brushedAlumMat);
          satDish.position.y = -0.22;
          marker.add(bus, wL, wR, satDish);
        } else {
          const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.06, 12), darkMetalMat);
          pad.position.y = 0.03;
          const pin = new THREE.Mesh(
            new THREE.CylinderGeometry(0.05, 0.1, 0.38, 10),
            brushedAlumMat
          );
          pin.position.y = 0.22;
          const orb = new THREE.Mesh(
            new THREE.SphereGeometry(0.13, 12, 12),
            new THREE.MeshBasicMaterial({ color: dev.accentHex })
          );
          orb.position.y = 0.46;
          marker.add(pad, pin, orb);
        }

        wanGroup.add(marker);
        registerDeviceHit(wanGroup, 'wan', dev, pos, 0.85);
      });

      // Build Geodesic Subsea & LEO Routes for WAN
      scopeCurves.wan = NETWORK_SCOPES.wan.routes.map((rt) => {
        const a = WAN_COORDS[rt.from];
        const b = WAN_COORDS[rt.to];
        const isSat = rt.to === 'wan-leo' || rt.from === 'wan-leo';
        const rawPts = createGeodesicArcPoints(
          a.lat,
          a.lon,
          b.lat,
          b.lon,
          MINI_EARTH_RADIUS,
          isSat ? 0.45 : 0.85,
          24
        );
        const vecs = rawPts.map(([px, py, pz], idx) => {
          if (isSat) {
            const t = idx / (rawPts.length - 1);
            const len = Math.hypot(px, py, pz) || 1;
            const r = MINI_EARTH_RADIUS + (a.alt ?? 0.08) + ((b.alt ?? 0.08) - (a.alt ?? 0.08)) * t + Math.sin(Math.PI * t) * 0.4;
            return new THREE.Vector3((px / len) * r, (py / len) * r + earthCenterY, (pz / len) * r);
          }
          return new THREE.Vector3(px, py + earthCenterY, pz);
        });
        const c = new THREE.CatmullRomCurve3(vecs);
        addCableTube(wanGroup, c, rt.colorHex, isSat ? 0.032 : 0.05, isSat);
        return c;
      });
    }

    // =========================================================================
    // PRE-ALLOCATED MOVING PACKET POOL + HIT SPHERES + ADDITIVE TRAILS
    // =========================================================================
    interface PacketVisualSlot {
      core: THREE.Mesh;
      hitSphere: THREE.Mesh;
      halo: THREE.Sprite;
      trails: THREE.Sprite[];
    }
    const packetCoreGeo = new THREE.SphereGeometry(0.15, 12, 12);
    const packetHitGeo = new THREE.SphereGeometry(0.75, 10, 10);
    const packetHitMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      colorWrite: false,
    });
    const packetSlots: PacketVisualSlot[] = [];
    const packetGroup = new THREE.Group();
    scene.add(packetGroup);

    for (let i = 0; i < PACKET_POOL_SIZE; i++) {
      const core = new THREE.Mesh(
        packetCoreGeo,
        new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
      );
      core.visible = false;
      packetGroup.add(core);

      const hitSphere = new THREE.Mesh(packetHitGeo, packetHitMat);
      hitSphere.visible = false;
      hitSphere.userData.packetSlotIndex = i;
      packetGroup.add(hitSphere);

      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: texLib.glowSpriteMap,
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.56,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      halo.scale.set(0.78, 0.78, 1);
      halo.visible = false;
      packetGroup.add(halo);

      const trails: THREE.Sprite[] = [];
      for (let t = 0; t < TRAIL_SEGMENTS; t++) {
        const ratio = 1 - (t + 1) / (TRAIL_SEGMENTS + 1);
        const sp = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: texLib.glowSpriteMap,
            color: 0x38bdf8,
            transparent: true,
            opacity: ratio * 0.34,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        const s = 0.48 * ratio + 0.08;
        sp.scale.set(s, s, 1);
        sp.visible = false;
        packetGroup.add(sp);
        trails.push(sp);
      }
      packetSlots.push({ core, hitSphere, halo, trails });
    }

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycasting (Packets first, then active scope devices)
    const raycaster = new THREE.Raycaster();
    const activePacketTargets: THREE.Mesh[] = [];
    const activeDeviceTargets: THREE.Mesh[] = [];
    let pointerDownX = 0;
    let pointerDownY = 0;
    let lastHoverTime = 0;
    let hoveredPacketSlot = -1;

    const getPacketTargets = () => {
      activePacketTargets.length = 0;
      for (let i = 0; i < PACKET_POOL_SIZE; i++) {
        if (packetSlots[i].core.visible) activePacketTargets.push(packetSlots[i].hitSphere);
      }
      return activePacketTargets;
    };

    const getDeviceTargets = () => {
      activeDeviceTargets.length = 0;
      const curScope = simStateRef.current.activeScope;
      for (let i = 0; i < deviceHitProxies.length; i++) {
        if (deviceHitProxies[i].userData.scopeId === curScope) {
          activeDeviceTargets.push(deviceHitProxies[i]);
        }
      }
      return activeDeviceTargets;
    };

    const setMouseNdc = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      _ndcMouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _ndcMouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      const dx = e.clientX - pointerDownX;
      const dy = e.clientY - pointerDownY;
      if (dx * dx + dy * dy > 42) return;

      setMouseNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(_ndcMouse, camera);

      const pktHits = raycaster.intersectObjects(getPacketTargets(), false);
      if (pktHits.length > 0) {
        const slotIdx = pktHits[0].object.userData.packetSlotIndex as number | undefined;
        if (typeof slotIdx === 'number') {
          const pkt = simStateRef.current.packets[slotIdx];
          if (pkt) {
            simStateRef.current.isPlaying = false;
            onInspectPacketRef.current(buildScopePacketHeader(pkt));
            return;
          }
        }
      }

      // 2D screen-space fallback so tapping/clicking moving packets is effortless on mobile & desktop
      const rect = renderer.domElement.getBoundingClientRect();
      const localX = e.clientX - rect.left;
      const localY = e.clientY - rect.top;
      let nearestIdx = -1;
      let nearestDistSq = 32 * 32;
      for (let i = 0; i < PACKET_POOL_SIZE; i++) {
        if (!packetSlots[i].core.visible) continue;
        _v3A.copy(packetSlots[i].core.position).project(camera);
        const p2d = ndcToScreen(_v3A.x, _v3A.y, _v3A.z, rect.width, rect.height);
        if (!p2d.visible) continue;
        const dSq = (p2d.x - localX) ** 2 + (p2d.y - localY) ** 2;
        if (dSq < nearestDistSq) {
          nearestDistSq = dSq;
          nearestIdx = i;
        }
      }
      if (nearestIdx >= 0) {
        const pkt = simStateRef.current.packets[nearestIdx];
        if (pkt) {
          simStateRef.current.isPlaying = false;
          onInspectPacketRef.current(buildScopePacketHeader(pkt));
          return;
        }
      }

      const devHits = raycaster.intersectObjects(getDeviceTargets(), false);
      if (devHits.length > 0) {
        const dev = devHits[0].object.userData.device as ScopeDeviceSpec | undefined;
        if (dev) onSelectDeviceRef.current(dev);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverTime < 65) return;
      lastHoverTime = now;
      setMouseNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(_ndcMouse, camera);

      const pktHits = raycaster.intersectObjects(getPacketTargets(), false);
      if (pktHits.length > 0) {
        hoveredPacketSlot = (pktHits[0].object.userData.packetSlotIndex as number) ?? -1;
        renderer.domElement.style.cursor = 'pointer';
        return;
      }
      hoveredPacketSlot = -1;
      const devHits = raycaster.intersectObjects(getDeviceTargets(), false);
      renderer.domElement.style.cursor =
        devHits.length > 0 ? 'pointer' : navModeRef.current === 'move' ? 'move' : 'grab';
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('Konteks grafis 3D terputus. Memulihkan tampilan...');
    };
    const onContextRestored = () => setWebglError(null);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const onResize = () => {
      if (!mountRef.current) return;
      viewportWidth = mountRef.current.clientWidth || window.innerWidth;
      viewportHeight = mountRef.current.clientHeight || window.innerHeight;
      camera.aspect = viewportWidth / viewportHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(viewportWidth, viewportHeight);
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      applyCameraGoalForScope(simStateRef.current.activeScope);
    };
    window.addEventListener('resize', onResize);

    // Sync initial HUD
    {
      const spec = NETWORK_SCOPES[simStateRef.current.activeScope];
      onHudUpdateRef.current({
        logs: simStateRef.current.logs,
        phaseLabel: `${spec.code} · ${spec.rangeLabel}`,
        isPrimaryCableCut: false,
        activePacketCount: simStateRef.current.packets.length,
      });
    }

    // Animation Loop
    let disposed = false;
    let frameId = 0;
    let lastTs = performance.now();
    let elapsed = 0;
    let currentCoverageRadius = NETWORK_SCOPES[simStateRef.current.activeScope].coverageRadius3D;
    let lastSyncedLogId = simStateRef.current.nextLogId;

    const afterDraw = (cb: () => void) => {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (st === gl.UNSIGNALED) frameId = window.setTimeout(poll, 5);
          else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 90);
      }
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const rawDt = Math.min((now - lastTs) / 1000, 0.1);
      lastTs = now;

      const simState = simStateRef.current;
      const { scopeChangedTo } = stepScopeSimulation(simState, rawDt, (proto, isFailover) => {
        if (isPacketVisibleForFilter(proto, protocolFilterRef.current)) {
          ambientAudio.playJunctionPing(proto, isFailover);
        }
      });
      if (scopeChangedTo) {
        applyCameraGoalForScope(scopeChangedTo);
        onScopeChangeRef.current(scopeChangedTo);
      }

      const animDt = simState.isPlaying ? rawDt * simState.speed : rawDt * 0.12;
      elapsed += animDt;

      // Crisp Cross-Scale Diorama Switch (inactive dioramas immediately culled — zero overlap!)
      const activeId = simState.activeScope;
      if (renderer.domElement.getAttribute('data-scope') !== activeId) {
        renderer.domElement.setAttribute('data-scope', activeId);
      }
      for (let i = 0; i < SCOPE_IDS.length; i++) {
        const id = SCOPE_IDS[i];
        const grp = scopeGroups[id];
        if (id !== activeId) {
          scopeBlend[id] = 0;
          grp.visible = false;
        } else {
          grp.visible = true;
          const nextBlend = THREE.MathUtils.damp(scopeBlend[id], 1, 9.0, Math.max(rawDt, 0.016));
          scopeBlend[id] = Math.abs(1 - nextBlend) < 0.005 ? 1 : nextBlend;
          const sc = 0.86 + scopeBlend[id] * 0.14;
          grp.scale.set(sc, sc, sc);
        }
      }

      // Dynamic Day/Night Light & Fog Cycle (synced with global HUD clock)
      dayNightRef.current.timeHours = stepDayNightTime(
        dayNightRef.current.timeHours,
        rawDt,
        dayNightRef.current.paused
      );
      const dn = evaluateDayNightLighting(dayNightRef.current.timeHours);
      keyLight.position.set(dn.sunDir[0] * 28, dn.sunDir[1] * 28, dn.sunDir[2] * 28);
      keyLight.color.setHex(dn.keyColorHex);
      keyLight.intensity = dn.keyIntensity;
      hemiLight.color.setHex(dn.hemiSkyHex);
      hemiLight.groundColor.setHex(dn.hemiGroundHex);
      hemiLight.intensity = dn.hemiIntensity;
      rimLight.color.setHex(dn.rimColorHex);
      rimLight.intensity = dn.rimIntensity;
      (scene.background as THREE.Color).setHex(dn.skyBgHex);
      const scopeFog = scene.fog as THREE.FogExp2 | null;
      if (scopeFog) {
        scopeFog.color.setHex(dn.fogHex);
        scopeFog.density = dn.fogDensity;
      }
      if (renderer.domElement.getAttribute('data-day-night-phase') !== dn.phase) {
        renderer.domElement.setAttribute('data-day-night-phase', dn.phase);
      }

      // Smooth Coverage Boundary Ring
      const activeSpec = NETWORK_SCOPES[activeId];
      currentCoverageRadius = THREE.MathUtils.damp(
        currentCoverageRadius,
        activeSpec.coverageRadius3D,
        6.5,
        Math.max(rawDt, 0.016)
      );
      coverageRingGroup.visible = activeId !== 'wan';
      stageFloor.visible = activeId !== 'wan';
      coverageMainRing.scale.set(currentCoverageRadius, currentCoverageRadius, 1);
      (coverageMainRing.material as THREE.MeshBasicMaterial).color.set(activeSpec.accentHex);
      const pulsePhase = (elapsed * 0.42) % 1;
      const pRad = currentCoverageRadius * (0.65 + pulsePhase * 0.42);
      coveragePulseRing.scale.set(pRad, pRad, 1);
      (coveragePulseRing.material as THREE.MeshBasicMaterial).color.set(activeSpec.accentHex);
      (coveragePulseRing.material as THREE.MeshBasicMaterial).opacity = (1 - pulsePhase) * 0.42;

      // Wireless Signal Rings (PAN Bluetooth / LAN Wi-Fi 6E)
      for (let i = 0; i < animatedRings.length; i++) {
        const item = animatedRings[i];
        const ph = (elapsed * item.speed + item.phase) % 1;
        const sc = 0.65 + ph * item.maxScale;
        item.mesh.scale.set(sc, sc, 1);
        (item.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - ph) * 0.6;
      }

      // MAN 5G Aviation Beacon Blink
      if (manBeaconMat && scopeGroups.man.visible) {
        const blink = Math.sin(elapsed * 5.2) > 0.1;
        manBeaconMat.color.setHex(blink ? 0xff2e2e : 0x5c1111);
      }

      // WAN Cloud Drift & LEO Satellite Orbit Bob
      if (wanCloudMesh && scopeGroups.wan.visible) {
        wanCloudMesh.rotation.y += animDt * 0.025;
      }
      if (wanLeoGroup && scopeGroups.wan.visible) {
        wanLeoGroup.position.copy(wanLeoBase);
        wanLeoGroup.position.y += Math.sin(elapsed * 1.2) * 0.22;
        wanLeoGroup.rotation.y += animDt * 0.45;
      }

      // Update Moving Data Packets along Active Scope Curves
      const activeCurves = scopeCurves[activeId];
      const activeProtoFilter = protocolFilterRef.current;
      let firstPktProjected = false;
      let visTcp = 0;
      let visUdp = 0;
      let visIcmp = 0;
      const pktScaleFactor = activeId === 'pan' ? 0.58 : activeId === 'lan' ? 0.78 : 0.96;

      for (let i = 0; i < PACKET_POOL_SIZE; i++) {
        const slot = packetSlots[i];
        const pkt = simState.packets[i];
        if (
          !pkt ||
          pkt.scopeId !== activeId ||
          !activeCurves[pkt.routeIndex] ||
          !isPacketVisibleForFilter(pkt.transportProtocol, activeProtoFilter)
        ) {
          slot.core.visible = false;
          slot.hitSphere.visible = false;
          slot.halo.visible = false;
          for (let k = 0; k < TRAIL_SEGMENTS; k++) slot.trails[k].visible = false;
          continue;
        }

        if (pkt.transportProtocol === 'TCP') visTcp += 1;
        else if (pkt.transportProtocol === 'UDP') visUdp += 1;
        else visIcmp += 1;

        const curve = activeCurves[pkt.routeIndex];
        const clampedT = Math.max(0, Math.min(1, pkt.direction === 1 ? pkt.t : 1 - pkt.t));
        curve.getPointAt(clampedT, _v3A);

        const isHighlighted =
          hoveredPacketSlot === i || inspectedPacketIdRef.current === pkt.id;
        const cScale = pktScaleFactor * (isHighlighted ? 1.55 : 1.0);
        const hScale = pktScaleFactor * (isHighlighted ? 1.35 : 0.82);

        slot.core.visible = true;
        slot.core.position.copy(_v3A);
        slot.core.scale.set(cScale, cScale, cScale);
        (slot.core.material as THREE.MeshBasicMaterial).color.set(pkt.colorHex);

        slot.hitSphere.visible = true;
        slot.hitSphere.position.copy(_v3A);

        slot.halo.visible = true;
        slot.halo.position.copy(_v3A);
        slot.halo.scale.set(hScale, hScale, 1);
        (slot.halo.material as THREE.SpriteMaterial).color.set(pkt.colorHex);

        if (!firstPktProjected) {
          _v3B.copy(_v3A).project(camera);
          const scPos = ndcToScreen(_v3B.x, _v3B.y, _v3B.z, viewportWidth, viewportHeight);
          if (
            scPos.visible &&
            scPos.x > 40 &&
            scPos.x < viewportWidth - 40 &&
            scPos.y > 70 &&
            scPos.y < viewportHeight - 160
          ) {
            renderer.domElement.setAttribute(
              'data-first-packet',
              `${Math.round(scPos.x)},${Math.round(scPos.y)}`
            );
            firstPktProjected = true;
          }
        }

        for (let k = 0; k < TRAIL_SEGMENTS; k++) {
          const offset = (k + 1) * 0.032 * pkt.direction;
          const trailT = clampedT - offset;
          const sp = slot.trails[k];
          if (trailT >= 0 && trailT <= 1) {
            curve.getPointAt(trailT, _v3B);
            sp.visible = true;
            sp.position.copy(_v3B);
            (sp.material as THREE.SpriteMaterial).color.set(pkt.colorHex);
          } else {
            sp.visible = false;
          }
        }
      }
      const protoSummary = `TCP:${visTcp},UDP:${visUdp},ICMP:${visIcmp}`;
      if (renderer.domElement.getAttribute('data-visible-by-protocol') !== protoSummary) {
        renderer.domElement.setAttribute('data-visible-by-protocol', protoSummary);
        renderer.domElement.setAttribute('data-visible-packets', String(visTcp + visUdp + visIcmp));
      }

      // Screen-Space Directional Move Mode (D-Pad / WASD / Arrow keys)
      const movedManually = stepCameraMovePan(
        camera,
        controls,
        moveInputRef.current,
        SCOPE_PAN_BOUNDS,
        rawDt,
        0.72
      );
      if (movedManually) {
        cameraGoalRef.current.active = false;
      }

      // Smooth Spherical Orbit Camera Transition (orbits around Earth/dioramas, never clips inside!)
      if (cameraGoalRef.current.active) {
        const factor = 1 - Math.exp(-7.5 * Math.max(rawDt, 0.016));
        controls.target.lerp(cameraGoalRef.current.target, factor);

        _v3A.copy(camera.position).sub(controls.target);
        _v3B.copy(cameraGoalRef.current.position).sub(cameraGoalRef.current.target);
        _sphCur.setFromVector3(_v3A);
        _sphGoal.setFromVector3(_v3B);

        const dTheta =
          (((_sphGoal.theta - _sphCur.theta + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
        _sphCur.theta += dTheta * factor;
        _sphCur.phi += (_sphGoal.phi - _sphCur.phi) * factor;
        _sphCur.radius += (_sphGoal.radius - _sphCur.radius) * factor;

        camera.position.setFromSpherical(_sphCur).add(controls.target);

        if (
          camera.position.distanceToSquared(cameraGoalRef.current.position) < 0.04 &&
          controls.target.distanceToSquared(cameraGoalRef.current.target) < 0.02
        ) {
          camera.position.copy(cameraGoalRef.current.position);
          controls.target.copy(cameraGoalRef.current.target);
          cameraGoalRef.current.active = false;
        }
      }
      controls.update();
      syncCameraOffsetAttr(renderer.domElement, controls.target);

      renderer.render(scene, camera);

      // Project 3D-to-2D Labels for Active Scope Devices Only
      const labelsOn = showLabelsRef.current;
      for (const sId of SCOPE_IDS) {
        const devs = NETWORK_SCOPES[sId].devices;
        const isCurrent = sId === activeId;
        for (let j = 0; j < devs.length; j++) {
          const dev = devs[j];
          const el = labelRefs.current[dev.id];
          if (!el) continue;

          if (!labelsOn || !isCurrent) {
            el.style.opacity = '0';
            el.style.pointerEvents = 'none';
            continue;
          }

          const anchor =
            dev.id === 'wan-leo' && wanLeoGroup
              ? wanLeoGroup.position
              : deviceWorldAnchors[dev.id];
          if (!anchor) continue;

          // Front-hemisphere culling for WAN mini-Earth labels
          if (activeId === 'wan') {
            _v3Normal.set(anchor.x, anchor.y - 0.5, anchor.z).normalize();
            _v3ToCam.copy(camera.position).sub(anchor).normalize();
            if (_v3Normal.dot(_v3ToCam) < 0.05) {
              el.style.opacity = '0';
              el.style.pointerEvents = 'none';
              continue;
            }
            _v3A.copy(anchor).addScaledVector(_v3Normal, dev.labelOffsetY);
          } else {
            _v3A.set(anchor.x, anchor.y + dev.labelOffsetY, anchor.z);
          }

          _v3A.project(camera);
          const screen = ndcToScreen(_v3A.x, _v3A.y, _v3A.z, viewportWidth, viewportHeight);
          if (screen.visible) {
            const padX = viewportWidth < 500 ? 64 : 78;
            const clampedX = Math.max(padX, Math.min(viewportWidth - padX, screen.x));
            const clampedY = Math.max(72, Math.min(viewportHeight - 150, screen.y));
            el.style.transform = `translate3d(${clampedX.toFixed(1)}px, ${clampedY.toFixed(1)}px, 0) translate(-50%, -100%)`;
            el.style.opacity = '1';
            el.style.pointerEvents = 'auto';
          } else {
            el.style.opacity = '0';
            el.style.pointerEvents = 'none';
          }
        }
      }

      if (simState.nextLogId !== lastSyncedLogId) {
        lastSyncedLogId = simState.nextLogId;
        onHudUpdateRef.current({
          logs: simState.logs,
          phaseLabel: `${activeSpec.code} · ${activeSpec.rangeLabel}`,
          isPrimaryCableCut: false,
          activePacketCount: simState.packets.length,
        });
      }

      if (isSoftwareGl) afterDraw(tick);
      else frameId = window.requestAnimationFrame(tick);
    };

    tick();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      controls.removeEventListener('start', onControlStart);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      controlsRef.current = null;
      canvasElRef.current = null;
      controls.dispose();
      texLib.dispose();
      earthTex.dispose();
      envTarget.dispose();

      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material?.dispose();
        } else if (obj instanceof THREE.Sprite) {
          obj.material?.dispose();
        }
      });

      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const allDevices = SCOPE_IDS.flatMap((id) => NETWORK_SCOPES[id].devices);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#040915]">
      <div
        ref={mountRef}
        className="w-full h-full touch-none"
        aria-label="Kanvas 3D Simulasi Skala Jaringan PAN, LAN, CAN, MAN, dan WAN"
      />

      {webglError && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#040915]/95 p-6">
          <div className="max-w-md rounded-xl border border-slate-700 bg-[#0b1222] p-6 text-center">
            <h2 className="font-display text-lg font-bold text-slate-100">
              Tampilan 3D Tidak Tersedia
            </h2>
            <p className="mt-2 text-sm text-slate-400">{webglError}</p>
          </div>
        </div>
      )}

      {/* 3D-to-2D Floating Device Labels */}
      <div
        className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
        data-testid="floating-labels-layer"
        data-labels-visible={showLabels ? 'true' : 'false'}
      >
        {allDevices.map((dev) => {
          const isSelected = selectedDeviceId === dev.id;
          return (
            <button
              key={dev.id}
              ref={(el) => {
                labelRefs.current[dev.id] = el;
              }}
              type="button"
              onClick={() => onSelectDevice(dev)}
              aria-label={`Inspeksi perangkat ${dev.shortLabel}`}
              style={{ opacity: 0, willChange: 'transform, opacity' }}
              className={`absolute top-0 left-0 flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[10px] sm:text-[11px] font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                isSelected
                  ? 'border-cyan-400 bg-[#082f49]/95 text-cyan-100 shadow-lg'
                  : 'border-slate-700/80 bg-[#070d1a]/88 text-slate-200 hover:border-cyan-400/70 hover:text-white'
              }`}
            >
              <span
                className="inline-block h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: dev.accentHex }}
                aria-hidden="true"
              />
              <span>{dev.shortLabel}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

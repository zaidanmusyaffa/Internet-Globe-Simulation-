import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  CAMERA_PRESETS,
  NODE_IDS,
  NODE_SPECS,
  ROUTE_WAYPOINTS,
  type CameraPresetId,
  type NodeId,
  type RouteSegmentId,
  type ScenarioId,
} from '../sim/networkData';
import {
  appendSimLog,
  buildPacketHeader,
  createInitialSimulationState,
  ndcToScreen,
  setSimulationScenario,
  spawnCustomPacket,
  stepSimulation,
  type LogEntry,
  type PacketHeaderDetails,
  type SimulationState,
} from '../sim/networkEngine';
import { computeResponsiveDistanceScale } from '../sim/scopeData';
import {
  type CameraNavMode,
  type MoveInputState,
  type PanBounds,
} from '../sim/cameraNavigation';
import { buildArchitectureWorld } from './builders';
import {
  applyControlsNavMode,
  stepCameraMovePan,
  syncCameraOffsetAttr,
} from './cameraMoveHelper';
import { createProceduralTextures } from './proceduralTextures';
import { ambientAudio } from '../audio/ambientAudioEngine';
import {
  isPacketVisibleForFilter,
  type ProtocolFilterState,
} from '../sim/protocolFilter';
import {
  evaluateDayNightLighting,
  stepDayNightTime,
} from '../sim/dayNightCycle';
import {
  buildArchitectureTracerouteHops,
  createIdleTracerouteState,
  formatTracerouteLog,
  startTraceroute,
  stepTraceroute,
  type ArchTracerouteHop,
  type TracerouteState,
} from '../sim/traceroute';
import {
  ARCH_POV_STEPS,
  getArchPovStep,
  getArchPovStepCamera,
  getArchPovStepFocusNode,
  getArchPovStepSegments,
} from '../sim/architecturePov';

export interface SharedDayNightRef {
  timeHours: number;
  paused: boolean;
}

export interface CameraTargetRequest {
  position: [number, number, number];
  target: [number, number, number];
  nonce: number;
}

export interface ArchPovStepRequest {
  stepIndex: number;
  nonce: number;
}

export interface ArchPovLiveStatus {
  active: boolean;
  stepIndex: number;
  stepProgress: number;
}

export interface InternetSceneProps {
  scenario: ScenarioId;
  scenarioNonce: number;
  isPlaying: boolean;
  speed: number;
  showLabels: boolean;
  protocolFilter: ProtocolFilterState;
  dayNightRef: React.MutableRefObject<SharedDayNightRef>;
  tracerouteNonce: number;
  archPovActive: boolean;
  archPovStepRequest: ArchPovStepRequest;
  navMode: CameraNavMode;
  moveInputRef: React.MutableRefObject<MoveInputState>;
  selectedNodeId: NodeId | null;
  inspectedPacketId: number | null;
  cameraRequest: CameraTargetRequest;
  onSelectNode: (nodeId: NodeId | null) => void;
  onInspectPacket: (header: PacketHeaderDetails) => void;
  onArchPovUpdate?: (status: ArchPovLiveStatus) => void;
  onHudUpdate: (payload: {
    logs: LogEntry[];
    phaseLabel: string;
    isPrimaryCableCut: boolean;
    activePacketCount: number;
  }) => void;
}

const ARCH_PAN_BOUNDS: PanBounds = {
  minX: -36,
  maxX: 36,
  minY: -2,
  maxY: 18,
  minZ: -26,
  maxZ: 26,
};

const PACKET_POOL_SIZE = 20;
const TRAIL_SEGMENTS = 9;

// Pre-allocated scratch math helpers (zero GC in render loop)
const _v3A = new THREE.Vector3();
const _v3B = new THREE.Vector3();
const _v3CamTarget = new THREE.Vector3();
const _v3LookTarget = new THREE.Vector3();
const _colorScratch = new THREE.Color();
const _ndcMouse = new THREE.Vector2();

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

export const InternetScene: React.FC<InternetSceneProps> = ({
  scenario,
  scenarioNonce,
  isPlaying,
  speed,
  showLabels,
  protocolFilter,
  dayNightRef,
  tracerouteNonce,
  archPovActive,
  archPovStepRequest,
  navMode,
  moveInputRef,
  selectedNodeId,
  inspectedPacketId,
  cameraRequest,
  onSelectNode,
  onInspectPacket,
  onArchPovUpdate,
  onHudUpdate,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const labelRefs = useRef<Partial<Record<NodeId, HTMLButtonElement | null>>>({});
  const controlsRef = useRef<OrbitControls | null>(null);
  const canvasElRef = useRef<HTMLCanvasElement | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  // Live refs mirrored into the Three.js loop without recreating the renderer
  const simStateRef = useRef<SimulationState>(createInitialSimulationState());
  const showLabelsRef = useRef<boolean>(showLabels);
  const protocolFilterRef = useRef<ProtocolFilterState>(protocolFilter);
  const navModeRef = useRef<CameraNavMode>(navMode);
  const selectedNodeRef = useRef<NodeId | null>(selectedNodeId);
  const inspectedPacketIdRef = useRef<number | null>(inspectedPacketId);
  const onSelectNodeRef = useRef(onSelectNode);
  const onInspectPacketRef = useRef(onInspectPacket);
  const onArchPovUpdateRef = useRef(onArchPovUpdate);
  const onHudUpdateRef = useRef(onHudUpdate);

  const tracerouteStateRef = useRef<TracerouteState<ArchTracerouteHop>>(
    createIdleTracerouteState<ArchTracerouteHop>()
  );
  const tracerouteFailoverFlagRef = useRef<boolean>(false);

  const povRuntimeRef = useRef<{
    active: boolean;
    stepIndex: number;
    stepElapsed: number;
  }>({
    active: archPovActive,
    stepIndex: 0,
    stepElapsed: 0,
  });

  const cameraTransitionRef = useRef<{
    active: boolean;
    position: THREE.Vector3;
    target: THREE.Vector3;
  }>({
    active: false,
    position: new THREE.Vector3(...CAMERA_PRESETS[0].position),
    target: new THREE.Vector3(...CAMERA_PRESETS[0].target),
  });

  const focusArchPovStep = (stepIndex: number, spawnPacketNow: boolean) => {
    const isCut = simStateRef.current.isPrimaryCableCut;
    const step = getArchPovStep(stepIndex);
    const cam = getArchPovStepCamera(stepIndex, isCut);
    const w = mountRef.current?.clientWidth || window.innerWidth;
    const h = mountRef.current?.clientHeight || window.innerHeight;
    const scale = Math.min(1.38, computeResponsiveDistanceScale(w, h));
    const [tx, ty, tz] = cam.target;
    const [px, py, pz] = cam.position;

    cameraTransitionRef.current.active = true;
    cameraTransitionRef.current.target.set(tx, ty, tz);
    cameraTransitionRef.current.position.set(
      tx + (px - tx) * scale,
      ty + (py - ty) * scale,
      tz + (pz - tz) * scale
    );

    if (spawnPacketNow) {
      const segs = getArchPovStepSegments(stepIndex, isCut);
      spawnCustomPacket(simStateRef.current, step.packetKind, segs, 1.08, `pov_${step.code}`);
      simStateRef.current.phaseLabel = `PoV ${step.code}/09 · ${step.title}`;
      appendSimLog(
        simStateRef.current,
        step.packetKind === 'dns'
          ? 'dns'
          : step.packetKind === 'response'
          ? 'response'
          : 'http',
        `[PoV ${step.code}] ${step.componentLabel} — ${step.title}`
      );
      onHudUpdateRef.current({
        logs: simStateRef.current.logs,
        phaseLabel: simStateRef.current.phaseLabel,
        isPrimaryCableCut: simStateRef.current.isPrimaryCableCut,
        activePacketCount: simStateRef.current.packets.length,
      });
    }
  };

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
    selectedNodeRef.current = selectedNodeId;
  }, [selectedNodeId]);

  useEffect(() => {
    inspectedPacketIdRef.current = inspectedPacketId;
  }, [inspectedPacketId]);

  useEffect(() => {
    onSelectNodeRef.current = onSelectNode;
  }, [onSelectNode]);

  useEffect(() => {
    onInspectPacketRef.current = onInspectPacket;
  }, [onInspectPacket]);

  useEffect(() => {
    onArchPovUpdateRef.current = onArchPovUpdate;
  }, [onArchPovUpdate]);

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
    if (scenarioNonce === 0) return;
    setSimulationScenario(simStateRef.current, scenario);
    const s = simStateRef.current;
    onHudUpdateRef.current({
      logs: s.logs,
      phaseLabel: s.phaseLabel,
      isPrimaryCableCut: s.isPrimaryCableCut,
      activePacketCount: s.packets.length,
    });
  }, [scenario, scenarioNonce]);

  useEffect(() => {
    if (tracerouteNonce === 0) return;
    const isCut = simStateRef.current.isPrimaryCableCut;
    const hops = buildArchitectureTracerouteHops(isCut);
    tracerouteFailoverFlagRef.current = isCut;
    tracerouteStateRef.current = startTraceroute(hops, 0.72);
    appendSimLog(
      simStateRef.current,
      'system',
      `Traceroute dimulai menuju 93.184.216.34 (${hops.length} hop${isCut ? ' · BGP Failover LEO' : ''})...`
    );
    appendSimLog(simStateRef.current, 'http', formatTracerouteLog(hops[0]));
    ambientAudio.playJunctionPing('ICMP', isCut);
    onHudUpdateRef.current({
      logs: simStateRef.current.logs,
      phaseLabel: `Traceroute Aktif (${hops.length} Hop)`,
      isPrimaryCableCut: simStateRef.current.isPrimaryCableCut,
      activePacketCount: simStateRef.current.packets.length,
    });
  }, [tracerouteNonce]);

  useEffect(() => {
    povRuntimeRef.current.active = archPovActive;
    if (archPovActive) {
      povRuntimeRef.current.stepIndex = 0;
      povRuntimeRef.current.stepElapsed = 0;
      focusArchPovStep(0, true);
      onArchPovUpdateRef.current?.({
        active: true,
        stepIndex: 0,
        stepProgress: 0,
      });
    } else {
      if (simStateRef.current.phaseLabel.startsWith('PoV ')) {
        simStateRef.current.phaseLabel = simStateRef.current.isPrimaryCableCut
          ? 'Failover Aktif · Rute Cadangan'
          : 'Trafik Global · Arsitektur Lengkap';
        onHudUpdateRef.current({
          logs: simStateRef.current.logs,
          phaseLabel: simStateRef.current.phaseLabel,
          isPrimaryCableCut: simStateRef.current.isPrimaryCableCut,
          activePacketCount: simStateRef.current.packets.length,
        });
        const w = mountRef.current?.clientWidth || window.innerWidth;
        const h = mountRef.current?.clientHeight || window.innerHeight;
        const scale = computeResponsiveDistanceScale(w, h);
        const [tx, ty, tz] = CAMERA_PRESETS[0].target;
        const [px, py, pz] = CAMERA_PRESETS[0].position;
        cameraTransitionRef.current.active = true;
        cameraTransitionRef.current.target.set(tx, ty, tz);
        cameraTransitionRef.current.position.set(
          tx + (px - tx) * scale,
          ty + (py - ty) * scale,
          tz + (pz - tz) * scale
        );
      }
      onArchPovUpdateRef.current?.({
        active: false,
        stepIndex: povRuntimeRef.current.stepIndex,
        stepProgress: 0,
      });
    }
  }, [archPovActive]);

  useEffect(() => {
    if (archPovStepRequest.nonce === 0) return;
    const idx = ((archPovStepRequest.stepIndex % ARCH_POV_STEPS.length) + ARCH_POV_STEPS.length) % ARCH_POV_STEPS.length;
    povRuntimeRef.current.active = true;
    povRuntimeRef.current.stepIndex = idx;
    povRuntimeRef.current.stepElapsed = 0;
    focusArchPovStep(idx, true);
    onArchPovUpdateRef.current?.({
      active: true,
      stepIndex: idx,
      stepProgress: 0,
    });
  }, [archPovStepRequest]);

  useEffect(() => {
    if (cameraRequest.nonce === 0) return;
    const w = mountRef.current?.clientWidth || window.innerWidth;
    const h = mountRef.current?.clientHeight || window.innerHeight;
    const scale = computeResponsiveDistanceScale(w, h);
    const [tx, ty, tz] = cameraRequest.target;
    const [px, py, pz] = cameraRequest.position;
    cameraTransitionRef.current.active = true;
    cameraTransitionRef.current.target.set(tx, ty, tz);
    cameraTransitionRef.current.position.set(
      tx + (px - tx) * scale,
      ty + (py - ty) * scale,
      tz + (pz - tz) * scale
    );
  }, [cameraRequest]);

  // Mount WebGLRenderer & Three.js scene ONCE
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Clear any leftover canvas in StrictMode double-mount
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

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    renderer.setSize(width, height);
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
    renderer.domElement.setAttribute('data-testid', 'architecture-canvas');
    container.appendChild(renderer.domElement);

    // Scene & Horizon-matched Atmospheric Fog
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x030712);
    scene.fog = new THREE.FogExp2(0x030712, 0.0115);

    // Mandatory Studio Environment Reflection (RoomEnvironment via PMREMGenerator)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    // Camera
    const camera = new THREE.PerspectiveCamera(44, width / height, 0.2, 220);
    const initDistScale = computeResponsiveDistanceScale(width, height);
    const [itx, ity, itz] = CAMERA_PRESETS[0].target;
    const [ipx, ipy, ipz] = CAMERA_PRESETS[0].position;
    camera.position.set(
      itx + (ipx - itx) * initDistScale,
      ity + (ipy - ity) * initDistScale,
      itz + (ipz - itz) * initDistScale
    );

    // OrbitControls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...CAMERA_PRESETS[0].target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 8;
    controls.maxDistance = 82;
    controls.maxPolarAngle = Math.PI / 2 - 0.05;
    controls.minPolarAngle = 0.16;
    applyControlsNavMode(controls, navModeRef.current, renderer.domElement);
    controls.update();
    controlsRef.current = controls;
    canvasElRef.current = renderer.domElement;

    const onControlStart = () => {
      cameraTransitionRef.current.active = false;
    };
    controls.addEventListener('start', onControlStart);

    // Balanced Warm/Cool Studio Lighting Rig calibrated for normal-mapped PBR materials
    const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x0b1222, 0.82);
    hemiLight.position.set(0, 40, 0);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff3de, 1.65);
    keyLight.position.set(-16, 30, 22);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.width = 1024;
      keyLight.shadow.mapSize.height = 1024;
      keyLight.shadow.camera.near = 4;
      keyLight.shadow.camera.far = 90;
      keyLight.shadow.camera.left = -32;
      keyLight.shadow.camera.right = 32;
      keyLight.shadow.camera.top = 22;
      keyLight.shadow.camera.bottom = -22;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.68);
    rimLight.position.set(24, 18, -24);
    scene.add(rimLight);

    // Procedural Textures
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const textures = createProceduralTextures(maxAniso);

    // Celestial Sun / Moon Disc + Additive Sky Halo driven by Day/Night Cycle
    const celestialGroup = new THREE.Group();
    const celestialOrbMat = new THREE.MeshBasicMaterial({
      color: 0xfffbeb,
      fog: false,
    });
    const celestialOrb = new THREE.Mesh(
      new THREE.SphereGeometry(1.8, 20, 20),
      celestialOrbMat
    );
    const celestialHaloMat = new THREE.SpriteMaterial({
      map: textures.glowSpriteMap,
      color: 0xfde68a,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const celestialHalo = new THREE.Sprite(celestialHaloMat);
    celestialHalo.scale.set(16, 16, 1);
    celestialGroup.add(celestialOrb, celestialHalo);
    scene.add(celestialGroup);

    // Build all CatmullRomCurve3 paths from topology waypoints
    const curves = {} as Record<RouteSegmentId, THREE.CatmullRomCurve3>;
    (Object.keys(ROUTE_WAYPOINTS) as RouteSegmentId[]).forEach((segId) => {
      const pts = ROUTE_WAYPOINTS[segId].map(([x, y, z]) => new THREE.Vector3(x, y, z));
      curves[segId] = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.4);
    });

    // Build all architectural zones (including AP, Switch/Hub, Edge Router, Modem/ONT)
    const animRefs = buildArchitectureWorld(scene, textures, curves);

    // Pre-built Traceroute Glowing Multi-Hop Paths + Animated Hop Marker Pool (Zero per-frame GC)
    const buildTracerouteBeamPair = (isCut: boolean) => {
      const hops = buildArchitectureTracerouteHops(isCut);
      const sampledPts: THREE.Vector3[] = [];
      for (let i = 1; i < hops.length; i++) {
        const segId = hops[i].segmentId;
        if (!segId || !curves[segId]) continue;
        const c = curves[segId];
        const steps = 16;
        for (let s = i === 1 ? 0 : 1; s <= steps; s++) {
          const p = c.getPoint(s / steps);
          p.y += 0.24; // Elevate slightly above static conduits for luminous visibility
          sampledPts.push(p);
        }
      }
      const fullCurve = new THREE.CatmullRomCurve3(sampledPts, false, 'catmullrom', 0.25);
      const coreGeo = new THREE.TubeGeometry(fullCurve, 180, 0.06, 8, false);
      const coreMat = new THREE.MeshBasicMaterial({
        color: isCut ? 0xfb923c : 0xe879f9,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const coreMesh = new THREE.Mesh(coreGeo, coreMat);
      coreMesh.visible = false;
      scene.add(coreMesh);

      const glowGeo = new THREE.TubeGeometry(fullCurve, 120, 0.145, 6, false);
      const glowMat = new THREE.MeshBasicMaterial({
        color: isCut ? 0xf97316 : 0x38bdf8,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const glowMesh = new THREE.Mesh(glowGeo, glowMat);
      glowMesh.visible = false;
      scene.add(glowMesh);

      const coreIndexCount = coreGeo.index ? coreGeo.index.count : coreGeo.attributes.position.count;
      const glowIndexCount = glowGeo.index ? glowGeo.index.count : glowGeo.attributes.position.count;
      return { coreMesh, coreMat, coreIndexCount, glowMesh, glowMat, glowIndexCount };
    };

    const traceNormalBeam = buildTracerouteBeamPair(false);
    const traceFailoverBeam = buildTracerouteBeamPair(true);

    interface TraceHopMarker {
      group: THREE.Group;
      coreMat: THREE.MeshBasicMaterial;
      ring: THREE.Mesh;
      ringMat: THREE.MeshBasicMaterial;
      haloMat: THREE.SpriteMaterial;
    }
    const traceHopMarkers: TraceHopMarker[] = [];
    const hopSphereGeo = new THREE.SphereGeometry(0.18, 12, 12);
    const hopRingGeo = new THREE.TorusGeometry(0.36, 0.04, 8, 28);
    for (let i = 0; i < 10; i++) {
      const grp = new THREE.Group();
      grp.visible = false;
      const cMat = new THREE.MeshBasicMaterial({
        color: 0xf0abfc,
        transparent: true,
        opacity: 0.95,
      });
      const sphere = new THREE.Mesh(hopSphereGeo, cMat);
      const rMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(hopRingGeo, rMat);
      ring.rotation.x = Math.PI / 2;
      const hMat = new THREE.SpriteMaterial({
        map: textures.glowSpriteMap,
        color: 0xe879f9,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const halo = new THREE.Sprite(hMat);
      halo.scale.set(1.35, 1.35, 1);
      grp.add(sphere, ring, halo);
      scene.add(grp);
      traceHopMarkers.push({ group: grp, coreMat: cMat, ring, ringMat: rMat, haloMat: hMat });
    }

    // Pre-allocated Data Packet & Additive Trail Pool (zero allocations in loop)
    interface PacketVisualSlot {
      core: THREE.Mesh;
      hitSphere: THREE.Mesh;
      halo: THREE.Sprite;
      trails: THREE.Sprite[];
    }

    const packetCoreGeo = new THREE.SphereGeometry(0.24, 14, 14);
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
      const coreMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
      const core = new THREE.Mesh(packetCoreGeo, coreMat);
      core.visible = false;
      packetGroup.add(core);

      const hitSphere = new THREE.Mesh(packetHitGeo, packetHitMat);
      hitSphere.visible = false;
      hitSphere.userData.packetSlotIndex = i;
      packetGroup.add(hitSphere);

      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: textures.glowSpriteMap,
          color: 0x22d3ee,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      halo.scale.set(1.35, 1.35, 1);
      halo.visible = false;
      packetGroup.add(halo);

      const trails: THREE.Sprite[] = [];
      for (let t = 0; t < TRAIL_SEGMENTS; t++) {
        const ratio = 1 - (t + 1) / (TRAIL_SEGMENTS + 1);
        const trailSprite = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: textures.glowSpriteMap,
            color: 0x22d3ee,
            transparent: true,
            opacity: ratio * 0.65,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        const s = 0.95 * ratio + 0.16;
        trailSprite.scale.set(s, s, 1);
        trailSprite.visible = false;
        packetGroup.add(trailSprite);
        trails.push(trailSprite);
      }

      packetSlots.push({ core, hitSphere, halo, trails });
    }

    // Pre-warm shaders on GPU
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycasting for moving packets (priority) and 3D node inspection
    const raycaster = new THREE.Raycaster();
    const activePacketHitTargets: THREE.Mesh[] = [];
    let pointerDownX = 0;
    let pointerDownY = 0;
    let lastHoverTime = 0;
    let hoveredPacketSlot = -1;

    const getActivePacketHitTargets = () => {
      activePacketHitTargets.length = 0;
      for (let i = 0; i < PACKET_POOL_SIZE; i++) {
        if (packetSlots[i].core.visible) {
          activePacketHitTargets.push(packetSlots[i].hitSphere);
        }
      }
      return activePacketHitTargets;
    };

    const updateMouseNdc = (clientX: number, clientY: number) => {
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
      if (dx * dx + dy * dy > 36) return; // Orbit drag, not click

      updateMouseNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(_ndcMouse, camera);

      // 1. Check moving packet spheres first so clicking a packet flying over a node inspects the packet
      const packetHits = raycaster.intersectObjects(getActivePacketHitTargets(), false);
      if (packetHits.length > 0) {
        const slotIndex = packetHits[0].object.userData.packetSlotIndex as number | undefined;
        if (typeof slotIndex === 'number') {
          const pkt = simStateRef.current.packets[slotIndex];
          if (pkt) {
            simStateRef.current.isPlaying = false;
            onInspectPacketRef.current(buildPacketHeader(pkt));
            return;
          }
        }
      }

      // 2. Otherwise check 3D architectural nodes
      const hits = raycaster.intersectObjects(animRefs.hitMeshes, false);
      if (hits.length > 0) {
        const hitNodeId = hits[0].object.userData.nodeId as NodeId | undefined;
        if (hitNodeId) {
          onSelectNodeRef.current(hitNodeId);
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverTime < 65) return;
      lastHoverTime = now;
      updateMouseNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(_ndcMouse, camera);

      const packetHits = raycaster.intersectObjects(getActivePacketHitTargets(), false);
      if (packetHits.length > 0) {
        hoveredPacketSlot =
          (packetHits[0].object.userData.packetSlotIndex as number | undefined) ?? -1;
        renderer.domElement.style.cursor = 'pointer';
        return;
      }
      hoveredPacketSlot = -1;

      const hits = raycaster.intersectObjects(animRefs.hitMeshes, false);
      renderer.domElement.style.cursor =
        hits.length > 0 ? 'pointer' : navModeRef.current === 'move' ? 'move' : 'grab';
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);

    // WebGL Context Lost / Restored safety
    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('Konteks grafis 3D terputus. Memulihkan tampilan...');
    };
    const onContextRestored = () => {
      setWebglError(null);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    // Responsive Resize
    let viewportWidth = width;
    let viewportHeight = height;
    const onResize = () => {
      if (!mountRef.current) return;
      viewportWidth = mountRef.current.clientWidth || window.innerWidth;
      viewportHeight = mountRef.current.clientHeight || window.innerHeight;
      camera.aspect = viewportWidth / viewportHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(viewportWidth, viewportHeight);
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    };
    window.addEventListener('resize', onResize);

    // Push initial HUD log state
    {
      const s = simStateRef.current;
      onHudUpdateRef.current({
        logs: s.logs,
        phaseLabel: s.phaseLabel,
        isPrimaryCableCut: s.isPrimaryCableCut,
        activePacketCount: s.packets.length,
      });
    }

    // Animation Loop with Software-WebGL afterDraw() pacing
    let disposed = false;
    let frameId = 0;
    let lastTimestamp = performance.now();
    let elapsedVisual = 0;
    let lastSyncedLogId = simStateRef.current.nextLogId;
    let lastSyncedPhase = simStateRef.current.phaseLabel;
    let lastSyncedCut = simStateRef.current.isPrimaryCableCut;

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
          const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (status === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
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
      const rawDt = Math.min((now - lastTimestamp) / 1000, 0.1);
      lastTimestamp = now;

      const simState = simStateRef.current;
      stepSimulation(simState, rawDt, (proto, isFailover) => {
        if (isPacketVisibleForFilter(proto, protocolFilterRef.current)) {
          ambientAudio.playJunctionPing(proto, isFailover);
        }
      });

      const animDt = simState.isPlaying ? rawDt * simState.speed : rawDt * 0.15;
      elapsedVisual += animDt;

      // 0. Dynamic Day/Night Global Light & Atmosphere/Fog Cycle
      dayNightRef.current.timeHours = stepDayNightTime(
        dayNightRef.current.timeHours,
        rawDt,
        dayNightRef.current.paused
      );
      const dn = evaluateDayNightLighting(dayNightRef.current.timeHours);
      keyLight.position.set(dn.sunDir[0] * 38, dn.sunDir[1] * 38, dn.sunDir[2] * 38);
      keyLight.color.setHex(dn.keyColorHex);
      keyLight.intensity = dn.keyIntensity;
      hemiLight.color.setHex(dn.hemiSkyHex);
      hemiLight.groundColor.setHex(dn.hemiGroundHex);
      hemiLight.intensity = dn.hemiIntensity;
      rimLight.color.setHex(dn.rimColorHex);
      rimLight.intensity = dn.rimIntensity;
      (scene.background as THREE.Color).setHex(dn.skyBgHex);
      const fogObj = scene.fog as THREE.FogExp2 | null;
      if (fogObj) {
        fogObj.color.setHex(dn.fogHex);
        fogObj.density = dn.fogDensity;
      }
      celestialGroup.position.set(
        dn.sunDir[0] * 68,
        Math.max(8, dn.sunDir[1] * 54 + 6),
        -38 + dn.sunDir[2] * 14
      );
      celestialOrbMat.color.setHex(dn.celestialColorHex);
      celestialHaloMat.color.setHex(dn.celestialColorHex);
      celestialHaloMat.opacity = dn.isMoonActive ? 0.42 : 0.72;
      if (renderer.domElement.getAttribute('data-day-night-phase') !== dn.phase) {
        renderer.domElement.setAttribute('data-day-night-phase', dn.phase);
      }

      // 0B. End-User PoV Camera-Guided Step Progression
      const povRt = povRuntimeRef.current;
      const povActiveAttr = povRt.active ? 'true' : 'false';
      if (renderer.domElement.getAttribute('data-arch-pov') !== povActiveAttr) {
        renderer.domElement.setAttribute('data-arch-pov', povActiveAttr);
      }
      if (povRt.active && simState.isPlaying) {
        const curStep = getArchPovStep(povRt.stepIndex);
        povRt.stepElapsed += rawDt * Math.max(0.5, simState.speed);
        const progress = Math.min(1, povRt.stepElapsed / curStep.durationSec);
        if (povRt.stepElapsed >= curStep.durationSec) {
          povRt.stepIndex = (povRt.stepIndex + 1) % ARCH_POV_STEPS.length;
          povRt.stepElapsed = 0;
          focusArchPovStep(povRt.stepIndex, true);
          onArchPovUpdateRef.current?.({
            active: true,
            stepIndex: povRt.stepIndex,
            stepProgress: 0,
          });
        } else if (Math.floor(progress * 10) !== Math.floor(((povRt.stepElapsed - rawDt * Math.max(0.5, simState.speed)) / curStep.durationSec) * 10)) {
          onArchPovUpdateRef.current?.({
            active: true,
            stepIndex: povRt.stepIndex,
            stepProgress: progress,
          });
        }
        renderer.domElement.setAttribute('data-arch-pov-step', String(povRt.stepIndex));
      }

      // 0C. Animated 3D Traceroute Path & Sequential Hop Markers
      const trStepRes = stepTraceroute(tracerouteStateRef.current, rawDt);
      tracerouteStateRef.current = trStepRes.state;
      if (trStepRes.newlyReachedHops.length > 0) {
        for (const h of trStepRes.newlyReachedHops) {
          appendSimLog(simState, 'http', formatTracerouteLog(h));
          ambientAudio.playJunctionPing('ICMP', tracerouteFailoverFlagRef.current);
        }
      }
      const tr = tracerouteStateRef.current;
      const activeBeam = tracerouteFailoverFlagRef.current ? traceFailoverBeam : traceNormalBeam;
      const inactiveBeam = tracerouteFailoverFlagRef.current ? traceNormalBeam : traceFailoverBeam;
      inactiveBeam.coreMesh.visible = false;
      inactiveBeam.glowMesh.visible = false;

      if (tr.active) {
        activeBeam.coreMesh.visible = true;
        activeBeam.glowMesh.visible = true;
        activeBeam.coreMesh.geometry.setDrawRange(
          0,
          Math.floor(activeBeam.coreIndexCount * tr.drawFraction)
        );
        activeBeam.glowMesh.geometry.setDrawRange(
          0,
          Math.floor(activeBeam.glowIndexCount * tr.drawFraction)
        );
        activeBeam.coreMat.opacity = 0.94 * tr.opacity;
        activeBeam.glowMat.opacity = 0.42 * tr.opacity;

        for (let m = 0; m < traceHopMarkers.length; m++) {
          const marker = traceHopMarkers[m];
          if (m < tr.reachedHopCount && m < tr.hops.length) {
            const hop = tr.hops[m];
            marker.group.visible = true;
            if (hop.nodeId === 'leo-satellite') {
              marker.group.position.copy(animRefs.leoGroup.position);
            } else {
              const gPos = animRefs.nodeGroundPositions[hop.nodeId];
              if (gPos) {
                const yElev = hop.nodeId === 'access-point' ? 2.85 : hop.nodeId === 'dns-resolver' ? 3.2 : 1.95;
                marker.group.position.set(gPos.x, yElev, gPos.z);
              }
            }
            const pulse = (elapsedVisual * 1.8 + m * 0.25) % 1;
            const ringScale = 0.75 + pulse * 1.85;
            marker.ring.scale.set(ringScale, ringScale, 1);
            marker.coreMat.opacity = 0.95 * tr.opacity;
            marker.ringMat.opacity = (1 - pulse) * 0.9 * tr.opacity;
            marker.haloMat.opacity = 0.85 * tr.opacity;
          } else {
            marker.group.visible = false;
          }
        }
        renderer.domElement.setAttribute('data-traceroute-active', 'true');
        renderer.domElement.setAttribute(
          'data-traceroute-hops',
          `${tr.reachedHopCount}/${tr.hops.length}`
        );
      } else {
        activeBeam.coreMesh.visible = false;
        activeBeam.glowMesh.visible = false;
        for (let m = 0; m < traceHopMarkers.length; m++) {
          traceHopMarkers[m].group.visible = false;
        }
        if (renderer.domElement.getAttribute('data-traceroute-active') !== 'false') {
          renderer.domElement.setAttribute('data-traceroute-active', 'false');
          renderer.domElement.setAttribute('data-traceroute-hops', '0/0');
        }
      }

      // 1. Animate Wi-Fi Expanding Torus Rings (radiating from Access Point) + Switch/Modem LEDs
      for (let i = 0; i < animRefs.wifiRings.length; i++) {
        const ring = animRefs.wifiRings[i];
        const phase = (elapsedVisual * 0.58 + (ring.userData.phaseOffset as number)) % 1;
        const scale = 0.45 + phase * 3.0;
        ring.scale.set(scale, scale, 1);
        ring.position.y = 2.74 - phase * 0.95;
        const mat = ring.material as THREE.MeshBasicMaterial;
        mat.opacity = (1 - phase) * 0.65;
      }
      animRefs.apHaloMat.emissiveIntensity = 1.45 + 0.65 * Math.sin(elapsedVisual * 3.8);
      animRefs.modemOpticLed.emissiveIntensity = 1.35 + 0.85 * Math.sin(elapsedVisual * 6.4);
      for (let i = 0; i < animRefs.switchPortLeds.length; i++) {
        const led = animRefs.switchPortLeds[i];
        const blink = Math.sin(elapsedVisual * 7.2 + (led.userData.phaseOffset as number)) > -0.1;
        const mat = led.material as THREE.MeshBasicMaterial;
        mat.color.setHex(
          blink ? (i % 3 === 0 ? 0xf59e0b : 0x22c55e) : i % 3 === 0 ? 0x451a03 : 0x064e3b
        );
      }

      // 2. Blinking Red Aviation Beacon on 5G Tower
      const beaconPulse = 0.5 + 0.5 * Math.sin(elapsedVisual * 5.2);
      animRefs.towerBeaconMat.emissiveIntensity = 0.6 + beaconPulse * 3.2;
      (animRefs.towerBeaconHalo.material as THREE.SpriteMaterial).opacity =
        0.25 + beaconPulse * 0.75;

      // 3. Rotating DNS Golden Crystal & Gimbal Rings
      animRefs.dnsCrystal.rotation.y += animDt * 0.75;
      animRefs.dnsCrystal.position.y = 3.2 + Math.sin(elapsedVisual * 1.9) * 0.18;
      animRefs.dnsOuterRing.rotation.x = Math.sin(elapsedVisual * 0.7) * 0.5 + 0.55;
      animRefs.dnsOuterRing.rotation.y += animDt * 0.85;
      animRefs.dnsInnerRing.rotation.z += animDt * 1.1;
      animRefs.dnsInnerRing.rotation.x = Math.cos(elapsedVisual * 0.9) * 0.6;

      // 4. Spinning IXP Core Rotor
      animRefs.ixpRotor.rotation.y += animDt * 0.9;
      animRefs.ixpCoreCylinder.rotation.y -= animDt * 0.5;

      // 5. Subtle Ocean Wave & Normal-Map Swell Drift
      if (animRefs.oceanMaterial.map) {
        animRefs.oceanMaterial.map.offset.y = (elapsedVisual * 0.04) % 1;
      }
      if (animRefs.oceanMaterial.normalMap) {
        animRefs.oceanMaterial.normalMap.offset.x = (elapsedVisual * 0.025) % 1;
        animRefs.oceanMaterial.normalMap.offset.y = (elapsedVisual * 0.055) % 1;
      }

      // 6. Subsea Primary Cable Failover Red Flash vs Healthy Cyan
      if (simState.isPrimaryCableCut) {
        const alarmFlash = 0.5 + 0.5 * Math.sin(elapsedVisual * 9.5);
        animRefs.primaryCableCoreMat.color.setHex(0xef4444);
        animRefs.primaryCableCoreMat.emissive.setHex(0xdc2626);
        animRefs.primaryCableCoreMat.emissiveIntensity = 0.7 + alarmFlash * 2.5;
        animRefs.primaryCableSheathMat.color.setHex(0xf87171);
        animRefs.primaryCableSheathMat.emissive.setHex(0xef4444);
        animRefs.primaryCableAlertMarker.visible = true;
        const alertScale = 0.85 + alarmFlash * 0.35;
        animRefs.primaryCableAlertMarker.scale.set(alertScale, alertScale, alertScale);
      } else {
        animRefs.primaryCableCoreMat.color.setHex(0x22d3ee);
        animRefs.primaryCableCoreMat.emissive.setHex(0x06b6d4);
        animRefs.primaryCableCoreMat.emissiveIntensity = 1.65;
        animRefs.primaryCableSheathMat.color.setHex(0x38bdf8);
        animRefs.primaryCableSheathMat.emissive.setHex(0x0284c7);
        animRefs.primaryCableAlertMarker.visible = false;
      }

      // Backup cable glow intensifies when carrying failover traffic
      animRefs.backupCableCoreMat.emissiveIntensity = simState.backupCableActive ? 2.1 : 0.75;

      // 7. Orbiting LEO Satellite gentle arc + laser beam visibility
      animRefs.leoGroup.position.x =
        animRefs.leoBasePos.x + Math.sin(elapsedVisual * 0.45) * 1.15;
      animRefs.leoGroup.position.y =
        animRefs.leoBasePos.y + Math.sin(elapsedVisual * 0.9) * 0.32;
      animRefs.leoGroup.position.z =
        animRefs.leoBasePos.z + Math.cos(elapsedVisual * 0.45) * 0.65;
      animRefs.leoGroup.rotation.y = Math.sin(elapsedVisual * 0.45) * 0.25;

      const leoBeamOpacity = simState.leoBeamActive
        ? 0.42 + 0.2 * Math.sin(elapsedVisual * 6.0)
        : 0.08;
      (animRefs.leoUplinkBeam.material as THREE.MeshBasicMaterial).opacity = leoBeamOpacity;
      (animRefs.leoDownlinkBeam.material as THREE.MeshBasicMaterial).opacity = leoBeamOpacity;

      // 8. Hyperscale Data Center Blinking LED Array (InstancedMesh), Cooling Fans & Cloud Halo
      animRefs.dcHaloRing.rotation.z += animDt * 0.55;
      for (let f = 0; f < animRefs.dcCoolingFans.length; f++) {
        animRefs.dcCoolingFans[f].rotation.y += animDt * (3.6 + f * 0.35);
      }
      if (animRefs.dcLedMesh.instanceColor) {
        for (let i = 0; i < animRefs.dcLedCount; i++) {
          const blink = Math.sin(elapsedVisual * 4.2 + animRefs.dcLedPhases[i] * 3.1);
          const mod = i % 3;
          if (blink > 0.12) {
            _colorScratch.setHex(mod === 0 ? 0x34d399 : mod === 1 ? 0x38bdf8 : 0xf59e0b);
          } else {
            _colorScratch.setHex(mod === 0 ? 0x064e3b : mod === 1 ? 0x0c4a6e : 0x451a03);
          }
          animRefs.dcLedMesh.setColorAt(i, _colorScratch);
        }
        animRefs.dcLedMesh.instanceColor.needsUpdate = true;
      }

      // 9. Selection Highlight Ring under Selected Node (or Active PoV Component)
      const selId =
        selectedNodeRef.current ??
        (povRt.active
          ? getArchPovStepFocusNode(povRt.stepIndex, simState.isPrimaryCableCut)
          : null);
      if (selId && animRefs.nodeGroundPositions[selId]) {
        animRefs.selectionRing.visible = true;
        animRefs.selectionRing.position.copy(animRefs.nodeGroundPositions[selId]);
        animRefs.selectionRing.rotation.z += animDt * 1.2;
        const specColor = NODE_SPECS[selId].accentHex;
        (animRefs.selectionRing.material as THREE.MeshBasicMaterial).color.set(specColor);
      } else {
        animRefs.selectionRing.visible = false;
      }

      // 10. Update Active Data Packets & Smooth Additive Trails along CatmullRomCurve3
      const activeProtoFilter = protocolFilterRef.current;
      let firstVisiblePacketProjected = false;
      let visTcp = 0;
      let visUdp = 0;
      let visIcmp = 0;
      for (let i = 0; i < PACKET_POOL_SIZE; i++) {
        const slot = packetSlots[i];
        const pkt = simState.packets[i];
        if (!pkt || !isPacketVisibleForFilter(pkt.transportProtocol, activeProtoFilter)) {
          slot.core.visible = false;
          slot.hitSphere.visible = false;
          slot.halo.visible = false;
          for (let t = 0; t < TRAIL_SEGMENTS; t++) slot.trails[t].visible = false;
          continue;
        }

        const segId = pkt.segments[pkt.segmentIndex];
        const curve = curves[segId];
        if (!curve) {
          slot.core.visible = false;
          slot.hitSphere.visible = false;
          slot.halo.visible = false;
          for (let t = 0; t < TRAIL_SEGMENTS; t++) slot.trails[t].visible = false;
          continue;
        }

        if (pkt.transportProtocol === 'TCP') visTcp += 1;
        else if (pkt.transportProtocol === 'UDP') visUdp += 1;
        else visIcmp += 1;

        const clampedT = Math.max(0, Math.min(1, pkt.t));
        curve.getPointAt(clampedT, _v3A);

        const isHighlighted =
          hoveredPacketSlot === i || inspectedPacketIdRef.current === pkt.id;
        const coreScale = isHighlighted ? 1.45 : 1.0;
        const haloScale = isHighlighted ? 2.1 : 1.35;

        slot.core.visible = true;
        slot.core.position.copy(_v3A);
        slot.core.scale.set(coreScale, coreScale, coreScale);
        (slot.core.material as THREE.MeshBasicMaterial).color.set(pkt.colorHex);

        slot.hitSphere.visible = true;
        slot.hitSphere.position.copy(_v3A);

        slot.halo.visible = true;
        slot.halo.position.copy(_v3A);
        slot.halo.scale.set(haloScale, haloScale, 1);
        (slot.halo.material as THREE.SpriteMaterial).color.set(pkt.colorHex);

        // Track first active packet's screen coordinates as a non-visual data attribute for verification
        if (!firstVisiblePacketProjected) {
          _v3B.copy(_v3A).project(camera);
          const pktScreen = ndcToScreen(
            _v3B.x,
            _v3B.y,
            _v3B.z,
            viewportWidth,
            viewportHeight
          );
          if (pktScreen.visible) {
            renderer.domElement.setAttribute(
              'data-first-packet',
              `${Math.round(pktScreen.x)},${Math.round(pktScreen.y)}`
            );
            firstVisiblePacketProjected = true;
          }
        }

        // Trailing light beads following smoothly behind along the curve
        for (let k = 0; k < TRAIL_SEGMENTS; k++) {
          const trailT = clampedT - (k + 1) * 0.028;
          const trailSprite = slot.trails[k];
          if (trailT >= 0) {
            curve.getPointAt(trailT, _v3B);
            trailSprite.visible = true;
            trailSprite.position.copy(_v3B);
            (trailSprite.material as THREE.SpriteMaterial).color.set(pkt.colorHex);
          } else if (pkt.segmentIndex > 0) {
            const prevCurve = curves[pkt.segments[pkt.segmentIndex - 1]];
            const wrappedT = Math.max(0, 1 + trailT);
            prevCurve.getPointAt(wrappedT, _v3B);
            trailSprite.visible = true;
            trailSprite.position.copy(_v3B);
            (trailSprite.material as THREE.SpriteMaterial).color.set(pkt.colorHex);
          } else {
            trailSprite.visible = false;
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
        ARCH_PAN_BOUNDS,
        rawDt,
        0.72
      );
      if (movedManually) {
        cameraTransitionRef.current.active = false;
      }

      // 11. Smooth Exponentially Damped Camera Preset Transitions
      if (cameraTransitionRef.current.active) {
        const factor = 1 - Math.exp(-5.5 * Math.max(rawDt, 0.016));
        _v3CamTarget.copy(cameraTransitionRef.current.position);
        _v3LookTarget.copy(cameraTransitionRef.current.target);
        camera.position.lerp(_v3CamTarget, factor);
        controls.target.lerp(_v3LookTarget, factor);
        if (
          camera.position.distanceToSquared(_v3CamTarget) < 0.03 &&
          controls.target.distanceToSquared(_v3LookTarget) < 0.03
        ) {
          camera.position.copy(_v3CamTarget);
          controls.target.copy(_v3LookTarget);
          cameraTransitionRef.current.active = false;
        }
      }
      controls.update();
      syncCameraOffsetAttr(renderer.domElement, controls.target);

      // 12. Render Scene
      renderer.render(scene, camera);

      // 13. Project 3D-to-2D Floating Component Labels directly to DOM refs (zero React re-render)
      const labelsVisible = showLabelsRef.current;
      for (let i = 0; i < NODE_IDS.length; i++) {
        const id = NODE_IDS[i];
        const el = labelRefs.current[id];
        if (!el) continue;

        if (!labelsVisible) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          continue;
        }

        const spec = NODE_SPECS[id];
        if (id === 'leo-satellite') {
          _v3A.set(
            animRefs.leoGroup.position.x,
            animRefs.leoGroup.position.y + 1.45,
            animRefs.leoGroup.position.z
          );
        } else {
          _v3A.set(spec.labelAnchor[0], spec.labelAnchor[1], spec.labelAnchor[2]);
        }

        _v3A.project(camera);
        const screen = ndcToScreen(_v3A.x, _v3A.y, _v3A.z, viewportWidth, viewportHeight);
        if (screen.visible) {
          el.style.transform = `translate3d(${screen.x.toFixed(1)}px, ${screen.y.toFixed(1)}px, 0) translate(-50%, -100%)`;
          el.style.opacity = '1';
          el.style.pointerEvents = 'auto';
        } else {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
        }
      }

      // 14. Sync HUD React state only when logs or phase actually changed
      if (
        simState.nextLogId !== lastSyncedLogId ||
        simState.phaseLabel !== lastSyncedPhase ||
        simState.isPrimaryCableCut !== lastSyncedCut
      ) {
        lastSyncedLogId = simState.nextLogId;
        lastSyncedPhase = simState.phaseLabel;
        lastSyncedCut = simState.isPrimaryCableCut;
        onHudUpdateRef.current({
          logs: simState.logs,
          phaseLabel: simState.phaseLabel,
          isPrimaryCableCut: simState.isPrimaryCableCut,
          activePacketCount: simState.packets.length,
        });
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    tick();

    // Thorough React StrictMode-safe cleanup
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
      textures.dispose();
      envTarget.dispose();

      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material?.dispose();
          }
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

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#030712]">
      {/* Dedicated empty mount container for WebGLRenderer */}
      <div
        ref={mountRef}
        className="w-full h-full"
        aria-label="Kanvas 3D Simulasi Arsitektur Internet Global"
      />

      {/* WebGL Fallback Banner if context unavailable */}
      {webglError && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#030712]/95 p-6">
          <div className="max-w-md rounded-xl border border-slate-700 bg-[#0b1222] p-6 text-center">
            <h2 className="font-display text-lg font-bold text-slate-100">
              Tampilan 3D Tidak Tersedia
            </h2>
            <p className="mt-2 text-sm text-slate-400">{webglError}</p>
          </div>
        </div>
      )}

      {/* 3D-to-2D Projected Interactive Component Labels */}
      <div
        className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
        data-testid="floating-labels-layer"
        data-labels-visible={showLabels ? 'true' : 'false'}
      >
        {NODE_IDS.map((id) => {
          const spec = NODE_SPECS[id];
          const isSelected = selectedNodeId === id;
          return (
            <button
              key={id}
              ref={(el) => {
                labelRefs.current[id] = el;
              }}
              type="button"
              onClick={() => onSelectNode(id)}
              aria-label={`Inspeksi komponen ${spec.shortLabel}`}
              style={{ opacity: 0, willChange: 'transform, opacity' }}
              className={`absolute top-0 left-0 flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                isSelected
                  ? 'border-cyan-400 bg-[#082f49]/95 text-cyan-100 shadow-lg'
                  : 'border-slate-700/80 bg-[#070d1a]/88 text-slate-200 hover:border-cyan-400/70 hover:text-white'
              }`}
            >
              <span
                className="inline-block h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: spec.accentHex }}
                aria-hidden="true"
              />
              <span>{spec.shortLabel}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export function getCameraPresetById(id: CameraPresetId): CameraTargetRequest {
  const preset = CAMERA_PRESETS.find((p) => p.id === id) ?? CAMERA_PRESETS[0];
  return {
    position: preset.position,
    target: preset.target,
    nonce: Date.now(),
  };
}

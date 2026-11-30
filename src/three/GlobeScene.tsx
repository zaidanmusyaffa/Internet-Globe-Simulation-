import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  buildGlobeRoutePoints,
  EARTH_RADIUS,
  GLOBE_CAMERA_PRESETS,
  GLOBE_HUB_IDS,
  GLOBE_HUBS,
  GLOBE_LINKS,
  latLonToVec3,
  type GlobeHubId,
  type GlobeRouteId,
} from '../sim/globeData';
import {
  buildGlobePacketHeader,
  createInitialGlobeState,
  getGlobeJourneyLiveStatus,
  jumpGlobeJourneyStep,
  setGlobeJourney,
  setGlobeScenario,
  stepGlobeSimulation,
  toggleGlobeCableCut,
  type GlobeSimulationState,
} from '../sim/globeEngine';
import {
  GLOBE_JOURNEYS,
  type GlobeJourneyId,
  type GlobeJourneyLiveStatus,
} from '../sim/globeJourneys';
import type { ScenarioId } from '../sim/networkData';
import {
  formatSimTimestamp,
  ndcToScreen,
  type LogEntry,
  type PacketHeaderDetails,
} from '../sim/networkEngine';
import { computeResponsiveDistanceScale } from '../sim/scopeData';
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
import {
  appendPingSample,
  computeInstantPingSample,
  createInitialPingHistory,
  type PingSample,
} from '../sim/pingTelemetry';
import { createEarthTextures } from './earthTextures';
import { ambientAudio } from '../audio/ambientAudioEngine';
import {
  isPacketVisibleForFilter,
  type ProtocolFilterState,
} from '../sim/protocolFilter';
import {
  buildSubmarineCableSurfacePoints,
  MAJOR_SUBMARINE_CABLES,
} from '../sim/submarineCables';
import {
  evaluateDayNightLighting,
  stepDayNightTime,
} from '../sim/dayNightCycle';
import {
  buildGlobeTracerouteHops,
  createIdleTracerouteState,
  formatTracerouteLog,
  startTraceroute,
  stepTraceroute,
  type GlobeTracerouteHop,
  type TracerouteState,
} from '../sim/traceroute';
import {
  computeSunPositionFromAzimuth,
  dayHourToSunAzimuthDeg,
  getGlobeRenderProfile,
  GLOBE_LANDMARK_IDS,
  GLOBE_LANDMARKS,
  type GlobeLandmarkId,
  type GlobeLayerVisibility,
} from '../sim/globeLandmarks';
import { loadPhotorealisticEarthTextures } from './earthRemoteTextures';
import {
  computeAltitudeScaledSensitivity,
  computeCompassHeadingDeg,
  computeDynamicScaleBar,
  computeGlobeLodState,
  cullOverlappingLabels,
  GLOBE_MAX_DISTANCE,
  GLOBE_MIN_DISTANCE,
  type ScreenLabelCandidate,
} from '../sim/googleEarthLod';
import {
  buildBorderSegmentPositions,
  COUNTRY_BORDER_PATHS,
  GEO_LABELS,
  PROVINCE_BORDER_PATHS,
} from '../sim/worldGeographyData';
import { generateRealisticStarfield } from '../sim/starfieldGenerator';
import {
  computeRayleighAtmosphereParams,
  RAYLEIGH_BETA_RGB,
} from '../sim/rayleighAtmosphere';
import type { SharedDayNightRef } from './InternetScene';

export interface GlobeCameraRequest {
  lat: number;
  lon: number;
  distance: number;
  nonce: number;
}

export interface GlobeJourneyStepRequest {
  stepIndex: number;
  nonce: number;
}

export interface GlobeCameraTelemetry {
  scaleBarLabel: string;
  scaleBarWidthPx: number;
  altitudeKm: number;
  headingDeg: number;
  lodTier: 'space' | 'continental' | 'regional' | 'close';
}

export interface GlobeSceneProps {
  scenario: ScenarioId;
  scenarioNonce: number;
  activeJourney: GlobeJourneyId | null;
  journeyNonce: number;
  journeyStepRequest: GlobeJourneyStepRequest;
  cableCutNonce: number;
  isPlaying: boolean;
  speed: number;
  showLabels: boolean;
  showSubseaCables: boolean;
  globeLayers: GlobeLayerVisibility;
  autoRotate: boolean;
  autoRotateSpeed: number;
  sunAzimuthDeg: number;
  sunAzimuthManual: boolean;
  hideUi: boolean;
  bordersAndLabelsEnabled?: boolean;
  dayNightSimActive?: boolean;
  networkOverlayOpen?: boolean;
  compassResetNonce?: number;
  protocolFilter: ProtocolFilterState;
  dayNightRef: React.MutableRefObject<SharedDayNightRef>;
  tracerouteNonce: number;
  navMode: CameraNavMode;
  moveInputRef: React.MutableRefObject<MoveInputState>;
  selectedHubId: GlobeHubId | null;
  selectedLandmarkId: GlobeLandmarkId | null;
  inspectedPacketId: number | null;
  cameraRequest: GlobeCameraRequest;
  onSelectHub: (hubId: GlobeHubId | null) => void;
  onSelectLandmark: (landmarkId: GlobeLandmarkId | null) => void;
  onInspectPacket: (header: PacketHeaderDetails) => void;
  onHudUpdate: (payload: {
    logs: LogEntry[];
    phaseLabel: string;
    isPrimaryCableCut: boolean;
    activePacketCount: number;
    journeyStatus?: GlobeJourneyLiveStatus | null;
  }) => void;
  onPingHistoryUpdate?: (history: PingSample[]) => void;
  onTelemetryUpdate?: (telemetry: GlobeCameraTelemetry) => void;
}

const GLOBE_PAN_BOUNDS: PanBounds = {
  minX: -14,
  maxX: 14,
  minY: -12,
  maxY: 12,
  minZ: -14,
  maxZ: 14,
};

const PACKET_POOL_SIZE = 20;
const TRAIL_SEGMENTS = 8;
const SUBSEA_PULSES_PER_CABLE = 6;

// Pre-allocated scratch helpers (zero GC inside animation loop)
const _v3A = new THREE.Vector3();
const _v3B = new THREE.Vector3();
const _v3Normal = new THREE.Vector3();
const _v3ToCam = new THREE.Vector3();
const _v3CamTarget = new THREE.Vector3();
const _v3Origin = new THREE.Vector3(0, 0, 0);
const _upAxis = new THREE.Vector3(0, 1, 0);
const _ndcMouse = new THREE.Vector2();
const _subseaDummy = new THREE.Object3D();
const _subseaPos = new THREE.Vector3();
const _subseaTan = new THREE.Vector3();
const _subseaQuat = new THREE.Quaternion();
const _subseaColor = new THREE.Color();
const _camRight = new THREE.Vector3();
const _camUp = new THREE.Vector3();
const _camFwd = new THREE.Vector3();
const _sunDirScratch = new THREE.Vector3();
const _northResetPos = new THREE.Vector3();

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

export const GlobeScene: React.FC<GlobeSceneProps> = ({
  scenario,
  scenarioNonce,
  activeJourney,
  journeyNonce,
  journeyStepRequest,
  cableCutNonce,
  isPlaying,
  speed,
  showLabels,
  showSubseaCables,
  globeLayers,
  autoRotate,
  autoRotateSpeed,
  sunAzimuthDeg,
  sunAzimuthManual,
  hideUi,
  bordersAndLabelsEnabled = true,
  dayNightSimActive = true,
  networkOverlayOpen = false,
  compassResetNonce = 0,
  protocolFilter,
  dayNightRef,
  tracerouteNonce,
  navMode,
  moveInputRef,
  selectedHubId,
  selectedLandmarkId,
  inspectedPacketId,
  cameraRequest,
  onSelectHub,
  onSelectLandmark,
  onInspectPacket,
  onHudUpdate,
  onPingHistoryUpdate,
  onTelemetryUpdate,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const labelRefs = useRef<Partial<Record<GlobeHubId, HTMLButtonElement | null>>>({});
  const landmarkLabelRefs = useRef<Partial<Record<GlobeLandmarkId, HTMLButtonElement | null>>>({});
  const geoLabelRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const controlsRef = useRef<OrbitControls | null>(null);
  const canvasElRef = useRef<HTMLCanvasElement | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  const simStateRef = useRef<GlobeSimulationState>(createInitialGlobeState());
  const pingHistoryRef = useRef<PingSample[]>(createInitialPingHistory('searching', false, 14));
  const pingSampleSeqRef = useRef<number>(15);
  const showLabelsRef = useRef<boolean>(showLabels);
  const showSubseaCablesRef = useRef<boolean>(showSubseaCables);
  const globeLayersRef = useRef<GlobeLayerVisibility>(globeLayers);
  const autoRotateRef = useRef<boolean>(autoRotate);
  const autoRotateSpeedRef = useRef<number>(autoRotateSpeed);
  const sunAzimuthDegRef = useRef<number>(sunAzimuthDeg);
  const sunAzimuthManualRef = useRef<boolean>(sunAzimuthManual);
  const hideUiRef = useRef<boolean>(hideUi);
  const bordersAndLabelsEnabledRef = useRef<boolean>(bordersAndLabelsEnabled);
  const dayNightSimActiveRef = useRef<boolean>(dayNightSimActive);
  const networkOverlayOpenRef = useRef<boolean>(networkOverlayOpen);
  const protocolFilterRef = useRef<ProtocolFilterState>(protocolFilter);
  const navModeRef = useRef<CameraNavMode>(navMode);
  const selectedHubRef = useRef<GlobeHubId | null>(selectedHubId);
  const selectedLandmarkRef = useRef<GlobeLandmarkId | null>(selectedLandmarkId);
  const inspectedPacketIdRef = useRef<number | null>(inspectedPacketId);
  const onSelectHubRef = useRef(onSelectHub);
  const onSelectLandmarkRef = useRef(onSelectLandmark);
  const onInspectPacketRef = useRef(onInspectPacket);
  const onHudUpdateRef = useRef(onHudUpdate);
  const onPingHistoryUpdateRef = useRef(onPingHistoryUpdate);
  const onTelemetryUpdateRef = useRef(onTelemetryUpdate);
  const compassResetPendingRef = useRef<boolean>(false);

  const tracerouteStateRef = useRef<TracerouteState<GlobeTracerouteHop>>(
    createIdleTracerouteState<GlobeTracerouteHop>()
  );
  const tracerouteFailoverFlagRef = useRef<boolean>(false);

  const cameraTransitionRef = useRef<{
    active: boolean;
    position: THREE.Vector3;
  }>({
    active: false,
    position: new THREE.Vector3(...latLonToVec3(8, 102, 30.2)),
  });

  useEffect(() => {
    showLabelsRef.current = showLabels;
  }, [showLabels]);

  useEffect(() => {
    showSubseaCablesRef.current = showSubseaCables;
  }, [showSubseaCables]);

  useEffect(() => {
    globeLayersRef.current = globeLayers;
  }, [globeLayers]);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);

  useEffect(() => {
    autoRotateSpeedRef.current = autoRotateSpeed;
  }, [autoRotateSpeed]);

  useEffect(() => {
    sunAzimuthDegRef.current = sunAzimuthDeg;
  }, [sunAzimuthDeg]);

  useEffect(() => {
    sunAzimuthManualRef.current = sunAzimuthManual;
  }, [sunAzimuthManual]);

  useEffect(() => {
    hideUiRef.current = hideUi;
  }, [hideUi]);

  useEffect(() => {
    bordersAndLabelsEnabledRef.current = bordersAndLabelsEnabled;
  }, [bordersAndLabelsEnabled]);

  useEffect(() => {
    dayNightSimActiveRef.current = dayNightSimActive;
  }, [dayNightSimActive]);

  useEffect(() => {
    networkOverlayOpenRef.current = networkOverlayOpen;
  }, [networkOverlayOpen]);

  useEffect(() => {
    if (compassResetNonce > 0) {
      compassResetPendingRef.current = true;
    }
  }, [compassResetNonce]);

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
    selectedHubRef.current = selectedHubId;
  }, [selectedHubId]);

  useEffect(() => {
    selectedLandmarkRef.current = selectedLandmarkId;
  }, [selectedLandmarkId]);

  useEffect(() => {
    inspectedPacketIdRef.current = inspectedPacketId;
  }, [inspectedPacketId]);

  useEffect(() => {
    onSelectHubRef.current = onSelectHub;
  }, [onSelectHub]);

  useEffect(() => {
    onSelectLandmarkRef.current = onSelectLandmark;
  }, [onSelectLandmark]);

  useEffect(() => {
    onInspectPacketRef.current = onInspectPacket;
  }, [onInspectPacket]);

  useEffect(() => {
    onHudUpdateRef.current = onHudUpdate;
  }, [onHudUpdate]);

  useEffect(() => {
    onPingHistoryUpdateRef.current = onPingHistoryUpdate;
  }, [onPingHistoryUpdate]);

  useEffect(() => {
    onTelemetryUpdateRef.current = onTelemetryUpdate;
  }, [onTelemetryUpdate]);

  useEffect(() => {
    simStateRef.current.isPlaying = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    simStateRef.current.speed = speed;
  }, [speed]);

  const recordPingSampleNow = () => {
    const s = simStateRef.current;
    const prev = pingHistoryRef.current[pingHistoryRef.current.length - 1]?.pingMs;
    const sample = computeInstantPingSample(
      {
        simTime: s.simTime + 10,
        scenario: s.scenario,
        activeJourney: s.activeJourney,
        journeyStatus: getGlobeJourneyLiveStatus(s),
        isPrimaryCableCut: s.isPrimaryCableCut,
        leoBeamActive: s.leoBeamActive,
        backupCableActive: s.backupCableActive,
        activePacketCount: s.packets.length,
        previousPingMs: prev,
      },
      pingSampleSeqRef.current++
    );
    pingHistoryRef.current = appendPingSample(pingHistoryRef.current, sample);
    onPingHistoryUpdateRef.current?.(pingHistoryRef.current);
  };

  const emitHudNow = () => {
    const s = simStateRef.current;
    onHudUpdateRef.current({
      logs: s.logs,
      phaseLabel: s.phaseLabel,
      isPrimaryCableCut: s.isPrimaryCableCut,
      activePacketCount: s.packets.length,
      journeyStatus: getGlobeJourneyLiveStatus(s),
    });
    recordPingSampleNow();
  };

  useEffect(() => {
    if (scenarioNonce === 0) return;
    setGlobeScenario(simStateRef.current, scenario);
    emitHudNow();
  }, [scenario, scenarioNonce]);

  useEffect(() => {
    if (journeyNonce === 0 || !activeJourney) return;
    setGlobeJourney(simStateRef.current, activeJourney);
    emitHudNow();
  }, [activeJourney, journeyNonce]);

  useEffect(() => {
    if (journeyStepRequest.nonce === 0) return;
    const s = simStateRef.current;
    jumpGlobeJourneyStep(s, journeyStepRequest.stepIndex);
    if (s.activeJourney) {
      const step = GLOBE_JOURNEYS[s.activeJourney].steps[s.journeyStepIndex];
      const hub = GLOBE_HUBS[step.focusHub];
      if (hub) {
        const w = mountRef.current?.clientWidth || window.innerWidth;
        const h = mountRef.current?.clientHeight || window.innerHeight;
        const distScale = computeResponsiveDistanceScale(w, h);
        const [tx, ty, tz] = latLonToVec3(
          hub.lat,
          hub.lon,
          Math.min(48, 25.5 * distScale)
        );
        cameraTransitionRef.current.active = true;
        cameraTransitionRef.current.position.set(tx, ty, tz);
      }
    }
    emitHudNow();
  }, [journeyStepRequest]);

  useEffect(() => {
    if (cableCutNonce === 0) return;
    toggleGlobeCableCut(simStateRef.current);
    emitHudNow();
  }, [cableCutNonce]);

  useEffect(() => {
    if (tracerouteNonce === 0) return;
    const s = simStateRef.current;
    const isCut = s.isPrimaryCableCut;
    const hops = buildGlobeTracerouteHops(isCut);
    tracerouteFailoverFlagRef.current = isCut;
    tracerouteStateRef.current = startTraceroute(hops, 0.85);
    const pushLog = (level: LogEntry['level'], message: string) => {
      s.logs = [
        ...s.logs.slice(-39),
        {
          id: s.nextLogId++,
          timestamp: formatSimTimestamp(s.simTime),
          level,
          message,
        },
      ];
    };
    pushLog(
      'system',
      `Global Traceroute dimulai: Jakarta -> Ashburn (${hops.length} hop${isCut ? ' · Failover Eurasia' : ''})`
    );
    pushLog('http', formatTracerouteLog(hops[0]));
    ambientAudio.playJunctionPing('ICMP', isCut);
    emitHudNow();
  }, [tracerouteNonce]);

  useEffect(() => {
    if (cameraRequest.nonce === 0) return;
    const w = mountRef.current?.clientWidth || window.innerWidth;
    const h = mountRef.current?.clientHeight || window.innerHeight;
    const distScale = computeResponsiveDistanceScale(w, h);
    const [tx, ty, tz] = latLonToVec3(
      cameraRequest.lat,
      cameraRequest.lon,
      Math.min(54, cameraRequest.distance * distScale)
    );
    cameraTransitionRef.current.active = true;
    cameraTransitionRef.current.position.set(tx, ty, tz);
  }, [cameraRequest]);

  // Initialize Three.js Globe Scene ONCE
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

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const isCoarsePointer =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches;
    const initialProfile = getGlobeRenderProfile(
      width,
      isCoarsePointer,
      isSoftwareGl,
      window.devicePixelRatio || 1
    );

    renderer.setSize(width, height);
    renderer.setPixelRatio(initialProfile.pixelRatio);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    renderer.domElement.setAttribute('data-testid', 'architecture-canvas');
    renderer.domElement.setAttribute('data-earth-segments', String(initialProfile.earthSegments));
    renderer.domElement.setAttribute('data-pixel-ratio', initialProfile.pixelRatio.toFixed(2));
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x000000);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.15, 360);
    const aspect = width / Math.max(1, height);
    let initialSpaceDist = 30.8;
    if (aspect < 0.85) {
      // Portrait mobile framing: guarantee full globe + outer Fresnel rim sit cleanly inside viewport margins
      const vHalfRad = THREE.MathUtils.degToRad(42 * 0.5);
      const hHalfRad = Math.atan(Math.tan(vHalfRad) * aspect);
      initialSpaceDist = Math.min(
        GLOBE_MAX_DISTANCE - 1.5,
        Math.max(36, (10.75 / Math.sin(hHalfRad)) * 1.12)
      );
    }
    // Space View centered over Indonesia / Southeast Asia & Indo-Pacific so zooming straight in
    // reveals archipelago bathymetry, country/province borders, and Jakarta/Singapura/Surabaya labels
    const initCam = latLonToVec3(-2.5, 112, initialSpaceDist);
    camera.position.set(initCam[0], initCam[1], initCam[2]);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0, 0);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.minDistance = GLOBE_MIN_DISTANCE;
    controls.maxDistance = GLOBE_MAX_DISTANCE;
    controls.autoRotate = !isSoftwareGl && autoRotateRef.current;
    controls.autoRotateSpeed = autoRotateSpeedRef.current;
    applyControlsNavMode(controls, navModeRef.current, renderer.domElement);
    controls.update();
    controlsRef.current = controls;
    canvasElRef.current = renderer.domElement;

    const onControlStart = () => {
      cameraTransitionRef.current.active = false;
    };
    controls.addEventListener('start', onControlStart);

    // Sharp Orbital Sunlight for crisp realistic Google Earth Day/Night Terminator
    const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x02050b, 0.20);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfffaf2, 2.95);
    const [initSunX, initSunY, initSunZ] = computeSunPositionFromAzimuth(
      sunAzimuthDegRef.current,
      18,
      46
    );
    sunLight.position.set(initSunX, initSunY, initSunZ);
    scene.add(sunLight);

    const rimFill = new THREE.DirectionalLight(0x38bdf8, 0.16);
    rimFill.position.set(-initSunX * 0.7, 8, -initSunZ * 0.7);
    scene.add(rimFill);

    // Procedural fallback Earth textures (instant frame-0 render so globe never turns black)
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const textures = createEarthTextures(maxAniso);

    // 1. EARTH SPHERE (128x128 Desktop / 64x64 Mobile + Cloud-Free Satellite Bathymetry + Terminator City Lights)
    let activeEarthSegments = initialProfile.earthSegments;
    const earthGeo = new THREE.SphereGeometry(
      EARTH_RADIUS,
      activeEarthSegments,
      activeEarthSegments
    );
    const initRayleigh = computeRayleighAtmosphereParams(initialSpaceDist, EARTH_RADIUS);
    const earthTerminatorUniforms = {
      uSunDir: { value: new THREE.Vector3(initSunX, initSunY, initSunZ).normalize() },
      uNightLightsWeight: { value: 1.0 },
      uHazeFactor: { value: initRayleigh.surfaceScatterStrength },
      uZenithColor: { value: new THREE.Vector3(...initRayleigh.zenithTintRgb) },
    };
    const earthMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.albedoMap,
      normalMap: textures.normalMap,
      normalScale: new THREE.Vector2(0.95, 0.95),
      emissive: new THREE.Color(0xffaa33),
      emissiveMap: textures.emissiveMap,
      emissiveIntensity: 1.85,
      roughnessMap: textures.roughnessMap,
      roughness: 1.0,
      metalness: 0.01,
      clearcoat: 0.0,
      bumpMap: textures.bumpMap,
      bumpScale: 0.18,
      envMapIntensity: 0.03,
    });
    earthMat.onBeforeCompile = (shader) => {
      shader.uniforms.uSunDir = earthTerminatorUniforms.uSunDir;
      shader.uniforms.uNightLightsWeight = earthTerminatorUniforms.uNightLightsWeight;
      shader.uniforms.uHazeFactor = earthTerminatorUniforms.uHazeFactor;
      shader.uniforms.uZenithColor = earthTerminatorUniforms.uZenithColor;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nvarying vec3 vWorldNormalGeo;\nvarying vec3 vWorldViewDirGeo;'
        )
        .replace(
          '#include <beginnormal_vertex>',
          '#include <beginnormal_vertex>\nvWorldNormalGeo = normalize(mat3(modelMatrix) * objectNormal);\nvWorldViewDirGeo = normalize(cameraPosition - (modelMatrix * vec4(position, 1.0)).xyz);'
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform vec3 uSunDir;\nuniform float uNightLightsWeight;\nuniform float uHazeFactor;\nuniform vec3 uZenithColor;\nvarying vec3 vWorldNormalGeo;\nvarying vec3 vWorldViewDirGeo;'
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          // Natural true-color bathymetry & lush land vibrancy without clipping
          float _lumaGeo = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
          diffuseColor.rgb = mix(vec3(_lumaGeo), diffuseColor.rgb, 1.22);
          vec3 _nGeo = normalize(vWorldNormalGeo);
          vec3 _vGeo = normalize(vWorldViewDirGeo);
          float _sunVisGeo = smoothstep(-0.10, 0.38, dot(_nGeo, normalize(uSunDir)));
          float _grazingGeo = pow(1.0 - max(0.0, dot(_nGeo, _vGeo)), 1.65);
          // Linear-calibrated Rayleigh aerial perspective along curved limb (keeps nadir oceans deep & crisp)
          vec3 _linearZenith = uZenithColor * uZenithColor * 0.42;
          diffuseColor.rgb = mix(diffuseColor.rgb, _linearZenith, clamp(uHazeFactor * (0.28 + 1.45 * _grazingGeo), 0.0, 0.12) * _sunVisGeo);`
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          float _sunDotGeo = dot(normalize(vWorldNormalGeo), normalize(uSunDir));
          float _nightMaskGeo = smoothstep(0.08, -0.22, _sunDotGeo);
          totalEmissiveRadiance *= _nightMaskGeo * uNightLightsWeight * 2.1;`
        );
    };
    earthMat.customProgramCacheKey = () => 'google-earth-rayleigh-v5';

    const earthMesh = new THREE.Mesh(earthGeo, earthMat);
    scene.add(earthMesh);

    const remoteTexturesHandle = loadPhotorealisticEarthTextures(earthMat, maxAniso, (kind) => {
      if (renderer.domElement) {
        renderer.domElement.setAttribute(`data-earth-${kind}`, 'loaded');
      }
    });

    // 1B. ADAPTIVE ZOOM-BASED COUNTRY & DASHED PROVINCE BORDERS (Hidden in Space View -> Fade-in Regional/Close)
    const countryBorderGeo = new THREE.BufferGeometry();
    countryBorderGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(buildBorderSegmentPositions(COUNTRY_BORDER_PATHS, 0.018, false), 3)
    );
    const countryBorderMat = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const countryBorderLines = new THREE.LineSegments(countryBorderGeo, countryBorderMat);
    countryBorderLines.visible = false;
    countryBorderLines.renderOrder = 3;
    scene.add(countryBorderLines);

    const provinceBorderGeo = new THREE.BufferGeometry();
    provinceBorderGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(buildBorderSegmentPositions(PROVINCE_BORDER_PATHS, 0.016, true), 3)
    );
    const provinceBorderMat = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const provinceBorderLines = new THREE.LineSegments(provinceBorderGeo, provinceBorderMat);
    provinceBorderLines.visible = false;
    provinceBorderLines.renderOrder = 3;
    scene.add(provinceBorderLines);

    // 2. OPTIONAL WISPY CLOUD LAYER (OFF by default for cloud-free Google Earth satellite clarity)
    const cloudShadowMesh = new THREE.Mesh(
      new THREE.SphereGeometry(
        EARTH_RADIUS + 0.04,
        initialProfile.cloudSegments,
        initialProfile.cloudSegments
      ),
      new THREE.MeshBasicMaterial({
        map: textures.cloudMap,
        color: 0x000308,
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
      })
    );
    cloudShadowMesh.rotation.y = 0.005;
    cloudShadowMesh.visible = false;
    scene.add(cloudShadowMesh);

    const cloudMesh = new THREE.Mesh(
      new THREE.SphereGeometry(
        EARTH_RADIUS + 0.125,
        initialProfile.cloudSegments,
        initialProfile.cloudSegments
      ),
      new THREE.MeshStandardMaterial({
        map: textures.cloudMap,
        color: 0xffffff,
        emissive: 0x0b172a,
        emissiveIntensity: 0.05,
        transparent: true,
        opacity: 0.78,
        roughness: 0.96,
        metalness: 0.0,
        depthWrite: false,
      })
    );
    cloudMesh.renderOrder = 2;
    cloudMesh.visible = false;
    scene.add(cloudMesh);

    // 3. TWO-LAYER PHYSICAL RAYLEIGH SCATTERING ATMOSPHERE (Sun-Driven Optical Depth + Space-to-Ground Altitude Sky Transition)
    const rayleighBetaVec = new THREE.Vector3(...RAYLEIGH_BETA_RGB);
    const innerHazeUniforms = {
      uZenithColor: { value: new THREE.Vector3(...initRayleigh.zenithTintRgb) },
      uHorizonColor: { value: new THREE.Vector3(...initRayleigh.horizonTintRgb) },
      uTwilightColor: { value: new THREE.Vector3(...initRayleigh.twilightTintRgb) },
      uRayleighBeta: { value: rayleighBetaVec.clone() },
      uFresnelStrength: { value: initRayleigh.innerFresnelStrength },
      uVeilStrength: { value: initRayleigh.orbitalVeilStrength },
      uTwilightWeight: { value: initRayleigh.twilightWeight },
      uAltitudeNorm: { value: initRayleigh.altitudeNorm },
      uSunDir: { value: new THREE.Vector3(initSunX, initSunY, initSunZ).normalize() },
    };
    const innerHazeMesh = new THREE.Mesh(
      new THREE.SphereGeometry(
        EARTH_RADIUS + 0.11,
        initialProfile.atmoSegments,
        initialProfile.atmoSegments
      ),
      new THREE.ShaderMaterial({
        uniforms: innerHazeUniforms,
        vertexShader: `
          varying vec3 vNormal;
          varying vec3 vViewDir;
          varying vec3 vWorldNormal;
          varying vec3 vWorldViewDir;
          void main() {
            vec4 worldPos = modelMatrix * vec4(position, 1.0);
            vec4 mvPos = viewMatrix * worldPos;
            vNormal = normalize(normalMatrix * normal);
            vViewDir = normalize(-mvPos.xyz);
            vWorldNormal = normalize(mat3(modelMatrix) * normal);
            vWorldViewDir = normalize(cameraPosition - worldPos.xyz);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: `
          uniform vec3 uZenithColor;
          uniform vec3 uHorizonColor;
          uniform vec3 uTwilightColor;
          uniform vec3 uRayleighBeta;
          uniform float uFresnelStrength;
          uniform float uVeilStrength;
          uniform float uTwilightWeight;
          uniform float uAltitudeNorm;
          uniform vec3 uSunDir;
          varying vec3 vNormal;
          varying vec3 vViewDir;
          varying vec3 vWorldNormal;
          varying vec3 vWorldViewDir;
          void main() {
            vec3 N = normalize(vWorldNormal);
            vec3 L = normalize(uSunDir);
            vec3 V = normalize(vWorldViewDir);

            float ndotv = max(0.0, dot(normalize(vNormal), normalize(vViewDir)));
            float sunDot = dot(N, L);

            // Physical Rayleigh phase function: 0.75 * (1 + cos^2(theta))
            float cosTheta = dot(V, L);
            float rayleighPhase = 0.72 + 0.28 * (0.75 * (1.0 + cosTheta * cosTheta));

            // Altitude-adaptive optical airmass exponent: hugs Earth limb crisply without milky nadir wash
            float limbPow = mix(3.8, 3.05, uAltitudeNorm);
            float fresnel = pow(1.0 - ndotv, limbPow);

            // Wavelength-selective solar transmittance along slant atmospheric path
            float dayMask = smoothstep(-0.14, 0.32, sunDot);
            float slantAirmass = 1.0 / (max(0.06, sunDot + 0.18) + 0.14);
            vec3 transmittance = exp(-uRayleighBeta * min(3.8, slantAirmass * 0.38));

            // Physical twilight sunset band right along grazing solar terminator (-0.15 .. +0.20)
            float twilightBand = exp(-pow((sunDot - 0.01) / 0.14, 2.0)) * smoothstep(-0.18, -0.02, sunDot);

            // Dynamic Rayleigh blue shift: subsolar bright azure -> mid-angle deep cobalt -> grazing twilight warmth
            float noonBoost = smoothstep(0.15, 0.85, sunDot);
            vec3 zenithDynamic = mix(uZenithColor * vec3(0.76, 0.86, 1.08), uZenithColor * vec3(1.04, 1.06, 1.02), noonBoost);
            vec3 baseRayleigh = mix(zenithDynamic, uHorizonColor, fresnel);
            vec3 sunlitScatter = baseRayleigh * mix(vec3(1.0), 0.50 + 0.78 * transmittance, 0.42);
            vec3 skyCol = mix(sunlitScatter, uTwilightColor, twilightBand * uTwilightWeight * (0.28 + 0.72 * fresnel));

            // Clean night-side dropoff into deep space black; orbital veil clears smoothly on ground approach
            float dayEnvelope = 0.015 + 0.985 * dayMask;
            float scatterDensity = (fresnel * uFresnelStrength + uVeilStrength * (0.45 + 0.55 * noonBoost)) * rayleighPhase * dayEnvelope;
            float alpha = clamp(scatterDensity, 0.0, 0.88);
            gl_FragColor = vec4(skyCol * alpha, alpha);
          }
        `,
        blending: THREE.AdditiveBlending,
        side: THREE.FrontSide,
        transparent: true,
        depthWrite: false,
      })
    );
    scene.add(innerHazeMesh);

    const outerAtmoUniforms = {
      uZenithColor: { value: new THREE.Vector3(...initRayleigh.zenithTintRgb) },
      uHorizonColor: { value: new THREE.Vector3(...initRayleigh.horizonTintRgb) },
      uTwilightColor: { value: new THREE.Vector3(...initRayleigh.twilightTintRgb) },
      uRayleighBeta: { value: rayleighBetaVec.clone() },
      uRimStrength: { value: initRayleigh.outerRimStrength },
      uTwilightWeight: { value: initRayleigh.twilightWeight },
      uAltitudeNorm: { value: initRayleigh.altitudeNorm },
      uSunDir: { value: new THREE.Vector3(initSunX, initSunY, initSunZ).normalize() },
    };
    const atmoMesh = new THREE.Mesh(
      new THREE.SphereGeometry(
        EARTH_RADIUS + 0.38,
        initialProfile.atmoSegments,
        initialProfile.atmoSegments
      ),
      new THREE.ShaderMaterial({
        uniforms: outerAtmoUniforms,
        vertexShader: `
          varying vec3 vNormal;
          varying vec3 vViewDir;
          varying vec3 vWorldNormal;
          varying vec3 vWorldViewDir;
          void main() {
            vec4 worldPos = modelMatrix * vec4(position, 1.0);
            vec4 mvPos = viewMatrix * worldPos;
            vNormal = normalize(normalMatrix * normal);
            vViewDir = normalize(-mvPos.xyz);
            vWorldNormal = normalize(mat3(modelMatrix) * normal);
            vWorldViewDir = normalize(cameraPosition - worldPos.xyz);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: `
          uniform vec3 uZenithColor;
          uniform vec3 uHorizonColor;
          uniform vec3 uTwilightColor;
          uniform vec3 uRayleighBeta;
          uniform float uRimStrength;
          uniform float uTwilightWeight;
          uniform float uAltitudeNorm;
          uniform vec3 uSunDir;
          varying vec3 vNormal;
          varying vec3 vViewDir;
          varying vec3 vWorldNormal;
          varying vec3 vWorldViewDir;
          void main() {
            vec3 N = normalize(vWorldNormal);
            vec3 L = normalize(uSunDir);
            vec3 V = normalize(vWorldViewDir);

            // BackSide rim profile: razor-thin luminous azure limb in space, softer pale sky horizon near ground
            float rimExp = mix(4.2, 5.2, uAltitudeNorm);
            float rim = pow(clamp(0.62 - dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0), rimExp);

            float sunDot = dot(N, L);
            float cosTheta = dot(V, L);
            float rayleighPhase = 0.74 + 0.26 * (0.75 * (1.0 + cosTheta * cosTheta));

            float dayMask = smoothstep(-0.16, 0.30, sunDot);
            float twilightBand = exp(-pow((sunDot - 0.0) / 0.16, 2.0)) * smoothstep(-0.20, -0.02, sunDot);

            // Wavelength-weighted outer limb: crisp deep blue exosphere edge -> bright sky horizon -> warm sunset terminator rim
            vec3 limbBlue = mix(uZenithColor * (0.68 + 0.32 * uRayleighBeta), uHorizonColor, rim);
            vec3 exosphere = mix(limbBlue, uTwilightColor, twilightBand * uTwilightWeight * 0.85);

            float alpha = clamp(rim * uRimStrength * rayleighPhase * (0.02 + 0.98 * dayMask), 0.0, 1.0);
            gl_FragColor = vec4(exosphere * alpha, alpha);
          }
        `,
        blending: THREE.AdditiveBlending,
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
      })
    );
    scene.add(atmoMesh);
    renderer.domElement.setAttribute('data-rayleigh-mode', 'physical');

    // 4. DEEP SPACE REALISTIC STARFIELD (Points Geometry with Randomized Sizes, Intensities & Airy Pinpoint GLSL)
    const starData = generateRealisticStarfield({
      count: initialProfile.isMobile ? 3200 : 5600,
    });
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starData.positions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starData.colors, 3));
    starGeo.setAttribute('aSize', new THREE.BufferAttribute(starData.sizes, 1));
    starGeo.setAttribute('aIntensity', new THREE.BufferAttribute(starData.intensities, 1));
    starGeo.setAttribute('aTwinklePhase', new THREE.BufferAttribute(starData.twinklePhases, 1));

    const starfieldUniforms = {
      uPixelRatio: { value: initialProfile.pixelRatio },
      uTime: { value: 0 },
    };
    const starMat = new THREE.ShaderMaterial({
      uniforms: starfieldUniforms,
      vertexShader: `
        attribute float aSize;
        attribute float aIntensity;
        attribute float aTwinklePhase;
        varying vec3 vColor;
        varying float vIntensity;
        varying float vTwinklePhase;
        uniform float uPixelRatio;
        void main() {
          vColor = color;
          vIntensity = aIntensity;
          vTwinklePhase = aTwinklePhase;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          gl_PointSize = clamp(aSize * uPixelRatio, 1.15, 9.0);
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vIntensity;
        varying float vTwinklePhase;
        uniform float uTime;
        void main() {
          vec2 uv = gl_PointCoord - vec2(0.5);
          float d = length(uv) * 2.0;
          if (d > 1.0) discard;
          // Crisp astronomical Airy pinpoint core + delicate optical micro-halo (non-cartoony)
          float core = exp(-d * d * 7.2);
          float halo = 0.26 * exp(-d * d * 2.2);
          float twinkle = 0.93 + 0.07 * sin(uTime * 0.85 + vTwinklePhase);
          float alpha = clamp((core + halo) * vIntensity * twinkle, 0.0, 1.0);
          gl_FragColor = vec4(vColor, alpha);
        }
      `,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const stars = new THREE.Points(starGeo, starMat);
    stars.frustumCulled = false;
    scene.add(stars);
    renderer.domElement.setAttribute('data-starfield-count', String(starData.count));

    // Precompute world vectors & normals for all Google Earth geographic labels (zero GC in loop)
    const geoLabelWorldData = GEO_LABELS.map((entry) => {
      const [gx, gy, gz] = latLonToVec3(entry.lat, entry.lon, EARTH_RADIUS + 0.05);
      const pos = new THREE.Vector3(gx, gy, gz);
      const normal = pos.clone().normalize();
      return { entry, pos, normal };
    });

    // Dedicated root group for optional Network Simulator overlays (hidden in pure Google Earth view)
    const networkSimRoot = new THREE.Group();
    networkSimRoot.visible = networkOverlayOpenRef.current;
    scene.add(networkSimRoot);

    // 4B. INTERACTIVE 3D LANDMARK HOTSPOTS (Sahara, Alps, Nile Delta, Greenland, Arabian Peninsula)
    const landmarkGroup = new THREE.Group();
    networkSimRoot.add(landmarkGroup);
    const landmarkHitMeshes: THREE.Mesh[] = [];
    const landmarkVisuals = {} as Record<
      GlobeLandmarkId,
      {
        group: THREE.Group;
        pinHead: THREE.Mesh;
        ring: THREE.Mesh;
        halo: THREE.Sprite;
        worldPos: THREE.Vector3;
        normal: THREE.Vector3;
      }
    >;
    const lmHitGeo = new THREE.SphereGeometry(0.76, 10, 10);
    const lmHitMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      colorWrite: false,
    });
    const lmStemGeo = new THREE.CylinderGeometry(0.018, 0.032, 0.34, 8);
    const lmHeadGeo = new THREE.OctahedronGeometry(0.105, 1);
    const lmRingGeo = new THREE.TorusGeometry(0.17, 0.015, 8, 24);

    GLOBE_LANDMARK_IDS.forEach((lmId, idx) => {
      const lm = GLOBE_LANDMARKS[lmId];
      const [lx, ly, lz] = latLonToVec3(lm.lat, lm.lon, EARTH_RADIUS + 0.02);
      const worldPos = new THREE.Vector3(lx, ly, lz);
      const normal = worldPos.clone().normalize();

      const pinGroup = new THREE.Group();
      pinGroup.position.copy(worldPos);
      pinGroup.quaternion.setFromUnitVectors(_upAxis, normal);
      landmarkGroup.add(pinGroup);

      const accent = new THREE.Color(lm.accentHex);
      const stem = new THREE.Mesh(
        lmStemGeo,
        new THREE.MeshStandardMaterial({
          color: 0xe2e8f0,
          roughness: 0.3,
          metalness: 0.75,
        })
      );
      stem.position.y = 0.17;

      const pinHead = new THREE.Mesh(
        lmHeadGeo,
        new THREE.MeshStandardMaterial({
          color: accent,
          emissive: accent,
          emissiveIntensity: 1.3,
          roughness: 0.2,
          metalness: 0.3,
        })
      );
      pinHead.position.y = 0.38;

      const ring = new THREE.Mesh(
        lmRingGeo,
        new THREE.MeshBasicMaterial({
          color: accent,
          transparent: true,
          opacity: 0.62,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.04;
      ring.userData.phase = (idx * 0.23) % 1;

      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: textures.glowSpriteMap,
          color: accent,
          transparent: true,
          opacity: 0.45,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      halo.scale.set(0.56, 0.56, 1);
      halo.position.y = 0.38;

      const hit = new THREE.Mesh(lmHitGeo, lmHitMat);
      hit.position.y = 0.34;
      hit.userData.landmarkId = lmId;
      landmarkHitMeshes.push(hit);

      pinGroup.add(stem, pinHead, ring, halo, hit);
      landmarkVisuals[lmId] = {
        group: pinGroup,
        pinHead,
        ring,
        halo,
        worldPos,
        normal,
      };
    });

    // 5. COMPOSITE 3D HUB MARKERS ON SURFACE (Role-colored & normal-aligned)
    const hubHitMeshes: THREE.Mesh[] = [];
    const hubWorldPositions = {} as Record<GlobeHubId, THREE.Vector3>;
    const hubNormals = {} as Record<GlobeHubId, THREE.Vector3>;
    const pulseRings: THREE.Mesh[] = [];
    let dnsSpinGroup: THREE.Group | null = null;
    let leoSatGroup: THREE.Group | null = null;
    const leoBaseVec = new THREE.Vector3();

    const hitGeo = new THREE.SphereGeometry(0.85, 10, 10);
    const hitMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      colorWrite: false,
    });
    const ringGeo = new THREE.TorusGeometry(0.32, 0.025, 8, 28);
    const metalMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.35,
      metalness: 0.85,
    });

    GLOBE_HUB_IDS.forEach((hubId, idx) => {
      const spec = GLOBE_HUBS[hubId];
      const radius = EARTH_RADIUS + (spec.altitudeOffset ?? 0);
      const [hx, hy, hz] = latLonToVec3(spec.lat, spec.lon, radius);
      const worldPos = new THREE.Vector3(hx, hy, hz);
      const normal = worldPos.clone().normalize();
      hubWorldPositions[hubId] = worldPos;
      hubNormals[hubId] = normal;

      const markerGroup = new THREE.Group();
      markerGroup.position.copy(worldPos);
      markerGroup.quaternion.setFromUnitVectors(_upAxis, normal);
      networkSimRoot.add(markerGroup);

      const accentColor = new THREE.Color(spec.accentHex);
      const accentMat = new THREE.MeshStandardMaterial({
        color: accentColor,
        emissive: accentColor,
        emissiveIntensity: 1.45,
        roughness: 0.22,
        metalness: 0.4,
      });

      if (spec.roleKind === 'satellite') {
        // Composite LEO Satellite in Orbit
        leoSatGroup = markerGroup;
        leoBaseVec.copy(worldPos);

        const bus = new THREE.Mesh(
          new THREE.CylinderGeometry(0.28, 0.28, 0.56, 8),
          new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.28, metalness: 0.9 })
        );
        bus.rotation.z = Math.PI / 2;
        const wingGeo = new THREE.BoxGeometry(0.42, 0.03, 1.3);
        const solarMat = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: textures.solarCellMap,
          emissive: 0x1d4ed8,
          emissiveIntensity: 0.4,
          roughness: 0.25,
          metalness: 0.65,
        });
        const wL = new THREE.Mesh(wingGeo, solarMat);
        wL.position.z = -0.95;
        const wR = new THREE.Mesh(wingGeo, solarMat);
        wR.position.z = 0.95;
        const dish = new THREE.Mesh(
          new THREE.CylinderGeometry(0.24, 0.06, 0.14, 12),
          new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35 })
        );
        dish.position.y = -0.34;
        const satHalo = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: textures.glowSpriteMap,
            color: 0xfb923c,
            transparent: true,
            opacity: 0.8,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        satHalo.scale.set(1.5, 1.5, 1);
        markerGroup.add(bus, wL, wR, dish, satHalo);
      } else if (spec.roleKind === 'datacenter') {
        // Hyperscale Data Center Cluster (3 mini dark server towers + emerald/blue LEDs)
        const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.08, 8), metalMat);
        pad.position.y = 0.04;
        const rackMat = new THREE.MeshStandardMaterial({
          color: 0x0f172a,
          roughness: 0.4,
          metalness: 0.6,
        });
        const t1 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.62, 0.22), rackMat);
        t1.position.set(-0.14, 0.35, -0.06);
        const t2 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.78, 0.22), rackMat);
        t2.position.set(0.14, 0.43, -0.04);
        const t3 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.52, 0.2), rackMat);
        t3.position.set(0, 0.3, 0.16);
        const capGlow = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.03, 8, 24), accentMat);
        capGlow.rotation.x = Math.PI / 2;
        capGlow.position.y = 0.86;
        const ledDot = new THREE.Mesh(
          new THREE.BoxGeometry(0.25, 0.08, 0.25),
          new THREE.MeshBasicMaterial({ color: 0x34d399 })
        );
        ledDot.position.set(0.14, 0.65, -0.04);
        markerGroup.add(pad, t1, t2, t3, capGlow, ledDot);
      } else if (spec.roleKind === 'dns') {
        // Golden DNS Resolver Octahedron + Spinning Orbital Ring
        const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.4, 0.08, 6), metalMat);
        pad.position.y = 0.04;
        const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), accentMat);
        crystal.position.y = 0.54;
        dnsSpinGroup = new THREE.Group();
        dnsSpinGroup.position.y = 0.54;
        const orbit = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.025, 8, 24), accentMat);
        dnsSpinGroup.add(orbit);
        markerGroup.add(pad, crystal, dnsSpinGroup);
      } else {
        // Core IXP / End-User / Access Spire Beacon
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.35, 0.09, 12), metalMat);
        base.position.y = 0.045;
        const spireHeight = spec.roleKind === 'ixp' ? 0.62 : 0.48;
        const spire = new THREE.Mesh(
          new THREE.CylinderGeometry(0.06, 0.12, spireHeight, 10),
          metalMat
        );
        spire.position.y = spireHeight / 2 + 0.08;
        const beaconOrb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 12), accentMat);
        beaconOrb.position.y = spireHeight + 0.14;
        markerGroup.add(base, spire, beaconOrb);
      }

      // Soft Glow Halo + Expanding Surface Signal Ring (for grounded hubs)
      if (spec.roleKind !== 'satellite') {
        const halo = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: textures.glowSpriteMap,
            color: accentColor,
            transparent: true,
            opacity: 0.72,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        halo.scale.set(1.25, 1.25, 1);
        halo.position.y = 0.45;
        markerGroup.add(halo);

        const pRing = new THREE.Mesh(
          ringGeo,
          new THREE.MeshBasicMaterial({
            color: accentColor,
            transparent: true,
            opacity: 0.7,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        pRing.rotation.x = Math.PI / 2;
        pRing.position.y = 0.06;
        pRing.userData.phase = (idx * 0.27) % 1;
        markerGroup.add(pRing);
        pulseRings.push(pRing);
      }

      // Raycast hit proxy attached to marker
      const hitMesh = new THREE.Mesh(hitGeo, hitMat);
      hitMesh.position.y = spec.roleKind === 'satellite' ? 0 : 0.35;
      hitMesh.userData.hubId = hubId;
      markerGroup.add(hitMesh);
      hubHitMeshes.push(hitMesh);
    });

    // Selection Highlight Ring for Selected Globe Hub
    const selectionRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.62, 0.04, 10, 32),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    selectionRing.visible = false;
    networkSimRoot.add(selectionRing);

    // 6. GEODESIC SUBSEA FIBER CABLES & SATELLITE LASER ARCS
    const curves = {} as Record<GlobeRouteId, THREE.CatmullRomCurve3>;
    let primaryCableMat: THREE.MeshStandardMaterial | null = null;
    let primaryAlertMarker: THREE.Group | null = null;
    const backupCableMats: THREE.MeshStandardMaterial[] = [];
    const satBeamMats: THREE.MeshBasicMaterial[] = [];

    for (const link of GLOBE_LINKS) {
      const pts = buildGlobeRoutePoints(link).map(([x, y, z]) => new THREE.Vector3(x, y, z));
      const forwardCurve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.4);
      const reverseCurve = new THREE.CatmullRomCurve3([...pts].reverse(), false, 'catmullrom', 0.4);
      curves[link.id] = forwardCurve;
      curves[link.reverseId] = reverseCurve;

      if (link.isSatelliteLink) {
        const beamMat = new THREE.MeshBasicMaterial({
          color: 0xfb923c,
          transparent: true,
          opacity: 0.14,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const beamMesh = new THREE.Mesh(
          new THREE.TubeGeometry(forwardCurve, 36, 0.045, 8, false),
          beamMat
        );
        networkSimRoot.add(beamMesh);
        satBeamMats.push(beamMat);
      } else {
        const radius = link.isPrimaryFailoverTarget ? 0.072 : 0.052;
        const cableMat = new THREE.MeshStandardMaterial({
          color: link.colorHex,
          emissive: link.colorHex,
          emissiveIntensity: link.isPrimaryFailoverTarget ? 1.05 : 0.78,
          roughness: 0.3,
          metalness: 0.2,
        });
        const tube = new THREE.Mesh(
          new THREE.TubeGeometry(forwardCurve, 44, radius, 8, false),
          cableMat
        );
        networkSimRoot.add(tube);

        if (link.isPrimaryFailoverTarget) {
          primaryCableMat = cableMat;
          const midPt = forwardCurve.getPoint(0.5);
          const midNormal = midPt.clone().normalize();
          const alertGrp = new THREE.Group();
          alertGrp.position.copy(midPt);
          alertGrp.quaternion.setFromUnitVectors(_upAxis, midNormal);
          const breakRing = new THREE.Mesh(
            new THREE.TorusGeometry(0.58, 0.06, 8, 24),
            new THREE.MeshBasicMaterial({ color: 0xff2e2e })
          );
          breakRing.rotation.x = Math.PI / 2;
          const breakSprite = new THREE.Sprite(
            new THREE.SpriteMaterial({
              map: textures.glowSpriteMap,
              color: 0xff2222,
              transparent: true,
              opacity: 0.95,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            })
          );
          breakSprite.scale.set(2.2, 2.2, 1);
          alertGrp.add(breakRing, breakSprite);
          alertGrp.visible = false;
          networkSimRoot.add(alertGrp);
          primaryAlertMarker = alertGrp;
        }
        if (link.isBackupCable) {
          backupCableMats.push(cableMat);
        }
      }
    }

    // 6B. MAJOR GLOBAL SUBMARINE FIBER-OPTIC CABLE NETWORK (Ocean-Hugging Trunks + Instanced Optical Pulses)
    const subseaNetworkGroup = new THREE.Group();
    networkSimRoot.add(subseaNetworkGroup);

    interface SubseaTrunkRuntime {
      curve: THREE.CatmullRomCurve3;
      tubeMat: THREE.MeshBasicMaterial;
      baseColorHex: number;
      pulseColorHex: number;
      isTransPacificPrimary: boolean;
      isFailoverEurasiaTrunk: boolean;
      baseSpeed: number;
    }

    const subseaTrunks: SubseaTrunkRuntime[] = [];
    const landingStationCoords: [number, number][] = [];

    for (let cIdx = 0; cIdx < MAJOR_SUBMARINE_CABLES.length; cIdx++) {
      const def = MAJOR_SUBMARINE_CABLES[cIdx];
      const surfacePts = buildSubmarineCableSurfacePoints(
        def.waypoints,
        EARTH_RADIUS + 0.036,
        isSoftwareGl ? 7 : 10
      );
      const vecs = surfacePts.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
      const curve = new THREE.CatmullRomCurve3(vecs);

      // Luminous ocean-floor fiber optic core tube
      const tubeGeo = new THREE.TubeGeometry(
        curve,
        isSoftwareGl ? 48 : 72,
        0.03,
        6,
        false
      );
      const tubeMat = new THREE.MeshBasicMaterial({
        color: def.colorHex,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
      subseaNetworkGroup.add(tubeMesh);

      // Subtle wider underwater fiber glow sheath for high contrast over deep bathymetry
      const haloGeo = new THREE.TubeGeometry(
        curve,
        isSoftwareGl ? 36 : 56,
        0.068,
        5,
        false
      );
      const haloMat = new THREE.MeshBasicMaterial({
        color: def.colorHex,
        transparent: true,
        opacity: 0.2,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      subseaNetworkGroup.add(new THREE.Mesh(haloGeo, haloMat));

      subseaTrunks.push({
        curve,
        tubeMat,
        baseColorHex: def.colorHex,
        pulseColorHex: def.pulseColorHex,
        isTransPacificPrimary: Boolean(def.isTransPacificPrimary),
        isFailoverEurasiaTrunk: Boolean(def.isFailoverEurasiaTrunk),
        baseSpeed: 0.085 + (cIdx % 3) * 0.018,
      });

      // Collect coastal cable landing stations (start & end of each major trunk)
      landingStationCoords.push(def.waypoints[0], def.waypoints[def.waypoints.length - 1]);
    }

    // Instanced Coastal Cable Landing Station Markers (1 draw call)
    const landingGeo = new THREE.CylinderGeometry(0.065, 0.085, 0.045, 8);
    const landingMat = new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.9,
    });
    const landingInstanced = new THREE.InstancedMesh(
      landingGeo,
      landingMat,
      landingStationCoords.length
    );
    for (let i = 0; i < landingStationCoords.length; i++) {
      const [lat, lon] = landingStationCoords[i];
      const [lx, ly, lz] = latLonToVec3(lat, lon, EARTH_RADIUS + 0.04);
      _subseaPos.set(lx, ly, lz);
      _v3Normal.copy(_subseaPos).normalize();
      _subseaDummy.position.copy(_subseaPos);
      _subseaDummy.quaternion.setFromUnitVectors(_upAxis, _v3Normal);
      _subseaDummy.scale.set(1, 1, 1);
      _subseaDummy.updateMatrix();
      landingInstanced.setMatrixAt(i, _subseaDummy.matrix);
    }
    landingInstanced.instanceMatrix.needsUpdate = true;
    subseaNetworkGroup.add(landingInstanced);

    // Instanced Bidirectional Optical Light-Pulse Capsules gliding along all 8 major cables (1 draw call!)
    const totalSubseaPulses = subseaTrunks.length * SUBSEA_PULSES_PER_CABLE;
    const pulseGeo = new THREE.CapsuleGeometry(0.042, 0.24, 4, 6);
    const pulseMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const subseaPulseInstanced = new THREE.InstancedMesh(
      pulseGeo,
      pulseMat,
      totalSubseaPulses
    );
    subseaPulseInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < totalSubseaPulses; i++) {
      const trunkIdx = Math.floor(i / SUBSEA_PULSES_PER_CABLE);
      _subseaColor.setHex(subseaTrunks[trunkIdx].pulseColorHex);
      subseaPulseInstanced.setColorAt(i, _subseaColor);
    }
    if (subseaPulseInstanced.instanceColor) {
      subseaPulseInstanced.instanceColor.needsUpdate = true;
    }
    subseaNetworkGroup.add(subseaPulseInstanced);

    // 6C. PRE-BUILT GLOBE TRACEROUTE GLOWING MULTI-HOP PATHS + HOP BEACON POOL (Zero GC)
    const buildGlobeTraceBeam = (isCut: boolean) => {
      const hops = buildGlobeTracerouteHops(isCut);
      const pts: THREE.Vector3[] = [];
      for (let i = 1; i < hops.length; i++) {
        const segId = hops[i].segmentId;
        if (!segId || !curves[segId]) continue;
        const c = curves[segId];
        const steps = 20;
        for (let s = i === 1 ? 0 : 1; s <= steps; s++) {
          const p = c.getPoint(s / steps).multiplyScalar(1.015);
          pts.push(p);
        }
      }
      const fullCurve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.25);
      const coreGeo = new THREE.TubeGeometry(fullCurve, 160, 0.058, 8, false);
      const coreMat = new THREE.MeshBasicMaterial({
        color: isCut ? 0xfb923c : 0xe879f9,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const coreMesh = new THREE.Mesh(coreGeo, coreMat);
      coreMesh.visible = false;
      networkSimRoot.add(coreMesh);

      const glowGeo = new THREE.TubeGeometry(fullCurve, 110, 0.135, 6, false);
      const glowMat = new THREE.MeshBasicMaterial({
        color: isCut ? 0xf97316 : 0xc084fc,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const glowMesh = new THREE.Mesh(glowGeo, glowMat);
      glowMesh.visible = false;
      networkSimRoot.add(glowMesh);

      const coreIndexCount = coreGeo.index ? coreGeo.index.count : coreGeo.attributes.position.count;
      const glowIndexCount = glowGeo.index ? glowGeo.index.count : glowGeo.attributes.position.count;
      return { coreMesh, coreMat, coreIndexCount, glowMesh, glowMat, glowIndexCount };
    };

    const globeTraceNormal = buildGlobeTraceBeam(false);
    const globeTraceFailover = buildGlobeTraceBeam(true);

    interface GlobeTraceMarker {
      group: THREE.Group;
      coreMat: THREE.MeshBasicMaterial;
      ring: THREE.Mesh;
      ringMat: THREE.MeshBasicMaterial;
      haloMat: THREE.SpriteMaterial;
    }
    const globeTraceMarkers: GlobeTraceMarker[] = [];
    const gHopSphereGeo = new THREE.SphereGeometry(0.18, 12, 12);
    const gHopRingGeo = new THREE.TorusGeometry(0.38, 0.04, 8, 28);
    for (let i = 0; i < 6; i++) {
      const grp = new THREE.Group();
      grp.visible = false;
      const cMat = new THREE.MeshBasicMaterial({
        color: 0xf0abfc,
        transparent: true,
        opacity: 0.95,
      });
      const sphere = new THREE.Mesh(gHopSphereGeo, cMat);
      sphere.position.y = 0.2;
      const rMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(gHopRingGeo, rMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.14;
      const hMat = new THREE.SpriteMaterial({
        map: textures.glowSpriteMap,
        color: 0xe879f9,
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const halo = new THREE.Sprite(hMat);
      halo.scale.set(1.4, 1.4, 1);
      halo.position.y = 0.22;
      grp.add(sphere, ring, halo);
      networkSimRoot.add(grp);
      globeTraceMarkers.push({ group: grp, coreMat: cMat, ring, ringMat: rMat, haloMat: hMat });
    }

    // 7. PRE-ALLOCATED MOVING PACKET POOL + HIT SPHERES + ADDITIVE TRAILS
    interface PacketVisualSlot {
      core: THREE.Mesh;
      hitSphere: THREE.Mesh;
      halo: THREE.Sprite;
      trails: THREE.Sprite[];
    }

    const packetCoreGeo = new THREE.SphereGeometry(0.18, 12, 12);
    const packetHitGeo = new THREE.SphereGeometry(0.68, 10, 10);
    const packetHitMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      colorWrite: false,
    });
    const packetSlots: PacketVisualSlot[] = [];
    const packetGroup = new THREE.Group();
    networkSimRoot.add(packetGroup);

    for (let i = 0; i < PACKET_POOL_SIZE; i++) {
      const core = new THREE.Mesh(
        packetCoreGeo,
        new THREE.MeshBasicMaterial({ color: 0x22d3ee })
      );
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
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      halo.scale.set(1.15, 1.15, 1);
      halo.visible = false;
      packetGroup.add(halo);

      const trails: THREE.Sprite[] = [];
      for (let t = 0; t < TRAIL_SEGMENTS; t++) {
        const ratio = 1 - (t + 1) / (TRAIL_SEGMENTS + 1);
        const sprite = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: textures.glowSpriteMap,
            color: 0x22d3ee,
            transparent: true,
            opacity: ratio * 0.65,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        const s = 0.78 * ratio + 0.14;
        sprite.scale.set(s, s, 1);
        sprite.visible = false;
        packetGroup.add(sprite);
        trails.push(sprite);
      }

      packetSlots.push({ core, hitSphere, halo, trails });
    }

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // 8. RAYCASTING (Moving Packets priority -> 3D Landmarks -> Global Hubs)
    const raycaster = new THREE.Raycaster();
    const activePacketHitTargets: THREE.Mesh[] = [];
    let pointerDownX = 0;
    let pointerDownY = 0;
    let lastHoverTime = 0;
    let hoveredPacketSlot = -1;
    let hoveredLandmarkId: GlobeLandmarkId | null = null;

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
      if (!networkOverlayOpenRef.current) return;
      const dx = e.clientX - pointerDownX;
      const dy = e.clientY - pointerDownY;
      if (dx * dx + dy * dy > 36) return;

      updateMouseNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(_ndcMouse, camera);

      // 1. Moving packet spheres first
      const packetHits = raycaster.intersectObjects(getActivePacketHitTargets(), false);
      if (packetHits.length > 0) {
        const slotIndex = packetHits[0].object.userData.packetSlotIndex as number | undefined;
        if (typeof slotIndex === 'number') {
          const pkt = simStateRef.current.packets[slotIndex];
          if (pkt) {
            simStateRef.current.isPlaying = false;
            onInspectPacketRef.current(buildGlobePacketHeader(pkt));
            return;
          }
        }
      }

      // 2. Interactive 3D Landmark Hotspots (when Location Pins layer is visible)
      if (globeLayersRef.current.landmarks) {
        const lmHits = raycaster.intersectObjects(landmarkHitMeshes, false);
        if (lmHits.length > 0) {
          const lmId = lmHits[0].object.userData.landmarkId as GlobeLandmarkId | undefined;
          if (lmId) {
            onSelectLandmarkRef.current(lmId);
            return;
          }
        }
      }

      // 3. City/Hub markers
      const hits = raycaster.intersectObjects(hubHitMeshes, false);
      if (hits.length > 0) {
        const hubId = hits[0].object.userData.hubId as GlobeHubId | undefined;
        if (hubId) {
          onSelectHubRef.current(hubId);
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!networkOverlayOpenRef.current) {
        renderer.domElement.style.cursor = navModeRef.current === 'move' ? 'move' : 'grab';
        return;
      }
      const now = performance.now();
      if (now - lastHoverTime < 65) return;
      lastHoverTime = now;
      updateMouseNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(_ndcMouse, camera);

      const packetHits = raycaster.intersectObjects(getActivePacketHitTargets(), false);
      if (packetHits.length > 0) {
        hoveredPacketSlot =
          (packetHits[0].object.userData.packetSlotIndex as number | undefined) ?? -1;
        hoveredLandmarkId = null;
        renderer.domElement.style.cursor = 'pointer';
        return;
      }
      hoveredPacketSlot = -1;

      if (globeLayersRef.current.landmarks) {
        const lmHits = raycaster.intersectObjects(landmarkHitMeshes, false);
        if (lmHits.length > 0) {
          hoveredLandmarkId =
            (lmHits[0].object.userData.landmarkId as GlobeLandmarkId | undefined) ?? null;
          renderer.domElement.style.cursor = 'pointer';
          return;
        }
      }
      hoveredLandmarkId = null;

      const hits = raycaster.intersectObjects(hubHitMeshes, false);
      renderer.domElement.style.cursor =
        hits.length > 0 ? 'pointer' : navModeRef.current === 'move' ? 'move' : 'grab';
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

    let viewportWidth = width;
    let viewportHeight = height;
    const onResize = () => {
      if (!mountRef.current) return;
      viewportWidth = mountRef.current.clientWidth || window.innerWidth;
      viewportHeight = mountRef.current.clientHeight || window.innerHeight;
      camera.aspect = viewportWidth / viewportHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(viewportWidth, viewportHeight);

      const coarseNow =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(pointer: coarse)').matches;
      const profile = getGlobeRenderProfile(
        viewportWidth,
        coarseNow,
        isSoftwareGl,
        window.devicePixelRatio || 1
      );
      renderer.setPixelRatio(profile.pixelRatio);
      starfieldUniforms.uPixelRatio.value = profile.pixelRatio;
      if (profile.earthSegments !== activeEarthSegments) {
        activeEarthSegments = profile.earthSegments;
        const nextGeo = new THREE.SphereGeometry(
          EARTH_RADIUS,
          activeEarthSegments,
          activeEarthSegments
        );
        earthMesh.geometry.dispose();
        earthMesh.geometry = nextGeo;
      }
      renderer.domElement.setAttribute('data-earth-segments', String(activeEarthSegments));
      renderer.domElement.setAttribute('data-pixel-ratio', profile.pixelRatio.toFixed(2));
    };
    window.addEventListener('resize', onResize);

    // Initial HUD & Ping History Sync
    {
      const s = simStateRef.current;
      onHudUpdateRef.current({
        logs: s.logs,
        phaseLabel: s.phaseLabel,
        isPrimaryCableCut: s.isPrimaryCableCut,
        activePacketCount: s.packets.length,
        journeyStatus: getGlobeJourneyLiveStatus(s),
      });
      onPingHistoryUpdateRef.current?.(pingHistoryRef.current);
    }

    // 9. ANIMATION LOOP (60fps GPU / afterDraw-paced Software WebGL)
    let disposed = false;
    let frameId = 0;
    let lastTimestamp = performance.now();
    let elapsedVisual = 0;
    let lastPingEmitMs = performance.now();
    let lastSyncedLogId = simStateRef.current.nextLogId;
    let lastSyncedPhase = simStateRef.current.phaseLabel;
    let lastSyncedCut = simStateRef.current.isPrimaryCableCut;
    let lastSyncedStep = simStateRef.current.journeyStepIndex;
    let lastSyncedProgressBucket = Math.floor(simStateRef.current.journeyStepProgress * 16);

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

    let lastTelemetryEmitMs = 0;
    let lastTelemetryKey = '';
    const geoLabelCandidates: ScreenLabelCandidate[] = [];
    const geoLabelScreenCache = new Map<string, { x: number; y: number; opacity: number }>();

    const tick = () => {
      if (disposed) return;

      const now = performance.now();
      const rawDt = Math.min((now - lastTimestamp) / 1000, 0.1);
      lastTimestamp = now;

      const isNetworkOverlay = networkOverlayOpenRef.current;
      networkSimRoot.visible = isNetworkOverlay;

      const simState = simStateRef.current;
      if (isNetworkOverlay) {
        stepGlobeSimulation(simState, rawDt, (proto, isFailover) => {
          if (isPacketVisibleForFilter(proto, protocolFilterRef.current)) {
            ambientAudio.playJunctionPing(proto, isFailover);
          }
        });
      }

      const animDt = simState.isPlaying ? rawDt * simState.speed : rawDt * 0.12;
      elapsedVisual += animDt;

      // Handle North-Up Compass Reset smoothly
      if (compassResetPendingRef.current) {
        compassResetPendingRef.current = false;
        const curDist = THREE.MathUtils.clamp(
          camera.position.length(),
          GLOBE_MIN_DISTANCE,
          GLOBE_MAX_DISTANCE
        );
        _northResetPos.copy(camera.position).normalize();
        // Clamp polar elevation slightly so North-up orientation is always well-defined
        _northResetPos.y = THREE.MathUtils.clamp(_northResetPos.y, -0.92, 0.92);
        if (Math.hypot(_northResetPos.x, _northResetPos.z) < 0.08) {
          _northResetPos.set(0, _northResetPos.y, 1);
        }
        _northResetPos.normalize().multiplyScalar(curDist);
        camera.up.set(0, 1, 0);
        cameraTransitionRef.current.active = true;
        cameraTransitionRef.current.position.copy(_northResetPos);
      }

      // Compute Zoom-Based Google Earth LOD & Altitude-Scaled Camera Physics
      const camDist = camera.position.length();
      const lod = computeGlobeLodState(
        camDist,
        EARTH_RADIUS,
        bordersAndLabelsEnabledRef.current
      );
      const sensitivity = computeAltitudeScaledSensitivity(camDist, EARTH_RADIUS);
      controls.rotateSpeed = sensitivity.rotateSpeed;
      controls.zoomSpeed = sensitivity.zoomSpeed;

      // Apply Adaptive Zoom-Based Country & Dashed Province Borders
      countryBorderMat.opacity = lod.countryBorderOpacity;
      countryBorderLines.visible = lod.countryBorderOpacity > 0.01;
      provinceBorderMat.opacity = lod.provinceBorderOpacity;
      provinceBorderLines.visible = lod.provinceBorderOpacity > 0.01;

      // Layer Visibility + Two-Layer Fresnel Atmosphere + Sharp Day/Night Terminator & City Lights
      const layers = globeLayersRef.current;
      cloudMesh.visible = layers.clouds;
      cloudShadowMesh.visible = layers.clouds;
      innerHazeMesh.visible = layers.atmosphere;
      atmoMesh.visible = layers.atmosphere;
      landmarkGroup.visible = isNetworkOverlay && layers.landmarks;
      stars.visible = layers.starfield;
      starfieldUniforms.uTime.value = elapsedVisual;

      const layersAttr = `c:${layers.clouds ? 1 : 0},a:${layers.atmosphere ? 1 : 0},l:${layers.landmarks ? 1 : 0},s:${layers.starfield ? 1 : 0}`;
      if (renderer.domElement.getAttribute('data-layers') !== layersAttr) {
        renderer.domElement.setAttribute('data-layers', layersAttr);
      }

      dayNightRef.current.timeHours = stepDayNightTime(
        dayNightRef.current.timeHours,
        rawDt,
        dayNightRef.current.paused || sunAzimuthManualRef.current || !dayNightSimActiveRef.current
      );
      const dn = evaluateDayNightLighting(dayNightRef.current.timeHours);
      const dayNightOn = dayNightSimActiveRef.current;

      if (dayNightOn) {
        const activeSunAzimuth = sunAzimuthManualRef.current
          ? sunAzimuthDegRef.current
          : dayHourToSunAzimuthDeg(dayNightRef.current.timeHours);
        const [sx, sy, sz] = computeSunPositionFromAzimuth(activeSunAzimuth, 18, 46);
        sunLight.position.set(sx, sy, sz);
        rimFill.position.set(-sx * 0.7, 8, -sz * 0.7);
        sunLight.color.setHex(0xfffaf2);
        sunLight.intensity = 2.95;
        hemiLight.intensity = 0.20;
        earthTerminatorUniforms.uNightLightsWeight.value = 1.0;

        const sunAngleRounded = String(Math.round(activeSunAzimuth));
        if (renderer.domElement.getAttribute('data-sun-angle') !== sunAngleRounded) {
          renderer.domElement.setAttribute('data-sun-angle', sunAngleRounded);
        }
      } else {
        // Uniform Daylight Satellite Inspection Mode (light follows camera softly, city lights off)
        _sunDirScratch.copy(camera.position).normalize();
        sunLight.position.set(
          _sunDirScratch.x * 40 + 10,
          _sunDirScratch.y * 40 + 12,
          _sunDirScratch.z * 40 + 8
        );
        rimFill.position.set(-sunLight.position.x * 0.5, 10, -sunLight.position.z * 0.5);
        sunLight.color.setHex(0xffffff);
        sunLight.intensity = 2.45;
        hemiLight.intensity = 0.80;
        earthTerminatorUniforms.uNightLightsWeight.value = 0.0;
      }

      _sunDirScratch.copy(sunLight.position).normalize();
      const rayleigh = computeRayleighAtmosphereParams(camDist, EARTH_RADIUS);

      earthTerminatorUniforms.uSunDir.value.copy(_sunDirScratch);
      earthTerminatorUniforms.uHazeFactor.value = layers.atmosphere
        ? rayleigh.surfaceScatterStrength
        : 0.0;
      earthTerminatorUniforms.uZenithColor.value.set(...rayleigh.zenithTintRgb);

      // Update physical Rayleigh Scattering inner & outer atmosphere shaders dynamically with sun + camera altitude
      innerHazeUniforms.uSunDir.value.copy(_sunDirScratch);
      innerHazeUniforms.uZenithColor.value.set(...rayleigh.zenithTintRgb);
      innerHazeUniforms.uHorizonColor.value.set(...rayleigh.horizonTintRgb);
      innerHazeUniforms.uTwilightColor.value.set(...rayleigh.twilightTintRgb);
      innerHazeUniforms.uFresnelStrength.value = rayleigh.innerFresnelStrength;
      innerHazeUniforms.uVeilStrength.value = rayleigh.orbitalVeilStrength;
      innerHazeUniforms.uTwilightWeight.value = dayNightOn ? rayleigh.twilightWeight : 0.0;
      innerHazeUniforms.uAltitudeNorm.value = rayleigh.altitudeNorm;

      outerAtmoUniforms.uSunDir.value.copy(_sunDirScratch);
      outerAtmoUniforms.uZenithColor.value.set(...rayleigh.zenithTintRgb);
      outerAtmoUniforms.uHorizonColor.value.set(...rayleigh.horizonTintRgb);
      outerAtmoUniforms.uTwilightColor.value.set(...rayleigh.twilightTintRgb);
      outerAtmoUniforms.uRimStrength.value = rayleigh.outerRimStrength;
      outerAtmoUniforms.uTwilightWeight.value = dayNightOn ? rayleigh.twilightWeight : 0.0;
      outerAtmoUniforms.uAltitudeNorm.value = rayleigh.altitudeNorm;

      const rayleighAltStr = rayleigh.altitudeNorm.toFixed(2);
      if (renderer.domElement.getAttribute('data-rayleigh-altitude') !== rayleighAltStr) {
        renderer.domElement.setAttribute('data-rayleigh-altitude', rayleighAltStr);
      }

      if (renderer.domElement.getAttribute('data-day-night-phase') !== dn.phase) {
        renderer.domElement.setAttribute('data-day-night-phase', dn.phase);
      }

      // Animate 3D Landmark Hotspot Pins (hover scale & gentle beacon ring)
      if (isNetworkOverlay && layers.landmarks) {
        for (let i = 0; i < GLOBE_LANDMARK_IDS.length; i++) {
          const lmId = GLOBE_LANDMARK_IDS[i];
          const vis = landmarkVisuals[lmId];
          const isFocus = hoveredLandmarkId === lmId || selectedLandmarkRef.current === lmId;
          const targetPinScale = isFocus ? 1.48 : 1.0;
          vis.pinHead.scale.lerp(_v3A.set(targetPinScale, targetPinScale, targetPinScale), 0.18);
          vis.pinHead.rotation.y += animDt * (isFocus ? 2.4 : 0.85);
          vis.halo.scale.set(isFocus ? 1.55 : 1.0, isFocus ? 1.55 : 1.0, 1);

          const phase = (elapsedVisual * 0.55 + (vis.ring.userData.phase as number)) % 1;
          const sc = 0.75 + phase * (isFocus ? 2.4 : 1.8);
          vis.ring.scale.set(sc, sc, 1);
          (vis.ring.material as THREE.MeshBasicMaterial).opacity = (1 - phase) * (isFocus ? 0.95 : 0.72);
        }
      }

      // Animated Globe Traceroute Path & Sequential City Hop Beacons
      const trStepRes = stepTraceroute(tracerouteStateRef.current, rawDt);
      tracerouteStateRef.current = trStepRes.state;
      if (trStepRes.newlyReachedHops.length > 0) {
        for (const h of trStepRes.newlyReachedHops) {
          simState.logs = [
            ...simState.logs.slice(-39),
            {
              id: simState.nextLogId++,
              timestamp: formatSimTimestamp(simState.simTime),
              level: 'http',
              message: formatTracerouteLog(h),
            },
          ];
          ambientAudio.playJunctionPing('ICMP', tracerouteFailoverFlagRef.current);
        }
      }
      const tr = tracerouteStateRef.current;
      const activeBeam = tracerouteFailoverFlagRef.current ? globeTraceFailover : globeTraceNormal;
      const inactiveBeam = tracerouteFailoverFlagRef.current ? globeTraceNormal : globeTraceFailover;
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
        activeBeam.glowMat.opacity = 0.44 * tr.opacity;

        for (let m = 0; m < globeTraceMarkers.length; m++) {
          const marker = globeTraceMarkers[m];
          if (m < tr.reachedHopCount && m < tr.hops.length) {
            const hop = tr.hops[m];
            const hPos = hubWorldPositions[hop.hubId];
            const hNorm = hubNormals[hop.hubId];
            if (hPos && hNorm) {
              marker.group.visible = true;
              marker.group.position.copy(hPos);
              marker.group.quaternion.setFromUnitVectors(_upAxis, hNorm);
              const pulse = (elapsedVisual * 1.85 + m * 0.25) % 1;
              const ringScale = 0.75 + pulse * 1.95;
              marker.ring.scale.set(ringScale, ringScale, 1);
              marker.coreMat.opacity = 0.95 * tr.opacity;
              marker.ringMat.opacity = (1 - pulse) * 0.92 * tr.opacity;
              marker.haloMat.opacity = 0.88 * tr.opacity;
            }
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
        for (let m = 0; m < globeTraceMarkers.length; m++) {
          globeTraceMarkers[m].group.visible = false;
        }
        if (renderer.domElement.getAttribute('data-traceroute-active') !== 'false') {
          renderer.domElement.setAttribute('data-traceroute-active', 'false');
          renderer.domElement.setAttribute('data-traceroute-hops', '0/0');
        }
      }

      // Gentle drifting cloud shell + synchronized cloud shadow
      cloudMesh.rotation.y += animDt * 0.015;
      cloudShadowMesh.rotation.y = cloudMesh.rotation.y + 0.005;

      // Spinning DNS golden gimbal on Tokyo hub
      if (dnsSpinGroup) {
        dnsSpinGroup.rotation.y += animDt * 1.4;
        dnsSpinGroup.rotation.x = Math.sin(elapsedVisual * 0.9) * 0.45;
      }

      // Subtle expanding surface signal rings on hubs
      for (let i = 0; i < pulseRings.length; i++) {
        const ring = pulseRings[i];
        const phase = (elapsedVisual * 0.48 + (ring.userData.phase as number)) % 1;
        const sc = 0.7 + phase * 2.1;
        ring.scale.set(sc, sc, 1);
        (ring.material as THREE.MeshBasicMaterial).opacity = (1 - phase) * 0.65;
      }

      // Orbiting LEO satellite subtle bobbing
      if (leoSatGroup) {
        leoSatGroup.position.copy(leoBaseVec);
        leoSatGroup.position.y += Math.sin(elapsedVisual * 1.1) * 0.35;
        leoSatGroup.rotation.y += animDt * 0.45;
      }

      // Primary Pacific Cable Failover Red Flash vs Cyan Healthy
      if (primaryCableMat && primaryAlertMarker) {
        if (simState.isPrimaryCableCut) {
          const flash = 0.5 + 0.5 * Math.sin(elapsedVisual * 9.5);
          primaryCableMat.color.setHex(0xef4444);
          primaryCableMat.emissive.setHex(0xdc2626);
          primaryCableMat.emissiveIntensity = 0.75 + flash * 1.45;
          primaryAlertMarker.visible = true;
          const sc = 0.85 + flash * 0.35;
          primaryAlertMarker.scale.set(sc, sc, sc);
        } else {
          primaryCableMat.color.setHex(0x06b6d4);
          primaryCableMat.emissive.setHex(0x0891b2);
          primaryCableMat.emissiveIntensity = 1.05;
          primaryAlertMarker.visible = false;
        }
      }

      for (const bMat of backupCableMats) {
        bMat.emissiveIntensity = simState.backupCableActive ? 1.25 : 0.72;
      }
      const leoOpacity = simState.leoBeamActive
        ? 0.46 + 0.18 * Math.sin(elapsedVisual * 6.0)
        : 0.1;
      for (const sMat of satBeamMats) {
        sMat.opacity = leoOpacity;
      }

      // Selection ring around selected hub
      const selHub = selectedHubRef.current;
      if (selHub && hubWorldPositions[selHub]) {
        selectionRing.visible = true;
        selectionRing.position.copy(hubWorldPositions[selHub]);
        selectionRing.quaternion.setFromUnitVectors(_upAxis, hubNormals[selHub]);
        selectionRing.rotateX(Math.PI / 2);
        (selectionRing.material as THREE.MeshBasicMaterial).color.set(
          GLOBE_HUBS[selHub].accentHex
        );
      } else {
        selectionRing.visible = false;
      }

      // Animate Major Global Submarine Cable Network & Bidirectional Optical Light Pulses (Zero GC)
      const subseaOn = showSubseaCablesRef.current;
      subseaNetworkGroup.visible = subseaOn;
      const subseaAttrVal = subseaOn ? 'on' : 'off';
      if (renderer.domElement.getAttribute('data-subsea-cables') !== subseaAttrVal) {
        renderer.domElement.setAttribute('data-subsea-cables', subseaAttrVal);
      }
      if (subseaOn) {
        const cutAlert = simState.isPrimaryCableCut;
        const cutFlash = 0.5 + 0.5 * Math.sin(elapsedVisual * 9.0);
        let pulseIdx = 0;
        for (let tIdx = 0; tIdx < subseaTrunks.length; tIdx++) {
          const trunk = subseaTrunks[tIdx];
          if (trunk.isTransPacificPrimary && cutAlert) {
            trunk.tubeMat.color.setHex(0xef4444);
            trunk.tubeMat.opacity = 0.45 + cutFlash * 0.5;
          } else if (trunk.isFailoverEurasiaTrunk && cutAlert) {
            trunk.tubeMat.color.setHex(0x34d399);
            trunk.tubeMat.opacity = 0.92;
          } else {
            trunk.tubeMat.color.setHex(trunk.baseColorHex);
            trunk.tubeMat.opacity = 0.78;
          }

          const speedMul =
            trunk.isTransPacificPrimary && cutAlert
              ? 0.25
              : trunk.isFailoverEurasiaTrunk && cutAlert
              ? 1.55
              : 1.0;

          for (let p = 0; p < SUBSEA_PULSES_PER_CABLE; p++) {
            const dir = p % 2 === 0 ? 1 : -1;
            const phaseOffset = p / SUBSEA_PULSES_PER_CABLE + tIdx * 0.13;
            let u = (elapsedVisual * trunk.baseSpeed * speedMul + phaseOffset) % 1;
            if (dir < 0) u = 1 - u;

            // If primary Pacific trunk is cut, clamp optical pulses away from the mid-ocean fault
            if (trunk.isTransPacificPrimary && cutAlert && u > 0.44 && u < 0.56) {
              u = dir > 0 ? 0.44 : 0.56;
            }

            trunk.curve.getPointAt(u, _subseaPos);
            trunk.curve.getTangentAt(u, _subseaTan).normalize();
            // Elevate capsule slightly above the core sheath so it shimmers cleanly
            _subseaPos.multiplyScalar(1.003);
            _subseaQuat.setFromUnitVectors(_upAxis, _subseaTan);
            _subseaDummy.position.copy(_subseaPos);
            _subseaDummy.quaternion.copy(_subseaQuat);
            const pulseScale =
              trunk.isFailoverEurasiaTrunk && cutAlert ? 1.25 : 1.0;
            _subseaDummy.scale.set(pulseScale, pulseScale, pulseScale);
            _subseaDummy.updateMatrix();
            subseaPulseInstanced.setMatrixAt(pulseIdx, _subseaDummy.matrix);

            if (trunk.isTransPacificPrimary && cutAlert) {
              _subseaColor.setHex(0xf87171);
            } else if (trunk.isFailoverEurasiaTrunk && cutAlert) {
              _subseaColor.setHex(0x6ee7b7);
            } else {
              _subseaColor.setHex(trunk.pulseColorHex);
            }
            subseaPulseInstanced.setColorAt(pulseIdx, _subseaColor);
            pulseIdx += 1;
          }
        }
        subseaPulseInstanced.instanceMatrix.needsUpdate = true;
        if (subseaPulseInstanced.instanceColor) {
          subseaPulseInstanced.instanceColor.needsUpdate = true;
        }
      }

      // Update Moving Data Packets & Trails along Geodesic Arcs (with Real-Time Protocol Filtering)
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
        const coreScale = isHighlighted ? 1.55 : 1.0;
        const haloScale = isHighlighted ? 1.9 : 1.15;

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

        // Expose front-hemisphere active packet screen coordinates for verification
        if (!firstVisiblePacketProjected) {
          _v3Normal.copy(_v3A).normalize();
          _v3ToCam.copy(camera.position).sub(_v3A).normalize();
          if (_v3Normal.dot(_v3ToCam) > 0.15) {
            _v3B.copy(_v3A).project(camera);
            const pktScreen = ndcToScreen(
              _v3B.x,
              _v3B.y,
              _v3B.z,
              viewportWidth,
              viewportHeight
            );
            if (
              pktScreen.visible &&
              pktScreen.x > 80 &&
              pktScreen.x < viewportWidth - 80 &&
              pktScreen.y > 90 &&
              pktScreen.y < viewportHeight - 170
            ) {
              renderer.domElement.setAttribute(
                'data-first-packet',
                `${Math.round(pktScreen.x)},${Math.round(pktScreen.y)}`
              );
              firstVisiblePacketProjected = true;
            }
          }
        }

        for (let k = 0; k < TRAIL_SEGMENTS; k++) {
          const trailT = clampedT - (k + 1) * 0.026;
          const sprite = slot.trails[k];
          if (trailT >= 0) {
            curve.getPointAt(trailT, _v3B);
            sprite.visible = true;
            sprite.position.copy(_v3B);
            (sprite.material as THREE.SpriteMaterial).color.set(pkt.colorHex);
          } else if (pkt.segmentIndex > 0) {
            const prevCurve = curves[pkt.segments[pkt.segmentIndex - 1]];
            prevCurve.getPointAt(Math.max(0, 1 + trailT), _v3B);
            sprite.visible = true;
            sprite.position.copy(_v3B);
            (sprite.material as THREE.SpriteMaterial).color.set(pkt.colorHex);
          } else {
            sprite.visible = false;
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
        GLOBE_PAN_BOUNDS,
        rawDt,
        0.72
      );
      if (movedManually) {
        cameraTransitionRef.current.active = false;
      }

      // Smooth Exponentially Damped Spherical Camera Transition
      if (cameraTransitionRef.current.active) {
        const factor = 1 - Math.exp(-5.0 * Math.max(rawDt, 0.016));
        _v3CamTarget.copy(cameraTransitionRef.current.position);
        const targetDist = _v3CamTarget.length();
        const currentDist = camera.position.length();
        camera.position.lerp(_v3CamTarget, factor);
        const desiredDist = THREE.MathUtils.lerp(currentDist, targetDist, factor);
        camera.position.normalize().multiplyScalar(desiredDist);
        controls.target.lerp(_v3Origin, factor);

        if (
          camera.position.distanceToSquared(_v3CamTarget) < 0.05 &&
          controls.target.lengthSq() < 0.02
        ) {
          camera.position.copy(_v3CamTarget);
          controls.target.set(0, 0, 0);
          cameraTransitionRef.current.active = false;
        }
      }
      // Auto-Rotation (smooth OrbitControls autoRotate, pausing during camera lerp or landmark inspection)
      const shouldAutoRotate =
        autoRotateRef.current &&
        !cameraTransitionRef.current.active &&
        !selectedLandmarkRef.current;
      controls.autoRotate = !isSoftwareGl && shouldAutoRotate;
      controls.autoRotateSpeed = autoRotateSpeedRef.current;
      if (isSoftwareGl && shouldAutoRotate) {
        const rotAngle = rawDt * autoRotateSpeedRef.current * 0.14;
        const cosA = Math.cos(rotAngle);
        const sinA = Math.sin(rotAngle);
        const cx = camera.position.x;
        const cz = camera.position.z;
        camera.position.x = cx * cosA - cz * sinA;
        camera.position.z = cx * sinA + cz * cosA;
      }
      const autoRotAttr = autoRotateRef.current ? 'true' : 'false';
      if (renderer.domElement.getAttribute('data-autorotate') !== autoRotAttr) {
        renderer.domElement.setAttribute('data-autorotate', autoRotAttr);
      }
      controls.update();
      syncCameraOffsetAttr(renderer.domElement, controls.target);

      // Render Scene
      renderer.render(scene, camera);

      // Project 3D-to-2D City Hub Labels (only when optional Network Simulator overlay is open)
      const labelsVisible = isNetworkOverlay && showLabelsRef.current && !hideUiRef.current;
      for (let i = 0; i < GLOBE_HUB_IDS.length; i++) {
        const id = GLOBE_HUB_IDS[i];
        const el = labelRefs.current[id];
        if (!el) continue;

        if (!labelsVisible) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          continue;
        }

        const hubPos = id === 'leo-orbit' && leoSatGroup ? leoSatGroup.position : hubWorldPositions[id];
        _v3Normal.copy(hubPos).normalize();
        _v3ToCam.copy(camera.position).sub(hubPos).normalize();
        const facingDot = _v3Normal.dot(_v3ToCam);

        if (facingDot < 0.06) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          continue;
        }

        _v3A.copy(hubPos).addScaledVector(_v3Normal, id === 'leo-orbit' ? 0.95 : 0.85);
        _v3A.project(camera);
        const screen = ndcToScreen(_v3A.x, _v3A.y, _v3A.z, viewportWidth, viewportHeight);
        if (screen.visible) {
          const edgeAlpha = Math.min(1, (facingDot - 0.06) * 4.5);
          el.style.transform = `translate3d(${screen.x.toFixed(1)}px, ${screen.y.toFixed(1)}px, 0) translate(-50%, -100%)`;
          el.style.opacity = edgeAlpha.toFixed(2);
          el.style.pointerEvents = edgeAlpha > 0.35 ? 'auto' : 'none';
        } else {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
        }
      }

      // Project 3D-to-2D Landmark Hotspot Pins (only when Network Simulator overlay is open)
      const lmLabelsVisible = isNetworkOverlay && globeLayersRef.current.landmarks && !hideUiRef.current;
      for (let i = 0; i < GLOBE_LANDMARK_IDS.length; i++) {
        const lmId = GLOBE_LANDMARK_IDS[i];
        const el = landmarkLabelRefs.current[lmId];
        if (!el) continue;

        if (!lmLabelsVisible) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          continue;
        }

        const vis = landmarkVisuals[lmId];
        _v3ToCam.copy(camera.position).sub(vis.worldPos).normalize();
        const facingDot = vis.normal.dot(_v3ToCam);

        if (facingDot < 0.14) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          continue;
        }

        _v3A.copy(vis.worldPos).addScaledVector(vis.normal, 0.72);
        _v3A.project(camera);
        const screen = ndcToScreen(_v3A.x, _v3A.y, _v3A.z, viewportWidth, viewportHeight);
        if (screen.visible) {
          const edgeAlpha = Math.min(1, (facingDot - 0.14) * 4.2);
          el.style.transform = `translate3d(${screen.x.toFixed(1)}px, ${screen.y.toFixed(1)}px, 0) translate(-50%, -100%)`;
          el.style.opacity = edgeAlpha.toFixed(2);
          el.style.pointerEvents = edgeAlpha > 0.35 ? 'auto' : 'none';
        } else {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
        }
      }

      // Project Google Earth Adaptive Zoom Geographic Labels with Real-Time 2D Collision Culling
      geoLabelCandidates.length = 0;
      geoLabelScreenCache.clear();
      const geoMasterVisible = bordersAndLabelsEnabledRef.current && !hideUiRef.current;

      if (
        geoMasterVisible &&
        (lod.countryLabelOpacity > 0.02 ||
          lod.provinceLabelOpacity > 0.02 ||
          lod.cityLabelOpacity > 0.02)
      ) {
        for (let i = 0; i < geoLabelWorldData.length; i++) {
          const item = geoLabelWorldData[i];
          const { entry, pos, normal } = item;
          let baseOpacity = 0;
          let priority = 0;
          let boxH = 16;

          if (entry.kind === 'country') {
            baseOpacity = lod.countryLabelOpacity * (entry.tier === 1 ? 1.0 : 0.88);
            priority = entry.tier === 1 ? 100 : 80;
            boxH = 18;
          } else if (entry.kind === 'city') {
            baseOpacity =
              entry.tier === 1 ? lod.cityLabelOpacity : lod.minorCityLabelOpacity;
            priority = entry.tier === 1 ? 92 : 68;
            boxH = 17;
          } else {
            baseOpacity = lod.provinceLabelOpacity * (entry.tier === 1 ? 0.92 : 0.8);
            priority = entry.tier === 1 ? 58 : 45;
            boxH = 15;
          }

          if (baseOpacity <= 0.02) continue;

          _v3ToCam.copy(camera.position).sub(pos).normalize();
          const facingDot = normal.dot(_v3ToCam);
          if (facingDot < 0.22) continue;

          _v3A.copy(pos).project(camera);
          const screen = ndcToScreen(_v3A.x, _v3A.y, _v3A.z, viewportWidth, viewportHeight);
          if (
            !screen.visible ||
            screen.x < 32 ||
            screen.x > viewportWidth - 32 ||
            screen.y < 44 ||
            screen.y > viewportHeight - 54
          ) {
            continue;
          }

          const edgeFade = Math.min(1, (facingDot - 0.22) * 3.8);
          const finalOpacity = baseOpacity * edgeFade;
          if (finalOpacity <= 0.02) continue;

          geoLabelCandidates.push({
            id: entry.id,
            x: screen.x,
            y: screen.y,
            width: entry.approxWidthPx,
            height: boxH,
            priority,
            opacity: finalOpacity,
          });
          geoLabelScreenCache.set(entry.id, {
            x: screen.x,
            y: screen.y,
            opacity: finalOpacity,
          });
        }
      }

      const visibleGeoIds =
        geoLabelCandidates.length > 0 ? cullOverlappingLabels(geoLabelCandidates, 7) : null;
      let visibleGeoCount = 0;

      for (let i = 0; i < GEO_LABELS.length; i++) {
        const entry = GEO_LABELS[i];
        const el = geoLabelRefs.current[entry.id];
        if (!el) continue;

        if (visibleGeoIds && visibleGeoIds.has(entry.id)) {
          const cached = geoLabelScreenCache.get(entry.id);
          if (cached) {
            el.style.transform = `translate3d(${cached.x.toFixed(1)}px, ${cached.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
            el.style.opacity = cached.opacity.toFixed(2);
            visibleGeoCount += 1;
            continue;
          }
        }
        el.style.opacity = '0';
      }

      // Sync deterministic Google Earth LOD / Telemetry DOM attributes & throttled HUD callback
      if (now - lastTelemetryEmitMs >= 140) {
        lastTelemetryEmitMs = now;
        const scaleBar = computeDynamicScaleBar(camDist, EARTH_RADIUS, camera.fov, viewportHeight, 106);
        camera.matrixWorld.extractBasis(_camRight, _camUp, _camFwd);
        const headingDeg = computeCompassHeadingDeg(
          [_camRight.x, _camRight.y, _camRight.z],
          [_camUp.x, _camUp.y, _camUp.z]
        );

        renderer.domElement.setAttribute('data-lod-tier', lod.lodTier);
        renderer.domElement.setAttribute('data-altitude-km', String(lod.altitudeKm));
        renderer.domElement.setAttribute(
          'data-country-border-opacity',
          lod.countryBorderOpacity.toFixed(2)
        );
        renderer.domElement.setAttribute(
          'data-province-border-opacity',
          lod.provinceBorderOpacity.toFixed(2)
        );
        renderer.domElement.setAttribute('data-visible-geo-labels', String(visibleGeoCount));
        renderer.domElement.setAttribute(
          'data-borders-enabled',
          bordersAndLabelsEnabledRef.current ? 'true' : 'false'
        );
        renderer.domElement.setAttribute(
          'data-daynight-active',
          dayNightSimActiveRef.current ? 'true' : 'false'
        );
        renderer.domElement.setAttribute(
          'data-network-overlay',
          isNetworkOverlay ? 'true' : 'false'
        );

        const telKey = `${scaleBar.label}|${scaleBar.widthPx}|${Math.round(lod.altitudeKm / 25)}|${Math.round(headingDeg)}|${lod.lodTier}`;
        if (telKey !== lastTelemetryKey) {
          lastTelemetryKey = telKey;
          onTelemetryUpdateRef.current?.({
            scaleBarLabel: scaleBar.label,
            scaleBarWidthPx: scaleBar.widthPx,
            altitudeKm: lod.altitudeKm,
            headingDeg,
            lodTier: lod.lodTier,
          });
        }
      }

      // Sync HUD logs/phase/live journey step & progress bar
      const curProgressBucket = Math.floor(simState.journeyStepProgress * 16);
      if (
        simState.nextLogId !== lastSyncedLogId ||
        simState.phaseLabel !== lastSyncedPhase ||
        simState.isPrimaryCableCut !== lastSyncedCut ||
        simState.journeyStepIndex !== lastSyncedStep ||
        (simState.activeJourney !== null && curProgressBucket !== lastSyncedProgressBucket)
      ) {
        lastSyncedLogId = simState.nextLogId;
        lastSyncedPhase = simState.phaseLabel;
        lastSyncedCut = simState.isPrimaryCableCut;
        lastSyncedStep = simState.journeyStepIndex;
        lastSyncedProgressBucket = curProgressBucket;
        onHudUpdateRef.current({
          logs: simState.logs,
          phaseLabel: simState.phaseLabel,
          isPrimaryCableCut: simState.isPrimaryCableCut,
          activePacketCount: simState.packets.length,
          journeyStatus: getGlobeJourneyLiveStatus(simState),
        });
      }

      // Stream live ping telemetry sample at ~650ms cadence while playing (zero 60Hz setState overhead)
      if (simState.isPlaying && now - lastPingEmitMs >= 650) {
        lastPingEmitMs = now;
        const prev = pingHistoryRef.current[pingHistoryRef.current.length - 1]?.pingMs;
        const sample = computeInstantPingSample(
          {
            simTime: simState.simTime + 10,
            scenario: simState.scenario,
            activeJourney: simState.activeJourney,
            journeyStatus: getGlobeJourneyLiveStatus(simState),
            isPrimaryCableCut: simState.isPrimaryCableCut,
            leoBeamActive: simState.leoBeamActive,
            backupCableActive: simState.backupCableActive,
            activePacketCount: simState.packets.length,
            previousPingMs: prev,
          },
          pingSampleSeqRef.current++
        );
        pingHistoryRef.current = appendPingSample(pingHistoryRef.current, sample);
        onPingHistoryUpdateRef.current?.(pingHistoryRef.current);
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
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
      remoteTexturesHandle.dispose();
      textures.dispose();
      envTarget.dispose();

      scene.traverse((obj) => {
        if (
          obj instanceof THREE.Mesh ||
          obj instanceof THREE.InstancedMesh ||
          obj instanceof THREE.Points ||
          obj instanceof THREE.LineSegments ||
          obj instanceof THREE.Line
        ) {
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
    <div className="relative w-full h-full overflow-hidden bg-black">
      <div
        ref={mountRef}
        className="w-full h-full"
        aria-label="Kanvas 3D Simulasi Globe Dunia Arsitektur Internet"
      />

      {webglError && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/95 p-6">
          <div className="max-w-md rounded-xl border border-slate-700 bg-[#0b1222] p-6 text-center">
            <h2 className="font-display text-lg font-bold text-slate-100">
              Tampilan 3D Tidak Tersedia
            </h2>
            <p className="mt-2 text-sm text-slate-400">{webglError}</p>
          </div>
        </div>
      )}

      {/* 3D-to-2D Projected Floating City / Hub & Geographic Landmark Labels */}
      <div
        className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
        data-testid="floating-labels-layer"
        data-labels-visible={showLabels && !hideUi ? 'true' : 'false'}
      >
        {GLOBE_HUB_IDS.map((id) => {
          const spec = GLOBE_HUBS[id];
          const isSelected = selectedHubId === id;
          return (
            <button
              key={id}
              ref={(el) => {
                labelRefs.current[id] = el;
              }}
              type="button"
              onClick={() => onSelectHub(id)}
              aria-label={`Inspeksi hub ${spec.shortLabel}`}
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

        {GLOBE_LANDMARK_IDS.map((lmId) => {
          const lm = GLOBE_LANDMARKS[lmId];
          const isSelected = selectedLandmarkId === lmId;
          return (
            <button
              key={lmId}
              ref={(el) => {
                landmarkLabelRefs.current[lmId] = el;
              }}
              type="button"
              data-testid={`landmark-pin-${lmId}`}
              onClick={() => onSelectLandmark(lmId)}
              aria-label={`Inspect landmark ${lm.name}`}
              style={{ opacity: 0, willChange: 'transform, opacity' }}
              className={`absolute top-0 left-0 flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-amber-400 ${
                isSelected
                  ? 'border-amber-300 bg-amber-950/92 text-amber-100 shadow-lg'
                  : 'border-amber-400/45 bg-[#060b16]/86 text-amber-100/95 hover:border-amber-300 hover:text-white'
              }`}
            >
              <span
                className="inline-block h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: lm.accentHex }}
                aria-hidden="true"
              />
              <span>{lm.shortLabel}</span>
            </button>
          );
        })}
      </div>

      {/* Google Earth Adaptive Geographic Labels Layer (Countries, Provinces, Major Cities with Collision Culling) */}
      <div
        className="pointer-events-none absolute inset-0 z-10 overflow-hidden select-none"
        data-testid="google-earth-labels-layer"
      >
        {GEO_LABELS.map((entry) => (
          <div
            key={entry.id}
            ref={(el) => {
              geoLabelRefs.current[entry.id] = el;
            }}
            data-geo-kind={entry.kind}
            style={{
              opacity: 0,
              willChange: 'transform, opacity',
              textShadow: '0 1px 3px rgba(0,0,0,0.98), 0 0 8px rgba(0,0,0,0.9)',
            }}
            className="absolute top-0 left-0 whitespace-nowrap font-sans"
          >
            {entry.kind === 'country' ? (
              <span className="text-[12px] sm:text-[13px] font-medium tracking-[0.02em] text-white/95">
                {entry.name}
              </span>
            ) : entry.kind === 'province' ? (
              <span className="text-[9.5px] font-medium uppercase tracking-[0.12em] text-white/75">
                {entry.name}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium tracking-tight text-white">
                <span
                  className="inline-block h-[5px] w-[5px] shrink-0 rounded-full bg-white ring-1 ring-black/80 shadow-[0_0_4px_rgba(0,0,0,0.95)]"
                  aria-hidden="true"
                />
                <span>{entry.name}</span>
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

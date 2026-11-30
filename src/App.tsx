/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { ambientAudio } from './audio/ambientAudioEngine';
import { GoogleEarthMinimalHud } from './components/GoogleEarthMinimalHud';
import { HudOverlay, type ViewMode } from './components/HudOverlay';
import { PacketInspectorModal } from './components/PacketInspectorModal';
import {
  DEFAULT_PROTOCOL_FILTER,
  toggleProtocolFilter,
  type ProtocolFilterState,
  type TransportProtocol,
} from './sim/protocolFilter';
import {
  createEmptyMoveInput,
  type CameraNavMode,
  type MoveDirection,
  type MoveInputState,
} from './sim/cameraNavigation';
import {
  GLOBE_CAMERA_PRESETS,
  GLOBE_HUBS,
  type GlobeCameraPresetId,
  type GlobeHubId,
} from './sim/globeData';
import {
  DEFAULT_GLOBE_LAYERS,
  DEFAULT_GLOBE_SUN_AZIMUTH_DEG,
  GLOBE_LANDMARKS,
  sunAzimuthDegToDayHour,
  type GlobeLandmarkId,
  type GlobeLayerVisibility,
} from './sim/globeLandmarks';
import type {
  GlobeJourneyId,
  GlobeJourneyLiveStatus,
} from './sim/globeJourneys';
import {
  createInitialPingHistory,
  type PingSample,
} from './sim/pingTelemetry';
import {
  CAMERA_PRESETS,
  NODE_SPECS,
  type CameraPresetId,
  type NodeId,
  type ScenarioId,
} from './sim/networkData';
import type { LogEntry, PacketHeaderDetails } from './sim/networkEngine';
import {
  SCOPE_IDS,
  type NetworkScopeId,
  type ScopeDeviceSpec,
} from './sim/scopeData';
import {
  GlobeScene,
  type GlobeCameraRequest,
  type GlobeCameraTelemetry,
  type GlobeJourneyStepRequest,
} from './three/GlobeScene';
import {
  InternetScene,
  type ArchPovLiveStatus,
  type ArchPovStepRequest,
  type CameraTargetRequest,
  type SharedDayNightRef,
} from './three/InternetScene';
import { NetworkScopeScene } from './three/NetworkScopeScene';
import {
  DEFAULT_DAY_NIGHT_HOUR,
  evaluateDayNightLighting,
  type DayNightPhaseId,
} from './sim/dayNightCycle';

export default function App() {
  const [viewMode, setViewMode] = useState<ViewMode>('globe');
  const [activeScope, setActiveScope] = useState<NetworkScopeId>('pan');
  const [autoTour, setAutoTour] = useState<boolean>(false);
  const [scopeCameraResetNonce, setScopeCameraResetNonce] = useState<number>(0);

  // Google Earth 1:1 Globe Visual Telemetry & Minimalist HUD State
  // All existing simulator features start hidden by default in Globe Mode and expand on click.
  const [featuresExpanded, setFeaturesExpanded] = useState<boolean>(false);
  const [bordersAndLabelsEnabled, setBordersAndLabelsEnabled] = useState<boolean>(true);
  const [dayNightSimActive, setDayNightSimActive] = useState<boolean>(true);
  const [compassResetNonce, setCompassResetNonce] = useState<number>(0);
  const [globeTelemetry, setGlobeTelemetry] = useState<GlobeCameraTelemetry>({
    scaleBarLabel: '1.000 km',
    scaleBarWidthPx: 106,
    altitudeKm: 13252,
    headingDeg: 0,
    lodTier: 'space',
  });

  // Flexible Orbit / Move (Up, Down, Left, Right) Navigation State
  const [navMode, setNavMode] = useState<CameraNavMode>('orbit');
  const moveInputRef = useRef<MoveInputState>(createEmptyMoveInput());
  const nudgeTimerRef = useRef<number | null>(null);

  const [scenario, setScenario] = useState<ScenarioId>('idle');
  const [scenarioNonce, setScenarioNonce] = useState<number>(0);
  const [activeGlobeJourney, setActiveGlobeJourney] =
    useState<GlobeJourneyId | null>('searching');
  const [globeJourneyNonce, setGlobeJourneyNonce] = useState<number>(0);
  const [globeStepRequest, setGlobeStepRequest] =
    useState<GlobeJourneyStepRequest>({ stepIndex: 0, nonce: 0 });
  const [globeCableCutNonce, setGlobeCableCutNonce] = useState<number>(0);

  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [speed, setSpeed] = useState<number>(1.0);
  const [showLabels, setShowLabels] = useState<boolean>(true);
  const [isAudioMuted, setIsAudioMuted] = useState<boolean>(false);
  const [protocolFilter, setProtocolFilter] = useState<ProtocolFilterState>(
    DEFAULT_PROTOCOL_FILTER
  );
  const [showSubseaCables, setShowSubseaCables] = useState<boolean>(true);

  // Dynamic Day/Night Cycle shared ref (stepped smoothly inside active 3D scene loop)
  const dayNightRef = useRef<SharedDayNightRef>({
    timeHours: DEFAULT_DAY_NIGHT_HOUR,
    paused: false,
  });
  const [dayNightPaused, setDayNightPaused] = useState<boolean>(false);
  const [dayNightHud, setDayNightHud] = useState<{
    clockText: string;
    phase: DayNightPhaseId;
    phaseLabel: string;
    isMoonActive: boolean;
  }>(() => {
    const init = evaluateDayNightLighting(DEFAULT_DAY_NIGHT_HOUR);
    return {
      clockText: init.clockText,
      phase: init.phase,
      phaseLabel: init.phaseLabel,
      isMoonActive: init.isMoonActive,
    };
  });

  // Animated Traceroute trigger (shared nonce for Architecture & Globe modes)
  const [tracerouteNonce, setTracerouteNonce] = useState<number>(0);

  // Architecture End-User PoV Camera-Guided Walkthrough state
  const [archPovActive, setArchPovActive] = useState<boolean>(false);
  const [archPovStatus, setArchPovStatus] = useState<ArchPovLiveStatus>({
    active: false,
    stepIndex: 0,
    stepProgress: 0,
  });
  const [archPovStepRequest, setArchPovStepRequest] = useState<ArchPovStepRequest>({
    stepIndex: 0,
    nonce: 0,
  });

  const [selectedNodeId, setSelectedNodeId] = useState<NodeId | null>(null);
  const [selectedHubId, setSelectedHubId] = useState<GlobeHubId | null>(null);
  const [selectedLandmarkId, setSelectedLandmarkId] =
    useState<GlobeLandmarkId | null>(null);
  const [selectedScopeDevice, setSelectedScopeDevice] =
    useState<ScopeDeviceSpec | null>(null);

  // Photorealistic Globe Studio state (Cloud-free satellite default matching Google Earth)
  const [globeLayers, setGlobeLayers] = useState<GlobeLayerVisibility>({
    ...DEFAULT_GLOBE_LAYERS,
    clouds: false,
  });
  const [autoRotate, setAutoRotate] = useState<boolean>(false);
  const [autoRotateSpeed, setAutoRotateSpeed] = useState<number>(0.6);
  // Default sun azimuth (52°E) illuminates Indo-Pacific in natural true-color while casting Japan/Pacific edge into soft dusk terminator with warm #ffaa33 city lights
  const [sunAzimuthDeg, setSunAzimuthDeg] = useState<number>(52);
  const [sunAzimuthManual, setSunAzimuthManual] = useState<boolean>(true);
  const [hideUi, setHideUi] = useState<boolean>(false);

  const [inspectedPacket, setInspectedPacket] =
    useState<PacketHeaderDetails | null>(null);
  const wasPlayingBeforeInspectRef = useRef<boolean>(true);

  const [activeCameraPreset, setActiveCameraPreset] =
    useState<CameraPresetId | null>('overview');
  const [cameraRequest, setCameraRequest] = useState<CameraTargetRequest>({
    position: CAMERA_PRESETS[0].position,
    target: CAMERA_PRESETS[0].target,
    nonce: 0,
  });

  const [activeGlobePreset, setActiveGlobePreset] =
    useState<GlobeCameraPresetId | null>('europe-africa');
  const [globeCameraRequest, setGlobeCameraRequest] =
    useState<GlobeCameraRequest>({
      lat: GLOBE_CAMERA_PRESETS[0].lat,
      lon: GLOBE_CAMERA_PRESETS[0].lon,
      distance: GLOBE_CAMERA_PRESETS[0].distance,
      nonce: 0,
    });

  const [hudState, setHudState] = useState<{
    logs: LogEntry[];
    phaseLabel: string;
    isPrimaryCableCut: boolean;
    activePacketCount: number;
    journeyStatus?: GlobeJourneyLiveStatus | null;
  }>({
    logs: [],
    phaseLabel: 'PAN · 1 – 10 meter',
    isPrimaryCableCut: false,
    activePacketCount: 0,
    journeyStatus: null,
  });

  const [pingHistory, setPingHistory] = useState<PingSample[]>(() =>
    createInitialPingHistory('searching', false, 14)
  );

  const clearMoveInput = useCallback(() => {
    moveInputRef.current.up = false;
    moveInputRef.current.down = false;
    moveInputRef.current.left = false;
    moveInputRef.current.right = false;
  }, []);

  const handleMoveHoldStart = useCallback((dir: MoveDirection) => {
    if (nudgeTimerRef.current !== null) {
      window.clearTimeout(nudgeTimerRef.current);
      nudgeTimerRef.current = null;
    }
    moveInputRef.current[dir] = true;
  }, []);

  const handleMoveHoldEnd = useCallback((dir: MoveDirection) => {
    moveInputRef.current[dir] = false;
  }, []);

  const handleMoveNudge = useCallback((dir: MoveDirection) => {
    moveInputRef.current[dir] = true;
    if (nudgeTimerRef.current !== null) {
      window.clearTimeout(nudgeTimerRef.current);
    }
    nudgeTimerRef.current = window.setTimeout(() => {
      moveInputRef.current[dir] = false;
      nudgeTimerRef.current = null;
    }, 180);
  }, []);

  const handleChangeViewMode = useCallback(
    (nextMode: ViewMode) => {
      clearMoveInput();
      setViewMode(nextMode);
      setSelectedNodeId(null);
      setSelectedHubId(null);
      setSelectedLandmarkId(null);
      setSelectedScopeDevice(null);
      setInspectedPacket(null);
      setAutoTour(false);
      setHideUi(false);
      if (nextMode !== 'architecture') {
        setArchPovActive(false);
      }
      setIsPlaying(true);
      if (nextMode === 'globe' && !activeGlobeJourney) {
        setActiveGlobeJourney('searching');
      }
    },
    [clearMoveInput, activeGlobeJourney]
  );

  const handleSelectScope = useCallback((scope: NetworkScopeId) => {
    setActiveScope(scope);
    setSelectedScopeDevice(null);
    setInspectedPacket(null);
    setScopeCameraResetNonce((n) => n + 1);
    setIsPlaying(true);
  }, []);

  const handleSelectScenario = useCallback((next: ScenarioId) => {
    setActiveGlobeJourney(null);
    setArchPovActive(false);
    setScenario(next);
    setScenarioNonce((n) => n + 1);
    setInspectedPacket(null);
    setIsPlaying(true);
  }, []);

  const handleSelectGlobeJourney = useCallback((journey: GlobeJourneyId) => {
    setActiveGlobeJourney(journey);
    setGlobeJourneyNonce((n) => n + 1);
    setInspectedPacket(null);
    setIsPlaying(true);
  }, []);

  const handleJumpGlobeJourneyStep = useCallback((stepIndex: number) => {
    setGlobeStepRequest({ stepIndex, nonce: Date.now() + Math.random() });
    setInspectedPacket(null);
    setIsPlaying(true);
  }, []);

  const handleToggleGlobeCableCut = useCallback(() => {
    setGlobeCableCutNonce((n) => n + 1);
    setIsPlaying(true);
  }, []);

  const handleToggleDayNightPaused = useCallback(() => {
    setSunAzimuthManual(false);
    setDayNightPaused((prev) => {
      const next = !prev;
      dayNightRef.current.paused = next;
      return next;
    });
  }, []);

  const handleSelectDayNightPreset = useCallback((timeHours: number) => {
    setSunAzimuthManual(false);
    dayNightRef.current.timeHours = timeHours;
    dayNightRef.current.paused = true;
    setDayNightPaused(true);
    const snap = evaluateDayNightLighting(timeHours);
    setDayNightHud({
      clockText: snap.clockText,
      phase: snap.phase,
      phaseLabel: snap.phaseLabel,
      isMoonActive: snap.isMoonActive,
    });
  }, []);

  const handleToggleGlobeLayer = useCallback(
    (layer: keyof GlobeLayerVisibility) => {
      setGlobeLayers((prev) => ({
        ...prev,
        [layer]: !prev[layer],
      }));
    },
    []
  );

  const handleChangeSunAzimuthDeg = useCallback((deg: number) => {
    const normalized = ((deg % 360) + 360) % 360;
    setSunAzimuthManual(true);
    setSunAzimuthDeg(normalized);
    const syncedHour = sunAzimuthDegToDayHour(normalized);
    dayNightRef.current.timeHours = syncedHour;
    dayNightRef.current.paused = true;
    setDayNightPaused(true);
    const snap = evaluateDayNightLighting(syncedHour);
    setDayNightHud({
      clockText: snap.clockText,
      phase: snap.phase,
      phaseLabel: snap.phaseLabel,
      isMoonActive: snap.isMoonActive,
    });
  }, []);

  const handleSelectHub = useCallback((hubId: GlobeHubId | null) => {
    setSelectedHubId(hubId);
    if (hubId) {
      setSelectedLandmarkId(null);
    }
  }, []);

  const handleSelectLandmark = useCallback((landmarkId: GlobeLandmarkId | null) => {
    setSelectedLandmarkId(landmarkId);
    if (landmarkId) {
      const lm = GLOBE_LANDMARKS[landmarkId];
      setSelectedHubId(null);
      setActiveGlobePreset(null);
      setAutoRotate(false);
      setGlobeCameraRequest({
        lat: lm.lat,
        lon: lm.lon,
        distance: lm.focusDistance,
        nonce: Date.now() + Math.random(),
      });
    }
  }, []);

  const handleTriggerTraceroute = useCallback(() => {
    setTracerouteNonce((n) => n + 1);
    setIsPlaying(true);
  }, []);

  const handleToggleArchPov = useCallback(() => {
    setArchPovActive((prev) => {
      const next = !prev;
      if (next) {
        setSelectedNodeId(null);
        setActiveCameraPreset(null);
        setIsPlaying(true);
      }
      return next;
    });
  }, []);

  const handleJumpArchPovStep = useCallback((stepIndex: number) => {
    setArchPovActive(true);
    setSelectedNodeId(null);
    setActiveCameraPreset(null);
    setArchPovStepRequest({ stepIndex, nonce: Date.now() + Math.random() });
    setIsPlaying(true);
  }, []);

  const handleInspectPacket = useCallback(
    (header: PacketHeaderDetails) => {
      wasPlayingBeforeInspectRef.current = isPlaying;
      setIsPlaying(false);
      setSelectedNodeId(null);
      setSelectedHubId(null);
      setSelectedLandmarkId(null);
      setSelectedScopeDevice(null);
      setInspectedPacket(header);
    },
    [isPlaying]
  );

  const handleClosePacketInspector = useCallback(() => {
    setInspectedPacket(null);
    if (wasPlayingBeforeInspectRef.current) {
      setIsPlaying(true);
    }
  }, []);

  const handleSelectCameraPreset = useCallback((presetId: CameraPresetId) => {
    const preset = CAMERA_PRESETS.find((p) => p.id === presetId) ?? CAMERA_PRESETS[0];
    setArchPovActive(false);
    setActiveCameraPreset(preset.id);
    setCameraRequest({
      position: preset.position,
      target: preset.target,
      nonce: Date.now() + Math.random(),
    });
  }, []);

  const handleSelectGlobePreset = useCallback((presetId: GlobeCameraPresetId) => {
    const preset =
      GLOBE_CAMERA_PRESETS.find((p) => p.id === presetId) ?? GLOBE_CAMERA_PRESETS[0];
    setActiveGlobePreset(preset.id);
    setGlobeCameraRequest({
      lat: preset.lat,
      lon: preset.lon,
      distance: preset.distance,
      nonce: Date.now() + Math.random(),
    });
  }, []);

  const handleResetCameraView = useCallback(() => {
    clearMoveInput();
    if (viewMode === 'scopes') {
      setScopeCameraResetNonce((n) => n + 1);
    } else if (viewMode === 'globe') {
      setSelectedLandmarkId(null);
      handleSelectGlobePreset('europe-africa');
    } else {
      handleSelectCameraPreset('overview');
    }
  }, [clearMoveInput, viewMode, handleSelectGlobePreset, handleSelectCameraPreset]);

  const handleFocusNode = useCallback((nodeId: NodeId) => {
    const spec = NODE_SPECS[nodeId];
    setActiveCameraPreset(null);
    setCameraRequest({
      position: spec.focusCamera.position,
      target: spec.focusCamera.target,
      nonce: Date.now() + Math.random(),
    });
  }, []);

  const handleFocusHub = useCallback((hubId: GlobeHubId) => {
    const hub = GLOBE_HUBS[hubId];
    setActiveGlobePreset(null);
    setGlobeCameraRequest({
      lat: hub.lat,
      lon: hub.lon,
      distance: hub.roleKind === 'satellite' ? 22.0 : 18.2,
      nonce: Date.now() + Math.random(),
    });
  }, []);

  const handleHudUpdate = useCallback(
    (payload: {
      logs: LogEntry[];
      phaseLabel: string;
      isPrimaryCableCut: boolean;
      activePacketCount: number;
      journeyStatus?: GlobeJourneyLiveStatus | null;
    }) => {
      setHudState(payload);
    },
    []
  );

  const handleToggleProtocol = useCallback((protocol: TransportProtocol) => {
    setProtocolFilter((prev) => toggleProtocolFilter(prev, protocol));
  }, []);

  const handleToggleAudioMute = useCallback(() => {
    setIsAudioMuted((prev) => {
      const next = !prev;
      ambientAudio.setMuted(next, true);
      return next;
    });
  }, []);

  // Unlock Web Audio cleanly on first user gesture and sync ambient soundscape with active mode/playback
  useEffect(() => {
    const unlockOnce = () => {
      ambientAudio.unlock();
    };
    window.addEventListener('pointerdown', unlockOnce, { passive: true });
    window.addEventListener('keydown', unlockOnce, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
  }, []);

  useEffect(() => {
    ambientAudio.setSceneState(viewMode, isPlaying);
  }, [viewMode, isPlaying]);

  useEffect(() => {
    ambientAudio.setMuted(isAudioMuted);
  }, [isAudioMuted]);

  // Low-frequency HUD clock sync (~2.2Hz) from shared Day/Night ref (zero 60Hz React renders)
  useEffect(() => {
    const timer = window.setInterval(() => {
      const snap = evaluateDayNightLighting(dayNightRef.current.timeHours);
      setDayNightHud((prev) =>
        prev.clockText === snap.clockText && prev.phase === snap.phase
          ? prev
          : {
              clockText: snap.clockText,
              phase: snap.phase,
              phaseLabel: snap.phaseLabel,
              isMoonActive: snap.isMoonActive,
            }
      );
    }, 450);
    return () => window.clearInterval(timer);
  }, []);

  // Keyboard shortcuts + WASD / Arrow Up-Down-Left-Right Move Mode Controls
  useEffect(() => {
    const mapKeyToDir = (key: string): MoveDirection | null => {
      if (key === 'ArrowUp' || key === 'w' || key === 'W') return 'up';
      if (key === 'ArrowDown' || key === 's' || key === 'S') return 'down';
      if (key === 'ArrowLeft' || key === 'a' || key === 'A') return 'left';
      if (key === 'ArrowRight' || key === 'd' || key === 'D') return 'right';
      return null;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }

      if (e.key === 'Escape') {
        if (inspectedPacket) {
          handleClosePacketInspector();
        } else if (hideUi) {
          setHideUi(false);
        } else {
          setSelectedNodeId(null);
          setSelectedHubId(null);
          setSelectedLandmarkId(null);
          setSelectedScopeDevice(null);
        }
        return;
      }
      if (inspectedPacket) return;

      if ((e.key === 'h' || e.key === 'H') && viewMode === 'globe') {
        setHideUi((v) => !v);
        return;
      }

      const moveDir = mapKeyToDir(e.key);
      if (moveDir) {
        e.preventDefault();
        moveInputRef.current[moveDir] = true;
        return;
      }

      if (e.key === 'm' || e.key === 'M') {
        setNavMode((m) => (m === 'orbit' ? 'move' : 'orbit'));
      } else if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.key === 'l' || e.key === 'L') {
        setShowLabels((v) => !v);
      } else if (['1', '2', '3', '4', '5'].includes(e.key)) {
        const idx = Number(e.key) - 1;
        if (viewMode === 'scopes') {
          const nextScope = SCOPE_IDS[idx];
          if (nextScope) {
            setAutoTour(false);
            handleSelectScope(nextScope);
          }
        } else if (viewMode === 'globe' && idx < GLOBE_CAMERA_PRESETS.length) {
          handleSelectGlobePreset(GLOBE_CAMERA_PRESETS[idx].id);
        } else if (viewMode === 'architecture' && idx < CAMERA_PRESETS.length) {
          handleSelectCameraPreset(CAMERA_PRESETS[idx].id);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const moveDir = mapKeyToDir(e.key);
      if (moveDir) {
        moveInputRef.current[moveDir] = false;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearMoveInput);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearMoveInput);
    };
  }, [
    viewMode,
    handleSelectScope,
    handleSelectCameraPreset,
    handleSelectGlobePreset,
    inspectedPacket,
    hideUi,
    handleClosePacketInspector,
    clearMoveInput,
  ]);

  return (
    <main
      className="relative h-dvh w-screen overflow-hidden bg-[#000000]"
      data-view-mode={viewMode}
      data-nav-mode={navMode}
      data-scope={activeScope}
      data-scenario={scenario}
      data-journey={activeGlobeJourney ?? 'none'}
      data-playing={isPlaying ? 'true' : 'false'}
      data-cable-cut={hudState.isPrimaryCableCut ? 'true' : 'false'}
      data-audio-muted={isAudioMuted ? 'true' : 'false'}
      data-day-night-paused={dayNightPaused ? 'true' : 'false'}
      data-day-night-phase={dayNightHud.phase}
      data-arch-pov={archPovActive ? 'true' : 'false'}
      data-hide-ui={hideUi ? 'true' : 'false'}
    >
      {viewMode === 'scopes' ? (
        <NetworkScopeScene
          activeScope={activeScope}
          isPlaying={isPlaying}
          speed={speed}
          autoTour={autoTour}
          showLabels={showLabels}
          protocolFilter={protocolFilter}
          dayNightRef={dayNightRef}
          navMode={navMode}
          moveInputRef={moveInputRef}
          selectedDeviceId={selectedScopeDevice ? selectedScopeDevice.id : null}
          inspectedPacketId={inspectedPacket ? inspectedPacket.packetId : null}
          cameraResetNonce={scopeCameraResetNonce}
          onScopeChange={(next) => {
            setActiveScope(next);
            setSelectedScopeDevice(null);
          }}
          onSelectDevice={setSelectedScopeDevice}
          onInspectPacket={handleInspectPacket}
          onHudUpdate={handleHudUpdate}
        />
      ) : viewMode === 'globe' ? (
        <GlobeScene
          scenario={scenario}
          scenarioNonce={scenarioNonce}
          activeJourney={activeGlobeJourney}
          journeyNonce={globeJourneyNonce}
          journeyStepRequest={globeStepRequest}
          cableCutNonce={globeCableCutNonce}
          isPlaying={isPlaying}
          speed={speed}
          showLabels={showLabels}
          showSubseaCables={showSubseaCables}
          globeLayers={globeLayers}
          autoRotate={autoRotate}
          autoRotateSpeed={autoRotateSpeed}
          sunAzimuthDeg={sunAzimuthDeg}
          sunAzimuthManual={sunAzimuthManual}
          hideUi={hideUi}
          bordersAndLabelsEnabled={bordersAndLabelsEnabled}
          dayNightSimActive={dayNightSimActive}
          networkOverlayOpen={featuresExpanded}
          compassResetNonce={compassResetNonce}
          protocolFilter={protocolFilter}
          dayNightRef={dayNightRef}
          tracerouteNonce={tracerouteNonce}
          navMode={navMode}
          moveInputRef={moveInputRef}
          selectedHubId={selectedHubId}
          selectedLandmarkId={selectedLandmarkId}
          inspectedPacketId={inspectedPacket ? inspectedPacket.packetId : null}
          cameraRequest={globeCameraRequest}
          onSelectHub={handleSelectHub}
          onSelectLandmark={handleSelectLandmark}
          onInspectPacket={handleInspectPacket}
          onHudUpdate={handleHudUpdate}
          onPingHistoryUpdate={setPingHistory}
          onTelemetryUpdate={setGlobeTelemetry}
        />
      ) : (
        <InternetScene
          scenario={scenario}
          scenarioNonce={scenarioNonce}
          isPlaying={isPlaying}
          speed={speed}
          showLabels={showLabels}
          protocolFilter={protocolFilter}
          dayNightRef={dayNightRef}
          tracerouteNonce={tracerouteNonce}
          archPovActive={archPovActive}
          archPovStepRequest={archPovStepRequest}
          navMode={navMode}
          moveInputRef={moveInputRef}
          selectedNodeId={selectedNodeId}
          inspectedPacketId={inspectedPacket ? inspectedPacket.packetId : null}
          cameraRequest={cameraRequest}
          onSelectNode={setSelectedNodeId}
          onInspectPacket={handleInspectPacket}
          onArchPovUpdate={setArchPovStatus}
          onHudUpdate={handleHudUpdate}
        />
      )}

      {viewMode === 'globe' && !featuresExpanded ? (
        <GoogleEarthMinimalHud
          telemetry={globeTelemetry}
          bordersAndLabelsEnabled={bordersAndLabelsEnabled}
          dayNightSimActive={dayNightSimActive}
          onExpandFeatures={() => {
            setFeaturesExpanded(true);
            setHideUi(false);
          }}
          onResetCompassNorth={() => setCompassResetNonce((n) => n + 1)}
          onToggleBordersAndLabels={() => setBordersAndLabelsEnabled((v) => !v)}
          onToggleDayNightSim={() => setDayNightSimActive((v) => !v)}
        />
      ) : (
        <HudOverlay
          viewMode={viewMode}
        activeScope={activeScope}
        autoTour={autoTour}
        scenario={scenario}
        activeGlobeJourney={activeGlobeJourney}
        journeyStatus={hudState.journeyStatus ?? null}
        archPovActive={archPovActive}
        archPovStatus={archPovStatus}
        dayNightPaused={dayNightPaused}
        dayNightClockText={dayNightHud.clockText}
        dayNightPhase={dayNightHud.phase}
        dayNightPhaseLabel={dayNightHud.phaseLabel}
        dayNightIsMoon={dayNightHud.isMoonActive}
        phaseLabel={hudState.phaseLabel}
        isPrimaryCableCut={hudState.isPrimaryCableCut}
        isPlaying={isPlaying}
        speed={speed}
        showLabels={showLabels}
        isAudioMuted={isAudioMuted}
        protocolFilter={protocolFilter}
        showSubseaCables={showSubseaCables}
        globeLayers={globeLayers}
        autoRotate={autoRotate}
        autoRotateSpeed={autoRotateSpeed}
        sunAzimuthDeg={sunAzimuthDeg}
        hideUi={hideUi}
        navMode={navMode}
        activeCameraPreset={activeCameraPreset}
        activeGlobePreset={activeGlobePreset}
        selectedNodeId={selectedNodeId}
        selectedHubId={selectedHubId}
        selectedLandmarkId={selectedLandmarkId}
        selectedScopeDevice={selectedScopeDevice}
        logs={hudState.logs}
        pingHistory={pingHistory}
        globeTelemetry={globeTelemetry}
        bordersAndLabelsEnabled={bordersAndLabelsEnabled}
        onToggleBordersAndLabels={() => setBordersAndLabelsEnabled((v) => !v)}
        onResetCompassNorth={() => setCompassResetNonce((n) => n + 1)}
        onChangeViewMode={handleChangeViewMode}
        onChangeNavMode={setNavMode}
        onMoveHoldStart={handleMoveHoldStart}
        onMoveHoldEnd={handleMoveHoldEnd}
        onMoveNudge={handleMoveNudge}
        onResetCameraView={handleResetCameraView}
        onSelectScope={(s) => {
          setAutoTour(false);
          handleSelectScope(s);
        }}
        onToggleAutoTour={() => {
          setAutoTour((prev) => {
            if (!prev) setIsPlaying(true);
            return !prev;
          });
        }}
        onSelectScenario={handleSelectScenario}
        onSelectGlobeJourney={handleSelectGlobeJourney}
        onJumpGlobeJourneyStep={handleJumpGlobeJourneyStep}
        onToggleGlobeCableCut={handleToggleGlobeCableCut}
        onToggleDayNightPaused={handleToggleDayNightPaused}
        onSelectDayNightPreset={handleSelectDayNightPreset}
        onTriggerTraceroute={handleTriggerTraceroute}
        onToggleArchPov={handleToggleArchPov}
        onJumpArchPovStep={handleJumpArchPovStep}
        onSelectCameraPreset={handleSelectCameraPreset}
        onSelectGlobePreset={handleSelectGlobePreset}
        onTogglePlay={() => setIsPlaying((p) => !p)}
        onChangeSpeed={setSpeed}
        onToggleLabels={() => setShowLabels((v) => !v)}
        onToggleAudioMute={handleToggleAudioMute}
        onToggleProtocol={handleToggleProtocol}
        onToggleSubseaCables={() => setShowSubseaCables((v) => !v)}
        onToggleGlobeLayer={handleToggleGlobeLayer}
        onToggleAutoRotate={() => setAutoRotate((v) => !v)}
        onChangeAutoRotateSpeed={setAutoRotateSpeed}
        onChangeSunAzimuthDeg={handleChangeSunAzimuthDeg}
        onToggleHideUi={() => setHideUi((v) => !v)}
        onSelectLandmark={handleSelectLandmark}
        onCloseLandmark={() => setSelectedLandmarkId(null)}
        onCloseInspector={() => {
          setSelectedNodeId(null);
          setSelectedHubId(null);
          setSelectedLandmarkId(null);
          setSelectedScopeDevice(null);
        }}
          onFocusNode={handleFocusNode}
          onFocusHub={handleFocusHub}
          onCollapseToCleanGlobe={
            viewMode === 'globe' ? () => setFeaturesExpanded(false) : undefined
          }
        />
      )}

      {inspectedPacket && (
        <PacketInspectorModal
          packet={inspectedPacket}
          onClose={handleClosePacketInspector}
        />
      )}
    </main>
  );
}

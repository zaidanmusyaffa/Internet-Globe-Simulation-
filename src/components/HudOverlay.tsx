import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  Crosshair,
  Download,
  Eye,
  EyeOff,
  Filter,
  Globe,
  Layers,
  MapPin,
  Moon,
  Move,
  Orbit,
  Pause,
  Play,
  Radio,
  Route,
  Search,
  Sun,
  Terminal,
  Tv,
  Upload,
  Video,
  Volume2,
  VolumeX,
  Waves,
  X,
} from 'lucide-react';
import type { CameraNavMode, MoveDirection } from '../sim/cameraNavigation';
import {
  formatLatLon,
  GLOBE_CAMERA_PRESETS,
  GLOBE_HUBS,
  type GlobeCameraPresetId,
  type GlobeHubId,
} from '../sim/globeData';
import {
  GLOBE_JOURNEY_IDS,
  GLOBE_JOURNEYS,
  type GlobeJourneyId,
  type GlobeJourneyLiveStatus,
} from '../sim/globeJourneys';
import {
  CAMERA_PRESETS,
  NODE_SPECS,
  type CameraPresetId,
  type NodeId,
  type ScenarioId,
} from '../sim/networkData';
import type { LogEntry, LogLevel } from '../sim/networkEngine';
import {
  NETWORK_SCOPES,
  SCOPE_IDS,
  type NetworkScopeId,
  type ScopeDeviceSpec,
} from '../sim/scopeData';
import type { PingSample } from '../sim/pingTelemetry';
import {
  PROTOCOL_META,
  TRANSPORT_PROTOCOLS,
  type ProtocolFilterState,
  type TransportProtocol,
} from '../sim/protocolFilter';
import {
  DAY_NIGHT_PRESETS,
  type DayNightPhaseId,
} from '../sim/dayNightCycle';
import {
  GLOBE_LANDMARKS,
  type GlobeLandmarkId,
  type GlobeLayerVisibility,
} from '../sim/globeLandmarks';
import { ARCH_POV_STEPS } from '../sim/architecturePov';
import { formatAltitudeKm } from '../sim/googleEarthLod';
import type { GlobeCameraTelemetry } from '../three/GlobeScene';
import type { ArchPovLiveStatus } from '../three/InternetScene';
import { GlobeExplorerPanel } from './GlobeExplorerPanel';
import { GlobeLandmarkCard } from './GlobeLandmarkCard';
import { MoveControlPad } from './MoveControlPad';
import { PingLatencyChart } from './PingLatencyChart';

export type ViewMode = 'scopes' | 'globe' | 'architecture';

export interface HudOverlayProps {
  viewMode: ViewMode;
  activeScope: NetworkScopeId;
  autoTour: boolean;
  scenario: ScenarioId;
  activeGlobeJourney: GlobeJourneyId | null;
  journeyStatus: GlobeJourneyLiveStatus | null;
  archPovActive: boolean;
  archPovStatus: ArchPovLiveStatus;
  dayNightPaused: boolean;
  dayNightClockText: string;
  dayNightPhase: DayNightPhaseId;
  dayNightPhaseLabel: string;
  dayNightIsMoon: boolean;
  phaseLabel: string;
  isPrimaryCableCut: boolean;
  isPlaying: boolean;
  speed: number;
  showLabels: boolean;
  isAudioMuted: boolean;
  protocolFilter: ProtocolFilterState;
  showSubseaCables: boolean;
  globeLayers: GlobeLayerVisibility;
  autoRotate: boolean;
  autoRotateSpeed: number;
  sunAzimuthDeg: number;
  hideUi: boolean;
  navMode: CameraNavMode;
  activeCameraPreset: CameraPresetId | null;
  activeGlobePreset: GlobeCameraPresetId | null;
  selectedNodeId: NodeId | null;
  selectedHubId: GlobeHubId | null;
  selectedLandmarkId: GlobeLandmarkId | null;
  selectedScopeDevice: ScopeDeviceSpec | null;
  logs: LogEntry[];
  pingHistory: PingSample[];
  onChangeViewMode: (mode: ViewMode) => void;
  onChangeNavMode: (mode: CameraNavMode) => void;
  onMoveHoldStart: (dir: MoveDirection) => void;
  onMoveHoldEnd: (dir: MoveDirection) => void;
  onMoveNudge: (dir: MoveDirection) => void;
  onResetCameraView: () => void;
  onSelectScope: (scope: NetworkScopeId) => void;
  onToggleAutoTour: () => void;
  onSelectScenario: (scenario: ScenarioId) => void;
  onSelectGlobeJourney: (journey: GlobeJourneyId) => void;
  onJumpGlobeJourneyStep: (stepIndex: number) => void;
  onToggleGlobeCableCut: () => void;
  onToggleDayNightPaused: () => void;
  onSelectDayNightPreset: (timeHours: number) => void;
  onTriggerTraceroute: () => void;
  onToggleArchPov: () => void;
  onJumpArchPovStep: (stepIndex: number) => void;
  onSelectCameraPreset: (presetId: CameraPresetId) => void;
  onSelectGlobePreset: (presetId: GlobeCameraPresetId) => void;
  onTogglePlay: () => void;
  onChangeSpeed: (speed: number) => void;
  onToggleLabels: () => void;
  onToggleAudioMute: () => void;
  onToggleProtocol: (protocol: TransportProtocol) => void;
  onToggleSubseaCables: () => void;
  onToggleGlobeLayer: (layer: keyof GlobeLayerVisibility) => void;
  onToggleAutoRotate: () => void;
  onChangeAutoRotateSpeed: (speed: number) => void;
  onChangeSunAzimuthDeg: (deg: number) => void;
  onToggleHideUi: () => void;
  onSelectLandmark: (landmarkId: GlobeLandmarkId | null) => void;
  onCloseLandmark: () => void;
  onCloseInspector: () => void;
  onFocusNode: (nodeId: NodeId) => void;
  onFocusHub: (hubId: GlobeHubId) => void;
  globeTelemetry?: GlobeCameraTelemetry;
  bordersAndLabelsEnabled?: boolean;
  onToggleBordersAndLabels?: () => void;
  onResetCompassNorth?: () => void;
  onCollapseToCleanGlobe?: () => void;
}

const LOG_LEVEL_STYLE: Record<LogLevel, string> = {
  dns: 'text-amber-300',
  http: 'text-cyan-300',
  response: 'text-emerald-300',
  alert: 'text-rose-400 font-semibold',
  reroute: 'text-orange-300',
  system: 'text-slate-300',
};

export const HudOverlay: React.FC<HudOverlayProps> = ({
  viewMode,
  activeScope,
  autoTour,
  scenario,
  activeGlobeJourney,
  journeyStatus,
  archPovActive,
  archPovStatus,
  dayNightPaused,
  dayNightClockText,
  dayNightPhase,
  dayNightPhaseLabel,
  dayNightIsMoon,
  phaseLabel,
  isPrimaryCableCut,
  isPlaying,
  speed,
  showLabels,
  isAudioMuted,
  protocolFilter,
  showSubseaCables,
  globeLayers,
  autoRotate,
  autoRotateSpeed,
  sunAzimuthDeg,
  hideUi,
  navMode,
  activeCameraPreset,
  activeGlobePreset,
  selectedNodeId,
  selectedHubId,
  selectedLandmarkId,
  selectedScopeDevice,
  logs,
  pingHistory,
  onChangeViewMode,
  onChangeNavMode,
  onMoveHoldStart,
  onMoveHoldEnd,
  onMoveNudge,
  onResetCameraView,
  onSelectScope,
  onToggleAutoTour,
  onSelectScenario,
  onSelectGlobeJourney,
  onJumpGlobeJourneyStep,
  onToggleGlobeCableCut,
  onToggleDayNightPaused,
  onSelectDayNightPreset,
  onTriggerTraceroute,
  onToggleArchPov,
  onJumpArchPovStep,
  onSelectCameraPreset,
  onSelectGlobePreset,
  onTogglePlay,
  onChangeSpeed,
  onToggleLabels,
  onToggleAudioMute,
  onToggleProtocol,
  onToggleSubseaCables,
  onToggleGlobeLayer,
  onToggleAutoRotate,
  onChangeAutoRotateSpeed,
  onChangeSunAzimuthDeg,
  onToggleHideUi,
  onSelectLandmark,
  onCloseLandmark,
  onCloseInspector,
  onFocusNode,
  onFocusHub,
  globeTelemetry,
  bordersAndLabelsEnabled = true,
  onToggleBordersAndLabels,
  onResetCompassNorth,
  onCollapseToCleanGlobe,
}) => {
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [leftPanelExpanded, setLeftPanelExpanded] = useState(true);
  const [globeStudioCollapsed, setGlobeStudioCollapsed] = useState(false);
  const [pingCollapsed, setPingCollapsed] = useState(true);
  const [dayNightMenuOpen, setDayNightMenuOpen] = useState(false);
  const [leftPanelTab, setLeftPanelTab] = useState<'edu' | 'journey' | 'pov' | 'log'>('edu');
  const [mobileSheet, setMobileSheet] = useState<'none' | 'edu' | 'journey' | 'pov' | 'ping' | 'studio' | 'log'>('none');
  const logEndRef = useRef<HTMLDivElement | null>(null);
  const latestPingMs =
    pingHistory.length > 0 ? pingHistory[pingHistory.length - 1].pingMs : 0;

  useEffect(() => {
    if (logEndRef.current && (leftPanelExpanded || mobileSheet === 'log')) {
      logEndRef.current.scrollIntoView({ behavior: 'auto', block: 'end' });
    }
  }, [logs, leftPanelExpanded, mobileSheet]);

  // Keep desktop left panel tab relevant when switching modes
  useEffect(() => {
    if (viewMode === 'scopes') {
      setLeftPanelTab('edu');
    } else if (viewMode === 'globe') {
      setLeftPanelTab('journey');
    } else {
      setLeftPanelTab('pov');
    }
    setMobileSheet('none');
  }, [viewMode]);

  const selectedNode =
    viewMode === 'architecture' && selectedNodeId ? NODE_SPECS[selectedNodeId] : null;
  const selectedHub =
    viewMode === 'globe' && selectedHubId ? GLOBE_HUBS[selectedHubId] : null;
  const selectedLandmark =
    viewMode === 'globe' && selectedLandmarkId
      ? GLOBE_LANDMARKS[selectedLandmarkId]
      : null;
  const selectedDevice = viewMode === 'scopes' ? selectedScopeDevice : null;

  const activeScopeSpec = NETWORK_SCOPES[activeScope];
  const activeScopeIdx = SCOPE_IDS.indexOf(activeScope);

  const renderEduBody = () => (
    <div className="space-y-3 text-xs">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-mono text-[11px] font-semibold" style={{ color: activeScopeSpec.accentHex }}>
            {activeScopeSpec.code} · {activeScopeSpec.rangeLabel}
          </p>
          <h3 className="mt-0.5 font-display text-sm font-bold text-slate-50 leading-snug">
            {activeScopeSpec.title}
          </h3>
        </div>
        <span className="shrink-0 font-mono text-[11px] text-slate-400 tabular-nums">
          {activeScopeIdx + 1} / {SCOPE_IDS.length}
        </span>
      </div>

      {/* 5-step interactive scale progression bar */}
      <div className="grid grid-cols-5 gap-1" role="group" aria-label="Perbandingan Skala PAN hingga WAN">
        {SCOPE_IDS.map((id, idx) => {
          const s = NETWORK_SCOPES[id];
          const isCurrent = id === activeScope;
          const isReached = idx <= activeScopeIdx;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectScope(id)}
              aria-pressed={isCurrent}
              className="group flex flex-col items-center gap-1 rounded py-1 text-center focus-visible:outline-2 focus-visible:outline-cyan-400"
            >
              <span
                className="h-1.5 w-full rounded-full transition-colors"
                style={{
                  backgroundColor: isReached ? s.accentHex : 'rgba(51,65,85,0.8)',
                  opacity: isCurrent ? 1 : isReached ? 0.55 : 0.4,
                }}
              />
              <span
                className={`font-mono text-[10px] font-semibold ${
                  isCurrent ? 'text-white' : 'text-slate-400 group-hover:text-slate-200'
                }`}
              >
                {s.code}
              </span>
            </button>
          );
        })}
      </div>

      <p className="text-slate-300 leading-relaxed">{activeScopeSpec.summary}</p>

      <div className="grid grid-cols-2 gap-2.5 border-t border-slate-800/90 pt-2.5">
        <div>
          <span className="block text-[11px] text-slate-400">Estimasi Latensi</span>
          <span className="mt-0.5 block font-mono text-[11px] font-semibold text-slate-100 tabular-nums">
            {activeScopeSpec.typicalLatency}
          </span>
        </div>
        <div>
          <span className="block text-[11px] text-slate-400">Kecepatan Tipikal</span>
          <span className="mt-0.5 block font-mono text-[11px] font-semibold text-slate-100">
            {activeScopeSpec.bandwidth.split('(')[0].trim()}
          </span>
        </div>
      </div>

      <div className="border-t border-slate-800/90 pt-2.5">
        <span className="block text-[11px] text-slate-400">Teknologi Utama</span>
        <p className="mt-0.5 font-mono text-[11px] text-cyan-300 leading-relaxed">
          {activeScopeSpec.technologies.join('  ·  ')}
        </p>
      </div>

      <div className="border-t border-slate-800/90 pt-2.5">
        <span className="block text-[11px] text-slate-400">Contoh Penerapan Nyata</span>
        <p className="mt-0.5 text-slate-200 leading-relaxed">
          {activeScopeSpec.realWorldExample}
        </p>
      </div>

      {activeScope === 'wan' && (
        <div className="pt-1">
          <button
            type="button"
            onClick={() => onChangeViewMode('globe')}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-cyan-500/60 bg-cyan-500/15 px-3 py-2 text-xs font-semibold text-cyan-100 transition-colors hover:bg-cyan-500/25 focus-visible:outline-2 focus-visible:outline-cyan-400"
          >
            <Globe className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Buka Simulasi Globe Dunia Penuh</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );

  const renderJourneyIcon = (id: GlobeJourneyId) => {
    switch (id) {
      case 'searching':
        return <Search className="h-3.5 w-3.5" aria-hidden="true" />;
      case 'browsing':
        return <Globe className="h-3.5 w-3.5" aria-hidden="true" />;
      case 'streaming':
        return <Tv className="h-3.5 w-3.5" aria-hidden="true" />;
      case 'download':
        return <Download className="h-3.5 w-3.5" aria-hidden="true" />;
      case 'upload':
        return <Upload className="h-3.5 w-3.5" aria-hidden="true" />;
    }
  };

  const renderJourneyBody = () => {
    const activeId = journeyStatus?.journeyId ?? activeGlobeJourney ?? 'searching';
    const spec = GLOBE_JOURNEYS[activeId];
    const activeIdx = journeyStatus ? journeyStatus.activeStepIndex : 0;
    const progressPct = Math.round((journeyStatus?.stepProgress ?? 0) * 100);
    const totalLatency = journeyStatus?.liveTotalLatencyMs ?? spec.steps[0].baseLatencyMs;
    const isFailover = journeyStatus?.isFailoverActive ?? isPrimaryCableCut;
    const routeLabel = journeyStatus?.activeRouteLabel ?? 'Jakarta → Singapura → Tokyo';

    return (
      <div className="space-y-2.5 text-xs">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold">
              <span style={{ color: spec.accentHex }}>{spec.shortLabel.toUpperCase()}</span>
              <span className="text-slate-600">·</span>
              <span className={isFailover ? 'text-rose-400' : 'text-emerald-300'}>
                {isFailover ? 'Failover LEO / Eurasia' : 'Normal Fiber'}
              </span>
            </div>
            <h3 className="mt-0.5 font-display text-sm font-bold text-slate-50 leading-snug">
              {spec.title}
            </h3>
          </div>
          <div className="shrink-0 text-right">
            <span className="block font-mono text-[11px] font-bold text-cyan-300 tabular-nums">
              {totalLatency} ms
            </span>
            <span className="block text-[10px] text-slate-400">RTT Aktif</span>
          </div>
        </div>

        <div className="rounded-lg border border-slate-800/90 bg-slate-950/75 px-2.5 py-2">
          <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
            <span className="truncate font-mono text-slate-300">{spec.targetExample}</span>
            <span className="shrink-0 font-mono text-cyan-300">
              Tahap {activeIdx + 1}/5
            </span>
          </div>
          <p className="mt-1 font-mono text-[10px] text-cyan-200/90 truncate" title={routeLabel}>
            Rute Real-Time: {routeLabel}
          </p>
        </div>

        {/* Sequential 5-Step Real-Time Breakdown */}
        <ol className="terminal-scroll max-h-[260px] space-y-1.5 overflow-y-auto pr-0.5">
          {spec.steps.map((step, idx) => {
            const isActive = journeyStatus !== null && idx === activeIdx;
            const isDone = journeyStatus !== null && idx < activeIdx;
            const stepRtt = step.baseLatencyMs + (isFailover ? step.failoverExtraLatencyMs : 0);

            return (
              <li key={step.id}>
                <button
                  type="button"
                  data-testid={`journey-step-${idx}`}
                  onClick={() => onJumpGlobeJourneyStep(idx)}
                  aria-current={isActive ? 'step' : undefined}
                  className={`w-full rounded-lg border px-2.5 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                    isActive
                      ? 'border-cyan-400/75 bg-cyan-950/45 text-white shadow'
                      : isDone
                      ? 'border-emerald-500/35 bg-emerald-950/20 text-slate-200 hover:border-emerald-400/60'
                      : 'border-slate-800/90 bg-slate-900/55 text-slate-400 hover:border-slate-600 hover:text-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-bold ${
                          isDone
                            ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/50'
                            : isActive
                            ? 'bg-cyan-400 text-slate-950'
                            : 'bg-slate-800 text-slate-400 border border-slate-700'
                        }`}
                      >
                        {isDone ? <Check className="h-3 w-3" /> : `0${step.stepNumber}`}
                      </span>
                      <span className="truncate text-xs font-semibold leading-tight">
                        {step.title}
                      </span>
                    </div>
                    <span className="shrink-0 font-mono text-[10px] tabular-nums text-slate-400">
                      +{stepRtt}ms
                    </span>
                  </div>

                  {isActive && (
                    <div className="mt-2 space-y-1.5 pl-7">
                      <p className="text-[11px] leading-relaxed text-slate-200">
                        {step.actionSummary}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[10px] text-cyan-300">
                        <span>{step.protocol}</span>
                        <span className="text-slate-600">·</span>
                        <span className="text-slate-300">{step.osiLayer}</span>
                      </div>
                      <div className="font-mono text-[10px] text-amber-200/90 truncate">
                        {step.payloadInfo}
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className="h-full rounded-full transition-all duration-150"
                          style={{
                            width: `${Math.max(8, progressPct)}%`,
                            backgroundColor: isFailover ? '#fb923c' : spec.accentHex,
                          }}
                        />
                      </div>
                    </div>
                  )}
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    );
  };

  const renderArchPovBody = () => {
    const activeIdx = archPovStatus.stepIndex;
    const progressPct = Math.round(archPovStatus.stepProgress * 100);

    return (
      <div className="space-y-2.5 text-xs">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold">
              <span className="text-cyan-300">END-USER PoV</span>
              <span className="text-slate-600">·</span>
              <span className={archPovActive ? 'text-emerald-300' : 'text-slate-400'}>
                {archPovActive ? 'Kamera Auto-Fokus' : 'Mode Manual'}
              </span>
            </div>
            <h3 className="mt-0.5 font-display text-sm font-bold text-slate-50 leading-snug">
              Mekanisme Cara Kerja Internet (9 Tahap)
            </h3>
          </div>
          <button
            type="button"
            onClick={onToggleArchPov}
            aria-pressed={archPovActive}
            className={`shrink-0 inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-cyan-400 ${
              archPovActive
                ? 'border-emerald-400/80 bg-emerald-500/20 text-emerald-100'
                : 'border-cyan-500/60 bg-cyan-500/15 text-cyan-100 hover:bg-cyan-500/25'
            }`}
          >
            <Video className="h-3 w-3" aria-hidden="true" />
            <span>{archPovActive ? 'Hentikan' : 'Mulai PoV'}</span>
          </button>
        </div>

        <ol className="terminal-scroll max-h-[250px] space-y-1.5 overflow-y-auto pr-0.5">
          {ARCH_POV_STEPS.map((step, idx) => {
            const isActive = archPovActive && idx === activeIdx;
            const isDone = archPovActive && idx < activeIdx;

            return (
              <li key={step.code}>
                <button
                  type="button"
                  data-testid={`arch-pov-step-${idx}`}
                  onClick={() => onJumpArchPovStep(idx)}
                  aria-current={isActive ? 'step' : undefined}
                  className={`w-full rounded-lg border px-2.5 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                    isActive
                      ? 'border-cyan-400/80 bg-cyan-950/50 text-white shadow'
                      : isDone
                      ? 'border-emerald-500/35 bg-emerald-950/20 text-slate-200 hover:border-emerald-400/60'
                      : 'border-slate-800/90 bg-slate-900/55 text-slate-300 hover:border-slate-600 hover:text-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-bold ${
                          isDone
                            ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/50'
                            : isActive
                            ? 'bg-cyan-400 text-slate-950'
                            : 'bg-slate-800 text-slate-400 border border-slate-700'
                        }`}
                      >
                        {isDone ? <Check className="h-3 w-3" /> : step.code}
                      </span>
                      <span className="truncate text-xs font-semibold leading-tight">
                        {step.componentLabel}
                      </span>
                    </div>
                    <span className="shrink-0 font-mono text-[10px] text-slate-400">
                      {step.osiLayer.split('·')[0].trim()}
                    </span>
                  </div>

                  {isActive && (
                    <div className="mt-2 space-y-1.5 pl-7">
                      <p className="text-[11px] font-medium text-cyan-200">{step.title}</p>
                      <p className="text-[11px] leading-relaxed text-slate-200">
                        {step.description}
                      </p>
                      <div className="font-mono text-[10px] text-amber-200/90">
                        {step.protocol} · {step.osiLayer}
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className="h-full rounded-full bg-cyan-400 transition-all duration-150"
                          style={{ width: `${Math.max(10, progressPct)}%` }}
                        />
                      </div>
                    </div>
                  )}
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    );
  };

  const renderLogList = () => (
    <div className="terminal-scroll max-h-40 overflow-y-auto px-3 py-2 font-mono text-[11px] leading-relaxed space-y-1">
      {logs.map((entry) => (
        <div key={entry.id} className="flex items-start gap-2">
          <span className="shrink-0 text-slate-500 tabular-nums">[{entry.timestamp}]</span>
          <span className={LOG_LEVEL_STYLE[entry.level]}>{entry.message}</span>
        </div>
      ))}
      <div ref={logEndRef} />
    </div>
  );

  if (hideUi && viewMode === 'globe') {
    return (
      <div className="pointer-events-none fixed inset-0 z-30">
        <button
          type="button"
          data-testid="show-ui-btn"
          onClick={onToggleHideUi}
          title="Show UI controls (Shortcut: H or Esc)"
          className="pointer-events-auto fixed top-4 right-4 z-50 inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#060b16]/88 px-3 py-1.5 text-xs font-semibold text-slate-100 shadow-[0_14px_34px_rgba(0,0,0,0.65)] transition-colors hover:border-sky-400/70 hover:text-white focus-visible:outline-2 focus-visible:outline-sky-400"
        >
          <Eye className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
          <span>Show UI</span>
        </button>

        {globeTelemetry && (
          <div
            data-testid="globe-scale-bar"
            className="pointer-events-auto fixed bottom-4 left-4 flex flex-col gap-1 rounded-lg border border-white/10 bg-[#050a14]/78 px-2.5 py-1.5 shadow-lg"
          >
            <div className="flex items-center justify-between gap-3 text-[10px] font-mono tabular-nums text-white/90">
              <span data-testid="globe-scale-label" className="font-semibold tracking-tight">
                {globeTelemetry.scaleBarLabel}
              </span>
              <span data-testid="globe-altitude-label" className="text-slate-400">
                Alt {formatAltitudeKm(globeTelemetry.altitudeKm)}
              </span>
            </div>
            <div className="flex items-end">
              <div
                style={{ width: `${globeTelemetry.scaleBarWidthPx}px` }}
                className="relative h-2 border-b-[1.5px] border-l-[1.5px] border-r-[1.5px] border-white/85"
                aria-hidden="true"
              />
            </div>
          </div>
        )}

        {onResetCompassNorth && globeTelemetry && (
          <button
            type="button"
            data-testid="globe-compass-reset"
            onClick={onResetCompassNorth}
            aria-label="Reset orientasi kompas ke Utara"
            title="Reset Utara (North-Up)"
            className="pointer-events-auto fixed bottom-4 right-4 flex h-9 w-9 items-center justify-center rounded-full border border-white/18 bg-[#050a14]/88 shadow-lg transition-colors hover:border-sky-400/80"
          >
            <span className="absolute top-0.5 text-[7px] font-bold text-rose-400 select-none">
              N
            </span>
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5 transition-transform duration-150"
              style={{ transform: `rotate(${-globeTelemetry.headingDeg}deg)` }}
              aria-hidden="true"
            >
              <polygon points="12,4 14.5,12 12,11 9.5,12" fill="#f43f5e" />
              <polygon points="12,20 14.5,12 12,13 9.5,12" fill="#e2e8f0" />
              <circle cx="12" cy="12" r="1.4" fill="#0f172a" stroke="#ffffff" strokeWidth="0.9" />
            </svg>
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-2.5 sm:p-4 lg:p-5">
      {/* TOP BAR: Responsive Mobile / Tablet / Desktop Header */}
      <header className="flex flex-col gap-2 lg:flex-row lg:items-start lg:justify-between">
        <div className="pointer-events-auto flex items-center justify-between gap-2 rounded-lg border border-slate-800/90 bg-[#070d1a]/92 px-3 py-2 sm:px-4 sm:py-2.5 shadow-xl min-w-0">
          <div className="min-w-0">
            <h1 className="font-display text-sm sm:text-base lg:text-lg font-bold tracking-tight text-slate-50 leading-tight truncate">
              Global Internet Architecture Simulator
            </h1>
            <div
              className="mt-0.5 flex items-center gap-x-2 text-[11px] sm:text-xs text-slate-400"
              data-testid="active-phase-status"
            >
              <span
                className={`truncate max-w-[220px] sm:max-w-[320px] ${
                  isPrimaryCableCut ? 'text-rose-400 font-medium' : 'text-cyan-300 font-medium'
                }`}
              >
                {phaseLabel}
              </span>
              <span aria-hidden="true" className="hidden sm:inline text-slate-600 shrink-0">
                ·
              </span>
              <span className="hidden md:inline text-slate-400 whitespace-nowrap shrink-0">
                Klik objek atau paket 3D untuk inspeksi
              </span>
            </div>
          </div>
        </div>

        {/* Right Top Cluster: 3-Mode Switcher + Orbit/Move + Day/Night + Audio */}
        <div className="pointer-events-auto flex flex-wrap sm:flex-nowrap items-center justify-between lg:justify-end gap-1.5 sm:gap-2 min-w-0">
          <div
            role="group"
            aria-label="Mode Visualisasi 3D"
            data-testid="view-mode-toggle"
            className="flex w-full sm:w-auto items-center justify-between sm:justify-start gap-0.5 sm:gap-1 rounded-lg border border-slate-800/90 bg-[#070d1a]/92 p-1 shadow-lg"
          >
            <button
              type="button"
              onClick={() => onChangeViewMode('scopes')}
              aria-pressed={viewMode === 'scopes'}
              className={`inline-flex flex-1 sm:flex-initial justify-center min-h-[34px] items-center gap-1 sm:gap-1.5 rounded-md px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                viewMode === 'scopes'
                  ? 'bg-cyan-500/20 text-cyan-100 border border-cyan-400/70'
                  : 'border border-transparent text-slate-400 hover:text-slate-100'
              }`}
            >
              <Radio className="h-3.5 w-3.5" aria-hidden="true" />
              <span>PAN–WAN</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeViewMode('globe')}
              aria-pressed={viewMode === 'globe'}
              className={`inline-flex flex-1 sm:flex-initial justify-center min-h-[34px] items-center gap-1 sm:gap-1.5 rounded-md px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                viewMode === 'globe'
                  ? 'bg-cyan-500/20 text-cyan-100 border border-cyan-400/70'
                  : 'border border-transparent text-slate-400 hover:text-slate-100'
              }`}
            >
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="sm:hidden">Globe</span>
              <span className="hidden sm:inline">Globe Dunia</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeViewMode('architecture')}
              aria-pressed={viewMode === 'architecture'}
              className={`inline-flex flex-1 sm:flex-initial justify-center min-h-[34px] items-center gap-1 sm:gap-1.5 rounded-md px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                viewMode === 'architecture'
                  ? 'bg-cyan-500/20 text-cyan-100 border border-cyan-400/70'
                  : 'border border-transparent text-slate-400 hover:text-slate-100'
              }`}
            >
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Arsitektur</span>
            </button>
          </div>

          {/* Orbit vs Move (Geser Atas/Bawah/Kiri/Kanan) Navigation Mode Toggle */}
          <div
            role="group"
            aria-label="Mode Navigasi Kamera"
            data-testid="nav-mode-toggle"
            className="flex items-center gap-0.5 rounded-lg border border-slate-800/90 bg-[#070d1a]/92 p-1 shadow-lg shrink-0"
          >
            <button
              type="button"
              onClick={() => onChangeNavMode('orbit')}
              aria-pressed={navMode === 'orbit'}
              title="Mode Putar (Orbit)"
              className={`inline-flex min-h-[34px] items-center gap-1 rounded-md px-1.5 sm:px-2 py-1 text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                navMode === 'orbit'
                  ? 'border border-slate-600 bg-slate-800 text-white'
                  : 'border border-transparent text-slate-400 hover:text-slate-100'
              }`}
            >
              <Orbit className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Orbit</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeNavMode('move')}
              aria-pressed={navMode === 'move'}
              data-testid="nav-mode-move-btn"
              title="Mode Geser (Atas, Bawah, Kiri, Kanan)"
              className={`inline-flex min-h-[34px] items-center gap-1 rounded-md px-1.5 sm:px-2 py-1 text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                navMode === 'move'
                  ? 'border border-cyan-400/80 bg-cyan-500/20 text-cyan-100'
                  : 'border border-transparent text-slate-400 hover:text-slate-100'
              }`}
            >
              <Move className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Move</span>
            </button>
          </div>

          {/* Dynamic Day/Night Cycle Control (Clock + Pause Toggle + Time-of-Day Presets Popover) */}
          <div className="relative shrink-0">
            <div className="flex items-center gap-0.5 rounded-lg border border-slate-800/90 bg-[#070d1a]/92 p-1 shadow-lg">
              <button
                type="button"
                data-testid="day-night-pause-toggle"
                onClick={onToggleDayNightPaused}
                aria-pressed={dayNightPaused}
                aria-label={dayNightPaused ? 'Lanjutkan siklus siang malam' : 'Jeda siklus siang malam'}
                title={`Siklus ${dayNightPhaseLabel} (${dayNightClockText}) — Klik untuk ${dayNightPaused ? 'melanjutkan' : 'menjeda'}`}
                className={`inline-flex min-h-[34px] items-center gap-1 rounded-md border px-1.5 sm:px-2 py-1 text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                  dayNightPaused
                    ? 'border-amber-400/75 bg-amber-500/20 text-amber-100'
                    : 'border-transparent text-slate-200 hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                {dayNightIsMoon ? (
                  <Moon className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
                ) : (
                  <Sun className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                )}
                <span className="hidden sm:inline font-mono tabular-nums text-[11px]">
                  {dayNightClockText}
                </span>
                {dayNightPaused ? (
                  <Play className="h-3 w-3 text-amber-200" aria-hidden="true" />
                ) : (
                  <Pause className="h-3 w-3 text-slate-400 hidden md:inline" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                data-testid="day-night-presets-btn"
                onClick={() => setDayNightMenuOpen((v) => !v)}
                aria-expanded={dayNightMenuOpen}
                aria-label="Pilih waktu siang atau malam"
                title="Pilih waktu Fajar, Siang, Senja, atau Malam"
                className="inline-flex min-h-[34px] items-center justify-center rounded-md px-1 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline-2 focus-visible:outline-cyan-400"
              >
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {dayNightMenuOpen && (
              <div
                data-testid="day-night-popover"
                className="absolute right-0 mt-1.5 w-52 rounded-xl border border-slate-700/90 bg-[#060c19]/96 p-2.5 shadow-2xl z-50"
              >
                <div className="flex items-center justify-between border-b border-slate-800 pb-2 text-[11px]">
                  <span className="font-semibold text-slate-100">
                    Siklus {dayNightPhaseLabel}
                  </span>
                  <span className="font-mono text-cyan-300 tabular-nums">
                    {dayNightClockText}
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-1.5">
                  {DAY_NIGHT_PRESETS.map((preset) => {
                    const isActive = dayNightPhase === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        data-testid={`day-night-preset-${preset.id}`}
                        onClick={() => {
                          onSelectDayNightPreset(preset.timeHours);
                          setDayNightMenuOpen(false);
                        }}
                        className={`rounded-md border px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                          isActive
                            ? 'border-cyan-400/80 bg-cyan-500/20 text-cyan-100'
                            : 'border-slate-700/80 bg-slate-900/80 text-slate-300 hover:border-slate-500 hover:text-white'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onToggleDayNightPaused();
                    setDayNightMenuOpen(false);
                  }}
                  className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 py-1.5 text-[11px] font-medium text-slate-200 hover:border-cyan-400/70 hover:text-white"
                >
                  {dayNightPaused ? (
                    <>
                      <Play className="h-3 w-3 text-emerald-300" />
                      <span>Lanjutkan Siklus</span>
                    </>
                  ) : (
                    <>
                      <Pause className="h-3 w-3 text-amber-300" />
                      <span>Jeda Siklus Cahaya</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>

          {/* Global Ambient Audio Mute Toggle */}
          <button
            type="button"
            data-testid="audio-mute-toggle"
            onClick={onToggleAudioMute}
            aria-pressed={isAudioMuted}
            aria-label={isAudioMuted ? 'Aktifkan efek audio simulasi' : 'Bisukan efek audio simulasi'}
            title={isAudioMuted ? 'Audio Dibisukan (Klik untuk Aktifkan)' : 'Audio Ambient Aktif (Klik untuk Bisukan)'}
            className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border px-1.5 sm:px-2.5 py-1 text-[11px] sm:text-xs font-semibold shadow-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-cyan-400 ${
              isAudioMuted
                ? 'border-slate-700/90 bg-[#070d1a]/92 text-slate-400 hover:border-slate-500 hover:text-slate-200'
                : 'border-cyan-500/60 bg-[#070d1a]/92 text-cyan-200 hover:border-cyan-400 hover:text-white'
            }`}
          >
            {isAudioMuted ? (
              <VolumeX className="h-4 w-4 text-slate-400" aria-hidden="true" />
            ) : (
              <Volume2 className="h-4 w-4 text-cyan-300" aria-hidden="true" />
            )}
            <span className="hidden xl:inline">{isAudioMuted ? 'Bisu' : 'Audio'}</span>
          </button>

          {/* Return to Clean 95% Google Earth View / Hide UI (Globe Mode) */}
          {viewMode === 'globe' && (
            <button
              type="button"
              data-testid={onCollapseToCleanGlobe ? 'globe-clean-mode-btn' : 'hide-ui-toggle'}
              onClick={onCollapseToCleanGlobe ?? onToggleHideUi}
              title="Sembunyikan semua panel fitur untuk kembali ke tampilan bersih Google Earth"
              aria-label="Sembunyikan Fitur"
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#060b16]/90 px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs font-semibold text-slate-200 shadow-lg transition-colors hover:border-sky-400/70 hover:text-white whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              <EyeOff className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
              <span className="hidden sm:inline">Tutup Fitur</span>
            </button>
          )}
        </div>
      </header>

      {/* GOOGLE EARTH SCALE BAR (km) & NORTH COMPASS RESET (Globe Mode, Unobtrusive Top-Left Below Title) */}
      {viewMode === 'globe' && globeTelemetry && (
        <div className="pointer-events-auto hidden lg:flex items-center gap-2 fixed top-[84px] left-5 z-25">
          <div
            data-testid="globe-scale-bar"
            className="flex flex-col gap-1 rounded-lg border border-white/12 bg-[#050a14]/84 px-2.5 py-1.5 shadow-lg"
          >
            <div className="flex items-center justify-between gap-3 text-[10px] font-mono tabular-nums text-white/90">
              <span data-testid="globe-scale-label" className="font-semibold tracking-tight">
                {globeTelemetry.scaleBarLabel}
              </span>
              <span data-testid="globe-altitude-label" className="text-slate-400">
                Alt {formatAltitudeKm(globeTelemetry.altitudeKm)}
              </span>
            </div>
            <div className="flex items-end">
              <div
                style={{ width: `${globeTelemetry.scaleBarWidthPx}px` }}
                className="relative h-1.5 border-b-[1.5px] border-l-[1.5px] border-r-[1.5px] border-white/85 transition-[width] duration-150"
                aria-hidden="true"
              >
                <span className="absolute bottom-0 left-1/2 h-1 w-px -translate-x-1/2 bg-white/55" />
              </div>
            </div>
          </div>

          {onResetCompassNorth && (
            <button
              type="button"
              data-testid="globe-compass-reset"
              onClick={onResetCompassNorth}
              aria-label="Reset orientasi kompas ke Utara"
              title="Reset Utara (North-Up)"
              className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/18 bg-[#050a14]/88 shadow-lg transition-colors hover:border-sky-400/80 focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              <span
                className="absolute top-0.5 text-[7px] font-bold tracking-tighter text-rose-400 select-none"
                aria-hidden="true"
              >
                N
              </span>
              <svg
                viewBox="0 0 24 24"
                className="h-5 w-5 transition-transform duration-150"
                style={{ transform: `rotate(${-globeTelemetry.headingDeg}deg)` }}
                aria-hidden="true"
              >
                <polygon points="12,4 14.5,12 12,11 9.5,12" fill="#f43f5e" />
                <polygon points="12,20 14.5,12 12,13 9.5,12" fill="#e2e8f0" />
                <circle cx="12" cy="12" r="1.4" fill="#0f172a" stroke="#ffffff" strokeWidth="0.9" />
              </svg>
            </button>
          )}
        </div>
      )}

      {/* GLOBE STUDIO + REAL-TIME PING LATENCY STACK (Globe Mode — Desktop Top-Right Flank, yields if inspector or landmark card opens) */}
      {viewMode === 'globe' && !selectedHub && !selectedLandmark && (
        <div className="pointer-events-auto hidden lg:flex flex-col gap-2 fixed top-[76px] right-5 z-25 w-[308px] max-h-[calc(100vh-192px)] overflow-y-auto terminal-scroll pr-0.5">
          <GlobeExplorerPanel
            collapsed={globeStudioCollapsed}
            onToggleCollapse={() => setGlobeStudioCollapsed((v) => !v)}
            autoRotate={autoRotate}
            onToggleAutoRotate={onToggleAutoRotate}
            autoRotateSpeed={autoRotateSpeed}
            onChangeAutoRotateSpeed={onChangeAutoRotateSpeed}
            sunAzimuthDeg={sunAzimuthDeg}
            onChangeSunAzimuthDeg={onChangeSunAzimuthDeg}
            layers={globeLayers}
            onToggleLayer={onToggleGlobeLayer}
            activePreset={activeGlobePreset}
            onSelectPreset={onSelectGlobePreset}
            selectedLandmarkId={selectedLandmarkId}
            onSelectLandmark={(id) => onSelectLandmark(id)}
            bordersAndLabelsEnabled={bordersAndLabelsEnabled}
            onToggleBordersAndLabels={onToggleBordersAndLabels}
            onHideUi={onToggleHideUi}
          />
          <PingLatencyChart
            history={pingHistory}
            isPrimaryCableCut={isPrimaryCableCut}
            collapsed={pingCollapsed}
            onToggleCollapse={() => setPingCollapsed((v) => !v)}
          />
        </div>
      )}

      {/* LANDMARK HOTSPOT INFO CARD (Globe Mode) */}
      {selectedLandmark && (
        <GlobeLandmarkCard
          landmark={selectedLandmark}
          onClose={onCloseLandmark}
          onReturnReferenceView={() => {
            onCloseLandmark();
            onSelectGlobePreset('europe-africa');
          }}
        />
      )}

      {/* FLOATING DIRECTIONAL MOVE PAD (When Move Mode is Active) */}
      {navMode === 'move' && (
        <div className="fixed right-3 sm:right-5 bottom-[218px] sm:bottom-36 lg:bottom-36 z-30">
          <MoveControlPad
            onHoldStart={onMoveHoldStart}
            onHoldEnd={onMoveHoldEnd}
            onNudge={onMoveNudge}
            onResetView={onResetCameraView}
          />
        </div>
      )}

      {/* INSPECTOR PANEL: Responsive (Bottom Sheet on Mobile, Floating Right Card on Tablet/Desktop) */}
      {(selectedDevice || selectedHub || selectedNode) && (
        <aside
          aria-label="Detail Komponen Terpilih"
          data-testid="node-inspector-panel"
          className="pointer-events-auto fixed inset-x-3 bottom-3 md:inset-x-auto md:bottom-auto md:top-20 md:right-5 z-40 md:w-full md:max-w-sm max-h-[60vh] md:max-h-[calc(100vh-12rem)] overflow-y-auto terminal-scroll rounded-xl border border-slate-700/85 bg-[#070d1a]/96 p-4 sm:p-5 shadow-2xl"
        >
          {selectedDevice && (
            <>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-400 flex items-center gap-1.5">
                    <span
                      className="inline-block h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: selectedDevice.accentHex }}
                      aria-hidden="true"
                    />
                    <span className="truncate">
                      {activeScopeSpec.code} · {activeScopeSpec.title}
                    </span>
                  </p>
                  <h2 className="mt-0.5 font-display text-base font-bold text-slate-50 leading-snug">
                    {selectedDevice.name}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={onCloseInspector}
                  aria-label="Tutup panel info"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-slate-700/80 bg-slate-900/90 text-slate-300 transition-colors hover:border-slate-500 hover:text-white focus-visible:outline-2 focus-visible:outline-cyan-400"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-3.5 space-y-3 border-t border-slate-800 pt-3.5 text-sm">
                <div>
                  <h3 className="text-xs font-semibold text-slate-400">Peran Perangkat</h3>
                  <p className="mt-1 text-xs sm:text-sm text-slate-200 leading-relaxed">
                    {selectedDevice.role}
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-2 border-t border-slate-800/90 pt-3">
                  <div>
                    <span className="block text-xs text-slate-400">Protokol & Standar</span>
                    <span className="mt-0.5 block font-mono text-xs text-cyan-300">
                      {selectedDevice.protocol}
                    </span>
                  </div>
                  <div>
                    <span className="block text-xs text-slate-400">Alamat / Identitas Node</span>
                    <span className="mt-0.5 block font-mono text-xs text-slate-100 tabular-nums">
                      {selectedDevice.ipOrAddress}
                    </span>
                  </div>
                </div>
              </div>
            </>
          )}

          {selectedHub && (
            <>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-400 flex items-center gap-1.5">
                    <span
                      className="inline-block h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: selectedHub.accentHex }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{selectedHub.zone}</span>
                  </p>
                  <h2 className="mt-0.5 font-display text-base font-bold text-slate-50 leading-snug">
                    {selectedHub.name}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={onCloseInspector}
                  aria-label="Tutup panel info"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-slate-700/80 bg-slate-900/90 text-slate-300 transition-colors hover:border-slate-500 hover:text-white focus-visible:outline-2 focus-visible:outline-cyan-400"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-3.5 space-y-3.5 border-t border-slate-800 pt-3.5 text-sm">
                <div className="rounded-lg border border-slate-800/90 bg-slate-950/70 px-3 py-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-cyan-300">
                    <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      {selectedHub.city}, {selectedHub.country}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-200 leading-relaxed">
                    {selectedHub.address}
                  </p>
                  <p className="mt-1.5 font-mono text-[11px] text-slate-400 tabular-nums">
                    {formatLatLon(selectedHub.lat, selectedHub.lon)} · IP {selectedHub.ipRange}
                  </p>
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-slate-400">Peran dalam Jaringan</h3>
                  <p className="mt-1 text-xs sm:text-sm text-slate-200 leading-relaxed">
                    {selectedHub.role}
                  </p>
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-slate-400">Protokol Utama</h3>
                  <p className="mt-1 font-mono text-xs text-cyan-300 leading-relaxed">
                    {selectedHub.protocols.join('  ·  ')}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-3 border-t border-slate-800/90 pt-3">
                  <div>
                    <span className="block text-xs text-slate-400">Estimasi Latensi</span>
                    <span className="mt-0.5 block font-mono text-xs font-semibold text-slate-100 tabular-nums">
                      {selectedHub.latencyEstimate}
                    </span>
                  </div>
                  <div>
                    <span className="block text-xs text-slate-400">Kapasitas Tautan</span>
                    <span className="mt-0.5 block font-mono text-xs font-semibold text-slate-100 tabular-nums">
                      {selectedHub.capacity}
                    </span>
                  </div>
                </div>
                <div className="flex items-center justify-end gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => onFocusHub(selectedHub.id)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-cyan-500/50 bg-cyan-500/15 px-3 py-1.5 text-xs font-medium text-cyan-200 transition-colors hover:bg-cyan-500/25 focus-visible:outline-2 focus-visible:outline-cyan-400 whitespace-nowrap"
                  >
                    <Crosshair className="h-3.5 w-3.5" />
                    Fokus Kamera
                  </button>
                </div>
              </div>
            </>
          )}

          {selectedNode && (
            <>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-slate-400">{selectedNode.zone}</p>
                  <h2 className="mt-0.5 font-display text-base font-bold text-slate-50 leading-snug">
                    {selectedNode.name}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={onCloseInspector}
                  aria-label="Tutup panel info"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-slate-700/80 bg-slate-900/90 text-slate-300 transition-colors hover:border-slate-500 hover:text-white focus-visible:outline-2 focus-visible:outline-cyan-400"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-4 space-y-3.5 border-t border-slate-800 pt-3.5 text-sm">
                <div>
                  <h3 className="text-xs font-semibold text-slate-400">Peran dalam Jaringan</h3>
                  <p className="mt-1 text-xs sm:text-sm text-slate-200 leading-relaxed">
                    {selectedNode.role}
                  </p>
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-slate-400">Protokol Utama</h3>
                  <p className="mt-1 font-mono text-xs text-cyan-300 leading-relaxed">
                    {selectedNode.protocols.join('  ·  ')}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-3 border-t border-slate-800/90 pt-3">
                  <div>
                    <span className="block text-xs text-slate-400">Estimasi Latensi</span>
                    <span className="mt-0.5 block font-mono text-xs font-semibold text-slate-100 tabular-nums">
                      {selectedNode.latencyEstimate}
                    </span>
                  </div>
                  <div>
                    <span className="block text-xs text-slate-400">Kapasitas Tautan</span>
                    <span className="mt-0.5 block font-mono text-xs font-semibold text-slate-100 tabular-nums">
                      {selectedNode.capacity}
                    </span>
                  </div>
                </div>
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onFocusNode(selectedNode.id)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-cyan-500/50 bg-cyan-500/15 px-3 py-1.5 text-xs font-medium text-cyan-200 transition-colors hover:bg-cyan-500/25 focus-visible:outline-2 focus-visible:outline-cyan-400 whitespace-nowrap"
                  >
                    <Crosshair className="h-3.5 w-3.5" />
                    Fokus Kamera
                  </button>
                </div>
              </div>
            </>
          )}
        </aside>
      )}

      {/* MOBILE & TABLET DISMISSIBLE EDUCATIONAL / JOURNEY / POV / PING / STUDIO / LOG DRAWER (< lg) */}
      {mobileSheet !== 'none' && (
        <section
          aria-label={
            mobileSheet === 'edu'
              ? 'Informasi Skala Jaringan'
              : mobileSheet === 'journey'
              ? 'Skema Perjalanan Internet Real-Time'
              : mobileSheet === 'pov'
              ? 'PoV End-User Mekanisme Internet'
              : mobileSheet === 'ping'
              ? 'Grafik Fluktuasi Ping Latensi'
              : mobileSheet === 'studio'
              ? 'Globe Studio Controls'
              : 'Live Network Log'
          }
          data-testid="mobile-info-sheet"
          className="pointer-events-auto lg:hidden fixed inset-x-3 bottom-3 z-40 max-h-[68vh] overflow-y-auto terminal-scroll rounded-xl border border-slate-700/90 bg-[#050b18]/96 shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-100">
              {mobileSheet === 'edu' ? (
                <>
                  <BookOpen className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                  <span>Panduan Edukatif Skala Jaringan</span>
                </>
              ) : mobileSheet === 'journey' ? (
                <>
                  <Route className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                  <span>Perjalanan Cara Kerja Internet (Real-Time)</span>
                </>
              ) : mobileSheet === 'pov' ? (
                <>
                  <Video className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                  <span>PoV End-User: Mekanisme Internet</span>
                </>
              ) : mobileSheet === 'ping' ? (
                <>
                  <Activity className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                  <span>Fluktuasi Ping Latensi Real-Time</span>
                </>
              ) : mobileSheet === 'studio' ? (
                <>
                  <Compass className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                  <span>Globe Studio Controls</span>
                </>
              ) : (
                <>
                  <Terminal className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                  <span>Live Network Log</span>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => setMobileSheet('none')}
              aria-label="Tutup drawer info"
              className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-700/80 bg-slate-900 text-slate-300 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="p-4">
            {mobileSheet === 'edu' ? (
              renderEduBody()
            ) : mobileSheet === 'journey' ? (
              renderJourneyBody()
            ) : mobileSheet === 'pov' ? (
              renderArchPovBody()
            ) : mobileSheet === 'ping' ? (
              <PingLatencyChart
                history={pingHistory}
                isPrimaryCableCut={isPrimaryCableCut}
                showHeader={false}
              />
            ) : mobileSheet === 'studio' ? (
              <GlobeExplorerPanel
                collapsed={false}
                onToggleCollapse={() => undefined}
                autoRotate={autoRotate}
                onToggleAutoRotate={onToggleAutoRotate}
                autoRotateSpeed={autoRotateSpeed}
                onChangeAutoRotateSpeed={onChangeAutoRotateSpeed}
                sunAzimuthDeg={sunAzimuthDeg}
                onChangeSunAzimuthDeg={onChangeSunAzimuthDeg}
                layers={globeLayers}
                onToggleLayer={onToggleGlobeLayer}
                activePreset={activeGlobePreset}
                onSelectPreset={(presetId) => {
                  onSelectGlobePreset(presetId);
                  setMobileSheet('none');
                }}
                selectedLandmarkId={selectedLandmarkId}
                onSelectLandmark={(id) => {
                  onSelectLandmark(id);
                  setMobileSheet('none');
                }}
                bordersAndLabelsEnabled={bordersAndLabelsEnabled}
                onToggleBordersAndLabels={onToggleBordersAndLabels}
                compactMobile
              />
            ) : (
              renderLogList()
            )}
          </div>
        </section>
      )}

      {/* BOTTOM LAYER: Desktop Left Panel (Edu / Real-Time Globe Journey / Live Log) + Unified Control Dock */}
      <div className="relative flex flex-col gap-2.5 lg:flex-row lg:items-end lg:justify-between">
        {/* DESKTOP LEFT PANEL */}
        <section
          aria-label={
            leftPanelTab === 'edu'
              ? 'Panduan Skala Jaringan'
              : leftPanelTab === 'journey'
              ? 'Perjalanan Cara Kerja Internet'
              : 'Live Network Log'
          }
          data-testid={
            leftPanelTab === 'edu'
              ? 'scope-edu-panel'
              : leftPanelTab === 'journey'
              ? 'globe-journey-panel'
              : 'live-network-log'
          }
          className="pointer-events-auto hidden lg:flex flex-col w-84 xl:w-96 rounded-xl border border-slate-800/90 bg-[#050a14]/94 shadow-2xl overflow-hidden shrink-0"
        >
          <div className="flex items-center justify-between border-b border-slate-800/80 px-3 py-2">
            {viewMode === 'scopes' ? (
              <div className="flex items-center gap-1" role="tablist" aria-label="Panel Informasi">
                <button
                  type="button"
                  role="tab"
                  aria-selected={leftPanelTab === 'edu'}
                  onClick={() => {
                    setLeftPanelTab('edu');
                    setLeftPanelExpanded(true);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded px-2 py-1 text-xs font-semibold transition-colors ${
                    leftPanelTab === 'edu'
                      ? 'bg-slate-800 text-cyan-200'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Info Skala</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={leftPanelTab === 'log'}
                  onClick={() => {
                    setLeftPanelTab('log');
                    setLeftPanelExpanded(true);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded px-2 py-1 text-xs font-semibold transition-colors ${
                    leftPanelTab === 'log'
                      ? 'bg-slate-800 text-cyan-200'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Live Log</span>
                </button>
              </div>
            ) : viewMode === 'globe' ? (
              <div className="flex items-center gap-1" role="tablist" aria-label="Panel Globe">
                <button
                  type="button"
                  role="tab"
                  aria-selected={leftPanelTab === 'journey'}
                  onClick={() => {
                    setLeftPanelTab('journey');
                    setLeftPanelExpanded(true);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded px-2 py-1 text-xs font-semibold transition-colors ${
                    leftPanelTab === 'journey'
                      ? 'bg-slate-800 text-cyan-200'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Route className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Alur Internet</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={leftPanelTab === 'log'}
                  onClick={() => {
                    setLeftPanelTab('log');
                    setLeftPanelExpanded(true);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded px-2 py-1 text-xs font-semibold transition-colors ${
                    leftPanelTab === 'log'
                      ? 'bg-slate-800 text-cyan-200'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Live Log</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1" role="tablist" aria-label="Panel Arsitektur">
                <button
                  type="button"
                  role="tab"
                  aria-selected={leftPanelTab === 'pov'}
                  onClick={() => {
                    setLeftPanelTab('pov');
                    setLeftPanelExpanded(true);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded px-2 py-1 text-xs font-semibold transition-colors ${
                    leftPanelTab === 'pov'
                      ? 'bg-slate-800 text-cyan-200'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Video className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>PoV Internet</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={leftPanelTab === 'log'}
                  onClick={() => {
                    setLeftPanelTab('log');
                    setLeftPanelExpanded(true);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded px-2 py-1 text-xs font-semibold transition-colors ${
                    leftPanelTab === 'log'
                      ? 'bg-slate-800 text-cyan-200'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Live Log</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setLeftPanelExpanded((v) => !v)}
              aria-label={leftPanelExpanded ? 'Perkecil panel' : 'Perluas panel'}
              aria-expanded={leftPanelExpanded}
              className="flex h-6 w-6 items-center justify-center rounded text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100 focus-visible:outline-2 focus-visible:outline-cyan-400"
            >
              {leftPanelExpanded ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronUp className="h-3.5 w-3.5" />
              )}
            </button>
          </div>

          {leftPanelExpanded &&
            (viewMode === 'scopes' && leftPanelTab === 'edu' ? (
              <div className="p-3.5">{renderEduBody()}</div>
            ) : viewMode === 'globe' && leftPanelTab === 'journey' ? (
              <div className="p-3.5">{renderJourneyBody()}</div>
            ) : viewMode === 'architecture' && leftPanelTab === 'pov' ? (
              <div className="p-3.5">{renderArchPovBody()}</div>
            ) : (
              renderLogList()
            ))}
        </section>

        {/* UNIFIED COLLAPSIBLE RESPONSIVE BOTTOM CONTROL DOCK */}
        <div className="pointer-events-auto mx-auto lg:mx-0 flex flex-col items-center w-full max-w-[920px] lg:w-auto">
          <div className="mb-1.5 flex max-w-full flex-wrap items-center justify-center gap-1 sm:gap-1.5">
            {viewMode === 'scopes' && (
              <button
                type="button"
                onClick={() => setMobileSheet((s) => (s === 'edu' ? 'none' : 'edu'))}
                className="lg:hidden inline-flex min-h-[34px] items-center gap-1 rounded-md border border-cyan-500/60 bg-[#070d1a]/92 px-2.5 py-1 text-[11px] sm:text-xs font-medium text-cyan-200 shadow whitespace-nowrap"
              >
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Info {activeScopeSpec.code}</span>
              </button>
            )}
            {viewMode === 'architecture' && (
              <button
                type="button"
                data-testid="mobile-pov-btn"
                onClick={() => setMobileSheet((s) => (s === 'pov' ? 'none' : 'pov'))}
                className="lg:hidden inline-flex min-h-[34px] items-center gap-1 rounded-md border border-cyan-500/60 bg-[#070d1a]/92 px-2 py-1 text-[11px] sm:text-xs font-medium text-cyan-200 shadow whitespace-nowrap"
              >
                <Video className="h-3.5 w-3.5" aria-hidden="true" />
                <span>PoV</span>
              </button>
            )}
            {viewMode === 'globe' && (
              <>
                <button
                  type="button"
                  data-testid="mobile-studio-btn"
                  onClick={() => setMobileSheet((s) => (s === 'studio' ? 'none' : 'studio'))}
                  className="lg:hidden inline-flex min-h-[34px] items-center gap-1 rounded-md border border-sky-400/65 bg-sky-500/15 px-2 py-1 text-[11px] sm:text-xs font-semibold text-sky-100 shadow whitespace-nowrap"
                >
                  <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Studio</span>
                </button>
                <button
                  type="button"
                  data-testid="mobile-journey-btn"
                  onClick={() => setMobileSheet((s) => (s === 'journey' ? 'none' : 'journey'))}
                  className="lg:hidden inline-flex min-h-[34px] items-center gap-1 rounded-md border border-cyan-500/60 bg-[#070d1a]/92 px-2 py-1 text-[11px] sm:text-xs font-medium text-cyan-200 shadow whitespace-nowrap"
                >
                  <Route className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Alur</span>
                </button>
                <button
                  type="button"
                  data-testid="mobile-ping-btn"
                  onClick={() => setMobileSheet((s) => (s === 'ping' ? 'none' : 'ping'))}
                  className={`lg:hidden inline-flex min-h-[34px] items-center gap-1 rounded-md border px-2 py-1 font-mono text-[11px] sm:text-xs font-medium shadow whitespace-nowrap tabular-nums ${
                    isPrimaryCableCut
                      ? 'border-rose-500/60 bg-rose-950/75 text-rose-200'
                      : 'border-cyan-500/50 bg-[#070d1a]/92 text-cyan-200'
                  }`}
                >
                  <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{latestPingMs}ms</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setMobileSheet((s) => (s === 'log' ? 'none' : 'log'))}
              className="lg:hidden inline-flex min-h-[34px] items-center gap-1 rounded-md border border-slate-700/80 bg-[#070d1a]/92 px-2 py-1 text-[11px] sm:text-xs font-medium text-slate-300 shadow whitespace-nowrap"
            >
              <Terminal className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
              <span>Log</span>
            </button>
            <button
              type="button"
              onClick={() => setDockCollapsed((c) => !c)}
              aria-expanded={!dockCollapsed}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-slate-700/80 bg-[#070d1a]/92 px-2 sm:px-3 py-1 text-[11px] font-medium text-slate-300 shadow transition-colors hover:border-slate-500 hover:text-white focus-visible:outline-2 focus-visible:outline-cyan-400 whitespace-nowrap"
            >
              {dockCollapsed ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Tampilkan Kontrol</span>
                  <span className="sm:hidden">Kontrol</span>
                </>
              ) : (
                <>
                  <ChevronDown className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Sembunyikan Kontrol</span>
                  <span className="sm:hidden">Kontrol</span>
                </>
              )}
            </button>
          </div>

          {!dockCollapsed && (
            <div
              data-testid="control-dock"
              className="w-full rounded-xl border border-slate-800/95 bg-[#070d1a]/94 px-3 py-2.5 sm:px-3.5 sm:py-3 shadow-2xl"
            >
              {/* Real-Time Protocol Filter Bar (TCP · UDP · ICMP) + Globe Subsea Cable Toggle */}
              <div className="mb-2 flex items-center justify-between gap-2 border-b border-slate-800/80 pb-2">
                <div
                  role="group"
                  aria-label="Filter Protokol Paket Real-Time"
                  data-testid="protocol-filter-bar"
                  className="flex items-center gap-1 sm:gap-1.5 min-w-0"
                >
                  <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 whitespace-nowrap shrink-0 mr-0.5">
                    <Filter className="h-3 w-3 text-slate-500" aria-hidden="true" />
                    Filter Paket:
                  </span>
                  {TRANSPORT_PROTOCOLS.map((proto) => {
                    const meta = PROTOCOL_META[proto];
                    const active = protocolFilter[proto];
                    return (
                      <button
                        key={proto}
                        type="button"
                        data-testid={`filter-proto-${proto}`}
                        onClick={() => onToggleProtocol(proto)}
                        aria-pressed={active}
                        title={`${proto}: ${meta.description}`}
                        className={`inline-flex min-h-[28px] items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                          active
                            ? 'border-slate-600/90 bg-slate-800/95 text-slate-100'
                            : 'border-slate-800 bg-slate-950/60 text-slate-500 line-through hover:border-slate-700 hover:text-slate-300'
                        }`}
                      >
                        <span
                          className="inline-block h-1.5 w-1.5 shrink-0 rounded-full transition-opacity"
                          style={{
                            backgroundColor: meta.accentHex,
                            opacity: active ? 1 : 0.25,
                          }}
                          aria-hidden="true"
                        />
                        <span>{meta.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {(viewMode === 'architecture' || viewMode === 'globe') && (
                    <button
                      type="button"
                      data-testid="traceroute-btn"
                      onClick={onTriggerTraceroute}
                      title="Visualisasikan jalur Traceroute hop-per-hop yang bercahaya"
                      className="inline-flex min-h-[28px] items-center gap-1.5 rounded-md border border-fuchsia-400/70 bg-fuchsia-500/15 px-2 sm:px-2.5 py-0.5 text-[11px] font-semibold text-fuchsia-100 transition-colors hover:bg-fuchsia-500/25 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-fuchsia-400"
                    >
                      <Route className="h-3.5 w-3.5 text-fuchsia-300" aria-hidden="true" />
                      <span>Traceroute</span>
                    </button>
                  )}

                  {viewMode === 'globe' && (
                    <button
                      type="button"
                      data-testid="toggle-subsea-cables"
                      onClick={onToggleSubseaCables}
                      aria-pressed={showSubseaCables}
                      title="Tampilkan atau sembunyikan jaringan kabel fiber bawah laut utama dunia"
                      className={`inline-flex min-h-[28px] items-center gap-1.5 rounded-md border px-2 sm:px-2.5 py-0.5 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                        showSubseaCables
                          ? 'border-teal-400/70 bg-teal-500/15 text-teal-200'
                          : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                      }`}
                    >
                      <Waves className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="hidden sm:inline">Kabel Laut</span>
                      <span className="sm:hidden">Kabel</span>
                    </button>
                  )}
                </div>
              </div>

              {viewMode === 'scopes' ? (
                <div className="flex flex-col gap-2">
                  {/* Row 1: PAN · LAN · CAN · MAN · WAN Category Switcher (5-column fit on mobile, spacious flex on tablet/desktop) */}
                  <div
                    role="group"
                    aria-label="Kategori Jangkauan Jaringan PAN hingga WAN"
                    data-testid="scope-selector-group"
                    className="grid grid-cols-5 gap-1 sm:flex sm:items-center sm:gap-1.5 sm:overflow-x-auto no-scrollbar pb-0.5"
                  >
                    {SCOPE_IDS.map((id) => {
                      const s = NETWORK_SCOPES[id];
                      const isActive = activeScope === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => onSelectScope(id)}
                          aria-pressed={isActive}
                          className={`inline-flex min-h-[38px] sm:min-h-[40px] items-center justify-center sm:justify-start gap-1 sm:gap-2 rounded-lg border px-1.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                            isActive
                              ? 'border-cyan-400/80 bg-slate-800/95 text-white shadow'
                              : 'border-slate-700/80 bg-slate-900/80 text-slate-300 hover:border-slate-500 hover:text-white'
                          }`}
                        >
                          <span
                            className="inline-block h-1.5 w-1.5 sm:h-2 sm:w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: s.accentHex }}
                            aria-hidden="true"
                          />
                          <span>{s.code}</span>
                          <span className="hidden md:inline font-mono text-[10px] font-normal text-slate-400">
                            {s.rangeLabel.split('(')[0].trim()}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Row 2: Auto-Tour + Playback + Speed + Labels */}
                  <div className="flex items-center justify-between gap-1.5 sm:gap-2 border-t border-slate-800/80 pt-2">
                    <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={onToggleAutoTour}
                        aria-pressed={autoTour}
                        className={`inline-flex min-h-[36px] items-center gap-1 sm:gap-1.5 rounded-lg border px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                          autoTour
                            ? 'border-emerald-400/80 bg-emerald-500/20 text-emerald-100'
                            : 'border-slate-700/80 bg-slate-900/85 text-slate-300 hover:border-slate-500 hover:text-white'
                        }`}
                      >
                        <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                        <span className="sm:hidden">{autoTour ? 'Tur On' : 'Auto-Tur'}</span>
                        <span className="hidden sm:inline">
                          {autoTour ? 'Auto-Tur Aktif' : 'Auto-Tur Edukatif'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={onTogglePlay}
                        aria-label={isPlaying ? 'Jeda simulasi' : 'Putar simulasi'}
                        className="inline-flex min-h-[36px] items-center gap-1 sm:gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/90 px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs font-medium text-slate-100 transition-colors hover:border-cyan-400/70 focus-visible:outline-2 focus-visible:outline-cyan-400 whitespace-nowrap shrink-0"
                      >
                        {isPlaying ? (
                          <>
                            <Pause className="h-3.5 w-3.5 text-cyan-300" />
                            <span>Jeda</span>
                          </>
                        ) : (
                          <>
                            <Play className="h-3.5 w-3.5 text-emerald-300" />
                            <span>Putar</span>
                          </>
                        )}
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                      <label className="flex items-center gap-1 sm:gap-1.5 text-xs text-slate-300 whitespace-nowrap">
                        <span className="hidden sm:inline text-slate-400">Kecepatan</span>
                        <input
                          type="range"
                          min={0.5}
                          max={3}
                          step={0.25}
                          value={speed}
                          onChange={(e) => onChangeSpeed(parseFloat(e.target.value))}
                          aria-label="Kecepatan simulasi"
                          className="sim-slider w-14 sm:w-22"
                        />
                        <span
                          data-testid="speed-readout"
                          className="w-7 sm:w-8 font-mono text-[11px] sm:text-xs font-semibold text-cyan-300 tabular-nums text-right"
                        >
                          {speed.toFixed(1)}x
                        </span>
                      </label>

                      <button
                        type="button"
                        onClick={onToggleLabels}
                        aria-pressed={showLabels}
                        aria-label={showLabels ? 'Sembunyikan label 3D' : 'Tampilkan label 3D'}
                        className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2 sm:px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                          showLabels
                            ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-200'
                            : 'border-slate-700/80 bg-slate-900/80 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {showLabels ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                        <span className="hidden sm:inline">Label 3D</span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : viewMode === 'globe' ? (
                <div className="flex flex-col gap-2">
                  {/* Row 1: Full-width 5 Real-Time End-User Journeys + Live Kabel Putus Toggle + Trafik Global */}
                  <div
                    role="group"
                    aria-label="Aktivitas Perjalanan Internet Pengguna"
                    data-testid="globe-journey-selector"
                    className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5"
                  >
                    {GLOBE_JOURNEY_IDS.map((jId) => {
                      const j = GLOBE_JOURNEYS[jId];
                      const isActive = activeGlobeJourney === jId;
                      return (
                        <button
                          key={jId}
                          type="button"
                          data-testid={`journey-btn-${jId}`}
                          onClick={() => onSelectGlobeJourney(jId)}
                          aria-pressed={isActive}
                          className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                            isActive
                              ? 'border-cyan-400/80 bg-cyan-500/20 text-cyan-100'
                              : 'border-slate-700/80 bg-slate-900/80 text-slate-300 hover:border-slate-500 hover:text-white'
                          }`}
                        >
                          {renderJourneyIcon(jId)}
                          <span>{j.shortLabel}</span>
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      data-testid="globe-cable-cut-toggle"
                      onClick={onToggleGlobeCableCut}
                      aria-pressed={isPrimaryCableCut}
                      className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-rose-400 ${
                        isPrimaryCableCut
                          ? 'border-rose-400/85 bg-rose-500/25 text-rose-100'
                          : 'border-slate-700/80 bg-slate-900/80 text-slate-300 hover:border-rose-400/60 hover:text-rose-100'
                      }`}
                    >
                      <AlertTriangle className="h-3.5 w-3.5" />
                      <span>{isPrimaryCableCut ? 'Kabel Putus: ON' : 'Kabel Putus'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onSelectScenario('idle')}
                      aria-pressed={activeGlobeJourney === null && scenario === 'idle'}
                      className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-emerald-400 ${
                        activeGlobeJourney === null && scenario === 'idle'
                          ? 'border-emerald-400/80 bg-emerald-500/20 text-emerald-100'
                          : 'border-slate-700/80 bg-slate-900/80 text-slate-300 hover:border-slate-500 hover:text-white'
                      }`}
                    >
                      <Activity className="h-3.5 w-3.5" />
                      <span>Trafik Global</span>
                    </button>
                  </div>

                  {/* Row 2: Camera Presets + Playback / Speed / Label Controls cleanly balanced */}
                  <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between border-t border-slate-800/80 pt-2">
                    <div className="no-scrollbar flex items-center gap-1 overflow-x-auto">
                      <span className="mr-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 whitespace-nowrap shrink-0">
                        <Camera className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                        Kamera:
                      </span>
                      {GLOBE_CAMERA_PRESETS.map((preset) => {
                        const isActive = activeGlobePreset === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => onSelectGlobePreset(preset.id)}
                            aria-pressed={isActive}
                            className={`min-h-[32px] rounded-md border px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                              isActive
                                ? 'border-slate-500 bg-slate-800 text-white'
                                : 'border-transparent bg-slate-900/60 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="no-scrollbar flex items-center justify-between md:justify-end gap-1.5 sm:gap-2 overflow-x-auto shrink-0">
                      <button
                        type="button"
                        onClick={onTogglePlay}
                        aria-label={isPlaying ? 'Jeda simulasi' : 'Putar simulasi'}
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/90 px-2.5 py-1 text-xs font-medium text-slate-100 transition-colors hover:border-cyan-400/70 focus-visible:outline-2 focus-visible:outline-cyan-400 whitespace-nowrap shrink-0"
                      >
                        {isPlaying ? (
                          <>
                            <Pause className="h-3.5 w-3.5 text-cyan-300" />
                            <span>Jeda</span>
                          </>
                        ) : (
                          <>
                            <Play className="h-3.5 w-3.5 text-emerald-300" />
                            <span>Putar</span>
                          </>
                        )}
                      </button>

                      <label className="flex items-center gap-1.5 text-xs text-slate-300 whitespace-nowrap">
                        <span className="hidden xl:inline text-slate-400">Kecepatan</span>
                        <input
                          type="range"
                          min={0.5}
                          max={3}
                          step={0.25}
                          value={speed}
                          onChange={(e) => onChangeSpeed(parseFloat(e.target.value))}
                          aria-label="Kecepatan simulasi"
                          className="sim-slider w-16 sm:w-20"
                        />
                        <span
                          data-testid="speed-readout"
                          className="w-8 font-mono text-xs font-semibold text-cyan-300 tabular-nums text-right"
                        >
                          {speed.toFixed(1)}x
                        </span>
                      </label>

                      <button
                        type="button"
                        onClick={onToggleLabels}
                        aria-pressed={showLabels}
                        aria-label={showLabels ? 'Sembunyikan label 3D' : 'Tampilkan label 3D'}
                        className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                          showLabels
                            ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-200'
                            : 'border-slate-700/80 bg-slate-900/80 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {showLabels ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                        <span className="hidden sm:inline">Label 3D</span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  {/* Row 1: 3 Interactive Scenarios + Playback/Speed/Label Controls */}
                  <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                    <div
                      role="group"
                      aria-label="Skenario Simulasi"
                      className="no-scrollbar flex items-center gap-1.5 overflow-x-auto"
                    >
                      <button
                        type="button"
                        data-testid="arch-pov-toggle"
                        onClick={onToggleArchPov}
                        aria-pressed={archPovActive}
                        className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                          archPovActive
                            ? 'border-cyan-400/90 bg-cyan-500/25 text-cyan-100 shadow'
                            : 'border-slate-700/80 bg-slate-900/80 text-slate-300 hover:border-cyan-400/60 hover:text-white'
                        }`}
                      >
                        <Video className="h-3.5 w-3.5" />
                        <span>PoV End-User</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onSelectScenario('normal')}
                        aria-pressed={!archPovActive && scenario === 'normal'}
                        className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                          !archPovActive && scenario === 'normal'
                            ? 'border-cyan-400/80 bg-cyan-500/20 text-cyan-100'
                            : 'border-slate-700/80 bg-slate-900/80 text-slate-300 hover:border-slate-500 hover:text-white'
                        }`}
                      >
                        <Globe className="h-3.5 w-3.5" />
                        <span>Buka Website</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onSelectScenario('failover')}
                        aria-pressed={!archPovActive && scenario === 'failover'}
                        className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-rose-400 ${
                          !archPovActive && scenario === 'failover'
                            ? 'border-rose-400/80 bg-rose-500/20 text-rose-100'
                            : 'border-slate-700/80 bg-slate-900/80 text-slate-300 hover:border-slate-500 hover:text-white'
                        }`}
                      >
                        <AlertTriangle className="h-3.5 w-3.5" />
                        <span>Kabel Putus</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onSelectScenario('idle')}
                        aria-pressed={!archPovActive && scenario === 'idle'}
                        className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                          !archPovActive && scenario === 'idle'
                            ? 'border-emerald-400/80 bg-emerald-500/20 text-emerald-100'
                            : 'border-slate-700/80 bg-slate-900/80 text-slate-300 hover:border-slate-500 hover:text-white'
                        }`}
                      >
                        <Activity className="h-3.5 w-3.5" />
                        <span>Trafik Global</span>
                      </button>
                    </div>

                    <div className="no-scrollbar flex items-center justify-between md:justify-end gap-2 overflow-x-auto">
                      <button
                        type="button"
                        onClick={onTogglePlay}
                        aria-label={isPlaying ? 'Jeda simulasi' : 'Putar simulasi'}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/90 px-2.5 py-1 text-xs font-medium text-slate-100 transition-colors hover:border-cyan-400/70 focus-visible:outline-2 focus-visible:outline-cyan-400 whitespace-nowrap shrink-0"
                      >
                        {isPlaying ? (
                          <>
                            <Pause className="h-3.5 w-3.5 text-cyan-300" />
                            <span>Jeda</span>
                          </>
                        ) : (
                          <>
                            <Play className="h-3.5 w-3.5 text-emerald-300" />
                            <span>Putar</span>
                          </>
                        )}
                      </button>

                      <label className="flex items-center gap-1.5 text-xs text-slate-300 whitespace-nowrap">
                        <span className="hidden sm:inline text-slate-400">Kecepatan</span>
                        <input
                          type="range"
                          min={0.5}
                          max={3}
                          step={0.25}
                          value={speed}
                          onChange={(e) => onChangeSpeed(parseFloat(e.target.value))}
                          aria-label="Kecepatan simulasi"
                          className="sim-slider w-16 sm:w-22"
                        />
                        <span
                          data-testid="speed-readout"
                          className="w-8 font-mono text-xs font-semibold text-cyan-300 tabular-nums text-right"
                        >
                          {speed.toFixed(1)}x
                        </span>
                      </label>

                      <button
                        type="button"
                        onClick={onToggleLabels}
                        aria-pressed={showLabels}
                        aria-label={showLabels ? 'Sembunyikan label 3D' : 'Tampilkan label 3D'}
                        className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                          showLabels
                            ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-200'
                            : 'border-slate-700/80 bg-slate-900/80 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {showLabels ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                        <span className="hidden sm:inline">Label 3D</span>
                      </button>
                    </div>
                  </div>

                  {/* Row 2: Camera Presets (Single horizontal row on mobile/tablet/desktop) */}
                  <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto border-t border-slate-800/80 pt-2">
                    <span className="mr-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 whitespace-nowrap shrink-0">
                      <Camera className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                      Kamera:
                    </span>
                    {CAMERA_PRESETS.map((preset) => {
                      const isActive = activeCameraPreset === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => onSelectCameraPreset(preset.id)}
                          aria-pressed={isActive}
                          className={`min-h-[32px] rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                            isActive
                              ? 'border-slate-500 bg-slate-800 text-white'
                              : 'border-transparent bg-slate-900/60 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

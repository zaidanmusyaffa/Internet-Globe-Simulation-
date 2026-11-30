import React from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Cloud,
  Compass,
  Map,
  MapPin,
  Pause,
  Play,
  RotateCw,
  Sparkles,
  Sun,
} from 'lucide-react';
import type { GlobeCameraPresetId } from '../sim/globeData';
import {
  DEFAULT_GLOBE_SUN_AZIMUTH_DEG,
  GLOBE_LANDMARK_IDS,
  GLOBE_LANDMARKS,
  type GlobeLandmarkId,
  type GlobeLayerVisibility,
} from '../sim/globeLandmarks';

export interface GlobeExplorerPanelProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  autoRotate: boolean;
  onToggleAutoRotate: () => void;
  autoRotateSpeed: number;
  onChangeAutoRotateSpeed: (speed: number) => void;
  sunAzimuthDeg: number;
  onChangeSunAzimuthDeg: (deg: number) => void;
  layers: GlobeLayerVisibility;
  onToggleLayer: (layer: keyof GlobeLayerVisibility) => void;
  activePreset: GlobeCameraPresetId | null;
  onSelectPreset: (presetId: GlobeCameraPresetId) => void;
  selectedLandmarkId: GlobeLandmarkId | null;
  onSelectLandmark: (landmarkId: GlobeLandmarkId) => void;
  bordersAndLabelsEnabled?: boolean;
  onToggleBordersAndLabels?: () => void;
  onHideUi?: () => void;
  compactMobile?: boolean;
}

const QUICK_CAMERA_PRESETS: { id: GlobeCameraPresetId; label: string }[] = [
  { id: 'europe-africa', label: 'Reference View: Europe & Africa' },
  { id: 'mediterranean', label: 'Mediterranean Close-Up' },
  { id: 'global', label: 'Full Globe' },
];

export const GlobeExplorerPanel: React.FC<GlobeExplorerPanelProps> = ({
  collapsed,
  onToggleCollapse,
  autoRotate,
  onToggleAutoRotate,
  autoRotateSpeed,
  onChangeAutoRotateSpeed,
  sunAzimuthDeg,
  onChangeSunAzimuthDeg,
  layers,
  onToggleLayer,
  activePreset,
  onSelectPreset,
  selectedLandmarkId,
  onSelectLandmark,
  bordersAndLabelsEnabled = true,
  onToggleBordersAndLabels,
  compactMobile = false,
}) => {
  return (
    <section
      aria-label="Globe Explorer Controls"
      data-testid="globe-explorer-panel"
      className={
        compactMobile
          ? 'overflow-hidden'
          : 'rounded-xl border border-white/12 bg-[#060b16]/88 shadow-[0_18px_45px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] overflow-hidden'
      }
    >
      {/* Header (desktop floating panel only; mobile bottom sheet provides its own header) */}
      {!compactMobile && (
        <div className="flex items-center justify-between gap-2 border-b border-white/10 px-3 py-2">
          <div className="flex items-center gap-2 min-w-0">
            <Compass className="h-3.5 w-3.5 text-sky-400 shrink-0" aria-hidden="true" />
            <span className="font-display text-xs font-semibold tracking-wide text-slate-100 truncate">
              Globe Studio
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              data-testid="globe-explorer-collapse"
              onClick={onToggleCollapse}
              aria-expanded={!collapsed}
              aria-label={collapsed ? 'Expand Globe Studio' : 'Collapse Globe Studio'}
              className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              {collapsed ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronUp className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>
      )}

      {!collapsed && (
        <div className={`space-y-3 text-xs ${compactMobile ? '' : 'p-3'}`}>
          {/* 1. Auto-Rotation Play/Pause + Speed */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-300">
                <RotateCw className="h-3 w-3 text-sky-400" aria-hidden="true" />
                Auto-Rotation
              </span>
              <button
                type="button"
                data-testid="globe-autorotate-toggle"
                onClick={onToggleAutoRotate}
                aria-pressed={autoRotate}
                className={`inline-flex min-h-[26px] items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-sky-400 ${
                  autoRotate
                    ? 'border-sky-400/70 bg-sky-500/20 text-sky-100'
                    : 'border-white/10 bg-white/5 text-slate-400 hover:border-white/25 hover:text-slate-100'
                }`}
              >
                {autoRotate ? (
                  <>
                    <Pause className="h-3 w-3 text-sky-300" aria-hidden="true" />
                    <span>Playing</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3 w-3 text-slate-300" aria-hidden="true" />
                    <span>Paused</span>
                  </>
                )}
              </button>
            </div>
            <label className="flex items-center gap-2 text-[11px] text-slate-400">
              <span className="w-10 shrink-0">Speed</span>
              <input
                type="range"
                data-testid="globe-autorotate-speed"
                min={0.1}
                max={3.0}
                step={0.1}
                value={autoRotateSpeed}
                onChange={(e) => onChangeAutoRotateSpeed(parseFloat(e.target.value))}
                aria-label="Auto-rotation speed"
                className="sim-slider flex-1"
              />
              <span className="w-9 text-right font-mono text-[11px] text-sky-300 tabular-nums">
                {autoRotateSpeed.toFixed(1)}x
              </span>
            </label>
          </div>

          {/* 2. Dynamic Sun Position Slider */}
          <div className="space-y-1.5 border-t border-white/10 pt-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-300">
                <Sun className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                Sun Position
              </span>
              <button
                type="button"
                onClick={() => onChangeSunAzimuthDeg(DEFAULT_GLOBE_SUN_AZIMUTH_DEG)}
                title="Reset sunlight angle to reference framing"
                className="font-mono text-[10px] text-amber-300/90 hover:text-amber-200 tabular-nums"
              >
                {Math.round(sunAzimuthDeg)}° · Reset
              </button>
            </div>
            <input
              type="range"
              data-testid="globe-sun-slider"
              min={0}
              max={360}
              step={1}
              value={Math.round(sunAzimuthDeg)}
              onChange={(e) => onChangeSunAzimuthDeg(parseFloat(e.target.value))}
              aria-label="Sun azimuth angle"
              className="sim-slider w-full"
            />
          </div>

          {/* 3. Visual Layer Toggles */}
          <div className="space-y-1.5 border-t border-white/10 pt-2.5">
            <span className="block text-[11px] font-medium text-slate-300">Visual Layers</span>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                data-testid="layer-toggle-clouds"
                onClick={() => onToggleLayer('clouds')}
                aria-pressed={layers.clouds}
                className={`inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-sky-400 ${
                  layers.clouds
                    ? 'border-sky-400/60 bg-sky-500/18 text-sky-100'
                    : 'border-white/10 bg-white/5 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Cloud className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Clouds</span>
              </button>

              <button
                type="button"
                data-testid="layer-toggle-atmosphere"
                onClick={() => onToggleLayer('atmosphere')}
                aria-pressed={layers.atmosphere}
                className={`inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-sky-400 ${
                  layers.atmosphere
                    ? 'border-cyan-400/60 bg-cyan-500/18 text-cyan-100'
                    : 'border-white/10 bg-white/5 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Atmosphere</span>
              </button>

              <button
                type="button"
                data-testid="layer-toggle-landmarks"
                onClick={() => onToggleLayer('landmarks')}
                aria-pressed={layers.landmarks}
                className={`inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-sky-400 ${
                  layers.landmarks
                    ? 'border-amber-400/60 bg-amber-500/18 text-amber-100'
                    : 'border-white/10 bg-white/5 text-slate-400 hover:text-slate-200'
                }`}
              >
                <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Location Pins</span>
              </button>

              <button
                type="button"
                data-testid="layer-toggle-stars"
                onClick={() => onToggleLayer('starfield')}
                aria-pressed={layers.starfield}
                className={`inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-sky-400 ${
                  layers.starfield
                    ? 'border-indigo-400/60 bg-indigo-500/18 text-indigo-100'
                    : 'border-white/10 bg-white/5 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Starfield</span>
              </button>

              {onToggleBordersAndLabels && (
                <button
                  type="button"
                  data-testid="globe-borders-toggle"
                  onClick={onToggleBordersAndLabels}
                  aria-pressed={bordersAndLabelsEnabled}
                  className={`col-span-2 inline-flex min-h-[30px] items-center justify-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-sky-400 ${
                    bordersAndLabelsEnabled
                      ? 'border-sky-400/65 bg-sky-500/18 text-sky-100'
                      : 'border-white/10 bg-white/5 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Map className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Batas Negara &amp; Label Peta (Zoom LOD)</span>
                </button>
              )}
            </div>
          </div>

          {/* 4. Camera Presets */}
          <div className="space-y-1.5 border-t border-white/10 pt-2.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-300">
              <Camera className="h-3 w-3 text-sky-400" aria-hidden="true" />
              Camera Presets
            </span>
            <div className="flex flex-col gap-1">
              {QUICK_CAMERA_PRESETS.map((preset) => {
                const active = activePreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`globe-preset-${preset.id}`}
                    onClick={() => onSelectPreset(preset.id)}
                    aria-pressed={active}
                    className={`flex min-h-[30px] w-full items-center justify-between rounded-lg border px-2.5 py-1 text-left text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-sky-400 ${
                      active
                        ? 'border-sky-400/75 bg-sky-500/20 text-white'
                        : 'border-white/10 bg-white/4 text-slate-300 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    <span className="truncate">{preset.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 5. Quick Landmark Hotspots */}
          {layers.landmarks && (
            <div className="space-y-1.5 border-t border-white/10 pt-2.5">
              <span className="block text-[11px] font-medium text-slate-300">
                Landmark Hotspots
              </span>
              <div className="flex flex-wrap gap-1">
                {GLOBE_LANDMARK_IDS.map((lmId) => {
                  const lm = GLOBE_LANDMARKS[lmId];
                  const active = selectedLandmarkId === lmId;
                  return (
                    <button
                      key={lmId}
                      type="button"
                      data-testid={`landmark-chip-${lmId}`}
                      onClick={() => onSelectLandmark(lmId)}
                      aria-pressed={active}
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-amber-400 ${
                        active
                          ? 'border-amber-400/80 bg-amber-500/20 text-amber-100'
                          : 'border-white/10 bg-white/4 text-slate-300 hover:border-amber-400/50 hover:text-white'
                      }`}
                    >
                      <span
                        className="h-1.5 w-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: lm.accentHex }}
                        aria-hidden="true"
                      />
                      <span>{lm.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};

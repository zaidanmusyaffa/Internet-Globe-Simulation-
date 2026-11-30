import React from 'react';
import { Map, Moon, SlidersHorizontal, Sun } from 'lucide-react';
import { formatAltitudeKm } from '../sim/googleEarthLod';
import type { GlobeCameraTelemetry } from '../three/GlobeScene';

export interface GoogleEarthMinimalHudProps {
  telemetry: GlobeCameraTelemetry;
  bordersAndLabelsEnabled: boolean;
  dayNightSimActive: boolean;
  onExpandFeatures: () => void;
  onResetCompassNorth: () => void;
  onToggleBordersAndLabels: () => void;
  onToggleDayNightSim: () => void;
}

/**
 * Minimalist Google Earth 95%+ full-screen HUD:
 * - All simulation features are hidden by default and revealed with one click on "Fitur & Simulasi".
 * - Bottom-Left: Real-time dynamic cartographic distance scale bar in km.
 * - Bottom-Right: North-Up Compass reset dial + compact Borders/Labels & Day/Night toggles.
 */
export const GoogleEarthMinimalHud: React.FC<GoogleEarthMinimalHudProps> = ({
  telemetry,
  bordersAndLabelsEnabled,
  dayNightSimActive,
  onExpandFeatures,
  onResetCompassNorth,
  onToggleBordersAndLabels,
  onToggleDayNightSim,
}) => {
  return (
    <div
      className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-5"
      data-testid="google-earth-minimal-hud"
    >
      {/* TOP-RIGHT ONLY: Single compact unobtrusive trigger to reveal all existing simulator features */}
      <div className="flex justify-end">
        <button
          type="button"
          data-testid="globe-features-toggle"
          onClick={onExpandFeatures}
          title="Tampilkan semua fitur simulasi (PAN–WAN, Arsitektur, Alur Internet, Kabel Laut, Traceroute, Ping, Globe Studio)"
          className="pointer-events-auto inline-flex h-9 items-center gap-2 rounded-full border border-white/15 bg-[#080d18]/75 px-3.5 text-xs font-medium text-white/90 shadow-lg backdrop-blur-md transition-colors hover:border-sky-400/70 hover:bg-[#0c1628]/90 hover:text-white focus-visible:outline-2 focus-visible:outline-sky-400"
        >
          <SlidersHorizontal className="h-3.5 w-3.5 text-sky-400 shrink-0" aria-hidden="true" />
          <span>Fitur &amp; Simulasi</span>
        </button>
      </div>

      {/* BOTTOM CORNERS: Dynamic Scale Bar (Left) + Compass & Compact Toggles (Right) */}
      <div className="flex items-end justify-between gap-3">
        {/* Bottom-Left: Google Earth-style Cartographic Distance Scale Bar in km */}
        <div
          data-testid="globe-scale-bar"
          className="pointer-events-auto flex flex-col gap-1 select-none"
          style={{ textShadow: '0 1px 3px rgba(0,0,0,0.95)' }}
        >
          <div className="flex items-baseline gap-2.5 font-sans text-[11px] tabular-nums text-white/95">
            <span data-testid="globe-scale-label" className="font-medium tracking-tight">
              {telemetry.scaleBarLabel}
            </span>
            <span
              data-testid="globe-altitude-label"
              className="hidden sm:inline font-mono text-[10px] text-white/60"
            >
              Alt {formatAltitudeKm(telemetry.altitudeKm)}
            </span>
          </div>
          <div className="flex items-end">
            <div
              style={{ width: `${telemetry.scaleBarWidthPx}px` }}
              className="relative h-2 border-b-[1.5px] border-l-[1.5px] border-r-[1.5px] border-white/90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] transition-[width] duration-150"
              aria-hidden="true"
            />
          </div>
        </div>

        {/* Bottom-Right: Compact Borders/Labels & Day/Night Toggles + North-Up Compass Reset */}
        <div className="pointer-events-auto flex items-center gap-2">
          {/* Borders & Labels Toggle */}
          <button
            type="button"
            data-testid="globe-borders-toggle"
            onClick={onToggleBordersAndLabels}
            aria-pressed={bordersAndLabelsEnabled}
            title="Tampilkan / Sembunyikan Batas Wilayah & Label Geografis"
            className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-[11px] font-medium shadow-lg backdrop-blur-md transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-sky-400 ${
              bordersAndLabelsEnabled
                ? 'border-sky-400/60 bg-[#08162b]/82 text-sky-100 hover:border-sky-300'
                : 'border-white/15 bg-[#080d18]/75 text-slate-400 hover:border-white/30 hover:text-white'
            }`}
          >
            <Map className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">Batas &amp; Label</span>
          </button>

          {/* Day / Night Terminator & City Lights Toggle */}
          <button
            type="button"
            data-testid="globe-daynight-toggle"
            onClick={onToggleDayNightSim}
            aria-pressed={dayNightSimActive}
            title="Aktifkan / Nonaktifkan Simulasi Siang-Malam & Cahaya Kota"
            className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-[11px] font-medium shadow-lg backdrop-blur-md transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-sky-400 ${
              dayNightSimActive
                ? 'border-amber-400/55 bg-[#161108]/82 text-amber-100 hover:border-amber-300'
                : 'border-white/15 bg-[#080d18]/75 text-slate-300 hover:border-white/30 hover:text-white'
            }`}
          >
            {dayNightSimActive ? (
              <Moon className="h-3.5 w-3.5 text-amber-300 shrink-0" aria-hidden="true" />
            ) : (
              <Sun className="h-3.5 w-3.5 text-sky-300 shrink-0" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">Siang/Malam</span>
          </button>

          {/* Circular North-Up Compass Reset Dial (Google Earth red/white needle) */}
          <button
            type="button"
            data-testid="globe-compass-reset"
            onClick={onResetCompassNorth}
            aria-label="Reset orientasi kompas ke Utara"
            title="Reset Utara ke atas (North-Up)"
            className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/18 bg-[#111622]/85 shadow-lg backdrop-blur-md transition-colors hover:border-sky-400/80 focus-visible:outline-2 focus-visible:outline-sky-400"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-6 w-6 transition-transform duration-150"
              style={{ transform: `rotate(${-telemetry.headingDeg}deg)` }}
              aria-hidden="true"
            >
              {/* Red North Needle */}
              <polygon points="12,3.2 14.8,12 12,11 9.2,12" fill="#ef4444" />
              {/* White South Needle */}
              <polygon points="12,20.8 14.8,12 12,13 9.2,12" fill="#f1f5f9" />
              <circle cx="12" cy="12" r="1.4" fill="#0f172a" stroke="#ffffff" strokeWidth="0.9" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
};

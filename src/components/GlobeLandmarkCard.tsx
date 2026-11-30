import React from 'react';
import { Compass, Globe, MapPin, Mountain, X } from 'lucide-react';
import { formatLatLon } from '../sim/globeData';
import type { GlobeLandmarkSpec } from '../sim/globeLandmarks';

export interface GlobeLandmarkCardProps {
  landmark: GlobeLandmarkSpec;
  onClose: () => void;
  onReturnReferenceView: () => void;
}

export const GlobeLandmarkCard: React.FC<GlobeLandmarkCardProps> = ({
  landmark,
  onClose,
  onReturnReferenceView,
}) => {
  return (
    <aside
      aria-label={`Landmark details: ${landmark.name}`}
      data-testid="landmark-info-card"
      className="pointer-events-auto fixed inset-x-3 bottom-3 md:inset-x-auto md:bottom-auto md:top-20 md:right-5 z-40 md:w-full md:max-w-sm max-h-[62vh] md:max-h-[calc(100vh-12rem)] overflow-y-auto terminal-scroll rounded-xl border border-white/15 bg-[#060b16]/94 p-4 sm:p-5 shadow-[0_24px_60px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.1)]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
            <span
              className="inline-block h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: landmark.accentHex }}
              aria-hidden="true"
            />
            <span className="truncate">{landmark.region}</span>
          </p>
          <h2 className="mt-0.5 font-display text-base font-bold text-white leading-snug">
            {landmark.name}
          </h2>
        </div>
        <button
          type="button"
          data-testid="landmark-info-close"
          onClick={onClose}
          aria-label="Close landmark details"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-white/15 bg-white/5 text-slate-300 transition-colors hover:border-white/30 hover:text-white focus-visible:outline-2 focus-visible:outline-sky-400"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-3.5 space-y-3 border-t border-white/10 pt-3.5 text-xs">
        <div className="grid grid-cols-2 gap-2.5 rounded-lg border border-white/10 bg-white/4 p-2.5">
          <div>
            <span className="flex items-center gap-1 text-[10px] font-medium text-slate-400">
              <MapPin className="h-3 w-3 text-sky-400" aria-hidden="true" />
              Coordinates
            </span>
            <span className="mt-0.5 block font-mono text-[11px] font-semibold text-slate-100 tabular-nums">
              {formatLatLon(landmark.lat, landmark.lon)}
            </span>
          </div>
          <div>
            <span className="flex items-center gap-1 text-[10px] font-medium text-slate-400">
              <Mountain className="h-3 w-3 text-amber-300" aria-hidden="true" />
              Elevation
            </span>
            <span className="mt-0.5 block font-mono text-[11px] font-semibold text-slate-100">
              {landmark.elevation}
            </span>
          </div>
        </div>

        <div>
          <span className="block text-[11px] font-semibold text-slate-400">Biome & Terrain</span>
          <p className="mt-0.5 text-xs font-medium text-sky-200">{landmark.biome}</p>
        </div>

        <div>
          <span className="block text-[11px] font-semibold text-slate-400">Overview</span>
          <p className="mt-1 text-xs text-slate-200 leading-relaxed">{landmark.summary}</p>
        </div>

        <div className="rounded-lg border border-sky-400/20 bg-sky-500/8 p-2.5">
          <span className="flex items-center gap-1.5 text-[11px] font-semibold text-sky-300">
            <Globe className="h-3.5 w-3.5" aria-hidden="true" />
            Global Network Context
          </span>
          <p className="mt-1 text-[11px] text-slate-200 leading-relaxed">
            {landmark.connectivityNote}
          </p>
        </div>

        <div className="flex items-center justify-end pt-1">
          <button
            type="button"
            onClick={onReturnReferenceView}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-sky-400/50 bg-sky-500/15 px-3 py-1.5 text-xs font-medium text-sky-100 transition-colors hover:bg-sky-500/25 focus-visible:outline-2 focus-visible:outline-sky-400"
          >
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reference View: Europe & Africa</span>
          </button>
        </div>
      </div>
    </aside>
  );
};

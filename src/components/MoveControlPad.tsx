import React from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  RotateCcw,
} from 'lucide-react';
import type { MoveDirection } from '../sim/cameraNavigation';

export interface MoveControlPadProps {
  onHoldStart: (dir: MoveDirection) => void;
  onHoldEnd: (dir: MoveDirection) => void;
  onNudge: (dir: MoveDirection) => void;
  onResetView: () => void;
}

export const MoveControlPad: React.FC<MoveControlPadProps> = ({
  onHoldStart,
  onHoldEnd,
  onNudge,
  onResetView,
}) => {
  const bindDir = (dir: MoveDirection) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      onHoldStart(dir);
    },
    onPointerUp: () => onHoldEnd(dir),
    onPointerLeave: () => onHoldEnd(dir),
    onPointerCancel: () => onHoldEnd(dir),
    onClick: () => onNudge(dir),
  });

  const btnClass =
    'flex h-10 w-10 items-center justify-center rounded-lg border border-slate-700/90 bg-slate-900/92 text-slate-200 shadow-md transition-colors hover:border-cyan-400/80 hover:bg-cyan-500/20 hover:text-white active:bg-cyan-500/35 focus-visible:outline-2 focus-visible:outline-cyan-400 touch-none select-none';

  return (
    <div
      data-testid="move-control-pad"
      role="group"
      aria-label="Kontrol Geser Kamera Atas Bawah Kiri Kanan"
      className="pointer-events-auto rounded-xl border border-cyan-500/50 bg-[#070d1a]/95 p-2 shadow-2xl"
    >
      <div className="mb-1.5 text-center font-mono text-[10px] font-semibold tracking-wide text-cyan-300">
        MODE GESER
      </div>

      <div className="grid grid-cols-3 gap-1">
        <div />
        <button
          type="button"
          aria-label="Geser kamera ke atas"
          data-testid="move-btn-up"
          className={btnClass}
          {...bindDir('up')}
        >
          <ArrowUp className="h-4 w-4" />
        </button>
        <div />

        <button
          type="button"
          aria-label="Geser kamera ke kiri"
          data-testid="move-btn-left"
          className={btnClass}
          {...bindDir('left')}
        >
          <ArrowLeft className="h-4 w-4" />
        </button>

        <button
          type="button"
          aria-label="Reset posisi kamera"
          data-testid="move-btn-reset"
          onClick={onResetView}
          title="Reset Posisi Kamera"
          className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-700/80 bg-slate-800/90 text-cyan-300 transition-colors hover:border-cyan-400 hover:text-white focus-visible:outline-2 focus-visible:outline-cyan-400"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          aria-label="Geser kamera ke kanan"
          data-testid="move-btn-right"
          className={btnClass}
          {...bindDir('right')}
        >
          <ArrowRight className="h-4 w-4" />
        </button>

        <div />
        <button
          type="button"
          aria-label="Geser kamera ke bawah"
          data-testid="move-btn-down"
          className={btnClass}
          {...bindDir('down')}
        >
          <ArrowDown className="h-4 w-4" />
        </button>
        <div />
      </div>

      <div className="mt-1.5 hidden sm:block text-center font-mono text-[9px] text-slate-400">
        WASD · Panah
      </div>
    </div>
  );
};

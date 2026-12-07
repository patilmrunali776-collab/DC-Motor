import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Eye,
  Flame,
  Gauge,
  Magnet,
  Pause,
  Play,
  RotateCcw,
  Tag,
  Zap,
} from 'lucide-react';
import { MotorVisualizerState } from '../types/motor';

interface BottomToolbarProps {
  state: MotorVisualizerState;
  onTogglePlay: () => void;
  onSpeedChange: (speed: number) => void;
  onExplodeChange: (explode: number) => void;
  onToggleXRay: () => void;
  onToggleLabels: () => void;
  onToggleFlux: () => void;
  onToggleForceTorque: () => void;
  onToggleBackEmf: () => void;
  onResetCamera: () => void;
}

export function BottomToolbar({
  state,
  onTogglePlay,
  onSpeedChange,
  onExplodeChange,
  onToggleXRay,
  onToggleLabels,
  onToggleFlux,
  onToggleForceTorque,
  onToggleBackEmf,
  onResetCamera,
}: BottomToolbarProps) {
  const [collapsed, setCollapsed] = useState(false);

  const toggleBtnClass = (active: boolean, accent: string) =>
    `inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
      active
        ? `${accent} border`
        : 'bg-[#171e2b] text-slate-300 border border-white/10 hover:bg-[#1e2738] hover:text-white'
    }`;

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 w-[min(900px,95vw)] pointer-events-none flex flex-col items-center">
      {/* Collapse / Expand Dock Handle */}
      <button
        type="button"
        onClick={() => setCollapsed((c) => !c)}
        aria-label={collapsed ? 'Show Controls' : 'Hide Controls'}
        className="pointer-events-auto mb-1.5 inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#10151f]/95 border border-white/15 text-[11px] font-medium text-slate-300 hover:text-white hover:border-white/25 transition-colors cursor-pointer"
      >
        {collapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        <span>{collapsed ? 'Controls' : 'Hide'}</span>
      </button>

      {!collapsed && (
        <div className="pointer-events-auto w-full rounded-2xl bg-[#0e131d]/95 border border-white/12 shadow-2xl px-4 py-3 flex flex-col gap-2.5">
          {/* Row 1: Play/Pause, Speed/Load Slider, Exploded View Slider */}
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={state.isPlaying ? 'Pause Rotation' : 'Play Rotation'}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-100 text-slate-950 hover:bg-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              {state.isPlaying ? (
                <>
                  <Pause className="w-3.5 h-3.5 fill-current" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Play</span>
                </>
              )}
            </button>

            {/* Speed / Load Slider (includes slow-motion 0.05x) */}
            <label className="flex items-center gap-2.5 flex-1 min-w-[180px]">
              <Gauge className="w-4 h-4 text-slate-400 shrink-0" />
              <span className="text-xs font-medium text-slate-300 whitespace-nowrap">Speed</span>
              <input
                type="range"
                min={0.05}
                max={1}
                step={0.01}
                value={state.speed}
                onChange={(e) => onSpeedChange(parseFloat(e.target.value))}
                className="studio-slider flex-1 min-w-[80px]"
              />
              <span className="text-xs font-mono-tabular text-slate-200 w-10 text-right shrink-0">
                {Math.round(state.speed * 100)}%
              </span>
            </label>

            <div className="hidden sm:block w-px h-5 bg-white/12" />

            {/* Exploded View Slider */}
            <label className="flex items-center gap-2.5 flex-1 min-w-[180px]">
              <span className="text-xs font-medium text-slate-300 whitespace-nowrap">Explode</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={state.explode}
                onChange={(e) => onExplodeChange(parseFloat(e.target.value))}
                className="studio-slider flex-1 min-w-[80px]"
              />
              <span className="text-xs font-mono-tabular text-slate-200 w-10 text-right shrink-0">
                {Math.round(state.explode * 100)}%
              </span>
            </label>
          </div>

          <div className="w-full h-px bg-white/10" />

          {/* Row 2: Quick Toggle Pills */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={onToggleLabels}
                className={toggleBtnClass(
                  state.showLabels,
                  'bg-slate-200/15 text-white border-white/30'
                )}
              >
                <Tag className="w-3.5 h-3.5" />
                <span>Labels {state.showLabels ? 'ON' : 'OFF'}</span>
              </button>

              <button
                type="button"
                onClick={onToggleXRay}
                className={toggleBtnClass(
                  state.xRayYoke,
                  'bg-slate-400/20 text-slate-100 border-slate-400/45'
                )}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>X-Ray Yoke</span>
              </button>

              <button
                type="button"
                onClick={onToggleFlux}
                className={toggleBtnClass(
                  state.showFlux,
                  'bg-sky-500/20 text-sky-200 border-sky-400/50'
                )}
              >
                <Magnet className="w-3.5 h-3.5" />
                <span>Magnetic Flux</span>
              </button>

              <button
                type="button"
                onClick={onToggleForceTorque}
                className={toggleBtnClass(
                  state.showForceTorque,
                  'bg-emerald-500/20 text-emerald-200 border-emerald-400/50'
                )}
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Force & Torque</span>
              </button>

              <button
                type="button"
                onClick={onToggleBackEmf}
                className={toggleBtnClass(
                  state.showBackEmf,
                  'bg-orange-500/20 text-orange-200 border-orange-400/50'
                )}
              >
                <Flame className="w-3.5 h-3.5" />
                <span>Back EMF (Eb)</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onResetCamera}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 bg-[#171e2b] text-slate-200 border border-white/12 hover:bg-[#1e2738] hover:text-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Camera</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

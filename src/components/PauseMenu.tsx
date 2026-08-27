import { Home, Play, RotateCcw, Volume2, VolumeX } from "lucide-react";

interface PauseMenuProps {
  score: number;
  onResume: () => void;
  onRestart: () => void;
  onQuit: () => void;
  muted: boolean;
  onToggleMute: () => void;
}

export function PauseMenu({ score, onResume, onRestart, onQuit, muted, onToggleMute }: PauseMenuProps) {
  return (
    <div className="fade-in absolute inset-0 z-30 flex items-center justify-center overflow-y-auto bg-void/60 backdrop-blur-sm">
      <div className="panel-up glass mx-4 w-full max-w-xs rounded-3xl p-6 sm:max-w-sm sm:p-8">
        <h2 className="font-display text-center text-4xl text-white text-glow-cyan">PAUSED</h2>
        <p className="tabular mt-1 text-center font-mono text-sm text-neon-cyan/80">
          {score.toLocaleString()} PTS BANKED
        </p>

        <div className="mt-6 space-y-2.5">
          <button
            onClick={onResume}
            className="group flex w-full items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-neon-pink to-neon-magenta px-6 py-3.5 font-display text-base text-white transition hover:scale-[1.03] active:scale-95"
          >
            <Play className="h-5 w-5 fill-white" /> RESUME
          </button>
          <button
            onClick={onRestart}
            className="glass flex w-full items-center justify-center gap-2.5 rounded-xl px-6 py-3 font-semibold text-slate-100 transition hover:scale-[1.03] hover:bg-white/10 active:scale-95"
          >
            <RotateCcw className="h-5 w-5" /> RESTART RUN
          </button>
          <button
            onClick={onQuit}
            className="glass flex w-full items-center justify-center gap-2.5 rounded-xl px-6 py-3 font-semibold text-slate-300 transition hover:scale-[1.03] hover:bg-white/10 active:scale-95"
          >
            <Home className="h-5 w-5" /> QUIT TO MENU
          </button>
          <button
            onClick={onToggleMute}
            className="flex w-full items-center justify-center gap-2 rounded-xl px-6 py-2 text-xs font-semibold tracking-widest text-slate-400 transition hover:text-slate-200"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            SOUND {muted ? "OFF" : "ON"}
          </button>
        </div>

        <p className="mt-4 text-center text-[10px] tracking-[0.3em] text-slate-500">ESC / P — RESUME · R — RESTART</p>
      </div>
    </div>
  );
}

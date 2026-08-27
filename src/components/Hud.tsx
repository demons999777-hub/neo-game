import { Flame, Heart, Pause, Trophy, Volume2, VolumeX } from "lucide-react";

interface HudProps {
  score: number;
  best: number;
  combo: number;
  hearts: number;
  onPause: () => void;
  muted: boolean;
  onToggleMute: () => void;
  isTouch: boolean;
}

const SEGMENTS = [0, 1, 2, 3, 4];

export function Hud({ score, best, combo, hearts, onPause, muted, onToggleMute, isTouch }: HudProps) {
  return (
    <div className="pointer-events-none absolute inset-0 z-20">
      {/* top bar */}
      <div className="flex items-start justify-between gap-3 p-4 sm:p-5">
        {/* score */}
        <div className="min-w-0">
          <div className="text-[10px] font-semibold tracking-[0.3em] text-neon-cyan/70">SCORE</div>
          <div className="tabular font-display text-3xl leading-none text-white text-glow-cyan sm:text-4xl">
            {score.toLocaleString()}
          </div>
          <div className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-300/90">
            <Trophy className="h-3 w-3 text-neon-gold" />
            <span className="tabular font-mono">{Math.max(best, score).toLocaleString()}</span>
          </div>
        </div>

        {/* hearts + controls */}
        <div className="flex items-center gap-2">
          <div key={hearts} className="heart-lose mr-1 flex items-center gap-1">
            {SEGMENTS.slice(0, Math.max(3, hearts)).map((i) => (
              <Heart
                key={i}
                className={`h-5 w-5 drop-shadow-[0_0_6px_rgba(255,61,129,0.8)] transition-all sm:h-6 sm:w-6 ${
                  i < hearts ? "fill-neon-pink text-neon-pink" : "fill-transparent text-neon-pink/25"
                }`}
              />
            ))}
          </div>
          <button
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label="Toggle sound"
            className="glass pointer-events-auto rounded-lg p-2 text-slate-200 transition hover:scale-105 active:scale-95"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            aria-label="Pause game"
            className="glass pointer-events-auto rounded-lg p-2 text-slate-200 transition hover:scale-105 active:scale-95"
          >
            <Pause className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* combo indicator */}
      {combo >= 2 && (
        <div key={combo} className="combo-punch absolute left-1/2 top-[16%] -translate-x-1/2 text-center">
          <div className="flex items-center justify-center gap-2">
            <Flame className="h-7 w-7 fill-neon-orange/40 text-neon-orange sm:h-8 sm:w-8" />
            <span
              className="font-display bg-gradient-to-r from-neon-orange via-neon-gold to-neon-pink bg-clip-text text-5xl text-transparent text-glow-pink sm:text-6xl"
              style={{ fontSize: `min(3.6rem, ${2.6 + Math.min(combo, 12) * 0.09}rem)` }}
            >
              x{Math.min(combo, 10)}
            </span>
          </div>
          <div className="mt-0.5 text-[10px] font-bold tracking-[0.45em] text-neon-orange/90">CHAIN</div>
        </div>
      )}

      {/* control hint (auto-fades via CSS, once per run) */}
      <div className="hint-fade glass pointer-events-none absolute inset-x-0 bottom-[8%] mx-auto w-fit rounded-full px-5 py-2 text-xs font-semibold tracking-widest text-slate-200">
        {isTouch ? "DRAG TO STEER · TAP TO JUMP" : "← → STEER · SPACE TO JUMP"}
      </div>
    </div>
  );
}

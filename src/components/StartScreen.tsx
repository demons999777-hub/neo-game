import { Footprints, Keyboard, Play, Touchpad, Volume2, VolumeX, Zap } from "lucide-react";
import type { ScoreEntry } from "../lib/scores";
import { ScoreTable } from "./ScoreTable";

interface StartScreenProps {
  scores: ScoreEntry[];
  onStart: () => void;
  muted: boolean;
  onToggleMute: () => void;
  isTouch: boolean;
}

export function StartScreen({ scores, onStart, muted, onToggleMute, isTouch }: StartScreenProps) {
  return (
    <div className="fade-in absolute inset-0 z-30 flex flex-col overflow-y-auto">
      {/* mute */}
      <button
        onClick={onToggleMute}
        aria-label="Toggle sound"
        className="glass absolute right-4 top-4 rounded-lg p-2.5 text-slate-200 transition hover:scale-105 active:scale-95"
      >
        {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
      </button>

      <div className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-5 px-5 py-8 sm:gap-7">
        {/* logo */}
        <div className="animate-title-bob text-center">
          <h1 className="font-display bg-gradient-to-b from-white via-neon-cyan to-neon-pink bg-clip-text text-[clamp(3.8rem,17vw,8.5rem)] leading-[0.95] text-transparent drop-shadow-[0_0_45px_rgba(94,242,255,0.45)]">
            GOOM<span className="text-neon-pink drop-shadow-[0_0_30px_rgba(255,61,129,0.9)]">.</span>
          </h1>
          <div className="mt-2 flex items-center justify-center gap-3">
            <span className="h-px w-10 bg-gradient-to-r from-transparent to-neon-pink" />
            <p className="text-[10px] font-bold tracking-[0.5em] text-neon-cyan sm:text-xs">NEON STOMP ARENA</p>
            <span className="h-px w-10 bg-gradient-to-l from-transparent to-neon-pink" />
          </div>
        </div>

        <p className="max-w-md text-center text-sm leading-relaxed text-slate-300/90">
          The grid is overrun. <span className="text-neon-cyan font-semibold">Stomp the Gooms</span>, stay airborne and
          chain bounces to crank your multiplier —{" "}
          <span className="text-neon-pink font-semibold">touch the floor and the chain dies</span>. Watch for the red
          ones. They bite.
        </p>

        {/* play */}
        <button
          onClick={onStart}
          className="group animate-pulse-glow relative overflow-hidden rounded-2xl bg-gradient-to-r from-neon-pink to-neon-magenta px-12 py-4 font-display text-xl text-white transition-transform hover:scale-105 active:scale-95 sm:px-16 sm:text-2xl"
        >
          <span className="flex items-center gap-3">
            <Play className="h-6 w-6 fill-white transition-transform group-hover:translate-x-1" />
            START RUN
          </span>
        </button>
        <p className="-mt-2 animate-blink text-[11px] tracking-[0.3em] text-slate-400">
          {isTouch ? "TAP TO DROP IN" : "PRESS SPACE / ENTER"}
        </p>

        {/* controls + scores */}
        <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="glass rounded-2xl p-4">
            <div className="mb-3 flex items-center gap-2 text-[11px] font-semibold tracking-[0.25em] text-neon-cyan/80">
              {isTouch ? <Touchpad className="h-3.5 w-3.5" /> : <Keyboard className="h-3.5 w-3.5" />}
              CONTROLS
            </div>
            <ul className="space-y-2 text-xs text-slate-300">
              <li className="flex items-center gap-2">
                <Zap className="h-3.5 w-3.5 shrink-0 text-neon-gold" />
                {isTouch ? "Drag anywhere — steer" : "A / D or ← / → — steer"}
              </li>
              <li className="flex items-center gap-2">
                <Footprints className="h-3.5 w-3.5 shrink-0 text-neon-cyan" />
                {isTouch ? "Quick tap — jump & stomp" : "SPACE / ↑ — jump & stomp"}
              </li>
              {!isTouch && (
                <li className="flex items-center gap-2">
                  <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-sm border border-slate-500 font-mono text-[8px]">P</span>
                  P or ESC — pause · R — restart
                </li>
              )}
            </ul>
          </div>
          <div className="glass rounded-2xl p-4">
            <ScoreTable entries={scores} compact />
          </div>
        </div>
      </div>

      <p className="pb-4 text-center text-[10px] tracking-[0.3em] text-slate-500">
        3 HEARTS · CHAIN x8 = +1 HEART · SPIKES CAN'T BE STOMPED
      </p>
    </div>
  );
}

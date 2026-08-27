import { useCallback, useMemo, useState } from "react";
import { Check, ChevronDown, ChevronUp, Flame, Footprints, Home, RotateCcw, Route, Trophy } from "lucide-react";
import type { ScoreEntry } from "../lib/scores";
import type { RunStats } from "../game/engine";
import { ScoreTable } from "./ScoreTable";

interface GameOverScreenProps {
  stats: RunStats;
  scores: ScoreEntry[];
  qualifies: boolean;
  onSubmitScore: (name: string) => number;
  onRestart: () => void;
  onMenu: () => void;
}

const QUIPS = [
  "The grid remembers.",
  "Flat is a look, apparently.",
  "The Gooms send their regards.",
  "Chain harder next time.",
  "So close to legendary.",
];

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789".split("");

function InitialsEntry({ onDone }: { onDone: (name: string) => void }) {
  const [letters, setLetters] = useState([0, 0, 0]);
  const [slot, setSlot] = useState(0);

  const cycle = useCallback(
    (i: number, dir: 1 | -1) => {
      setLetters((prev) => {
        const next = [...prev];
        next[i] = (next[i] + dir + ALPHABET.length) % ALPHABET.length;
        return next;
      });
      setSlot(i);
    },
    [],
  );

  return (
    <div className="panel-up mt-5 rounded-2xl border border-neon-gold/30 bg-neon-gold/5 p-4">
      <div className="mb-3 flex items-center justify-center gap-2 text-[10px] font-bold tracking-[0.35em] text-neon-gold">
        <Trophy className="h-3.5 w-3.5" /> HALL OF FAME ENTRY
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onDone(letters.map((l) => ALPHABET[l]).join(""));
        }}
      >
        <div className="flex items-center justify-center gap-3">
          {letters.map((l, i) => (
            <div key={i} className="flex flex-col items-center gap-1">
              <button
                type="button"
                aria-label="Next letter"
                onClick={() => cycle(i, 1)}
                className="rounded-md p-1 text-neon-cyan transition hover:bg-white/10 active:scale-90"
              >
                <ChevronUp className="h-5 w-5" />
              </button>
              <div
                className={`font-display flex h-14 w-12 items-center justify-center rounded-lg border text-2xl transition sm:h-16 sm:w-14 ${
                  slot === i
                    ? "border-neon-pink bg-neon-pink/15 text-white text-glow-pink"
                    : "border-white/15 bg-white/5 text-slate-200"
                }`}
              >
                {ALPHABET[l]}
              </div>
              <button
                type="button"
                aria-label="Previous letter"
                onClick={() => cycle(i, -1)}
                className="rounded-md p-1 text-neon-cyan transition hover:bg-white/10 active:scale-90"
              >
                <ChevronDown className="h-5 w-5" />
              </button>
            </div>
          ))}
          <button
            type="submit"
            aria-label="Confirm initials"
            className="ml-2 rounded-xl bg-gradient-to-r from-neon-gold to-neon-orange p-3.5 text-void transition hover:scale-110 active:scale-95"
          >
            <Check className="h-6 w-6" strokeWidth={3} />
          </button>
        </div>
      </form>
    </div>
  );
}

export function GameOverScreen({ stats, scores, qualifies, onSubmitScore, onRestart, onMenu }: GameOverScreenProps) {
  const [submitted, setSubmitted] = useState<number | null>(null);
  const quip = useMemo(() => QUIPS[Math.floor(Math.random() * QUIPS.length)], []);
  const showEntry = qualifies && submitted === null;

  return (
    <div className="fade-in absolute inset-0 z-30 flex items-center justify-center overflow-y-auto bg-void/55 backdrop-blur-[3px]">
      <div className="panel-up glass mx-4 my-6 w-full max-w-md rounded-3xl p-6 sm:p-8">
        <div className="stamp-in -rotate-2 text-center">
          <h2 className="font-display bg-gradient-to-r from-neon-orange via-neon-pink to-neon-magenta bg-clip-text text-5xl text-transparent drop-shadow-[0_0_35px_rgba(255,61,129,0.55)] sm:text-6xl">
            SQUASHED!
          </h2>
        </div>
        <p className="mt-1.5 text-center text-xs italic tracking-wide text-slate-400">{quip}</p>

        {/* score headline */}
        <div className="mt-5 text-center">
          <div className="text-[10px] font-semibold tracking-[0.35em] text-slate-400">FINAL SCORE</div>
          <div className="tabular font-display text-5xl text-white text-glow-cyan sm:text-6xl">
            {stats.score.toLocaleString()}
          </div>
          {stats.newBest && (
            <div className="mx-auto mt-1.5 w-fit rounded-full bg-neon-gold/15 px-3 py-0.5 text-[10px] font-bold tracking-[0.25em] text-neon-gold ring-1 ring-neon-gold/50">
              NEW PERSONAL BEST
            </div>
          )}
        </div>

        {/* stat chips */}
        <div className="mt-5 grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-white/[0.04] p-3 text-center ring-1 ring-white/10">
            <Flame className="mx-auto h-4 w-4 text-neon-orange" />
            <div className="tabular mt-1 font-display text-lg text-white">x{stats.maxCombo}</div>
            <div className="text-[9px] font-bold tracking-[0.2em] text-slate-500">MAX CHAIN</div>
          </div>
          <div className="rounded-xl bg-white/[0.04] p-3 text-center ring-1 ring-white/10">
            <Route className="mx-auto h-4 w-4 text-neon-cyan" />
            <div className="tabular mt-1 font-display text-lg text-white">{stats.distance}m</div>
            <div className="text-[9px] font-bold tracking-[0.2em] text-slate-500">DISTANCE</div>
          </div>
          <div className="rounded-xl bg-white/[0.04] p-3 text-center ring-1 ring-white/10">
            <Footprints className="mx-auto h-4 w-4 text-neon-pink" />
            <div className="tabular mt-1 font-display text-lg text-white">{stats.stomps}</div>
            <div className="text-[9px] font-bold tracking-[0.2em] text-slate-500">STOMPS</div>
          </div>
        </div>

        {/* hall of fame entry or table */}
        {showEntry ? (
          <InitialsEntry
            onDone={(name) => {
              setSubmitted(onSubmitScore(name));
            }}
          />
        ) : (
          <div className="mt-5">
            <ScoreTable entries={scores} highlight={submitted} />
          </div>
        )}

        {/* actions */}
        <div className="mt-5 flex gap-2.5">
          <button
            onClick={onRestart}
            className="group flex flex-1 items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-neon-pink to-neon-magenta px-6 py-3.5 font-display text-base text-white transition hover:scale-[1.03] active:scale-95"
          >
            <RotateCcw className="h-5 w-5 transition-transform group-hover:-rotate-180" />
            RUN IT BACK
          </button>
          <button
            onClick={onMenu}
            aria-label="Back to menu"
            className="glass flex items-center justify-center rounded-xl px-5 text-slate-200 transition hover:scale-[1.03] hover:bg-white/10 active:scale-95"
          >
            <Home className="h-5 w-5" />
          </button>
        </div>
        <p className="mt-3 text-center text-[10px] tracking-[0.3em] text-slate-500">PRESS R FOR INSTANT RESTART</p>
      </div>
    </div>
  );
}

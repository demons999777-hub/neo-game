import { Crown, Flame, Trophy } from "lucide-react";
import type { ScoreEntry } from "../lib/scores";

const RANK_STYLE = [
  "text-neon-gold",
  "text-slate-200",
  "text-amber-500",
  "text-slate-400",
  "text-slate-400",
];

export function ScoreTable({
  entries,
  highlight = null,
  compact = false,
}: {
  entries: ScoreEntry[];
  highlight?: number | null;
  compact?: boolean;
}) {
  const rows = compact ? entries.slice(0, 3) : entries;
  return (
    <div className="w-full">
      <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold tracking-[0.25em] text-neon-cyan/80">
        <Trophy className="h-3.5 w-3.5" />
        HIGH SCORES
      </div>
      {rows.length === 0 ? (
        <p className="py-3 text-center text-xs text-slate-400">
          No runs on record. Set the bar.
        </p>
      ) : (
        <ol className="space-y-1">
          {rows.map((e, i) => (
            <li
              key={e.at + "-" + i}
              className={`flex items-center gap-3 rounded-md px-2.5 py-1.5 text-sm transition-colors ${
                highlight === i
                  ? "bg-neon-pink/15 ring-1 ring-neon-pink/60"
                  : "bg-white/[0.03]"
              }`}
            >
              <span className={`font-display w-5 text-center text-xs ${RANK_STYLE[i] ?? "text-slate-400"}`}>
                {i === 0 ? <Crown className="mx-auto h-3.5 w-3.5" /> : i + 1}
              </span>
              <span className="font-display w-12 text-xs tracking-wider text-ellipsis text-slate-200">{e.name}</span>
              <span className="ml-auto flex items-center gap-1 text-[11px] text-slate-400">
                <Flame className="h-3 w-3 text-neon-orange" />
                x{e.combo}
              </span>
              <span className={`tabular font-mono text-sm ${highlight === i ? "text-neon-pink" : "text-slate-100"}`}>
                {e.score.toLocaleString()}
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

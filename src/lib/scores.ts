export interface ScoreEntry {
  name: string;
  score: number;
  combo: number;
  dist: number;
  at: number;
}

const KEY = "goom.hs.v1";
const MAX = 5;

export function loadScores(): ScoreEntry[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw) as ScoreEntry[];
    return Array.isArray(arr) ? arr.filter((e) => typeof e?.score === "number").slice(0, MAX) : [];
  } catch {
    return [];
  }
}

export function bestScore(): number {
  const s = loadScores();
  return s.length ? s[0].score : 0;
}

/** Returns the 0-based rank if the score qualifies for the table, else -1. */
export function qualifies(score: number): boolean {
  if (score <= 0) return false;
  const s = loadScores();
  return s.length < MAX || score > s[s.length - 1].score;
}

/** Inserts entry, returns its rank (0-based) or -1 if it didn't make the cut. */
export function submitScore(entry: Omit<ScoreEntry, "at">): number {
  const s = loadScores();
  const next: ScoreEntry = { ...entry, at: Date.now() };
  s.push(next);
  s.sort((a, b) => b.score - a.score);
  const trimmed = s.slice(0, MAX);
  try {
    localStorage.setItem(KEY, JSON.stringify(trimmed));
  } catch {
    /* storage unavailable */
  }
  return trimmed.indexOf(next);
}

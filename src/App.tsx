import { useCallback, useEffect, useRef, useState } from "react";
import { GoomGame, type PopupEvent, type RunStats } from "./game/engine";
import { sfx } from "./game/sfx";
import { bestScore, loadScores, qualifies as scoreQualifies, submitScore, type ScoreEntry } from "./lib/scores";
import { Hud } from "./components/Hud";
import { StartScreen } from "./components/StartScreen";
import { PauseMenu } from "./components/PauseMenu";
import { GameOverScreen } from "./components/GameOverScreen";

type Phase = "start" | "playing" | "paused" | "over";

interface Flash {
  id: number;
  kind: "damage" | "heal" | "ko";
}

const POPUP_STYLE: Record<PopupEvent["kind"], string> = {
  score: "text-xl sm:text-2xl text-white font-display text-glow-cyan",
  combo: "text-2xl sm:text-3xl font-display bg-gradient-to-r from-neon-gold to-neon-pink bg-clip-text text-transparent text-glow-pink",
  bad: "text-lg sm:text-xl font-display text-red-400 drop-shadow-[0_0_14px_rgba(255,60,90,0.8)]",
  good: "text-2xl sm:text-3xl font-display text-neon-lime drop-shadow-[0_0_16px_rgba(157,255,94,0.8)]",
  info: "text-sm sm:text-base font-semibold tracking-[0.2em] text-neon-cyan/90",
};

export default function App() {
  const containerRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<GoomGame | null>(null);
  const phaseRef = useRef<Phase>("start");
  const flashId = useRef(0);

  const [phase, setPhaseState] = useState<Phase>("start");
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [hearts, setHearts] = useState(3);
  const [best, setBest] = useState(() => bestScore());
  const [scores, setScores] = useState<ScoreEntry[]>(() => loadScores());
  const [stats, setStats] = useState<RunStats | null>(null);
  const [qualified, setQualified] = useState(false);
  const [popups, setPopups] = useState<PopupEvent[]>([]);
  const [flashes, setFlashes] = useState<Flash[]>([]);
  const [muted, setMuted] = useState(() => sfx.muted);
  const [isTouch] = useState(() => window.matchMedia?.("(pointer: coarse)").matches ?? false);

  const setPhase = useCallback((p: Phase) => {
    phaseRef.current = p;
    setPhaseState(p);
  }, []);

  const resetHud = useCallback(() => {
    setScore(0);
    setCombo(0);
    setHearts(3);
    setPopups([]);
  }, []);

  const start = useCallback(() => {
    sfx.ensure();
    engineRef.current?.startRun(bestScore());
    resetHud();
    setStats(null);
    setPhase("playing");
  }, [resetHud, setPhase]);

  const pause = useCallback(() => {
    engineRef.current?.pauseGame();
    if (engineRef.current?.phase === "pause") setPhase("paused");
  }, [setPhase]);

  const resume = useCallback(() => {
    engineRef.current?.resumeGame();
    setPhase("playing");
  }, [setPhase]);

  const quit = useCallback(() => {
    engineRef.current?.quitToMenu();
    setScores(loadScores());
    setPhase("start");
  }, [setPhase]);

  const toggleMute = useCallback(() => {
    const next = !sfx.muted;
    sfx.setMuted(next);
    setMuted(next);
  }, []);

  const handleSubmitScore = useCallback(
    (name: string) => {
      if (!stats) return -1;
      const rank = submitScore({ name, score: stats.score, combo: stats.maxCombo, dist: stats.distance });
      const next = loadScores();
      setScores(next);
      setBest(next.length ? next[0].score : best);
      return rank;
    },
    [stats, best],
  );

  /* ------------------------------------------------ engine lifecycle */
  useEffect(() => {
    if (!containerRef.current) return;
    const engine = new GoomGame(containerRef.current, {
      onScore: setScore,
      onCombo: setCombo,
      onHearts: setHearts,
      onPopup: (p) => setPopups((prev) => [...prev.slice(-6), p]),
      onFlash: (kind) => setFlashes((prev) => [...prev.slice(-2), { id: flashId.current++, kind }]),
      onGameOver: (s) => {
        setStats(s);
        setQualified(scoreQualifies(s.score));
        setBest((b) => Math.max(b, s.score));
        setScores(loadScores());
        setCombo(0);
        setPhase("over");
      },
    });
    engineRef.current = engine;

    // audio unlock on first gesture anywhere
    const unlock = () => sfx.ensure();
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });

    // auto-pause when the tab loses focus
    const onVis = () => {
      if (document.hidden && phaseRef.current === "playing") {
        engine.pauseGame();
        if (engine.phase === "pause") setPhase("paused");
      }
    };
    document.addEventListener("visibilitychange", onVis);

    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      document.removeEventListener("visibilitychange", onVis);
      engine.dispose();
      engineRef.current = null;
    };
  }, [setPhase]);

  /* ------------------------------------------------ global shortcuts */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (phaseRef.current === "start" && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        start();
      } else if (phaseRef.current === "playing") {
        if (k === "p" || e.key === "Escape") pause();
        else if (k === "r") start();
      } else if (phaseRef.current === "paused") {
        if (k === "p" || e.key === "Escape" || e.key === "Enter") resume();
        else if (k === "r") start();
        else if (k === "q") quit();
      } else if (phaseRef.current === "over" && k === "r") {
        start();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [start, pause, resume, quit]);

  const removePopup = useCallback((id: number) => {
    setPopups((prev) => prev.filter((p) => p.id !== id));
  }, []);
  const removeFlash = useCallback((id: number) => {
    setFlashes((prev) => prev.filter((f) => f.id !== id));
  }, []);

  const inRun = phase === "playing" || phase === "paused";

  return (
    <div className="relative h-full w-full overflow-hidden bg-void" onContextMenu={(e) => e.preventDefault()}>
      {/* 3D canvas */}
      <div ref={containerRef} className="absolute inset-0" />

      {/* static film grade */}
      <div className="vignette pointer-events-none absolute inset-0 z-10" />
      <div className="scanlines pointer-events-none absolute inset-0 z-10 opacity-70" />

      {/* impact flashes */}
      {flashes.map((f) => (
        <div
          key={f.id}
          onAnimationEnd={() => removeFlash(f.id)}
          className={`pointer-events-none absolute inset-0 z-20 ${
            f.kind === "damage" ? "damage-flash" : f.kind === "ko" ? "ko-flash" : "heal-flash"
          }`}
        />
      ))}

      {/* floating score popups */}
      <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
        {popups.map((p) => (
          <div
            key={p.id}
            onAnimationEnd={() => removePopup(p.id)}
            className={`${p.kind === "info" ? "popup-center" : "popup-float"} ${POPUP_STYLE[p.kind]}`}
            style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}
          >
            {p.text}
          </div>
        ))}
      </div>

      {/* HUD */}
      {inRun && (
        <Hud
          score={score}
          best={best}
          combo={combo}
          hearts={hearts}
          onPause={pause}
          muted={muted}
          onToggleMute={toggleMute}
          isTouch={isTouch}
        />
      )}

      {/* screens */}
      {phase === "start" && (
        <StartScreen scores={scores} onStart={start} muted={muted} onToggleMute={toggleMute} isTouch={isTouch} />
      )}
      {phase === "paused" && (
        <PauseMenu
          score={score}
          onResume={resume}
          onRestart={start}
          onQuit={quit}
          muted={muted}
          onToggleMute={toggleMute}
        />
      )}
      {phase === "over" && stats && (
        <GameOverScreen
          stats={stats}
          scores={scores}
          qualifies={qualified}
          onSubmitScore={handleSubmitScore}
          onRestart={start}
          onMenu={quit}
        />
      )}
    </div>
  );
}

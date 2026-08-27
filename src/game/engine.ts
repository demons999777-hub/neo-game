import * as THREE from "three";
import { GameInput } from "./input";
import { Particles, Shockwaves } from "./particles";
import { buildEnvironment, type Environment, makeShadowTexture } from "./visuals";
import { GoomPool, type Goom } from "./goom";
import { sfx } from "./sfx";

export type GamePhase = "menu" | "play" | "pause" | "dying" | "over";

export interface PopupEvent {
  id: number;
  text: string;
  x: number; // 0..1 screen space
  y: number; // 0..1 screen space
  kind: "score" | "combo" | "bad" | "good" | "info";
}

export interface RunStats {
  score: number;
  best: number;
  maxCombo: number;
  distance: number;
  stomps: number;
  newBest: boolean;
}

export interface GameEvents {
  onScore(score: number): void;
  onCombo(combo: number): void;
  onHearts(hearts: number): void;
  onPopup(p: PopupEvent): void;
  onFlash(kind: "damage" | "heal" | "ko"): void;
  onGameOver(stats: RunStats): void;
}

const TRACK_EDGE = 4.05;
const KILL_Z = 13;
const GRAV = 21.5;
const JUMP_V = 8.8;
const STEER_V = 11.5;

const tmpV = new THREE.Vector3();

export class GoomGame {
  phase: GamePhase = "menu";

  private container: HTMLElement;
  private events: GameEvents;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private env: Environment;
  private particles: Particles;
  private waves: Shockwaves;
  private pool: GoomPool;
  private input = new GameInput();

  // player
  private player = new THREE.Group();
  private playerBody = new THREE.Group();
  private playerShadow: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private px = 0;
  private pvx = 0;
  private py = 0;
  private pvy = 0;
  private grounded = true;
  private squash = 0;
  private iframes = 0;
  private blinkT = 0;

  // run state
  private speed = 10;
  private elapsed = 0;
  private scoreF = 0;
  private combo = 0;
  private maxCombo = 0;
  private hearts = 3;
  private distance = 0;
  private stomps = 0;
  private best = 0;
  private bestBeaten = false;
  private milestone = 500;

  // feel systems
  private trauma = 0;
  private hitStop = 0;
  private slowmo = 0;
  private fovKick = 0;
  private dyingT = 0;
  private camX = 0;
  private shakeSeed = Math.random() * 100;

  // spawning
  private spawnT = 0.9;
  private streakT = 0;
  private flapT = 0;

  // housekeeping
  private raf = 0;
  private lastT = -1;
  private time = 0;
  private popupId = 1;
  private scoreFlush = 0;
  private lastScore = -1;
  private frameEma = 1 / 60;
  private badFrames = 0;
  private qualityStep = 0;
  private resizeObs: ResizeObserver;
  private disposed = false;

  constructor(container: HTMLElement, events: GameEvents) {
    this.container = container;
    this.events = events;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
      stencil: false,
    });
    this.renderer.setClearColor(0x08011a);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    this.scene.fog = new THREE.Fog(0x0e0333, 30, 105);
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 600);
    this.camera.position.set(0, 3.5, 7.4);

    // lights
    this.scene.add(new THREE.HemisphereLight(0x9a63ff, 0x130432, 1.0));
    const key = new THREE.DirectionalLight(0xffd9ee, 1.2);
    key.position.set(4, 12, 6);
    this.scene.add(key);
    const glow = new THREE.PointLight(0x5ef2ff, 14, 12, 2);
    glow.position.set(0, 2.5, 2);
    this.scene.add(glow);

    this.env = buildEnvironment(this.scene);
    this.particles = new Particles(900);
    this.scene.add(this.particles.points);
    this.waves = new Shockwaves(this.scene, 10);
    this.pool = new GoomPool(this.scene);

    this.buildPlayer();
    this.playerShadow = this.buildPlayerShadow();

    this.input.attach(this.renderer.domElement);
    this.input.setDead(true);

    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(container);
    this.resize();

    this.raf = requestAnimationFrame(this.tick);
  }

  /* ------------------------------------------------------------ player */

  private buildPlayer() {
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x63f2ff,
      roughness: 0.25,
      metalness: 0.25,
      emissive: 0x2bd6ff,
      emissiveIntensity: 0.4,
    });
    const capsule = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.52, 6, 18), bodyMat);
    capsule.position.y = 0.78;

    const visor = new THREE.Mesh(
      new THREE.SphereGeometry(0.3, 18, 14),
      new THREE.MeshStandardMaterial({ color: 0x0b0817, roughness: 0.12, metalness: 0.85 }),
    );
    visor.scale.set(1.05, 0.62, 0.9);
    visor.position.set(0, 0.92, 0.28);

    const finMat = new THREE.MeshStandardMaterial({ color: 0xff2f98, roughness: 0.4, emissive: 0xff2f98, emissiveIntensity: 0.5 });
    const finGeo = new THREE.ConeGeometry(0.12, 0.34, 8);
    const finL = new THREE.Mesh(finGeo, finMat);
    finL.position.set(-0.34, 0.62, -0.3);
    finL.rotation.x = -0.9;
    const finR = finL.clone();
    finR.position.x = 0.34;

    this.playerBody.add(capsule, visor, finL, finR);
    this.player.add(this.playerBody);
    this.scene.add(this.player);
  }

  private buildPlayerShadow() {
    const mat = new THREE.MeshBasicMaterial({ map: makeShadowTexture(), transparent: true, depthWrite: false });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.02;
    this.scene.add(mesh);
    return mesh;
  }

  /* ------------------------------------------------------------ public API */

  startRun(best: number) {
    this.best = best;
    this.pool.clearAll();
    this.phase = "play";
    this.input.reset();
    this.input.setDead(false);
    this.playerBody.rotation.set(0, 0, 0);

    // seed an early wave so the first stomp lands inside ~4 seconds
    const seedZ = [-34, -46, -58];
    const seedX = [0.9, -1.7, 2.4];
    for (let i = 0; i < seedZ.length; i++) {
      const g = this.pool.acquire("norm");
      if (g) g.spawn(seedX[i] * (Math.random() < 0.2 ? -1 : 1), seedZ[i] - Math.random() * 5);
    }

    this.px = 0;
    this.pvx = 0;
    this.py = 0;
    this.pvy = 0;
    this.grounded = true;
    this.iframes = 0;
    this.blinkT = 0;
    this.squash = 0;

    this.speed = 10;
    this.elapsed = 0;
    this.scoreF = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.hearts = 3;
    this.distance = 0;
    this.stomps = 0;
    this.bestBeaten = best <= 0;
    this.milestone = 500;
    this.spawnT = 0.7;
    this.trauma = 0;
    this.hitStop = 0;
    this.slowmo = 0;
    this.fovKick = 0;

    this.player.visible = true;
    this.playerBody.visible = true;

    this.events.onScore(0);
    this.events.onCombo(0);
    this.events.onHearts(3);
    this.emitPopup("RUN!", 0.5, 0.4, "info");
    sfx.gameStart();
  }

  pauseGame() {
    if (this.phase === "play") {
      this.phase = "pause";
      this.input.setDead(true);
    }
  }

  resumeGame() {
    if (this.phase === "pause") {
      this.phase = "play";
      this.input.setDead(false);
    }
  }

  quitToMenu() {
    this.pool.clearAll();
    this.phase = "menu";
    this.input.setDead(true);
    this.player.visible = true;
    this.playerBody.visible = true;
    this.playerBody.rotation.set(0, 0, 0);
    this.px = 0;
    this.py = 0;
    this.pvy = 0;
    this.spawnT = 0.6;
    this.trauma = 0;
  }

  private resize() {
    const w = this.container.clientWidth || 1;
    const h = this.container.clientHeight || 1;
    const pr = this.currentPixelRatio();
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.particles.setPixelRatio(pr);
  }

  private currentPixelRatio() {
    const cap = Math.min(window.devicePixelRatio || 1, 2);
    const steps = [cap, Math.min(cap, 1.5), 1.25, 1];
    return steps[Math.min(this.qualityStep, 3)];
  }

  /* ------------------------------------------------------------ main loop */

  private tick = (tMs: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.tick);
    if (this.lastT < 0) this.lastT = tMs;
    const rawDt = Math.min(0.05, (tMs - this.lastT) / 1000);
    this.lastT = tMs;
    this.time += rawDt;
    this.adaptQuality(rawDt);

    // time systems: hit-stop & slow-mo shape simulation delta
    let ts = 1;
    if (this.hitStop > 0) {
      this.hitStop -= rawDt;
      ts = 0.04;
    } else if (this.slowmo > 0) {
      this.slowmo -= rawDt;
      ts = 0.3;
    }
    const dt = rawDt * ts;

    if (this.phase === "play" || this.phase === "dying" || this.phase === "menu") {
      this.simulate(dt, rawDt);
    }
    this.updateCamera(rawDt);
    this.particles.update(this.phase === "pause" ? 0 : dt);
    this.waves.update(this.phase === "pause" ? 0 : dt);
    this.trauma = Math.max(0, this.trauma - rawDt * 1.7);

    this.renderer.render(this.scene, this.camera);
  };

  private adaptQuality(rawDt: number) {
    this.frameEma = this.frameEma * 0.95 + rawDt * 0.05;
    if (this.frameEma > 0.022 && this.qualityStep < 3) {
      if (++this.badFrames > 55) {
        this.qualityStep++;
        this.badFrames = 0;
        this.resize();
      }
    } else if (this.badFrames > 0) {
      this.badFrames--;
    }
  }

  private simulate(dt: number, rawDt: number) {
    const playing = this.phase === "play";
    const menu = this.phase === "menu";
    const dying = this.phase === "dying";

    this.elapsed += dt;
    const time = this.time;

    // --- speed curve
    if (playing || dying) {
      this.speed = 10 + Math.min(13, this.elapsed * 0.11) + Math.min(2, this.combo * 0.08);
      this.distance += this.speed * dt;
      if (playing) {
        if (!menu) {
          this.scoreF += this.speed * dt * 1.2;
          this.scoreFlush += dt;
          if (this.scoreFlush > 0.12) {
            this.scoreFlush = 0;
            this.pushScore();
          }
        }
        if (this.distance >= this.milestone) {
          this.emitPopup(`${this.milestone}m!`, 0.5, 0.3, "info");
          sfx.milestone();
          this.milestone += this.milestone >= 1000 ? 1000 : 500;
        }
      }
    } else {
      this.speed = 9;
    }

    // --- player control
    const axis = menu ? Math.sin(time * 0.45) * 0.55 : this.input.axis;
    if (!dying) {
      const targetV = axis * STEER_V;
      this.pvx = THREE.MathUtils.damp(this.pvx, targetV, 11, dt);
      this.px += this.pvx * dt;
      if (this.px > TRACK_EDGE) {
        this.px = TRACK_EDGE;
        this.pvx = Math.min(0, this.pvx);
      } else if (this.px < -TRACK_EDGE) {
        this.px = -TRACK_EDGE;
        this.pvx = Math.max(0, this.pvx);
      }
    }

    // jumping (with input buffer)
    if (playing && this.grounded && this.input.consumeJump(140)) {
      this.pvy = JUMP_V;
      this.grounded = false;
      this.squash = -0.18;
      sfx.jump();
    }
    // menu auto-demo jump
    if (menu && this.grounded && Math.floor(time * 0.9) !== Math.floor((time - dt) * 0.9)) {
      this.pvy = JUMP_V;
      this.grounded = false;
    }

    // vertical physics
    if (!this.grounded || this.pvy > 0) {
      this.pvy -= GRAV * dt;
      this.py += this.pvy * dt;
      if (this.py <= 0) {
        this.py = 0;
        this.pvy = 0;
        if (!this.grounded) this.land();
        this.grounded = true;
      } else {
        this.grounded = false;
      }
    }

    if (this.iframes > 0) this.iframes -= rawDt;
    if (this.blinkT > 0) this.blinkT -= rawDt;

    // --- spawning
    if (playing || menu) {
      this.spawnT -= dt;
      if (this.spawnT <= 0) {
        this.spawnSet(menu);
        const diff = Math.min(1, this.elapsed / 85);
        this.spawnT = menu ? 1.15 : THREE.MathUtils.lerp(1.05, 0.42, diff) * (0.75 + Math.random() * 0.5);
      }
    }

    // --- enemies
    const active = this.pool.active();
    for (const g of active) {
      g.update(dt, this.speed, this.px, time);
      if (g.z > KILL_Z) g.despawn();
      else if (playing || menu) this.collide(g, playing);
      if (playing && !g.passed && g.state === "hop" && g.z > 1.1) {
        g.passed = true;
        this.tryNearMiss(g);
      }
    }

    // --- environment & fx
    this.env.update(dt, this.speed, time);
    this.animatePlayer(time, dt, playing || menu);

    // ambient speed streaks
    if (this.speed > 15) {
      this.streakT -= dt;
      if (this.streakT <= 0) {
        this.streakT = 0.14;
        const side = Math.random() < 0.5 ? -1 : 1;
        this.particles.spawn(side * (5.5 + Math.random() * 3), 0.4 + Math.random() * 2.6, -14 - Math.random() * 20, 1, {
          color: 0x2bd6ff,
          speed: 0.2,
          up: 0,
          spread: 0.1,
          size: 0.34,
          life: 0.55,
          gravity: 0,
        });
      }
    }

    // --- dying sequence
    if (dying) {
      this.dyingT -= rawDt;
      this.playerBody.rotation.x += rawDt * 9;
      this.playerBody.rotation.z += rawDt * 7;
      if (this.dyingT <= 0) {
        this.phase = "over";
        const score = Math.floor(this.scoreF);
        this.events.onGameOver({
          score,
          best: Math.max(this.best, score),
          maxCombo: this.maxCombo,
          distance: Math.floor(this.distance),
          stomps: this.stomps,
          newBest: score > this.best && this.best > 0,
        });
      }
    }
  }

  private collide(g: Goom, playing: boolean) {
    if (g.state !== "hop") return;
    const dx = Math.abs(g.x - this.px);
    const dz = Math.abs(g.z - 0.2);
    if (dx > g.r + 0.52 || dz > g.r + 0.55) return;

    const goomY = g.group.position.y;
    // clean flyover at jump apex — no interaction with anything below
    if (this.py > goomY + g.r + 0.45) return;

    const menu = !playing;
    const falling = this.pvy <= 0.5;
    const isSpike = g.type === "spike";
    // must be airborne, coming down, and above the goom's center
    const airborneStomp = !this.grounded && falling && this.py > goomY - g.r * 0.5;
    const stompable = !isSpike && (airborneStomp || menu);

    if (!stompable) {
      // spikes always bite; side hits hurt when not invincible
      if (menu) return;
      if (this.iframes > 0) return;
      this.damage(g);
      return;
    }

    // === STOMP ===
    const killed = g.wound();
    this.stomps++;
    this.combo++;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.grounded = false;
    this.pvy = 9.4 + Math.min(1.4, this.combo * 0.07);
    this.squash = -0.22;
    this.fovKick = Math.min(6, this.fovKick + 2.4);
    this.trauma = Math.min(1, this.trauma + (g.type === "tank" ? 0.26 : 0.16));
    this.hitStop = g.type === "tank" ? 0.06 : 0.045;
    // brief mercy window so rising past neighbors never cheap-shots
    this.iframes = Math.max(this.iframes, 0.2);

    const py = g.group.position;
    const burstColor = isSpike ? 0xff2445 : g.type === "tank" ? 0xff9f2f : 0xff3d81;
    this.particles.spawn(py.x, py.y + 0.3, py.z, killed ? 26 : 16, {
      color: burstColor,
      color2: 0xffffff,
      speed: killed ? 5.5 : 3.5,
      up: 4.5,
      size: 0.6,
      life: 0.7,
    });
    this.waves.fire(py.x, 0.05, py.z, burstColor, g.type === "tank" ? 1.5 : 1);

    if (playing) {
      const mult = Math.min(10, this.combo);
      const gain = killed ? 100 * mult : 50;
      this.scoreF += gain;
      this.pushScore();
      this.events.onCombo(this.combo);
      const sp = this.screenPos(py.x, py.y + 1, py.z);
      if (sp) this.emitPopup(`+${gain}`, sp.x, sp.y, this.combo >= 4 ? "combo" : "score");
      if (this.combo >= 3 && this.combo % 3 === 0) {
        const cp = this.screenPos(py.x, py.y + 1.8, py.z);
        if (cp) this.emitPopup(`x${this.combo} CHAIN!`, cp.x, cp.y, "combo");
      }
      if (!this.bestBeaten && this.scoreF > this.best) {
        this.bestBeaten = true;
        this.emitPopup("NEW BEST!", 0.5, 0.3, "good");
        sfx.milestone();
      }
      if (this.combo > 0 && this.combo % 8 === 0 && this.hearts < 5) {
        this.hearts++;
        this.events.onHearts(this.hearts);
        this.events.onFlash("heal");
        this.emitPopup("+1 HEART", 0.5, 0.36, "good");
        this.particles.spawn(this.px, this.py + 1.2, 0, 18, { color: 0x6dffb8, color2: 0xffffff, speed: 2.4, up: 5, size: 0.5, life: 0.8, gravity: 3 });
        sfx.heal();
      }
      sfx.stomp(this.combo);
    }
  }

  private tryNearMiss(g: Goom) {
    if (Math.abs(g.x - this.px) < g.r + 0.7 && this.py < 1.6) {
      this.scoreF += 25;
      this.pushScore();
      this.fovKick = Math.min(6, this.fovKick + 1.2);
      const sp = this.screenPos(g.x, g.group.position.y + 1, g.z);
      if (sp) this.emitPopup("CLOSE! +25", sp.x, sp.y, "info");
      sfx.nearMiss();
    }
  }

  private land() {
    this.squash = 0.34;
    this.particles.spawn(this.px, 0.1, 0.2, 9, {
      color: 0x7a5cff,
      color2: 0x2bd6ff,
      speed: 2.6,
      up: 1.2,
      size: 0.45,
      life: 0.45,
      gravity: 5,
    });
    if (this.phase === "play" && this.combo > 0) {
      if (this.combo >= 4) this.emitPopup("CHAIN LOST", 0.5, 0.55, "bad");
      this.combo = 0;
      this.events.onCombo(0);
    }
    if (this.phase === "play") sfx.land();
  }

  private damage(g: Goom) {
    this.hearts--;
    this.events.onHearts(this.hearts);
    this.events.onFlash(this.hearts <= 0 ? "ko" : "damage");
    this.combo = 0;
    this.events.onCombo(0);
    this.trauma = Math.min(1, this.trauma + 0.6);
    this.fovKick = Math.min(8, this.fovKick + 3);
    this.iframes = 1.4;
    this.blinkT = 1.4;

    const py = g.group.position;
    if (g.type === "spike") {
      this.particles.spawn(py.x, py.y + 0.4, py.z, 22, { color: 0xff2445, color2: 0xffffff, speed: 6, up: 5, size: 0.55, life: 0.6 });
      g.despawn();
      this.waves.fire(py.x, 0.05, py.z, 0xff2445, 1.2);
    } else {
      g.wound();
      this.particles.spawn(py.x, py.y + 0.4, py.z, 16, { color: 0xff3d81, color2: 0xffffff, speed: 4, up: 4, size: 0.5, life: 0.55 });
    }

    // knockback pop
    this.grounded = false;
    this.pvy = 7.6;
    this.pvx = (this.px >= g.x ? 1 : -1) * 7;

    this.particles.spawn(this.px, this.py + 1, 0.2, 18, { color: 0xffffff, color2: 0xff5470, speed: 4.5, up: 3.5, size: 0.5, life: 0.6 });

    if (this.hearts <= 0) {
      this.ko();
    } else {
      this.slowmo = 0.38;
      sfx.hit();
    }
  }

  private ko() {
    this.phase = "dying";
    this.dyingT = 1.45;
    this.slowmo = 1.1;
    this.trauma = 1;
    this.input.setDead(true);
    this.playerBody.visible = true;
    this.particles.spawn(this.px, this.py + 1, 0, 60, {
      color: 0x63f2ff,
      color2: 0xff3d81,
      speed: 9,
      up: 7,
      size: 0.7,
      life: 1.1,
    });
    this.waves.fire(this.px, 0.05, 0, 0x63f2ff, 2.4, 0.7);
    sfx.ko();
  }

  /* ------------------------------------------------------------ player anim */

  private animatePlayer(time: number, dt: number, alive: boolean) {
    this.player.position.set(this.px, this.py, 0);
    this.squash = THREE.MathUtils.damp(this.squash, 0, 10, dt);
    const s = this.squash;
    this.playerBody.scale.set(1 + s * 0.55, Math.max(0.35, 1 - s), 1 + s * 0.55);

    if (alive) {
      const targetRoll = THREE.MathUtils.clamp(-this.pvx * 0.055, -0.5, 0.5);
      this.playerBody.rotation.z = THREE.MathUtils.damp(this.playerBody.rotation.z, targetRoll, 10, dt);
      const targetPitch = this.grounded ? 0 : THREE.MathUtils.clamp(-this.pvy * 0.03, -0.35, 0.3);
      this.playerBody.rotation.x = THREE.MathUtils.damp(this.playerBody.rotation.x, targetPitch, 8, dt);
    }

    if (this.grounded && alive) {
      this.playerBody.position.y = Math.abs(Math.sin(time * this.speed * 0.9)) * 0.07;
    } else {
      this.playerBody.position.y = 0;
    }

    // invincibility blink
    this.playerBody.visible = alive ? this.blinkT <= 0 || Math.floor(time * 14) % 2 === 0 : true;

    // jet trail while airborne
    if (!this.grounded) {
      this.flapT -= dt;
      if (this.flapT <= 0) {
        this.flapT = 0.05;
        this.particles.spawn(this.px, this.py + 0.35, -0.4, 1, {
          color: 0x2bd6ff,
          color2: 0xff2f98,
          speed: 0.6,
          up: -0.5,
          spread: 0.6,
          size: 0.4,
          life: 0.4,
          gravity: 0,
        });
      }
    }

    // blob shadow
    const sh = 1 - Math.min(0.55, this.py * 0.16);
    this.playerShadow.position.set(this.px, 0.02, 0);
    this.playerShadow.scale.setScalar(sh * 1.7);
    this.playerShadow.material.opacity = 0.8 * sh;
  }

  /* ------------------------------------------------------------ camera & shake */

  private updateCamera(rawDt: number) {
    const t = this.time;
    const menuSway = this.phase === "menu" ? Math.sin(t * 0.16) * 1.4 : 0;

    this.camX = THREE.MathUtils.damp(this.camX, this.px * 0.55 + menuSway, 5, rawDt);
    const camY = 3.5 + this.py * 0.22;

    // trauma-driven shake
    const mag = this.trauma * this.trauma * 0.55;
    const shX = mag * Math.sin(t * 47.3 + this.shakeSeed);
    const shY = mag * Math.cos(t * 39.1 + this.shakeSeed * 1.7);
    const shR = mag * 0.14 * Math.sin(t * 53.7 + this.shakeSeed * 2.3);

    this.camera.position.set(this.camX + shX, camY + shY, 7.4);
    tmpV.set(this.camX * 0.6 + shX * 0.5, 1.05 + this.py * 0.25 + shY * 0.5, -7);
    this.camera.lookAt(tmpV);
    this.camera.rotation.z += shR;

    // speed-reactive FOV + impact kicks
    this.fovKick = THREE.MathUtils.damp(this.fovKick, 0, 7, rawDt);
    const fov = 62 + Math.min(13, (this.speed - 10) * 0.85) + this.fovKick;
    if (Math.abs(this.camera.fov - fov) > 0.05) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  /* ------------------------------------------------------------ spawning */

  private spawnSet(menu: boolean) {
    const diff = Math.min(1, this.elapsed / 85);
    const roll = Math.random();
    const pattern = menu ? 1 : roll < 0.55 ? 1 : roll < 0.82 ? 2 : 3;

    const spikeP = menu ? 0 : this.elapsed > 24 ? 0.16 + diff * 0.14 : 0;
    const tankP = menu ? 0 : this.elapsed > 12 ? 0.14 : 0;

    const xs: number[] = [];
    for (let i = 0; i < pattern; i++) {
      let x = (Math.random() * 2 - 1) * 3.5;
      // keep lanes separable so patterns stay fair
      for (let guard = 0; guard < 6; guard++) {
        if (xs.every((ox) => Math.abs(ox - x) > 1.5)) break;
        x = (Math.random() * 2 - 1) * 3.5;
      }
      xs.push(x);
    }

    let spikesPlaced = 0;
    for (const x of xs) {
      const r = Math.random();
      let type: "norm" | "tank" | "spike" = "norm";
      if (r < spikeP && spikesPlaced < pattern - 1) {
        type = "spike";
        spikesPlaced++;
      } else if (r < spikeP + tankP) {
        type = "tank";
      }
      const g = this.pool.acquire(type);
      if (g) g.spawn(x, -86 - Math.random() * 14);
    }
  }

  /* ------------------------------------------------------------ helpers */

  private pushScore() {
    const s = Math.floor(this.scoreF);
    if (s !== this.lastScore) {
      this.lastScore = s;
      this.events.onScore(s);
    }
  }

  private screenPos(x: number, y: number, z: number): { x: number; y: number } | null {
    tmpV.set(x, y, z).project(this.camera);
    if (tmpV.z > 1 || tmpV.z < -1) return null;
    return { x: tmpV.x * 0.5 + 0.5, y: -tmpV.y * 0.5 + 0.5 };
  }

  private emitPopup(text: string, x: number, y: number, kind: PopupEvent["kind"]) {
    this.events.onPopup({ id: this.popupId++, text, x, y, kind });
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.resizeObs.disconnect();
    this.input.detach(this.renderer.domElement);
    this.env.disposables.forEach((d) => d.dispose());
    this.particles.dispose();
    this.waves.dispose();
    this.pool.dispose();
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
      }
    });
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

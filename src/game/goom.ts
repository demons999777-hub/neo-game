import * as THREE from "three";
import { makeShadowTexture } from "./visuals";

export type GoomType = "norm" | "tank" | "spike";
export type GoomState = "idle" | "hop" | "squish";

/* ------------------------------------------------------- shared materials */

function makeFaceTexture(spiky: boolean): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext("2d")!;
  ctx.clearRect(0, 0, 256, 128);
  ctx.lineCap = "round";
  // angry brows
  ctx.strokeStyle = "#1b0524";
  ctx.lineWidth = 15;
  ctx.beginPath();
  ctx.moveTo(38, 40);
  ctx.lineTo(102, 58);
  ctx.moveTo(218, 40);
  ctx.lineTo(154, 58);
  ctx.stroke();
  // eyes
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.ellipse(72, 76, 26, 24, 0, 0, Math.PI * 2);
  ctx.ellipse(184, 76, 26, 24, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#1b0524";
  ctx.beginPath();
  ctx.arc(78, 82, 11, 0, Math.PI * 2);
  ctx.arc(178, 82, 11, 0, Math.PI * 2);
  ctx.fill();
  if (spiky) {
    // jagged grin
    ctx.fillStyle = "#1b0524";
    ctx.beginPath();
    ctx.moveTo(74, 108);
    for (let i = 0; i <= 6; i++) {
      ctx.lineTo(74 + i * 18, i % 2 === 0 ? 120 : 106);
    }
    ctx.lineTo(182, 108);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSpikeGeometry(): THREE.IcosahedronGeometry {
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const spike = 1 + 0.42 * Math.abs(Math.sin(v.x * 7.3) * Math.sin(v.y * 5.1 + 1.7) * Math.sin(v.z * 6.1 + 0.6));
    v.multiplyScalar(spike);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

interface SharedAssets {
  bodyGeo: THREE.SphereGeometry;
  spikeGeo: THREE.IcosahedronGeometry;
  faceGeo: THREE.PlaneGeometry;
  footGeo: THREE.BoxGeometry;
  shadowGeo: THREE.PlaneGeometry;
  normMat: THREE.MeshStandardMaterial;
  tankMat: THREE.MeshStandardMaterial;
  spikeMat: THREE.MeshStandardMaterial;
  footMat: THREE.MeshStandardMaterial;
  faceMat: THREE.MeshBasicMaterial;
  faceSpikeMat: THREE.MeshBasicMaterial;
  shadowMat: THREE.MeshBasicMaterial;
  disposables: { dispose(): void }[];
}

function buildAssets(): SharedAssets {
  const disposables: { dispose(): void }[] = [];
  const t = <T extends { dispose(): void }>(x: T): T => {
    disposables.push(x);
    return x;
  };
  const faceTex = makeFaceTexture(false);
  const faceSpikeTex = makeFaceTexture(true);
  disposables.push({ dispose: () => faceTex.dispose() }, { dispose: () => faceSpikeTex.dispose() });
  const shadowTex = makeShadowTexture();
  disposables.push({ dispose: () => shadowTex.dispose() });

  return {
    bodyGeo: t(new THREE.SphereGeometry(1, 24, 18)),
    spikeGeo: t(makeSpikeGeometry()),
    faceGeo: t(new THREE.PlaneGeometry(1.1, 0.55)),
    footGeo: t(new THREE.BoxGeometry(0.34, 0.16, 0.55)),
    shadowGeo: t(new THREE.PlaneGeometry(1, 1)),
    normMat: t(new THREE.MeshStandardMaterial({ color: 0xff3d81, roughness: 0.32, metalness: 0.15, emissive: 0xff3d81, emissiveIntensity: 0.22 })),
    tankMat: t(new THREE.MeshStandardMaterial({ color: 0xff9f2f, roughness: 0.4, metalness: 0.2, emissive: 0xff9f2f, emissiveIntensity: 0.18 })),
    spikeMat: t(new THREE.MeshStandardMaterial({ color: 0xff2445, roughness: 0.5, metalness: 0.3, emissive: 0xff2445, emissiveIntensity: 0.32, flatShading: true })),
    footMat: t(new THREE.MeshStandardMaterial({ color: 0x2a0a36, roughness: 0.8 })),
    faceMat: t(new THREE.MeshBasicMaterial({ map: faceTex, transparent: true, depthWrite: false })),
    faceSpikeMat: t(new THREE.MeshBasicMaterial({ map: faceSpikeTex, transparent: true, depthWrite: false })),
    shadowMat: t(new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })),
    disposables,
  };
}

/* ---------------------------------------------------------------- goom */

const GR: Record<GoomType, { r: number; hp: number; hopH: number; hopS: number; self: number; home: number }> = {
  norm: { r: 0.56, hp: 1, hopH: 0.85, hopS: 7.5, self: 1.4, home: 1.5 },
  tank: { r: 0.86, hp: 2, hopH: 0.5, hopS: 5, self: 0.9, home: 1.1 },
  spike: { r: 0.55, hp: 1, hopH: 0.65, hopS: 9, self: 2.2, home: 2.4 },
};

export class Goom {
  readonly group = new THREE.Group();
  readonly type: GoomType;
  state: GoomState = "idle";
  hp = 1;
  r = 0.56;
  /** set true the frame this goom crossed the player plane (for near-miss) */
  passed = false;

  private body: THREE.Mesh;
  private shadow: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private footL: THREE.Mesh;
  private footR: THREE.Mesh;
  private hopPhase = 0;
  private squishT = 0;
  private hitScale = 1;
  private home = 1;
  private wobbleSeed: number;

  constructor(type: GoomType, assets: SharedAssets) {
    this.type = type;
    this.wobbleSeed = Math.random() * 10;

    const bodyMat = type === "tank" ? assets.tankMat : type === "spike" ? assets.spikeMat : assets.normMat;
    const geo = type === "spike" ? assets.spikeGeo : assets.bodyGeo;
    this.body = new THREE.Mesh(geo, bodyMat);
    this.body.scale.set(1, type === "spike" ? 1 : 0.85, 1);
    this.group.add(this.body);

    const face = new THREE.Mesh(assets.faceGeo, type === "spike" ? assets.faceSpikeMat : assets.faceMat);
    face.position.set(0, 0.12, type === "spike" ? 1.52 : 0.82);
    this.body.add(face);

    this.footL = new THREE.Mesh(assets.footGeo, assets.footMat);
    this.footR = new THREE.Mesh(assets.footGeo, assets.footMat);
    this.footL.position.set(-0.4, -0.78, 0.1);
    this.footR.position.set(0.4, -0.78, 0.1);
    if (type !== "spike") this.group.add(this.footL, this.footR);

    this.shadow = new THREE.Mesh(assets.shadowGeo, assets.shadowMat.clone());
    this.shadow.rotation.x = -Math.PI / 2;
    this.group.add(this.shadow);

    this.group.visible = false;
  }

  spawn(x: number, z: number) {
    const p = GR[this.type];
    this.state = "hop";
    this.hp = p.hp;
    this.r = p.r;
    this.hitScale = 1;
    this.home = p.home;
    this.passed = false;
    this.squishT = 0;
    this.hopPhase = Math.random() * Math.PI;
    this.group.position.set(x, p.r, z);
    this.group.scale.setScalar(p.r);
    this.group.rotation.set(0, 0, 0);
    this.group.visible = true;
  }

  get z() {
    return this.group.position.z;
  }
  get x() {
    return this.group.position.x;
  }

  /** One HP of stomp damage. Returns true when fully squished by this hit. */
  wound(): boolean {
    this.hp -= 1;
    if (this.hp <= 0) {
      this.state = "squish";
      this.squishT = 0;
      return true;
    }
    this.hitScale = 0.74; // tank shrinks on first hit
    this.home += 1.2;
    return false;
  }

  update(dt: number, worldSpeed: number, playerX: number, time: number) {
    if (this.state === "idle") return;
    const g = this.group;
    const p = GR[this.type];

    if (this.state === "squish") {
      this.squishT = Math.min(1, this.squishT + dt / 0.15);
      const e = 1 - Math.pow(1 - this.squishT, 2);
      g.scale.set(p.r * this.hitScale * (1 + e * 0.5), p.r * this.hitScale * Math.max(0.05, 1 - e), p.r * this.hitScale * (1 + e * 0.5));
      g.position.z += worldSpeed * dt * 1.6;
      if (this.squishT >= 1) this.despawn();
      return;
    }

    g.position.z += (worldSpeed + p.self) * dt;

    // gentle homing once close enough to care
    if (g.position.z > -26) {
      g.position.x += THREE.MathUtils.clamp(playerX - g.position.x, -1, 1) * this.home * dt;
      g.position.x = THREE.MathUtils.clamp(g.position.x, -4.1, 4.1);
    }

    // hop physics (visual arc, always above ground)
    this.hopPhase += dt * p.hopS;
    const s = Math.abs(Math.sin(this.hopPhase));
    const groundness = 1 - s;
    g.position.y = p.r + s * p.hopH;

    // squash & stretch + wobble
    const stretch = 1 + (s - 0.5) * 0.22;
    const wob = Math.sin(time * 6 + this.wobbleSeed) * 0.05;
    const target = p.r * this.hitScale;
    g.scale.set(target * (2 - stretch) * 0.5 + target * 0.5, target * stretch, target * (2 - stretch) * 0.5 + target * 0.5);
    g.rotation.z = wob;
    if (this.type === "spike") {
      g.rotation.y += dt * 3.2;
      g.rotation.x = Math.sin(time * 4 + this.wobbleSeed) * 0.25;
    }

    // feet flap
    this.footL.rotation.x = groundness * 0.9 - 0.2;
    this.footR.rotation.x = (1 - groundness) * 0.9 - 0.2;

    // blob shadow stays on the floor
    this.shadow.position.y = -g.position.y + 0.03;
    const sh = 1.15 - Math.min(0.5, s * 0.45);
    this.shadow.scale.setScalar(sh * 2.2);
    this.shadow.material.opacity = 0.85 - s * 0.4;
  }

  despawn() {
    this.state = "idle";
    this.group.visible = false;
  }
}

export class GoomPool {
  private all: Goom[] = [];
  private assets: SharedAssets;

  constructor(scene: THREE.Scene) {
    this.assets = buildAssets();
    const mk = (type: GoomType, n: number) => {
      for (let i = 0; i < n; i++) {
        const goom = new Goom(type, this.assets);
        scene.add(goom.group);
        this.all.push(goom);
      }
    };
    mk("norm", 14);
    mk("tank", 8);
    mk("spike", 8);
  }

  acquire(type: GoomType): Goom | null {
    for (const g of this.all) if (g.type === type && g.state === "idle") return g;
    return null;
  }

  active(): Goom[] {
    return this.all.filter((g) => g.state !== "idle");
  }

  clearAll() {
    for (const g of this.all) g.despawn();
  }

  dispose() {
    this.assets.disposables.forEach((d) => d.dispose());
  }
}

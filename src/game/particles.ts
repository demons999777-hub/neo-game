import * as THREE from "three";

/**
 * Pooled point-particle system: fixed-size typed arrays, ring-buffer cursor,
 * one THREE.Points draw call, additive blending, per-particle size/color via
 * a tiny ShaderMaterial. Fading is done by scaling color toward black.
 */
export class Particles {
  readonly points: THREE.Points;
  private cap: number;
  private pos: Float32Array;
  private col: Float32Array;
  private baseCol: Float32Array;
  private size: Float32Array;
  private baseSize: Float32Array;
  private vel: Float32Array;
  private life: Float32Array;
  private maxLife: Float32Array;
  private grav: Float32Array;
  private cursor = 0;
  private mat: THREE.ShaderMaterial;

  constructor(cap = 900) {
    this.cap = cap;
    this.pos = new Float32Array(cap * 3);
    this.col = new Float32Array(cap * 3);
    this.baseCol = new Float32Array(cap * 3);
    this.size = new Float32Array(cap);
    this.baseSize = new Float32Array(cap);
    this.vel = new Float32Array(cap * 3);
    this.life = new Float32Array(cap);
    this.maxLife = new Float32Array(cap).fill(1);
    this.grav = new Float32Array(cap);

    for (let i = 0; i < cap; i++) this.pos[i * 3 + 1] = -9999;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute("aColor", new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute("aSize", new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 4, -30), 500);

    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: makeGlowTexture() },
        uPixelRatio: { value: 1 },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aColor;
        attribute float aSize;
        uniform float uPixelRatio;
        varying vec3 vColor;
        void main() {
          vColor = aColor;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * uPixelRatio * (240.0 / max(1.0, -mv.z));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        varying vec3 vColor;
        void main() {
          vec4 tex = texture2D(uMap, gl_PointCoord);
          gl_FragColor = vec4(vColor * tex.rgb, 1.0);
        }
      `,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
    });

    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 10;
  }

  setPixelRatio(pr: number) {
    this.mat.uniforms.uPixelRatio.value = pr;
  }

  spawn(
    x: number,
    y: number,
    z: number,
    count: number,
    opts: {
      color: THREE.ColorRepresentation;
      color2?: THREE.ColorRepresentation;
      speed?: number;
      up?: number;
      spread?: number;
      size?: number;
      life?: number;
      gravity?: number;
    },
  ) {
    const c1 = new THREE.Color(opts.color);
    const c2 = new THREE.Color(opts.color2 ?? opts.color);
    const speed = opts.speed ?? 4;
    const up = opts.up ?? 2.5;
    const spread = opts.spread ?? 1;
    const psize = opts.size ?? 0.55;
    const plife = opts.life ?? 0.6;
    const grav = opts.gravity ?? 9;

    for (let n = 0; n < count; n++) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % this.cap;
      const i3 = i * 3;
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * speed;
      const mix = Math.random();

      this.pos[i3] = x;
      this.pos[i3 + 1] = y;
      this.pos[i3 + 2] = z;
      this.vel[i3] = Math.cos(a) * r * spread;
      this.vel[i3 + 1] = up * (0.3 + Math.random() * 0.9);
      this.vel[i3 + 2] = Math.sin(a) * r * spread + speed * 0.25;
      this.col[i3] = THREE.MathUtils.lerp(c1.r, c2.r, mix);
      this.col[i3 + 1] = THREE.MathUtils.lerp(c1.g, c2.g, mix);
      this.col[i3 + 2] = THREE.MathUtils.lerp(c1.b, c2.b, mix);
      this.baseCol[i3] = this.col[i3];
      this.baseCol[i3 + 1] = this.col[i3 + 1];
      this.baseCol[i3 + 2] = this.col[i3 + 2];
      this.size[i] = psize * (0.6 + Math.random() * 0.8);
      this.baseSize[i] = this.size[i];
      this.life[i] = this.maxLife[i] = plife * (0.6 + Math.random() * 0.7);
      this.grav[i] = grav;
    }
  }

  update(dt: number) {
    const { pos, vel, col, baseCol, size, baseSize, life, maxLife, grav, cap } = this;
    for (let i = 0; i < cap; i++) {
      if (life[i] <= 0) continue;
      life[i] -= dt;
      const i3 = i * 3;
      if (life[i] <= 0) {
        pos[i3 + 1] = -9999;
        size[i] = 0;
        continue;
      }
      vel[i3 + 1] -= grav[i] * dt;
      vel[i3] *= 1 - 2.2 * dt;
      vel[i3 + 2] *= 1 - 2.2 * dt;
      pos[i3] += vel[i3] * dt;
      pos[i3 + 1] += vel[i3 + 1] * dt;
      pos[i3 + 2] += vel[i3 + 2] * dt;
      const t = life[i] / maxLife[i];
      col[i3] = baseCol[i3] * t;
      col[i3 + 1] = baseCol[i3 + 1] * t;
      col[i3 + 2] = baseCol[i3 + 2] * t;
      size[i] = baseSize[i] * (0.4 + 0.6 * t);
    }
    (this.points.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
    (this.points.geometry.getAttribute("aColor") as THREE.BufferAttribute).needsUpdate = true;
    (this.points.geometry.getAttribute("aSize") as THREE.BufferAttribute).needsUpdate = true;
  }

  dispose() {
    this.points.geometry.dispose();
    this.mat.dispose();
    (this.mat.uniforms.uMap.value as THREE.Texture).dispose();
  }
}

/** Pool of expanding shockwave rings for stomp/KO feedback. */
export class Shockwaves {
  private rings: { mesh: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>; t: number; dur: number; from: number; to: number }[] = [];
  private cursor = 0;

  constructor(scene: THREE.Scene, pool = 10) {
    for (let i = 0; i < pool; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 40), mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      mesh.renderOrder = 9;
      scene.add(mesh);
      this.rings.push({ mesh, t: 1, dur: 0.45, from: 0.4, to: 3 });
    }
  }

  fire(x: number, y: number, z: number, color: THREE.ColorRepresentation, scale = 1, dur = 0.45) {
    const r = this.rings[this.cursor];
    this.cursor = (this.cursor + 1) % this.rings.length;
    r.mesh.visible = true;
    r.mesh.position.set(x, Math.max(0.06, y), z);
    (r.mesh.material as THREE.MeshBasicMaterial).color.set(color);
    r.t = 0;
    r.dur = dur;
    r.from = 0.4 * scale;
    r.to = 3.4 * scale;
  }

  update(dt: number) {
    for (const r of this.rings) {
      if (r.t >= 1) {
        if (r.mesh.visible) r.mesh.visible = false;
        continue;
      }
      r.t = Math.min(1, r.t + dt / r.dur);
      const e = 1 - Math.pow(1 - r.t, 3);
      const s = THREE.MathUtils.lerp(r.from, r.to, e);
      r.mesh.scale.set(s, s, 1);
      r.mesh.material.opacity = 0.85 * (1 - r.t);
    }
  }

  dispose() {
    for (const r of this.rings) {
      r.mesh.geometry.dispose();
      r.mesh.material.dispose();
    }
  }
}

/** Soft radial glow sprite used by the particle shader. */
export function makeGlowTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.35, "rgba(255,255,255,0.85)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

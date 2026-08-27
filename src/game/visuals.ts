import * as THREE from "three";

/* ------------------------------------------------------------------ textures */

export function makeGridTexture(): THREE.CanvasTexture {
  const S = 512;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#0c0222";
  ctx.fillRect(0, 0, S, S);
  const cell = S / 8;
  for (let i = 0; i <= 8; i++) {
    const hot = i % 4 === 0;
    ctx.strokeStyle = hot ? "rgba(255,47,152,0.55)" : "rgba(54,214,255,0.42)";
    ctx.lineWidth = hot ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(i * cell + 0.5, 0);
    ctx.lineTo(i * cell + 0.5, S);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i * cell + 0.5);
    ctx.lineTo(S, i * cell + 0.5);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function makeSkyTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 2;
  c.height = 512;
  const ctx = c.getContext("2d")!;
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, "#020010");
  g.addColorStop(0.36, "#15043e");
  g.addColorStop(0.5, "#46106b");
  g.addColorStop(0.56, "#ff3f8e");
  g.addColorStop(0.62, "#4a0e63");
  g.addColorStop(1, "#0e0333");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 2, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeSunTexture(): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(S / 2, S / 2, 8, S / 2, S / 2, S / 2);
  g.addColorStop(0, "#ffe9a3");
  g.addColorStop(0.45, "#ffb347");
  g.addColorStop(0.8, "#ff2f78");
  g.addColorStop(1, "rgba(255,47,120,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, S / 2 - 2, 0, Math.PI * 2);
  ctx.fill();
  // slits across the lower half — signature retro sun
  ctx.globalCompositeOperation = "destination-out";
  let y = S * 0.56;
  let h = 3;
  while (y < S) {
    ctx.fillRect(0, y, S, h);
    y += h + 15;
    h += 3.4;
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
  g.addColorStop(0, "rgba(2,0,12,0.85)");
  g.addColorStop(0.6, "rgba(2,0,12,0.5)");
  g.addColorStop(1, "rgba(2,0,12,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/* ------------------------------------------------------------- environment */

export interface Environment {
  gridTexture: THREE.CanvasTexture;
  posts: THREE.InstancedMesh[];
  disposables: { dispose(): void }[];
  update(dt: number, speed: number, time: number): void;
}

const POST_SPAN = 216;

export function buildEnvironment(scene: THREE.Scene): Environment {
  const disposables: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(x: T): T => {
    disposables.push(x);
    return x;
  };

  // sky dome
  const sky = new THREE.Mesh(
    track(new THREE.SphereGeometry(420, 24, 16)),
    track(new THREE.MeshBasicMaterial({ map: makeSkyTexture(), side: THREE.BackSide, fog: false, depthWrite: false })),
  );
  sky.renderOrder = -10;
  scene.add(sky);

  // retro sun
  const sun = new THREE.Mesh(
    track(new THREE.PlaneGeometry(64, 64)),
    track(
      new THREE.MeshBasicMaterial({
        map: makeSunTexture(),
        transparent: true,
        fog: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    ),
  );
  sun.position.set(0, 26, -190);
  sun.renderOrder = -9;
  scene.add(sun);

  // stars
  const starCount = 320;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 160 + Math.random() * 200;
    starPos[i * 3] = Math.cos(a) * r;
    starPos[i * 3 + 1] = 14 + Math.random() * 190;
    starPos[i * 3 + 2] = Math.sin(a) * r - 60;
  }
  const starGeo = track(new THREE.BufferGeometry());
  starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
  const stars = new THREE.Points(
    starGeo,
    track(
      new THREE.PointsMaterial({
        color: 0xbfe8ff,
        size: 1.5,
        sizeAttenuation: true,
        transparent: true,
        opacity: 0.85,
        fog: false,
        depthWrite: false,
      }),
    ),
  );
  scene.add(stars);

  // mountain ridges
  const ridge = (z: number, color: number, height: number, seed: number) => {
    const geo = track(new THREE.PlaneGeometry(640, height, 64, 1));
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      if (pos.getY(i) > 0) {
        const n =
          Math.abs(Math.sin(x * 0.021 + seed)) * 0.75 +
          Math.abs(Math.sin(x * 0.047 + seed * 2.7)) * 0.45 +
          Math.sin(x * 0.13) * 0.08;
        pos.setY(i, n * height + 1.5);
      } else {
        pos.setY(i, -4);
      }
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, track(new THREE.MeshBasicMaterial({ color, fog: true })));
    mesh.position.set(0, 0, z);
    scene.add(mesh);
  };
  ridge(-170, 0x1c0646, 26, 3.1);
  ridge(-120, 0x150338, 16, 8.4);

  // scrolling neon grid floor
  const gridTexture = makeGridTexture();
  gridTexture.repeat.set(10, 30);
  const floor = new THREE.Mesh(
    track(new THREE.PlaneGeometry(120, 300)),
    track(new THREE.MeshBasicMaterial({ map: gridTexture, fog: true })),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, -120);
  scene.add(floor);
  disposables.push({ dispose: () => gridTexture.dispose() });

  // glowing rails
  const railGeo = track(new THREE.BoxGeometry(0.16, 0.16, 260));
  const mkRail = (x: number, color: number) => {
    const rail = new THREE.Mesh(railGeo, track(new THREE.MeshBasicMaterial({ color, fog: true })));
    rail.position.set(x, 0.06, -110);
    scene.add(rail);
  };
  mkRail(-5.1, 0xff2f98);
  mkRail(5.1, 0x2bd6ff);

  // instanced energy posts — pure speed juice
  const posts: THREE.InstancedMesh[] = [];
  const mkPosts = (x: number, color: number) => {
    const geo = track(new THREE.BoxGeometry(0.12, 2.6, 0.12));
    const mat = track(new THREE.MeshBasicMaterial({ color, fog: true }));
    const im = new THREE.InstancedMesh(geo, mat, 26);
    im.frustumCulled = false;
    const d = new THREE.Object3D();
    for (let i = 0; i < 26; i++) {
      d.position.set(x + (x < 0 ? -0.6 : 0.6), 1.3, 16 - i * (POST_SPAN / 26));
      d.updateMatrix();
      im.setMatrixAt(i, d.matrix);
    }
    im.instanceMatrix.needsUpdate = true;
    scene.add(im);
    posts.push(im);
  };
  mkPosts(-5.6, 0xff2f98);
  mkPosts(5.6, 0x2bd6ff);

  const dummy = new THREE.Object3D();

  return {
    gridTexture,
    posts,
    disposables,
    update(dt: number, speed: number, time: number) {
      gridTexture.offset.y -= (speed * dt) / 10;
      sun.position.y = 26 + Math.sin(time * 0.35) * 0.6;
      for (const im of posts) {
        for (let i = 0; i < 26; i++) {
          im.getMatrixAt(i, dummy.matrix);
          dummy.matrix.decompose(dummy.position, dummy.quaternion, dummy.scale);
          dummy.position.z += speed * dt;
          if (dummy.position.z > 18) dummy.position.z -= POST_SPAN;
          dummy.updateMatrix();
          im.setMatrixAt(i, dummy.matrix);
        }
        im.instanceMatrix.needsUpdate = true;
      }
    },
  };
}

// Visual effects: particles, debris, shockwaves, tracers, shells, lightning, weather.
import * as THREE from 'three';
import { tex } from './textures.js';
import { makeJet } from './models.js';

const VS = `
attribute float size; attribute vec4 rgba; varying vec4 vC; uniform float uScale;
void main(){ vC = rgba; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * uScale / -mv.z; gl_Position = projectionMatrix * mv; }`;
const FS = `uniform sampler2D map; varying vec4 vC; void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vC.rgb * t.rgb, vC.a * t.a); if(gl_FragColor.a < 0.004) discard; }`;

class Particles {
  constructor(scene, n, map, additive) {
    this.n = n; this.i = 0;
    this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 4); this.size = new Float32Array(n);
    this.vel = new Float32Array(n * 3); this.life = new Float32Array(n); this.max = new Float32Array(n);
    this.s0 = new Float32Array(n); this.s1 = new Float32Array(n); this.c0 = new Float32Array(n * 3); this.c1 = new Float32Array(n * 3);
    this.grav = new Float32Array(n); this.drag = new Float32Array(n); this.a0 = new Float32Array(n);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('rgba', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: map }, uScale: { value: 400 } }, vertexShader: VS, fragmentShader: FS,
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.pts = new THREE.Points(g, this.mat); this.pts.frustumCulled = false; this.pts.renderOrder = additive ? 12 : 11;
    scene.add(this.pts); this.g = g;
  }
  spawn(x, y, z, vx, vy, vz, life, s0, s1, c0, c1, a0 = 1, grav = 0, drag = 0) {
    const i = this.i; this.i = (this.i + 1) % this.n;
    this.pos.set([x, y, z], i * 3); this.vel.set([vx, vy, vz], i * 3);
    this.life[i] = life; this.max[i] = life; this.s0[i] = s0; this.s1[i] = s1; this.a0[i] = a0;
    this.c0.set([c0.r, c0.g, c0.b], i * 3); this.c1.set([c1.r, c1.g, c1.b], i * 3); this.grav[i] = grav; this.drag[i] = drag;
  }
  update(dt) {
    const { pos, vel, life, max, col, size } = this;
    for (let i = 0; i < this.n; i++) {
      if (life[i] <= 0) { if (col[i * 4 + 3] !== 0) { col[i * 4 + 3] = 0; size[i] = 0; } continue; }
      life[i] -= dt; const k = 1 - Math.max(0, life[i]) / max[i];
      const d = Math.max(0, 1 - this.drag[i] * dt);
      vel[i * 3] *= d; vel[i * 3 + 1] = vel[i * 3 + 1] * d - this.grav[i] * dt; vel[i * 3 + 2] *= d;
      pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      if (pos[i * 3 + 1] < 0.02) { pos[i * 3 + 1] = 0.02; vel[i * 3 + 1] *= -0.3; }
      for (let c = 0; c < 3; c++) col[i * 4 + c] = this.c0[i * 3 + c] + (this.c1[i * 3 + c] - this.c0[i * 3 + c]) * k;
      col[i * 4 + 3] = this.a0[i] * (k < 0.1 ? k / 0.1 : 1 - (k - 0.1) / 0.9);
      size[i] = this.s0[i] + (this.s1[i] - this.s0[i]) * k;
    }
    this.g.attributes.position.needsUpdate = true; this.g.attributes.rgba.needsUpdate = true; this.g.attributes.size.needsUpdate = true;
  }
}

const C = (h) => new THREE.Color(h);
const WHITE = C(0xffffff), FIRE1 = C(0xfff1b0), FIRE2 = C(0xff5a10), SMOKE1 = C(0x55585e), SMOKE2 = C(0x2a2c30), DUST = C(0xb9a58a);

export class FX {
  constructor(scene, camera) {
    this.scene = scene; this.camera = camera;
    this.add = new Particles(scene, 2400, tex('soft'), true);
    this.smoke = new Particles(scene, 1400, tex('smoke'), false);
    this.items = []; this.shake = 0; this.flashScreen = 0;
    // debris
    this.debrisN = 180; this.debris = [];
    this.debrisMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.08, 0.1), new THREE.MeshStandardMaterial({ roughness: 0.7 }), this.debrisN);
    this.debrisMesh.castShadow = true; this.debrisMesh.frustumCulled = false; scene.add(this.debrisMesh);
    for (let i = 0; i < this.debrisN; i++) { this.debris.push({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3() }); this.debrisMesh.setColorAt(i, WHITE); }
    this.dm = new THREE.Object3D(); this.di = 0;
    // flash lights
    this.lights = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xffaa55, 0, 7, 1.6); scene.add(l); return { l, t: 0, max: 0 }; });
    this.li = 0;
    this.ringGeo = new THREE.RingGeometry(0.85, 1, 64).rotateX(-Math.PI / 2);
    this.tracerGeo = new THREE.CylinderGeometry(0.02, 0.02, 1, 4).translate(0, 0.5, 0).rotateX(Math.PI / 2);
    this.shellGeo = new THREE.SphereGeometry(0.1, 10, 8);
  }
  light(x, y, z, color, intensity, dur) {
    const L = this.lights[this.li]; this.li = (this.li + 1) % this.lights.length;
    L.l.position.set(x, y, z); L.l.color.set(color); L.t = dur; L.max = dur; L.peak = intensity;
  }
  ring(x, z, color, r0, r1, dur, y = 0.06, opacity = 0.9) {
    const m = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.scale.setScalar(r0); m.renderOrder = 10; this.scene.add(m);
    this.items.push({ m, t: 0, dur, upd: (k) => { m.scale.setScalar(r0 + (r1 - r0) * (1 - Math.pow(1 - k, 3))); m.material.opacity = opacity * (1 - k); } });
  }
  debrisBurst(x, y, z, color, n, speed = 4) {
    const c = C(color);
    for (let k = 0; k < n; k++) {
      const d = this.debris[this.di]; this.di = (this.di + 1) % this.debrisN;
      d.life = 1.4 + Math.random() * 0.8; d.p.set(x, y, z);
      const a = Math.random() * Math.PI * 2, s = speed * (0.4 + Math.random() * 0.8);
      d.v.set(Math.cos(a) * s, 3 + Math.random() * speed, Math.sin(a) * s); d.w.set(Math.random() * 12, Math.random() * 12, Math.random() * 12);
      this.debrisMesh.setColorAt(this.debris.indexOf(d), Math.random() < 0.5 ? c : C(0xdfe3ea));
    }
    this.debrisMesh.instanceColor.needsUpdate = true;
  }
  explosion(x, z, big = false, color = 0xff7a20) {
    const s = big ? 1.8 : 1;
    for (let i = 0; i < 40 * s; i++) {
      const a = Math.random() * 6.283, e = Math.random() * 1.2, v = (2 + Math.random() * 4) * s;
      this.add.spawn(x, 0.4, z, Math.cos(a) * v * Math.cos(e), Math.sin(e) * v + 1, Math.sin(a) * v * Math.cos(e), 0.35 + Math.random() * 0.5, 1.6 * s, 0.2, FIRE1, FIRE2, 1, 2, 2.5);
    }
    for (let i = 0; i < 24 * s; i++) {
      const a = Math.random() * 6.283, v = Math.random() * 1.8 * s;
      this.smoke.spawn(x + Math.cos(a) * 0.3, 0.4 + Math.random() * 0.6, z + Math.sin(a) * 0.3, Math.cos(a) * v, 0.8 + Math.random() * 1.5, Math.sin(a) * v, 1.6 + Math.random() * 1.4, 1.2 * s, 4.2 * s, SMOKE1, SMOKE2, 0.75, -0.2, 1.2);
    }
    for (let i = 0; i < 30 * s; i++) { const a = Math.random() * 6.283, v = 4 + Math.random() * 7; this.add.spawn(x, 0.3, z, Math.cos(a) * v, 2 + Math.random() * 6, Math.sin(a) * v, 0.6 + Math.random() * 0.5, 0.18, 0.05, FIRE1, C(0xff9a40), 1, 9, 0.8); }
    this.ring(x, z, color, 0.3, big ? 5 : 2.6, 0.7, 0.08);
    this.debrisBurst(x, 0.4, z, 0x3a3a3a, big ? 22 : 8, big ? 6 : 4);
    this.light(x, 1.5, z, 0xff8a3a, big ? 60 : 25, 0.5);
    this.shake = Math.max(this.shake, big ? 0.55 : 0.18);
  }
  capture(x, z, color, top, boss) {
    const c = C(color);
    this.ring(x, z, color, 0.4, boss ? 7 : 3.4, 0.9, 0.08, 1);
    this.ring(x, z, 0xffffff, 0.2, boss ? 4 : 2, 0.5, 0.1, 0.8);
    for (let i = 0; i < 70; i++) {
      const a = Math.random() * 6.283, v = 2 + Math.random() * 5;
      this.add.spawn(x, top * 0.6, z, Math.cos(a) * v, 2 + Math.random() * 5, Math.sin(a) * v, 0.7 + Math.random() * 0.7, 0.35, 0.05, WHITE, c, 1, 6, 1.5);
    }
    for (let i = 0; i < 18; i++) { const a = Math.random() * 6.283; this.smoke.spawn(x + Math.cos(a) * 0.9, 0.2, z + Math.sin(a) * 0.9, Math.cos(a) * 1.5, 0.3, Math.sin(a) * 1.5, 1.4, 0.9, 2.6, this.dust || DUST, this.dust || DUST, 0.4, 0, 1.5); }
    // light column
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.9, 8, 24, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    col.position.set(x, 4, z); this.scene.add(col);
    this.items.push({ m: col, t: 0, dur: 0.8, upd: k => { col.scale.set(1 - k * 0.7, 1 + k, 1 - k * 0.7); col.material.opacity = 0.55 * (1 - k); }, dispose: true });
    this.debrisBurst(x, top * 0.5, z, color, boss ? 40 : 12, boss ? 7 : 4.5);
    this.light(x, 2.5, z, color, boss ? 80 : 30, 0.7);
    this.shake = Math.max(this.shake, boss ? 0.8 : 0.12);
  }
  tracer(from, to, color) {
    const d = from.distanceTo(to);
    const m = new THREE.Mesh(this.tracerGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.copy(from); m.lookAt(to); m.scale.set(1.6, 1.6, d); this.scene.add(m);
    this.items.push({ m, t: 0, dur: 0.14, upd: k => { m.material.opacity = 1 - k; } });
    for (let i = 0; i < 5; i++) this.add.spawn(to.x, to.y, to.z, (Math.random() - 0.5) * 3, Math.random() * 3, (Math.random() - 0.5) * 3, 0.25, 0.22, 0.02, WHITE, C(color), 1, 6);
    this.add.spawn(from.x, from.y, from.z, 0, 0, 0, 0.1, 0.8, 0.2, WHITE, C(color), 1);
  }
  shell(from, to, dur, color = 0xffb347) {
    const m = new THREE.Mesh(this.shellGeo, new THREE.MeshBasicMaterial({ color })); this.scene.add(m);
    const h = 2.5 + from.distanceTo(to) * 0.35, p = new THREE.Vector3();
    this.items.push({ m, t: 0, dur, upd: (k) => {
      p.lerpVectors(from, to, k); p.y += Math.sin(k * Math.PI) * h; m.position.copy(p);
      this.smoke.spawn(p.x, p.y, p.z, 0, 0.2, 0, 0.8, 0.25, 0.9, C(0x9a9a9a), C(0x555555), 0.5);
      this.add.spawn(p.x, p.y, p.z, 0, 0, 0, 0.12, 0.6, 0.1, FIRE1, FIRE2, 1);
    } });
  }
  lightning(x, z, top) {
    const pts = []; let px = x + (Math.random() - 0.5) * 3, pz = z - 3;
    for (let y = 18; y > top; y -= 1.2) { pts.push(new THREE.Vector3(px, y, pz)); px += (Math.random() - 0.5) * 0.9; pz += (z - pz) * 0.2 + (Math.random() - 0.5) * 0.4; }
    pts.push(new THREE.Vector3(x, top, z));
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    const m = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xd8ecff, transparent: true, blending: THREE.AdditiveBlending }));
    this.scene.add(m);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.06, 4), new THREE.MeshBasicMaterial({ color: 0xaad4ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.scene.add(tube);
    this.items.push({ m, t: 0, dur: 0.35, upd: k => { m.material.opacity = (Math.random() > 0.4 ? 1 : 0.2) * (1 - k); } , dispose: true });
    this.items.push({ m: tube, t: 0, dur: 0.35, upd: k => { tube.material.opacity = (Math.random() > 0.3 ? 1 : 0.1) * (1 - k); }, dispose: true });
    for (let i = 0; i < 40; i++) { const a = Math.random() * 6.283, v = 2 + Math.random() * 5; this.add.spawn(x, top, z, Math.cos(a) * v, Math.random() * 5, Math.sin(a) * v, 0.5, 0.25, 0.03, WHITE, C(0x7fc4ff), 1, 8); }
    this.light(x, top + 2, z, 0xbfe0ff, 90, 0.35);
    this.flashScreen = 0.5; this.shake = Math.max(this.shake, 0.25);
  }
  jet(x, z, color) {
    const jet = makeJet(); this.scene.add(jet);
    const from = new THREE.Vector3(x - 14, 6, z + 10), to = new THREE.Vector3(x + 14, 6, z - 10);
    jet.lookAt(to.clone().sub(from).add(jet.position));
    const dir = to.clone().sub(from).normalize();
    this.items.push({ m: jet, t: 0, dur: 2.4, upd: k => {
      jet.position.lerpVectors(from, to, k); jet.lookAt(jet.position.clone().add(dir));
      this.add.spawn(jet.position.x - dir.x * 0.9, jet.position.y, jet.position.z - dir.z * 0.9, 0, 0, 0, 0.15, 0.7, 0.1, WHITE, C(0xffa040), 1);
      this.smoke.spawn(jet.position.x - dir.x, jet.position.y, jet.position.z - dir.z, 0, 0, 0, 1.0, 0.2, 0.8, C(0xdddddd), C(0xffffff), 0.35);
    } });
    this.ring(x, z, color, 2.6, 2.7, 1.3, 0.07, 0.9);
  }
  iceStorm(x, z) {
    this.ring(x, z, 0x9fd8ff, 0.5, 4.6, 1.2, 0.1, 1);
    for (let i = 0; i < 160; i++) { const a = Math.random() * 6.283, r = Math.random() * 4.5; this.add.spawn(x + Math.cos(a) * r, 0.2 + Math.random() * 2.5, z + Math.sin(a) * r, -Math.sin(a) * 2, -0.5, Math.cos(a) * 2, 1.2 + Math.random(), 0.35, 0.1, WHITE, C(0x8fc8ff), 1); }
    this.light(x, 2, z, 0x9fd8ff, 50, 1.0);
  }
  sparkle(x, y, z, color, n = 30) {
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, r = Math.random() * 0.9; this.add.spawn(x + Math.cos(a) * r, y + Math.random() * 0.4, z + Math.sin(a) * r, 0, 1.5 + Math.random() * 2, 0, 1 + Math.random() * 0.5, 0.3, 0.05, WHITE, C(color), 1); }
  }
  clash(x, z) {
    for (let i = 0; i < 6; i++) this.add.spawn(x, 0.3, z, (Math.random() - 0.5) * 3, Math.random() * 2.5, (Math.random() - 0.5) * 3, 0.3, 0.22, 0.02, WHITE, C(0xffd080), 1, 5);
    this.smoke.spawn(x, 0.15, z, 0, 0.3, 0, 0.6, 0.3, 0.9, this.dust || DUST, this.dust || DUST, 0.3);
  }
  lavaBurst(x, z) {
    for (let i = 0; i < 60; i++) { const a = Math.random() * 6.283, v = 1 + Math.random() * 3; this.add.spawn(x + Math.cos(a) * 0.6, 0.3, z + Math.sin(a) * 0.6, Math.cos(a) * v, 4 + Math.random() * 5, Math.sin(a) * v, 1.2, 0.45, 0.1, C(0xffe08a), C(0xff3a00), 1, 9); }
    this.explosion(x, z, false, 0xff4a00);
  }
  chimney(p) { this.smoke.spawn(p.x + (Math.random() - 0.5) * 0.05, p.y, p.z, 0.15 + Math.random() * 0.15, 0.7 + Math.random() * 0.3, -0.05, 2.6, 0.25, 1.4, C(0x8a8d93), C(0xb8bcc2), 0.45, -0.05, 0.2); }
  update(dt) {
    this.add.update(dt); this.smoke.update(dt);
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i]; it.t += dt; const k = Math.min(1, it.t / it.dur); it.upd(k);
      if (k >= 1) { this.scene.remove(it.m); if (it.m.material && it.m.material.dispose) it.m.material.dispose(); if (it.dispose && it.m.geometry) it.m.geometry.dispose(); this.items.splice(i, 1); }
    }
    let any = false;
    for (let i = 0; i < this.debrisN; i++) {
      const d = this.debris[i];
      if (d.life <= 0) { this.dm.scale.setScalar(0); } else {
        any = true; d.life -= dt; d.v.y -= 14 * dt; d.p.addScaledVector(d.v, dt);
        if (d.p.y < 0.05) { d.p.y = 0.05; d.v.multiplyScalar(0.45); d.v.y = Math.abs(d.v.y) * 0.4; }
        d.r.x += d.w.x * dt; d.r.y += d.w.y * dt; this.dm.position.copy(d.p); this.dm.rotation.copy(d.r); this.dm.scale.setScalar(Math.min(1, d.life * 2));
      }
      this.dm.updateMatrix(); this.debrisMesh.setMatrixAt(i, this.dm.matrix);
    }
    if (any || this._dirty) this.debrisMesh.instanceMatrix.needsUpdate = true; this._dirty = any;
    for (const L of this.lights) { if (L.t > 0) { L.t -= dt; L.l.intensity = L.peak * Math.max(0, L.t / L.max); } else L.l.intensity = 0; }
    this.shake = Math.max(0, this.shake - dt * 1.6);
    this.flashScreen = Math.max(0, this.flashScreen - dt * 2.5);
  }
}

// Weather particles animated fully on the GPU
export class Weather {
  constructor(scene) {
    const N = 3500, pos = new Float32Array(N * 3), seed = new Float32Array(N);
    for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - 0.5) * 34; pos[i * 3 + 1] = Math.random() * 18; pos[i * 3 + 2] = (Math.random() - 0.5) * 44; seed[i] = Math.random(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    this.u = { time: { value: 0 }, fall: { value: 8 }, wind: { value: 0 }, sz: { value: 1 }, color: { value: new THREE.Color(0xffffff) }, opacity: { value: 0 }, streak: { value: 0 }, uScale: { value: 400 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false,
      vertexShader: `attribute float seed; uniform float time, fall, wind, sz, uScale; varying float vS;
        void main(){ vec3 p = position; p.y = mod(p.y - time * fall * (0.7 + seed * 0.6), 18.0);
          p.x = mod(p.x + 17.0 + time * wind * (0.6 + seed) + sin(time * 1.3 + seed * 30.0) * 0.4 * (1.0 - min(1.0, fall / 6.0)), 34.0) - 17.0;
          vS = seed; vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_PointSize = sz * (0.6 + seed * 0.8) * uScale / -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 color; uniform float opacity, streak; varying float vS;
        void main(){ vec2 c = gl_PointCoord - 0.5; float d = streak > 0.5 ? (abs(c.x) * 9.0 + abs(c.y) * 1.1) : length(c) * 2.0;
          float a = smoothstep(1.0, 0.2, d) * opacity * (0.5 + vS * 0.5); if (a < 0.01) discard; gl_FragColor = vec4(color, a); }`,
    });
    this.pts = new THREE.Points(g, mat); this.pts.frustumCulled = false; this.pts.renderOrder = 13; scene.add(this.pts);
    this.target = { opacity: 0 };
  }
  set(kind) {
    const u = this.u;
    const P = {
      clear: [0, 8, 0, 1, 0xffffff, 0], fog: [0.0, 1, 0.3, 1, 0xffffff, 0], night: [0.0, 1, 0, 1, 0xffffff, 0],
      snow: [0.85, 1.6, 1.2, 1.1, 0xffffff, 0], storm: [0.55, 22, -3, 3.2, 0xb8c8e0, 1], sandstorm: [0.7, 0.8, 9, 0.9, 0xe2b27a, 0],
      ember: [0.8, -0.8, 0.6, 0.55, 0xff7a2a, 0],
    }[kind] || [0, 8, 0, 1, 0xffffff, 0];
    this.target.opacity = P[0]; u.fall.value = P[1]; u.wind.value = P[2]; u.sz.value = P[3]; u.color.value.set(P[4]); u.streak.value = P[5];
  }
  update(dt) { this.u.time.value += dt; this.u.opacity.value += (this.target.opacity - this.u.opacity.value) * Math.min(1, dt * 1.5); }
}

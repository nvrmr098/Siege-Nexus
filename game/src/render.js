// Scene, world building, sync from simulation, post-processing.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { FACTIONS, BTYPES, SKINS } from './data.js';
import { tex, fbm } from './textures.js';
import { makeBuilding, troopGeos, makeCommander, propGeos, mats, teamMats } from './models.js';
import { FX, Weather } from './fx.js';

export const PALETTES = {
  grass: { skyTop: 0x4fa8ff, skyBot: 0xd6ecff, fog: 0xb9d9ef, fogD: 0.0045, sun: 0xfff0d8, sunI: 3.2, hemiS: 0xcfe8ff, hemiG: 0x58733a, hemiI: 1.15, g1: 0x7fd34a, g2: 0x5fb835, g3: 0x9ae05c, rim: 0xe8c98e, deep: 0x3c7a3a, sea: 'water', seaC: 0x2b97d6, exposure: 1.0, tint: [1.02, 1.0, 0.97], road: 'road_grass', props: ['pine', 'round', 'rock', 'crate', 'barrel', 'tire'] },
  desert: { skyTop: 0x6fa8de, skyBot: 0xf2d2a2, fog: 0xd9b07a, fogD: 0.005, sun: 0xffe3b8, sunI: 2.7, hemiS: 0xffe8c8, hemiG: 0x8a5a2a, hemiI: 0.9, g1: 0xd9a76a, g2: 0xc99352, g3: 0xe3b87e, rim: 0xb55e32, deep: 0xa0532a, sea: 'dunes', seaC: 0xd9a865, exposure: 1.0, tint: [1.05, 1.0, 0.93], road: 'road_desert', props: ['cactus', 'rock', 'crate', 'barrel', 'dead'] },
  ice: { skyTop: 0x8cc2ee, skyBot: 0xeef7ff, fog: 0xcfe2f0, fogD: 0.0055, sun: 0xf2f7ff, sunI: 2.3, hemiS: 0xe6f2ff, hemiG: 0x7a96ad, hemiI: 1.0, g1: 0xa9d4ea, g2: 0x8cc3df, g3: 0xdcecf6, rim: 0xffffff, deep: 0x9cc6dc, sea: 'icewater', seaC: 0x2f6f96, exposure: 1.0, tint: [0.97, 1.0, 1.05], road: 'road_ice', props: ['snowpine', 'rock', 'crystal', 'snowman', 'crate'] },
  volcano: { skyTop: 0x1b0c10, skyBot: 0x6b2814, fog: 0x3b1a14, fogD: 0.009, sun: 0xffa070, sunI: 2.6, hemiS: 0xff9a70, hemiG: 0x3a1c14, hemiI: 1.1, g1: 0x463d3b, g2: 0x352f2f, g3: 0x5a4a44, rim: 0x2a2222, deep: 0x1a1515, sea: 'lava', seaC: 0xff4a00, exposure: 1.05, tint: [1.08, 0.98, 0.92], road: 'road_volcano', props: ['spike', 'dead', 'rock', 'barrel'] },
  city: { skyTop: 0x050811, skyBot: 0x18234a, fog: 0x0b1124, fogD: 0.008, sun: 0x9db8ff, sunI: 1.6, hemiS: 0x6b7fba, hemiG: 0x151826, hemiI: 1.0, g1: 0x262b38, g2: 0x1e222d, g3: 0x313748, rim: 0x14171f, deep: 0x0d0f15, sea: 'canal', seaC: 0x0a1630, exposure: 1.1, tint: [0.95, 1.0, 1.08], road: 'road_city', props: ['lamp', 'crate', 'barrel', 'tire'] },
};
const BS = 1.32;
const PAL_BY_WORLD = ['grass', 'desert', 'ice', 'volcano', 'city'];

const GradeShader = {
  uniforms: { tDiffuse: { value: null }, tint: { value: new THREE.Vector3(1, 1, 1) }, vig: { value: 0.32 }, sat: { value: 1.18 }, flash: { value: 0 }, time: { value: 0 }, chroma: { value: 0.0012 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec3 tint; uniform float vig, sat, flash, time, chroma; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
    void main(){ vec2 d = vUv - 0.5; float r = dot(d,d);
      vec3 c; c.r = texture2D(tDiffuse, vUv + d * chroma * 4.0).r; c.g = texture2D(tDiffuse, vUv).g; c.b = texture2D(tDiffuse, vUv - d * chroma * 4.0).b;
      c = clamp(c, 0.0, 64.0); if (c.r != c.r || c.g != c.g || c.b != c.b) c = vec3(0.0); float l = dot(c, vec3(0.2126,0.7152,0.0722)); c = mix(vec3(l), c, sat); c *= tint;
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.18);
      c *= 1.0 - vig * smoothstep(0.08, 0.6, r);
      c += (h(vUv * 900.0 + time) - 0.5) * 0.018;
      c = mix(c, vec3(1.0), flash);
      gl_FragColor = vec4(c, 1.0); }`,
};

function waterNormalTex() {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); const img = g.createImageData(S, S);
  const H = (x, y) => fbm(x / 22, y / 22, 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = H((x + 1) % S, y) - H((x - 1 + S) % S, y), dy = H(x, (y + 1) % S) - H(x, (y - 1 + S) % S);
    const i = (y * S + x) * 4; img.data[i] = 128 + dx * 600; img.data[i + 1] = 128 + dy * 600; img.data[i + 2] = 255; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function lavaTex() {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); const img = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const n = fbm(x / 26, y / 26, 5), v = Math.pow(Math.max(0, 1 - Math.abs(n - 0.5) * 4.2), 2.2); const i = (y * S + x) * 4;
    img.data[i] = 255 * Math.min(1, 0.25 + v); img.data[i + 1] = 255 * v * 0.55; img.data[i + 2] = 255 * v * 0.1; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    this.r.outputColorSpace = THREE.SRGBColorSpace;
    this.r.toneMapping = THREE.ACESFilmicToneMapping;
    this.r.shadowMap.enabled = true; this.r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.5, 220);
    this.scene = new THREE.Scene();
    this.pmrem = new THREE.PMREMGenerator(this.r);
    this.quality = 'high';
    this.time = 0; this.zoom = 1; this.pan = new THREE.Vector2(0, 0);
    this.labelsEl = document.getElementById('labels');
    this.raycaster = new THREE.Raycaster(); this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.camMode = 'game'; this.intro = 0;
    this.waterNorm = waterNormalTex(); this.lavaMap = lavaTex();
    this.resize();
  }

  setQuality(q) {
    this.quality = q;
    const dpr = window.devicePixelRatio || 1;
    this.r.setPixelRatio(Math.min(dpr, q === 'ultra' ? 2.0 : q === 'high' ? 1.5 : 1.1));
    this.shadowSize = q === 'ultra' ? 2048 : q === 'high' ? 2048 : 1024;
    if (this.sun) { this.sun.shadow.mapSize.set(this.shadowSize, this.shadowSize); if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; } }
    this.buildComposer();
    this.resize();
  }
  buildComposer() {
    const size = this.r.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: this.quality === 'medium' ? 0 : 4 });
    if (this.composer) this.composer.dispose();
    this.composer = new EffectComposer(this.r, rt);
    this.renderPass = new RenderPass(this.scene, this.camera); this.composer.addPass(this.renderPass);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.38, 0.5, 0.92);
    this.bloom.enabled = this.quality !== 'medium'; this.composer.addPass(this.bloom);
    this.grade = new ShaderPass(GradeShader); this.composer.addPass(this.grade);
    this.composer.addPass(new OutputPass());
  }
  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.W = w; this.H = h;
    this.r.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    if (this.composer) this.composer.setSize(w, h);
    if (this.fx) { const s = h * this.r.getPixelRatio() * 0.5 / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)); this.fx.add.mat.uniforms.uScale.value = s * 0.16; this.fx.smoke.mat.uniforms.uScale.value = s * 0.16; this.weather.u.uScale.value = s * 0.03; }
  }

  // ---------------- level ----------------
  clear() {
    this.scene.traverse(o => { if (o.geometry && o.userData.own) o.geometry.dispose(); });
    this.scene.clear();
    this.labelsEl.innerHTML = '';
    this.blds = []; this.roadsV = []; this.links = new Map();
  }

  build(level, sim, opts = {}) {
    this.clear();
    this.level = level; this.sim = sim; this.opts = opts;
    const palKey = opts.palette || PAL_BY_WORLD[level.world]; const P = this.pal = PALETTES[palKey]; this.palKey = palKey;
    const skin = SKINS.find(s => s.id === opts.skin) || SKINS[0];
    this.colors = { neutral: FACTIONS.neutral.color, player: skin.color, iron: FACTIONS.iron.color, ember: FACTIONS.ember.color, frost: FACTIONS.frost.color };
    this.css = { neutral: FACTIONS.neutral.css, player: skin.css, iron: FACTIONS.iron.css, ember: FACTIONS.ember.css, frost: FACTIONS.frost.css };
    const S = this.scene;
    S.background = new THREE.Color(P.fog);
    S.fog = new THREE.FogExp2(P.fog, P.fogD);
    this.envFromSky(P);
    // lights
    this.hemi = new THREE.HemisphereLight(P.hemiS, P.hemiG, P.hemiI); S.add(this.hemi);
    this.sun = new THREE.DirectionalLight(P.sun, P.sunI); this.sun.position.set(-9, 22, 12); this.sun.castShadow = true;
    const sc = this.sun.shadow.camera; sc.left = -15; sc.right = 15; sc.top = 20; sc.bottom = -20; sc.near = 1; sc.far = 60;
    this.sun.shadow.mapSize.set(this.shadowSize || 2048, this.shadowSize || 2048); this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.03; this.sun.shadow.radius = 3;
    S.add(this.sun); S.add(this.sun.target);
    this.rim = new THREE.DirectionalLight(palKey === 'city' ? 0xff4fd8 : 0x9fc4ff, palKey === 'city' ? 0.9 : 0.35); this.rim.position.set(10, 6, -14); S.add(this.rim);
    this.base = { fogD: P.fogD, sunI: P.sunI, hemiI: P.hemiI, exposure: P.exposure };
    this.terrain(P);
    this.decorate(P);
    // roads
    this.roadsV = sim.roads.map(r => this.makeRoad(r));
    // buildings
    this.blds = sim.buildings.map(b => this.makeBld(b));
    // troops
    const tg = troopGeos(), N = 900;
    const im = (g, m) => { const o = new THREE.InstancedMesh(g, m, N); o.castShadow = true; o.frustumCulled = false; o.count = 0; S.add(o); return o; };
    const tm = new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.05 });
    this.tBody = im(tg.body, tm); this.tHead = im(tg.head, new THREE.MeshStandardMaterial({ color: 0xf1c7a1, roughness: 0.6 }));
    this.tGear = im(tg.gear, new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.5 }));
    this.tHull = im(tg.hull, new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.35 })); this.tTread = im(tg.treads, mats().gun);
    this.tCarrot = im(tg.carrot, new THREE.MeshStandardMaterial({ color: 0xff7a1c, roughness: 0.5 })); this.tLeaf = im(tg.leaf, new THREE.MeshStandardMaterial({ color: 0x3fbf3a, roughness: 0.6 }));
    for (const o of [this.tBody, this.tGear, this.tHull, this.tCarrot]) { o.setColorAt(0, new THREE.Color()); }
    this.dummy = new THREE.Object3D(); this.tmpC = new THREE.Color();
    // commander + aura
    this.cmdObj = makeCommander(this.colors.player); S.add(this.cmdObj);
    this.aura = new THREE.Mesh(new THREE.CircleGeometry(1, 96).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 }, color: { value: new THREE.Color(0xffd15a) }, op: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform float time, op; uniform vec3 color; varying vec2 vUv; void main(){ vec2 d = vUv - 0.5; float r = length(d) * 2.0; float a = atan(d.y, d.x);
        float rim = smoothstep(0.9, 0.985, r) * smoothstep(1.0, 0.985, r); float dash = step(0.5, fract(a * 6.0 / 3.14159 + time * 0.3)) * smoothstep(0.82, 0.86, r) * smoothstep(0.9, 0.86, r);
        float fill = 0.06 * smoothstep(1.0, 0.2, r) + 0.05 * (0.5 + 0.5 * sin(r * 18.0 - time * 3.0)) * smoothstep(1.0, 0.5, r);
        gl_FragColor = vec4(color, (rim * 0.9 + dash * 0.5 + fill) * op); }`,
    }));
    this.aura.position.y = 0.05; this.aura.renderOrder = 9; S.add(this.aura);
    this.moveMark = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.42, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd15a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.moveMark.position.y = 0.06; S.add(this.moveMark);
    // selection & drag preview
    this.selRing = new THREE.Mesh(new THREE.RingGeometry(1.25, 1.45, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.selRing.visible = false; S.add(this.selRing);
    this.dragLine = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, -0.5), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, map: tex('chevron'), blending: THREE.AdditiveBlending, depthWrite: false }));
    this.dragLine.material.map = tex('chevron').clone(); this.dragLine.material.map.wrapS = this.dragLine.material.map.wrapT = THREE.RepeatWrapping; this.dragLine.material.map.needsUpdate = true;
    this.dragLine.visible = false; this.dragLine.position.y = 0.12; S.add(this.dragLine);
    this.targetRings = [];
    // fx
    this.fx = new FX(S, this.camera); this.fx.dust = new THREE.Color({ grass: 0xc8b89a, desert: 0xd2a56e, ice: 0xeef6ff, volcano: 0x4a4040, city: 0x5a6070 }[palKey]); this.weather = new Weather(S);
    this.curWeather = sim.weather; this.weather.set(this.weatherVisual(sim.weather));
    this.weatherBlend = 0; this.ambientT = 0;
    this.frame(); this.resize();
    this.intro = opts.intro ? 0 : 1;
  }

  envFromSky(P) {
    const es = new THREE.Scene();
    const sky = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { a: { value: new THREE.Color(P.skyTop) }, b: { value: new THREE.Color(P.skyBot) }, g: { value: new THREE.Color(P.hemiG) } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 a,b,g; varying vec3 vP; void main(){ float h = vP.y; vec3 c = h > 0.0 ? mix(b, a, pow(h, 0.6)) : mix(b, g, min(1.0, -h * 3.0)); gl_FragColor = vec4(c * 1.2, 1.0); }' }));
    es.add(sky);
    const sun = new THREE.Mesh(new THREE.SphereGeometry(4, 16, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(P.sun).multiplyScalar(8) })); sun.position.set(-18, 40, 24); es.add(sun);
    const rt = this.pmrem.fromScene(es, 0.03);
    this.scene.environment = rt.texture; this.scene.environmentIntensity = this.palKey === 'city' ? 0.5 : 0.75;
  }

  terrain(P) {
    const S = this.scene, seg = 220, size = 96;
    const g = new THREE.PlaneGeometry(size, size, seg, seg).rotateX(-Math.PI / 2);
    const pos = g.attributes.position, col = new Float32Array(pos.count * 3);
    const c1 = new THREE.Color(P.g1), c2 = new THREE.Color(P.g2), c3 = new THREE.Color(P.g3), rim = new THREE.Color(P.rim), deep = new THREE.Color(P.deep), tmp = new THREE.Color();
    const sea = P.sea;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const ex = Math.abs(x) - 10.6, ez = Math.abs(z) - 16.6;
      const e = ex > 0 && ez > 0 ? Math.hypot(ex, ez) : Math.max(ex, ez); // signed distance to the play rectangle
      const n = fbm(x * 0.13 + 50, z * 0.13 + 50, 5), n2 = fbm(x * 0.6, z * 0.6, 3);
      let y = 0;
      if (e > 0) {
        if (sea === 'dunes') y = Math.min(1, e / 6) * (1.5 + n * 4.5) + Math.sin(x * 0.35 + n * 3) * 0.4 * Math.min(1, e / 3);
        else if (sea === 'canal') y = -Math.min(1, e / 1.0) * 0.9;
        else { y = -Math.min(1, e / 2.6) * 1.6; if (e > 4) y += Math.max(0, n - 0.46) * 16 * Math.min(1, (e - 4) / 5); }
        if (e < 1.4 && sea !== 'canal') y += Math.sin(Math.min(1, e / 1.4) * Math.PI) * 0.35 * (0.6 + n);
      } else y = (n2 - 0.5) * 0.06 + (e > -1.5 ? Math.sin((e + 1.5) / 1.5 * Math.PI / 2) * 0.12 : 0);
      pos.setY(i, y);
      // color
      const mixA = THREE.MathUtils.clamp(n * 1.6 - 0.3, 0, 1);
      tmp.copy(c1).lerp(c2, mixA).lerp(c3, Math.max(0, n2 - 0.55) * 1.4);
      if (e > -0.6) tmp.lerp(rim, THREE.MathUtils.clamp((e + 0.6) / 1.2, 0, 1));
      if (y < -0.2) tmp.lerp(deep, THREE.MathUtils.clamp(-y / 1.2, 0, 1));
      if (y > 0.9) tmp.lerp(sea === 'water' ? new THREE.Color(0xd9724e) : sea === 'icewater' ? new THREE.Color(0xffffff) : rim, THREE.MathUtils.clamp((y - 0.9) / 1.5, 0, 0.9));
      const sh = 0.92 + n2 * 0.16; col[i * 3] = tmp.r * sh; col[i * 3 + 1] = tmp.g * sh; col[i * 3 + 2] = tmp.b * sh;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
    const isIce = this.palKey === 'ice';
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: isIce ? 0.55 : 0.92, metalness: 0 });
    if (!isIce && this.palKey !== 'city') { m.bumpMap = tex('grain'); m.bumpScale = 1.2; }
    const ground = new THREE.Mesh(g, m); ground.receiveShadow = true; ground.userData.own = true; S.add(ground); this.ground = ground;
    if (isIce) { // glossy crack overlay on the frozen lake
      const cr = new THREE.Mesh(new THREE.PlaneGeometry(22, 34).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex('cracks'), transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }));
      cr.position.y = 0.012; S.add(cr);
    }
    if (this.palKey === 'city') { // neon street grid
      const c = document.createElement('canvas'); c.width = c.height = 256; const gx = c.getContext('2d');
      gx.fillStyle = '#000'; gx.fillRect(0, 0, 256, 256); gx.strokeStyle = 'rgba(60,200,255,0.9)'; gx.lineWidth = 2; gx.strokeRect(1, 1, 254, 254);
      gx.strokeStyle = 'rgba(255,60,200,0.35)'; gx.beginPath(); gx.moveTo(128, 0); gx.lineTo(128, 256); gx.moveTo(0, 128); gx.lineTo(256, 128); gx.stroke();
      const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(5.5, 8.5);
      const grid = new THREE.Mesh(new THREE.PlaneGeometry(22, 34).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
      grid.position.y = 0.015; S.add(grid);
    }
    // sea surface
    this.seaMesh = null;
    if (sea === 'water' || sea === 'icewater' || sea === 'canal') {
      const wm = new THREE.MeshPhysicalMaterial({ color: P.seaC, roughness: sea === 'icewater' ? 0.12 : 0.06, metalness: 0.0, normalMap: this.waterNorm, normalScale: new THREE.Vector2(0.35, 0.35), transparent: true, opacity: 0.9, clearcoat: 1, clearcoatRoughness: 0.05 });
      wm.normalMap.repeat.set(10, 10);
      const w = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), wm); w.position.y = -0.32; w.receiveShadow = true; S.add(w); this.seaMesh = w;
      if (sea === 'icewater') { const pg = propGeos(); const fl = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1.1, 0.25, 7), mats().ice, 26); const d = new THREE.Object3D(); for (let i = 0; i < 26; i++) { const a = Math.random() * 6.28, r = 20 + Math.random() * 14; d.position.set(Math.cos(a) * r * 0.75, -0.25, Math.sin(a) * r); d.scale.set(0.8 + Math.random() * 1.8, 1, 0.8 + Math.random() * 1.8); d.rotation.y = Math.random() * 6; d.updateMatrix(); fl.setMatrixAt(i, d.matrix); } S.add(fl); }
    } else if (sea === 'lava') {
      const lm = new THREE.MeshStandardMaterial({ color: 0x220600, emissive: 0xff5a10, emissiveIntensity: 2.4, emissiveMap: this.lavaMap, roughness: 0.6 });
      lm.emissiveMap.repeat.set(6, 6);
      const w = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), lm); w.position.y = -0.45; S.add(w); this.seaMesh = w;
      this.lavaLight = new THREE.PointLight(0xff5a1a, 30, 30, 1.5); this.lavaLight.position.set(0, 3, -19); S.add(this.lavaLight);
    }
    if (this.palKey === 'city') this.skyline();
  }

  skyline() {
    const S = this.scene, N = 90, g = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const wt = tex('windows').clone(); wt.needsUpdate = true; wt.repeat.set(2, 4);
    const m = new THREE.MeshStandardMaterial({ color: 0x151a28, roughness: 0.4, metalness: 0.6, emissive: 0xffffff, emissiveMap: wt, emissiveIntensity: 1.6 });
    const im = new THREE.InstancedMesh(g, m, N); const d = new THREE.Object3D();
    for (let i = 0; i < N; i++) {
      let x, z; do { x = (Math.random() - 0.5) * 70; z = (Math.random() - 0.5) * 80; } while (Math.abs(x) < 15 && Math.abs(z) < 21);
      const h = 3 + Math.random() * 14 * (Math.abs(z) > 25 || Math.abs(x) > 22 ? 1.6 : 0.7);
      d.position.set(x, -0.5, z); d.scale.set(1.8 + Math.random() * 2.5, h, 1.8 + Math.random() * 2.5); d.updateMatrix(); im.setMatrixAt(i, d.matrix);
    }
    im.castShadow = false; S.add(im);
    // neon signs
    const cols = [0xff3fd2, 0x3fe0ff, 0xffd23f, 0x7cff6b];
    for (let i = 0; i < 18; i++) {
      const s = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.5), new THREE.MeshBasicMaterial({ color: new THREE.Color(cols[i % 4]).multiplyScalar(2.5), side: THREE.DoubleSide }));
      let x, z; do { x = (Math.random() - 0.5) * 50; z = (Math.random() - 0.5) * 60; } while (Math.abs(x) < 14 && Math.abs(z) < 20);
      s.position.set(x, 2 + Math.random() * 6, z); s.lookAt(0, s.position.y, 0); S.add(s);
    }
  }

  decorate(P) {
    const S = this.scene, pg = propGeos(), sim = this.sim, d = new THREE.Object3D();
    const segDist = (x, z) => {
      let m = 1e9;
      for (const r of sim.roads) {
        const A = sim.buildings[r.a], B = sim.buildings[r.b];
        if (r.tunnel) { m = Math.min(m, Math.hypot(x - A.x, z - A.z), Math.hypot(x - B.x, z - B.z)); continue; }
        const vx = B.x - A.x, vz = B.z - A.z, t = Math.max(0, Math.min(1, ((x - A.x) * vx + (z - A.z) * vz) / (vx * vx + vz * vz)));
        m = Math.min(m, Math.hypot(x - A.x - vx * t, z - A.z - vz * t));
      }
      for (const b of sim.buildings) m = Math.min(m, Math.hypot(x - b.x, z - b.z) - 1.0);
      return m;
    };
    const kinds = P.props, per = {};
    kinds.forEach(k => per[k] = []);
    let seed = 1; const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 1400; i++) {
      const x = (R() - 0.5) * 40, z = (R() - 0.5) * 50;
      const ex = Math.abs(x) - 10.6, ez = Math.abs(z) - 16.6, e = Math.max(ex, ez);
      if (P.sea !== 'dunes' && e > 0.8) continue; // in water
      const inside = e < -1.2;
      if (inside && R() > 0.14) continue;
      const sd = segDist(x, z); if (sd < (inside ? 1.4 : 0.9)) continue;
      let k = kinds[Math.floor(R() * kinds.length)];
      if (inside) { const small = kinds.filter(q => ['rock', 'crate', 'barrel', 'tire', 'crystal', 'snowman'].includes(q)); k = small[Math.floor(R() * small.length)] || 'rock'; }
      if (!inside) k = R() < 0.7 ? kinds[0] : kinds[Math.floor(R() * Math.min(3, kinds.length))];
      per[k].push([x, this.groundY(x, z), z, 0.7 + R() * 0.7, R() * 6.28]);
    }
    const ice = this.palKey === 'ice';
    for (const k of kinds) {
      const arr = per[k]; if (!arr.length) continue;
      const mat = k === 'crystal' ? mats().ice : (['round', 'snowman', 'barrel'].includes(k) ? mats().vegSmooth : mats().veg);
      const im = new THREE.InstancedMesh(pg[k], mat, arr.length);
      arr.forEach((a, i) => { d.position.set(a[0], a[1], a[2]); d.scale.setScalar(a[3] * (k === 'pine' || k === 'snowpine' ? 1.25 : 1)); d.rotation.set(0, a[4], 0); d.updateMatrix(); im.setMatrixAt(i, d.matrix); });
      im.castShadow = true; im.receiveShadow = true; S.add(im);
    }
    if (ice) { // ice blocks walls like the reference style
      const ib = new THREE.InstancedMesh(new THREE.BoxGeometry(0.7, 0.55, 0.7).translate(0, 0.27, 0), mats().ice, 40); let n = 0;
      for (let i = 0; i < 400 && n < 40; i++) { const x = (R() - 0.5) * 20, z = (R() - 0.5) * 32; if (segDist(x, z) < 1.3) continue; d.position.set(x, 0, z); d.rotation.set(0, R() * 0.4, 0); d.scale.setScalar(0.8 + R() * 0.5); d.updateMatrix(); ib.setMatrixAt(n++, d.matrix); }
      ib.count = n; ib.castShadow = true; S.add(ib);
    }
  }
  groundY(x, z) { // approximate the terrain height
    const ex = Math.abs(x) - 10.6, ez = Math.abs(z) - 16.6, e = Math.max(ex, ez);
    if (e <= 0) return 0;
    const n = fbm(x * 0.13 + 50, z * 0.13 + 50, 5);
    if (this.pal.sea === 'dunes') return Math.min(1, e / 6) * (1.5 + n * 4.5);
    let y = -Math.min(1, e / 2.6) * 1.6; if (e < 1.4) y += Math.sin(Math.min(1, e / 1.4) * Math.PI) * 0.35 * (0.6 + n);
    return y;
  }

  // ---------------- roads ----------------
  makeRoad(r) {
    const S = this.scene, sim = this.sim, A = sim.buildings[r.a], B = sim.buildings[r.b];
    const grp = new THREE.Group(); S.add(grp);
    const dx = B.x - A.x, dz = B.z - A.z, len = Math.hypot(dx, dz), ang = Math.atan2(dx, dz);
    const v = { r, grp, len, ang, mid: new THREE.Vector3((A.x + B.x) / 2, 0, (A.z + B.z) / 2) };
    this.fillRoad(v);
    return v;
  }
  fillRoad(v) {
    const { r, grp, len, ang } = v; grp.clear();
    const sim = this.sim, A = sim.buildings[r.a];
    const t = (r.tunnel ? tex('road_tunnel') : tex(this.pal.road)).clone(); t.needsUpdate = true;
    const mat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.85, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, opacity: r.tunnel ? 0.55 : 1 });
    const piece = (s0, s1) => {
      const L = s1 - s0; const g = new THREE.PlaneGeometry(r.tunnel ? 0.7 : 1.1, L).rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(g, mat.clone()); m.material.map = t.clone(); m.material.map.needsUpdate = true; m.material.map.repeat.set(1, L / 2.2);
      m.userData.own = true;
      m.position.set(A.x + Math.sin(ang) * (s0 + L / 2), 0.025, A.z + Math.cos(ang) * (s0 + L / 2)); m.rotation.y = ang; m.receiveShadow = true; grp.add(m);
    };
    if (r.broken) {
      const g0 = len / 2 - 0.7, g1 = len / 2 + 0.7; piece(0, g0); piece(g1, len);
      const ch = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x0a0806, transparent: true, opacity: 0.8 }));
      ch.position.set(v.mid.x, 0.02, v.mid.z); ch.rotation.y = ang; grp.add(ch);
      const pl = new THREE.BoxGeometry(0.9, 0.06, 0.16);
      for (let i = 0; i < 4; i++) { const p = new THREE.Mesh(pl, mats().wood); p.position.set(v.mid.x + (Math.random() - 0.5) * 1.2, 0.05, v.mid.z + (Math.random() - 0.5) * 1.2); p.rotation.set(Math.random() * 0.4, Math.random() * 3, Math.random() * 0.4); p.castShadow = true; grp.add(p); }
      if (!v.label) {
        v.label = document.createElement('div'); v.label.className = 'repair'; v.label.innerHTML = '<svg viewBox="0 0 24 24"><path d="M22.7 19l-9.1-9.1c.9-2.3.4-5-1.5-6.9-2-2-5-2.4-7.4-1.3L9 6 6 9 1.6 4.7C.4 7.1.9 10.1 2.9 12.1c1.9 1.9 4.6 2.4 6.9 1.5l9.1 9.1c.4.4 1 .4 1.4 0l2.3-2.3c.5-.4.5-1.1.1-1.4z"/></svg><b>12</b>';
        v.label.dataset.road = r.id; this.labelsEl.appendChild(v.label);
      }
    } else {
      piece(0, len);
      if (v.label) { v.label.remove(); v.label = null; }
    }
    if (r.tunnel) { // tunnel portals
      const arch = new THREE.TorusGeometry(0.42, 0.12, 8, 16, Math.PI);
      for (const s of [1.15, len - 1.15]) { const p = new THREE.Mesh(arch, mats().rock); p.position.set(A.x + Math.sin(ang) * s, 0, A.z + Math.cos(ang) * s); p.rotation.y = ang + Math.PI / 2; p.castShadow = true; grp.add(p); const h = new THREE.Mesh(new THREE.CircleGeometry(0.32, 16, 0, Math.PI), mats().dark); h.position.copy(p.position); h.rotation.y = p.rotation.y; grp.add(h); }
    }
    v.crack = null;
  }

  // ---------------- buildings ----------------
  makeBld(b) {
    const S = this.scene, v = { id: b.id, key: '', grp: null, pop: 1 };
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex('blob'), transparent: true, depthWrite: false, opacity: 0.85 }));
    blob.position.set(b.x, 0.03, b.z); blob.scale.setScalar((b.type === 'titan' ? 6 : b.type === 'fortress' ? 4.4 : 3.2) * 1.25); blob.renderOrder = 2; S.add(blob); v.blob = blob;
    // range disc for towers
    const def = BTYPES[b.type];
    if (def.range && b.type !== 'artillery') {
      v.range = new THREE.Mesh(new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: { color: { value: new THREE.Color(0xffffff) }, op: { value: 0.0 } }, transparent: true, depthWrite: false,
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: 'uniform vec3 color; uniform float op; varying vec2 vUv; void main(){ float r = length(vUv - 0.5) * 2.0; float a = 0.10 + smoothstep(0.93, 0.99, r) * 0.55; a *= smoothstep(1.0, 0.99, r); gl_FragColor = vec4(color, a * op); }' }));
      v.range.position.set(b.x, 0.04, b.z); v.range.renderOrder = 3; S.add(v.range);
    }
    v.shield = new THREE.Mesh(new THREE.SphereGeometry(2.1, 32, 16), new THREE.ShaderMaterial({ uniforms: { t: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec3 vN; varying vec3 vV; varying float vY; void main(){ vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.0); vV = normalize(-mv.xyz); vY = position.y; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform float t; varying vec3 vN; varying vec3 vV; varying float vY; void main(){ float f = pow(1.0 - abs(dot(vN, vV)), 2.5); float hex = 0.5 + 0.5 * sin(vY * 14.0 - t * 4.0); gl_FragColor = vec4(vec3(0.35,0.9,1.0), (f * 0.9 + hex * 0.08) ); }' }));
    v.shield.position.set(b.x, 0.6, b.z); v.shield.visible = false; S.add(v.shield);
    // label
    const el = document.createElement('div'); el.className = 'blabel';
    el.innerHTML = '<div class="bl-n"></div><div class="bl-pips"></div><div class="bl-ic"></div>';
    this.labelsEl.appendChild(el); v.el = el; v.nEl = el.children[0]; v.pEl = el.children[1]; v.iEl = el.children[2];
    v.lastText = ''; v.lastPips = '';
    this.refreshBld(v, b);
    return v;
  }
  refreshBld(v, b) {
    const key = b.type + b.level + b.owner + (b.lightsOff ? 'off' : '');
    if (key === v.key) return;
    const first = !v.key; v.key = key;
    if (v.grp) this.scene.remove(v.grp);
    const g = makeBuilding(b.type, b.level, this.colors[b.owner]);
    g.userData.s = BS * (b.type === 'titan' ? 1.15 : 1); g.scale.setScalar(g.userData.s);
    g.position.set(b.x, 0, b.z);
    if (b.lightsOff) g.traverse(o => { if (o.material === mats().window) o.material = mats().windowOff; });
    this.scene.add(g); v.grp = g; v.ud = g.userData;
    if (!first) v.pop = 0;
    if (v.range) v.range.material.uniforms.color.value.set(b.owner === 'neutral' ? 0xffffff : this.colors[b.owner]);
    v.el.style.setProperty('--tc', this.css[b.owner]);
    v.el.dataset.owner = b.owner;
  }

  // ---------------- per-frame sync ----------------
  frame() {
    const c = this.camera, aspect = this.W / this.H;
    const vfov = THREE.MathUtils.degToRad(c.fov), hfov = 2 * Math.atan(Math.tan(vfov / 2) * aspect);
    const pitch = THREE.MathUtils.degToRad(57);
    const distW = 11.6 / Math.tan(hfov / 2), distH = 19.5 / Math.tan(vfov / 2) * 0.86;
    this.baseDist = Math.max(distW * 0.86, distH * 0.9);
    this.pitch = pitch;
  }
  placeCamera(dt) {
    const c = this.camera, sh = this.fx ? this.fx.shake : 0;
    if (this.camMode === 'manual') { /* camera driven externally */ }
    else if (this.camMode === 'orbit') {
      const a = this.time * 0.06, d = this.baseDist * 0.78;
      c.position.set(Math.sin(a) * d * 0.55, d * 0.62, Math.cos(a) * d * 0.55 + 4);
      c.lookAt(0, 0, -1);
    } else if (this.camMode === 'victory') {
      const a = this.time * 0.15, d = this.baseDist * 0.7;
      c.position.set(Math.sin(a) * d * 0.5, d * 0.55, Math.cos(a) * d * 0.5);
      c.lookAt(0, 0, 0);
    } else {
      this.intro = Math.min(1, this.intro + dt / 2.6);
      const k = 1 - Math.pow(1 - this.intro, 3);
      const d = this.baseDist / this.zoom * (1 + (1 - k) * 0.65);
      const pitch = this.pitch + (1 - k) * 0.35, yaw = (1 - k) * -0.9;
      const tx = this.pan.x, tz = 0.9 + this.pan.y;
      c.position.set(tx + Math.sin(yaw) * Math.cos(pitch) * d, Math.sin(pitch) * d, tz + Math.cos(yaw) * Math.cos(pitch) * d);
      c.lookAt(tx, 0, tz);
    }
    if (sh > 0) { c.position.x += (Math.random() - 0.5) * sh; c.position.y += (Math.random() - 0.5) * sh; c.position.z += (Math.random() - 0.5) * sh; }
  }

  weatherVisual(w) { return w === 'clear' && this.palKey === 'volcano' ? 'ember' : w; }

  update(dt, sim, ui = {}) {
    this.time += dt; const T = this.time;
    const P = this.pal;
    // weather & lighting blend
    const w = sim.weather;
    if (w !== this.curWeather) { this.curWeather = w; this.weather.set(this.weatherVisual(w)); }
    const night = w === 'night' || this.palKey === 'city';
    const tgt = {
      fogD: P.fogD * ({ fog: 4.2, sandstorm: 3.2, snow: 1.5, storm: 1.8, night: 1.3 }[w] || 1),
      sunI: P.sunI * ({ fog: 0.6, sandstorm: 0.7, snow: 0.75, storm: 0.5, night: this.palKey === 'city' ? 1 : 0.35 }[w] || 1),
      hemiI: P.hemiI * ({ storm: 0.65, night: this.palKey === 'city' ? 1 : 0.5 }[w] || 1),
      win: night ? 3.2 : (w === 'storm' ? 1.6 : 0.35),
      fogC: new THREE.Color(P.fog).lerp(new THREE.Color({ sandstorm: 0xd9a45f, storm: 0x5a6470, night: 0x0a0f22, snow: 0xc9dceb, fog: 0xdfe6ea }[w] || P.fog), w === 'clear' ? 0 : 0.6),
    };
    const kk = Math.min(1, dt * 0.8);
    this.scene.fog.density += (tgt.fogD - this.scene.fog.density) * kk;
    this.scene.fog.color.lerp(tgt.fogC, kk); this.scene.background.copy(this.scene.fog.color);
    this.sun.intensity += (tgt.sunI - this.sun.intensity) * kk;
    this.hemi.intensity += (tgt.hemiI - this.hemi.intensity) * kk;
    const M = mats(); M.window.emissiveIntensity += (tgt.win - M.window.emissiveIntensity) * kk;
    this.sun.position.set(-9 + Math.sin(T * 0.01) * 2, 22, 12);

    // events -> effects
    const out = [];
    for (const e of sim.events) { this.handleEvent(e, sim); out.push(e); }
    sim.events.length = 0;

    // buildings
    const tmpV = new THREE.Vector3();
    for (let i = 0; i < sim.buildings.length; i++) {
      const b = sim.buildings[i], v = this.blds[i];
      this.refreshBld(v, b);
      if (v.pop < 1) { v.pop = Math.min(1, v.pop + dt * 2.2); const k = v.pop, s = 1 + Math.sin(k * Math.PI) * 0.25 * (1 - k) + (k < 0.15 ? -0.3 * (1 - k / 0.15) : 0); v.grp.scale.setScalar(s * v.ud.s); }
      const ud = v.ud;
      if (ud.smoke.length && b.owner !== 'neutral' && Math.random() < dt * 3) this.fx.chimney(tmpV.copy(ud.smoke[Math.floor(Math.random() * ud.smoke.length)]).multiplyScalar(ud.s).add(v.grp.position));
      if (ud.flag) ud.flag.rotation.y = Math.sin(T * 3 + i) * 0.35;
      if (ud.legs.length) { ud.body.position.y = 1.55 + Math.sin(T * 1.6) * 0.08; ud.legs.forEach((l, k) => l.rotation.y = Math.sin(T * 1.6 + k * 1.57) * 0.12); ud.core.scale.setScalar(1 + Math.sin(T * 4) * 0.08); }
      if (ud.turret && v.aim !== undefined) { const d = v.aim - ud.turret.rotation.y; ud.turret.rotation.y += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * 6); }
      if (ud.barrel) ud.barrel.position.z = -Math.max(0, (v.recoil || 0)); if (v.recoil) v.recoil = Math.max(0, v.recoil - dt * 1.5);
      if (v.range) { const own = b.owner !== 'neutral'; const r = BTYPES[b.type].range[b.level] * (sim.weather === 'sandstorm' ? 0.6 : 1); v.range.scale.setScalar(r); v.range.material.uniforms.op.value = own ? (b.disabledUntil > sim.time ? 0.15 : 0.8) : 0.25; }
      v.shield.visible = b.shieldUntil > sim.time; if (v.shield.visible) v.shield.material.uniforms.t.value = T;
      if (b.disabledUntil > sim.time && Math.random() < dt * 10) this.fx.add.spawn(b.x + (Math.random() - 0.5), ud.top * 0.8, b.z + (Math.random() - 0.5), 0, 1, 0, 0.3, 0.25, 0.02, new THREE.Color(1, 1, 1), new THREE.Color(0x66b3ff), 1);
      if (b.frozenUntil > sim.time && Math.random() < dt * 6) this.fx.add.spawn(b.x + (Math.random() - 0.5) * 2, Math.random() * 2, b.z + (Math.random() - 0.5) * 2, 0, 0.3, 0, 0.8, 0.25, 0.05, new THREE.Color(1, 1, 1), new THREE.Color(0x9fd8ff), 1);
      // label
      const hidden = sim.hiddenForPlayer(b);
      const txt = hidden ? '?' : String(Math.floor(b.count));
      if (txt !== v.lastText) { v.nEl.textContent = txt; v.lastText = txt; }
      const maxL = sim.maxLinks(b); const boost = b.owner === 'player' && sim.inAura(b), siege = sim.sieged(b); const pips = (b.owner === 'neutral' ? '' : `${maxL}:${b.links.length}:${b.level}:${b.evolved}`) + boost + siege;
      if (pips !== v.lastPips) {
        v.lastPips = pips; let h = '';
        if (b.owner !== 'neutral') for (let k = 0; k < maxL; k++) h += `<i class="${k < b.links.length ? 'on' : ''}"></i>`;
        v.pEl.innerHTML = h;
        v.iEl.innerHTML = (b.evolved ? '<span class="ev">' + '★'.repeat(b.evolved) + '</span>' : '') + (boost ? '<span class="bx">x2</span>' : '') + (siege ? '<span class="sg">SIEGE</span>' : '');
      }
      v.el.classList.toggle('dark', !!b.lightsOff);
      v.el.classList.toggle('boss', !!b.boss);
      tmpV.set(b.x, ud.top * v.grp.scale.y + 0.15, b.z).project(this.camera);
      v.el.style.transform = `translate(${(tmpV.x * 0.5 + 0.5) * this.W}px,${(-tmpV.y * 0.5 + 0.5) * this.H}px) translate(-50%,-100%)`;
    }
    // roads: broken label positions, cracks
    for (const rv of this.roadsV) {
      const r = rv.r;
      if (!!r.broken !== !!rv.wasBroken) { rv.wasBroken = r.broken; this.fillRoad(rv); }
      if (rv.label) { tmpV.set(rv.mid.x, 0.4, rv.mid.z).project(this.camera); rv.label.style.transform = `translate(${(tmpV.x * 0.5 + 0.5) * this.W}px,${(-tmpV.y * 0.5 + 0.5) * this.H}px) translate(-50%,-50%)`; }
      const cracked = r.crackedUntil > sim.time;
      rv.grp.children.forEach(m => { if (m.material && m.material.color && m.material.map) m.material.color.setHex(cracked ? 0x5a7f9a : 0xffffff); });
      if (cracked && Math.random() < dt * 8) { const u = Math.random(); const A = sim.buildings[r.a], B = sim.buildings[r.b]; this.fx.add.spawn(A.x + (B.x - A.x) * u, 0.1, A.z + (B.z - A.z) * u, 0, 1.5, 0, 0.6, 0.25, 0.05, new THREE.Color(0xffffff), new THREE.Color(0x6fc2ff), 0.8, 3); }
    }
    this.syncLinks(sim);
    this.syncTroops(sim, T);
    // commander
    const cm = sim.cmd; this.cmdObj.position.set(cm.x, 0, cm.z);
    const hero = this.cmdObj.userData.hero; hero.position.y = 0.12 + (cm.moving ? Math.abs(Math.sin(T * 10)) * 0.06 : Math.sin(T * 2) * 0.02);
    if (cm.moving) hero.rotation.y = Math.atan2(cm.tx - cm.x, cm.tz - cm.z);
    this.cmdObj.userData.star.rotation.y = T * 2; this.cmdObj.userData.star.position.y = 1.12 + Math.sin(T * 3) * 0.05;
    this.cmdObj.userData.cape.rotation.x = 0.25 + (cm.moving ? 0.5 : Math.sin(T * 2) * 0.08);
    this.aura.position.x = cm.x; this.aura.position.z = cm.z; this.aura.scale.setScalar(sim.auraR); this.aura.material.uniforms.time.value = T;
    this.moveMark.visible = cm.moving; this.moveMark.position.set(cm.tx, 0.06, cm.tz); this.moveMark.scale.setScalar(1 + Math.sin(T * 8) * 0.15);
    // ambient particles
    if (this.palKey === 'volcano' && Math.random() < dt * 20) this.fx.add.spawn((Math.random() - 0.5) * 24, 0.2, (Math.random() - 0.5) * 34, (Math.random() - 0.5) * 0.4, 0.6 + Math.random(), 0, 3, 0.18, 0.05, new THREE.Color(0xffc060), new THREE.Color(0xff3000), 0.9);
    if (this.palKey === 'grass' && Math.random() < dt * 3) this.fx.add.spawn((Math.random() - 0.5) * 20, 0.4 + Math.random(), (Math.random() - 0.5) * 30, (Math.random() - 0.5) * 0.3, 0.1, (Math.random() - 0.5) * 0.3, 4, 0.12, 0.12, new THREE.Color(0xfff7c0), new THREE.Color(0xfff7c0), 0.6);
    if (this.seaMesh) { const m = this.seaMesh.material; if (m.normalMap) { m.normalMap.offset.x = T * 0.012; m.normalMap.offset.y = T * 0.008; } if (m.emissiveMap) { m.emissiveMap.offset.x = T * 0.006; m.emissiveMap.offset.y = Math.sin(T * 0.2) * 0.02; m.emissiveIntensity = 2.2 + Math.sin(T * 1.3) * 0.4; } }
    if (this.lavaLight) this.lavaLight.intensity = 26 + Math.sin(T * 2.1) * 6;
    // selection ring
    if (ui.sel != null) { const b = sim.buildings[ui.sel]; this.selRing.visible = true; this.selRing.position.set(b.x, 0.07, b.z); this.selRing.scale.setScalar(b.type === 'titan' || b.type === 'fortress' ? 1.4 : 1); this.selRing.material.opacity = 0.6 + Math.sin(T * 6) * 0.25; this.selRing.material.color.set(this.colors.player); } else this.selRing.visible = false;
    if (ui.drag) {
      const a = ui.drag.from, b = ui.drag.to; const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz);
      this.dragLine.visible = L > 0.3; this.dragLine.position.set(a.x, 0.12, a.z); this.dragLine.rotation.y = Math.atan2(dx, dz) + Math.PI; this.dragLine.scale.set(0.7, 1, L);
      this.dragLine.material.map.repeat.set(1, L / 0.7); this.dragLine.material.map.offset.y = -T * 2; this.dragLine.material.color.set(ui.drag.valid ? 0x7dffb0 : 0xffffff);
    } else this.dragLine.visible = false;
    this.fx.update(dt); this.weather.update(dt);
    if (this.grade) { this.grade.uniforms.time.value = T % 100; this.grade.uniforms.flash.value = this.fx.flashScreen * 0.6; this.grade.uniforms.tint.value.set(...P.tint); }
    this.r.toneMappingExposure = P.exposure;
    this.placeCamera(dt);
    return out;
  }

  syncLinks(sim) {
    const seen = new Set();
    for (const b of sim.buildings) for (const to of b.links) {
      const key = b.id + '>' + to; seen.add(key);
      let lv = this.links.get(key);
      if (!lv || lv.owner !== b.owner) {
        if (lv) this.scene.remove(lv.m);
        const B = sim.buildings[to], dx = B.x - b.x, dz = B.z - b.z, L = Math.hypot(dx, dz);
        const t = tex('chevron').clone(); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, L / 0.75);
        const m = new THREE.Mesh(new THREE.PlaneGeometry(0.72, L).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(this.colors[b.owner]).lerp(new THREE.Color(0xffffff), 0.55).multiplyScalar(1.3), transparent: true, opacity: 0.95, depthWrite: false }));
        const back = sim.buildings[to].links.includes(b.id) ? 1 : 0;
        const off = 0.0;
        m.position.set((b.x + B.x) / 2, 0.09, (b.z + B.z) / 2); m.rotation.y = Math.atan2(dx, dz) + Math.PI; m.renderOrder = 6;
        m.userData.own = true; this.scene.add(m);
        const rt = tex(this.pal.road).clone(); rt.needsUpdate = true; rt.wrapS = rt.wrapT = THREE.RepeatWrapping; rt.repeat.set(1, L / 2.2);
        const under = new THREE.Mesh(new THREE.PlaneGeometry(1.05, L).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: rt, roughness: 0.85, transparent: true, depthWrite: false }));
        under.position.y = -0.065; under.receiveShadow = true; under.renderOrder = 4; m.add(under);
        const edge = new THREE.Mesh(new THREE.PlaneGeometry(1.15, L).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: this.colors[b.owner], transparent: true, opacity: 0.45, depthWrite: false }));
        edge.position.y = -0.07; edge.renderOrder = 3; m.add(edge);
        lv = { m, owner: b.owner, t, L }; this.links.set(key, lv);
        lv.born = this.time;
      }
      lv.t.offset.y = -this.time * 1.8;
      const k = Math.min(1, (this.time - lv.born) * 3); lv.m.material.opacity = 0.95 * k;
    }
    for (const [k, lv] of this.links) if (!seen.has(k)) { this.scene.remove(lv.m); lv.m.geometry.dispose(); this.links.delete(k); }
  }

  syncTroops(sim, T) {
    const d = this.dummy, col = this.tmpC; let ni = 0, nt = 0, nc = 0;
    const carrots = this.opts.troopSkin === 'carrot';
    for (const t of sim.troops) {
      if (!t.alive) continue;
      const r = sim.roads[t.road], p = sim.troopPos(t);
      const A = sim.buildings[r.a], B = sim.buildings[r.b];
      let dx = (B.x - A.x) / r.len, dz = (B.z - A.z) / r.len; if (t.dir < 0) { dx = -dx; dz = -dz; }
      const lat = t.lane * 0.2 + 0.14; // right-hand traffic
      const x = p.x - dz * lat, z = p.z + dx * lat;
      let y = 0, s = 1;
      if (r.tunnel) { const e = Math.min(t.d, r.len - t.d); if (e > 1.5) continue; y = -Math.max(0, (e - 1.1)) * 1.5; }
      const frozen = t.frozenUntil > sim.time;
      const ang = Math.atan2(dx, dz);
      if (t.kind === 'tank') {
        if (nt >= 900) continue;
        d.position.set(x, y, z); d.rotation.set(0, ang, 0); d.scale.setScalar(1.45); d.updateMatrix();
        this.tHull.setMatrixAt(nt, d.matrix); this.tTread.setMatrixAt(nt, d.matrix);
        col.set(this.colors[t.owner]); if (frozen) col.set(0xbfe8ff); this.tHull.setColorAt(nt, col); nt++;
      } else {
        const elite = t.kind === 'elite'; s = elite ? 1.35 : 1;
        const bob = frozen ? 0 : Math.abs(Math.sin(T * 11 + t.id)) * 0.05;
        d.position.set(x, y + bob, z); d.rotation.set(frozen ? 0 : Math.sin(T * 11 + t.id) * 0.08, ang, 0); d.scale.setScalar(s * 1.4); d.updateMatrix();
        if (carrots && t.owner === 'player') { if (nc < 900) { this.tCarrot.setMatrixAt(nc, d.matrix); this.tLeaf.setMatrixAt(nc, d.matrix); nc++; } continue; }
        if (ni >= 900) continue;
        this.tBody.setMatrixAt(ni, d.matrix); this.tHead.setMatrixAt(ni, d.matrix); this.tGear.setMatrixAt(ni, d.matrix);
        col.set(this.colors[t.owner]); if (frozen) col.set(0xbfe8ff); this.tBody.setColorAt(ni, col);
        col.set(elite ? 0xffc94a : 0x2b3140); this.tGear.setColorAt(ni, col);
        ni++;
      }
    }
    for (const [m, n] of [[this.tBody, ni], [this.tHead, ni], [this.tGear, ni], [this.tHull, nt], [this.tTread, nt], [this.tCarrot, nc], [this.tLeaf, nc]]) {
      m.count = n; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }

  topOf(id) { const v = this.blds[id]; return new THREE.Vector3(this.sim.buildings[id].x, ((v.ud.top || 2) - 0.3) * v.ud.s, this.sim.buildings[id].z); }

  handleEvent(e, sim) {
    const fx = this.fx, B = id => sim.buildings[id];
    switch (e.type) {
      case 'capture': { const b = B(e.id), v = this.blds[e.id]; this.refreshBld(v, b); fx.capture(b.x, b.z, this.colors[e.owner], v.ud.top * v.ud.s, !!e.boss); break; }
      case 'shot': {
        const v = this.blds[e.from]; const from = v.ud.muzzle ? v.ud.muzzle.clone().multiplyScalar(v.ud.s).add(v.grp.position) : this.topOf(e.from);
        fx.tracer(from, new THREE.Vector3(e.x, 0.3, e.z), this.colors[e.owner]); break;
      }
      case 'shell': {
        const a = B(e.from), b = B(e.to), v = this.blds[e.from];
        if (v.ud.turret) { v.aim = Math.atan2(b.x - a.x, b.z - a.z); v.recoil = 0.25; }
        const from = v.ud.turret ? new THREE.Vector3(a.x + Math.sin(v.aim) * 1.1, 1.2, a.z + Math.cos(v.aim) * 1.1) : this.topOf(e.from);
        fx.shell(from, new THREE.Vector3(b.x, 0.5, b.z), e.dur); break;
      }
      case 'boom': fx.explosion(e.x, e.z, e.big); break;
      case 'airstrike': fx.jet(e.x, e.z, 0xff5a3a); break;
      case 'icestorm': fx.iceStorm(e.x, e.z); break;
      case 'rally': for (const b of sim.buildings) if (b.owner === 'player') fx.ring(b.x, b.z, 0xffb347, 0.5, 2.5, 0.9); break;
      case 'shield': { const b = B(e.id); fx.ring(b.x, b.z, 0x5ee7ff, 0.5, 2.5, 0.8); fx.sparkle(b.x, 1, b.z, 0x5ee7ff); break; }
      case 'lightning': { const b = B(e.id); fx.lightning(b.x, b.z, this.blds[e.id].ud.top * this.blds[e.id].ud.s); break; }
      case 'crack': { const r = sim.roads[e.road], a = B(r.a), b = B(r.b); fx.ring((a.x + b.x) / 2, (a.z + b.z) / 2, 0x9fd8ff, 0.3, 2.5, 0.8); fx.shake = Math.max(fx.shake, 0.2); break; }
      case 'lava': { const b = B(e.id); fx.lavaBurst(b.x, b.z); break; }
      case 'clash': if (Math.random() < 0.5) fx.clash(e.x, e.z); break;
      case 'upgrade': case 'evolve': { const b = B(e.id); fx.sparkle(b.x, 0.5, b.z, e.type === 'evolve' ? 0xffd15a : this.colors[b.owner], 50); fx.ring(b.x, b.z, 0xffffff, 0.5, 2.2, 0.7); break; }
      case 'repair': { const r = sim.roads[e.road], a = B(r.a), b = B(r.b); fx.sparkle((a.x + b.x) / 2, 0.2, (a.z + b.z) / 2, 0xffd15a, 50); break; }
      case 'drop': { const b = B(e.id); fx.sparkle(b.x, 2, b.z, 0x7dffb0, 70); fx.ring(b.x, b.z, 0x7dffb0, 0.5, 3, 0.8); break; }
      case 'hit': if (Math.random() < 0.35) { const b = B(e.id); fx.add.spawn(b.x + (Math.random() - 0.5), 0.5, b.z + 0.8, 0, 1.5, 0, 0.3, 0.3, 0.05, new THREE.Color(1, 1, 1), new THREE.Color(this.colors[e.owner]), 1, 3); } break;
    }
  }

  render() { if (this.composer) this.composer.render(); else this.r.render(this.scene, this.camera); }

  // screen -> world
  pick(cx, cy) {
    const v = new THREE.Vector2(cx / this.W * 2 - 1, -(cy / this.H) * 2 + 1);
    this.raycaster.setFromCamera(v, this.camera);
    const p = new THREE.Vector3(); this.raycaster.ray.intersectPlane(this.groundPlane, p);
    return p;
  }
  buildingAt(cx, cy, sim) {
    const p = this.pick(cx, cy); let best = null, bd = 1.6;
    for (const b of sim.buildings) { const d = Math.hypot(b.x - p.x, b.z - p.z) - (b.type === 'titan' ? 0.8 : b.type === 'fortress' ? 0.4 : 0); if (d < bd) { bd = d; best = b; } }
    // also test label/top projection (tall buildings)
    if (!best) for (const b of sim.buildings) {
      const t = this.topOf(b.id).project(this.camera); const sx = (t.x * 0.5 + 0.5) * this.W, sy = (-t.y * 0.5 + 0.5) * this.H;
      if (Math.hypot(sx - cx, sy - cy) < 34) { best = b; break; }
    }
    return { p, b: best };
  }
}

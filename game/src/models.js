// Procedural high-detail models: buildings, troops, commander, props.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const G = {}; // geometry cache
const geo = (k, f) => G[k] || (G[k] = f());

function chamferShape(w, c) {
  const s = new THREE.Shape();
  s.moveTo(-w + c, -w); s.lineTo(w - c, -w); s.lineTo(w, -w + c); s.lineTo(w, w - c);
  s.lineTo(w - c, w); s.lineTo(-w + c, w); s.lineTo(-w, w - c); s.lineTo(-w, -w + c); s.closePath();
  return s;
}
export function slab(w, h, bevel = 0.06, chamf = 0.32) {
  return geo(`slab${w}_${h}_${bevel}_${chamf}`, () => {
    const b = Math.min(bevel, h / 2.2);
    const g = new THREE.ExtrudeGeometry(chamferShape(w - b, w * chamf), { depth: Math.max(0.001, h - 2 * b), bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 3, curveSegments: 1 });
    g.rotateX(-Math.PI / 2); g.translate(0, b, 0); g.computeVertexNormals(); return g;
  });
}
function colorize(g, c) {
  const col = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}
function prep(g) { // make geometries merge-compatible
  if (g.index) g = g.toNonIndexed();
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
  return g;
}

// ---------- materials ----------
const M = {};
export function mats() {
  if (M.wall) return M;
  M.wall = new THREE.MeshStandardMaterial({ color: 0xeef1f6, roughness: 0.55, metalness: 0.02 });
  M.wallWarm = new THREE.MeshStandardMaterial({ color: 0xe9e2d6, roughness: 0.7 });
  M.trim = new THREE.MeshStandardMaterial({ color: 0x353b48, roughness: 0.5, metalness: 0.35 });
  M.dark = new THREE.MeshStandardMaterial({ color: 0x1b1f27, roughness: 0.8 });
  M.metal = new THREE.MeshStandardMaterial({ color: 0x9aa3b2, roughness: 0.28, metalness: 0.95 });
  M.gun = new THREE.MeshStandardMaterial({ color: 0x2c313c, roughness: 0.35, metalness: 0.8 });
  M.wood = new THREE.MeshStandardMaterial({ color: 0x8a5a33, roughness: 0.85 });
  M.rock = new THREE.MeshStandardMaterial({ color: 0x6f6a66, roughness: 0.95, flatShading: true });
  M.gold = new THREE.MeshStandardMaterial({ color: 0xffc23d, roughness: 0.22, metalness: 1, emissive: 0x6a3d00, emissiveIntensity: 0.35 });
  M.window = new THREE.MeshStandardMaterial({ color: 0x0d1018, emissive: 0xffc982, emissiveIntensity: 0.4, roughness: 0.3 });
  M.windowOff = new THREE.MeshStandardMaterial({ color: 0x0d1018, roughness: 0.3 });
  M.veg = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true });
  M.vegSmooth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  M.ice = new THREE.MeshPhysicalMaterial({ color: 0xbfe9ff, roughness: 0.22, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.2, transparent: true, opacity: 0.82, emissive: 0x2a6f9a, emissiveIntensity: 0.25 });
  return M;
}
const TEAM = {};
export function teamMats(color) {
  if (TEAM[color]) return TEAM[color];
  const c = new THREE.Color(color);
  const t = {
    accent: new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.32, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.18, sheen: 0 }),
    glow: new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 2.2, roughness: 0.3 }),
    soft: new THREE.MeshStandardMaterial({ color: c.clone().lerp(new THREE.Color(0xffffff), 0.25), roughness: 0.5 }),
    flag: new THREE.MeshStandardMaterial({ color: c, side: THREE.DoubleSide, roughness: 0.6 }),
  };
  return (TEAM[color] = t);
}

function mesh(g, m, x = 0, y = 0, z = 0) { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; return o; }

// ---------- buildings ----------
function addWindows(grp, w, y, h, M) {
  const g = geo('win', () => new THREE.BoxGeometry(0.16, 1, 0.04));
  for (let s = 0; s < 4; s++) {
    const a = s * Math.PI / 2;
    for (const off of [-0.32, 0.32]) {
      const m = new THREE.Mesh(g, M.window); m.scale.y = h;
      m.position.set(Math.sin(a) * (w + 0.005) + Math.cos(a) * off * w, y, Math.cos(a) * (w + 0.005) - Math.sin(a) * off * w);
      m.rotation.y = a; grp.add(m);
    }
  }
}

export function makeBuilding(type, level, color) {
  const M = mats(), T = teamMats(color), g = new THREE.Group();
  const ud = { smoke: [], turret: null, legs: [], top: 2, core: null };
  if (type === 'barracks') {
    let y = 0; const floors = level + 1;
    for (let i = 0; i < floors; i++) {
      const w = 0.92 - i * 0.07, h = 0.56;
      g.add(mesh(slab(w, h, 0.05), M.wall, 0, y, 0));
      addWindows(g, w, y + 0.3, 0.2, M);
      g.add(mesh(slab(w + 0.05, 0.09, 0.03), M.trim, 0, y + h - 0.02, 0));
      y += h + 0.05;
    }
    g.add(mesh(slab(0.98 - (floors - 1) * 0.07, 0.36, 0.13), T.accent, 0, y - 0.02, 0));
    g.add(mesh(geo('door', () => new THREE.BoxGeometry(0.34, 0.36, 0.08)), M.dark, 0, 0.18, 0.92));
    g.add(mesh(geo('ant', () => new THREE.CylinderGeometry(0.025, 0.025, 0.5, 6)), M.metal, 0.3, y + 0.55, -0.2));
    g.add(mesh(geo('antTip', () => new THREE.SphereGeometry(0.06, 10, 8)), T.glow, 0.3, y + 0.82, -0.2));
    ud.top = y + 0.5;
  } else if (type === 'tower') {
    const H = 1.25 + level * 0.28;
    const leg = geo('leg' + level, () => new THREE.CylinderGeometry(0.075, 0.1, H, 8));
    for (const [x, z] of [[-0.48, -0.48], [0.48, -0.48], [-0.48, 0.48], [0.48, 0.48]]) g.add(mesh(leg, M.wall, x, H / 2, z));
    const br = geo('brace' + level, () => new THREE.BoxGeometry(1.0, 0.07, 0.07));
    for (const z of [-0.48, 0.48]) { const b = mesh(br, M.trim, 0, H * 0.45, z); g.add(b); }
    g.add(mesh(slab(0.78, 0.18, 0.05), M.wall, 0, H, 0));
    g.add(mesh(slab(0.82, 0.07, 0.03), M.trim, 0, H + 0.17, 0));
    g.add(mesh(geo('booth', () => new THREE.BoxGeometry(0.75, 0.42, 0.75)), M.wallWarm, 0, H + 0.42, 0));
    addWindows(g, 0.38, H + 0.46, 0.16, M);
    const roof = mesh(geo('roof', () => new THREE.ConeGeometry(0.98, 0.72, 4, 1)), T.accent, 0, H + 1.0, 0); roof.rotation.y = Math.PI / 4; g.add(roof);
    if (level >= 2) { const r2 = mesh(geo('roof2', () => new THREE.ConeGeometry(0.45, 0.45, 4, 1)), T.accent, 0, H + 1.5, 0); r2.rotation.y = Math.PI / 4; g.add(r2); }
    g.add(mesh(geo('lamp', () => new THREE.SphereGeometry(0.08, 10, 8)), T.glow, 0, H + 1.42 + (level >= 2 ? 0.35 : 0), 0));
    ud.top = H + 1.7; ud.muzzle = new THREE.Vector3(0, H + 0.45, 0);
  } else if (type === 'factory') {
    g.add(mesh(slab(1.05, 0.85, 0.06, 0.18), M.wall, 0, 0, 0));
    g.add(mesh(slab(1.09, 0.1, 0.03, 0.18), M.trim, 0, 0.82, 0));
    const tooth = geo('tooth', () => { const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(0.62, 0); s.lineTo(0, 0.42); s.closePath(); const e = new THREE.ExtrudeGeometry(s, { depth: 1.6, bevelEnabled: false }); e.translate(-0.31, 0, -0.8); e.rotateY(Math.PI / 2); return e; });
    for (let i = 0; i < 3; i++) g.add(mesh(tooth, T.accent, 0, 0.9, -0.62 + i * 0.6));
    const ch = geo('chim', () => new THREE.CylinderGeometry(0.12, 0.15, 1.2, 12));
    const n = 1 + Math.min(level, 2);
    for (let i = 0; i < n; i++) {
      const x = -0.55 + i * 0.4; g.add(mesh(ch, M.trim, x, 1.35, -0.62));
      g.add(mesh(geo('chimR', () => new THREE.TorusGeometry(0.13, 0.03, 6, 14)), T.accent, x, 1.95, -0.62).rotateX(Math.PI / 2));
      ud.smoke.push(new THREE.Vector3(x, 2.0, -0.62));
    }
    g.add(mesh(geo('fdoor', () => new THREE.BoxGeometry(0.7, 0.5, 0.08)), M.dark, 0, 0.27, 1.04));
    g.add(mesh(geo('fstripe', () => new THREE.BoxGeometry(0.9, 0.07, 0.05)), T.glow, 0, 0.6, 1.06));
    if (level >= 1) g.add(mesh(geo('tank_deco', () => new THREE.BoxGeometry(0.4, 0.22, 0.55)), T.accent, 0.72, 0.11, 0.95));
    ud.top = 2.3;
  } else if (type === 'mine') {
    const rockG = geo('mound', () => {
      const r = new THREE.IcosahedronGeometry(1, 2); const p = r.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + Math.sin(x * 5.1 + z * 3.3) * 0.08 + Math.cos(y * 7 + x * 2) * 0.06; p.setXYZ(i, x * k * 1.15, Math.max(-0.1, y) * k * 0.7, z * k); }
      r.computeVertexNormals(); return r;
    });
    g.add(mesh(rockG, M.rock, 0, 0, -0.15));
    g.add(mesh(geo('mineHole', () => new THREE.CylinderGeometry(0.34, 0.34, 0.3, 16, 1, false, 0, Math.PI)), M.dark, 0, 0.0, 0.75).rotateX(Math.PI / 2).rotateZ(Math.PI / 2));
    const beam = geo('beam', () => new THREE.BoxGeometry(0.09, 0.62, 0.09));
    g.add(mesh(beam, M.wood, -0.38, 0.31, 0.8)); g.add(mesh(beam, M.wood, 0.38, 0.31, 0.8));
    g.add(mesh(geo('lintel', () => new THREE.BoxGeometry(0.9, 0.1, 0.12)), M.wood, 0, 0.64, 0.8));
    const bar = geo('bar', () => new THREE.BoxGeometry(0.22, 0.1, 0.11));
    const nb = 6 + level * 4;
    for (let i = 0; i < nb; i++) { const row = Math.floor(i / 5), col = i % 5; g.add(mesh(bar, M.gold, 0.55 + (col - 2) * 0.03, 0.05 + row * 0.1, 0.55 - col * 0.12 + row * 0.03)); }
    const cr = geo('crystal', () => new THREE.OctahedronGeometry(0.2, 0));
    for (let i = 0; i < 2 + level; i++) { const c = mesh(cr, T.glow, -0.55 + i * 0.22, 0.75 + (i % 2) * 0.15, -0.1 - i * 0.1); c.scale.set(0.7, 1.6, 0.7); c.rotation.z = (i - 1) * 0.3; g.add(c); }
    const pole = mesh(geo('pole', () => new THREE.CylinderGeometry(0.025, 0.025, 1.2, 6)), M.metal, -0.2, 1.2, -0.3); g.add(pole);
    const flag = mesh(geo('flag', () => new THREE.PlaneGeometry(0.45, 0.28).translate(0.225, 0, 0)), T.flag, -0.2, 1.65, -0.3); g.add(flag); ud.flag = flag;
    ud.top = 2.1;
  } else if (type === 'fortress') {
    g.add(mesh(slab(1.38, 0.72, 0.07, 0.28), M.wall, 0, 0, 0));
    g.add(mesh(slab(1.42, 0.1, 0.03, 0.28), M.trim, 0, 0.7, 0));
    const merl = geo('merlon', () => new THREE.BoxGeometry(0.16, 0.16, 0.16));
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; g.add(mesh(merl, M.wall, Math.cos(a) * 1.25, 0.86, Math.sin(a) * 1.25)); }
    const tur = geo('turret', () => new THREE.CylinderGeometry(0.3, 0.34, 1.35, 16));
    const tr = geo('turRoof', () => new THREE.ConeGeometry(0.4, 0.5, 16));
    for (const [x, z] of [[-1.05, -1.05], [1.05, -1.05], [-1.05, 1.05], [1.05, 1.05]]) {
      g.add(mesh(tur, M.wall, x, 0.67, z)); g.add(mesh(tr, T.accent, x, 1.6, z));
      g.add(mesh(geo('turBand', () => new THREE.CylinderGeometry(0.35, 0.35, 0.08, 16)), M.trim, x, 1.3, z));
    }
    let y = 0.78;
    for (let i = 0; i <= level; i++) { const w = 0.72 - i * 0.08; g.add(mesh(slab(w, 0.48, 0.05), M.wall, 0, y, 0)); addWindows(g, w, y + 0.26, 0.18, M); y += 0.5; }
    g.add(mesh(slab(0.76 - level * 0.08, 0.3, 0.11), T.accent, 0, y, 0));
    g.add(mesh(geo('gate', () => new THREE.BoxGeometry(0.5, 0.48, 0.1)), M.dark, 0, 0.24, 1.37));
    ud.top = y + 0.9; ud.muzzle = new THREE.Vector3(0, y, 0);
  } else if (type === 'artillery') {
    g.add(mesh(geo('artBase', () => new THREE.CylinderGeometry(0.9, 1.0, 0.36, 24)), M.wall, 0, 0.18, 0));
    g.add(mesh(geo('artRing', () => new THREE.CylinderGeometry(0.92, 0.92, 0.08, 24)), T.accent, 0, 0.38, 0));
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; const sb = mesh(geo('sand', () => new THREE.SphereGeometry(0.2, 8, 6)), M.wallWarm, Math.cos(a) * 0.98, 0.42, Math.sin(a) * 0.98); sb.scale.set(1.2, 0.6, 0.8); sb.rotation.y = -a; g.add(sb); }
    const turret = new THREE.Group(); turret.position.y = 0.42;
    turret.add(mesh(geo('dome', () => new THREE.SphereGeometry(0.48, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2)), T.accent, 0, 0, 0));
    const barrel = new THREE.Group(); barrel.position.set(0, 0.22, 0); barrel.rotation.x = -0.5;
    const bl = 1.1 + level * 0.15;
    barrel.add(mesh(geo('barrel' + level, () => new THREE.CylinderGeometry(0.08, 0.11, bl, 12).rotateX(Math.PI / 2).translate(0, 0, bl / 2)), M.gun, 0, 0, 0));
    barrel.add(mesh(geo('muzzleB', () => new THREE.CylinderGeometry(0.13, 0.13, 0.16, 12).rotateX(Math.PI / 2)), M.gun, 0, 0, bl));
    turret.add(barrel); g.add(turret);
    ud.turret = turret; ud.barrel = barrel; ud.top = 1.9;
  } else if (type === 'titan') {
    const body = new THREE.Group(); body.position.y = 1.55; g.add(body);
    body.add(mesh(slab(1.45, 1.15, 0.12, 0.3), M.gun, 0, 0, 0));
    body.add(mesh(slab(1.52, 0.18, 0.06, 0.3), T.accent, 0, 0.5, 0));
    body.add(mesh(slab(1.0, 0.8, 0.1, 0.3), M.trim, 0, 1.15, 0));
    body.add(mesh(slab(1.05, 0.22, 0.08, 0.3), T.accent, 0, 1.9, 0));
    const core = mesh(geo('core', () => new THREE.SphereGeometry(0.42, 24, 16)), T.glow, 0, 0.6, 1.25); body.add(core); ud.core = core;
    for (const sx of [-1, 1]) {
      const can = mesh(geo('tcan', () => new THREE.CylinderGeometry(0.16, 0.2, 1.4, 12).rotateX(Math.PI / 2)), M.gun, sx * 1.3, 1.25, 0.6); body.add(can);
    }
    addWindows(body, 1.0, 1.45, 0.14, mats());
    for (const [x, z] of [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]]) {
      const leg = new THREE.Group(); leg.position.set(x, 1.4, z);
      const up = mesh(geo('legU', () => new THREE.BoxGeometry(0.34, 1.1, 0.34).translate(0, -0.45, 0)), M.trim, 0, 0, 0);
      up.rotation.z = -Math.sign(x) * 0.5; up.rotation.x = Math.sign(z) * 0.5; leg.add(up);
      const low = mesh(geo('legL', () => new THREE.BoxGeometry(0.28, 1.0, 0.28).translate(0, -0.5, 0)), M.gun, x * 0.35, -0.85, z * 0.35); leg.add(low);
      leg.add(mesh(geo('foot', () => new THREE.CylinderGeometry(0.32, 0.4, 0.16, 10)), T.accent, x * 0.38, -1.32, z * 0.38));
      g.add(leg); ud.legs.push(leg);
    }
    ud.body = body; ud.top = 4.3;
    g.scale.setScalar(1.15);
  }
  g.userData = ud;
  return g;
}

// ---------- troops ----------
export function troopGeos() {
  return geo('troops', () => {
    const body = prep(new THREE.CapsuleGeometry(0.085, 0.16, 3, 8).translate(0, 0.21, 0));
    const pack = prep(new THREE.BoxGeometry(0.11, 0.12, 0.06).translate(0, 0.26, -0.08));
    const head = prep(new THREE.SphereGeometry(0.07, 10, 8).translate(0, 0.42, 0));
    const helmet = prep(new THREE.SphereGeometry(0.082, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.43, 0));
    const rifle = prep(new THREE.BoxGeometry(0.03, 0.03, 0.26).translate(0.08, 0.28, 0.07));
    const hullTop = prep(new THREE.BoxGeometry(0.34, 0.12, 0.46).translate(0, 0.17, 0));
    const turret = prep(new THREE.CylinderGeometry(0.11, 0.13, 0.1, 10).translate(0, 0.28, -0.02));
    const treads = prep(new THREE.BoxGeometry(0.42, 0.13, 0.5).translate(0, 0.07, 0));
    const barrel = prep(new THREE.CylinderGeometry(0.025, 0.03, 0.34, 6).rotateX(Math.PI / 2).translate(0, 0.29, 0.18));
    const carrotBody = prep(new THREE.ConeGeometry(0.11, 0.42, 10).rotateX(Math.PI).translate(0, 0.25, 0));
    const carrotLeaf = prep(new THREE.ConeGeometry(0.06, 0.18, 5).translate(0, 0.52, 0));
    return {
      body: mergeGeometries([body, pack]),
      head, gear: mergeGeometries([helmet, rifle]),
      hull: mergeGeometries([hullTop, turret]), treads: mergeGeometries([treads, barrel]),
      carrot: carrotBody, leaf: carrotLeaf,
    };
  });
}

export function makeCommander(color) {
  const M = mats(), T = teamMats(color), g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.12, 24), M.gun, 0, 0.06, 0));
  g.add(mesh(new THREE.TorusGeometry(0.46, 0.035, 8, 32).rotateX(Math.PI / 2), M.gold, 0, 0.13, 0));
  const hero = new THREE.Group(); hero.position.y = 0.12; g.add(hero);
  hero.add(mesh(new THREE.CapsuleGeometry(0.14, 0.28, 4, 12).translate(0, 0.34, 0), M.gold));
  hero.add(mesh(new THREE.SphereGeometry(0.12, 16, 12).translate(0, 0.72, 0), new THREE.MeshStandardMaterial({ color: 0xf0c8a0, roughness: 0.6 })));
  hero.add(mesh(new THREE.SphereGeometry(0.135, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.74, 0), T.accent));
  const cape = mesh(new THREE.PlaneGeometry(0.34, 0.5, 1, 4).translate(0, -0.25, 0), new THREE.MeshStandardMaterial({ color: color, side: THREE.DoubleSide, roughness: 0.6 }), 0, 0.62, -0.13);
  cape.rotation.x = 0.25; hero.add(cape);
  const sword = mesh(new THREE.BoxGeometry(0.04, 0.5, 0.02).translate(0, 0.25, 0), M.metal, 0.2, 0.35, 0.05); sword.rotation.z = -0.4; hero.add(sword);
  const star = mesh(new THREE.OctahedronGeometry(0.09), T.glow, 0, 1.12, 0); g.add(star);
  g.userData = { hero, cape, star };
  return g;
}

export function makeJet() {
  const M = mats(), g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.12, 0.22, 1.6, 10).rotateX(Math.PI / 2), M.gun));
  g.add(mesh(new THREE.ConeGeometry(0.12, 0.4, 10).rotateX(Math.PI / 2).translate(0, 0, 1.0), M.gun));
  g.add(mesh(new THREE.BoxGeometry(1.8, 0.04, 0.5).translate(0, 0, -0.1), M.trim));
  g.add(mesh(new THREE.BoxGeometry(0.6, 0.04, 0.25).translate(0, 0.02, -0.7), M.trim));
  g.add(mesh(new THREE.BoxGeometry(0.04, 0.35, 0.3).translate(0, 0.18, -0.7), M.trim));
  return g;
}

// ---------- props ----------
export function propGeos() {
  return geo('props', () => {
    const pine = (snow) => {
      const parts = [colorize(prep(new THREE.CylinderGeometry(0.07, 0.1, 0.5, 6).translate(0, 0.25, 0)), 0x6b4a2e)];
      for (let i = 0; i < 3; i++) {
        const c = prep(new THREE.ConeGeometry(0.55 - i * 0.12, 0.6, 7).translate(0, 0.55 + i * 0.35, 0));
        parts.push(colorize(c, snow ? (i === 2 ? 0xf2f6fa : 0x3e7a5a) : [0x2f8f3c, 0x38a646, 0x45b94f][i]));
      }
      return mergeGeometries(parts);
    };
    const round = () => {
      const t = colorize(prep(new THREE.CylinderGeometry(0.08, 0.11, 0.6, 6).translate(0, 0.3, 0)), 0x6b4a2e);
      const a = colorize(prep(new THREE.IcosahedronGeometry(0.5, 1).translate(0, 0.95, 0)), 0x4fb848);
      const b = colorize(prep(new THREE.IcosahedronGeometry(0.34, 1).translate(0.25, 1.25, 0.1)), 0x63c955);
      return mergeGeometries([t, a, b]);
    };
    const rock = () => { const r = new THREE.DodecahedronGeometry(0.5, 0); const p = r.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * 0.6 + 0.15); r.computeVertexNormals(); return colorize(prep(r), 0x8a8580); };
    const cactus = () => {
      const m = colorize(prep(new THREE.CapsuleGeometry(0.13, 0.8, 4, 8).translate(0, 0.53, 0)), 0x3f8a3c);
      const a1 = colorize(prep(new THREE.CapsuleGeometry(0.08, 0.3, 4, 8).translate(0.22, 0.7, 0)), 0x469a42);
      const a2 = colorize(prep(new THREE.CapsuleGeometry(0.08, 0.25, 4, 8).translate(-0.2, 0.55, 0)), 0x469a42);
      return mergeGeometries([m, a1, a2]);
    };
    const crate = () => colorize(prep(new THREE.BoxGeometry(0.6, 0.6, 0.6).translate(0, 0.3, 0)), 0xb8743a);
    const barrel = () => mergeGeometries([colorize(prep(new THREE.CylinderGeometry(0.22, 0.22, 0.55, 12).translate(0, 0.275, 0)), 0x4a5160), colorize(prep(new THREE.TorusGeometry(0.22, 0.02, 4, 12).rotateX(Math.PI / 2).translate(0, 0.42, 0)), 0x2a2e36)]);
    const crystal = () => colorize(prep(new THREE.OctahedronGeometry(0.4, 0).scale(0.6, 1.8, 0.6).translate(0, 0.6, 0)), 0x9fe6ff);
    const spike = () => colorize(prep(new THREE.ConeGeometry(0.3, 1.4, 5).translate(0, 0.7, 0)), 0x1c1a20);
    const dead = () => mergeGeometries([colorize(prep(new THREE.CylinderGeometry(0.05, 0.09, 1.1, 5).translate(0, 0.55, 0)), 0x2b2320), colorize(prep(new THREE.CylinderGeometry(0.03, 0.05, 0.5, 5).rotateZ(0.8).translate(0.18, 0.8, 0)), 0x2b2320)]);
    const lamp = () => mergeGeometries([colorize(prep(new THREE.CylinderGeometry(0.04, 0.05, 1.4, 6).translate(0, 0.7, 0)), 0x2a2e38), colorize(prep(new THREE.BoxGeometry(0.3, 0.06, 0.1).translate(0.12, 1.4, 0)), 0x2a2e38)]);
    const tire = () => colorize(prep(new THREE.TorusGeometry(0.3, 0.12, 8, 16).rotateX(Math.PI / 2).translate(0, 0.12, 0)), 0x1d1f24);
    const snowman = () => mergeGeometries([colorize(prep(new THREE.SphereGeometry(0.32, 12, 10).translate(0, 0.3, 0)), 0xffffff), colorize(prep(new THREE.SphereGeometry(0.22, 12, 10).translate(0, 0.75, 0)), 0xffffff), colorize(prep(new THREE.ConeGeometry(0.04, 0.2, 6).rotateX(Math.PI / 2).translate(0, 0.77, 0.25)), 0xff7a1a)]);
    return { pine: pine(false), snowpine: pine(true), round: round(), rock: rock(), cactus: cactus(), crate: crate(), barrel: barrel(), crystal: crystal(), spike: spike(), dead: dead(), lamp: lamp(), tire: tire(), snowman: snowman() };
  });
}

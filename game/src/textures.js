// Procedural canvas textures (no external image assets).
import * as THREE from 'three';

function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function hash(x, y) { let h = x * 374761393 + y * 668265263; h = (h ^ (h >> 13)) * 1274126177; return ((h ^ (h >> 16)) >>> 0) / 4294967296; }
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const s = t => t * t * (3 - 2 * t), u = s(xf), v = s(yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, o = 4) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { s += vnoise(x * f, y * f) * a; f *= 2; a *= 0.5; } return s; }

const cache = {};
export function tex(name) { return cache[name]; }

export function buildTextures() {
  // soft round particle
  {
    const [c, g] = cv(64, 64); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); cache.soft = new THREE.CanvasTexture(c);
  }
  // smoke puff
  {
    const [c, g] = cv(128, 128); const img = g.createImageData(128, 128);
    for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
      const dx = (x - 64) / 64, dy = (y - 64) / 64, r = Math.sqrt(dx * dx + dy * dy);
      const n = fbm(x / 22, y / 22, 4);
      const a = Math.max(0, 1 - r * (1.15 - n * 0.5)); const i = (y * 128 + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255; img.data[i + 3] = Math.min(255, a * a * 255 * (0.6 + n));
    }
    g.putImageData(img, 0, 0); cache.smoke = new THREE.CanvasTexture(c);
  }
  // contact shadow blob
  {
    const [c, g] = cv(128, 128); const gr = g.createRadialGradient(64, 64, 8, 64, 64, 64);
    gr.addColorStop(0, 'rgba(0,0,0,0.75)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128); cache.blob = new THREE.CanvasTexture(c);
  }
  // road surfaces
  const road = (base, edge, line, name, dashed) => {
    const [c, g] = cv(128, 256);
    g.fillStyle = edge; g.fillRect(0, 0, 128, 256);
    g.fillStyle = base; g.fillRect(14, 0, 100, 256);
    const img = g.getImageData(0, 0, 128, 256);
    for (let y = 0; y < 256; y++) for (let x = 0; x < 128; x++) {
      const i = (y * 128 + x) * 4, n = (fbm(x / 9, y / 9, 3) - 0.5) * 38 + (hash(x, y) - 0.5) * 14;
      img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
      if (x < 4 || x > 123) img.data[i + 3] = 120 + hash(x, y) * 80;
    }
    g.putImageData(img, 0, 0);
    if (line) { g.fillStyle = line; for (let y = 0; y < 256; y += 64) g.fillRect(61, y + 8, 6, 32); }
    if (dashed) { g.fillStyle = 'rgba(0,0,0,0.35)'; for (let y = 0; y < 256; y += 48) g.fillRect(14, y, 100, 20); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
    cache[name] = t;
  };
  road('#c89a5f', '#8a6a3f', 'rgba(255,240,200,0.0)', 'road_grass');
  road('#d8b27a', '#a8804c', null, 'road_desert');
  road('#cfe3ee', '#8fb4c8', null, 'road_ice');
  road('#3a3434', '#1e1a1a', 'rgba(255,120,40,0.25)', 'road_volcano');
  road('#2b2f3a', '#11141c', 'rgba(120,220,255,0.6)', 'road_city');
  road('#000000', '#000000', null, 'road_tunnel', true);
  // chevrons for routes
  {
    const [c, g] = cv(64, 128); g.clearRect(0, 0, 64, 128);
    g.strokeStyle = 'white'; g.lineWidth = 12; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(10, 84); g.lineTo(32, 48); g.lineTo(54, 84); g.stroke();
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; cache.chevron = t;
  }
  // ground detail (grain) as a normal-ish bump map
  {
    const S = 256, [c, g] = cv(S, S); const img = g.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const v = fbm(x / 6, y / 6, 3) * 0.6 + hash(x, y) * 0.4; const i = (y * S + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v * 255; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(28, 28); cache.grain = t;
  }
  // windows strip (emissive) for buildings & city
  {
    const [c, g] = cv(128, 128); g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128);
    for (let y = 6; y < 128; y += 16) for (let x = 6; x < 128; x += 14) {
      const on = hash(x, y) > 0.35; g.fillStyle = on ? `rgba(255,${200 + hash(y, x) * 55 | 0},${140 + hash(x + 1, y) * 100 | 0},1)` : '#0a0a12';
      g.fillRect(x, y, 8, 9);
    }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; cache.windows = t;
  }
  // ice cracks
  {
    const S = 512, [c, g] = cv(S, S); g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
    g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 1.4;
    for (let k = 0; k < 40; k++) {
      let x = hash(k, 1) * S, y = hash(k, 2) * S, a = hash(k, 3) * 6.28; g.beginPath(); g.moveTo(x, y);
      for (let s = 0; s < 14; s++) { a += (hash(k, s + 9) - 0.5) * 1.4; x += Math.cos(a) * 14; y += Math.sin(a) * 14; g.lineTo(x, y); }
      g.stroke();
    }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(5, 5); cache.cracks = t;
  }
  // gradient ramp for toon-ish rim
  return cache;
}

// Deterministic level generator for 100 campaign levels plus Nightmare, Endless and Daily.
import { WORLDS } from './data.js';

export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

const NAMES = [
  ['Border Post', 'Willow Crossing', 'Old Mill Road', 'Greenhollow', 'Fox Ridge', 'Stonebridge', 'Twin Lakes', 'Thornfield', 'Amber Meadows', 'Iron Gate',
    'Highpine Pass', 'Mossy Ruins', 'River Bend', 'Lantern Hill', 'Cedar Fork', 'Kingsroad', 'Brookhaven', 'Shepherd\'s Rest', 'Valley Keep', 'Legion\'s Last Stand'],
  ['Dune Gate', 'Rust Wells', 'Sunken Market', 'Red Mesa', 'Glass Flats', 'Scorpion Run', 'Copper Canyon', 'Mirage Point', 'Bone Arch', 'Ember Forge',
    'Saltpan', 'Vulture Rock', 'Oasis of Thorns', 'Dust Devil Pass', 'Burning Sands', 'Sandworm Hollow', 'Sun Temple', 'Ashen Wells', 'Furnace Gorge', 'Throne of Embers'],
  ['Whiteout', 'Frozen Pier', 'Icebreaker Bay', 'Glacier Steps', 'Crystal Shelf', 'Polar Outpost', 'Silent Floe', 'Hoarfrost', 'Rime Hollow', 'Frost Citadel',
    'Aurora Fields', 'Blue Cavern', 'Shiver Point', 'Snowfang Ridge', 'Cracked Mirror', 'Northern Light', 'Ice Cathedral', 'Bitter Wind', 'Winter Gate', 'Heart of Winter'],
  ['Ash Road', 'Magma Steps', 'Obsidian Field', 'Smoke Ridge', 'Cinder Bridge', 'Sulfur Pits', 'Lava Delta', 'Molten Crown', 'Basalt Walls', 'Inferno Engine',
    'Charred Forest', 'Pyre Hill', 'Brimstone Gate', 'Fire Fall', 'Caldera Rim', 'Slag Works', 'Burning Choir', 'Dragon\'s Spine', 'Hellmouth', 'Cinder Throne'],
  ['Neon Gate', 'Skyline Docks', 'Circuit Row', 'Hologram Plaza', 'Rail Yard', 'Glass Tower', 'Undercity', 'Power Grid', 'Chrome Avenue', 'Blackout Engine',
    'Data Spire', 'Rooftop War', 'Midnight Market', 'Signal Tower', 'Arc District', 'Vault Quarter', 'Reactor Core', 'Last Bridge', 'Citadel Steps', 'Neon Bastion'],
];

// Relative neighbourhood graph style roads plus a few extra Gabriel edges, capped by degree.
function buildRoads(nodes, R) {
  const n = nodes.length, d = (a, b) => Math.hypot(nodes[a].x - nodes[b].x, nodes[a].z - nodes[b].z);
  const edges = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const dij = d(i, j); let gab = true, rng = true;
    const mx = (nodes[i].x + nodes[j].x) / 2, mz = (nodes[i].z + nodes[j].z) / 2;
    for (let k = 0; k < n; k++) {
      if (k === i || k === j) continue;
      if (Math.hypot(nodes[k].x - mx, nodes[k].z - mz) < dij / 2 * 1.02) gab = false;
      if (Math.max(d(i, k), d(j, k)) < dij) rng = false;
    }
    if (rng) edges.push({ a: i, b: j, len: dij, core: true });
    else if (gab && dij < 9 && R() < 0.55) edges.push({ a: i, b: j, len: dij, core: false });
  }
  const deg = new Array(n).fill(0); const out = [];
  edges.sort((x, y) => (y.core - x.core) || x.len - y.len);
  for (const e of edges) {
    if (!e.core && (deg[e.a] >= 4 || deg[e.b] >= 4)) continue;
    if (e.len > 11.5 && !e.core) continue;
    deg[e.a]++; deg[e.b]++; out.push({ a: e.a, b: e.b });
  }
  return out;
}

function placeNodes(R, count, anchors) {
  const pts = anchors.map(a => ({ x: a[0], z: a[1] }));
  let tries = 0, minD = 3.7;
  while (pts.length < count && tries < 4000) {
    tries++; if (tries % 800 === 0) minD *= 0.93;
    const x = -7.6 + R() * 15.2, z = -13.6 + R() * 27.2;
    if (pts.every(p => Math.hypot(p.x - x, p.z - z) > minD)) pts.push({ x, z });
  }
  return pts;
}

export function levelTitle(L) { return NAMES[Math.floor((L - 1) / 20)][(L - 1) % 20]; }

// mode: 'campaign' | 'nightmare' | 'endless' | 'daily'
export function genLevel(L, mode = 'campaign', extraSeed = 0) {
  const camp = mode === 'campaign' || mode === 'nightmare';
  const idx = camp ? L : ((L - 1) % 100) + 1;
  const world = camp ? Math.floor((L - 1) / 20) : (mode === 'daily' ? extraSeed % 5 : Math.min(4, Math.floor((L - 1) / 3) % 5));
  const W = WORLDS[world];
  const inW = camp ? (L - 1) % 20 + 1 : 1 + (L * 7) % 20;
  const R = rng(L * 7919 + world * 104729 + extraSeed * 31 + (mode === 'endless' ? 555 : 0));
  const boss = camp && (L % 10 === 0) ? (L % 20 === 0 ? 'finale' : 'titan') : null;
  const tier = camp ? L : Math.min(100, 20 + L * 4); // overall difficulty tier
  const enemies = W.enemies.slice();
  const nEnemy = enemies.length;
  const count = Math.min(20, 5 + Math.floor(inW / 2.5) + nEnemy * 2 + (boss ? 1 : 0) + Math.floor(world * 0.6));

  const pAnchor = [0, 12.8];
  const eAnchors = nEnemy === 1 ? [[0, -12.8]] : nEnemy === 2 ? [[-6.2, -12.4], [6.2, -12.4]] : [[-6.6, -12.6], [6.6, -12.6], [0, -5.6]];
  if (boss) eAnchors[0] = [0, -12.4];
  const pts = placeNodes(R, count, [pAnchor, ...eAnchors]);
  const nodes = pts.map((p, i) => ({ id: i, x: p.x, z: p.z, type: 'barracks', owner: 'neutral', count: 0, level: 0 }));

  // building type mix
  const pool = ['barracks', 'barracks', 'barracks', 'tower', 'tower', 'factory', 'mine'];
  if (tier > 8) pool.push('factory', 'artillery');
  if (tier > 25) pool.push('fortress', 'tower');
  if (tier > 50) pool.push('artillery', 'fortress');
  for (let i = 1 + nEnemy; i < nodes.length; i++) {
    const nd = nodes[i]; nd.type = pool[Math.floor(R() * pool.length)];
    nd.count = Math.round(4 + R() * 6 + tier * 0.12 + (nd.type === 'fortress' ? 10 : 0));
    nd.level = R() < Math.min(0.5, tier / 160) ? 1 : 0;
    if (R() < tier / 400) nd.level = 2;
  }
  // player base
  const P = nodes[0]; P.type = 'barracks'; P.owner = 'player'; P.level = 1; P.count = 20;
  // enemy bases (start stronger: ~1.5x at level 1, growing)
  const eMult = 1.5 + tier * 0.008;
  enemies.forEach((f, k) => {
    const nd = nodes[1 + k]; nd.owner = f; nd.type = k === 0 && tier > 12 ? 'fortress' : 'barracks';
    nd.level = Math.min(3, 1 + Math.floor(tier / 30)); nd.count = Math.round(20 * eMult);
  });
  if (boss) {
    const bn = nodes[1]; bn.type = boss === 'finale' ? 'fortress' : 'titan'; bn.boss = boss; bn.level = 3;
    bn.count = boss === 'finale' ? 110 + tier : 150 + tier * 2;
  }

  const roads = buildRoads(nodes, R);
  const adj = nodes.map(() => []);
  roads.forEach((r, i) => { adj[r.a].push(r.b); adj[r.b].push(r.a); r.id = i; });

  // enemies already hold part of the map: claim nearest neighbours
  const extra = Math.min(4, 1 + Math.floor(tier / 18));
  enemies.forEach((f, k) => {
    const base = 1 + k; let claimed = 0;
    const near = adj[base].slice().sort((a, b) => Math.hypot(nodes[a].x - nodes[base].x, nodes[a].z - nodes[base].z) - Math.hypot(nodes[b].x - nodes[base].x, nodes[b].z - nodes[base].z));
    for (const j of near) {
      if (claimed >= extra || nodes[j].owner !== 'neutral' || j === 0) continue;
      nodes[j].owner = f; nodes[j].count = Math.round(8 + tier * 0.25); claimed++;
    }
  });
  if (boss === 'finale') { // faction leader with artillery escorts
    adj[1].forEach(j => { if (j !== 0 && nodes[j].owner !== 'player') { nodes[j].type = 'artillery'; nodes[j].owner = enemies[0]; nodes[j].level = 2; nodes[j].count = 30; } });
  }

  // broken bridges (repairable)
  const breakable = roads.filter(r => r.a !== 0 && r.b !== 0);
  const nBroken = Math.min(3, Math.floor(R() * 2) + (tier > 30 ? 1 : 0));
  for (let i = 0; i < nBroken && breakable.length; i++) breakable.splice(Math.floor(R() * breakable.length), 1)[0].broken = true;

  // tunnels in desert (and late worlds sometimes)
  if (world === 1 || (world >= 3 && R() < 0.4)) {
    const nt = world === 1 ? 1 + Math.floor(R() * 2) : 1;
    for (let t = 0; t < nt; t++) {
      for (let tries = 0; tries < 50; tries++) {
        const a = Math.floor(R() * nodes.length), b = Math.floor(R() * nodes.length);
        const dd = Math.hypot(nodes[a].x - nodes[b].x, nodes[a].z - nodes[b].z);
        if (a === b || dd < 8 || dd > 18 || adj[a].includes(b)) continue;
        roads.push({ id: roads.length, a, b, tunnel: true }); adj[a].push(b); adj[b].push(a); break;
      }
    }
  }

  // weather sequence
  const weather = [];
  for (let i = 0; i < 6; i++) weather.push(W.weather[(i + Math.floor(R() * 3)) % W.weather.length]);
  if (world === 0 && inW < 4) weather.fill('clear');

  const mech = inW === 1 ? W.mech : (inW === 2 && world === 0 ? 'commander' : (inW === 3 && world === 0 ? 'weather' : null));
  const name = camp ? levelTitle(L) : mode === 'daily' ? 'Daily Operation' : `Endless Siege ${L}`;
  const goldR = Math.round(120 + tier * 28 + (boss ? 400 : 0));
  const gemR = boss === 'finale' ? 60 : boss ? 25 : (tier % 5 === 0 ? 5 : 0);
  return {
    L, mode, world, name, boss, tier, nodes, roads, factions: enemies, weather, hazard: W.hazard,
    par: 45 + nodes.length * 6 + (boss ? 40 : 0), mech, reward: { gold: goldR, gems: gemR },
    nightmare: mode === 'nightmare',
  };
}

// Engine-independent battle simulation. Pure logic, no rendering.
import { BTYPES, UPGRADE_COST, DIFFICULTY, COMMANDERS } from './data.js';
import { rng } from './levels.js';

const SPEED = { inf: 2.5, elite: 2.35, tank: 1.75 };
const FLOW = 2.6; // units per second per route at level 1 (+25% per level)
const AI_RANGE = 10.5; // how far the AI looks for targets
const VALUE = { barracks: 1, tower: 1.1, factory: 1.3, mine: 1.45, fortress: 1.6, artillery: 1.25, titan: 3 };

export class Sim {
  constructor(level, opts = {}) {
    this.level = level;
    this.opts = opts;
    this.R = rng(level.L * 31 + 7 + (opts.seed || 0));
    this.diff = DIFFICULTY[opts.difficulty || 'medium'];
    this.up = Object.assign({ prod: 0, atk: 0, def: 0, tower: 0, tank: 0, start: 0, cd: 0, aura: 0 }, opts.upgrades || {});
    this.cmdDef = COMMANDERS.find(c => c.id === (opts.commander || 'vanguard')) || COMMANDERS[0];
    this.time = 0; this.events = []; this.troops = []; this.tid = 1; this.shells = []; this.pending = [];
    this.buildings = level.nodes.map(n => ({
      id: n.id, x: n.x, z: n.z, type: n.type, owner: n.owner, count: n.count, level: n.level, boss: n.boss || null,
      links: [], emitT: {}, fireT: 0.5 + this.R(), disabledUntil: 0, shieldUntil: 0, frozenUntil: 0, heldSince: 0,
      lightsOff: false, lastFed: -99, evolved: 0,
    }));
    // Routes are free: any building can link to any other. Pre-built tunnels are the only fixed paths.
    this.roads = level.roads.filter(r => r.tunnel).map((r, i) => {
      const A = this.buildings[r.a], B = this.buildings[r.b];
      return { id: i, a: r.a, b: r.b, len: Math.hypot(A.x - B.x, A.z - B.z), tunnel: true, broken: false, crackedUntil: 0 };
    });
    this.roadMap = new Map();
    this.roads.forEach(r => { this.roadMap.set(r.a + ':' + r.b, r); this.roadMap.set(r.b + ':' + r.a, r); });
    this.factions = ['player', ...level.factions];
    this.enemies = level.factions.slice();
    const P = this.buildings[0];
    P.count += this.up.start * 3 + (opts.extraArmy ? 15 : 0);
    const sm = this.diff.start * (level.nightmare ? 1.25 : 1);
    this.buildings.forEach(b => { if (b.owner !== 'player' && b.owner !== 'neutral') b.count = Math.round(b.count * sm); });
    this.cmd = { x: P.x, z: P.z - 1.6, tx: P.x, tz: P.z - 1.6, cdLeft: 3, ability: this.cmdDef.id };
    this.auraR = 3.9 * (1 + 0.06 * this.up.aura);
    this.cdMax = this.cmdDef.cd * (1 - 0.04 * this.up.cd);
    this.rallyUntil = 0;
    this.dropAvailable = !!opts.drop;
    this.ai = {}; this.factions.forEach((f, i) => { this.ai[f] = { t: 1.5 + i * 0.4 }; });
    this.botPlayer = !!opts.botPlayer;
    this.weatherSeq = level.weather.length ? level.weather : ['clear'];
    this.weatherIdx = 0; this.weather = this.weatherSeq[0]; this.weatherT = 0; this.weatherDur = 48;
    this.hazT = 12; this.lightT = 6;
    this.stats = { lost: 0, captured: 0, sent: 0, peak: 0 };
    this.result = null; this.checkT = 0;
    this.mergeOn = level.world >= 2 || level.mode === 'endless' || level.mode === 'daily';
    this.evolveOn = level.world >= 3 || level.mode === 'endless';
    this.nightWorld = level.world === 4;
  }

  // ---------- helpers ----------
  road(a, b) {
    let r = this.roadMap.get(a + ':' + b);
    if (r || a === b || !this.buildings[a] || !this.buildings[b]) return r;
    const A = this.buildings[a], B = this.buildings[b];
    r = { id: this.roads.length, a: Math.min(a, b), b: Math.max(a, b), len: Math.hypot(A.x - B.x, A.z - B.z), tunnel: false, broken: false, crackedUntil: 0, dynamic: true };
    this.roads.push(r); this.roadMap.set(a + ':' + b, r); this.roadMap.set(b + ':' + a, r);
    return r;
  }
  usable(r) { return r && !r.broken && r.crackedUntil <= this.time; }
  dist(a, b) { return Math.hypot(a.x - b.x, a.z - b.z); }
  neighbors(b) { // buildings the AI considers: everything in range, at least the 4 nearest
    const others = this.buildings.filter(o => o !== b).sort((p, q) => this.dist(b, p) - this.dist(b, q));
    return others.filter((o, i) => (i < 4 || this.dist(b, o) <= AI_RANGE) && this.usable(this.road(b.id, o.id)));
  }
  canLink(a, b) { return a !== b && this.usable(this.road(a, b)); }
  cap(b) { return BTYPES[b.type].cap[b.level]; }
  maxLinks(b) { return b.type === 'titan' ? 4 : Math.min(4, b.level + 1 + (b.type === 'fortress' ? 1 : 0)); }
  sieged(b) { return b.owner !== 'player' && b.owner !== 'neutral' && this.inAura(b); }
  inAura(b) { return Math.hypot(b.x - this.cmd.x, b.z - this.cmd.z) <= this.auraR; }
  atkMult(f) {
    if (f === 'player') return 1 + 0.04 * this.up.atk;
    return (this.level.nightmare ? 1.12 : 1) * (1 + this.level.tier * 0.0015);
  }
  defMult(b, attacker) {
    let d = BTYPES[b.type].def;
    if (attacker === 'player' && b.owner !== 'player' && this.inAura(b)) d *= 0.6; // commander siege
    if (b.owner === 'player') d *= 1 + 0.05 * this.up.def;
    if (b.evolved) d *= 1 + 0.08 * b.evolved;
    return d;
  }
  prodMult(f) {
    let m = 1 + 0.15 * this.buildings.filter(b => b.owner === f && b.type === 'mine').length;
    if (f === 'player') m *= 1 + 0.05 * this.up.prod;
    else m *= this.diff.prod * (1 + this.level.tier * 0.002) * (this.level.nightmare ? 1.25 : 1);
    return m;
  }
  hiddenForPlayer(b) {
    if (b.owner === 'player' || b.owner === 'neutral') return false;
    if (!['fog', 'night'].includes(this.weather)) return false;
    if (Math.hypot(b.x - this.cmd.x, b.z - this.cmd.z) <= this.auraR) return false;
    return !this.buildings.some(o => o.owner === 'player' && Math.hypot(o.x - b.x, o.z - b.z) < 3.2);
  }
  troopPos(t) {
    const r = this.roads[t.road], A = this.buildings[r.a], B = this.buildings[r.b];
    const u = t.dir > 0 ? t.d / r.len : 1 - t.d / r.len;
    return { x: A.x + (B.x - A.x) * u, z: A.z + (B.z - A.z) * u, u };
  }
  emit(type, data) { this.events.push(Object.assign({ type, t: this.time }, data)); }

  // ---------- player / AI commands ----------
  addLink(owner, fromId, toId) {
    const a = this.buildings[fromId], b = this.buildings[toId];
    if (!a || !b || a.owner !== owner || fromId === toId) return false;
    const r = this.road(fromId, toId);
    if (!this.usable(r)) return false;
    if (a.links.includes(toId)) return true;
    if (a.links.length >= this.maxLinks(a)) {
      if (owner !== 'player') return false;
      a.links.shift(); // replace oldest route
    }
    if (b.owner === owner && b.links.includes(fromId)) b.links = b.links.filter(x => x !== fromId);
    a.links.push(toId);
    if (owner === 'player') this.emit('link', { from: fromId, to: toId });
    return true;
  }
  cutLink(fromId, toId) {
    const a = this.buildings[fromId]; if (!a) return;
    a.links = a.links.filter(x => x !== toId);
  }
  upgrade(owner, id) {
    const b = this.buildings[id];
    if (!b || b.owner !== owner || b.level >= 3 || b.type === 'titan') return false;
    const c = UPGRADE_COST[b.level];
    if (b.count < c) return false;
    b.count -= c; b.level++;
    this.emit('upgrade', { id, owner });
    return true;
  }
  repair(owner, roadId) {
    const r = this.roads[roadId]; if (!r || !r.broken) return false;
    const src = [this.buildings[r.a], this.buildings[r.b]].filter(b => b.owner === owner && b.count >= 12).sort((x, y) => y.count - x.count)[0];
    if (!src) return false;
    src.count -= 12; r.broken = false;
    this.emit('repair', { road: roadId, owner });
    return true;
  }
  toggleLights(id) {
    const b = this.buildings[id];
    if (b && b.owner === 'player') { b.lightsOff = !b.lightsOff; return true; }
    return false;
  }
  moveCommander(x, z) { this.cmd.tx = Math.max(-9, Math.min(9, x)); this.cmd.tz = Math.max(-15, Math.min(15, z)); }
  useDrop(id) {
    const b = this.buildings[id];
    if (!this.dropAvailable || !b || b.owner !== 'player') return false;
    this.dropAvailable = false; b.count += 20; this.emit('drop', { id });
    return true;
  }
  useAbility(x, z) {
    if (this.cmd.cdLeft > 0) return false;
    const kind = this.cmd.ability;
    if (kind === 'warden') {
      const b = this.buildings.filter(b => b.owner === 'player').sort((p, q) => Math.hypot(p.x - x, p.z - z) - Math.hypot(q.x - x, q.z - z))[0];
      if (!b || Math.hypot(b.x - x, b.z - z) > 3) return false;
      b.shieldUntil = this.time + 8; this.emit('shield', { id: b.id });
    } else if (kind === 'vanguard') {
      this.emit('airstrike', { x, z });
      this.pending.push({ at: this.time + 1.3, fn: () => this.strike(x, z) });
    } else if (kind === 'frost') {
      this.emit('icestorm', { x, z });
      for (const t of this.troops) { if (t.owner === 'player') continue; const p = this.troopPos(t); if (Math.hypot(p.x - x, p.z - z) < 4.6) t.frozenUntil = this.time + 5; }
      for (const b of this.buildings) if (b.owner !== 'player' && b.owner !== 'neutral' && Math.hypot(b.x - x, b.z - z) < 4.6) b.frozenUntil = this.time + 5;
    } else if (kind === 'ember') {
      this.rallyUntil = this.time + 8; this.emit('rally', {});
    }
    this.cmd.cdLeft = this.cdMax;
    return true;
  }
  strike(x, z) {
    let killed = 0;
    for (const t of this.troops) {
      if (!t.alive || t.owner === 'player' || this.roads[t.road].tunnel) continue;
      const p = this.troopPos(t); if (Math.hypot(p.x - x, p.z - z) < 2.7) { t.alive = false; killed++; }
    }
    const b = this.buildings.filter(b => b.owner !== 'player' && b.owner !== 'neutral').sort((p, q) => Math.hypot(p.x - x, p.z - z) - Math.hypot(q.x - x, q.z - z))[0];
    if (b && Math.hypot(b.x - x, b.z - z) < 2.4 && b.shieldUntil <= this.time) b.count = Math.max(0, b.count - 10);
    this.emit('boom', { x, z, big: true, killed });
  }

  // ---------- simulation ----------
  step(dt) {
    if (this.result) return;
    this.time += dt;
    const T = this.time;
    // pending delayed effects
    if (this.pending.length) {
      const due = this.pending.filter(p => p.at <= T); this.pending = this.pending.filter(p => p.at > T);
      due.forEach(p => p.fn());
    }
    // weather
    this.weatherT += dt;
    if (this.weatherT > this.weatherDur) {
      this.weatherT = 0; this.weatherIdx = (this.weatherIdx + 1) % this.weatherSeq.length;
      const nw = this.weatherSeq[this.weatherIdx];
      if (nw !== this.weather) { this.weather = nw; this.emit('weather', { w: nw }); }
      this.weatherDur = 40 + this.R() * 25;
    }
    if (this.weather === 'storm') {
      this.lightT -= dt;
      if (this.lightT <= 0) {
        this.lightT = 6 + this.R() * 4;
        const cands = this.buildings.filter(b => ['tower', 'fortress', 'artillery'].includes(b.type) && b.owner !== 'neutral');
        if (cands.length) { const b = cands[Math.floor(this.R() * cands.length)]; b.disabledUntil = T + 6; this.emit('lightning', { id: b.id }); }
      }
    }
    // hazards
    const hz = this.level.hazard;
    if (hz === 'ice' || hz === 'lava') {
      this.hazT -= dt;
      if (this.hazT <= 0) {
        if (hz === 'ice') {
          this.hazT = 20 + this.R() * 8;
          const used = new Set(); for (const b of this.buildings) for (const to of b.links) used.add(this.road(b.id, to)); const rs = [...used].filter(r => r && !r.tunnel);
          if (rs.length) {
            const r = rs[Math.floor(this.R() * rs.length)]; r.crackedUntil = T + 12;
            this.cutLink(r.a, r.b); this.cutLink(r.b, r.a);
            for (const t of this.troops) if (t.road === r.id) t.alive = false;
            this.emit('crack', { road: r.id });
          }
        } else {
          this.hazT = 15 + this.R() * 6;
          const bs = this.buildings.filter(b => !b.boss && b.owner !== 'neutral');
          if (bs.length) { const b = bs[Math.floor(this.R() * bs.length)]; if (b.shieldUntil <= T) b.count = Math.max(0, b.count - 5); this.emit('lava', { id: b.id }); }
        }
      }
    }
    // commander
    const c = this.cmd, dx = c.tx - c.x, dz = c.tz - c.z, dd = Math.hypot(dx, dz);
    if (dd > 0.05) { const s = Math.min(dd, 6.5 * dt); c.x += dx / dd * s; c.z += dz / dd * s; c.moving = true; } else c.moving = false;
    if (c.cdLeft > 0) c.cdLeft = Math.max(0, c.cdLeft - dt);

    // production, emission, towers
    const pm = {}; this.factions.forEach(f => pm[f] = this.prodMult(f));
    for (const b of this.buildings) {
      const def = BTYPES[b.type];
      const frozen = b.frozenUntil > T;
      if (b.owner !== 'neutral' && !frozen) {
        const cap = def.cap[b.level];
        let rate = def.prod[b.level] * pm[b.owner];
        if (b.owner === 'player' && this.inAura(b)) rate *= 2;
        if (b.lightsOff) rate *= 0.7;
        if (b.evolved) rate *= 1 + 0.1 * b.evolved;
        if (b.count < cap) b.count = Math.min(cap, b.count + rate * dt);
        else b.count = Math.max(cap, b.count - (0.6 + (b.count - cap) * 0.04) * dt);
        // evolve
        if (this.evolveOn && T - b.heldSince > 40) {
          b.heldSince = T;
          if (b.level < 3 && b.type !== 'titan') { b.level++; this.emit('evolve', { id: b.id }); }
          else if (b.evolved < 2) { b.evolved++; this.emit('evolve', { id: b.id }); }
        }
      }
      // emission along routes
      if (b.links.length && !frozen) {
        const rally = b.owner === 'player' && this.rallyUntil > T ? 2 : 1;
        for (const to of b.links.slice()) {
          const r = this.road(b.id, to);
          if (!this.usable(r)) { this.cutLink(b.id, to); continue; }
          b.emitT[to] = (b.emitT[to] || 0) + dt * FLOW * (1 + 0.25 * b.level) * rally * (1 + Math.min(1, b.count / BTYPES[b.type].cap[b.level]));
          const isTank = b.type === 'factory';
          const elite = this.mergeOn && !isTank && T - b.lastFed < 2.5;
          const cost = isTank ? 3 : elite ? 2 : 1;
          if (b.emitT[to] >= cost) {
            if (b.count >= cost) {
              b.emitT[to] -= cost; b.count -= cost;
              this.spawn(b, to, r, isTank ? 'tank' : elite ? 'elite' : 'inf', cost);
            } else b.emitT[to] = cost;
          }
        }
      }
      // towers / fortress / titan shoot troops
      if (def.fire && b.type !== 'artillery' && b.owner !== 'neutral' && b.disabledUntil <= T && !frozen && !this.sieged(b)) {
        b.fireT -= dt;
        if (b.fireT <= 0) {
          let range = def.range[b.level]; if (this.weather === 'sandstorm') range *= 0.6;
          let best = null, bd = 1e9;
          for (const t of this.troops) {
            if (!t.alive || t.owner === b.owner || this.roads[t.road].tunnel) continue;
            const p = this.troopPos(t), d = Math.hypot(p.x - b.x, p.z - b.z);
            if (d < range && d < bd) { bd = d; best = t; }
          }
          if (best) {
            const rateMul = b.owner === 'player' ? 1 + 0.08 * this.up.tower : 1;
            b.fireT = def.fire[b.level] / rateMul;
            let dmg = best.kind === 'elite' ? 0.5 : 1;
            if (best.kind === 'tank' && best.owner === 'player') dmg /= 1 + 0.06 * this.up.tank;
            best.power -= dmg;
            const p = this.troopPos(best);
            this.emit('shot', { from: b.id, x: p.x, z: p.z, owner: b.owner });
            if (best.power <= 0.01) best.alive = false;
          } else b.fireT = 0.2;
        }
      }
      // artillery and titan shells on buildings
      if ((b.type === 'artillery' || b.type === 'titan') && b.owner !== 'neutral' && b.disabledUntil <= T && !frozen && !this.sieged(b)) {
        b.shellT = (b.shellT ?? 3) - dt;
        if (b.shellT <= 0) {
          const range = b.type === 'titan' ? 9.5 : def.range[b.level];
          const targets = this.buildings.filter(o => o.owner !== b.owner && o.owner !== 'neutral' && Math.hypot(o.x - b.x, o.z - b.z) < range);
          if (targets.length) {
            targets.sort((p, q) => Math.hypot(p.x - b.x, p.z - b.z) - Math.hypot(q.x - b.x, q.z - b.z));
            const tg = b.type === 'titan' ? targets[Math.floor(this.R() * targets.length)] : targets[0];
            const dmg = b.type === 'titan' ? 6 : 3 + b.level;
            b.shellT = b.type === 'titan' ? 4.2 : def.fire[b.level];
            this.emit('shell', { from: b.id, to: tg.id, dur: 1.4 });
            this.pending.push({ at: T + 1.4, fn: () => {
              if (tg.owner !== b.owner && tg.shieldUntil <= this.time) tg.count = Math.max(0, tg.count - dmg);
              this.emit('boom', { x: tg.x, z: tg.z, big: false });
            } });
          } else b.shellT = 1;
        }
      }
    }

    // move troops
    for (const t of this.troops) {
      if (!t.alive || t.frozenUntil > T) continue;
      const r = this.roads[t.road];
      let sp = SPEED[t.kind] * (r.tunnel ? 1.35 : 1);
      if (this.weather === 'snow') sp *= t.kind === 'tank' ? 0.5 : 0.7;
      else if (this.weather === 'sandstorm') sp *= 0.85;
      t.d += sp * dt;
      if (t.d >= r.len) { t.alive = false; this.arrive(t); }
    }
    this.clashes();
    if (this.troops.length > 64 && this.troops.some(t => !t.alive)) this.troops = this.troops.filter(t => t.alive);

    // AI
    for (const f of this.factions) {
      if (f === 'player' && !this.botPlayer) continue;
      const st = this.ai[f]; st.t -= dt;
      if (st.t <= 0) {
        const think = f === 'player' ? (this.opts.botThink || 1.0) : this.diff.think * (this.level.nightmare ? 0.8 : 1) * (1.15 - Math.min(0.35, this.level.tier * 0.004));
        st.t = think * (0.8 + this.R() * 0.4);
        this.aiThink(f, f === 'player' ? (this.opts.botParams || {}) : {});
      }
    }
    if (this.botPlayer && this.cmd.cdLeft <= 0 && this.opts.botAbility) this.botAbility();

    // result check
    this.checkT -= dt;
    if (this.checkT <= 0) {
      this.checkT = 0.4;
      let pAlive = false, eAlive = false, pc = 0;
      for (const b of this.buildings) { if (b.owner === 'player') { pAlive = true; pc++; } else if (b.owner !== 'neutral') eAlive = true; }
      for (const t of this.troops) if (t.alive) { if (t.owner === 'player') pAlive = true; else eAlive = true; }
      this.stats.peak = Math.max(this.stats.peak, pc);
      if (!eAlive) { this.result = 'win'; this.emit('end', { win: true }); }
      else if (!pAlive) { this.result = 'lose'; this.emit('end', { win: false }); }
    }
  }

  spawn(b, to, r, kind, power) {
    let atk = this.atkMult(b.owner);
    if (kind === 'tank') atk *= 1.25 * (b.owner === 'player' ? 1 + 0.06 * this.up.tank : 1);
    if (kind === 'elite') atk *= 1.15;
        const t = { id: this.tid++, owner: b.owner, power, atk, road: r.id, dir: r.a === b.id ? 1 : -1, d: 0, from: b.id, to, kind, alive: true, frozenUntil: 0, lane: (this.tid % 3) - 1 };
    this.troops.push(t);
    if (b.owner === 'player') this.stats.sent += power;
  }

  arrive(t) {
    const b = this.buildings[t.to];
    if (b.owner === t.owner) {
      b.count += t.power;
      if (this.buildings[t.from].owner === t.owner) b.lastFed = this.time;
      return;
    }
    if (b.shieldUntil > this.time) { this.emit('blocked', { id: b.id }); return; }
    const dmg = t.power * t.atk / this.defMult(b, t.owner);
    b.count -= dmg;
    this.emit('hit', { id: b.id, owner: t.owner });
    if (b.count < 0) this.capture(b, t.owner, -b.count);
  }

  capture(b, owner, count) {
    const prev = b.owner;
    b.owner = owner; b.count = count; b.links = []; b.heldSince = this.time; b.lightsOff = false; b.emitT = {};
    if (prev === 'player') this.stats.lost++;
    if (owner === 'player') this.stats.captured++;
    this.emit('capture', { id: b.id, owner, prev, boss: b.boss });
  }

  clashes() {
    const byRoad = new Map();
    for (const t of this.troops) {
      if (!t.alive) continue;
      let arr = byRoad.get(t.road); if (!arr) byRoad.set(t.road, arr = []); arr.push(t);
    }
    for (const [rid, arr] of byRoad) {
      if (arr.length < 2) continue;
      const len = this.roads[rid].len;
      const fwd = arr.filter(t => t.dir > 0).sort((a, b) => b.d - a.d);
      const back = arr.filter(t => t.dir < 0).sort((a, b) => b.d - a.d);
      if (!fwd.length || !back.length) continue;
      for (const f of fwd) {
        if (!f.alive) continue;
        for (const k of back) {
          if (!k.alive || k.owner === f.owner) continue;
          const pf = f.d, pk = len - k.d;
          if (pf + 0.12 < pk) break; // not yet met (back sorted by progress, pk ascending)
          const af = f.power * f.atk, ak = k.power * k.atk;
          if (af > ak) { f.power = (af - ak) / f.atk; k.alive = false; }
          else if (ak > af) { k.power = (ak - af) / k.atk; f.alive = false; }
          else { f.alive = false; k.alive = false; }
          const p = this.troopPos(f);
          this.emit('clash', { x: p.x, z: p.z });
          if (!f.alive) break;
        }
      }
    }
  }

  incoming(f, id) { // power of faction f heading to building id
    let s = 0; for (const t of this.troops) if (t.alive && t.to === id && t.owner === f) s += t.power * t.atk; return s;
  }
  threat(b) {
    let s = 0; for (const t of this.troops) if (t.alive && t.to === b.id && t.owner !== b.owner) s += t.power * t.atk; return s;
  }
  estCount(b, viewer) {
    if (viewer !== 'player' && b.lightsOff && ['night', 'fog'].includes(this.weather)) return this.cap(b) * 0.9;
    return b.count;
  }

  aiThink(f, p) {
    const margin = (p.margin ?? this.diff.margin * (this.level.nightmare ? 0.9 : 1));
    const upChance = p.upChance ?? 0.35;
    const mine = this.buildings.filter(b => b.owner === f);
    const atk = this.atkMult(f);
    // distance (in hops) of every own building to the front line
    const dist = new Map(), q = [];
    for (const b of mine) if (this.neighbors(b).some(n => n.owner !== f)) { dist.set(b.id, 0); q.push(b); }
    while (q.length) { const b = q.shift(); for (const n of this.neighbors(b)) if (n.owner === f && !dist.has(n.id)) { dist.set(n.id, dist.get(b.id) + 1); q.push(n); } }
    const dOf = b => dist.has(b.id) ? dist.get(b.id) : 99;
    for (const b of mine) {
      if (b.frozenUntil > this.time) continue;
      const nb = this.neighbors(b);
      const front = nb.some(n => n.owner !== f);
      // prune links
      for (const to of b.links.slice()) {
        const tb = this.buildings[to];
        if (tb.owner === f) {
          if ((dOf(tb) >= dOf(b) && this.threat(tb) < 1) || (tb.count > this.cap(tb) * 0.95 && this.threat(tb) < tb.count * 0.3)) this.cutLink(b.id, to);
        } else {
          const need = this.estCount(tb, f) * this.defMult(tb);
          if (b.count < 4 && need > this.incoming(f, to) + 14 && b.count < this.cap(b) * 0.5) this.cutLink(b.id, to);
        }
      }
      // upgrade
      if (b.level < 3 && b.type !== 'titan' && b.count >= UPGRADE_COST[b.level] + 8 && this.threat(b) < 4 && this.R() < upChance) {
        this.upgrade(f, b.id); continue;
      }
      // bridge repair
      if (b.count > 28 && this.R() < 0.15) {
        const br = this.roads.find(r => r.broken && (r.a === b.id || r.b === b.id));
        if (br) this.repair(f, br.id);
      }
      if (b.links.length >= this.maxLinks(b)) continue;
      let best = null, bs = 0;
      for (const n of nb) {
        if (b.links.includes(n.id)) continue;
        let s = 0;
        if (n.owner === f) {
          const th = this.threat(n);
          if (th > n.count * 0.6 && b.count > 6 && th > this.threat(b)) s = 40;
          else if (!front && b.count > 10 && dOf(n) < dOf(b)) s = 5; // feed the front line
        } else {
          const est = this.estCount(n, f);
          const inc = this.incoming(f, n.id);
          const need = est * this.defMult(n) * margin + 2 - inc;
          const have = b.count * atk;
          const pref = n.owner === 'neutral' ? 1.6 : (n.owner === 'player' ? (p.focus ? 1 : 2.6 + (p.aggr || 0)) : 1.8);
          if (have >= need) s = (VALUE[n.type] * 10 * pref) / (est + 3) + 2;
          else if (inc > 0 && have + inc * 0.5 > need * 0.85) s = 2.5;
          else if (b.count >= this.cap(b) * 0.88) s = 1 + pref / (est + 5); // full: keep the pressure on
        }
        if (s > bs) { bs = s; best = n; }
      }
      if (best) this.addLink(f, b.id, best.id);
    }
  }

  botAbility() { // test bot: use ability on biggest enemy cluster
    const tg = this.buildings.filter(b => b.owner !== 'player' && b.owner !== 'neutral').sort((a, b) => a.count - b.count)[0];
    if (!tg) return;
    if (this.cmd.ability === 'vanguard' || this.cmd.ability === 'frost') this.useAbility(tg.x, tg.z);
    else if (this.cmd.ability === 'ember') this.useAbility(0, 0);
  }
}

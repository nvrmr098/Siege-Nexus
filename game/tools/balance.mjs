// Headless balance test: a bot plays every level against the AI.
import { genLevel } from '../src/levels.js';
import { Sim } from '../src/sim.js';
const [from = 1, to = 100, diff = 'medium', bot = 'avg', up = '0'] = process.argv.slice(2);
const BOTS = { weak: { margin: 1.35, upChance: 0.2, think: 1.6 }, avg: { margin: 1.15, upChance: 0.35, think: 1.0 }, good: { margin: 1.0, upChance: 0.45, think: 0.6, focus: 1 } };
const bp = BOTS[bot]; let wins = 0, tot = 0; const rows = [];
for (let L = +from; L <= +to; L++) {
  const lv = genLevel(L);
  const u = +up; const s = new Sim(lv, { difficulty: diff, botPlayer: true, botThink: bp.think, botParams: bp, botAbility: true, upgrades: { prod: u, atk: u, def: u, tower: u, tank: u, start: u, cd: u, aura: u } });
  let mt = 0;
  while (!s.result && s.time < 900) {
    s.step(1 / 20); s.events.length = 0;
    if ((mt -= 1 / 20) <= 0) { mt = 3; const fr = s.buildings.filter(b => b.owner === 'player' && s.neighbors(b).some(n => n.owner !== 'player')); if (fr.length) { const b = fr[Math.floor(Math.random() * fr.length)]; s.moveCommander(b.x, b.z); } }
  }
  tot++; if (s.result === 'win') wins++;
  rows.push(`${L}:${s.result ? s.result[0] : 't'}${Math.round(s.time)}`);
}
console.log(diff, bot, 'up' + up, `wins ${wins}/${tot}`); console.log(rows.join(' '));

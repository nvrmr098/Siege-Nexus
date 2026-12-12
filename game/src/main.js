// Siege Nexus: game shell, screens and input.
import { buildTextures } from './textures.js';
import { Renderer } from './render.js';
import { Sim } from './sim.js';
import { genLevel, levelTitle } from './levels.js';
import { FACTIONS, BTYPES, UPGRADE_COST, WORLDS, WEATHER, MECH_TIPS, COMMANDERS, UPGRADES, upgradeCost, SKINS, TROOP_SKINS, BOOSTS, CHESTS, CODES, DIFFICULTY } from './data.js';
import * as A from './audio.js';
import { I } from './icons.js';

// ---------------- save ----------------
const KEY = 'siegenexus_v1';
const DEF = () => ({
  gold: 500, gems: 20, unlocked: 1, stars: {}, nm: { unlocked: 1, stars: {} }, endlessBest: 0,
  upgrades: {}, commanders: ['vanguard'], commander: 'vanguard', skins: ['azure'], skin: 'azure', troopSkins: ['soldier'], troopSkin: 'soldier',
  boosts: { gold2: 0, army: 0, drop: 0 }, settings: { quality: 'high', difficulty: 'medium', music: 0.6, sfx: 0.8, vib: true, tips: true },
  seenTips: {}, daily: { date: '', done: false }, login: { date: '', streak: 0 }, introSeen: false, stats: { wins: 0, captures: 0 },
});
let S;
try { S = Object.assign(DEF(), JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { S = DEF(); }
S.settings = Object.assign(DEF().settings, S.settings); S.boosts = Object.assign(DEF().boosts, S.boosts); S.nm = Object.assign(DEF().nm, S.nm);
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } };
const today = () => new Date().toISOString().slice(0, 10);

// ---------------- helpers ----------------
const $ = (s, r = document) => r.querySelector(s);
const UI = document.getElementById('ui');
const fmt = n => n >= 1e9 ? (n / 1e9).toFixed(n >= 1e10 ? 0 : 1) + 'B' : n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(n >= 1e5 ? 0 : 1) + 'K' : String(Math.floor(n));
const priceHtml = p => p.gold ? `<span class="cur gold" style="padding:3px 9px 3px 3px;font-size:13px"><span class="ic" style="width:18px;height:18px;font-size:10px">${I('coin')}</span>${fmt(p.gold)}</span>` : `<span class="cur gem" style="padding:3px 9px 3px 3px;font-size:13px"><span class="ic" style="width:18px;height:18px;font-size:10px">${I('gem')}</span>${fmt(p.gems)}</span>`;
const afford = p => p.gold ? S.gold >= p.gold : S.gems >= p.gems;
const pay = p => { if (!afford(p)) return false; if (p.gold) S.gold -= p.gold; else S.gems -= p.gems; save(); return true; };
const vib = ms => { if (S.settings.vib && navigator.vibrate) try { navigator.vibrate(ms); } catch (e) { } };
const curBar = () => `<span class="cur gold" id="cGold"><span class="ic">${I('coin')}</span>${fmt(S.gold)}</span><span class="cur gem" id="cGem"><span class="ic">${I('gem')}</span>${fmt(S.gems)}</span>`;
const refreshCur = () => { const g = $('#cGold'), m = $('#cGem'); if (g) g.lastChild.textContent = fmt(S.gold); if (m) m.lastChild.textContent = fmt(S.gems); };
const WC = [['#3fae4a', '#1f5f2a'], ['#e39a3a', '#8a3d12'], ['#5ab0e8', '#1d4f86'], ['#d8452a', '#4a0f0a'], ['#7a4dff', '#1a1046']];
const WEATHER_IC = { clear: 'sun', fog: 'cloud', sandstorm: 'wind', snow: 'snow', storm: 'bolt', night: 'moon' };
const ABIL_IC = { vanguard: 'plane', warden: 'shield', frost: 'snow', ember: 'flag' };
function modal(html, cls = '') { const m = document.createElement('div'); m.className = 'modal'; m.innerHTML = `<div class="panel ${cls}">${html}</div>`; document.body.appendChild(m); return m; }
function closeModals() { document.querySelectorAll('.modal').forEach(m => m.remove()); }
function toast(text, sub = '', color = '#3d8bff') { const t = document.createElement('div'); t.className = 'toast'; t.style.setProperty('--tcol', color); t.innerHTML = `${text}${sub ? `<small>${sub}</small>` : ''}`; document.body.appendChild(t); setTimeout(() => t.remove(), 2000); }
const click = (el, fn) => el && el.addEventListener('click', e => { A.sfx('click'); fn(e); });

// ---------------- renderer ----------------
const canvas = document.getElementById('c');
buildTextures();
const R = new Renderer(canvas);
R.setQuality(S.settings.quality);
A.setVolumes(S.settings.music, S.settings.sfx);
window.addEventListener('resize', () => { R.resize(); R.frame(); });

// ---------------- state ----------------
let mode = 'menu', sim = null, level = null, screen = 'title';
const B = { sel: null, drag: null, armed: false, dropArmed: false, paused: false, ended: false, pointers: new Map(), swipe: null, hudT: 0, opts: null, tipQueue: [] };

function startDemo() {
  const L = Math.max(1, Math.min(100, (S.unlocked > 1 ? S.unlocked : 5)));
  const lv = genLevel(L); lv.weather = ['clear'];
  sim = new Sim(lv, { botPlayer: true, botParams: { margin: 1.05 }, botAbility: false, seed: Date.now() % 1000 });
  level = lv; R.build(lv, sim, { skin: S.skin, troopSkin: S.troopSkin });
  R.camMode = 'orbit'; mode = 'menu';
}

// ---------------- screens ----------------
function showTitle() {
  screen = 'title'; closeModals();
  if (mode !== 'menu') startDemo();
  A.music('menu');
  const L = Math.min(S.unlocked, 100), W = WORLDS[Math.floor((L - 1) / 20)];
  UI.innerHTML = `<div class="screen" id="title">
    <div><div class="topbar"><div class="row">${curBar()}</div><div class="iconbtn" id="tSet" style="width:44px;height:44px;font-size:20px">${I('gear')}</div></div>
    <div class="logo"><div class="l1">SIEGE</div><div class="l2">NEXUS</div><div class="tag">CONQUER EVERY BUILDING</div></div></div>
    <div class="tmenu">
      <div class="trow">
        <div class="iconbtn" id="tMap">${I('map')}<small>CAMPAIGN</small></div>
        <div class="iconbtn" id="tShop">${I('cart')}<small>SHOP</small></div>
        <div class="iconbtn" id="tModes">${I('swords')}<small>MODES</small>${S.unlocked > 5 && S.daily.date !== today() ? '<span class="dot"></span>' : ''}</div>
        <div class="iconbtn" id="tCmd">${I('person')}<small>COMMANDER</small></div>
      </div>
      <button class="btn playbtn" id="tPlay">${S.unlocked > 100 ? 'CAMPAIGN COMPLETE' : 'PLAY'}<small>${S.unlocked > 100 ? 'NIGHTMARE MODE UNLOCKED' : `LEVEL ${L} · ${W.name.toUpperCase()}`}</small></button>
    </div></div>`;
  click($('#tPlay'), () => S.unlocked > 100 ? showModes() : showBrief(L, 'campaign'));
  click($('#tMap'), () => showMap(Math.floor((Math.min(S.unlocked, 100) - 1) / 20), 'campaign'));
  click($('#tShop'), () => showShop('upgrades'));
  click($('#tModes'), showModes);
  click($('#tSet'), showSettings);
  click($('#tCmd'), () => showShop('commanders'));
  dailyLogin();
}

function dailyLogin() {
  const d = today();
  if (S.login.date === d) return;
  const y = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
  S.login.streak = S.login.date === y ? Math.min(7, S.login.streak + 1) : 1; S.login.date = d;
  const gold = 300 * S.login.streak + 200, gems = S.login.streak === 7 ? 50 : 5 * S.login.streak;
  S.gold += gold; S.gems += gems; save();
  setTimeout(() => {
    const m = modal(`<div class="big" style="color:var(--gold)">${I('gift')}</div><h2 class="h">Daily Supply Drop</h2><div class="sub">Day ${S.login.streak} of 7. Log in every day for bigger drops.</div>
      <div class="row" style="justify-content:center;gap:6px;margin:14px 0">${[1, 2, 3, 4, 5, 6, 7].map(k => `<div style="width:34px;height:34px;border-radius:10px;display:flex;align-items:center;justify-content:center;font-family:'Russo One';font-size:13px;${k <= S.login.streak ? 'background:linear-gradient(180deg,#ffe36b,#ffb02e);color:#2a1600' : 'background:rgba(255,255,255,.07);color:var(--dim)'}">${k}</div>`).join('')}</div>
      <div class="rewards">${priceHtml({ gold })}${priceHtml({ gems })}</div>
      <div class="btns"><button class="btn" id="dOk">COLLECT</button></div>`);
    click($('#dOk', m), () => { A.sfx('buy'); m.remove(); refreshCur(); });
  }, 600);
}

function showMap(w, kind = 'campaign') {
  screen = 'map'; closeModals();
  const unlocked = kind === 'nightmare' ? S.nm.unlocked : S.unlocked, stars = kind === 'nightmare' ? S.nm.stars : S.stars;
  const W = WORLDS[w], [c1, c2] = WC[w];
  let wstars = 0; for (let L = w * 20 + 1; L <= w * 20 + 20; L++) wstars += stars[L] || 0;
  UI.innerHTML = `<div class="screen" id="map">
    <div class="topbar"><div class="iconbtn" id="mBack" style="width:44px;height:44px;font-size:20px">${I('back')}</div><div class="row">${curBar()}</div></div>
    <div class="wtabs">${WORLDS.map((x, i) => `<div class="wtab ${i === w ? 'on' : ''} ${unlocked <= i * 20 ? 'lock' : ''}" data-w="${i}" style="--wc1:${WC[i][0]};--wc2:${WC[i][1]}">${unlocked <= i * 20 ? I('lock') + ' ' : ''}${i + 1}. ${x.short}</div>`).join('')}</div>
    <div class="whead" style="--wc1:${c1};--wc2:${c2}"><b>${kind === 'nightmare' ? 'NIGHTMARE · ' : ''}${W.name}</b><span>${W.blurb}</span><div class="wstars">${I('star')} ${wstars}/60</div></div>
    <div class="path" id="path"></div></div>`;
  click($('#mBack'), kind === 'nightmare' ? showModes : showTitle);
  document.querySelectorAll('.wtab').forEach(t => click(t, () => showMap(+t.dataset.w, kind)));
  const path = $('#path'), pw = path.clientWidth, rowH = 96, H = 20 * rowH + 60;
  const pts = [];
  for (let i = 0; i < 20; i++) { const x = pw / 2 + Math.sin(i * 0.9) * pw * 0.3; const y = H - 60 - i * rowH; pts.push([x, y]); }
  let d = `M${pts[0][0]},${pts[0][1]}`; for (let i = 1; i < 20; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; d += ` C${x0},${y0 - rowH / 2} ${x1},${y1 + rowH / 2} ${x1},${y1}`; }
  let html = `<svg class="trail" style="height:${H}px" viewBox="0 0 ${pw} ${H}"><path d="${d}" fill="none" stroke="rgba(255,255,255,.14)" stroke-width="10" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${c1}" stroke-width="4" stroke-dasharray="2 14" stroke-linecap="round"/></svg><div style="height:${H}px"></div>`;
  for (let i = 0; i < 20; i++) {
    const L = w * 20 + i + 1, lock = L > unlocked, boss = L % 10 === 0, st = stars[L] || 0;
    html += `<div class="lnode ${lock ? 'lock' : ''} ${L === unlocked ? 'cur' : ''} ${boss ? 'boss' : ''}" data-l="${L}" style="left:${pts[i][0]}px;top:${pts[i][1] - (boss ? 38 : 31)}px">${lock ? I('lock') : boss ? I('skull') : L}${!lock ? `<div class="st">${[0, 1, 2].map(k => `<i class="${k < st ? '' : 'e'}">★</i>`).join('')}</div>` : ''}</div>`;
  }
  path.innerHTML = html;
  path.querySelectorAll('.lnode').forEach(n => click(n, () => { const L = +n.dataset.l; if (L > unlocked) { A.sfx('error'); return; } showBrief(L, kind); }));
  const cur = path.querySelector('.lnode.cur'); path.scrollTop = cur ? cur.offsetTop - path.clientHeight / 2 : path.scrollHeight;
}

function showBrief(L, kind = 'campaign', seed = 0) {
  A.sfx('open');
  const lv = genLevel(L, kind, seed);
  const W = WORLDS[lv.world];
  const cmd = COMMANDERS.find(c => c.id === S.commander);
  const tip = lv.boss ? MECH_TIPS.boss : (lv.mech ? MECH_TIPS[lv.mech] : null);
  const wset = [...new Set(lv.weather)];
  const opts = { army: false, drop: false, gold2: false };
  const title = kind === 'endless' ? `Endless Siege · Wave ${L}` : kind === 'daily' ? 'Daily Operation' : lv.name;
  const sub = kind === 'campaign' ? `LEVEL ${L} · ${W.name.toUpperCase()}` : kind === 'nightmare' ? `NIGHTMARE ${L} · ${W.name.toUpperCase()}` : W.name.toUpperCase();
  const m = modal(`<div class="brief">
    <div class="lvlname">${lv.boss ? `<span style="color:#ff6a6a">${I('skull')}</span> ` : ''}${title}</div><div class="lvlsub">${sub}</div>
    <div class="sect"><h4>ENEMY FORCES</h4><div class="chips" style="justify-content:flex-start">${lv.factions.map(f => `<span class="chip"><span class="sw" style="background:${FACTIONS[f].css}"></span>${FACTIONS[f].name}</span>`).join('')}${lv.boss ? `<span class="chip" style="border-color:#ff6a6a;color:#ffb0b0">${I('skull')} ${lv.boss === 'titan' ? 'Titan Citadel' : 'Faction Leader'}</span>` : ''}</div>
      <div class="sub" style="text-align:left;font-size:12px">${FACTIONS[lv.factions[0]].motto} The enemy starts stronger and already holds ground.</div></div>
    <div class="sect"><h4>FORECAST</h4><div class="chips" style="justify-content:flex-start">${wset.map(w => `<span class="chip">${I(WEATHER_IC[w])} ${WEATHER[w].name}</span>`).join('')}</div></div>
    ${tip ? `<div class="sect tipcard"><h4>${I('bulb')} ${tip.title.toUpperCase()}</h4><div class="sub" style="text-align:left;font-size:13px">${tip.text}</div></div>` : ''}
    <div class="sect"><div class="cmdpick" id="bCmd"><div class="avatar" style="--ac:${cmd.color}">${I(ABIL_IC[cmd.id])}</div><div style="flex:1"><b class="h" style="font-size:15px">${cmd.name}</b><div class="sub" style="text-align:left;font-size:12px">${cmd.ability}: ${cmd.desc}</div></div><span style="color:var(--dim)">${I('next')}</span></div></div>
    <div class="sect"><h4>BOOSTS</h4>
      ${BOOSTS.map(b => `<div class="toggle" data-b="${b.id}"><div><b style="font-size:14px">${b.name}</b> <span style="color:var(--dim);font-size:12px">x${S.boosts[b.id] || 0}</span><div style="font-size:11px;color:var(--dim)">${b.desc}</div></div><div class="sw2 ${S.boosts[b.id] ? '' : 'disabled'}" style="${S.boosts[b.id] ? '' : 'opacity:.3'}"></div></div>`).join('')}
    </div>
    <div class="sect"><h4>REWARDS</h4><div class="rewards" style="justify-content:flex-start">${priceHtml({ gold: lv.reward.gold })}${lv.reward.gems ? priceHtml({ gems: lv.reward.gems }) : ''}<span class="chip">${DIFFICULTY[S.settings.difficulty].name}</span></div></div>
    <div class="btns"><button class="btn" id="bGo">${I('swords')} DEPLOY</button><button class="btn ghost" id="bX">Back</button></div></div>`);
  m.querySelectorAll('.toggle').forEach(t => click(t, () => { const id = t.dataset.b; if (!S.boosts[id]) { A.sfx('error'); return; } opts[id] = !opts[id]; t.querySelector('.sw2').classList.toggle('on', opts[id]); }));
  click($('#bCmd', m), () => { m.remove(); pickCommander(() => showBrief(L, kind, seed)); });
  click($('#bX', m), () => m.remove());
  click($('#bGo', m), () => { m.remove(); startBattle(L, kind, opts, seed); });
}

function pickCommander(back) {
  const m = modal(`<h2 class="h">Choose Commander</h2><div class="list" style="padding:8px 0">${COMMANDERS.map(c => {
    const own = S.commanders.includes(c.id);
    return `<div class="card" data-c="${c.id}" style="--ac:${c.color};${S.commander === c.id ? 'border-color:#fff;box-shadow:0 0 18px ' + c.color : ''}"><div class="ci">${I(ABIL_IC[c.id])}</div><div class="cb"><b>${c.name}</b><small>${c.ability} · ${c.desc}</small></div>${own ? (S.commander === c.id ? '<span class="owned">ACTIVE</span>' : '<span class="owned" style="color:#fff">SELECT</span>') : `<span style="color:var(--dim)">${I('lock')}</span>`}</div>`;
  }).join('')}</div><div class="btns"><button class="btn ghost" id="pcX">Done</button></div>`);
  m.querySelectorAll('.card').forEach(c => click(c, () => { if (!S.commanders.includes(c.dataset.c)) { A.sfx('error'); toast('LOCKED', 'Unlock in the shop', '#ff6a6a'); return; } S.commander = c.dataset.c; save(); m.remove(); pickCommander(back); }));
  click($('#pcX', m), () => { m.remove(); back && back(); });
}

// ---------------- battle ----------------
function startBattle(L, kind, opts = {}, seed = 0) {
  closeModals();
  const lv = genLevel(L, kind, seed);
  const up = {}; UPGRADES.forEach(u => up[u.id] = S.upgrades[u.id] || 0);
  const used = {};
  for (const k of ['army', 'drop', 'gold2']) if (opts[k] && S.boosts[k] > 0) { S.boosts[k]--; used[k] = true; }
  save();
  sim = new Sim(lv, { difficulty: S.settings.difficulty, upgrades: up, commander: S.commander, extraArmy: used.army, drop: used.drop });
  level = lv; mode = 'battle'; screen = 'hud';
  B.sel = null; B.drag = null; B.armed = false; B.dropArmed = false; B.paused = false; B.ended = false; B.used = used; B.kind = kind; B.seed = seed; B.hintT = 0;
  R.build(lv, sim, { skin: S.skin, troopSkin: S.troopSkin, intro: true });
  R.camMode = 'game'; R.zoom = 1; R.pan.set(0, 0);
  A.music(lv.boss ? 'boss' : 'battle'); A.sfx('whoosh');
  const cmd = COMMANDERS.find(c => c.id === S.commander);
  UI.innerHTML = `<div class="screen" id="hud">
    <div class="hudtop"><div class="hudrow"><div class="hlvl" id="hLvl">${kind === 'endless' ? 'Endless · Wave ' + L : kind === 'daily' ? 'Daily Operation' : (kind === 'nightmare' ? 'NM ' : '') + L + '. ' + lv.name}<small id="hTime">0:00</small></div><div class="iconbtn pbtn" id="hPause">${I('pause')}</div></div>
      <div class="power" id="hPow"></div><div class="wchip" id="hW"></div></div>
    <div class="hudbot"><div id="hLeft">${sim.dropAvailable ? `<div class="iconbtn" id="hDrop" style="width:60px;height:60px;--ac:#7dffb0;color:#7dffb0">${I('target')}<small>DROP +20</small></div>` : ''}</div>
      <div class="abil" id="hAb" style="--ac:${cmd.color};--p:0"><div>${I(ABIL_IC[cmd.id])}<small>${cmd.ability.toUpperCase()}</small></div></div></div></div>`;
  click($('#hPause'), showPause);
  click($('#hAb'), () => { if (sim.cmd.cdLeft > 0) { A.sfx('error'); return; } if (cmd.id === 'ember') { sim.useAbility(0, 0); A.sfx('rally'); return; } B.armed = !B.armed; B.dropArmed = false; setHint(B.armed ? (cmd.id === 'warden' ? 'Tap one of your buildings to shield it' : 'Tap a target on the battlefield') : null); });
  click($('#hDrop'), () => { B.dropArmed = !B.dropArmed; B.armed = false; setHint(B.dropArmed ? 'Tap one of your buildings to drop 20 troops' : null); });
  updateHud(true);
  // tips
  const tip = lv.boss ? 'boss' : lv.mech;
  if (tip && S.settings.tips && !S.seenTips[tip]) {
    S.seenTips[tip] = true; save();
    setTimeout(() => { if (mode === 'battle' && !B.ended) showTip(MECH_TIPS[tip]); }, 2700);
  }
  if (L === 1 && kind === 'campaign') B.tutorial = 1; else B.tutorial = 0;
}

function showTip(t) {
  B.paused = true;
  const m = modal(`<div class="big" style="color:var(--gold)">${I('bulb')}</div><h2 class="h">${t.title}</h2><div class="sub">${t.text}</div><div class="btns"><button class="btn" id="tipOk">GOT IT</button></div>`);
  click($('#tipOk', m), () => { m.remove(); B.paused = false; });
}

let hintEl = null;
function setHint(t) { if (hintEl) { hintEl.remove(); hintEl = null; } if (t) { hintEl = document.createElement('div'); hintEl.className = 'hint'; hintEl.textContent = t; document.body.appendChild(hintEl); } }

function updateHud(force) {
  if (!sim) return;
  const fs = sim.factions, tot = {}; fs.forEach(f => tot[f] = 0);
  for (const b of sim.buildings) if (b.owner !== 'neutral') tot[b.owner] += b.count + 8;
  for (const t of sim.troops) if (t.alive) tot[t.owner] += t.power;
  const sum = Object.values(tot).reduce((a, b) => a + b, 0) || 1;
  const pow = $('#hPow'); if (pow) pow.innerHTML = fs.map(f => `<i style="width:${tot[f] / sum * 100}%;background:${R.css[f]}"></i>`).join('');
  const w = $('#hW'); if (w) w.innerHTML = `${I(WEATHER_IC[sim.weather])} ${WEATHER[sim.weather].name.toUpperCase()}`;
  const t = $('#hTime'); if (t) { const s = Math.floor(sim.time); t.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
  const ab = $('#hAb'); if (ab) { const p = 100 * (1 - sim.cmd.cdLeft / sim.cdMax); ab.style.setProperty('--p', p.toFixed(1)); ab.classList.toggle('ready', sim.cmd.cdLeft <= 0); ab.classList.toggle('armed', B.armed); }
  const dr = $('#hDrop'); if (dr && !sim.dropAvailable) dr.remove();
  if (B.sel != null) renderSel();
}

function renderSel() {
  let p = $('#selp');
  const b = sim.buildings[B.sel];
  if (!b) return;
  const own = b.owner === 'player', def = BTYPES[b.type];
  const hidden = sim.hiddenForPlayer(b);
  const key = [b.owner, b.level, b.type, Math.floor(b.count), b.links.length, b.lightsOff, sim.weather, sim.inAura(b)].join('|');
  if (p && p.dataset.key === key) return;
  if (!p) { p = document.createElement('div'); p.id = 'selp'; p.className = 'panel selpanel'; document.body.appendChild(p); }
  p.dataset.key = key;
  const night = sim.weather === 'night' || sim.nightWorld;
  const canUp = own && b.level < 3 && b.type !== 'titan';
  const cost = canUp ? UPGRADE_COST[b.level] : 0;
  p.innerHTML = `<div class="row"><div><b style="color:${R.css[b.owner]}">${def.name}</b> <span style="color:var(--dim);font-size:12px;font-weight:800">LV ${b.level + 1}${b.evolved ? ' ' + '★'.repeat(b.evolved) : ''} · ${b.owner === 'neutral' ? 'Neutral' : FACTIONS[b.owner === 'player' ? 'player' : b.owner].name}</span></div><span class="h" style="font-size:16px">${hidden ? '?' : Math.floor(b.count)}<span style="color:var(--dim);font-size:12px">/${def.cap[b.level]}</span></span></div>
    <p>${def.desc}${own ? ` Routes ${b.links.length}/${sim.maxLinks(b)} · ${(def.prod[b.level] * 60).toFixed(0)} troops/min${sim.inAura(b) ? ' (x2 commander)' : ''}.` : (sim.sieged(b) ? ' Under siege: 40% weaker, towers silenced.' : '')}${canUp ? `<br><b style="font-size:12px;color:#ffd15a">Next level: ${(def.prod[b.level + 1] * 60).toFixed(0)} troops/min, ${Math.min(4, sim.maxLinks(b) + 1)} routes, +25% sending speed, cap ${def.cap[b.level + 1]}.</b>` : ''}</p>
    ${own ? `<div class="row" style="gap:8px">
      ${canUp ? `<button class="btn small ${b.count >= cost ? '' : 'disabled'}" id="sUp" style="flex:1">${I('up')} UPGRADE · ${cost}</button>` : `<button class="btn small disabled" style="flex:1">MAX LEVEL</button>`}
      ${b.links.length ? `<button class="btn small ghost" id="sCut">${I('cut')} CUT</button>` : ''}
      ${night ? `<button class="btn small ghost" id="sLight">${I('bulb')} ${b.lightsOff ? 'ON' : 'OFF'}</button>` : ''}
    </div>` : ''}`;
  click($('#sUp', p), () => { if (sim.upgrade('player', b.id)) { A.sfx('upgrade'); vib(20); } else A.sfx('error'); p.dataset.key = ''; renderSel(); });
  click($('#sCut', p), () => { b.links = []; A.sfx('cut'); p.dataset.key = ''; renderSel(); });
  click($('#sLight', p), () => { sim.toggleLights(b.id); p.dataset.key = ''; renderSel(); });
}
function clearSel() { B.sel = null; const p = $('#selp'); if (p) p.remove(); }

function showPause() {
  if (B.ended) return;
  B.paused = true; A.sfx('open');
  const m = modal(`<h2 class="h">Paused</h2><div class="sub">${level.name}</div>
    <div class="btns"><button class="btn" id="pRes">${I('play')} RESUME</button>
    <div class="row"><button class="btn blue" id="pRe">${I('replay')} RESTART</button><button class="btn ghost" id="pSet">${I('gear')}</button></div>
    <button class="btn ghost" id="pQuit">${I('home')} QUIT TO MENU</button></div>`);
  click($('#pRes', m), () => { m.remove(); B.paused = false; });
  click($('#pRe', m), () => { m.remove(); startBattle(level.L, B.kind, {}, B.seed); });
  click($('#pSet', m), () => { m.remove(); showSettings(true); });
  click($('#pQuit', m), () => { m.remove(); clearSel(); setHint(null); showTitle(); });
}

function finishBattle(win) {
  B.ended = true; clearSel(); setHint(null);
  const st = sim.stats, kind = B.kind, L = level.L;
  const stars = win ? 1 + (sim.time <= level.par ? 1 : 0) + (st.lost === 0 ? 1 : 0) : 0;
  const dm = { medium: 1, hard: 1.3, brutal: 1.7 }[S.settings.difficulty];
  let gold = 0, gems = 0;
  if (win) {
    gold = Math.round(level.reward.gold * (1 + 0.25 * (stars - 1)) * dm * (kind === 'nightmare' ? 1.6 : 1) * (B.used.gold2 ? 2 : 1));
    const prev = kind === 'nightmare' ? (S.nm.stars[L] || 0) : kind === 'campaign' ? (S.stars[L] || 0) : 0;
    if (kind === 'campaign' || kind === 'nightmare') { if (!prev) gems += level.reward.gems; if (stars === 3 && prev < 3) gems += 5; }
    if (kind === 'campaign') { S.stars[L] = Math.max(prev, stars); S.unlocked = Math.max(S.unlocked, L + 1); }
    if (kind === 'nightmare') { S.nm.stars[L] = Math.max(prev, stars); S.nm.unlocked = Math.max(S.nm.unlocked, L + 1); gems += 2; }
    if (kind === 'endless') { S.endlessBest = Math.max(S.endlessBest, L); gems += 3 + Math.floor(L / 3); }
    if (kind === 'daily') { S.daily = { date: today(), done: true }; gems += 30; gold += 2000; }
    S.stats.wins++;
  } else gold = Math.round(level.reward.gold * 0.25);
  S.stats.captures += st.captured;
  S.gold += gold; S.gems += gems; save();
  setTimeout(() => {
    R.camMode = 'victory';
    A.music('menu'); A.sfx(win ? 'victory' : 'defeat');
    const s = Math.floor(sim.time);
    const next = kind === 'endless' ? L + 1 : L + 1;
    const hasNext = win && (kind === 'endless' || (kind === 'campaign' && L < 100) || (kind === 'nightmare' && L < 100));
    const m = modal(`<div class="result"><div class="ttl ${win ? 'win' : 'lose'}">${win ? 'VICTORY' : 'DEFEAT'}</div>
      <div class="sub">${win ? (level.boss ? 'The enemy stronghold has fallen.' : 'Every enemy building is yours.') : 'Your forces were overrun. Upgrade and strike back.'}</div>
      ${win ? `<div class="stars"><span>★</span><span>★</span><span>★</span></div>` : '<div style="height:14px"></div>'}
      <div class="stats"><div><b>${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}</b><small>TIME</small></div><div><b>${st.captured}</b><small>CAPTURED</small></div><div><b>${st.lost}</b><small>LOST</small></div></div>
      ${win ? `<div class="sub" style="font-size:12px">★ Victory · ★ Under ${Math.floor(level.par / 60)}:${String(level.par % 60).padStart(2, '0')} · ★ Lose no building</div>` : ''}
      <div class="rewards" style="margin-top:10px">${priceHtml({ gold })}${gems ? priceHtml({ gems }) : ''}${B.used.gold2 && win ? '<span class="chip">x2 GOLD</span>' : ''}</div>
      <div class="btns">${hasNext ? `<button class="btn" id="rNext">${I('next')} NEXT</button>` : win ? '' : `<button class="btn" id="rRetry">${I('replay')} RETRY</button>`}
        <div class="row"><button class="btn blue" id="rShop">${I('up')} UPGRADES</button><button class="btn ghost" id="rMap">${I('map')} MAP</button></div>
        ${win && hasNext ? `<button class="btn ghost small" id="rRetry">${I('replay')} Replay level</button>` : ''}</div></div>`);
    if (win) m.querySelectorAll('.stars span').forEach((e, i) => setTimeout(() => { if (i < stars) { e.classList.add('on'); A.sfx('star', i); vib(30); } }, 500 + i * 450));
    click($('#rNext', m), () => { m.remove(); if (kind === 'endless') startBattle(next, 'endless', {}, 0); else showBrief(next, kind); });
    click($('#rRetry', m), () => { m.remove(); startBattle(L, kind, {}, B.seed); });
    click($('#rShop', m), () => { m.remove(); showShop('upgrades'); });
    click($('#rMap', m), () => { m.remove(); if (kind === 'campaign' || kind === 'nightmare') showMap(Math.floor((Math.min(kind === 'nightmare' ? S.nm.unlocked : S.unlocked, 100) - 1) / 20), kind); else showModes(); });
  }, win ? 1600 : 1200);
}

// ---------------- shop ----------------
function showShop(tab = 'upgrades') {
  screen = 'shop'; closeModals();
  if (mode !== 'menu') startDemo();
  const tabs = [['upgrades', 'Upgrades'], ['commanders', 'Commanders'], ['skins', 'Skins'], ['boosts', 'Boosts'], ['chests', 'Chests'], ['codes', 'Codes']];
  UI.innerHTML = `<div class="screen" id="shop"><div class="topbar"><div class="iconbtn" id="sBack" style="width:44px;height:44px;font-size:20px">${I('back')}</div><div class="h" style="font-size:20px">SHOP</div><div class="row">${curBar()}</div></div>
    <div class="tabs">${tabs.map(([k, n]) => `<div class="tab ${k === tab ? 'on' : ''}" data-t="${k}">${n}</div>`).join('')}</div><div class="list" id="sList"></div></div>`;
  click($('#sBack'), showTitle);
  document.querySelectorAll('.tab').forEach(t => click(t, () => showShop(t.dataset.t)));
  const list = $('#sList');
  const ICON = { prod: 'up', atk: 'swords', def: 'shield', tower: 'tower', tank: 'target', start: 'person', cd: 'clock', aura: 'star' };
  if (tab === 'upgrades') {
    list.innerHTML = `<div class="sub" style="font-size:12px">Permanent upgrades apply to every battle.</div>` + UPGRADES.map((u, i) => {
      const lv = S.upgrades[u.id] || 0, max = lv >= u.max, p = { gold: upgradeCost(u, lv) };
      return `<div class="card" style="animation-delay:${i * 30}ms;--ac:#3d8bff"><div class="ci">${I(ICON[u.id])}</div><div class="cb"><b>${u.name}</b><small>${u.desc} · now +${u.id === 'start' ? lv * 3 + ' troops' : (u.id === 'cd' ? lv * 4 : u.id === 'prod' || u.id === 'def' ? lv * 5 : u.id === 'atk' ? lv * 4 : u.id === 'tower' ? lv * 8 : lv * 6) + '%'}</small><div class="lvlbar">${Array.from({ length: u.max }, (_, k) => `<i class="${k < lv ? 'on' : ''}"></i>`).join('')}</div></div>
        ${max ? '<span class="owned">MAX</span>' : `<button class="btn small ${afford(p) ? '' : 'disabled'}" data-u="${u.id}">${priceHtml(p)}</button>`}</div>`;
    }).join('');
    list.querySelectorAll('[data-u]').forEach(b => click(b, () => { const u = UPGRADES.find(x => x.id === b.dataset.u), lv = S.upgrades[u.id] || 0; if (pay({ gold: upgradeCost(u, lv) })) { S.upgrades[u.id] = lv + 1; save(); A.sfx('buy'); vib(25); showShop('upgrades'); } }));
  } else if (tab === 'commanders') {
    list.innerHTML = COMMANDERS.map((c, i) => {
      const own = S.commanders.includes(c.id);
      return `<div class="card" style="animation-delay:${i * 40}ms;--ac:${c.color}"><div class="ci">${I(ABIL_IC[c.id])}</div><div class="cb"><b>${c.name}</b><small><b style="font-size:12px;display:inline;color:${c.color}">${c.ability}</b> · ${c.desc} Cooldown ${c.cd}s.</small></div>
        ${own ? (S.commander === c.id ? '<span class="owned">ACTIVE</span>' : `<button class="btn small blue" data-sel="${c.id}">SELECT</button>`) : `<button class="btn small ${afford(c.price) ? '' : 'disabled'}" data-buy="${c.id}">${priceHtml(c.price)}</button>`}</div>`;
    }).join('');
    list.querySelectorAll('[data-sel]').forEach(b => click(b, () => { S.commander = b.dataset.sel; save(); showShop('commanders'); }));
    list.querySelectorAll('[data-buy]').forEach(b => click(b, () => { const c = COMMANDERS.find(x => x.id === b.dataset.buy); if (pay(c.price)) { S.commanders.push(c.id); S.commander = c.id; save(); A.sfx('buy'); toast('UNLOCKED', c.name, c.color); showShop('commanders'); } }));
  } else if (tab === 'skins') {
    list.innerHTML = `<div class="sub" style="font-size:12px">Army colors</div>` + SKINS.map((s, i) => {
      const own = S.skins.includes(s.id);
      return `<div class="card" style="animation-delay:${i * 30}ms;--ac:${s.css}"><div class="ci">${I('palette')}</div><div class="cb"><b>${s.name}</b><small>Buildings, routes and troops in ${s.name}.</small></div>
        ${own ? (S.skin === s.id ? '<span class="owned">EQUIPPED</span>' : `<button class="btn small blue" data-eq="${s.id}">EQUIP</button>`) : `<button class="btn small ${afford(s.price) ? '' : 'disabled'}" data-buy="${s.id}">${priceHtml(s.price)}</button>`}</div>`;
    }).join('') + `<div class="sub" style="font-size:12px;margin-top:6px">Troop skins</div>` + TROOP_SKINS.map((s, i) => {
      const own = S.troopSkins.includes(s.id);
      return `<div class="card" style="--ac:${s.id === 'carrot' ? '#ff7a1c' : '#3d8bff'}"><div class="ci">${I(s.id === 'carrot' ? 'flame' : 'person')}</div><div class="cb"><b>${s.name}</b><small>${s.id === 'carrot' ? 'A secret faction from another war. Your soldiers become angry carrots.' : 'Standard infantry with helmets and rifles.'}</small></div>
        ${own ? (S.troopSkin === s.id ? '<span class="owned">EQUIPPED</span>' : `<button class="btn small blue" data-teq="${s.id}">EQUIP</button>`) : `<button class="btn small ${afford(s.price) ? '' : 'disabled'}" data-tbuy="${s.id}">${priceHtml(s.price)}</button>`}</div>`;
    }).join('');
    list.querySelectorAll('[data-eq]').forEach(b => click(b, () => { S.skin = b.dataset.eq; save(); startDemo(); showShop('skins'); }));
    list.querySelectorAll('[data-buy]').forEach(b => click(b, () => { const s = SKINS.find(x => x.id === b.dataset.buy); if (pay(s.price)) { S.skins.push(s.id); S.skin = s.id; save(); A.sfx('buy'); startDemo(); showShop('skins'); } }));
    list.querySelectorAll('[data-teq]').forEach(b => click(b, () => { S.troopSkin = b.dataset.teq; save(); startDemo(); showShop('skins'); }));
    list.querySelectorAll('[data-tbuy]').forEach(b => click(b, () => { const s = TROOP_SKINS.find(x => x.id === b.dataset.tbuy); if (pay(s.price)) { S.troopSkins.push(s.id); S.troopSkin = s.id; save(); A.sfx('buy'); startDemo(); showShop('skins'); } }));
  } else if (tab === 'boosts') {
    list.innerHTML = `<div class="sub" style="font-size:12px">Switch boosts on in the battle briefing.</div>` + BOOSTS.map((b, i) => `<div class="card" style="animation-delay:${i * 30}ms;--ac:#7dffb0"><div class="ci">${I(b.id === 'gold2' ? 'coin' : b.id === 'army' ? 'person' : 'target')}</div><div class="cb"><b>${b.name} <span style="color:var(--dim);font-size:12px">x${S.boosts[b.id] || 0}</span></b><small>${b.desc}</small></div><button class="btn small ${afford(b.price) ? '' : 'disabled'}" data-b="${b.id}">${priceHtml(b.price)}</button></div>`).join('');
    list.querySelectorAll('[data-b]').forEach(x => click(x, () => { const b = BOOSTS.find(y => y.id === x.dataset.b); if (pay(b.price)) { S.boosts[b.id] = (S.boosts[b.id] || 0) + 1; save(); A.sfx('buy'); showShop('boosts'); } }));
  } else if (tab === 'chests') {
    list.innerHTML = CHESTS.map((c, i) => `<div class="card" style="animation-delay:${i * 40}ms;--ac:${['#c98a4a', '#b7c8ee', '#ffcf4a'][i]}"><div class="ci">${I('chest')}</div><div class="cb"><b>${c.name}</b><div class="odds">${c.odds.map(o => `${o[0]}: ${o[1]}%`).join(' · ')}</div></div><button class="btn small ${afford(c.price) ? '' : 'disabled'}" data-c="${c.id}">${priceHtml(c.price)}</button></div>`).join('');
    list.querySelectorAll('[data-c]').forEach(x => click(x, () => { const c = CHESTS.find(y => y.id === x.dataset.c); if (pay(c.price)) openChest(c); }));
  } else if (tab === 'codes') {
    list.innerHTML = `<div class="panel codebox"><div class="big" style="color:var(--gold)">${I('key')}</div><h2 class="h">Redeem Code</h2><div class="sub">Enter a code to claim rewards.</div>
      <input id="code" maxlength="20" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="ENTER CODE"><button class="btn" id="redeem">REDEEM</button><div class="codemsg" id="codeMsg"></div></div>`;
    const inp = $('#code');
    const go = () => {
      const code = inp.value.trim().toLowerCase(), r = CODES[code], msg = $('#codeMsg');
      if (!r) { A.sfx('error'); msg.style.color = '#ff6a6a'; msg.textContent = 'Invalid code'; vib(60); return; }
      if (r.gold) S.gold += r.gold; if (r.gems) S.gems += r.gems; save(); refreshCur();
      A.sfx('buy'); vib(40); msg.style.color = 'var(--green)';
      msg.textContent = `Code redeemed: +${r.gold ? r.gold.toLocaleString('en-US') + ' gold' : r.gems.toLocaleString('en-US') + ' gems'}`;
      inp.value = '';
    };
    click($('#redeem'), go); inp.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  }
}

function openChest(c) {
  const roll = Math.random() * 100; let acc = 0, pick = 0;
  for (let i = 0; i < c.odds.length; i++) { acc += c.odds[i][1]; if (roll < acc) { pick = i; break; } }
  const R2 = (a, b) => Math.round(a + Math.random() * (b - a));
  let gold = 0, gems = 0, txt = '';
  if (c.id === 'bronze') { if (pick === 0) gold = R2(1000, 3000); else if (pick === 1) gems = R2(10, 30); else { const b = BOOSTS[R2(0, 2)]; S.boosts[b.id]++; txt = b.name; } }
  if (c.id === 'silver') { if (pick === 0) gold = R2(4000, 10000); else if (pick === 1) gems = R2(40, 90); else { for (let k = 0; k < 2; k++) { const b = BOOSTS[R2(0, 2)]; S.boosts[b.id]++; } txt = '2 Boosts'; } }
  if (c.id === 'gold') { if (pick === 0) gold = R2(15000, 40000); else if (pick === 1) gems = R2(150, 300); else { const s = SKINS.find(x => !S.skins.includes(x.id)); if (s) { S.skins.push(s.id); txt = s.name + ' skin'; } else gems = 400; } }
  S.gold += gold; S.gems += gems; save();
  A.sfx('open');
  const m = modal(`<div class="chestanim" style="color:var(--gold)">${I('chest')}</div><h2 class="h">${c.name}</h2><div class="sub">Opening...</div>`);
  setTimeout(() => {
    A.sfx('buy'); vib(50);
    m.querySelector('.panel').innerHTML = `<div class="big" style="color:var(--gold)">${I('gift')}</div><h2 class="h">You got</h2><div class="rewards" style="margin:14px 0">${gold ? priceHtml({ gold }) : ''}${gems ? priceHtml({ gems }) : ''}${txt ? `<span class="chip">${txt}</span>` : ''}</div><div class="btns"><button class="btn" id="chOk">AWESOME</button></div>`;
    click($('#chOk', m), () => { m.remove(); showShop('chests'); });
  }, 1500);
}

// ---------------- modes ----------------
function showModes() {
  screen = 'modes'; closeModals();
  if (mode !== 'menu') startDemo();
  const done100 = S.unlocked > 100, dailyOpen = S.unlocked > 5, dailyDone = S.daily.date === today() && S.daily.done;
  UI.innerHTML = `<div class="screen" id="modes"><div class="topbar"><div class="iconbtn" id="moBack" style="width:44px;height:44px;font-size:20px">${I('back')}</div><div class="h" style="font-size:20px">GAME MODES</div><div class="row">${curBar()}</div></div>
    <div class="list">
      <div class="mode" style="--wc1:#2f7bff;--wc2:#0e2a6e"><div class="mi">${I('map')}</div><b>Campaign</b><p>100 levels across five worlds. Level ${Math.min(S.unlocked, 100)} is waiting.</p><button class="btn small" id="moCamp">CONTINUE</button></div>
      <div class="mode ${dailyOpen ? '' : 'lock'}" style="--wc1:#1fb58a;--wc2:#0b4a3a"><div class="mi">${I('cal')}</div><b>Daily Operation</b><p>${dailyOpen ? (dailyDone ? 'Completed today. A new operation arrives tomorrow.' : 'A new battle every day. Win it for 30 gems and 2,000 gold.') : 'Unlocks after level 5.'}</p>${dailyOpen && !dailyDone ? '<button class="btn small" id="moDaily">DEPLOY</button>' : ''}</div>
      <div class="mode ${done100 ? '' : 'lock'}" style="--wc1:#b3122a;--wc2:#2a040a"><div class="mi">${I('skull')}</div><b>Nightmare</b><p>${done100 ? `All 100 levels again. Stronger, faster, smarter enemies. Progress ${S.nm.unlocked - 1}/100.` : `Complete level 100 to unlock. Progress ${Math.min(100, S.unlocked - 1)}/100.`}</p>${done100 ? '<button class="btn small" id="moNm">ENTER</button>' : ''}</div>
      <div class="mode ${done100 ? '' : 'lock'}" style="--wc1:#7a4dff;--wc2:#1a1046"><div class="mi">${I('inf')}</div><b>Endless Siege</b><p>${done100 ? `Random maps that get harder every wave. Best: wave ${S.endlessBest}.` : 'Complete level 100 to unlock.'}</p>${done100 ? '<button class="btn small" id="moEnd">START</button>' : ''}</div>
    </div></div>`;
  click($('#moBack'), showTitle);
  click($('#moCamp'), () => showMap(Math.floor((Math.min(S.unlocked, 100) - 1) / 20)));
  click($('#moDaily'), () => { const d = new Date(); const seed = d.getFullYear() * 400 + d.getMonth() * 32 + d.getDate(); showBrief(30 + seed % 60, 'daily', seed); });
  click($('#moNm'), () => showMap(Math.floor((Math.min(S.nm.unlocked, 100) - 1) / 20), 'nightmare'));
  click($('#moEnd'), () => showBrief(1, 'endless'));
}

// ---------------- settings ----------------
function showSettings(fromPause = false) {
  const st = S.settings;
  const seg = (k, vals) => `<div class="seg" data-k="${k}">${vals.map(([v, n]) => `<button class="${st[k] === v ? 'on' : ''}" data-v="${v}">${n}</button>`).join('')}</div>`;
  const m = modal(`<h2 class="h">Settings</h2><div style="display:flex;flex-direction:column;gap:10px;margin-top:10px">
    <div class="set"><h4>GRAPHICS</h4>${seg('quality', [['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']])}</div>
    <div class="set"><h4>DIFFICULTY</h4>${seg('difficulty', [['medium', 'Medium'], ['hard', 'Hard'], ['brutal', 'Brutal']])}<div class="sub" style="font-size:11px;margin-top:6px;text-align:left">Hard pays 30% more gold, Brutal 70% more.</div></div>
    <div class="set"><h4>AUDIO</h4><div class="slab"><span>Music</span><span id="mv">${Math.round(st.music * 100)}</span></div><input type="range" min="0" max="1" step="0.05" value="${st.music}" id="sMus"><div class="slab"><span>Effects</span><span id="sv">${Math.round(st.sfx * 100)}</span></div><input type="range" min="0" max="1" step="0.05" value="${st.sfx}" id="sSfx"></div>
    <div class="set"><div class="toggle" id="tVib"><b>Vibration</b><div class="sw2 ${st.vib ? 'on' : ''}"></div></div><div class="toggle" id="tTips"><b>Battle tips</b><div class="sw2 ${st.tips ? 'on' : ''}"></div></div></div>
    ${fromPause ? '' : `<div class="row"><button class="btn ghost small" id="sIntro" style="flex:1">${I('replay')} Replay intro</button><button class="btn ghost small" id="sReset" style="flex:1;color:#ff8a8a">Reset progress</button></div>`}
    <button class="btn" id="sOk">DONE</button><div class="sub" style="font-size:11px">Siege Nexus v1.0</div></div>`);
  m.querySelectorAll('.seg').forEach(sg => sg.querySelectorAll('button').forEach(b => click(b, () => {
    st[sg.dataset.k] = b.dataset.v; save(); sg.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    if (sg.dataset.k === 'quality') { R.setQuality(st.quality); if (mode === 'battle') { const keep = sim; R.build(level, keep, { skin: S.skin, troopSkin: S.troopSkin }); } else startDemo(); }
  })));
  $('#sMus', m).addEventListener('input', e => { st.music = +e.target.value; $('#mv', m).textContent = Math.round(st.music * 100); A.setVolumes(st.music, st.sfx); save(); });
  $('#sSfx', m).addEventListener('input', e => { st.sfx = +e.target.value; $('#sv', m).textContent = Math.round(st.sfx * 100); A.setVolumes(st.music, st.sfx); save(); });
  click($('#tVib', m), () => { st.vib = !st.vib; $('#tVib .sw2', m).classList.toggle('on', st.vib); save(); });
  click($('#tTips', m), () => { st.tips = !st.tips; $('#tTips .sw2', m).classList.toggle('on', st.tips); save(); });
  click($('#sIntro', m), () => { m.remove(); playIntro(showTitle); });
  click($('#sReset', m), () => {
    const c = modal(`<h2 class="h">Reset progress?</h2><div class="sub">All levels, gold, gems and unlocks will be erased.</div><div class="btns"><button class="btn" id="rsY" style="background:linear-gradient(180deg,#ff7a7a,#d92b2b);color:#fff;box-shadow:0 5px 0 #6a0000">ERASE EVERYTHING</button><button class="btn ghost" id="rsN">Cancel</button></div>`);
    click($('#rsN', c), () => c.remove());
    click($('#rsY', c), () => { S = DEF(); S.introSeen = true; save(); closeModals(); startDemo(); showTitle(); });
  });
  click($('#sOk', m), () => { m.remove(); if (fromPause) showPause(); else if (screen === 'title') showTitle(); });
}

// ---------------- intro ----------------
function playIntro(done) {
  const el = document.createElement('div'); el.className = 'screen'; el.id = 'splash';
  el.innerHTML = `<video id="iv" playsinline webkit-playsinline preload="auto" src="intro.webm"></video><button class="btn ghost small" id="skip">SKIP ${I('next')}</button>`;
  document.body.appendChild(el);
  const v = $('#iv', el); let fin = false;
  const end = () => { if (fin) return; fin = true; el.style.transition = 'opacity .5s'; el.style.opacity = 0; setTimeout(() => el.remove(), 500); S.introSeen = true; save(); done(); };
  v.addEventListener('ended', end); v.addEventListener('error', end);
  click($('#skip', el), end);
  v.volume = Math.max(0.2, S.settings.music);
  const p = v.play(); if (p && p.catch) p.catch(() => end());
  setTimeout(() => { if (!fin && v.currentTime === 0) end(); }, 4000);
}

// ---------------- input ----------------
function segCross(a, b, c, d) {
  const o = (p, q, r) => (q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x);
  return (o(a, b, c) > 0) !== (o(a, b, d) > 0) && (o(c, d, a) > 0) !== (o(c, d, b) > 0);
}
canvas.addEventListener('pointerdown', e => {
  A.unlock();
  if (mode !== 'battle' || B.paused || B.ended) return;
  canvas.setPointerCapture(e.pointerId);
  B.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now() });
  if (B.pointers.size === 2) { B.drag = null; B.swipe = null; const [p, q] = [...B.pointers.values()]; B.pinch = { d: Math.hypot(p.x - q.x, p.y - q.y), z: R.zoom, mx: (p.x + q.x) / 2, my: (p.y + q.y) / 2, pan: R.pan.clone() }; return; }
  const { p, b } = R.buildingAt(e.clientX, e.clientY, sim);
  if (b && b.owner === 'player' && !B.armed && !B.dropArmed) { B.drag = { from: b, to: { x: p.x, z: p.z }, valid: false, target: null }; }
  else B.swipe = { last: p, moved: 0, cut: 0 };
});
canvas.addEventListener('pointermove', e => {
  if (mode !== 'battle' || !B.pointers.has(e.pointerId)) return;
  const pt = B.pointers.get(e.pointerId); pt.x = e.clientX; pt.y = e.clientY;
  if (B.pinch && B.pointers.size === 2) {
    const [p, q] = [...B.pointers.values()]; const d = Math.hypot(p.x - q.x, p.y - q.y);
    R.zoom = Math.max(0.9, Math.min(2.0, B.pinch.z * d / B.pinch.d));
    const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2; const k = 0.035 / R.zoom;
    R.pan.set(Math.max(-8, Math.min(8, B.pinch.pan.x - (mx - B.pinch.mx) * k)), Math.max(-12, Math.min(12, B.pinch.pan.y - (my - B.pinch.my) * k)));
    if (R.zoom <= 1.02) R.pan.multiplyScalar(0.9);
    return;
  }
  const p = R.pick(e.clientX, e.clientY);
  if (B.drag) {
    B.drag.to = { x: p.x, z: p.z };
    const { b } = R.buildingAt(e.clientX, e.clientY, sim);
    const ok = b && b.id !== B.drag.from.id && sim.canLink(B.drag.from.id, b.id);
    B.drag.target = ok ? b : null; B.drag.valid = !!ok;
    if (ok) B.drag.to = { x: b.x, z: b.z };
  } else if (B.swipe) {
    const a = B.swipe.last; B.swipe.moved += Math.hypot(p.x - a.x, p.z - a.z);
    for (const b of sim.buildings) if (b.owner === 'player') for (const to of b.links.slice()) {
      const t = sim.buildings[to]; if (segCross(a, p, b, t)) { sim.cutLink(b.id, to); B.swipe.cut++; A.sfx('cut'); vib(15); R.fx.sparkle((a.x + p.x) / 2, 0.2, (a.z + p.z) / 2, 0xffffff, 10); }
    }
    B.swipe.last = p;
  }
});
const endPointer = e => {
  if (mode !== 'battle' || !B.pointers.has(e.pointerId)) return;
  const pt = B.pointers.get(e.pointerId); B.pointers.delete(e.pointerId);
  if (B.pinch) { if (B.pointers.size === 0) B.pinch = null; return; }
  const tap = Math.hypot(pt.x - pt.sx, pt.y - pt.sy) < 12 && performance.now() - pt.t < 450;
  const { p, b } = R.buildingAt(e.clientX, e.clientY, sim);
  if (B.armed) {
    if (tap) { if (sim.useAbility(p.x, p.z)) { const id = sim.cmd.ability; A.sfx({ vanguard: 'jet', warden: 'shield', frost: 'ice' }[id] || 'rally'); vib(30); B.armed = false; setHint(null); } else { A.sfx('error'); setHint(sim.cmd.ability === 'warden' ? 'Tap closer to one of your buildings' : null); } }
    B.drag = null; B.swipe = null; return;
  }
  if (B.dropArmed) {
    if (tap && b && b.owner === 'player' && sim.useDrop(b.id)) { A.sfx('upgrade'); vib(30); B.dropArmed = false; setHint(null); }
    B.drag = null; B.swipe = null; return;
  }
  if (B.drag) {
    const d = B.drag; B.drag = null;
    if (d.valid && d.target) { if (sim.addLink('player', d.from.id, d.target.id)) { A.sfx('link'); vib(12); if (B.tutorial === 1) B.tutorial = 2; } }
    else if (tap) { B.sel = B.sel === d.from.id ? null : d.from.id; if (B.sel == null) clearSel(); else { A.sfx('click'); renderSel(); } }
    else if (b && b.id !== d.from.id) { A.sfx('error'); setHint('That route is blocked by cracked ice'); setTimeout(() => setHint(null), 1500); }
    return;
  }
  if (B.swipe) {
    const s = B.swipe; B.swipe = null;
    if (tap) {
      if (b) { B.sel = B.sel === b.id ? null : b.id; if (B.sel == null) clearSel(); else { A.sfx('click'); renderSel(); } }
      else { clearSel(); sim.moveCommander(p.x, p.z); if (B.tutorial === 2) B.tutorial = 3; }
    }
  }
};
canvas.addEventListener('pointerup', endPointer); canvas.addEventListener('pointercancel', endPointer);
document.getElementById('labels').addEventListener('click', e => {
  const r = e.target.closest('.repair'); if (!r || mode !== 'battle') return;
  if (sim.repair('player', +r.dataset.road)) { A.sfx('repair'); vib(20); } else { A.sfx('error'); setHint('Needs 12 troops in a connected building you own'); setTimeout(() => setHint(null), 1800); }
});

// ---------------- events from battle ----------------
const warnCd = { t: 0 };
function onEvents(evs) {
  for (const e of evs) {
    switch (e.type) {
      case 'capture':
        if (e.owner === 'player') { A.sfx('capture'); vib(25); if (e.boss) { A.sfx('bigboom'); toast(e.boss === 'titan' ? 'TITAN DOWN' : 'LEADER DEFEATED', 'THE STRONGHOLD IS YOURS', '#ffcf4a'); } }
        else if (e.prev === 'player') { A.sfx('lost'); vib([40, 40, 40]); const f = document.createElement('div'); f.className = 'flash on'; document.body.appendChild(f); setTimeout(() => f.classList.remove('on'), 250); setTimeout(() => f.remove(), 700); }
        if (B.sel === e.id) { const p = $('#selp'); if (p) p.dataset.key = ''; }
        break;
      case 'shot': A.sfx('shot', 0.5); break;
      case 'clash': A.sfx('clash', 0.6); break;
      case 'boom': A.sfx(e.big ? 'bigboom' : 'boom', e.big ? 1 : 0.6); if (e.big) vib(60); break;
      case 'shell': if (sim.buildings[e.to].owner === 'player' && performance.now() > warnCd.t) { warnCd.t = performance.now() + 4000; A.sfx('alarm'); } break;
      case 'lightning': A.sfx('thunder'); break;
      case 'crack': A.sfx('crack'); break;
      case 'lava': A.sfx('boom', 0.8); break;
      case 'weather': toast(WEATHER[e.w].name.toUpperCase(), WEATHER[e.w].desc.length < 44 ? WEATHER[e.w].desc.toUpperCase() : 'WEATHER SHIFT', '#9fd8ff'); setHint(WEATHER[e.w].desc); setTimeout(() => setHint(null), 3500); break;
      case 'evolve': if (sim.buildings[e.id].owner === 'player') { A.sfx('upgrade'); } break;
      case 'repair': if (e.owner !== 'player') A.sfx('repair'); break;
      case 'end': finishBattle(e.win); break;
    }
  }
}

// ---------------- loop ----------------
let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  let dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!sim) return;
  if (mode === 'menu') {
    for (let k = 0; k < 2; k++) sim.step(dt / 2);
    if (sim.result || sim.time > 240) startDemo();
    R.update(dt, sim, {}); R.render(); return;
  }
  if (!B.paused) {
    const steps = 2; for (let k = 0; k < steps && !sim.result; k++) sim.step(dt / steps);
  }
  const evs = R.update(B.paused ? 0 : dt, sim, { sel: B.sel, drag: B.drag });
  if (!B.paused) onEvents(evs);
  R.render();
  B.hudT -= dt; if (B.hudT <= 0) { B.hudT = 0.2; updateHud(); }
  if (B.tutorial && !B.paused && !B.ended) {
    const msg = B.tutorial === 1 ? 'Drag from your blue base to any building' : B.tutorial === 2 && sim.time > 6 ? 'Tap near a building to move your commander (x2 or SIEGE)' : null;
    if (msg !== B.tmsg) { B.tmsg = msg; setHint(msg); }
    if (B.tutorial === 3 || sim.time > 60) { B.tutorial = 0; setHint(null); }
  }
}

// ---------------- app lifecycle ----------------
window.__onBack = () => {
  const m = document.querySelectorAll('.modal'); if (m.length) { m[m.length - 1].remove(); if (mode === 'battle' && !B.ended && !document.querySelector('.modal')) B.paused = false; return true; }
  if (mode === 'battle' && !B.ended) { showPause(); return true; }
  if (screen !== 'title') { showTitle(); return true; }
  return false;
};
window.__appPause = () => { A.pauseAll(true); if (mode === 'battle' && !B.ended && !B.paused) showPause(); };
window.__appResume = () => { A.pauseAll(false); };

// ---------------- boot ----------------
(async () => {
  try { await document.fonts.load('20px "Russo One"'); await document.fonts.load('700 14px "Exo 2"'); } catch (e) { }
  startDemo();
  requestAnimationFrame(loop);
  $('#loading').remove();
  const tap = document.createElement('div'); tap.id = 'tapstart';
  tap.innerHTML = `<div class="logo"><div class="l1">SIEGE</div><div class="l2">NEXUS</div></div><div class="h">TAP TO START</div>`;
  document.body.appendChild(tap);
  tap.addEventListener('pointerup', () => {
    A.unlock(); tap.remove();
    if (!S.introSeen) playIntro(showTitle); else showTitle();
  }, { once: true });
  window.__game = { S, R, get sim() { return sim; }, startBattle, showShop, showMap, showModes, showBrief, showSettings, showTitle, finishBattle, B };
})();

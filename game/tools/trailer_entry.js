// Offline intro renderer (not shipped). window.__frame(t) renders one frame at time t.
import * as THREE from 'three';
import { buildTextures } from '../src/textures.js';
import { Renderer } from '../src/render.js';
import { Sim } from '../src/sim.js';
import { genLevel } from '../src/levels.js';
export const DUR = 8.0, FPS = 24;
(async () => {
  await document.fonts.load('100px "Russo One"');
  buildTextures();
  const R = new Renderer(document.getElementById('c'));
  R.setQuality('ultra'); R.r.setPixelRatio(1); R.resize();
  const lv = genLevel(10); lv.weather = ['clear'];
  const sim = new Sim(lv, { botPlayer: true, botParams: { margin: 0.95 }, seed: 3 });
  sim.weatherDur = 999;
  for (let i = 0; i < 520; i++) { sim.step(0.05); sim.events.length = 0; }
  R.build(lv, sim, { skin: 'azure' }); R.camMode = 'manual'; R.frame();
  const P = sim.buildings[0], E = sim.buildings[1];
  const c = R.camera; let lastT = 0, boomed = false, struck = false;
  const ease = k => k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
  const logo = document.getElementById('logo'), l1 = document.getElementById('l1'), l2 = document.getElementById('l2'), tag = document.getElementById('tag'), fade = document.getElementById('fade');
  window.__frame = (t) => {
    const dt = t - lastT; lastT = t;
    if (dt > 0) for (let k = 0; k < 2; k++) sim.step(dt / 2);
    if (t > 2.6 && !struck) { struck = true; sim.cmd.cdLeft = 0; sim.cmd.ability = 'vanguard'; const tg = sim.buildings.filter(b => b.owner !== 'player' && b.owner !== 'neutral' && !b.boss)[0] || E; sim.useAbility(tg.x, tg.z); window.__tg = tg; }
    R.update(Math.max(dt, 0.0001), sim, {});
    // camera choreography
    const tg = window.__tg || E;
    const mid = new THREE.Vector3((P.x + E.x) / 2, 1, (P.z + E.z) / 2);
    if (t < 2.8) { // low sweep past the blue base toward the enemy citadel
      const k = ease(t / 2.8), ang = -1.1 + k * 1.3, r = 6.5 - k * 0.8;
      c.position.set(P.x + Math.sin(ang) * r, 2.2 + k * 1.6, P.z + Math.cos(ang) * r);
      c.lookAt(P.x + (mid.x - P.x) * (0.3 + 0.5 * k), 1.2, P.z + (mid.z - P.z) * (0.3 + 0.5 * k));
    } else if (t < 5.2) { // crane up over the airstrike
      const k = ease((t - 2.8) / 2.4);
      c.position.set(tg.x + 9 - 3 * k, 5 + 6 * k, tg.z + 10 - 2 * k); c.lookAt(tg.x, 0.6, tg.z);
    } else { // hero shot of the Titan with the logo
      const k = ease(Math.min(1, (t - 5.2) / 2.8));
      c.position.set(E.x + 2 - 2 * k, 2.4 + 1.5 * k, E.z + 11 + 3 * k); c.lookAt(E.x, 2.8 + 0.5 * k, E.z);
    }
    if (R.fx.shake > 0) { c.position.x += (Math.random() - 0.5) * R.fx.shake * 0.6; c.position.y += (Math.random() - 0.5) * R.fx.shake * 0.6; }
    R.render();
    // logo overlay
    const L = t - 5.6;
    if (L > 0) {
      const a = Math.min(1, L / 0.25), b = Math.min(1, Math.max(0, (L - 0.18) / 0.25));
      l1.style.transform = `translateY(${(1 - a) * -120}px) scale(${1 + (1 - a) * 1.4})`; l1.style.opacity = a;
      l2.style.transform = `translateY(${(1 - b) * 120}px) scale(${1 + (1 - b) * 1.4})`; l2.style.opacity = b;
      tag.style.opacity = Math.min(1, Math.max(0, (L - 0.7) / 0.5)); tag.style.letterSpacing = (0.42 + (1 - Math.min(1, Math.max(0, (L - 0.7) / 0.8))) * 0.4) + 'em';
      fade.style.opacity = Math.min(0.55, L * 0.8) ;
      document.getElementById('flash').style.opacity = Math.max(0, 1 - Math.abs(L - 0.42) * 6) * 0.8;
    }
    document.getElementById('in').style.opacity = Math.max(0, 1 - t * 2);
    return true;
  };
  window.__DUR = DUR; window.__ready = true;
})().catch(e => { window.__err = String(e.stack || e); });

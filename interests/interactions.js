import { revealContent } from './reveal-content.js';
import { createInterest } from './interest-interaction.js';
import { ParticleMorph } from './particles/particle-morph.js';
import { mountAffinityThreads } from './affinity-threads.js';
import { createHybrid } from './hybrids/hybrid-controller.js';
import { musicDance } from './hybrids/music-dance.js';
import { calligraphyLanguages } from './hybrids/calligraphy-languages.js';
import { travelLanguages } from './hybrids/travel-languages.js';
import { travelPhotography } from './hybrids/travel-photography.js';
import { calligraphyCrafting } from './hybrids/calligraphy-crafting.js';

export function mountInterests(stage, scene) {
  const canvas = document.createElement('canvas'); canvas.className = 'interest-particles'; canvas.setAttribute('aria-hidden', 'true'); stage.append(canvas);
  const engine = new ParticleMorph(canvas), controllers = new Map(), hybrids = new Map();
  let active = null, desired = null, closing = null, running = false, epoch = 0, destroyed = false, lastSize, threads;
  const isInterest = key => key?.startsWith('interest:');
  const isHybrid = key => key?.startsWith('hybrid:');
  const idOf = key => key?.slice(key.indexOf(':') + 1);
  function sync() {
    if (destroyed) return;
    const selected = active?.startsWith('connection:') || isHybrid(active) ? idOf(active) : null;
    const revealed = isInterest(active) ? idOf(active) : null;
    const morphing = [...controllers.values()].some(controller => ['dissolving', 'reconstructing-text', 'restoring-form'].includes(controller.state));
    stage.dataset.interaction = isHybrid(active) ? `hybrid-${hybrids.get(idOf(active))?.state || 'forming'}` : selected ? 'connection-selected' : revealed ? 'interest' : 'idle';
    if (selected) stage.dataset.activeConnection = selected; else delete stage.dataset.activeConnection;
    threads?.update({ selected, revealed, morphing, hybrid: isHybrid(active) });
  }
  function transition(key, open) {
    const promise = isHybrid(key) ? hybrids.get(idOf(key)).transition(open) : controllers.get(idOf(key)).transition(open); sync();
    return promise.finally(sync);
  }
  async function pump() {
    if (running || destroyed) return;
    running = true; const token = epoch;
    try {
      while (!destroyed && token === epoch && (closing || active !== desired)) {
        if (active) {
          if (isInterest(active) || isHybrid(active)) await (closing || transition(active, false));
          if (token !== epoch) break;
          active = null; closing = null; sync();
        }
        if (desired && token === epoch) { active = desired; sync(); if (isInterest(active) || isHybrid(active)) await transition(active, true); }
      }
    } finally { running = false; if (!destroyed && (closing || active !== desired)) void pump(); }
  }
  function request(next) {
    desired = next;
    if ((isInterest(active) || isHybrid(active)) && active !== desired && !closing) closing = transition(active, false);
    sync(); void pump();
  }
  const select = key => request(desired === key ? null : key);
  function reset() {
    epoch++; desired = null; active = null; closing = null; engine.clear();
    hybrids.forEach(hybrid => hybrid.reset()); controllers.forEach(controller => controller.reset()); sync();
  }
  function refreshSize() {
    if (destroyed) return;
    const r = stage.getBoundingClientRect(), size = `${r.width}:${r.height}:${devicePixelRatio}:${document.documentElement.clientHeight}`;
    if (size !== lastSize) { reset(); engine.resize(r.width, r.height); lastSize = size; threads?.resize(); }
    controllers.forEach(controller => controller.locateButton());
  }
  refreshSize();
  revealContent.forEach(content => controllers.set(content.id, createInterest(stage, scene, content, engine, refreshSize, id => select(`interest:${id}`), sync)));
  threads = mountAffinityThreads(stage, scene, id => select(`${hybrids.has(id) ? 'hybrid' : 'connection'}:${id}`));
  [musicDance, calligraphyLanguages, travelLanguages, travelPhotography, calligraphyCrafting].forEach(definition => hybrids.set(definition.id,
    createHybrid({ stage, scene, threads, definition, changed: sync, dismiss: () => request(null) }))); sync();
  const escape = event => { if (event.key === 'Escape' && (active || desired)) { event.preventDefault(); request(null); } };
  const empty = event => { if (!event.target.closest('button,a,.interest-reveal,.interest-form,.affinity-hit,.hybrid-art') && (active || desired)) request(null); };
  const theme = () => { controllers.forEach(controller => controller.theme()); hybrids.forEach(hybrid => hybrid.theme()); };
  const hidden = () => { threads.visibility(!document.hidden); hybrids.forEach(hybrid => hybrid.visibility(!document.hidden)); if (document.hidden && engine.frame) reset(); };
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = () => { if (isHybrid(active)) { hybrids.get(idOf(active)).motionChanged(); sync(); } else { const next = desired; reset(); if (next) request(next); } };
  const resize = new ResizeObserver(refreshSize); resize.observe(stage);
  const themes = new MutationObserver(theme); themes.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  const leave = () => { reset(); threads.visibility(false); hybrids.forEach(hybrid => hybrid.visibility(false)); }, enter = () => { threads.visibility(true); hybrids.forEach(hybrid => hybrid.visibility(true)); };
  let resolution;
  function density() { refreshSize(); resolution?.removeEventListener('change', density); resolution = matchMedia(`(resolution: ${devicePixelRatio}dppx)`); resolution.addEventListener('change', density); }
  density();
  document.addEventListener('keydown', escape); stage.addEventListener('click', empty); window.addEventListener('resize', refreshSize);
  window.addEventListener('pagehide', leave); window.addEventListener('pageshow', enter); document.addEventListener('visibilitychange', hidden); motion.addEventListener('change', reduced);
  return () => {
    destroyed = true; reset(); resize.disconnect(); themes.disconnect(); resolution.removeEventListener('change', density);
    document.removeEventListener('keydown', escape); stage.removeEventListener('click', empty); window.removeEventListener('resize', refreshSize);
    window.removeEventListener('pagehide', leave); window.removeEventListener('pageshow', enter); document.removeEventListener('visibilitychange', hidden); motion.removeEventListener('change', reduced);
    hybrids.forEach(hybrid => hybrid.destroy()); threads.destroy(); controllers.forEach(controller => controller.destroy()); engine.destroy(); delete stage.dataset.revealState; delete stage.dataset.interaction; delete stage.dataset.activeConnection;
  };
}

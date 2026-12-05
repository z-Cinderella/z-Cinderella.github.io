import { clamp, smooth, rgb } from '../particles/particle-morph.js';
import { sourceLine, mix } from './line-geometry.js';

const ns = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs = {}) => { const node = document.createElementNS(ns, tag); Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value)); return node; };

// Owns lifecycle, extraction references, local placement and one finite timeline.
// The definition owns artistic geometry; it is not a template for future hybrids.
export function createHybrid({ stage, scene, threads, definition, changed, dismiss }) {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let state = 'idle', layer, art, hit, shadow, renderer, context, pass, float, job, frame = 0;
  let pageVisible = true, visible = true, destroyed = false, trigger, focusBack = false, originals = [], backgroundMasks = [];
  const setState = value => { state = value; if (layer) layer.dataset.state = value; changed(); };
  const available = () => pageVisible && visible && !document.hidden && !destroyed;
  function cancel() {
    cancelAnimationFrame(frame); frame = 0;
    const old = job; job = null; old?.resolve(false);
  }
  function tick(now) {
    frame = 0; if (!job) return;
    if (!available()) { job.paused ??= now; return; }
    if (job.paused !== undefined) { job.started += now - job.paused; delete job.paused; }
    const current = job, p = clamp((now - current.started) / current.duration);
    current.paint(p);
    if (job !== current) return;
    if (p < 1) frame = requestAnimationFrame(tick);
    else { job = null; current.finish?.(); current.resolve(true); }
  }
  function animate(duration, paint, finish) {
    cancel();
    return new Promise(resolve => {
      job = { duration, paint, finish, resolve, started: performance.now() }; paint(0);
      if (available()) frame = requestAnimationFrame(tick); else job.paused = performance.now();
    });
  }
  function playbackVisibility() {
    if (available()) {
      if (job && !frame) frame = requestAnimationFrame(tick);
      if (state === 'suspended' && !motion.matches) float?.play();
    } else {
      if (job) { job.paused ??= performance.now(); cancelAnimationFrame(frame); frame = 0; }
      float?.pause();
    }
  }
  function measure() {
    const geometry = threads.geometry(definition.id), box = stage.getBoundingClientRect();
    const source = geometry.source.getBoundingClientRect(), target = geometry.target.getBoundingClientRect();
    const point = geometry.path.getPointAtLength(geometry.path.getTotalLength() / 2);
    const top = Math.max(document.querySelector('.site-header').getBoundingClientRect().bottom + 10,
      document.querySelector('#interests-title').getBoundingClientRect().bottom + 12) - box.top;
    const bottom = Math.min(document.documentElement.clientHeight - 10, stage.closest('section').getBoundingClientRect().bottom - 8) - box.top;
    const desired = Math.max(100, Math.min(148, Math.max(source.height, target.height) * 1.55));
    const scale = Math.min(desired / 112, (box.width - 20) / 120, Math.max(40, bottom - top - 16) / 142);
    const x = Math.max(10 + 55 * scale, Math.min(box.width - 10 - 65 * scale, point.x));
    const y = Math.max(top + 68 * scale, Math.min(bottom - 74 * scale, point.y));
    const placement = { x, y, scale };
    return { geometry, placement: definition.place?.(placement, box) || placement, box };
  }
  function theme() {
    if (!context) return;
    const styles = getComputedStyle(stage);
    context.colors = Object.fromEntries(['sage', 'clay', 'blue', 'particles'].map(token => [token, rgb(styles.getPropertyValue(`--interest-${token}`).trim())]));
    renderer?.repaint(context);
  }
  function quietBackground(placement, box) {
    // Local luminance masks quiet crossing lines, never cover the art with a panel.
    const road = scene.querySelector('.temporal-line').parentElement;
    const threadsLayer = stage.querySelector('.affinity-layer');
    for (const [root, nodes, id] of [[scene, [road], 'road'], [threadsLayer, [...threadsLayer.querySelectorAll('.affinity-line')], 'threads']]) {
      const inverse = root.getScreenCTM().inverse();
      const center = new DOMPoint(box.left + placement.x, box.top + placement.y + 7 * placement.scale).matrixTransform(inverse);
      const edge = new DOMPoint(box.left + placement.x + (placement.quietRadiusX || 80 * placement.scale), box.top + placement.y + 97 * placement.scale).matrixTransform(inverse);
      const defs = svg('defs'), maskId = `hybrid-local-${id}`, gradientId = `${maskId}-fade`;
      const gradient = svg('radialGradient', { id: gradientId });
      gradient.append(svg('stop', { offset: '0', 'stop-color': 'black', 'stop-opacity': 'calc(.94 * var(--hybrid-weight, 0))' }),
        svg('stop', { offset: '.4', 'stop-color': 'black', 'stop-opacity': 'calc(.94 * var(--hybrid-weight, 0))' }),
        svg('stop', { offset: '1', 'stop-color': 'black', 'stop-opacity': '0' }));
      const view = root.viewBox.baseVal;
      const mask = svg('mask', { id: maskId, maskUnits: 'userSpaceOnUse', x: view.x, y: view.y, width: view.width, height: view.height });
      mask.style.maskType = 'luminance';
      mask.append(svg('rect', { x: view.x, y: view.y, width: view.width, height: view.height, fill: 'white' }),
        svg('ellipse', { cx: center.x, cy: center.y, rx: Math.abs(edge.x - center.x), ry: Math.abs(edge.y - center.y), fill: `url(#${gradientId})` }));
      defs.append(gradient, mask); root.prepend(defs);
      nodes.forEach(node => { backgroundMasks.push({ node, previous: node.getAttribute('mask'), defs }); node.setAttribute('mask', `url(#${maskId})`); });
    }
  }
  function prepare() {
    const measured = measure(), { geometry, placement, box } = measured;
    layer = svg('svg', { class: 'hybrid-layer', viewBox: `0 0 ${box.width} ${box.height}`, 'data-hybrid': definition.id });
    shadow = svg('ellipse', { class: 'hybrid-shadow', 'aria-hidden': 'true' });
    art = svg('g', { class: 'hybrid-art', role: 'button', tabindex: '-1', 'aria-label': definition.name, 'aria-hidden': 'true' });
    renderer = definition.create({ svg, layer, art, shadow });
    hit = svg('path', { class: 'hybrid-hit', 'aria-hidden': 'true' }); art.append(hit); layer.append(shadow, art); stage.append(layer);
    originals = [geometry.source, geometry.target].map(node => ({ node, opacity: node.style.opacity }));
    context = { placement, geometry, stage, scene, lines: Object.fromEntries(definition.sources.map(reference => [reference.id, sourceLine(reference, scene, stage)])), colors: {} };
    theme();
    stage.classList.add('is-hybrid-active'); stage.style.setProperty('--hybrid-weight', '0');
    quietBackground(placement, box);
    scene.querySelectorAll('.interest-form').forEach(group => {
      if ([definition.source, definition.target].includes(group.dataset.interest)) return;
      group.classList.add('is-hybrid-unrelated');
      const r = group.querySelector('svg').getBoundingClientRect();
      if (r.right > box.left + placement.x - 55 * placement.scale && r.left < box.left + placement.x + 65 * placement.scale &&
          r.bottom > box.top + placement.y - 68 * placement.scale && r.top < box.top + placement.y + 74 * placement.scale) group.classList.add('is-hybrid-near');
    });
    art.addEventListener('click', activate); art.addEventListener('keydown', activate);
    trigger = document.activeElement;
  }
  function activate(event) {
    if (state !== 'suspended' || event.type === 'keydown' && !['Enter', ' '].includes(event.key)) return;
    event.preventDefault(); event.stopPropagation(); dismiss();
  }
  function freezeFloat() {
    if (!art) return 0;
    const transform = getComputedStyle(art).transform, y = transform === 'none' ? 0 : new DOMMatrix(transform).m42;
    float?.cancel(); float = null; art.style.transform = `translateY(${y}px)`; return y;
  }
  function startFloat() {
    const y = freezeFloat(), peak = y < -.9 ? 0 : -1.8;
    float = art.animate([{ transform: `translateY(${y}px)` }, { transform: `translateY(${peak}px)` }, { transform: `translateY(${y}px)` }],
      { duration: 4200, iterations: Infinity, easing: 'ease-in-out' });
    playbackVisibility();
  }
  function complete() {
    pass?.finish(); pass = null;
    art.removeAttribute('aria-hidden'); art.setAttribute('tabindex', '0'); setState('suspended');
    if (!motion.matches) startFloat();
    const focusTarget = renderer.suspend?.({ art, hit, pause: freezeFloat, resume: () => { if (state === 'suspended' && !motion.matches) startFloat(); } }) || art;
    if (trigger?.matches('.affinity-hit') && document.activeElement === trigger) focusTarget.focus({ preventScroll: true });
  }
  function motionChanged() {
    if (state === 'suspended') { if (motion.matches) freezeFloat(); else startFloat(); }
    else if (motion.matches && state === 'forming') {
      cancel(); pass?.finish(); pass = null;
      const final = renderer.forward(context, definition.duration); hit.setAttribute('d', final.hit);
      layer.style.opacity = '1'; stage.style.setProperty('--hybrid-weight', '1');
      originals.forEach(({ node }) => node.style.opacity = '.35'); complete();
    } else if (motion.matches && state === 'restoring') clear();
  }
  function clear() {
    cancel(); float?.cancel(); float = null; pass?.finish(); pass = null;
    originals.forEach(({ node, opacity }) => { if (opacity) node.style.opacity = opacity; else node.style.removeProperty('opacity'); }); originals = [];
    art?.removeEventListener('click', activate); art?.removeEventListener('keydown', activate); renderer?.destroy?.(); layer?.remove();
    layer = art = hit = shadow = renderer = context = null;
    backgroundMasks.forEach(({ node, previous, defs }) => { if (previous === null) node.removeAttribute('mask'); else node.setAttribute('mask', previous); defs.remove(); }); backgroundMasks = [];
    stage.classList.remove('is-hybrid-active'); stage.style.removeProperty('--hybrid-weight');
    scene.querySelectorAll('.is-hybrid-unrelated,.is-hybrid-near').forEach(group => group.classList.remove('is-hybrid-unrelated', 'is-hybrid-near'));
    setState('idle');
  }
  async function transition(open) {
    if (destroyed) return;
    if (open) {
      clear(); prepare();
      if (!motion.matches) pass = threads.activationPass(definition.id);
      setState('forming');
      if (motion.matches) {
        const final = renderer.forward(context, definition.duration); hit.setAttribute('d', final.hit);
        return animate(260, p => { layer.style.opacity = String(smooth(p)); stage.style.setProperty('--hybrid-weight', String(smooth(p))); originals.forEach(({ node }) => node.style.opacity = String(mix(1, .35, smooth(p)))); }, complete);
      }
      return animate(definition.duration, p => {
        const elapsed = p * definition.duration, result = renderer.forward(context, elapsed);
        if (pass) { const cue = clamp(elapsed / definition.activationDuration); pass.paint(cue); if (cue === 1) { pass.finish(); pass = null; } }
        hit.setAttribute('d', result.hit);
        result.opacities.forEach((opacity, i) => originals[i].node.style.opacity = String(opacity));
        stage.style.setProperty('--hybrid-weight', String(smooth(clamp(elapsed / 300))));
      }, complete);
    }
    if (state === 'idle') return;
    focusBack = art.contains(document.activeElement) || document.activeElement === art;
    if (!available()) { clear(); if (focusBack) trigger?.focus({ preventScroll: true }); return; }
    renderer.restoring?.();
    const snapshot = renderer.snapshot(), opacities = originals.map(({ node }) => Number(node.style.opacity)), layerOpacity = Number(layer.style.opacity || 1);
    const frozen = freezeFloat(), reducedReturn = motion.matches;
    pass?.finish(); pass = null; art.setAttribute('tabindex', '-1'); art.setAttribute('aria-hidden', 'true'); setState('restoring');
    return animate(reducedReturn ? 180 : definition.returnDuration, p => {
      if (reducedReturn) layer.style.opacity = String(layerOpacity * (1 - smooth(p)));
      else renderer.reverse(context, p, snapshot);
      art.style.transform = `translateY(${frozen * (1 - smooth(clamp(p / .25)))}px)`;
      stage.style.setProperty('--hybrid-weight', String(1 - smooth(p)));
      originals.forEach(({ node }, i) => node.style.opacity = String(mix(opacities[i], 1, smooth(p))));
    }, () => { clear(); if (focusBack) trigger?.focus({ preventScroll: true }); });
  }
  const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; playbackVisibility(); }); observer.observe(stage);
  return {
    transition, reset: clear, theme, motionChanged, get state() { return state; },
    visibility(value) { pageVisible = value; playbackVisibility(); },
    destroy() { destroyed = true; clear(); observer.disconnect(); },
  };
}

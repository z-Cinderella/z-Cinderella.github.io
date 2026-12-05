import { affinities, interests } from '../interests-data.js';
import { routeAffinity } from './affinity-routing.js';
import { clamp, smooth } from './particles/particle-morph.js';

const ns = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs = {}) => { const node = document.createElementNS(ns, tag); Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value)); return node; };
const names = new Map(interests.map(item => [item.id, item.name]));

export function mountAffinityThreads(stage, scene, select) {
  const layer = svg('svg', { class: 'affinity-layer', role: 'group', 'aria-label': 'Directed creative relationships' });
  const entries = affinities.map(connection => {
    const group = svg('g', { class: 'affinity-thread', 'data-connection': connection.id, 'data-source': connection.source, 'data-target': connection.target });
    const path = svg('path', { class: 'affinity-line', 'aria-hidden': 'true' });
    const hit = svg('path', { class: 'affinity-hit', role: 'button', tabindex: '0', 'aria-pressed': 'false',
      'aria-label': `${names.get(connection.source)} to ${names.get(connection.target)}`, 'aria-description': connection.relationship, 'data-connection': connection.id });
    group.append(path, hit); layer.append(group); return { connection, group, path, hit };
  });
  const light = svg('g', { class: 'affinity-light', 'aria-hidden': 'true' });
  const dots = [0.95, 0.45, 0.3].map(r => svg('circle', { r })); light.append(...dots); light.style.display = 'none';
  layer.append(light); stage.append(layer);
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let selected = null, revealed = null, morphing = false, visible = false, pageVisible = true, destroyed = false, external = false, handoff = null, lastLight = null, activationRunning = false;
  let hoverThread = null, focusThread = null, hoverInterest = null, focusInterest = null;
  let timer = 0, frame = 0, turn = 0;
  const order = [0, 2, 4, 3, 1];
  const emphasis = () => focusThread || hoverThread || selected;
  const canMove = () => !destroyed && visible && pageVisible && !document.hidden && !motion.matches && !morphing && !external && (!revealed || focusThread || hoverThread);
  function stop() {
    clearTimeout(timer); timer = 0; cancelAnimationFrame(frame); frame = 0;
    light.style.display = 'none'; delete light.dataset.connection; layer.dataset.motion = 'paused';
  }
  function inViewport(entry) {
    const b = entry.path.getBoundingClientRect();
    return b.bottom > 0 && b.top < document.documentElement.clientHeight && b.right > 0 && b.left < document.documentElement.clientWidth;
  }
  function schedule(delay = 2800) {
    if (!canMove() || frame || timer) return;
    layer.dataset.motion = 'waiting';
    timer = setTimeout(() => { timer = 0; travel(); }, delay);
  }
  function paintLight(entry, progress, alpha) {
    const length = entry.path.getTotalLength(), fade = smooth(progress / 0.09) * smooth((1 - progress) / 0.16);
    light.style.display = ''; light.dataset.connection = entry.connection.id;
    dots.forEach((dot, index) => {
      const p = entry.path.getPointAtLength(Math.max(0, length * progress - index * 2));
      dot.setAttribute('cx', p.x); dot.setAttribute('cy', p.y); dot.style.opacity = String(fade * alpha * [1, 0.35, 0.14][index]);
    });
    lastLight = { id: entry.connection.id, progress, dots: dots.map(dot => ({ x: dot.getAttribute('cx'), y: dot.getAttribute('cy'), opacity: Number(dot.style.opacity) })) };
  }
  function travel() {
    if (!canMove()) { stop(); return; }
    const preferred = emphasis();
    let entry = entries.find(item => item.connection.id === preferred && inViewport(item));
    const related = focusInterest || hoverInterest;
    if (!entry && related) entry = entries.find(item => (item.connection.source === related || item.connection.target === related) && inViewport(item));
    for (let i = 0; !entry && i < order.length; i++) { const candidate = entries[order[turn++ % order.length]]; if (inViewport(candidate)) entry = candidate; }
    if (!entry) { schedule(3000); return; }
    const length = entry.path.getTotalLength(), duration = Math.max(2000, Math.min(3600, length * 8));
    const strong = !!preferred, alpha = strong ? 0.88 : 0.68;
    let start;
    light.style.display = ''; light.dataset.connection = entry.connection.id; layer.dataset.motion = 'moving';
    const tick = now => {
      if (!canMove()) { stop(); return; }
      start ??= now;
      const progress = clamp((now - start) / duration);
      paintLight(entry, progress, alpha);
      if (progress < 1) frame = requestAnimationFrame(tick);
      else { frame = 0; light.style.display = 'none'; delete light.dataset.connection; schedule(emphasis() ? 1500 : 3000 + (turn % 3) * 650); }
    };
    frame = requestAnimationFrame(tick);
  }
  function render() {
    const strong = emphasis(), related = focusInterest || hoverInterest;
    const emphasized = new Set(related ? [related] : []);
    entries.forEach(({ connection, group, hit }) => {
      const active = connection.id === strong;
      group.classList.toggle('is-active', active);
      group.classList.toggle('is-related', connection.source === related || connection.target === related);
      hit.setAttribute('aria-pressed', String(connection.id === selected));
      if (active) { emphasized.add(connection.source); emphasized.add(connection.target); }
    });
    scene.querySelectorAll('.interest-form').forEach(group => group.classList.toggle('is-affinity-emphasis', emphasized.has(group.dataset.interest)));
    layer.classList.toggle('is-reading-affinity', !!revealed);
    if (!canMove()) {
      if (external && activationRunning) { clearTimeout(timer); timer = 0; cancelAnimationFrame(frame); frame = 0; }
      else stop();
    }
    else if (!frame) { clearTimeout(timer); timer = 0; schedule(strong || related ? 350 : 1600); }
  }
  function resize() {
    stop();
    const box = stage.getBoundingClientRect();
    layer.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
    const boxes = new Map([...scene.querySelectorAll('.interest-form')].map(group => {
      const r = group.querySelector('svg').getBoundingClientRect();
      return [group.dataset.interest, { x: r.x - box.x, y: r.y - box.y, width: r.width, height: r.height }];
    }));
    const roadPath = scene.querySelector('.temporal-line'), matrix = roadPath.getScreenCTM(), length = roadPath.getTotalLength();
    const road = Array.from({ length: 400 }, (_, i) => { const p = roadPath.getPointAtLength(length * i / 399).matrixTransform(matrix); return { x: p.x - box.x, y: p.y - box.y }; });
    const routed = [], mobile = matchMedia('(max-width: 640px)').matches;
    entries.forEach(entry => {
      const route = routeAffinity(entry.connection, { boxes, width: box.width, height: box.height, mobile, road, routed });
      entry.path.setAttribute('d', route.d); entry.hit.setAttribute('d', route.d); routed.push(route.samples);
    });
    render();
  }
  function pointer(event) {
    if (event.pointerType === 'touch') return;
    const target = event.type === 'pointerout' ? event.relatedTarget : event.target;
    hoverThread = target?.closest?.('.affinity-hit')?.dataset.connection || null;
    hoverInterest = target?.closest?.('.interest-activation:not(:disabled)')?.dataset.interest || null;
    render();
  }
  function focus(event) {
    const target = event.type === 'focusout' ? event.relatedTarget : event.target;
    focusThread = target?.closest?.('.affinity-hit')?.dataset.connection || null;
    focusInterest = target?.closest?.('.interest-activation:not(:disabled)')?.dataset.interest || null;
    render();
  }
  function activate(event) {
    const hit = event.target.closest('.affinity-hit'); if (!hit) return;
    if (event.type === 'keydown' && !['Enter', ' '].includes(event.key)) return;
    event.preventDefault(); event.stopPropagation(); select(hit.dataset.connection);
  }
  layer.addEventListener('click', activate); layer.addEventListener('keydown', activate);
  stage.addEventListener('pointerover', pointer); stage.addEventListener('pointerout', pointer);
  stage.addEventListener('focusin', focus); stage.addEventListener('focusout', focus);
  const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; render(); }); observer.observe(stage);
  resize();
  return {
    resize,
    update(state) {
      if (state.hybrid && !external) handoff = light.style.display !== 'none' ? lastLight : null;
      external = !!state.hybrid; selected = state.selected; revealed = state.revealed; morphing = state.morphing; render();
    },
    geometry(id) {
      const entry = entries.find(item => item.connection.id === id);
      return { path: entry.path, connection: entry.connection,
        source: scene.querySelector(`[data-interest="${entry.connection.source}"] > svg`),
        target: scene.querySelector(`[data-interest="${entry.connection.target}"] > svg`) };
    },
    activationPass(id) {
      const entry = entries.find(item => item.connection.id === id), previous = handoff; handoff = null; stop(); activationRunning = true;
      const continuing = previous?.id === id && previous.progress > 0.02 && previous.progress < 0.92;
      return {
        paint(progress) {
          layer.dataset.motion = 'activation';
          if (previous && !continuing && progress < 0.085) {
            light.style.display = ''; light.dataset.connection = previous.id;
            dots.forEach((dot, i) => { dot.setAttribute('cx', previous.dots[i].x); dot.setAttribute('cy', previous.dots[i].y); dot.style.opacity = String(previous.dots[i].opacity * (1 - smooth(progress / 0.085))); });
          } else {
            const p = continuing ? previous.progress + (1 - previous.progress) * progress : clamp((progress - (previous ? 0.085 : 0)) / (previous ? 0.915 : 1));
            paintLight(entry, p, 0.9);
          }
          if (progress >= 1) { activationRunning = false; light.style.display = 'none'; layer.dataset.motion = 'paused'; }
        },
        finish() { activationRunning = false; light.style.display = 'none'; delete light.dataset.connection; lastLight = null; layer.dataset.motion = 'paused'; },
      };
    },
    visibility(value) { pageVisible = value; render(); },
    destroy() {
      destroyed = true; stop(); observer.disconnect();
      layer.removeEventListener('click', activate); layer.removeEventListener('keydown', activate);
      stage.removeEventListener('pointerover', pointer); stage.removeEventListener('pointerout', pointer);
      stage.removeEventListener('focusin', focus); stage.removeEventListener('focusout', focus);
      scene.querySelectorAll('.is-affinity-emphasis').forEach(group => group.classList.remove('is-affinity-emphasis'));
      layer.remove();
    },
  };
}

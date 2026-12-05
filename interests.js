import { interests, palette, scenes } from './interests-data.js';
import { mountInterests } from './interests/interactions.js';

let destroyInterests = () => {};

const host = document.querySelector('#interests-artwork');
const ns = 'http://www.w3.org/2000/svg';
const compact = matchMedia('(max-width: 640px)');
const artwork = new Map();

function svg(tag, attributes = {}, text) {
  const element = document.createElementNS(ns, tag);
  Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, value));
  if (text) element.textContent = text;
  return element;
}

// Mobile keeps its readable vertical layout, represented as cubic segments too.
function curveSegments(points) {
  return points.slice(0, -1).map((b, i) => {
    const a = points[Math.max(0, i - 1)], c = points[i + 1];
    const d = points[Math.min(points.length - 1, i + 2)];
    return [b.map((n, axis) => n + (c[axis] - a[axis]) / 6),
      c.map((n, axis) => n - (d[axis] - b[axis]) / 6), c];
  });
}

function windingPath(start, segments) {
  return `M${start.join(',')}` + segments.map(segment =>
    ` C${segment.map(point => point.join(',')).join(' ')}`).join('');
}

// The surface, centerline and offset shadow all sample the identical cubic road.
// Width tapers by distance travelled, keeping it even through differently sized bends.
function ribbonSurface(start, segments, foreground, background) {
  const samples = [];
  let a = start, distance = 0, previous = start;
  for (const [b, c, d] of segments) {
    for (let step = 0; step <= 60; step++) {
      const t = step / 60, u = 1 - t;
      const position = [0, 1].map(axis => u ** 3 * a[axis] +
        3 * u * u * t * b[axis] + 3 * u * t * t * c[axis] + t ** 3 * d[axis]);
      const tangent = [0, 1].map(axis => 3 * u * u * (b[axis] - a[axis]) +
        6 * u * t * (c[axis] - b[axis]) + 3 * t * t * (d[axis] - c[axis]));
      distance += Math.hypot(position[0] - previous[0], position[1] - previous[1]);
      samples.push({ position, tangent, distance }); previous = position;
    }
    a = d;
  }
  const left = [], right = [];
  for (const sample of samples) {
    const { position: [x, y], tangent: [dx, dy] } = sample;
    const length = Math.hypot(dx, dy) || 1;
    const halfWidth = (foreground + (background - foreground) * sample.distance / distance) / 2;
    const nx = -dy / length * halfWidth, ny = dx / length * halfWidth * 0.6;
    left.push([x + nx, y + ny]); right.push([x - nx, y - ny]);
  }
  // Rounded terminals match the reference entrance instead of a cut ribbon end.
  function cap(sample, width, from) {
    const { position: [x, y], tangent: [dx, dy] } = sample;
    const length = Math.hypot(dx, dy) || 1, radius = width / 2;
    return Array.from({ length: 13 }, (_, step) => {
      const angle = from + Math.PI * step / 12;
      return [x + radius * (-dy * Math.cos(angle) + dx * Math.sin(angle)) / length,
        y + radius * (dx * Math.cos(angle) + dy * Math.sin(angle)) / length * 0.6];
    });
  }
  const outline = [...left, ...cap(samples.at(-1), background, 0),
    ...right.reverse(), ...cap(samples[0], foreground, Math.PI)];
  return `M${outline.map(point => point.map(n => n.toFixed(2)).join(',')).join('L')}Z`;
}

function render() {
  destroyInterests();
  const layout = compact.matches ? 'mobile' : 'desktop';
  const scene = scenes[layout];
  const root = svg('svg', { viewBox: `0 0 ${scene.width} ${scene.height}`, class: 'interests-scene',
    role: 'group', 'aria-label': 'Interests through time', 'aria-describedby': 'scene-description' });
  root.append(svg('desc', { id: 'scene-description' }, 'A continuous path from the lower left to the upper right. In chronological order: Music, Dance, Crafting, Calligraphy, Travel, Languages, Photography.'));
  const defs = svg('defs');
  const fade = svg('linearGradient', { id: 'path-fade', x1: '0%', y1: '100%', x2: '100%', y2: '0%' });
  [[0, 0.9], [65, 0.8], [100, 0.35]].forEach(([offset, opacity]) =>
    fade.append(svg('stop', { offset: `${offset}%`, 'stop-color': 'var(--interest-gold)', 'stop-opacity': opacity })));
  const blur = svg('filter', { id: 'soft-shadow', x: '-50%', y: '-100%', width: '200%', height: '300%' });
  blur.append(svg('feGaussianBlur', { stdDeviation: '3' }));
  defs.append(fade, blur); root.append(defs);
  const anchors = [scene.start, ...interests.map(i => i[layout]), scene.end];
  const segments = scene.segments || curveSegments(anchors);
  const path = windingPath(scene.start, segments);
  const surface = ribbonSurface(scene.start, segments, ...scene.ribbon);
  const shadow = ribbonSurface(scene.start, segments, ...scene.shadow);
  const temporal = svg('g', { 'aria-hidden': 'true', fill: 'none', 'stroke-linecap': 'round' });
  temporal.append(svg('path', { d: shadow, class: 'temporal-shadow',
      transform: `translate(${scene.shadowOffset.join(' ')})` }),
    svg('path', { d: surface, class: 'temporal-ribbon', fill: 'url(#path-fade)' }),
    svg('path', { d: path, class: 'temporal-line', stroke: 'url(#path-fade)' }));
  root.append(temporal);
  root.append(svg('text', { x: scene.earlier[0], y: scene.earlier[1], class: 'temporal-earlier' }, 'Earlier'));
  for (const interest of interests) {
    const [x, y] = interest[layout];
    const centerY = y - scene.lift;
    const group = svg('g', { class: `interest-form interest-${interest.color}`, 'data-interest': interest.id,
      'data-state': interest.initialState, role: 'img', 'aria-labelledby': `title-${interest.id}` });
    group.append(svg('title', { id: `title-${interest.id}` }, interest.name));
    const ground = svg('g', { 'aria-hidden': 'true' });
    ground.append(svg('ellipse', { cx: x, cy: y + 3, rx: '28', ry: '5', class: 'form-shadow', filter: 'url(#soft-shadow)' }),
      svg('line', { x1: x, x2: x, y1: centerY + 48, y2: y - 5, class: 'anchor-thread' }),
      svg('circle', { cx: x, cy: y, r: '2.5', class: 'path-anchor' }));
    group.append(ground);
    const icon = svg('svg', { x: x - interest.size / 2, y: centerY - interest.size / 2,
      width: interest.size, height: interest.size, viewBox: '0 0 100 100', 'aria-hidden': 'true' });
    icon.append(...[...artwork.get(interest.id).children].map(child => child.cloneNode(true)));
    group.append(icon);
    // Named hit geometry is reserved for future interactions; it is inert in Phase 1.
    group.append(svg('rect', { x: x - interest.hitArea.width / 2, y: centerY - interest.hitArea.height / 2,
      width: interest.hitArea.width, height: interest.hitArea.height, class: 'interest-hit-area', 'aria-hidden': 'true' }));
    root.append(group);
  }
  host.replaceChildren(root);
  destroyInterests = mountInterests(host, root);
}

async function initialize() {
  // Inline fetched SVG geometry so theme colors and future particle sampling share one source.
  await Promise.all(interests.map(async interest => {
    const response = await fetch(new URL(interest.asset, import.meta.url));
    if (!response.ok) throw new Error(`Unable to load ${interest.asset}`);
    const document = new DOMParser().parseFromString(await response.text(), 'image/svg+xml');
    if (document.querySelector('parsererror')) throw new Error(`Invalid SVG: ${interest.asset}`);
    artwork.set(interest.id, document.documentElement);
  }));
  for (const [theme, colors] of Object.entries(palette)) {
    const style = document.createElement('style');
    style.textContent = `.interests-page.theme-${theme}{${Object.entries(colors).map(([key, value]) => `--interest-${key}:${value}`).join(';')}}`;
    document.head.append(style);
  }
  render();
  compact.addEventListener('change', render);
}
initialize().catch(error => {
  host.textContent = 'Music · Dance · Crafting · Calligraphy · Travel · Languages · Photography';
  console.error(error);
});

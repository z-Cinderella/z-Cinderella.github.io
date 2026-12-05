import { clamp, smooth } from '../particles/particle-morph.js';
export const mix = (a, b, t) => a + (b - a) * t;
export const point = (a, b, t) => ({ x: mix(a.x, b.x, t), y: mix(a.y, b.y, t) });
export const phase = (clock, a, b) => smooth(clamp((clock - a) / (b - a)));
export function cubic(a, b, c, d, t) { return point(point(point(a, b, t), point(b, c, t), t), point(point(b, c, t), point(c, d, t), t), t); }
export function sampleCurve(curve, count = 33) { return Array.from({ length: count }, (_, i) => curve(i / (count - 1))); }
export function blendLines(a, b, t, lead = 0) {
  return a.map((p, i) => { const u = i / (a.length - 1), lag = lead >= 0 ? lead * (1 - u) : -lead * u; return point(p, b[i], clamp((t - lag) / (1 - Math.abs(lead)))); });
}
export const mapLine = (points, placement) => points.map(p => ({ x: placement.x + p.x * placement.scale, y: placement.y + p.y * placement.scale }));
export function pathThrough(points) {
  if (!points.length) return '';
  const n = value => Number(value.toFixed(3));
  let d = `M${n(points[0].x)},${n(points[0].y)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[Math.max(0, i - 1)], b = points[i], c = points[i + 1], e = points[Math.min(points.length - 1, i + 2)];
    d += ` C${n(b.x + (c.x - a.x) / 6)},${n(b.y + (c.y - a.y) / 6)} ${n(c.x - (e.x - b.x) / 6)},${n(c.y - (e.y - b.y) / 6)} ${n(c.x)},${n(c.y)}`;
  }
  return d;
}
export function sourceLine(reference, scene, stage, count = reference.samples || 33) {
  const original = scene.querySelector(`[data-interest="${reference.interest}"] > svg`).querySelectorAll(reference.selector)[reference.index || 0];
  let geometry = original;
  if (reference.subpath !== undefined) {
    geometry = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    geometry.setAttribute('d', original.getAttribute('d').split(/(?=M)/).filter(Boolean)[reference.subpath]);
  }
  const length = geometry.getTotalLength(), [start, end] = reference.range || [0, length];
  const matrix = original.getScreenCTM(), box = stage.getBoundingClientRect();
  return sampleCurve(t => { const p = geometry.getPointAtLength(mix(start, Math.min(end, length), t)).matrixTransform(matrix); return { x: p.x - box.x, y: p.y - box.y }; }, count);
}
export function colorBetween(a, b, t) { return `rgb(${a.map((v, i) => Math.round(mix(v, b[i], t))).join(',')})`; }

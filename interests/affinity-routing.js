const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
export function cubicPoint([a, b, c, d], t) {
  return lerp(lerp(lerp(a, b, t), lerp(b, c, t), t), lerp(lerp(b, c, t), lerp(c, d, t), t), t);
}
const center = r => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });
function edge(rect, toward) {
  const c = center(rect), dx = toward.x - c.x, dy = toward.y - c.y;
  const ratio = Math.max(Math.abs(dx) / (rect.width / 2 + 3), Math.abs(dy) / (rect.height / 2 + 3), 0.001);
  return { x: c.x + dx / ratio, y: c.y + dy / ratio };
}
const inside = (p, r, gap = 4) => p.x > r.x - gap && p.x < r.x + r.width + gap && p.y > r.y - gap && p.y < r.y + r.height + gap;
function crosses(a, b, c, d) {
  const side = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}
// A few nearby cubic candidates suffice for this fixed six-edge composition.
export function routeAffinity(connection, { boxes, width, height, mobile, road, routed = [] }) {
  const source = boxes.get(connection.source), target = boxes.get(connection.target);
  const a = center(source), d = center(target), v = { x: d.x - a.x, y: d.y - a.y };
  const preferred = connection.geometry[mobile ? 'mobile' : 'desktop'];
  const obstacles = [...boxes].filter(([id]) => id !== connection.source && id !== connection.target).map(([, r]) => r);
  let best;
  for (const bend of [preferred, preferred * 0.75, preferred * 1.25, -preferred * 0.8]) {
    const control = t => {
      const p = lerp(a, d, t);
      return { x: Math.max(10, Math.min(width - 10, p.x - v.y * bend)), y: Math.max(8, Math.min(height - 8, p.y + v.x * bend)) };
    };
    const b = control(1 / 3), c = control(2 / 3);
    const points = [edge(source, b), b, c, edge(target, c)];
    const samples = Array.from({ length: 81 }, (_, i) => cubicPoint(points, i / 80));
    const iconHits = samples.filter(p => obstacles.some(r => inside(p, r))).length;
    const clipped = samples.filter(p => p.x < 8 || p.x > width - 8 || p.y < 8 || p.y > height - 8).length;
    const roadNear = samples.filter(p => road.some(q => Math.hypot(p.x - q.x, p.y - q.y) < 5)).length;
    let intersections = 0;
    for (const other of routed) for (let i = 1; i < samples.length; i += 2)
      for (let j = 1; j < other.length; j += 2) if (crosses(samples[i - 1], samples[i], other[j - 1], other[j])) intersections++;
    const score = iconHits * 10000 + clipped * 10000 + roadNear * 0.3 + intersections * 2 + Math.abs(bend - preferred) * 15;
    if (!best || score < best.score) best = { points, samples, iconHits, score };
  }
  const [a0, b, c, d0] = best.points;
  return { ...best, d: `M${a0.x},${a0.y} C${b.x},${b.y} ${c.x},${c.y} ${d0.x},${d0.y}` };
}

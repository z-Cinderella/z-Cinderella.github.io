// Spatial sorting produces coherent local material flow, without an all-pairs search.
function morton(x, y) {
  let value = 0;
  for (let bit = 0; bit < 10; bit++) value |= (x >> bit & 1) << bit * 2 | (y >> bit & 1) << (bit * 2 + 1);
  return value;
}
export function correspond(from, to) {
  const points = [...from, ...to];
  const minX = Math.min(...points.map(p => p.x)), minY = Math.min(...points.map(p => p.y));
  const spanX = Math.max(1, ...points.map(p => p.x - minX)), spanY = Math.max(1, ...points.map(p => p.y - minY));
  const order = list => list.map(p => ({ ...p, rank: morton(Math.floor((p.x - minX) / spanX * 1023), Math.floor((p.y - minY) / spanY * 1023)) })).sort((a, b) => a.rank - b.rank);
  const a = order(from), b = order(to);
  return a.map((point, i) => ({ from: point, to: b[Math.min(b.length - 1, Math.floor(i * b.length / a.length))] }));
}

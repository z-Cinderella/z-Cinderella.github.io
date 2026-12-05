import { cubic, sampleCurve, phase, point, mix } from './line-geometry.js';
import { createTravelHybrid, writeLine } from './travel-route.js';

const response = await fetch(new URL('../../assets/interests/travel-greetings.svg', import.meta.url));
if (!response.ok) throw new Error('Unable to load the outlined travel greeting');
const chinese = new DOMParser().parseFromString(await response.text(), 'image/svg+xml');
const p = (x, y) => ({ x, y });
const stops = [-94, -32, 30, 94], folded = [-31, -18, 17, 29];
function mapPoint(q, elapsed) {
  const open = phase(elapsed, 600, 1480), index = q.x < -32 ? 0 : q.x < 30 ? 1 : 2;
  const left = mix(folded[index], stops[index], open), right = mix(folded[index + 1], stops[index + 1], open);
  return p(mix(left, right, (q.x - stops[index]) / (stops[index + 1] - stops[index])), q.y + (1 - open) * Math.sin((q.x + 94) / 188 * Math.PI * 2) * 8);
}
const routeCurves = [
  [p(-83, 18), p(-74, 23), p(-69, -2), p(-55, -5)],
  [p(-55, -5), p(-42, -8), p(-35, 17), p(-18, 12)],
  [p(-18, 12), p(-5, 9), p(-4, -9), p(13, -9)],
  [p(13, -9), p(30, -8), p(33, 17), p(48, 14)],
  [p(48, 14), p(62, 9), p(63, -6), p(83, -13)],
];
const panels = [[p(-94, -30), p(-32, -42), p(-32, 25), p(-94, 37)], [p(-32, -42), p(30, -28), p(30, 39), p(-32, 25)], [p(30, -28), p(94, -40), p(94, 27), p(30, 39)]];
const words = [{ text: '你好', x: -65, y: -17, width: 41, color: 'clay', at: [.14, .34] }, { text: 'Hello', x: -1, y: -13, width: 44, color: 'sage', at: [.44, .64] }, { text: 'Hola', x: 62, y: -15, width: 42, color: 'blue', at: [.76, .96] }];
export const travelLanguages = createTravelHybrid({
  id: 'travel-to-languages', target: 'languages', kind: 'map',
  name: 'A journey of encounters: 你好, Hello, Hola. Restore Travel and Languages',
  sources: [
    { id: 'greeting-chinese', interest: 'languages', selector: 'path', index: 1, subpath: 1, range: [0, 34], samples: 65, color: 'clay', start: 260, end: 1550, fade: [1450, 1900] },
    { id: 'greeting-hello', interest: 'languages', selector: 'path', index: 0, range: [15, 60], samples: 65, color: 'sage', start: 360, end: 1900, fade: [2020, 2440] },
    { id: 'greeting-hola', interest: 'languages', selector: 'path', index: 2, subpath: 1, range: [0, 20], samples: 65, color: 'blue', start: 450, end: 2250, fade: [2500, 2950] },
  ],
  route(u, elapsed) { const index = Math.min(4, Math.floor(u * 5)); return mapPoint(cubic(...routeCurves[index], Math.min(1, u * 5 - index)), elapsed); },
  createScene({ svg, root, defs, prefix }) {
    const paper = svg('g', { class: 'travel-map' }); root.insertBefore(paper, root.querySelector('.travel-journey-route'));
    const fills = panels.map((_, i) => { const node = svg('polygon', { fill: 'var(--interest-blue)', 'data-travel-hit': '', 'data-map-panel': i }); paper.append(node); return node; });
    const edges = svg('path', { fill: 'none', stroke: 'var(--interest-blue)', 'stroke-width': '1.05', 'stroke-linejoin': 'round', 'data-travel-hit': '', 'data-map-outline': '' });
    const folds = [0, 1].map(() => svg('path', { fill: 'none', stroke: 'var(--interest-blue)', 'stroke-width': '.75', opacity: '.7' })); paper.append(edges, ...folds);
    const greetings = words.map((word, i) => {
      const group = svg('g', { 'data-greeting': word.text, fill: `var(--interest-${word.color})` });
      const clip = svg('clipPath', { id: `${prefix}-greeting-${i}`, clipPathUnits: 'userSpaceOnUse' });
      const rect = svg('rect', { x: -word.width / 2 - 1, y: '-24', width: '0', height: '34' }); clip.append(rect); defs.append(clip);
      const ink = svg('g', { 'clip-path': `url(#${prefix}-greeting-${i})` });
      if (i === 0) { const glyphs = svg('g', { transform: 'translate(-19.74 -10.4) scale(.94)' }); glyphs.append(...[...chinese.querySelectorAll('path')].map(path => document.importNode(path, true))); ink.append(glyphs); }
      else { const text = svg('text', { x: '0', y: '0', 'text-anchor': 'middle', 'font-family': 'var(--font-display)', 'font-style': 'italic', 'font-size': '15' }); text.textContent = word.text; ink.append(text); }
      group.append(ink); root.append(group); return { group, rect };
    });
    const mappedPanel = (index, elapsed) => panels[index].map(q => mapPoint(q, elapsed));
    function greetingProgress(index, state) { return phase(state.routeProgress, ...words[index].at); }
    return {
      paint(ctx, state) {
        const { elapsed } = state, open = phase(elapsed, 600, 1480), visible = phase(elapsed, 470, 1450);
        fills.forEach((node, i) => { node.setAttribute('points', mappedPanel(i, elapsed).map(q => `${q.x},${q.y}`).join(' ')); node.style.opacity = String(visible * mix([.08, .025, .065][i], [.035, .018, .045][i], open)); });
        // Explicit perimeter keeps the lower folds connected while paper opens.
        const perimeter = [panels[0][0], panels[0][1], panels[1][1], panels[2][1], panels[2][2], panels[1][2], panels[0][2], panels[0][3]].map(q => mapPoint(q, elapsed));
        edges.setAttribute('d', `M${perimeter.map(q => `${q.x},${q.y}`).join('L')}Z`); writeLine(edges, phase(elapsed, 420, 1400));
        folds.forEach((node, i) => { const a = mapPoint(p(i ? 30 : -32, i ? -28 : -42), elapsed), b = mapPoint(p(i ? 30 : -32, i ? 39 : 25), elapsed); node.setAttribute('d', `M${a.x},${a.y}L${b.x},${b.y}`); writeLine(node, phase(elapsed, 620 + i * 130, 1480)); });
        greetings.forEach(({ group, rect }, i) => { const word = words[i], q = mapPoint(p(word.x, word.y), elapsed); group.setAttribute('transform', `translate(${q.x} ${q.y})`); const progress = greetingProgress(i, state); rect.setAttribute('width', String((word.width + 2) * progress)); group.dataset.writeProgress = String(progress); });
      },
      targets(state) {
        const fold = sampleCurve(u => mapPoint(point(p(-32, -42), p(-32, 25), u), state.elapsed), 65);
        return [fold, ...words.map((word, i) => { const q = mapPoint(p(word.x, word.y), state.elapsed), progress = greetingProgress(i, state), tip = q.x - word.width / 2 + word.width * progress; return sampleCurve(u => cubic(p(tip - 12, q.y - 3), p(tip - 8, q.y - 7), p(tip - 3, q.y + 1), p(tip + 1, q.y - 2), u), 65); })];
      },
      hit(state) { return panels.map((_, i) => { const points = mappedPanel(i, state.elapsed); return [...points, points[0]]; }); },
    };
  },
});

import { cubic, sampleCurve, blendLines, pathThrough, phase, point, mix, colorBetween } from './line-geometry.js';

// The supplied SVG is the artwork, not a flattened image or a redrawn bridge.
const response = await fetch(new URL('../../assets/bridge_of_understanding.svg', import.meta.url));
if (!response.ok) throw new Error('Unable to load the Bridge of Understanding SVG');
const reference = new DOMParser().parseFromString(await response.text(), 'image/svg+xml').documentElement;
if (reference.querySelector('parsererror')) throw new Error('Invalid Bridge of Understanding SVG');
const p = (x, y) => ({ x, y });
const outline = points => `M${points.map(q => `${q.x.toFixed(3)},${q.y.toFixed(3)}`).join('L')}Z`;
const area = points => points.slice(1).reduce((sum, q, i) => sum + points[i].x * q.y - q.x * points[i].y, 0);

function align(from, to) {
  const steps = to.length - 1, direction = area(from) * area(to) >= 0 ? 1 : -1;
  let best = Infinity, start = 0;
  for (let shift = 0; shift < steps; shift++) {
    let score = 0;
    for (let i = 0; i < steps; i += 2) {
      const q = to[(shift + direction * i + steps) % steps];
      score += (from[i].x - q.x) ** 2 + (from[i].y - q.y) ** 2;
    }
    if (score < best) { best = score; start = shift; }
  }
  return from.map((_, i) => to[(start + direction * i + steps) % steps]);
}

// Read the real first and returning cubic edges of a filled reference ribbon.
function ribbonPatch(path, from, to) {
  let cursor, first, last;
  for (const match of path.getAttribute('d').matchAll(/([MCLZ])([^MCLZ]*)/gi)) {
    const values = (match[2].match(/-?\d*\.?\d+/g) || []).map(Number);
    if (match[1] === 'M' || match[1] === 'L') cursor = p(...values);
    else if (match[1] === 'C') {
      const curve = [cursor, p(...values.slice(0, 2)), p(...values.slice(2, 4)), p(...values.slice(4, 6))];
      first ||= curve; last = curve; cursor = curve[3];
    }
  }
  const top = sampleCurve(u => cubic(...first, mix(from, to, u)), 64);
  const bottom = sampleCurve(u => cubic(...[...last].reverse(), mix(to, from, u)), 64);
  return [...top, ...bottom, top[0]];
}

export const calligraphyLanguages = {
  id: 'calligraphy-to-languages', source: 'calligraphy', target: 'languages',
  name: 'Bridge of Understanding. Restore Calligraphy and Languages',
  activationDuration: 900, duration: 3000, returnDuration: 950,
  // The wider composition remains at the affinity midpoint unless an edge requires a small clamp.
  place(placement, box) {
    const width = Math.min(224, Math.max(190, placement.scale * 185), box.width - 24);
    return { ...placement, x: Math.max(12 + width / 2, Math.min(box.width - 12 - width / 2, placement.x)),
      bridgeScale: width / 720, quietRadiusX: width / 2 + 22 };
  },
  sources: [
    { id: 'root', interest: 'calligraphy', selector: 'path', subpath: 4, samples: 129 },
    { id: 'hook', interest: 'calligraphy', selector: 'path', subpath: 0, samples: 129 },
    { id: 'slant', interest: 'calligraphy', selector: 'path', subpath: 1, samples: 129 },
    { id: 'sage', interest: 'languages', selector: 'path', index: 0, range: [15, 60], samples: 65 },
    { id: 'blue', interest: 'languages', selector: 'path', index: 2, subpath: 1, range: [0, 20], samples: 65 },
  ],
  create({ svg, art, shadow }) {
    const native = svg('g', { class: 'bridge-artwork' });
    native.append(...[...reference.children].map(node => document.importNode(node, true))); art.append(native);
    const defs = native.querySelector('defs'), gradients = new Map();
    defs.querySelectorAll('[id]').forEach(node => { const old = node.id, id = `understanding-gradient-${old}`; gradients.set(old, id); node.id = id; });
    native.querySelectorAll('g[id]').forEach(node => { const old = node.id; node.dataset.bridgeGroup = old; node.id = `understanding-group-${old}`; });
    const originalPaths = [...native.querySelectorAll('path')];
    originalPaths.forEach((node, i) => { node.dataset.referencePath = String(i); if (node.id) { node.dataset.bridgePath = node.id; node.id = `understanding-path-${node.id}`; } });
    const paints = [];
    native.querySelectorAll('*').forEach(node => {
      for (const name of ['fill', 'stroke', 'stop-color']) {
        const value = node.getAttribute(name); if (!value) continue;
        if (value.startsWith('url(#')) node.setAttribute(name, value.replace(/url\(#([^)]*)\)/g, (_, id) => `url(#${gradients.get(id) || id})`));
        else if (value.startsWith('#')) paints.push({ node, name, value: value.toUpperCase() });
      }
    });
    const group = name => native.querySelector(`[data-bridge-group="${name}"]`);
    const bridge = group('bridge'), paths = [...bridge.children];
    const guides = { upper: paths[1].getAttribute('d'), shared: paths[3].getAttribute('d'), inner: paths[5].getAttribute('d') };
    const segments = {};
    bridge.replaceChildren();
    for (const [name, indices] of [['upper', [0, 1]], ['shared', [2, 3]], ['inner', [4, 5]], ['accent', [6]]]) {
      const wrapper = svg('g', { 'data-bridge-segment': name }); wrapper.append(...indices.map(i => paths[i])); bridge.append(wrapper); segments[name] = wrapper;
    }
    const masks = {};
    function revealMask(name, target, d, width, both = false) {
      const mask = svg('mask', { id: `understanding-mask-${name}`, maskUnits: 'userSpaceOnUse', x: '-30', y: '-30', width: '780', height: '400' });
      const path = svg('path', { d, fill: 'none', stroke: 'white', 'stroke-width': width, 'stroke-linecap': 'round' });
      const length = path.getTotalLength(); mask.append(path);
      const reverse = both ? path.cloneNode(true) : null; if (reverse) mask.append(reverse);
      target.setAttribute('mask', `url(#understanding-mask-${name})`); defs.append(mask);
      masks[name] = { paths: [path, ...(reverse ? [reverse] : [])], length };
    }
    revealMask('upper', segments.upper, guides.upper, 38);
    revealMask('shared', segments.shared, guides.shared, 44, true);
    revealMask('inner', segments.inner, guides.inner, 32);
    revealMask('accent', segments.accent, paths[6].getAttribute('d'), 8);
    const after = [...group('afterstroke').children];
    revealMask('after', after[0], after[0].getAttribute('d'), 7);
    const leaf = svg('g', { 'data-bridge-leaf': 'single' }); leaf.append(after[1], after[2]); group('afterstroke').append(leaf);
    revealMask('leaf', leaf, after[2].getAttribute('d'), 26);
    const curtains = {};
    for (const name of ['distant-hills', 'water']) {
      const mask = svg('mask', { id: `understanding-mask-${name}`, maskUnits: 'userSpaceOnUse', x: '-30', y: '-30', width: '780', height: '400' });
      const rect = svg('rect', { x: '0', y: '0', width: '720', height: '0', fill: 'white' }); mask.append(rect); defs.append(mask);
      group(name).setAttribute('mask', `url(#understanding-mask-${name})`); curtains[name] = rect;
    }
    const extracts = calligraphyLanguages.sources.map((source, i) => {
      const node = svg('path', { class: 'bridge-extract', 'data-source-stroke': source.id, fill: i < 3 ? 'currentColor' : 'none', stroke: i < 3 ? 'none' : 'currentColor', 'stroke-width': i === 3 ? '.9' : '1.0', 'stroke-linecap': 'round' });
      art.append(node); return node;
    });
    let geometry, last, palette;
    const toStage = (q, placement) => p(placement.x + (q.x - 360) * placement.bridgeScale, placement.y + (q.y - 170) * placement.bridgeScale);
    function prepare(ctx) {
      if (geometry) return geometry;
      const placement = ctx.placement;
      native.setAttribute('transform', `translate(${placement.x} ${placement.y}) scale(${placement.bridgeScale}) translate(-360 -170)`);
      const targets = [ribbonPatch(paths[0], 0, .65), ribbonPatch(paths[0], .55, 1), ribbonPatch(paths[4], 0, .72)].map((points, i) => align(ctx.lines[calligraphyLanguages.sources[i].id], points.map(q => toStage(q, placement))));
      const sharedGuide = svg('path', { d: guides.shared }), length = sharedGuide.getTotalLength();
      for (const [from, to] of [[.58, .85], [.82, 1]]) targets.push(sampleCurve(u => toStage(sharedGuide.getPointAtLength(length * mix(from, to, u)), placement), 65));
      const hit = originalPaths.flatMap(node => node.getAttribute('d').split(/(?=M)/).filter(Boolean).map(d => {
        const path = svg('path', { d }), length = path.getTotalLength();
        const points = sampleCurve(u => toStage(path.getPointAtLength(u * length), placement), 65);
        return pathThrough(points) + (/Z\s*$/i.test(d) ? 'Z' : '');
      })).join(' ');
      geometry = { targets, hit }; return geometry;
    }
    function theme(ctx) {
      if (palette === ctx.colors) return; palette = ctx.colors;
      const colors = { '#A65F52': ctx.colors.clay, '#B29565': ctx.colors.particles, '#73816F': ctx.colors.sage, '#617D89': ctx.colors.blue };
      paints.forEach(({ node, name, value }) => {
        if (colors[value]) node.setAttribute(name, `rgb(${colors[value].join(',')})`);
        else if (value === '#C17C61') node.setAttribute(name, ctx.stage.closest('.theme-dark') ? colorBetween(ctx.colors.clay, ctx.colors.particles, .35) : value);
      });
      extracts.forEach((node, i) => node.style.color = `rgb(${(i < 3 ? ctx.colors.clay : i === 3 ? ctx.colors.sage : ctx.colors.blue).join(',')})`);
    }
    function paint(ctx, state) {
      const g = prepare(ctx); theme(ctx);
      const { growth, lines, alphas } = state;
      for (const name of ['upper', 'shared', 'inner', 'accent', 'after', 'leaf']) {
        const { paths, length } = masks[name];
        paths.forEach((path, i) => {
          const amount = name === 'shared' ? growth[i ? 'right' : 'left'] : growth[name];
          path.style.opacity = amount > .0001 ? '1' : '0';
          path.setAttribute('stroke-dasharray', `${length} ${length}`);
          path.setAttribute('stroke-dashoffset', String(length * (1 - amount) * (i ? -1 : 1)));
        });
      }
      const hills = growth.hills, water = growth.water;
      curtains['distant-hills'].setAttribute('y', String(240 - 72 * hills)); curtains['distant-hills'].setAttribute('height', String(77 * hills));
      curtains.water.setAttribute('y', '237'); curtains.water.setAttribute('height', String(90 * water));
      group('distant-hills').style.opacity = String(hills); group('water').style.opacity = String(water);
      extracts.forEach((node, i) => { node.setAttribute('d', i < 3 ? outline(lines[i]) : pathThrough(lines[i])); node.style.opacity = String(alphas[i]); });
      // The supplied landscape/reflections replace the old generic glyph shadow.
      shadow.style.opacity = '0'; last = state; return g.hit;
    }
    return {
      forward(ctx, elapsed) {
        const g = prepare(ctx), starts = [80, 160, 240, 330, 360], ends = [960, 1080, 1200, 1180, 1240];
        const transports = starts.map((start, i) => phase(elapsed, start, ends[i]));
        const lines = calligraphyLanguages.sources.map((source, i) => blendLines(ctx.lines[source.id], g.targets[i], transports[i]));
        const alphas = starts.map((_, i) => phase(elapsed, 40 + i * 35, 150 + i * 45) * (1 - phase(elapsed, 920 + i * 65, 1400 + i * 55)) * (i < 3 ? 1 : .72));
        const growth = { upper: phase(elapsed, 620, 1660), left: .53 * phase(elapsed, 820, 1950), right: .53 * phase(elapsed, 930, 1950),
          inner: phase(elapsed, 980, 2050), accent: phase(elapsed, 1380, 2050), hills: phase(elapsed, 1620, 2360), water: phase(elapsed, 1700, 2520),
          after: phase(elapsed, 2200, 2860), leaf: phase(elapsed, 2660, 3000) };
        const hit = paint(ctx, { growth, lines, alphas }); const settle = phase(elapsed, 2500, 3000);
        return { hit, opacities: [mix(1, .28, transports[0]) + .07 * settle, mix(1, .28, transports[4]) + .07 * settle] };
      },
      snapshot() { return structuredClone(last); },
      reverse(ctx, progress, snapshot) {
        const g = prepare(ctx), gather = phase(progress, 0, .35), retract = phase(progress, .25, 1);
        const lines = snapshot.lines.map((line, i) => blendLines(blendLines(line, g.targets[i], gather), ctx.lines[calligraphyLanguages.sources[i].id], retract));
        const alphas = snapshot.alphas.map(alpha => mix(alpha, 1, phase(progress, .08, .35)) * (1 - phase(progress, .84, 1)));
        const growth = Object.fromEntries(Object.entries(snapshot.growth).map(([name, value]) => [name, value * (1 - phase(progress, ['after', 'leaf'].includes(name) ? 0 : .05, ['after', 'leaf'].includes(name) ? .28 : ['hills', 'water'].includes(name) ? .4 : .68))]));
        return paint(ctx, { growth, lines, alphas });
      },
      repaint(ctx) { if (last) paint(ctx, last); },
    };
  },
};

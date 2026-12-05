import { sampleCurve, blendLines, pathThrough, phase, point, mix, colorBetween } from './line-geometry.js';

// The supplied vector is the material artwork. Each clipped paper patch and its
// ink share ONE affine transform; ink is never swapped for a final decoration.
const response = await fetch(new URL('../../assets/folded_wing.svg', import.meta.url));
if (!response.ok) throw new Error('Unable to load Folded Wing SVG');
const reference = new DOMParser().parseFromString(await response.text(), 'image/svg+xml').documentElement;
if (reference.querySelector('parsererror')) throw new Error('Invalid Folded Wing SVG');
const p = (x, y) => ({ x, y });
const outline = points => `M${points.map(q => `${q.x.toFixed(3)},${q.y.toFixed(3)}`).join('L')}Z`;
const cross = (a, b) => a.x * b.y - a.y * b.x;
const sub = (a, b) => p(a.x - b.x, a.y - b.y);
function weights(q, [a, b, c]) {
  const v = sub(b, a), w = sub(c, a), r = sub(q, a), det = cross(v, w);
  const s = cross(r, w) / det, t = cross(v, r) / det;
  return [1 - s - t, s, t];
}
const weighted = (w, tri) => p(w.reduce((s, v, i) => s + v * tri[i].x, 0), w.reduce((s, v, i) => s + v * tri[i].y, 0));
function affine(from, to) {
  const o = weighted(weights(p(0, 0), from), to), x = weighted(weights(p(1, 0), from), to), y = weighted(weights(p(0, 1), from), to);
  return [x.x - o.x, x.y - o.y, y.x - o.x, y.y - o.y, o.x, o.y];
}
// Flat, partially folded and reference coordinates. Shared mesh vertices stay
// shared; small overlapped hinges in the supplied projection are intentional.
const vertices = {
  hub: [[185, 157], [158, 202], [158, 211]],
  rearTip: [[30, 242], [70, 80], [35, 58]],
  rearTop: [[50, 60], [184, 128], [184, 135]],
  rearLow: [[42, 180], [125, 165], [120, 158]],
  leftTip: [[50, 60], [115, 74], [108, 69]],
  leftHinge: [[217, 43], [200, 120], [200, 120]],
  shoulder: [[217, 43], [215, 105], [217, 81]],
  crown: [[268, 38], [277, 78], [268, 34]],
  crownCurve: [[306, 35], [311, 74], [306, 27]],
  wingTip: [[390, 29], [392, 72], [426, 21]],
  wingLow: [[365, 218], [285, 177], [285, 154]],
  ridge: [[219, 229], [219, 171], [219, 163]],
  lowerTip: [[30, 242], [250, 228], [216, 190]],
};
const triangles = {
  'rear-wing': [['hub', 'rearTip', 'rearTop'], ['hub', 'rearLow', 'rearTip']],
  'left-wing': [['hub', 'leftTip', 'leftHinge']],
  'main-wing': [['hub', 'shoulder', 'crown'], ['hub', 'crown', 'crownCurve'], ['hub', 'crownCurve', 'wingTip'], ['hub', 'wingTip', 'wingLow'], ['hub', 'wingLow', 'ridge']],
  'lower-fold': [['hub', 'ridge', 'wingLow'], ['hub', 'wingLow', 'lowerTip']],
};
function pose(elapsed) {
  const first = phase(elapsed, 1420, 2460), second = phase(elapsed, 2320, 3260);
  return Object.fromEntries(Object.entries(vertices).map(([key, values]) => {
    const [flat, half, final] = values.map(q => p(...q));
    return [key, point(point(flat, half, first), final, second)];
  }));
}
function write(mask, amount) {
  mask.style.opacity = amount > .0001 ? '1' : '0';
  mask.setAttribute('pathLength', '1'); mask.setAttribute('stroke-dasharray', '1 1'); mask.setAttribute('stroke-dashoffset', String(1 - amount));
}

export const calligraphyCrafting = {
  id: 'calligraphy-to-crafting', source: 'calligraphy', target: 'crafting',
  name: 'Folded Wing. Restore Calligraphy and Crafting',
  activationDuration: 900, duration: 3600, returnDuration: 950,
  place(placement, box) {
    const width = Math.min(248, Math.max(212, placement.scale * 194), box.width - 24);
    return { ...placement, x: Math.max(12 + width / 2, Math.min(box.width - 12 - width / 2, placement.x)), wingScale: width / 410, quietRadiusX: width / 2 + 18 };
  },
  sources: [
    { id: 'ink-main', interest: 'calligraphy', selector: 'path', subpath: 4, samples: 129 },
    { id: 'ink-left', interest: 'calligraphy', selector: 'path', subpath: 0, samples: 129 },
    { id: 'ink-turn', interest: 'calligraphy', selector: 'path', subpath: 1, samples: 129 },
    { id: 'paper-edge', interest: 'crafting', selector: 'path', index: 0, range: [0, 120], samples: 65 },
    { id: 'paper-fold', interest: 'crafting', selector: 'path', index: 1, subpath: 0, samples: 65 },
  ],
  create({ svg, art, shadow }) {
    const native = svg('g', { class: 'folded-wing', 'data-folded-wing': '', 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }), defs = svg('defs');
    // Namespace every reference ID, including clips, so other accepted artwork
    // never shares a paint server. Original SVG and PNG references are untouched.
    const copy = reference.cloneNode(true), ids = new Map();
    copy.querySelectorAll('[id]').forEach(node => { ids.set(node.id, `folded-wing-${node.id}`); node.id = ids.get(node.id); });
    copy.querySelectorAll('*').forEach(node => {
      for (const name of node.getAttributeNames()) {
        const value = node.getAttribute(name);
        if (value.includes('url(#')) node.setAttribute(name, value.replace(/url\(#([^)]*)\)/g, (_, id) => `url(#${ids.get(id) || id})`));
      }
    });
    defs.append(...[...copy.querySelector('defs').children]); native.append(defs); art.append(native);
    const materials = {}, patches = [], paints = [];
    for (const [name, mesh] of Object.entries(triangles)) {
      const material = copy.querySelector(`#folded-wing-${name}`); materials[name] = material; defs.append(material);
      const face = svg('g', { 'data-paper-face': name }); native.append(face);
      mesh.forEach((keys, index) => {
        const final = keys.map(key => p(...vertices[key][2]));
        // Exact material triangles prevent extrapolated paper outside a patch.
        // Preserve the reference's single curved boundary on the crown patch.
        const cut = name === 'main-wing' && index === 1
          ? 'M158 211 L268 34 Q284 27 306 27 Z' : outline(final);
        const clipId = `folded-wing-patch-${name}-${index}`, clip = svg('clipPath', { id: clipId, clipPathUnits: 'userSpaceOnUse' });
        clip.append(svg('path', { d: cut })); defs.append(clip);
        const moving = svg('g', { 'data-paper-patch': `${name}-${index}` });
        const use = svg('use', { href: `#${material.id}`, 'clip-path': `url(#${clipId})` }); moving.append(use); face.append(moving);
        patches.push({ keys, final, moving, name });
      });
    }
    // Solid material-space masks write the original variable-width silhouettes.
    // Masks live inside each material, before the moving patch transforms.
    const pens = [];
    for (const [name, inkId, guide, width, start, end] of [
      ['left-wing', 'left-ink', 'M103 66 C127 77 147 100 162 115 Q175 129 191 132', 34, 710, 1230],
      ['main-wing', 'main-ink', 'M169 195 C190 151 217 126 252 111 C279 95 309 84 317 62 Q321 44 350 38 L426 21', 64, 810, 1480],
      ['lower-fold', 'lower-ink', 'M196 184 Q222 162 273 157', 32, 990, 1490],
    ]) {
      const maskId = `folded-wing-write-${name}`, mask = svg('mask', { id: maskId, maskUnits: 'userSpaceOnUse', x: '-40', y: '-40', width: '540', height: '340' });
      const pen = svg('path', { d: guide, fill: 'none', stroke: 'white', 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
      mask.append(pen); defs.append(mask); materials[name].querySelector(`#folded-wing-${inkId}`).setAttribute('mask', `url(#${maskId})`);
      pens.push({ pen, start, end });
    }
    native.querySelectorAll('*').forEach(node => {
      for (const attr of ['fill', 'stroke', 'stop-color']) {
        const value = node.getAttribute(attr); if (value?.startsWith('#')) paints.push({ node, attr, value: value.toUpperCase() });
      }
    });
    const sheetEdge = svg('path', { d: 'M50 60 L390 29 L365 218 L30 242 Z', fill: 'none', stroke: 'var(--interest-sage)', 'stroke-width': '1.4' });
    native.append(sheetEdge);
    const extracts = calligraphyCrafting.sources.map((ref, i) => {
      const node = svg('path', { class: 'folded-wing-source', 'data-wing-source': ref.id, fill: i < 3 ? 'var(--interest-clay)' : 'none', stroke: i < 3 ? 'none' : 'var(--interest-sage)', 'stroke-width': '1', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }); art.append(node); return node;
    });
    let targets, lastElapsed = 0;
    const world = (q, ctx) => p(ctx.placement.x + (q.x - 230) * ctx.placement.wingScale, ctx.placement.y + (q.y - 123) * ctx.placement.wingScale);
    function materialPoint(q, name, positions) {
      const candidates = patches.filter(patch => patch.name === name).map(patch => ({ patch, w: weights(q, patch.final) }));
      const chosen = candidates.find(({ w }) => w.every(v => v >= -.002)) || candidates.reduce((a, b) => Math.min(...a.w) > Math.min(...b.w) ? a : b);
      return weighted(chosen.w, chosen.patch.keys.map(key => positions[key]));
    }
    function prepare(ctx) {
      if (targets) return;
      const flat = pose(0);
      const inkPaths = [materials['main-wing'].querySelector('#folded-wing-main-ink path'), materials['left-wing'].querySelector('#folded-wing-left-ink path'), materials['main-wing'].querySelectorAll('#folded-wing-main-ink path')[1]];
      targets = inkPaths.map((node, i) => { const length = node.getTotalLength(); return sampleCurve(u => world(materialPoint(node.getPointAtLength(length * u), i === 1 ? 'left-wing' : 'main-wing', flat), ctx), 129); });
      const border = [p(50, 60), p(390, 29), p(365, 218), p(30, 242), p(50, 60)];
      targets.push(sampleCurve(u => { const n = Math.min(3, Math.floor(u * 4)); return world(point(border[n], border[n + 1], u * 4 - n), ctx); }, 65));
      targets.push(sampleCurve(u => world(point(p(50, 60), flat.hub, u), ctx), 65));
    }
    function theme(ctx, folding) {
      const dark = ctx.stage.closest('.theme-dark');
      const paper = dark ? { '#FFFAF0': '#4C5556', '#F8F1E5': '#414C50', '#E6DAC4': '#283B43', '#F5EDDB': '#424F50', '#A3AA91': '#293E3F', '#EFE4CE': '#394B4B', '#B7B69B': '#273D3D', '#F1E5CD': '#4C5750', '#E9DEC7': '#344649', '#FFF5E4': '#D6CFB7' } : {};
      for (const { node, attr, value } of paints) {
        const token = { '#73816F': 'sage', '#A65F52': 'clay', '#B29565': 'particles' }[value];
        if (token) node.setAttribute(attr, colorBetween(ctx.colors[token], ctx.colors[token], 0));
        else if (paper[value] || ['#FFFAF0', '#F8F1E5', '#E6DAC4', '#F5EDDB', '#A3AA91', '#EFE4CE', '#B7B69B', '#F1E5CD', '#E9DEC7'].includes(value)) {
          const hex = str => [1, 3, 5].map(i => parseInt(str.slice(i, i + 2), 16));
          node.setAttribute(attr, colorBetween(hex(dark ? '#414C50' : '#F8F1E5'), hex(paper[value] || value), folding));
        }
        else node.setAttribute(attr, dark && value === '#BD8068' ? '#D58A7B' : dark && value === '#BC806B' ? '#D8947D' : value);
        // Quiet the creases on the uncreased sheet; retain all native folds later.
        if (attr === 'stroke' && value === '#73816F') node.style.strokeOpacity = String(mix(.08, 1, folding));
      }
    }
    function paint(ctx, elapsed) {
      prepare(ctx); const positions = pose(elapsed), folding = phase(elapsed, 1380, 2180);
      theme(ctx, folding);
      const s = ctx.placement.wingScale, settle = 1 - phase(elapsed, 3200, 3600);
      native.setAttribute('transform', `translate(${ctx.placement.x} ${ctx.placement.y + 1.1 * settle}) scale(${s}) translate(-230 -123)`);
      native.style.opacity = String(phase(elapsed, 480, 940));
      native.dataset.foldProgress = String(phase(elapsed, 1420, 3260));
      for (const patch of patches) {
        const matrix = affine(patch.final, patch.keys.map(key => positions[key]));
        patch.moving.setAttribute('transform', `matrix(${matrix.join(' ')})`);
      }
      pens.forEach(({ pen, start, end }) => write(pen, phase(elapsed, start, end)));
      write(sheetEdge, phase(elapsed, 540, 1100)); sheetEdge.style.opacity = String(1 - phase(elapsed, 1400, 1680));
      extracts.forEach((node, i) => {
        const amount = phase(elapsed, 70 + i * 55, 1030 + i * 60);
        const line = blendLines(ctx.lines[calligraphyCrafting.sources[i].id], targets[i], amount);
        node.setAttribute('d', i < 3 ? outline(line) : pathThrough(line));
        node.style.opacity = String(phase(elapsed, 35 + i * 30, 140 + i * 40) * (1 - phase(elapsed, 970 + i * 45, 1430 + i * 30)));
      });
      shadow.setAttribute('cx', ctx.placement.x + 5 * s); shadow.setAttribute('cy', ctx.placement.y + 103 * s);
      shadow.setAttribute('rx', 115 * s); shadow.setAttribute('ry', 4.8 * s); shadow.style.opacity = String(.065 * phase(elapsed, 550, 1700));
      const hit = patches.map(patch => outline(patch.keys.map(key => world(positions[key], ctx)))).join(' ');
      lastElapsed = elapsed;
      return { hit, opacities: [1 - .72 * phase(elapsed, 80, 1150) + .07 * phase(elapsed, 3200, 3600), 1 - .72 * phase(elapsed, 240, 1320) + .07 * phase(elapsed, 3200, 3600)] };
    }
    return {
      forward: paint,
      snapshot() { return { elapsed: lastElapsed }; },
      reverse(ctx, progress, snapshot) { return paint(ctx, snapshot.elapsed * (1 - phase(progress, 0, 1))).hit; },
      repaint(ctx) { paint(ctx, lastElapsed); },
    };
  },
};

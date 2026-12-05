import { sampleCurve, blendLines, pathThrough, phase, point, colorBetween } from './line-geometry.js';

export function writeLine(node, amount) {
  node.setAttribute('pathLength', '1'); node.setAttribute('stroke-dasharray', '1 1');
  node.setAttribute('stroke-dashoffset', String(1 - amount));
  node.style.strokeOpacity = amount > .0001 ? '1' : '0';
}
export const routeSources = [
  { id: 'travel-route', interest: 'travel', selector: '.icon-gold', index: 0, samples: 65, color: 'particles', dash: '2 4', start: 80, end: 1040, fade: [1150, 1660] },
  { id: 'travel-fold', interest: 'travel', selector: 'path', index: 0, subpath: 1, samples: 65, color: 'blue', start: 150, end: 1180, fade: [1220, 1770] },
];

// Pose/render definition only: the existing hybrid controller owns every clock,
// selection, suspension, input and restoration lifecycle for both combinations.
export function createTravelHybrid(config) {
  const sources = [...routeSources.map(r => ({ ...r, toColor: config.kind === 'photographs' && r.id === 'travel-fold' ? 'particles' : r.color })), ...config.sources];
  return {
    id: config.id, source: 'travel', target: config.target, name: config.name,
    activationDuration: 900, duration: 3400, returnDuration: 950, sources,
    place(placement, box) {
      const width = Math.min(242, Math.max(206, placement.scale * 194), box.width - 24);
      return { ...placement, x: Math.max(12 + width / 2, Math.min(box.width - 12 - width / 2, placement.x)), travelScale: width / 220, quietRadiusX: width / 2 + 20 };
    },
    create({ svg, art, shadow, layer }) {
      const root = svg('g', { class: 'travel-scene', 'data-travel-kind': config.kind }), defs = svg('defs'); root.append(defs); art.append(root);
      const route = svg('path', { class: 'travel-journey-route', fill: 'none', stroke: 'var(--interest-particles)', 'stroke-width': '.95', 'stroke-dasharray': '2.1 3.4', 'stroke-linecap': 'round' });
      const mask = svg('mask', { id: `${config.id}-route-mask`, maskUnits: 'userSpaceOnUse', x: '-120', y: '-70', width: '240', height: '150' });
      const pen = svg('path', { fill: 'none', stroke: 'white', 'stroke-width': '5', 'stroke-linecap': 'round' }); mask.append(pen); defs.append(mask); route.setAttribute('mask', `url(#${config.id}-route-mask)`);
      root.append(route);
      const scene = config.createScene({ svg, root, defs, prefix: config.id, art, layer });
      const extracts = sources.map(ref => { const node = svg('path', { class: 'travel-source', 'data-travel-source': ref.id, fill: 'none', 'stroke-width': ref.color === 'particles' ? '1.05' : '.95', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }); if (ref.dash) node.setAttribute('stroke-dasharray', ref.dash); art.append(node); return node; });
      let lastElapsed = 0, lastD, routeLength, transform;
      const world = (q, placement) => ({ x: placement.x + q.x * placement.travelScale, y: placement.y + q.y * placement.travelScale });
      function paint(ctx, elapsed) {
        const placement = ctx.placement, nextTransform = `translate(${placement.x} ${placement.y}) scale(${placement.travelScale})`;
        if (transform !== nextTransform) { root.setAttribute('transform', nextTransform); transform = nextTransform; }
        const routeProgress = phase(elapsed, config.routeStart || 900, 3100), points = sampleCurve(u => config.route(u, elapsed), 65), d = pathThrough(points);
        if (d !== lastD) { route.setAttribute('d', d); pen.setAttribute('d', d); lastD = d; routeLength = route.getTotalLength(); }
        writeLine(pen, routeProgress);
        const routePoint = u => { const q = route.getPointAtLength(Math.max(0, Math.min(1, u)) * routeLength); return { x: q.x, y: q.y }; };
        const state = { elapsed, routeProgress, routePoint };
        scene.paint(ctx, state);
        const targets = [sampleCurve(u => routePoint(u * Math.max(.035, Math.min(.28, routeProgress + .035))), 65), ...scene.targets(state)];
        sources.forEach((ref, i) => {
          const amount = phase(elapsed, ref.start, ref.end), target = targets[i].map(q => world(q, placement));
          extracts[i].setAttribute('d', pathThrough(blendLines(ctx.lines[ref.id], target, amount)));
          extracts[i].style.stroke = colorBetween(ctx.colors[ref.color], ctx.colors[ref.toColor || ref.color], phase(elapsed, ref.end - 160, ref.end + 240));
          extracts[i].style.opacity = String(phase(elapsed, 40 + i * 35, 150 + i * 45) * (1 - phase(elapsed, ...ref.fade)) * (i > 1 ? .78 : 1));
        });
        shadow.setAttribute('cx', placement.x); shadow.setAttribute('cy', placement.y + 55 * placement.travelScale);
        shadow.setAttribute('rx', 67 * placement.travelScale); shadow.setAttribute('ry', 3.2 * placement.travelScale);
        shadow.style.opacity = String((config.kind === 'map' ? .045 : .025) * phase(elapsed, 500, 1450));
        lastElapsed = elapsed;
        const hit = [points, ...(config.routeOnlyHit ? [] : scene.hit(state))].map(line => pathThrough(line.map(q => world(q, placement)))).join(' ');
        return { hit, opacities: [1 - .72 * phase(elapsed, 80, 1180) + .07 * phase(elapsed, 2900, 3400), 1 - .72 * phase(elapsed, 250, 1450) + .07 * phase(elapsed, 2900, 3400)] };
      }
      return {
        forward: paint,
        snapshot() { return { elapsed: lastElapsed }; },
        reverse(ctx, progress, snapshot) { return paint(ctx, snapshot.elapsed * (1 - phase(progress, 0, 1))).hit; },
        repaint(ctx) { paint(ctx, lastElapsed); },
        suspend(controls) { return scene.suspend?.(controls); },
        restoring() { scene.restoring?.(); },
        destroy() { scene.destroy?.(); },
      };
    },
  };
}

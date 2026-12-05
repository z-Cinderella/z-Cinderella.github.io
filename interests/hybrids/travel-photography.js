import { cubic, sampleCurve, phase, point, mix } from './line-geometry.js';
import { createTravelHybrid, writeLine } from './travel-route.js';
import { createPhotoContent } from './travel-photo-content.js';
import { createPhotoPreview } from './travel-photo-preview.js';

const p = (x, y) => ({ x, y });
const poses = [{ x: -68, y: -12, angle: -7 }, { x: 0, y: 16, angle: 5 }, { x: 68, y: -18, angle: -4 }];
const milestones = [[.14, .34], [.44, .64], [.76, .96]];
const curves = [
  [p(-103, 28), p(-93, 42), p(-78, 10), p(-68, 10)],
  [p(-68, 10), p(-60, 10), p(-42, 25), p(-32, 32)],
  [p(-32, 32), p(-22, 39), p(-13, 45), p(0, 38)],
  [p(0, 38), p(18, 28), p(31, 36), p(39, 25)],
  [p(39, 25), p(49, 9), p(57, 17), p(68, 4)],
  [p(68, 4), p(80, -8), p(90, 10), p(103, 17)],
];
function onFrame(q, index) { const pose = poses[index], a = pose.angle * Math.PI / 180; return p(pose.x + q.x * Math.cos(a) - q.y * Math.sin(a), pose.y + q.x * Math.sin(a) + q.y * Math.cos(a)); }
function borderPoint(u, index) {
  const corners = [p(-28, -22), p(28, -22), p(28, 22), p(-28, 22), p(-28, -22)], part = Math.min(3, Math.floor(u * 4));
  return onFrame(point(corners[part], corners[part + 1], Math.min(1, u * 4 - part)), index);
}
export const travelPhotography = createTravelHybrid({
  id: 'travel-to-photography', target: 'photography', kind: 'photographs', routeStart: 800, routeOnlyHit: true,
  name: 'A journey of memories. Enlarge a photograph or follow the journey route to restore Travel and Photography',
  sources: [
    { id: 'camera-frame', interest: 'photography', selector: 'path', index: 0, range: [0, 95], samples: 65, color: 'blue', start: 250, end: 1450, fade: [1600, 2080] },
    { id: 'camera-lens', interest: 'photography', selector: 'circle', index: 0, range: [0, 55], samples: 65, color: 'blue', start: 380, end: 1800, fade: [2600, 3060] },
  ],
  route(u) { const index = Math.min(5, Math.floor(u * 6)); return cubic(...curves[index], Math.min(1, u * 6 - index)); },
  createScene({ svg, root, defs, prefix, art, layer }) {
    const memories = poses.map((pose, index) => {
      const frame = svg('g', { class: 'travel-memory', 'data-memory': index + 1, transform: `translate(${pose.x} ${pose.y}) rotate(${pose.angle})` });
      const shade = svg('rect', { x: '-26', y: '-19', width: '56', height: '44', rx: '.7', fill: 'var(--interest-shadow)', opacity: '0' }); frame.append(shade);
      const fixedClip = svg('clipPath', { id: `${prefix}-photo-crop-${index}`, clipPathUnits: 'userSpaceOnUse' }); fixedClip.append(svg('rect', { x: '-25', y: '-19', width: '50', height: '38' })); defs.append(fixedClip);
      const revealClip = svg('clipPath', { id: `${prefix}-photo-reveal-${index}`, clipPathUnits: 'userSpaceOnUse' });
      const scan = svg('rect', { x: '-28', y: '-22', width: '56', height: '0' }); revealClip.append(scan); defs.append(revealClip);
      const revealed = svg('g', { 'clip-path': `url(#${prefix}-photo-reveal-${index})` });
      const matte = svg('rect', { x: '-28', y: '-22', width: '56', height: '44', rx: '.7', fill: 'var(--interest-background)', 'data-travel-hit': '' });
      const content = svg('g', { 'clip-path': `url(#${prefix}-photo-crop-${index})`, 'data-photo-content': index + 1 });
      const loader = createPhotoContent({ svg, group: content, index, changed(ready) {
        frame.dataset.photoReady = String(ready); frame.setAttribute('aria-disabled', String(!ready));
        frame.setAttribute('tabindex', ready && layer.dataset.state === 'suspended' ? '0' : '-1');
      } }); revealed.append(matte, content); frame.append(revealed);
      const border = svg('path', { d: 'M-28 -22H28V22H-28Z', fill: 'none', stroke: 'var(--interest-blue)', 'stroke-width': '.9', 'stroke-linejoin': 'round', 'data-travel-hit': '' }); frame.append(border); root.append(frame);
      frame.setAttribute('role', 'button'); frame.setAttribute('tabindex', '-1'); frame.setAttribute('aria-disabled', 'true');
      frame.setAttribute('aria-label', `Enlarge travel photograph ${index + 1}`);
      frame.append(svg('rect', { class: 'travel-photo-hit', x: '-28', y: '-22', width: '56', height: '44', fill: 'transparent' }));
      return { frame, scan, border, shade, loader };
    });
    let restoreHit;
    const preview = createPhotoPreview({ layer, frameFor: i => memories[i].frame, sourceFor: i => memories[i].loader.original() });
    memories.forEach(({ frame }, index) => {
      const activate = event => {
        if (layer.dataset.state !== 'suspended' || event.type === 'keydown' && !['Enter', ' '].includes(event.key)) return;
        event.preventDefault(); event.stopPropagation(); void preview.open(index, frame);
      };
      frame.addEventListener('click', activate); frame.addEventListener('keydown', activate);
    });
    const progress = (i, state) => phase(state.routeProgress, ...milestones[i]);
    return {
      paint(ctx, state) {
        memories.forEach(({ frame, scan, border, shade }, i) => {
          const amount = progress(i, state); writeLine(border, amount);
          scan.setAttribute('height', String(44 * phase(amount, .18, 1)));
          shade.style.opacity = String(.05 * amount); frame.dataset.frameProgress = String(amount);
        });
      },
      targets(state) {
        const second = sampleCurve(u => state.routePoint(Math.max(0, state.routeProgress - .1) + u * .1), 65);
        const first = sampleCurve(u => borderPoint(Math.max(.08, progress(0, state)) * u, 0), 65);
        const transfer = phase(state.routeProgress, .63, .76);
        const later = sampleCurve(u => point(borderPoint(Math.max(.08, progress(1, state)) * u, 1), borderPoint(Math.max(.08, progress(2, state)) * u, 2), transfer), 65);
        return [second, first, later];
      },
      hit() { return poses.map((_, i) => [p(-28, -22), p(28, -22), p(28, 22), p(-28, 22), p(-28, -22)].map(q => onFrame(q, i))); },
      suspend(controls) {
        preview.connect(controls); restoreHit = controls.hit;
        art.setAttribute('role', 'group'); art.setAttribute('tabindex', '-1');
        controls.hit.setAttribute('role', 'button'); controls.hit.setAttribute('tabindex', '0');
        controls.hit.removeAttribute('aria-hidden'); controls.hit.setAttribute('aria-label', 'Restore Travel and Photography along the journey route');
        // Both remain in stage coordinates; later-painted frames win overlaps.
        art.insertBefore(controls.hit, root);
        memories.forEach(({ frame, loader }) => frame.setAttribute('tabindex', loader.original() ? '0' : '-1'));
        return controls.hit;
      },
      restoring() { restoreHit?.setAttribute('tabindex', '-1'); memories.forEach(({ frame }) => frame.setAttribute('tabindex', '-1')); },
      destroy() { preview.destroy(); memories.forEach(({ loader }) => loader.destroy()); },
    };
  },
});

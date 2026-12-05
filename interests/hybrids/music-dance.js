import { createTurnChoreography } from './music-dance-turn.js';
import { cubic, sampleCurve, blendLines, mapLine, pathThrough, phase, point, mix, colorBetween } from './line-geometry.js';

const p = (x, y) => ({ x, y });
const phrase = [
  [p(-42, 18), p(-55, -4), p(-38, -17), p(-23, -9)],
  [p(-23, -9), p(6, 10), p(24, -28), p(10, -40)],
  [p(10, -40), p(-8, -58), p(13, -63), p(42, -47)],
];
function rhythm(t) { const index = Math.min(2, Math.floor(t * 3)); return cubic(...phrase[index], Math.min(1, t * 3 - index)); }
// One open musical phrase; only its leading, fading window is visible.
const guidePhrase = [
  [p(40, 4), p(46, -5), p(50, -15), p(46, -25)],
  [p(46, -25), p(42, -35), p(43, -40), p(37, -45)],
];
function guide(t) {
  const u = Math.max(0, Math.min(1, t)), index = Math.min(1, Math.floor(u * 2));
  return cubic(...guidePhrase[index], Math.min(1, u * 2 - index));
}
// A single bowed cubic keeps the body-line continuous, without elbow/knee hinges.
// Arms retain their curve length as they open, rather than changing proportions.
function flowingLimb(root, goal, length, sign) {
  const dx = goal.x - root.x, dy = goal.y - root.y, reach = Math.hypot(dx, dy) || 1;
  const distance = Math.max(length * .91, Math.min(length * .997, reach));
  const axis = p(dx / reach, dy / reach), end = p(root.x + axis.x * distance, root.y + axis.y * distance);
  const controls = bow => [root,
    p(root.x + axis.x * distance / 3 - axis.y * bow, root.y + axis.y * distance / 3 + axis.x * bow),
    p(root.x + axis.x * distance * 2 / 3 - axis.y * bow, root.y + axis.y * distance * 2 / 3 + axis.x * bow), end];
  let low = 0, high = length * .4;
  for (let i = 0; i < 12; i++) {
    const bow = (low + high) / 2, curve = controls(bow);
    const samples = sampleCurve(u => cubic(...curve, u), 17);
    const measured = samples.slice(1).reduce((sum, q, j) => sum + Math.hypot(q.x - samples[j].x, q.y - samples[j].y), 0);
    if (measured < length) low = bow; else high = bow;
  }
  const curve = controls((low + high) / 2 * sign);
  return { end, curve: u => cubic(...curve, u) };
}
function figure(armProgress, bodyProgress = armProgress, legProgress = bodyProgress) {
  // Small coherent inclination/weight transfer, with a planted supporting foot.
  const neck = point(p(-8, -24), p(-11, -27), bodyProgress);
  const hip = point(p(-2, 14), p(1, 14), bodyProgress);
  const torso = [neck, p(neck.x - 3, neck.y + 15), p(hip.x - 5, hip.y - 9), hip];
  const chest = cubic(...torso, .28);
  const supporting = flowingLimb(hip, p(-12, 64), 52, -.35);
  // The free leg opens once, at low elevation; no raised knee or kicking cycle.
  const angle = mix(.24, 1.0, legProgress);
  const freeFoot = p(hip.x + Math.sin(angle) * 51.8, hip.y + Math.cos(angle) * 51.8);
  const extended = flowingLimb(hip, freeFoot, 52, -.35);
  const cue = guide(armProgress);
  const leading = flowingLimb(chest, p(cue.x - 6, cue.y + 5), 52, 1);
  const side = flowingLimb(chest, point(p(-52, 4), p(-61, -16), bodyProgress), 52, -1);
  const hand = leading.end;
  const echo = [p(hand.x + 2, hand.y - 2), p(hand.x + 10, hand.y - 10), p(hand.x + 21, hand.y - 6), p(hand.x + 28, hand.y + 3)];
  const glance = mix(-.03, -.16, bodyProgress);
  return {
    neck, hip, headAxis: p(Math.sin(glance), Math.cos(glance)),
    body: sampleCurve(u => u <= .5 ? cubic(...torso, u * 2) : supporting.curve((u - .5) * 2)),
    side: sampleCurve(side.curve),
    music: sampleCurve(u => u <= .6875 ? leading.curve(u / .6875) : cubic(...echo, (u - .6875) / .3125)),
    back: sampleCurve(extended.curve),
  };
}

// The approved full-turn choreography is also the default at the public URL.
const experimentalTurn = true;
const turn = experimentalTurn ? createTurnChoreography({ figure }) : null;

export const musicDance = {
  id: 'music-to-dance', source: 'music', target: 'dance', name: 'Music to Dance hybrid. Restore Music and Dance',
  activationDuration: 900, duration: experimentalTurn ? turn.duration : 3500, returnDuration: 950,
  sources: [
    // The original note starts with a 52-unit stem. This interval follows its flag.
    { id: 'music', interest: 'music', selector: 'path', range: [52, 100] },
    { id: 'body', interest: 'dance', selector: 'path', index: 0 },
    { id: 'side', interest: 'dance', selector: 'path', index: 1, subpath: 1 },
  ],
  create({ svg, art, shadow, layer }) {
    const defs = svg('defs'), gradient = svg('linearGradient', { id: 'music-dance-guide-fade', gradientUnits: 'userSpaceOnUse' });
    const stops = [0, .55, 1].map(offset => svg('stop', { offset })); gradient.append(...stops); defs.append(gradient); layer.append(defs);
    const paths = Object.fromEntries(['music', 'echo', 'body', 'side', 'back', 'head'].map(key => {
      const node = svg('path', { class: `hybrid-line hybrid-${key}`, 'data-material': key === 'music' || key === 'echo' ? 'music' : 'dance' }); art.append(node); return [key, node];
    }));
    let last, drawOrder = 'music echo body side back head';
    function paint(ctx, lines, { detail = 1, musicColor = 1, echoSettle = 1, opacity = 1, shadowOpacity = .055, guideMix = 0, depths = {}, depthMix = 0 } = {}) {
      const clay = `rgb(${ctx.colors.clay.join(',')})`, sage = `rgb(${ctx.colors.sage.join(',')})`;
      paths.music.setAttribute('d', pathThrough(lines.music.slice(0, 23)));
      const guideLine = lines.guide || lines.music.slice(22);
      paths.echo.setAttribute('d', pathThrough(guideLine));
      paths.music.style.stroke = colorBetween(ctx.colors.sage, ctx.colors.clay, musicColor);
      gradient.setAttribute('x1', guideLine[0].x); gradient.setAttribute('y1', guideLine[0].y);
      gradient.setAttribute('x2', guideLine.at(-1).x); gradient.setAttribute('y2', guideLine.at(-1).y);
      stops.forEach((stop, i) => {
        stop.setAttribute('stop-color', sage);
        stop.setAttribute('stop-opacity', mix(1, mix([.05, .65, 1][i], [1, .6, .05][i], echoSettle), guideMix));
      });
      paths.echo.style.stroke = 'url(#music-dance-guide-fade)'; paths.echo.style.strokeWidth = String(mix(1.2, .65, echoSettle));
      paths.echo.style.opacity = String(opacity * mix(1, .34, echoSettle));
      for (const key of ['body', 'side', 'back', 'head']) { paths[key].setAttribute('d', pathThrough(lines[key])); paths[key].style.stroke = clay; }
      for (const key of ['music', 'body', 'side']) paths[key].style.opacity = String(opacity);
      for (const key of ['back', 'head']) paths[key].style.opacity = detail > 0.001 ? String(opacity) : '0';
      // Depth belongs to each curved limb, never to a flat CSS-transformed group.
      for (const key of ['music', 'side', 'back']) {
        const depth = depths[key] || 0;
        paths[key].style.opacity = String((key === 'back' && detail <= .001 ? 0 : opacity) * mix(1, .77 + .23 * Math.tanh(depth / 13), depthMix));
        paths[key].style.strokeWidth = String(1.25 * mix(1, 1 + Math.max(-.1, Math.min(.1, depth / 300)), depthMix));
      }
      let order = ['music', 'echo', 'body', 'side', 'back', 'head'];
      if (depthMix > .001) {
        const limbs = ['music', 'side', 'back'].sort((a, b) => (depths[a] || 0) - (depths[b] || 0));
        order = [...limbs.filter(key => (depths[key] || 0) < 0), 'body',
          ...limbs.filter(key => (depths[key] || 0) >= 0), 'head', 'echo'];
      }
      if (order.join(' ') !== drawOrder) { art.prepend(...order.map(key => paths[key])); drawOrder = order.join(' '); }
      shadow.setAttribute('cx', ctx.placement.x); shadow.setAttribute('cy', ctx.placement.y + 72 * ctx.placement.scale);
      shadow.setAttribute('rx', 23 * ctx.placement.scale); shadow.setAttribute('ry', 3.2 * ctx.placement.scale); shadow.style.opacity = String(shadowOpacity);
      last = { lines, detail, musicColor, echoSettle, opacity, shadowOpacity, guideMix, depths, depthMix };
      return Object.values(paths).map(node => node.getAttribute('d')).join(' ');
    }
    return {
      forward(ctx, elapsed) {
        const clock = elapsed / musicDance.activationDuration;
        const transportMusic = phase(clock, .08, 1.25), transportDance = phase(clock, .40, 1.40), fusion = phase(clock, .78, 1.50);
        // Formation finishes before a complete, independently readable dance phrase.
        const musicProgress = phase(elapsed, 1400, 3100);
        const armProgress = phase(elapsed, 1460, 3200);
        const bodyProgress = phase(elapsed, 1500, 3250);
        const legProgress = phase(elapsed, 1600, 3300);
        const alternative = experimentalTurn ? turn.sample(elapsed) : null;
        const detail = phase(elapsed, 980, 1320), settle = alternative?.settle ?? phase(elapsed, 3300, 3500);
        const rig = alternative?.rig || figure(armProgress, bodyProgress, legProgress), localMusic = blendLines(sampleCurve(rhythm), rig.music, fusion);
        const neck = rig.neck;
        const axis = rig.headAxis, radius = 5.8 * detail;
        const profile = Math.sin(rig.headYaw || 0), headWidth = 1 - .12 * Math.abs(profile);
        const head = sampleCurve(u => { const angle = u * Math.PI * 2; return p(
          neck.x + (axis.x * (Math.cos(angle) - 1) + axis.y * Math.sin(angle) * headWidth) * radius + Math.sign(profile) * Math.max(0, Math.sin(angle) * profile) ** 6,
          neck.y + (axis.y * (Math.cos(angle) - 1) - axis.x * Math.sin(angle)) * radius); });
        const back = sampleCurve(u => { const index = u * detail * 32, low = Math.floor(index); return point(rig.back[low], rig.back[Math.min(32, low + 1)], index - low); });
        const body = blendLines(ctx.lines.body, mapLine(rig.body, ctx.placement), transportDance, .12);
        const pin = (points, from, to) => points.map(q => ({ x: q.x - from.x + to.x, y: q.y - from.y + to.y }));
        const lines = {
          music: blendLines(ctx.lines.music, mapLine(localMusic, ctx.placement), transportMusic, .16),
          body,
          side: blendLines(ctx.lines.side, mapLine(rig.side, ctx.placement), transportDance, .12),
          // New anatomy grows from the arriving material, including during fusion.
          back: pin(mapLine(back, ctx.placement), mapLine([rig.hip], ctx.placement)[0], body[16]),
          head: pin(mapLine(head, ctx.placement), mapLine([rig.neck], ctx.placement)[0], body[0]),
        };
        const guideMix = phase(elapsed, 1280, 1500);
        const front = musicProgress, tail = Math.max(0, musicProgress - .20);
        const movingWindow = alternative?.guide || sampleCurve(u => guide(mix(tail, front, u)), 11);
        const performanceGuide = blendLines(mapLine(movingWindow, ctx.placement), mapLine(rig.music.slice(22), ctx.placement), settle);
        lines.guide = blendLines(lines.music.slice(22), performanceGuide, guideMix);
        const visible = phase(clock, .055, .17);
        const d = paint(ctx, lines, { detail, musicColor: fusion, echoSettle: settle, opacity: visible, shadowOpacity: .055 * detail, guideMix, depths: alternative?.depths, depthMix: alternative?.depthMix });
        return { hit: d, opacities: [mix(1, .28, transportMusic) + .07 * settle, mix(1, .28, transportDance) + .07 * settle] };
      },
      snapshot() { return structuredClone(last); },
      reverse(ctx, progress, snapshot) {
        const unfold = phase(progress, 0, .28), retract = phase(progress, .16, 1), collapse = phase(progress, 0, .36);
        const music = blendLines(snapshot.lines.music, mapLine(sampleCurve(rhythm), ctx.placement), unfold * .32);
        const body = blendLines(snapshot.lines.body, ctx.lines.body, retract, -.16), side = blendLines(snapshot.lines.side, ctx.lines.side, retract, -.16);
        const neckBefore = snapshot.lines.body[0], hipBefore = snapshot.lines.body[16], neck = body[0], hip = body[16];
        const fold = (points, before, after) => points.map(q => ({ x: after.x + (q.x - before.x) * (1 - collapse), y: after.y + (q.y - before.y) * (1 - collapse) }));
        const returningMusic = blendLines(music, ctx.lines.music, retract, -.16);
        return paint(ctx, { music: returningMusic, guide: blendLines(snapshot.lines.guide || snapshot.lines.music.slice(22), returningMusic.slice(22), phase(progress, 0, .35)), body, side,
          head: fold(snapshot.lines.head, neckBefore, neck), back: fold(snapshot.lines.back, hipBefore, hip) },
          { detail: snapshot.detail * (1 - collapse), musicColor: snapshot.musicColor * (1 - unfold), echoSettle: snapshot.echoSettle * (1 - unfold),
            guideMix: (snapshot.guideMix || 0) * (1 - unfold), depths: snapshot.depths, depthMix: (snapshot.depthMix || 0) * (1 - unfold), opacity: snapshot.opacity * (1 - phase(progress, .90, 1)), shadowOpacity: snapshot.shadowOpacity * (1 - collapse) });
      },
      repaint(ctx) { if (last) paint(ctx, last.lines, last); },
    };
  },
};

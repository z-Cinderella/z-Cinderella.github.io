import { sampleCurve, phase, mix, point } from './line-geometry.js';

const v = (x, y, z = 0) => ({ x, y, z });
const lerp = (a, b, t) => v(mix(a.x, b.x, t), mix(a.y, b.y, t), mix(a.z || 0, b.z || 0, t));
const bezier = (a, b, c, d, t) => lerp(lerp(lerp(a, b, t), lerp(b, c, t), t), lerp(lerp(b, c, t), lerp(c, d, t), t), t);
const offset = (a, b) => v(a.x + b.x, a.y + b.y, (a.z || 0) + (b.z || 0));
const subtract = (a, b) => v(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0));
const keys = ['body', 'music', 'side', 'back'];

function retainLength(points, length) {
  const root = points[0];
  const measured = points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - points[i].x, p.y - points[i].y, (p.z || 0) - (points[i].z || 0)), 0);
  return points.map(p => offset(root, lerp(v(0, 0), subtract(p, root), length / measured)));
}

const arcLength = points => points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - points[i].x, p.y - points[i].y, (p.z || 0) - (points[i].z || 0)), 0);

function blendLeg(points, upper, lower) {
  // Hold the toe on its smooth rise/unfolding path. Adjust the middle of the
  // continuous curve to retain thigh/calf lengths, rather than scaling the foot.
  const axis = subtract(points.at(-1), points[0]), axisLength = Math.hypot(axis.x, axis.y, axis.z);
  const direction = v(axis.x / axisLength, axis.y / axisLength, axis.z / axisLength);
  const dot = direction.x + .42 * direction.z;
  const outward = subtract(v(1, 0, .42), v(direction.x * dot, direction.y * dot, direction.z * dot));
  const outwardLength = Math.hypot(outward.x, outward.y, outward.z);
  const bow = (open, slide) => points.map((p, i) => {
    const w = Math.sin(Math.PI * i / (points.length - 1));
    return offset(p, v(
      (outward.x * open / outwardLength + direction.x * slide) * w,
      (outward.y * open / outwardLength + direction.y * slide) * w,
      (outward.z * open / outwardLength + direction.z * slide) * w));
  });
  const residual = (open, slide) => {
    const curve = bow(open, slide);
    return [arcLength(curve.slice(0, 17)) - upper, arcLength(curve.slice(16)) - lower];
  };
  let open = 0, slide = 0;
  for (let i = 0; i < 20; i++) {
    const error = residual(open, slide), norm = Math.hypot(...error);
    if (norm < .00001) break;
    const a = residual(open + .02, slide).map((n, j) => (n - error[j]) / .02);
    const b = residual(open, slide + .02).map((n, j) => (n - error[j]) / .02);
    const determinant = a[0] * b[1] - a[1] * b[0];
    if (Math.abs(determinant) < .000001) break;
    const dx = (-error[0] * b[1] + error[1] * b[0]) / determinant;
    const dy = (-a[0] * error[1] + a[1] * error[0]) / determinant;
    let step = Math.min(1, 4 / Math.max(Math.abs(dx), Math.abs(dy)));
    while (step > .01 && Math.hypot(...residual(open + dx * step, slide + dy * step)) >= norm) step /= 2;
    if (step <= .01) break;
    open += dx * step; slide += dy * step;
  }
  return bow(open, slide);
}

function retireLeg(hip, toe) {
  // The toe rests beside the supporting knee; turnout opens the free knee in
  // both width and depth. A shared tangent rounds the knee, without a sharp V.
  const curve = turnout => {
    const knee = offset(hip, v(turnout, 12, 9));
    return sampleCurve(u => u <= .5
      ? bezier(hip, offset(hip, v(turnout * .42, 2, 3)), offset(knee, v(0, -4.5, -.5)), knee, u * 2)
      : bezier(knee, offset(knee, v(0, 4.5, .5)), offset(toe, v(4.8, -3.4, 1.5)), toe, (u - .5) * 2));
  };
  // Keep the existing leg length while fixing the pointed toe's knee contact.
  let low = 8, high = 28;
  for (let i = 0; i < 24; i++) {
    const middle = (low + high) / 2, points = curve(middle);
    const length = points.slice(1).reduce((sum, p, j) => sum + Math.hypot(p.x - points[j].x, p.y - points[j].y, p.z - points[j].z), 0);
    if (length < 52) low = middle; else high = middle;
  }
  return curve((low + high) / 2);
}

// This module owns only an alternative pose/guide sampler, never an animation loop.
export function createTurnChoreography({ figure }) {
  const preparation = figure(0), final = figure(1);
  const neck = v(-12, -26), hip = v(-11, 12), foot = v(-12, 64);
  const torso = [neck, v(-15, -11, -2), v(-14, 3, -2), hip];
  const chest = bezier(...torso, .28);
  const arm = sign => retainLength(sampleCurve(u => bezier(chest,
    offset(chest, v(sign * 28, 12, 8)), offset(chest, v(sign * 22, 24, 27)), offset(chest, v(sign * 5, 7, 34)), u), sign === 1 ? 23 : 33), 52);
  const leading = arm(1), side = arm(-1), wrist = leading.at(-1);
  const body = sampleCurve(u => u <= .5 ? bezier(...torso, u * 2) : bezier(hip, v(-10, 30, 1), v(-13, 47, 1), foot, (u - .5) * 2));
  const gathered = {
    body,
    music: [...leading, ...sampleCurve(u => offset(wrist, v(u * 28, -Math.sin(u * Math.PI) * 7, 0)), 11).slice(1)],
    side,
    back: retireLeg(hip, offset(body[24], v(2.4, .8, .5))),
    neck, hip, headAxis: preparation.headAxis,
  };

  function blendRig(a, b, body, arms = body, leg = body) {
    const result = { headAxis: point(a.headAxis, b.headAxis, body) };
    result.body = a.body.map((p, i) => lerp(p, b.body[i], body));
    result.neck = result.body[0]; result.hip = result.body[16];
    const chest = lerp(a.music[0], b.music[0], body);
    for (const key of ['music', 'side', 'back']) {
      const root = key === 'back' ? result.hip : chest, t = key === 'back' ? leg : arms;
      result[key] = a[key].map((p, i) => offset(root, lerp(subtract(p, a[key][0]), subtract(b[key][i], b[key][0]), t)));
      if (key === 'music') {
        const previous = result.music[22], arm = retainLength(result.music.slice(0, 23), 52), delta = subtract(arm[22], previous);
        result.music = [...arm, ...result.music.slice(23).map(p => offset(p, delta))];
      } else if (key === 'back') result.back = blendLeg(result.back, mix(arcLength(a.back.slice(0, 17)), arcLength(b.back.slice(0, 17)), t),
        mix(arcLength(a.back.slice(16)), arcLength(b.back.slice(16)), t));
      else result[key] = retainLength(result[key], 52);
    }
    return result;
  }

  function projectRig(world, angle) {
    const c = Math.cos(angle), s = Math.sin(angle);
    const project = p => {
      const x = p.x + 12, z = p.z || 0, depth = -x * s + z * c, perspective = 1 + depth / 650;
      return { x: -12 + (x * c + z * s) * perspective, y: 64 + (p.y - 64) * perspective, depth };
    };
    const rig = Object.fromEntries(keys.map(key => [key, world[key].map(project)]));
    rig.neck = rig.body[0]; rig.hip = rig.body[16]; rig.headAxis = world.headAxis;
    rig.headYaw = angle;
    const depths = Object.fromEntries(['music', 'side', 'back'].map(key => [key,
      rig[key].slice(1, key === 'music' ? 23 : 33).reduce((sum, p, i, a) => sum + p.depth / a.length, 0)]));
    return { rig, depths };
  }

  function trajectory(elapsed) {
    if (elapsed < 1980) return bezier(v(40, 4), v(45, -8), v(19, -28), v(2, -15), phase(elapsed, 1400, 1980));
    if (elapsed <= 3280) {
      const a = Math.PI * 2 * phase(elapsed, 1980, 3280);
      return v(-12 + 14 * Math.cos(a) + 38 * Math.sin(a), -21 + 6 * Math.cos(a));
    }
    return bezier(v(2, -15), v(6, -34), v(24, -53), v(37, -45), phase(elapsed, 3280, 4100));
  }

  return {
    duration: 4250,
    sample(elapsed) {
      const gather = phase(elapsed, 1400, 2050), angle = Math.PI * 2 * phase(elapsed, 2050, 3350);
      const openArms = phase(elapsed, 3350, 4150), openBody = phase(elapsed, 3380, 4200), openLeg = phase(elapsed, 3470, 4250);
      const world = elapsed < 2050 ? blendRig(preparation, gathered, gather) : blendRig(gathered, final, openBody, openArms, openLeg);
      const projected = projectRig(world, angle);
      // Exact approved silhouettes are retained before gathering and at completion.
      if (elapsed <= 1400) projected.rig = preparation;
      if (elapsed >= 4250) projected.rig = final;
      return { ...projected, angle,
        depthMix: phase(elapsed, 1850, 2050) * (1 - phase(elapsed, 3350, 3600)),
        settle: phase(elapsed, 4100, 4250),
        guide: sampleCurve(u => trajectory(mix(elapsed - 160, elapsed, u)), 11),
      };
    },
  };
}

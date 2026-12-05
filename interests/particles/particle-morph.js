import { random } from './sampling.js';
import { correspond } from './correspondence.js';
export const clamp = value => Math.max(0, Math.min(1, value));
export const smooth = value => { const t = clamp(value); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
export const rgb = hex => hex.match(/[a-f\d]{2}/gi).slice(0, 3).map(value => parseInt(value, 16));
const blend = (a, b, t) => a.map((value, i) => Math.round(mix(value, b[i], t)));

export class ParticleMorph {
  constructor(canvas, { duration = 1800, diameter = [0.4, 1.0], opacity = [0.28, 0.72], drift = 20 } = {}) {
    this.canvas = canvas; this.context = canvas.getContext('2d');
    this.options = { duration, diameter, opacity, drift }; this.frame = 0; this.particles = []; this.settle = null; this.width = 0; this.height = 0;
  }
  resize(width, height) {
    this.clear(); this.width = width; this.height = height;
    const dpr = Math.min(devicePixelRatio || 1, 3); this.dpr = dpr;
    this.canvas.width = Math.ceil(width * dpr); this.canvas.height = Math.ceil(height * dpr);
    this.context.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  cancel({ keep = false } = {}) {
    cancelAnimationFrame(this.frame); this.frame = 0;
    this.settle?.(false); this.settle = null;
    if (!keep) { this.particles = []; this.context.clearRect(0, 0, this.width, this.height); }
  }
  clear() { this.cancel(); }
  morph({ from, to, colors, duration = this.options.duration, onFrame = () => {}, onInvalidate = () => {} }) {
    // An interrupted animation continues from its last displayed material positions.
    const snapshot = this.frame ? this.particles.map(p => ({ x: p.x, y: p.y, color: p.color, alpha: p.alpha })) : from;
    this.cancel({ keep: true });
    const rng = random(918), { diameter, opacity, drift } = this.options;
    this.particles = correspond(snapshot, to).map(({ from: a, to: b }) => ({
      from: a, to: b, x: a.x, y: a.y, color: a.color || colors.from, alpha: 0,
      release: 0.025 + rng() * 0.29, arrival: 0.70 + rng() * 0.26,
      dx: (rng() + rng() + rng() - 1.5) * drift,
      dy: (rng() + rng() + rng() - 1.7) * drift * 0.7,
      diameter: mix(...diameter, rng() ** 1.5), opacity: mix(...opacity, rng()), phase: rng() * Math.PI * 2,
    }));
    let start;
    return new Promise(resolve => {
      this.settle = resolve;
      const tick = now => {
        if (this.dpr !== Math.min(devicePixelRatio || 1, 3)) { this.resize(this.width, this.height); onInvalidate(); return; }
        start ??= now; const progress = clamp((now - start) / duration);
        const ctx = this.context; ctx.clearRect(0, 0, this.width, this.height);
        for (const particle of this.particles) {
          const p = particle, local = clamp((progress - p.release) / (p.arrival - p.release));
          const dispersal = smooth(local / 0.30), travel = smooth((local - 0.26) / 0.74);
          const tremor = Math.sin(local * 5 + p.phase) * Math.sin(Math.PI * local) * 1.1;
          p.x = mix(p.from.x + p.dx * dispersal, p.to.x, travel) + tremor;
          p.y = mix(p.from.y + p.dy * dispersal, p.to.y, travel) + tremor * 0.5;
          const gold = smooth(local / 0.22), settle = smooth((local - 0.64) / 0.36);
          p.color = blend(blend(p.from.color || colors.from, colors.gold, gold), p.to.color || colors.to, settle);
          p.alpha = mix(p.from.alpha || 0, p.opacity, smooth(progress / 0.12)) * (1 - smooth((progress - 0.94) / 0.06));
          ctx.fillStyle = `rgba(${p.color.join(',')},${p.alpha})`;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.diameter / 2, 0, Math.PI * 2); ctx.fill();
        }
        onFrame(progress);
        if (progress < 1) this.frame = requestAnimationFrame(tick);
        else { this.frame = 0; this.settle = null; this.particles = []; ctx.clearRect(0, 0, this.width, this.height); resolve(true); }
      };
      this.frame = requestAnimationFrame(tick);
    });
  }
  destroy() { this.clear(); this.canvas.remove(); }
}

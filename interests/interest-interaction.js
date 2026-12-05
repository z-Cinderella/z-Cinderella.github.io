import { resolveFloatingLayout } from './floating-layout.js';
import { sampleSvg, sampleText } from './particles/sampling.js';
import { smooth, clamp, rgb } from './particles/particle-morph.js';

export function createInterest(stage, scene, content, engine, refreshSize, select, onStateChange = () => {}) {
  const group = scene.querySelector(`[data-interest="${content.id}"]`);
  const source = group.querySelector('svg'); source.classList.add('morph-source');
  const originalAriaHidden = group.getAttribute('aria-hidden');
  group.setAttribute('aria-hidden', 'true'); // The native button supplies its accessible name.
  const button = document.createElement('button'); button.type = 'button'; button.className = 'interest-activation';
  button.setAttribute('aria-label', content.name); button.setAttribute('aria-expanded', 'false'); button.setAttribute('aria-controls', `${content.id}-reveal`);
  button.setAttribute('aria-describedby', `${content.id}-instructions`);
  const instruction = document.createElement('span'); instruction.className = 'interest-sr-only'; instruction.id = `${content.id}-instructions`;
  instruction.textContent = 'Activate to reveal a quotation. Press Escape or select an empty part of the artwork to restore the form.';
  const reveal = document.createElement('section'); reveal.id = `${content.id}-reveal`; reveal.className = 'interest-reveal';
  reveal.setAttribute('aria-labelledby', `${content.id}-name`); reveal.setAttribute('aria-live', 'polite'); reveal.hidden = true;
  const title = document.createElement('h3'); title.id = `${content.id}-name`;
  const nameButton = document.createElement('button'); nameButton.type = 'button'; nameButton.className = 'interest-name';
  nameButton.textContent = content.name; nameButton.setAttribute('aria-label', `Restore ${content.name} form`);
  title.append(nameButton);
  const quotation = document.createElement('blockquote'); quotation.textContent = content.quotation;
  const author = document.createElement('a'); author.textContent = content.author; author.href = content.source;
  author.target = '_blank'; author.rel = 'noopener noreferrer'; author.setAttribute('aria-description', content.metadata);
  const original = content.original ? document.createElement('p') : null;
  if (original) { original.className = 'quotation-original'; original.lang = 'zh-Hans'; const text = document.createElement('span'); text.className = 'interest-sr-only'; text.textContent = content.original; original.innerHTML = content.originalSvg; original.append(text); }
  reveal.append(title, quotation); if (original) reveal.append(original); reveal.append(author);
  stage.append(button, instruction, reveal);
  reveal.dataset.interest = content.id; button.dataset.interest = content.id;
  reveal.style.setProperty('--reveal-color', `var(--interest-${content.color})`);
  button.style.setProperty('--reveal-color', `var(--interest-${content.color})`);
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let generation = 0, intent = false, destroyed = false, cachedSource, state = 'idle', focusName = false, focusSource = false;
  const colors = {}; let sourcePaints;
  const setState = value => { const changed = state !== value; state = value; if (group.dataset.state !== value) group.dataset.state = value; if (stage.dataset.revealState !== value) stage.dataset.revealState = value; if (changed) onStateChange(); };
  const origin = rect => { const b = stage.getBoundingClientRect(); return { x: rect.left - b.left, y: rect.top - b.top, width: rect.width, height: rect.height }; };
  function theme() {
    const style = getComputedStyle(stage);
    if (content.sampling?.colors) {
      const next = ['sage', 'clay', 'blue'].map(token => rgb(style.getPropertyValue(`--interest-${token}`).trim()));
      if (sourcePaints && cachedSource) {
        const old = sourcePaints;
        cachedSource.then(points => { if (destroyed) return; points.forEach(p => {
          if (!p.color) return;
          const distances = old.map(color => color.reduce((sum, value, i) => sum + (value - p.color[i]) ** 2, 0));
          const index = distances.indexOf(Math.min(...distances)); p.color.splice(0, 3, ...next[index]);
        }); });
      }
      sourcePaints = next;
    }
    colors.from = rgb(style.getPropertyValue(`--interest-${content.color}`).trim());
    colors.to = colors.from; colors.gold = rgb(style.getPropertyValue('--interest-particles').trim());
  }
  function locateButton() {
    const r = origin(source.getBoundingClientRect());
    Object.assign(button.style, { left: `${r.x - 5}px`, top: `${r.y - 5}px`, width: `${r.width + 10}px`, height: `${r.height + 10}px` });
  }
  function backdrop(open) {
    stage.classList.toggle('is-reading', open);
    if (content.id === 'music') stage.classList.toggle('is-music-reading', open);
    scene.querySelectorAll('.is-near-reveal').forEach(node => node.classList.remove('is-near-reveal'));
    if (!open) return;
    const r = reveal.getBoundingClientRect();
    scene.querySelectorAll(`.interest-form:not([data-interest="${content.id}"])`).forEach(node => {
      const b = node.querySelector('svg').getBoundingClientRect();
      if (b.left < r.right + 12 && b.right > r.left - 12 && b.top < r.bottom + 12 && b.bottom > r.top - 12) node.classList.add('is-near-reveal');
    });
  }
  function placeText() {
    const box = stage.getBoundingClientRect(), src = origin(source.getBoundingClientRect());
    const header = document.querySelector('.site-header').getBoundingClientRect();
    const heading = document.querySelector('#interests-title').getBoundingClientRect();
    const section = stage.closest('section').getBoundingClientRect();
    const top = Math.max(header.bottom + 12, heading.bottom + 12) - box.top;
    const bottom = Math.min(section.bottom - 8, document.documentElement.clientHeight - 12) - box.top;
    const desktop = !matchMedia('(max-width: 640px)').matches;
    const preferredWidth = desktop ? content.layout.desktopWidths[0] : Math.min(300, box.width - 16);
    const layout = resolveFloatingLayout({ anchor: src, bounds: { x: 8, y: top, width: box.width - 16, height: bottom - top }, preferredWidth,
      measure(width, align) {
        reveal.style.width = `${width}px`; reveal.dataset.align = align;
        const r = reveal.getBoundingClientRect(), t = title.getBoundingClientRect();
        return { height: r.height, title: { x: t.left - r.left, y: t.top - r.top, width: t.width, height: t.height } };
      },
    });
    reveal.dataset.align = layout.align;
    Object.assign(reveal.style, { left: `${layout.x}px`, top: `${layout.y}px`, width: `${layout.width}px` });
    backdrop(true);
  }
  function reset() {
    generation++; intent = false; cachedSource = null; focusName = false; focusSource = false;
    button.disabled = false; group.style.removeProperty('pointer-events'); backdrop(false);
    source.style.removeProperty('opacity'); title.style.opacity = '0'; quotation.style.opacity = '0'; author.style.opacity = '0'; if (original) original.style.opacity = '0';
    reveal.hidden = true; reveal.inert = true; reveal.setAttribute('aria-hidden', 'true');
    button.setAttribute('aria-expanded', 'false'); setState('idle');
  }
  function settled(open) {
    if (open) {
      source.style.opacity = '0'; title.style.opacity = '1'; quotation.style.opacity = '1'; author.style.opacity = '1'; if (original) original.style.opacity = '1';
      reveal.inert = false; reveal.removeAttribute('aria-hidden'); setState('text-revealed');
      if (focusName) { nameButton.focus({ preventScroll: true }); focusName = false; }
    } else {
      source.style.removeProperty('opacity'); reveal.hidden = true; reveal.setAttribute('aria-hidden', 'true'); setState('idle');
      button.disabled = false; group.style.removeProperty('pointer-events'); backdrop(false);
      if (focusSource) { button.focus({ preventScroll: true }); focusSource = false; }
    }
  }
  async function transition(open) {
    if (destroyed) return;
    refreshSize();
    if (!open && state === 'idle') return;
    if (!open && state === 'dissolving' && !engine.frame && source.style.opacity === '') { reset(); return; }
    const token = ++generation; intent = open;
    if (!open && reveal.contains(document.activeElement)) focusSource = true;
    button.disabled = true; group.style.pointerEvents = 'none';
    button.setAttribute('aria-expanded', String(open));
    const needsPlacement = reveal.hidden;
    if (needsPlacement) Object.assign(reveal.style, { left: '0px', top: '0px', width: `${Math.min(270, stage.clientWidth - 16)}px` });
    reveal.hidden = false; reveal.inert = true; reveal.setAttribute('aria-hidden', 'true');
    if (needsPlacement) placeText();
    theme();
    const sourceOpacity = source.style.opacity === '' ? 1 : Number(source.style.opacity);
    const titleOpacity = Number(title.style.opacity || 0);
    quotation.style.opacity = '0'; author.style.opacity = '0'; if (original) original.style.opacity = '0';
    setState(open ? 'dissolving' : 'restoring-form');
    if (motion.matches) { engine.clear(); settled(open); return; }
    try {
      const count = content.sampling?.counts?.[stage.clientWidth > 640 ? 0 : 1] ?? (stage.clientWidth > 640 ? 1900 : 1350);
      cachedSource ??= sampleSvg(source, stage, { count, scale: 3, ...content.sampling });
      const iconPoints = await cachedSource;
      if (token !== generation || destroyed) return;
      const textPoints = sampleText(title, stage, { count, scale: 3 });
      const completed = await engine.morph({
        from: open ? iconPoints : textPoints, to: open ? textPoints : iconPoints,
        colors,
        duration: open ? 1850 : 1650, onInvalidate: refreshSize,
        onFrame(progress) {
          if (open && progress > 0.40) setState('reconstructing-text');
          const fading = 1 - smooth(progress / 0.25), arriving = smooth((progress - 0.84) / 0.16);
          source.style.opacity = clamp(open ? sourceOpacity * fading : sourceOpacity * fading + arriving);
          title.style.opacity = clamp(open ? titleOpacity * fading + arriving : titleOpacity * fading);
        },
      });
      if (completed && token === generation && !destroyed) settled(open);
    } catch (error) {
      if (token === generation && !destroyed) { console.error(`${content.name} particle sampling failed`, error); engine.clear(); settled(open); }
    }
  }
  const activate = event => { focusName = event.detail === 0 && document.activeElement === button; select(content.id); };
  const restore = event => { event.stopPropagation(); select(content.id); };
  button.addEventListener('click', activate); nameButton.addEventListener('click', restore);
  theme(); reset(); locateButton();
  return {
    transition, reset, locateButton, theme, get state() { return state; }, get intent() { return intent; },
    destroy() {
      destroyed = true; reset(); button.removeEventListener('click', activate); nameButton.removeEventListener('click', restore);
      button.remove(); reveal.remove(); instruction.remove(); source.classList.remove('morph-source');
      if (originalAriaHidden === null) group.removeAttribute('aria-hidden'); else group.setAttribute('aria-hidden', originalAriaHidden);
    },
  };
}

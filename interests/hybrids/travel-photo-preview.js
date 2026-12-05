// A native modal keeps the photo preview nested inside the suspended hybrid:
// background focus/clicks are inert, and Escape never reaches hybrid dismissal.
export function createPhotoPreview({ layer, frameFor, sourceFor }) {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let controls, dialog, surface, image, wash, selected = null, opener, state = 'closed', token = 0, disposed = false;
  let animations = [];
  const stop = event => { event.preventDefault(); event.stopPropagation(); };
  const duration = () => motion.matches ? 0 : 330;
  function miniature(index) {
    const matrix = frameFor(index).getScreenCTM();
    const center = new DOMPoint(0, 0).matrixTransform(matrix);
    const width = 50 * Math.hypot(matrix.a, matrix.b), height = 38 * Math.hypot(matrix.c, matrix.d);
    return { width: `${width}px`, height: `${height}px`, transform: `translate(${center.x - width / 2}px, ${center.y - height / 2}px) rotate(${Math.atan2(matrix.b, matrix.a) * 180 / Math.PI}deg)` };
  }
  function enlarged() {
    const viewport = window.visualViewport, width = viewport?.width || innerWidth, height = viewport?.height || innerHeight;
    const margin = width < 640 ? 18 : 40;
    const scale = Math.min(Math.max(1, width - margin * 2) / image.naturalWidth, Math.max(1, height - margin * 2) / image.naturalHeight);
    const w = image.naturalWidth * scale, h = image.naturalHeight * scale;
    return { width: `${w}px`, height: `${h}px`, transform: `translate(${(viewport?.offsetLeft || 0) + (width - w) / 2}px, ${(viewport?.offsetTop || 0) + (height - h) / 2}px) rotate(0deg)` };
  }
  const apply = values => Object.assign(surface.style, values);
  function current() {
    const style = getComputedStyle(surface);
    return { width: style.width, height: style.height, transform: style.transform };
  }
  function cancelAnimations() { animations.forEach(animation => animation.cancel()); animations = []; }
  async function tween(from, to, shadeFrom, shadeTo) {
    cancelAnimations(); apply(to); wash.style.opacity = String(shadeTo);
    if (!duration()) return;
    const options = { duration: duration(), easing: 'cubic-bezier(.22,.7,.2,1)', fill: 'both' };
    animations = [surface.animate([from, to], options), wash.animate([{ opacity: shadeFrom }, { opacity: shadeTo }], options)];
    const running = animations;
    await Promise.allSettled(running.map(animation => animation.finished));
    // An interrupted opening must not cancel its replacement closing animation.
    if (animations === running) cancelAnimations();
  }
  function remove(restoreFocus = true) {
    token++; cancelAnimations();
    dialog?.close(); dialog?.remove(); dialog = surface = image = wash = null;
    selected = null; state = 'closed'; delete layer.dataset.photoPreview;
    if (!disposed) { controls?.resume(); if (restoreFocus && opener?.isConnected) opener.focus({ preventScroll: true }); }
    opener = null;
  }
  async function close() {
    if (state === 'closed' || state === 'closing') return;
    state = 'closing'; dialog.dataset.state = state; const epoch = ++token;
    controls?.pause();
    const from = current(), shade = getComputedStyle(wash).opacity;
    await tween(from, miniature(selected), shade, 0);
    if (!disposed && epoch === token) remove();
  }
  function key(event) {
    if (event.key === 'Tab') { stop(event); surface.focus({ preventScroll: true }); }
    else if (event.key === 'Escape') { stop(event); void close(); }
    else if (['Enter', ' '].includes(event.key) && event.target === surface) { stop(event); void close(); }
    else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)) event.preventDefault();
  }
  function resize() { if (state === 'open') apply(enlarged()); }
  async function open(index, target) {
    if (disposed || state !== 'closed' || layer.dataset.state !== 'suspended') return;
    const src = sourceFor(index); if (!src) return;
    selected = index; opener = target; state = 'opening'; controls?.pause(); const epoch = ++token;
    dialog = document.createElement('dialog'); dialog.className = 'travel-photo-preview';
    dialog.dataset.state = state; dialog.setAttribute('aria-label', `Travel photograph ${index + 1}`);
    wash = document.createElement('div'); wash.className = 'travel-photo-preview-wash'; wash.setAttribute('aria-hidden', 'true');
    surface = document.createElement('div'); surface.className = 'travel-photo-preview-surface'; surface.tabIndex = 0;
    surface.setAttribute('role', 'button'); surface.setAttribute('aria-label', 'Close enlarged photograph');
    image = document.createElement('img'); image.alt = `Travel photograph ${index + 1}`; image.draggable = false;
    surface.append(image); dialog.append(wash, surface); document.body.append(dialog);
    apply(miniature(index)); surface.style.visibility = 'hidden'; wash.style.opacity = '0';
    dialog.addEventListener('click', event => { stop(event); void close(); });
    dialog.addEventListener('keydown', key);
    dialog.addEventListener('cancel', event => { stop(event); void close(); });
    dialog.addEventListener('wheel', event => event.preventDefault(), { passive: false });
    dialog.addEventListener('touchmove', event => event.preventDefault(), { passive: false });
    layer.dataset.photoPreview = String(index + 1); dialog.showModal();
    image.src = src;
    try { await image.decode(); } catch { if (epoch === token && !disposed) remove(); return; }
    if (disposed || epoch !== token) return;
    surface.style.visibility = ''; surface.focus({ preventScroll: true });
    await tween(miniature(index), enlarged(), 0, 1);
    if (!disposed && epoch === token) { state = 'open'; dialog.dataset.state = state; }
  }
  motion.addEventListener('change', resize); window.visualViewport?.addEventListener('resize', resize);
  return {
    connect(value) { controls = value; },
    open,
    destroy() {
      disposed = true; remove(false);
      motion.removeEventListener('change', resize); window.visualViewport?.removeEventListener('resize', resize);
    },
  };
}

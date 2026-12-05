// Geometry is rasterized at subpixel resolution, then sampled by actual coverage.
// All returned points use CSS pixels relative to the supplied stage.
export function random(seed = 817) {
  return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t ^= t + Math.imul(t ^ t >>> 7, 61 | t); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

function sampleMask(canvas, rect, stage, { count = 1800, seed = 817, scale = 3, project, colors = false } = {}) {
  const data = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, canvas.width, canvas.height).data;
  const pixels = [], weights = []; let total = 0;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] > 12) { pixels.push((i - 3) / 4); total += data[i] / 255; weights.push(total); }
  }
  if (!pixels.length) throw new Error('No visible geometry to sample');
  const rng = random(seed), origin = stage.getBoundingClientRect();
  return Array.from({ length: count }, (_, i) => {
    // Stratification prevents sparse patches without imposing a visible grid.
    const weight = (i + rng()) / count * total;
    let lo = 0, hi = weights.length - 1;
    while (lo < hi) { const mid = lo + hi >>> 1; if (weights[mid] < weight) lo = mid + 1; else hi = mid; }
    const pixel = pixels[lo];
    const x = (pixel % canvas.width + rng()) / scale, y = (Math.floor(pixel / canvas.width) + rng()) / scale;
    const point = project ? project(x, y) : { x: rect.left - origin.left + x, y: rect.top - origin.top + y };
    if (colors) point.color = Array.from(data.slice(pixel * 4, pixel * 4 + 3));
    return point;
  });
}

function raster(rect, scale) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(rect.width * scale));
  canvas.height = Math.max(1, Math.ceil(rect.height * scale));
  return canvas;
}

export async function sampleSvg(element, stage, options = {}) {
  const scale = options.scale || 3, matrix = element.getScreenCTM(), viewBox = element.viewBox.baseVal;
  const sx = Math.hypot(matrix.a, matrix.b), sy = Math.hypot(matrix.c, matrix.d);
  const rect = { width: viewBox.width * sx, height: viewBox.height * sy };
  const stageRect = stage.getBoundingClientRect();
  const project = (x, y) => {
    const p = new DOMPoint(viewBox.x + x / sx, viewBox.y + y / sy).matrixTransform(matrix);
    return { x: p.x - stageRect.left, y: p.y - stageRect.top };
  };
  const clone = element.cloneNode(true), originals = [element, ...element.querySelectorAll('*')];
  const copies = [clone, ...clone.querySelectorAll('*')];
  const properties = ['fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'fill-rule', 'opacity', 'fill-opacity', 'stroke-opacity', 'font-family', 'font-size', 'font-weight', 'font-style'];
  originals.forEach((node, i) => {
    const style = getComputedStyle(node);
    properties.forEach(property => copies[i].style.setProperty(property, style.getPropertyValue(property)));
  });
  // Source geometry stays sampleable while its live SVG is fading or hidden.
  clone.style.opacity = '1'; clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', rect.width); clone.setAttribute('height', rect.height);
  clone.removeAttribute('x'); clone.removeAttribute('y');
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml' }));
  try {
    const image = new Image(); image.src = url; await image.decode();
    const canvas = raster(rect, scale); canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    return sampleMask(canvas, rect, stage, { ...options, scale, project });
  } finally { URL.revokeObjectURL(url); }
}

export function sampleText(element, stage, options = {}) {
  const scale = options.scale || 3, rect = element.getBoundingClientRect(), style = getComputedStyle(element);
  const canvas = raster(rect, scale), context = canvas.getContext('2d');
  context.scale(scale, scale);
  context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  context.fillStyle = '#fff'; context.textAlign = style.textAlign === 'center' ? 'center' : 'left';
  const metrics = context.measureText(element.textContent), height = parseFloat(style.lineHeight);
  const ascent = metrics.fontBoundingBoxAscent ?? metrics.actualBoundingBoxAscent;
  const descent = metrics.fontBoundingBoxDescent ?? metrics.actualBoundingBoxDescent;
  context.fillText(element.textContent, context.textAlign === 'center' ? rect.width / 2 : 0, (height - ascent - descent) / 2 + ascent);
  return sampleMask(canvas, rect, stage, { ...options, scale });
}

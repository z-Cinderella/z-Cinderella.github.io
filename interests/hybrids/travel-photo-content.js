import { travelPhotoSources } from './travel-photo-config.js';

const cache = new Map();
function loadPhoto(path) {
  if (!path) return Promise.resolve(null);
  let url;
  try { url = new URL(path, document.baseURI).href; } catch { return Promise.resolve(null); }
  if (!cache.has(url)) cache.set(url, new Promise(resolve => {
    const image = new Image();
    image.onload = () => resolve(image.naturalWidth && image.naturalHeight ? url : null);
    image.onerror = () => resolve(null);
    image.src = url;
  }));
  return cache.get(url);
}

// Content is independent of frame transforms, timing and the shared route.
export function createPhotoContent({ svg, group, index, changed = () => {} }) {
  const fallback = svg('g', { 'data-vector-fallback': index + 1 });
  fallback.append(svg('rect', { x: '-25', y: '-19', width: '50', height: '38', fill: 'var(--interest-background)' }));
  if (index === 0) {
    fallback.append(svg('circle', { cx: '13', cy: '-10', r: '4', fill: 'var(--interest-particles)', opacity: '.55' }),
      svg('path', { d: 'M-27 18L-12 -11L0 5L9 -5L27 18Z', fill: 'var(--interest-blue)', opacity: '.35' }),
      svg('path', { d: 'M-27 20L-12 0L1 13L12 4L27 20Z', fill: 'var(--interest-sage)', opacity: '.42' }),
      svg('path', { d: 'M-16 -4L-12 -11L-7 -3L-12 -5Z', fill: 'var(--interest-background)', opacity: '.8' }));
  } else if (index === 1) {
    fallback.append(svg('path', { d: 'M-27 2C-16 3 -14 -9 -4 -6C6 -8 11 1 27 -2V20H-27Z', fill: 'var(--interest-sage)', opacity: '.3' }),
      svg('rect', { x: '-27', y: '3', width: '54', height: '17', fill: 'var(--interest-blue)', opacity: '.12' }),
      svg('path', { d: 'M-23 7Q-8 5 8 7M-3 12Q10 10 23 12M-21 16H1', fill: 'none', stroke: 'var(--interest-blue)', 'stroke-width': '.65', opacity: '.6' }));
  } else {
    fallback.append(svg('path', { d: 'M-27 17Q-12 7 1 14T27 13V20H-27Z', fill: 'var(--interest-particles)', opacity: '.15' }),
      svg('path', { d: 'M-9 19C-5 7 -10 -5 -2 -17M-6 8L8 -2M-7 -1L-17 -9', fill: 'none', stroke: 'var(--interest-sage)', 'stroke-width': '.9', 'stroke-linecap': 'round' }),
      svg('path', { d: 'M-6 6C-1 -6 7 -6 11 -6C8 2 1 8 -6 6ZM-7 -1C-17 1 -21 -5 -21 -12C-12 -12 -7 -8 -7 -1ZM-3 -13C-7 -19 -2 -21 4 -22C7 -17 2 -12 -3 -13Z', fill: 'var(--interest-sage)', opacity: '.32' }));
  }
  group.append(fallback);
  let disposed = false, photo;
  loadPhoto(travelPhotoSources[index]).then(url => {
    if (disposed || !url) return;
    photo = svg('image', { x: '-25', y: '-19', width: '50', height: '38', href: url, preserveAspectRatio: 'xMidYMid slice', 'data-personal-photo': index + 1, 'aria-hidden': 'true' });
    photo.addEventListener('load', () => { if (!disposed) { fallback.style.display = 'none'; group.dataset.photoState = 'photo'; changed(true); } });
    photo.addEventListener('error', () => { if (!disposed) { photo.remove(); fallback.style.display = ''; group.dataset.photoState = 'fallback'; changed(false); } });
    group.append(photo);
  });
  group.dataset.photoState = 'fallback';
  return { original() { return !disposed && group.dataset.photoState === 'photo' ? photo.getAttribute('href') : null; }, destroy() { disposed = true; photo?.remove(); } };
}

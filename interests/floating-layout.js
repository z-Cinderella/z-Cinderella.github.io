// Resolve one coherent, normally-flowing group around its source's visual center.
// Width and alignment can adapt; individual lines never acquire their own positions.
export function resolveFloatingLayout({ anchor, bounds, preferredWidth, measure }) {
  const center = { x: anchor.x + anchor.width / 2, y: anchor.y + anchor.height / 2 };
  const maximum = Math.min(bounds.width, Math.max(preferredWidth, 360));
  const widths = [...new Set([preferredWidth, maximum, maximum * 0.85, maximum * 0.7])]
    .map(width => Math.min(bounds.width, Math.max(Math.min(200, bounds.width), width)));
  let best;
  for (const width of widths) for (const align of ['center', 'left', 'right']) {
    const geometry = measure(width, align), title = geometry.title;
    const x = Math.max(bounds.x, Math.min(bounds.x + bounds.width - width, center.x - title.x - title.width / 2));
    const preferredY = center.y - title.y - title.height / 2;
    const y = Math.max(bounds.y, Math.min(bounds.y + Math.max(0, bounds.height - geometry.height), preferredY));
    const distance = Math.hypot(x + title.x + title.width / 2 - center.x, y + title.y + title.height / 2 - center.y);
    const overflow = Math.max(0, geometry.height - bounds.height);
    const score = distance + Math.abs(width - preferredWidth) * 0.06 + (align === 'center' ? 0 : 3) + overflow * 10;
    if (!best || score < best.score) best = { x, y, width, align, height: geometry.height, distance, score };
  }
  return best;
}

/**
 * The map's tap under a screen point (overlay.js pushes them), or undefined. Marks, pills and
 * rings before an hour's label, a label before a dot on a path; among equals the one whose
 * middle is nearest the finger. The first in the list used to win, and on a phone a tap meant
 * for the moon's hour beside the sun's took the sun's (3 December 2026).
 */
export function tapAt(taps, x, y) {
  const rank = (t) => (t.kind !== 'path' ? 0 : t.label ? 1 : 2);
  let best;
  let bestKey = Infinity;
  for (const t of taps) {
    if (x < t.x || x > t.x + t.w || y < t.y || y > t.y + t.h) continue;
    const key = rank(t) * 1e6 + Math.hypot(x - (t.x + t.w / 2), y - (t.y + t.h / 2));
    if (key < bestKey) {
      best = t;
      bestKey = key;
    }
  }
  return best;
}

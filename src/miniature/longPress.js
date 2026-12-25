/**
 * Long-press recognition on the map (pure state machine, no DOM).
 *
 * A single primary pointer held still for HOLD_MS triggers `onHold({ x, y })`.
 * Moving further than MOVE_PX, putting down a second finger (pinch), lifting early (normal tap),
 * wheel scrolling or cancelling the pointer aborts the hold cleanly.
 */
export const MAP_HOLD_MS = 500;
export const MAP_MOVE_PX = 8;

export function createLongPress({
  onHold,
  holdMs = MAP_HOLD_MS,
  movePx = MAP_MOVE_PX,
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (id) => clearTimeout(id),
} = {}) {
  const pointers = new Map();
  let candidate = null;
  let timer = null;
  let fired = false;

  function abort() {
    if (timer !== null) {
      clearTimer(timer);
      timer = null;
    }
    candidate = null;
  }

  return {
    down({ pointerId = 1, x, y, button = 0, isPrimary = true, enabled = true }) {
      pointers.set(pointerId, { x, y });
      // Any multi-touch gesture (pinch / two-finger rotate) cancels the hold until all fingers lift.
      if (!enabled || pointers.size > 1 || button !== 0 || !isPrimary) {
        abort();
        fired = false;
        return;
      }
      abort();
      fired = false;
      const mine = { pointerId, x, y };
      candidate = mine;
      timer = setTimer(() => {
        timer = null;
        if (candidate !== mine || pointers.size !== 1) return;
        candidate = null;
        fired = true;
        onHold?.({ x: mine.x, y: mine.y, pointerId: mine.pointerId });
      }, holdMs);
    },

    move({ pointerId = 1, x, y }) {
      if (pointers.has(pointerId)) pointers.set(pointerId, { x, y });
      if (!candidate || candidate.pointerId !== pointerId) return;
      if (Math.hypot(x - candidate.x, y - candidate.y) > movePx) {
        abort();
      }
    },

    /** Returns true when this pointerup ended a completed long press (so normal tap handlers skip it). */
    up({ pointerId = 1 } = {}) {
      pointers.delete(pointerId);
      abort();
      const wasFired = fired;
      if (pointers.size === 0) fired = false;
      return wasFired;
    },

    cancel({ pointerId = 1 } = {}) {
      pointers.delete(pointerId);
      abort();
      if (pointers.size === 0) fired = false;
    },

    reset() {
      pointers.clear();
      abort();
      fired = false;
    },
  };
}

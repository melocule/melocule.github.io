// Pen, finger, mouse and trackpad. Turns raw events into: paint, look around, pan/zoom/twist, taps.
export const pen = { seen: false, curve: .75, down: false };
export function listen(el, h) {
  const pts = new Map(); let mode = null, main = null, g = null, tapT = 0, tapMax = 0, moved = 0, holdT = 0, start = null, lastPen = 0;
  const xy = e => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const sample = e => {
    const [x, y] = xy(e); let p = e.pressure, tilt = 0, az = 0;
    if (e.pointerType == 'pen') { p = Math.pow(Math.max(p, .001), pen.curve); if (e.altitudeAngle != null) { tilt = 1 - e.altitudeAngle / (Math.PI / 2); az = -(e.azimuthAngle || 0); } else if (e.tiltX || e.tiltY) { tilt = Math.min(1, Math.hypot(e.tiltX, e.tiltY) / 75); az = -Math.atan2(e.tiltY, e.tiltX); } tilt = Math.max(0, (tilt - .42) / .5); } else p = .5;
    return { x, y, p, tilt: Math.min(1, tilt), az, t: e.timeStamp || performance.now(), type: e.pointerType };
  };
  const two = () => { const a = [...pts.values()].slice(0, 2), dx = a[1].x - a[0].x, dy = a[1].y - a[0].y; return { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2, d: Math.hypot(dx, dy) || 1, a: Math.atan2(dy, dx) }; };
  const clearHold = () => { clearTimeout(holdT); holdT = 0; };
  const over = e => {
    const t = e.timeStamp - lastPen; return e.pointerType == 'touch' && (pen.down ? t < 4000 : t < 300 && lastPen > 0); // resting palm
  };
  el.addEventListener('pointerdown', e => {
    e.preventDefault(); if (!document.hasFocus()) window.focus(); el.focus({ preventScroll: true }); if (over(e)) return; const [x, y] = xy(e); h.any?.(e); // focus, so that shortcuts reach the page
    if (e.pointerType == 'pen') { pen.seen = true; pen.down = true; lastPen = e.timeStamp; for (const [id, p] of pts) if (p.type == 'touch') { pts.delete(id); } if (mode && mode != 'paint') { h.end?.(); mode = null; } }
    try { el.setPointerCapture(e.pointerId); } catch { }
    pts.set(e.pointerId, { x, y, type: e.pointerType });
    if (pts.size == 1) {
      main = e.pointerId; moved = 0; tapT = e.timeStamp; tapMax = 1; start = [x, y];
      const nav = e.button == 1 || e.button == 2 || h.space?.() || (e.pointerType == 'touch' && pen.seen);
      mode = h.down(sample(e), { nav, erase: (e.buttons & 32) > 0, type: e.pointerType, alt: e.altKey, shift: e.shiftKey, button: e.button });
      if (e.pointerType == 'touch' && mode == 'paint') holdT = setTimeout(() => { if (moved < 8 && pts.size == 1 && h.hold) { h.cancel(); mode = h.hold(x, y) || null; } }, 520);
    } else if (e.pointerType == 'touch') { // more fingers: stop painting unless a real stroke is under way
      clearHold(); tapMax = Math.max(tapMax, pts.size); if (mode == 'paint') { if (e.timeStamp - tapT < 260 || moved < 16) h.cancel(); else return; } else if (mode) h.end?.(); mode = 'pinch'; g = two(); h.pinchStart?.(g.x, g.y);
    }
  });
  el.addEventListener('pointermove', e => {
    if (e.pointerType == 'pen') { pen.seen = true; lastPen = e.timeStamp; }
    const p = pts.get(e.pointerId), [x, y] = xy(e); if (!p) { if (e.pointerType != 'touch') h.hover?.(x, y, e.pointerType, e.altKey); return; }
    e.preventDefault(); moved = Math.max(moved, Math.hypot(x - start[0], y - start[1])); const dx = x - p.x, dy = y - p.y; p.x = x; p.y = y; if (moved > 8) clearHold();
    if (mode == 'pinch' && pts.size >= 2) { const n = two(); h.pinch?.({ x: n.x, y: n.y, dx: n.x - g.x, dy: n.y - g.y, k: n.d / g.d, a: ((n.a - g.a + Math.PI * 3) % (Math.PI * 2)) - Math.PI }); g = n; return; }
    if (e.pointerId != main) return;
    if (mode == 'paint') { const l = e.getCoalescedEvents?.(), s = l && l.length ? l.map(sample) : [sample(e)]; h.move(s); h.hover?.(x, y, e.pointerType); }
    else if (mode) h.drag?.(mode, dx, dy, x, y);
  });
  const up = e => {
    if (e.pointerType == 'pen') { pen.down = false; lastPen = e.timeStamp; } const p = pts.get(e.pointerId); if (!p) return; pts.delete(e.pointerId); clearHold();
    if (mode == 'pinch') { if (pts.size == 0) { if (moved < 14 && e.timeStamp - tapT < 420) h.tap?.(tapMax, p.x, p.y); h.pinchEnd?.(); mode = null; } else if (pts.size == 1) g = null; return; }
    if (e.pointerId != main) return;
    if (e.type == 'pointercancel') { if (mode == 'paint') h.cancel(); else h.end?.(); } else if (mode == 'paint') h.up(sample(e)); else { if (moved < 7 && e.timeStamp - tapT < 420) h.tap?.(1, p.x, p.y, e); h.end?.(mode); } mode = null; main = null;
  };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  el.addEventListener('pointerleave', e => { if (!pts.size) h.hover?.(-1, -1); });
  el.addEventListener('wheel', e => { e.preventDefault(); const [x, y] = xy(e), u = e.deltaMode == 1 ? 18 : 1; if (e.ctrlKey || e.metaKey) h.zoom?.(Math.exp(-e.deltaY * u * .009), x, y); else if (Math.abs(e.deltaY) >= 90 && !e.deltaX && Number.isInteger(e.deltaY) || e.deltaMode == 1) h.zoom?.(Math.exp(-e.deltaY * u * .0016), x, y); else h.scroll?.(-e.deltaX * u, -e.deltaY * u, x, y); }, { passive: false });
  for (const t of ['touchstart', 'touchmove', 'touchend', 'gesturestart', 'gesturechange', 'contextmenu', 'dblclick', 'selectstart']) el.addEventListener(t, e => e.preventDefault(), { passive: false });
}

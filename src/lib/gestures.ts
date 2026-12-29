export function gestures(
  el: HTMLElement,
  move: (dx: number, dy: number) => void,
  scale: (f: number, x: number, y: number) => void,
  click?: (target: Element | null) => void,
) {
  const points = new Map<number, [number, number]>();
  let last: number[],
    drag = false;
  function position() {
    const [a, b] = points.values();
    return b ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(a[0] - b[0], a[1] - b[1])] : [...a, 0];
  }
  const c = new AbortController(),
    opts = { signal: c.signal };
  el.addEventListener(
    "pointerdown",
    (e) => {
      if (e.button !== 0) return;
      drag = points.size > 0;
      points.set(e.pointerId, [e.clientX, e.clientY]);
      last = position();
      el.setPointerCapture(e.pointerId);
    },
    opts,
  );
  el.addEventListener(
    "pointermove",
    (e) => {
      if (!points.has(e.pointerId)) return;
      points.set(e.pointerId, [e.clientX, e.clientY]);
      const p = position(),
        dx = p[0] - last[0],
        dy = p[1] - last[1];
      if (!drag && Math.hypot(dx, dy) < 4 && !p[2]) return;
      drag = true;
      move(dx, dy);
      if (p[2] && last[2]) scale(p[2] / last[2], p[0], p[1]);
      last = p;
    },
    opts,
  );
  function release(e: PointerEvent) {
    if (!points.delete(e.pointerId)) return;
    if (e.type !== "pointerup") drag = true;
    if (points.size) last = position();
  }
  for (const name of ["pointerup", "pointercancel", "lostpointercapture"] as const) el.addEventListener(name, release, opts);
  if (click)
    el.addEventListener(
      "click",
      (e) => {
        if (!drag && !points.size) click(document.elementFromPoint(e.clientX, e.clientY));
      },
      opts,
    );
  el.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      scale(Math.exp(-Math.sign(e.deltaY) * Math.min(0.28, Math.abs(e.deltaY) * 0.003)), e.clientX, e.clientY);
    },
    { ...opts, passive: false },
  );
  return () => c.abort();
}

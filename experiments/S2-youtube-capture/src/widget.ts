const key = "picknote-widget-position-v1";
type Position = { x: number; y: number };
export function floatingWidget(host: HTMLElement, shadow: ShadowRoot) {
  const brand = shadow.querySelector<HTMLButtonElement>(".brand")!,
    handle = shadow.querySelector<HTMLButtonElement>(".handle")!,
    controls = shadow.querySelector<HTMLElement>(".controls")!,
    panel = shadow.querySelector<HTMLElement>(".panel")!;
  let position: Position = { x: 0.03, y: 0.05 },
    drag:
      | {
          id: number;
          x: number;
          y: number;
          left: number;
          top: number;
          moved: boolean;
        }
      | undefined,
    suppressUntil = 0;
  try {
    const raw = localStorage.getItem(key);
    const saved = raw && raw.length <= 128 ? JSON.parse(raw) : null;
    if (
      saved &&
      [saved.x, saved.y].every(
        (n) => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 1,
      )
    )
      position = { x: saved.x, y: saved.y };
  } catch {
    /* Storage may be disabled; the widget still works. */
  }
  function bounds() {
    const viewport = window.visualViewport;
    return {
      left: viewport?.offsetLeft ?? 0,
      top: viewport?.offsetTop ?? 0,
      width: viewport?.width ?? innerWidth,
      height: viewport?.height ?? innerHeight,
    };
  }
  function place() {
    if (host.style.display === "none") return;
    const b = bounds();
    if (!b || !b.width || !b.height) return;
    // CSS zoom affects fixed-position coordinates too; DOMRects are viewport pixels.
    // offsetWidth rounds to whole pixels, which pushes edge placements outside
    // the viewport when used to infer zoom on a fractional-width widget.
    const cssWidth = parseFloat(getComputedStyle(host).width);
    const scale =
      (cssWidth > 0 ? host.getBoundingClientRect().width / cssWidth : 1) || 1;
    host.style.maxWidth = b.width / scale + "px";
    host.style.maxHeight = b.height / scale + "px";
    const size = host.getBoundingClientRect();
    host.style.left =
      (b.left + position.x * Math.max(0, b.width - size.width)) / scale + "px";
    host.style.top =
      (b.top + position.y * Math.max(0, b.height - size.height)) / scale + "px";
  }
  function remember() {
    try {
      localStorage.setItem(key, JSON.stringify(position));
    } catch {
      /* optional */
    }
  }
  brand.onclick = () => {
    controls.hidden = !controls.hidden;
    brand.setAttribute("aria-expanded", String(!controls.hidden));
    if (controls.hidden) {
      panel.hidden = true;
      shadow.querySelector<HTMLDetailsElement>(".feedback")!.open = false;
    }
    shadow.querySelector(".expand-indicator")!.textContent = controls.hidden
      ? "▸"
      : "▾";
    place();
  };
  const abort = new AbortController(),
    options = { signal: abort.signal };
  handle.addEventListener(
    "pointerdown",
    (e) => {
      if (e.button !== 0 || drag) return;
      e.preventDefault();
      const r = host.getBoundingClientRect();
      drag = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        left: r.left,
        top: r.top,
        moved: false,
      };
      handle.setPointerCapture(e.pointerId);
    },
    options,
  );
  handle.addEventListener(
    "pointermove",
    (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      e.preventDefault();
      const dx = e.clientX - drag.x,
        dy = e.clientY - drag.y;
      if (Math.hypot(dx, dy) < 5 && !drag.moved) return;
      drag.moved = true;
      const b = bounds(),
        r = host.getBoundingClientRect();
      if (!b) return;
      position = {
        x: Math.max(
          0,
          Math.min(
            1,
            (drag.left + dx - b.left) / Math.max(1, b.width - r.width),
          ),
        ),
        y: Math.max(
          0,
          Math.min(
            1,
            (drag.top + dy - b.top) / Math.max(1, b.height - r.height),
          ),
        ),
      };
      place();
    },
    options,
  );
  function finish(e: PointerEvent) {
    if (!drag || e.pointerId !== drag.id) return;
    if (drag.moved) {
      suppressUntil = performance.now() + 250;
      remember();
    }
    drag = undefined;
  }
  handle.addEventListener("pointerup", finish, options);
  handle.addEventListener("pointercancel", finish, options);
  handle.addEventListener("lostpointercapture", finish, options);
  host.addEventListener(
    "click",
    (e) => {
      if (drag?.moved || performance.now() < suppressUntil) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    { ...options, capture: true },
  );
  handle.addEventListener(
    "keydown",
    (e) => {
      const delta: Record<string, Position> = {
        ArrowLeft: { x: -0.03, y: 0 },
        ArrowRight: { x: 0.03, y: 0 },
        ArrowUp: { x: 0, y: -0.03 },
        ArrowDown: { x: 0, y: 0.03 },
      };
      const d = delta[e.key];
      if (!d) return;
      e.preventDefault();
      position = {
        x: Math.max(0, Math.min(1, position.x + d.x)),
        y: Math.max(0, Math.min(1, position.y + d.y)),
      };
      place();
      remember();
    },
    options,
  );
  const observer = new ResizeObserver(place);
  observer.observe(host);
  window.visualViewport?.addEventListener("resize", place, options);
  window.visualViewport?.addEventListener("scroll", place, options);
  return {
    sync: place,
    dispose() {
      abort.abort();
      observer.disconnect();
    },
  };
}

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  History,
  drawStroke,
  limits,
  pressure,
  smooth,
  toWorld,
  zoom,
  type Point,
  type Stroke,
  type View,
} from "@picknote/handwriting";
import { geometry, type Page } from "@picknote/notebook";
export function InkSurface({
  page,
  onSave,
  onBusy,
  onRendered,
  toolbar,
  flushRef,
}: {
  toolbar: HTMLElement | null;
  flushRef: { current: (() => Promise<void>) | undefined };
  page: Page;
  onRendered: (id: string) => void;
  onSave: (id: string, strokes: Stroke[]) => Promise<void>;
  onBusy: (busy: boolean) => void;
}) {
  const surface = useRef<HTMLDivElement>(null),
    canvas = useRef<HTMLCanvasElement>(null);
  const [tool, setTool] = useState("pen"),
    [color, setColor] = useState("#163d78"),
    [width, setWidth] = useState(4),
    [stylus, setStylus] = useState(true),
    [status, setStatus] = useState("Saved to IndexedDB");
  const controls = useRef({ tool, color, width, stylus });
  controls.current = { tool, color, width, stylus };
  const actions = useRef({ undo: () => {}, redo: () => {}, reset: () => {} }),
    save = useRef(onSave),
    busy = useRef(onBusy),
    rendered = useRef(onRendered);
  save.current = onSave;
  busy.current = onBusy;
  rendered.current = onRendered;
  useEffect(() => {
    const el = surface.current!,
      cv = canvas.current!,
      ctx = cv.getContext("2d")!,
      history = new History();
    history.strokes = structuredClone(page.strokes);
    const g = geometry(page.metadata),
      url = URL.createObjectURL(page.image),
      image = new Image();
    image.src = url;
    let firstPaint = true,
      alive = true,
      dirty = true,
      current: Stroke | undefined,
      pen: number | undefined,
      last: Point | undefined,
      lastPen = -Infinity,
      view: View = { x: 15, y: 15, scale: 0.65 },
      raf = 0;
    const touches = new Map<number, { x: number; y: number }>();
    image.onload = () => {
      dirty = true;
    };
    const observer = new ResizeObserver(() => {
      const r = el.getBoundingClientRect(),
        dpr = Math.min(devicePixelRatio || 1, 2);
      cv.width = Math.min(r.width, 2560) * dpr;
      cv.height = Math.min(r.height, 1600) * dpr;
      dirty = true;
    });
    observer.observe(el);
    let revision = 0,
      savedRevision = 0,
      saving = false,
      saveError = false,
      pendingSave: Promise<void> | undefined,
      saveTimer: ReturnType<typeof setTimeout> | undefined;
    async function flush() {
      if (saving || savedRevision === revision || saveError) return;
      saving = true;
      const target = revision;
      if (alive) setStatus("Saving…");
      try {
        pendingSave = save.current(page.id, history.strokes);
        await pendingSave;
        savedRevision = target;
        if (alive)
          setStatus(
            savedRevision === revision ? "Saved to IndexedDB" : "Saving…",
          );
      } catch (e) {
        saveError = true;
        if (alive) setStatus("Save failed: " + String(e));
      } finally {
        saving = false;
        if (!saveError && savedRevision !== revision) void flush();
      }
    }
    const flushForExport = async (): Promise<void> => {
      clearTimeout(saveTimer);
      // A fresh Export click may retry a failed background save after storage is fixed.
      await pendingSave?.catch(() => {});
      saveError = false;
      await flush();
      if (saveError)
        throw Error(
          "Notes could not be saved. Free storage or resolve the save error and retry export.",
        );
      if (savedRevision !== revision) await flushForExport();
    };
    flushRef.current = flushForExport;
    function changed() {
      dirty = true;
      revision++;
      saveError = false;
      if (alive) setStatus("Unsaved changes");
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => void flush(), 180);
    }
    function end(cancel = false) {
      if (current && !cancel) {
        try {
          history.add(current);
          changed();
        } catch (e) {
          setStatus(String(e));
        }
      }
      history.endGroup();
      current = undefined;
      pen = undefined;
      last = undefined;
      lastPen = performance.now();
      dirty = true;
      busy.current(false);
      void flush();
    }
    function edit(fn: () => void) {
      if (pen !== undefined) return;
      fn();
      changed();
    }
    actions.current = {
      undo: () => edit(() => history.undo()),
      redo: () => edit(() => history.redo()),
      reset: () => {
        if (pen === undefined) {
          view = { x: 15, y: 15, scale: 0.65 };
          dirty = true;
        }
      },
    };
    const local = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    function sample(e: PointerEvent, final = false) {
      const p = local(e),
        w = toWorld(p.x, p.y, view);
      w.p = pressure(e.pressure, e.pointerType);
      if (final && current?.points.length) w.p = current.points.at(-1)!.p;
      // Keep ink inside the same fixed page area exported to PDF.
      w.x = Math.max(0, Math.min(g.width, w.x));
      w.y = Math.max(0, Math.min(g.height, w.y));
      if (current) {
        if (current.points.length >= limits.perStroke) {
          end();
          setStatus("Stroke limit reached; lift pen");
          return;
        }
        const a = current.points.at(-1);
        current.points.push(a ? smooth(a, w) : w);
      }
      if (last) {
        history.erase(last, w, 12 / view.scale);
        last = w;
        changed();
      }
      dirty = true;
    }
    function down(e: PointerEvent) {
      if (e.pointerType === "touch") {
        if (
          pen !== undefined ||
          performance.now() - lastPen < 350 ||
          touches.size >= 2
        )
          return;
        touches.set(e.pointerId, local(e));
        el.setPointerCapture(e.pointerId);
        return;
      }
      if (
        (controls.current.stylus && e.pointerType !== "pen") ||
        pen !== undefined ||
        (e.button !== 0 && e.button !== 5)
      )
        return;
      e.preventDefault();
      touches.clear();
      pen = e.pointerId;
      el.setPointerCapture(pen);
      busy.current(true);
      if (controls.current.tool === "eraser" || e.button === 5) {
        history.beginGroup();
        const p = local(e);
        last = toWorld(p.x, p.y, view);
      } else
        current = {
          color: controls.current.color,
          width: controls.current.width,
          points: [],
        };
      sample(e);
    }
    function move(e: PointerEvent) {
      if (touches.has(e.pointerId)) {
        if (pen !== undefined || performance.now() - lastPen < 350) {
          touches.delete(e.pointerId);
          return;
        }
        const before = [...touches.values()],
          old = touches.get(e.pointerId)!;
        touches.set(e.pointerId, local(e));
        const after = [...touches.values()];
        if (before.length === 2) {
          const midpoint = (a: typeof before) => ({
              x: (a[0].x + a[1].x) / 2,
              y: (a[0].y + a[1].y) / 2,
            }),
            distance = (a: typeof before) =>
              Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y),
            a = midpoint(before),
            b = midpoint(after);
          view = zoom(
            view,
            a.x,
            a.y,
            distance(after) / Math.max(1, distance(before)),
          );
          view.x += b.x - a.x;
          view.y += b.y - a.y;
        } else {
          const p = local(e);
          view.x += p.x - old.x;
          view.y += p.y - old.y;
        }
        dirty = true;
        return;
      }
      if (e.pointerId !== pen) return;
      e.preventDefault();
      const coalesced = e.getCoalescedEvents?.() ?? [];
      for (const p of coalesced.length ? coalesced : [e]) sample(p);
    }
    function up(e: PointerEvent) {
      touches.delete(e.pointerId);
      if (e.pointerId === pen) {
        sample(e, true);
        end();
      }
    }
    function cancel(e: PointerEvent) {
      touches.delete(e.pointerId);
      if (e.pointerId === pen) end(true);
    }
    function wheel(e: WheelEvent) {
      e.preventDefault();
      if (pen !== undefined) return;
      const r = el.getBoundingClientRect();
      view = zoom(
        view,
        e.clientX - r.left,
        e.clientY - r.top,
        Math.exp(-e.deltaY * 0.002),
      );
      dirty = true;
    }
    function blur() {
      touches.clear();
      if (pen !== undefined) end(true);
    }
    function frame() {
      if (dirty) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, cv.width, cv.height);
        const dpr = Math.min(devicePixelRatio || 1, 2);
        ctx.setTransform(
          dpr * view.scale,
          0,
          0,
          dpr * view.scale,
          dpr * view.x,
          dpr * view.y,
        );
        ctx.fillStyle = "white";
        ctx.fillRect(0, 0, g.width, g.height);
        if (image.complete && image.naturalWidth) {
          ctx.drawImage(image, 0, 0, g.width, g.imageHeight);
          if (firstPaint) {
            firstPaint = false;
            requestAnimationFrame(() => {
              if (alive) rendered.current(page.id);
            });
          }
        }
        ctx.strokeStyle = "#e1e6ed";
        ctx.lineWidth = 1;
        for (let y = g.imageHeight + 50; y < g.height; y += 40) {
          ctx.beginPath();
          ctx.moveTo(30, y);
          ctx.lineTo(970, y);
          ctx.stroke();
        }
        for (const s of history.strokes) drawStroke(ctx, s);
        if (current) drawStroke(ctx, current);
        dirty = false;
      }
      raf = requestAnimationFrame(frame);
    }
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", cancel);
    el.addEventListener("lostpointercapture", cancel);
    el.addEventListener("wheel", wheel, { passive: false });
    window.addEventListener("blur", blur);
    raf = requestAnimationFrame(frame);
    return () => {
      alive = false;
      if (flushRef.current === flushForExport) flushRef.current = undefined;
      clearTimeout(saveTimer);
      void flush();
      busy.current(false);
      cancelAnimationFrame(raf);
      observer.disconnect();
      URL.revokeObjectURL(url);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", cancel);
      el.removeEventListener("lostpointercapture", cancel);
      el.removeEventListener("wheel", wheel);
      window.removeEventListener("blur", blur);
    };
  }, [page.id]);
  const tools = (
    <div className="ink-controls">
      <nav aria-label="Pen toolbar">
        <button onClick={() => setTool("pen")} aria-pressed={tool === "pen"}>
          Pen
        </button>
        <button
          onClick={() => setTool("eraser")}
          aria-pressed={tool === "eraser"}
        >
          Eraser
        </button>
        <label>
          Thickness{" "}
          <input
            aria-label="Thickness"
            type="range"
            min="1"
            max="30"
            value={width}
            onChange={(e) => setWidth(+e.target.value)}
          />
        </label>
        <label>
          Color{" "}
          <input
            aria-label="Color"
            type="color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
          />
        </label>
        <label>
          <input
            type="checkbox"
            checked={stylus}
            onChange={(e) => setStylus(e.target.checked)}
          />
          Stylus only
        </label>
        <button onClick={() => actions.current.undo()}>Undo</button>
        <button onClick={() => actions.current.redo()}>Redo</button>
        <button onClick={() => actions.current.reset()}>Reset view</button>
      </nav>
      <p data-testid="ink-status" aria-live="polite">
        {status}
      </p>
    </div>
  );
  return (
    <section className="ink-editor">
      {toolbar ? createPortal(tools, toolbar) : tools}
      <div
        ref={surface}
        className="surface"
        data-testid="surface"
        aria-label="Lecture image and blank note area"
      >
        <canvas ref={canvas} />
      </div>
    </section>
  );
}

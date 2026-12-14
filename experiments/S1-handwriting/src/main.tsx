import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  History,
  drawStroke,
  drawSegment,
  limits,
  pressure,
  smooth,
  toWorld,
  zoom,
  type Point,
  type Stroke,
  type View,
} from "@picknote/handwriting";
import { openNotebook, load, save } from "@picknote/handwriting/storage";
import "./style.css";
const feature = {
  pointerEvents: "PointerEvent" in window,
  coalesced:
    "PointerEvent" in window &&
    typeof PointerEvent.prototype.getCoalescedEvents === "function",
  tiltFields: "PointerEvent" in window && "tiltX" in PointerEvent.prototype,
  indexedDB: "indexedDB" in window,
  serviceWorker: "serviceWorker" in navigator,
};
function App() {
  const surface = useRef<HTMLDivElement>(null),
    base = useRef<HTMLCanvasElement>(null),
    ink = useRef<HTMLCanvasElement>(null);
  const [tool, setTool] = useState("pen"),
    [color, setColor] = useState("#163d78"),
    [width, setWidth] = useState(4),
    [stylus, setStylus] = useState(true);
  const [status, setStatus] = useState("Loading IndexedDB…"),
    [ready, setReady] = useState(false),
    [stats, setStats] = useState<Record<string, unknown>>({});
  const [offline, setOffline] = useState(
    "Offline editing available after load; offline reload requires built preview.",
  );
  const control = useRef({ tool, color, width, stylus });
  control.current = { tool, color, width, stylus };
  const actions = useRef({
    undo: () => {},
    redo: () => {},
    clear: () => {},
    reset: () => {},
  });
  useEffect(() => {
    const el = surface.current!,
      committed = base.current!,
      active = ink.current!;
    const history = new History();
    let view: View = { x: 20, y: 20, scale: 0.7 },
      db: IDBDatabase | undefined,
      alive = true,
      editable = false;
    let current: Stroke | undefined,
      penId: number | undefined,
      eraseLast: Point | undefined,
      rendered = 0;
    let dirty = true,
      lastPen = -Infinity,
      lastEvent = 0,
      eventCount = 0,
      frames = 0,
      tick = performance.now(),
      latency = 0,
      drawMs = 0,
      replayMs = 0,
      commitMs = 0;
    let pointerType = "none",
      rawPressure = 0,
      tilt = "unavailable",
      lastPointCount = 0;
    let saveTimer: ReturnType<typeof setTimeout> | undefined,
      revision = 0,
      saving = false,
      savedRevision = 0,
      saveError = false;
    const touches = new Map<number, { x: number; y: number }>();
    const lecture = new Image();
    lecture.src = "/lecture.svg";
    lecture.onload = () => {
      dirty = true;
    };
    const context = (canvas: HTMLCanvasElement) => canvas.getContext("2d")!;
    function setup(ctx: CanvasRenderingContext2D) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      ctx.setTransform(
        dpr * view.scale,
        0,
        0,
        dpr * view.scale,
        dpr * view.x,
        dpr * view.y,
      );
    }
    function clear(canvas: HTMLCanvasElement) {
      const ctx = context(canvas);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      setup(ctx);
    }
    function resize() {
      const r = el.getBoundingClientRect(),
        dpr = Math.min(window.devicePixelRatio || 1, 2);
      for (const canvas of [committed, active]) {
        canvas.width = Math.round(Math.min(r.width, 2560) * dpr);
        canvas.height = Math.round(Math.min(r.height, 1600) * dpr);
      }
      dirty = true;
      rendered = 0;
    }
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    async function flush() {
      if (!db || saving || savedRevision === revision || saveError || !alive)
        return;
      saving = true;
      const target = revision;
      setStatus("Saving…");
      try {
        await save(db, { version: 1, strokes: history.strokes });
        savedRevision = target;
        if (alive)
          setStatus(
            savedRevision === revision ? "Saved to IndexedDB" : "Saving…",
          );
      } catch (e) {
        saveError = true;
        if (alive)
          setStatus(`Save failed; in-memory edits remain: ${String(e)}`);
      } finally {
        saving = false;
        if (alive && !saveError && savedRevision !== revision) void flush();
      }
    }
    function changed(redraw = true) {
      revision++;
      saveError = false;
      setStatus("Unsaved changes");
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => void flush(), 180);
      dirty = dirty || redraw;
    }
    function end(cancel = false) {
      if (current && !cancel) {
        try {
          history.add(current);
          lastPointCount = current.points.length;
          if (!dirty) {
            const began = performance.now();
            setup(context(committed));
            drawStroke(context(committed), current);
            commitMs = performance.now() - began;
          }
          changed(false);
        } catch (e) {
          setStatus(String(e));
        }
      }
      history.endGroup();
      current = undefined;
      penId = undefined;
      eraseLast = undefined;
      rendered = 0;
      clear(active);
      lastPen = performance.now();
    }
    function edit(action: () => void) {
      if (!editable) return;
      end(true);
      action();
      changed();
    }
    actions.current = {
      undo: () => edit(() => history.undo()),
      redo: () => edit(() => history.redo()),
      clear: () => edit(() => history.clear()),
      reset: () => {
        if (penId !== undefined) return;
        view = { x: 20, y: 20, scale: 0.7 };
        dirty = true;
      },
    };
    openNotebook()
      .then(async (database) => {
        db = database;
        const n = await load(database);
        if (!alive) {
          database.close();
          return;
        }
        history.strokes = n.strokes;
        editable = true;
        setReady(true);
        setStatus("Saved to IndexedDB");
        dirty = true;
      })
      .catch((e) => {
        db?.close();
        if (alive) {
          setStatus(
            `Storage unavailable or invalid; reload after resolving: ${String(e)}`,
          );
        }
      });
    const local = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    function sample(e: PointerEvent, final = false) {
      const c = local(e),
        w = toWorld(c.x, c.y, view);
      w.p = pressure(e.pressure, e.pointerType);
      if (final && current?.points.length) w.p = current.points.at(-1)!.p;
      if (current && current.points.length < limits.perStroke) {
        const previous = current.points.at(-1);
        current.points.push(previous ? smooth(previous, w) : w);
      } else if (current) {
        end();
        setStatus("Stroke limit reached; lift pen to continue");
      }
      if (eraseLast) {
        history.erase(eraseLast, w, 12 / view.scale);
        eraseLast = w;
        changed();
      }
      pointerType = e.pointerType;
      rawPressure = e.pressure;
      tilt = feature.tiltFields
        ? `${e.tiltX}°, ${e.tiltY}° (zero may mean unsupported)`
        : "unavailable";
      eventCount++;
      lastEvent =
        e.timeStamp > 0 && e.timeStamp <= performance.now()
          ? e.timeStamp
          : performance.now();
    }
    function down(e: PointerEvent) {
      if (!editable) return;
      if (e.pointerType === "touch") {
        if (
          penId !== undefined ||
          performance.now() - lastPen < 350 ||
          touches.size >= 2
        )
          return;
        touches.set(e.pointerId, local(e));
        el.setPointerCapture(e.pointerId);
        return;
      }
      if (control.current.stylus && e.pointerType !== "pen") return;
      if (penId !== undefined || (e.button !== 0 && e.button !== 5)) return;
      e.preventDefault();
      touches.clear();
      penId = e.pointerId;
      el.setPointerCapture(e.pointerId);
      if (control.current.tool === "eraser" || e.button === 5) {
        history.beginGroup();
        eraseLast = toWorld(local(e).x, local(e).y, view);
      } else {
        current = {
          color: control.current.color,
          width: control.current.width,
          points: [],
        };
        rendered = 0;
      }
      sample(e);
    }
    function move(e: PointerEvent) {
      if (touches.has(e.pointerId)) {
        if (penId !== undefined || performance.now() - lastPen < 350) {
          touches.delete(e.pointerId);
          return;
        }
        const before = [...touches.values()],
          old = touches.get(e.pointerId)!;
        touches.set(e.pointerId, local(e));
        const after = [...touches.values()];
        if (before.length === 2) {
          const mid = (a: typeof before) => ({
            x: (a[0].x + a[1].x) / 2,
            y: (a[0].y + a[1].y) / 2,
          });
          const a = mid(before),
            b = mid(after),
            dist = (v: typeof before) =>
              Math.hypot(v[0].x - v[1].x, v[0].y - v[1].y);
          view = zoom(view, a.x, a.y, dist(after) / Math.max(1, dist(before)));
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
      if (e.pointerId !== penId) return;
      e.preventDefault();
      const events =
        typeof e.getCoalescedEvents === "function"
          ? e.getCoalescedEvents()
          : [];
      for (const p of events.length ? events : [e]) sample(p);
    }
    function up(e: PointerEvent) {
      touches.delete(e.pointerId);
      if (e.pointerId === penId) {
        sample(e, true);
        end();
      }
    }
    function cancel(e: PointerEvent) {
      touches.delete(e.pointerId);
      if (e.pointerId === penId) end(true);
    }
    function wheel(e: WheelEvent) {
      e.preventDefault();
      if (penId !== undefined) return;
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
      end(true);
      void flush();
    }
    function visibility() {
      if (document.hidden) blur();
    }
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", cancel);
    el.addEventListener("lostpointercapture", cancel);
    el.addEventListener("wheel", wheel, { passive: false });
    window.addEventListener("blur", blur);
    document.addEventListener("visibilitychange", visibility);
    let raf = 0;
    function frame(now: number) {
      frames++;
      const started = performance.now();
      let painted = false;
      if (dirty) {
        clear(committed);
        const ctx = context(committed);
        ctx.fillStyle = "white";
        ctx.fillRect(0, 0, 1000, 1800);
        if (lecture.complete && lecture.naturalWidth)
          ctx.drawImage(lecture, 0, 0, 1000, 560);
        ctx.strokeStyle = "#e1e6ed";
        ctx.lineWidth = 1;
        for (let y = 610; y < 1800; y += 40) {
          ctx.beginPath();
          ctx.moveTo(30, y);
          ctx.lineTo(970, y);
          ctx.stroke();
        }
        for (const s of history.strokes) drawStroke(ctx, s);
        replayMs = performance.now() - started;
        clear(active);
        rendered = 0;
        dirty = false;
        painted = true;
      }
      if (current) {
        setup(context(active));
        for (let i = rendered; i < current.points.length; i++)
          drawSegment(
            context(active),
            current.points[Math.max(0, i - 1)],
            current.points[i],
            current,
          );
        if (rendered < current.points.length) {
          latency = performance.now() - lastEvent;
          painted = true;
        }
        rendered = current.points.length;
      }
      if (painted) drawMs = performance.now() - started;
      if (now - tick >= 500) {
        setStats({
          pointerType,
          pressure: rawPressure,
          tilt,
          eventHz: Math.round((eventCount * 1000) / (now - tick)),
          rafFPS: Math.round((frames * 1000) / (now - tick)),
          eventToRenderEstimateMs: +latency.toFixed(2),
          lastDrawMs: +drawMs.toFixed(2),
          lastFullReplayMs: +replayMs.toFixed(2),
          lastStrokeCommitMs: +commitMs.toFixed(2),
          strokePoints: current?.points.length ?? lastPointCount,
          totalStrokes: history.strokes.length,
          totalPoints: history.strokes.reduce((n, s) => n + s.points.length, 0),
          zoom: +view.scale.toFixed(2),
          features: feature,
        });
        tick = now;
        frames = 0;
        eventCount = 0;
      }
      raf = requestAnimationFrame(frame);
    }
    resize();
    raf = requestAnimationFrame(frame);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      clearTimeout(saveTimer);
      observer.disconnect();
      db?.close();
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", cancel);
      el.removeEventListener("lostpointercapture", cancel);
      el.removeEventListener("wheel", wheel);
      window.removeEventListener("blur", blur);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, []);
  useEffect(() => {
    if (import.meta.env.MODE === "production" && feature.serviceWorker) {
      navigator.serviceWorker
        .register("/sw.js")
        .then(() => navigator.serviceWorker.ready)
        .then(() =>
          setOffline("Offline app cached; wait for Saved before refresh."),
        )
        .catch((e) => setOffline(`Offline reload unavailable: ${String(e)}`));
    }
  }, []);
  return (
    <main>
      <header>
        <h1>PickNote · S1 handwriting feasibility</h1>
        <p>
          S Pen: write. One finger: pan. Two fingers: zoom. Wheel: zoom. Touch
          never writes.
        </p>
      </header>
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
          {width}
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
        <button disabled={!ready} onClick={() => actions.current.undo()}>
          Undo
        </button>
        <button disabled={!ready} onClick={() => actions.current.redo()}>
          Redo
        </button>
        <button disabled={!ready} onClick={() => actions.current.clear()}>
          Clear canvas
        </button>
        <button onClick={() => actions.current.reset()}>Reset view</button>
      </nav>
      <p role="status" data-testid="persistence">
        {status}
      </p>
      <p>{offline}</p>
      <div className="layout">
        <div
          ref={surface}
          className="surface"
          data-testid="surface"
          aria-label="Writable lecture and blank note area"
        >
          <canvas ref={base} />
          <canvas ref={ink} />
          {!ready && (
            <span className="loading">
              Notebook loading or storage unavailable
            </span>
          )}
        </div>
        <aside>
          <h2>Diagnostics</h2>
          <p>
            Event-to-render is a software estimate to Canvas submission. It
            excludes display scanout and physical pen latency. RAF FPS counts
            callbacks, not display frames.
          </p>
          <pre data-testid="diagnostics">{JSON.stringify(stats, null, 2)}</pre>
          <p>
            Eraser removes entire strokes. Undo retains 30 operations. Max 2,000
            strokes / 250,000 points; 4,096 points per stroke. No multi-tab
            editing: use one tab.
          </p>
        </aside>
      </div>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  History,
  limits,
  pressure,
  InkInput,
  toWorld,
  zoom,
  type Point,
  type Stroke,
  type View,
} from "@picknote/handwriting";
import { InkRenderer, InkTimings } from "@picknote/handwriting/renderer";
import {
  geometry,
  defaultPlacement,
  moveImage,
  resizeImage,
  type ImagePlacement,
  type ImageCorner,
  type Page,
} from "@picknote/notebook";
export function InkSurface({
  page,
  disabled = false,
  onSave,
  onPlace,
  onBusy,
  onRendered,
  toolbar,
  flushRef,
}: {
  disabled?: boolean;
  toolbar: HTMLElement | null;
  flushRef: { current: (() => Promise<void>) | undefined };
  page: Page;
  onRendered: (id: string) => void;
  onSave: (id: string, strokes: Stroke[]) => Promise<void>;
  onPlace: (id: string, placement: ImagePlacement) => Promise<void>;
  onBusy: (busy: boolean) => void;
}) {
  const surface = useRef<HTMLDivElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    committed = useRef<HTMLCanvasElement>(null),
    activeInk = useRef<HTMLCanvasElement>(null),
    timingOutput = useRef<HTMLPreElement>(null),
    selection = useRef<HTMLDivElement>(null);
  const [timings] = useState(() => new InkTimings());
  const [imageSaving, setImageSaving] = useState(false);
  const [tool, setTool] = useState("pen"),
    [color, setColor] = useState("#163d78"),
    [width, setWidth] = useState(4),
    [stylus, setStylus] = useState(true),
    [status, setStatus] = useState("Saved to IndexedDB");
  const controls = useRef({ tool, color, width, stylus, disabled });
  controls.current = { tool, color, width, stylus, disabled };
  const actions = useRef({
      undo: () => {},
      redo: () => {},
      reset: () => {},
      repaint: () => {},
      placement: (_value: ImagePlacement) => {},
      background: (_value: "ruled" | "blank") => {},
    }),
    save = useRef(onSave),
    place = useRef(onPlace),
    busy = useRef(onBusy),
    rendered = useRef(onRendered);
  save.current = onSave;
  place.current = onPlace;
  busy.current = onBusy;
  rendered.current = onRendered;
  useEffect(() => {
    const el = surface.current!,
      cv = canvas.current!,
      history = new History();
    history.strokes = structuredClone(page.strokes);
    const g = geometry(page.metadata),
      url = URL.createObjectURL(page.image),
      image = new Image(),
      painter = new InkRenderer(
        [cv, committed.current!, activeInk.current!],
        image,
        g,
        timings,
      );
    image.src = url;
    painter.setBackground(page.background ?? "ruled");
    let placement = page.imagePlacement ?? defaultPlacement(page.metadata);
    painter.setImagePlacement(placement);
    let imageDrag:
      | {
          id: number;
          x: number;
          y: number;
          original: ImagePlacement;
          corner?: ImageCorner;
        }
      | undefined;
    let placementSaving = false;
    let firstPaint = true,
      alive = true,
      dirty = true,
      current: Stroke | undefined,
      pen: number | undefined,
      last: Point | undefined,
      lastPen = -Infinity,
      view: View = { x: 15, y: 15, scale: 0.65 },
      raf = 0,
      pendingInput: number | undefined,
      previousFrame: number | undefined;
    function requestPaint(input = false) {
      dirty = true;
      if (input && pendingInput === undefined) pendingInput = performance.now();
      if (!raf) raf = requestAnimationFrame(frame);
    }
    let input = new InkInput();
    const touches = new Map<number, { x: number; y: number }>();
    image.onload = () => {
      painter.invalidate(true);
      requestPaint();
    };
    let layoutWidth = 0,
      layoutHeight = 0;
    const observer = new ResizeObserver(([entry]) => {
      layoutWidth = entry.contentRect.width;
      layoutHeight = entry.contentRect.height;
      painter.resize(layoutWidth, layoutHeight, devicePixelRatio || 1);
      requestPaint();
    });
    observer.observe(el);
    let revision = 0,
      savedRevision = 0,
      saving = false,
      saveError = false,
      pendingSave: Promise<void> | undefined,
      saveTimer: ReturnType<typeof setTimeout> | undefined;
    async function flush() {
      if (
        saving ||
        savedRevision === revision ||
        saveError ||
        pen !== undefined
      )
        return;
      saving = true;
      const target = revision,
        began = performance.now();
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
        timings.add("saveCompletionMs", performance.now() - began);
        if (pen !== undefined) timings.count("saveCompletedDuringStroke");
        saving = false;
        if (!saveError && savedRevision !== revision) void flush();
      }
    }
    const flushForExport = async (): Promise<void> => {
      if (pen !== undefined || imageDrag || placementSaving)
        throw Error("Finish editing before exporting");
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
    function changed(replay = true) {
      if (replay) painter.invalidate();
      requestPaint();
      revision++;
      saveError = false;
      if (alive) setStatus("Unsaved changes");
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => void flush(), 650);
    }
    function end(cancel = false) {
      if (current && !cancel) {
        try {
          history.add(current);
          painter.commit(view, history.strokes, current);
          changed(false);
        } catch (e) {
          setStatus(String(e));
        }
      }
      if (cancel) painter.cancel();
      history.endGroup();
      timings.count("acceptedSamples", input.stats.accepted);
      timings.count("duplicateSamples", input.stats.duplicates);
      timings.count("outOfOrderSamples", input.stats.outOfOrder);
      timings.count("invalidSamples", input.stats.invalid);
      timings.add("filterLagPx", input.stats.maxLagPx);
      timings.add("sampleGapMs", input.stats.maxGapMs);
      current = undefined;
      pen = undefined;
      last = undefined;
      lastPen = performance.now();
      requestPaint();
      busy.current(false);
      if (savedRevision !== revision) {
        clearTimeout(saveTimer);
        saveTimer = setTimeout(() => void flush(), 650);
      }
    }
    function edit(fn: () => void) {
      if (pen !== undefined) return;
      fn();
      changed();
    }
    actions.current = {
      repaint: () => requestPaint(),
      placement: (value) => {
        if (!imageDrag) {
          placement = value;
          painter.setImagePlacement(value);
          requestPaint();
        }
      },
      background: (value) => {
        painter.setBackground(value);
        requestPaint();
      },
      undo: () => edit(() => history.undo()),
      redo: () => edit(() => history.redo()),
      reset: () => {
        if (pen === undefined) {
          view = { x: 15, y: 15, scale: 0.65 };
          painter.invalidate(true);
          requestPaint();
        }
      },
    };
    const local = (e: PointerEvent, r = el.getBoundingClientRect()) => {
      return {
        x:
          ((e.clientX - r.left) * (layoutWidth || r.width)) /
          Math.max(1, r.width),
        y:
          ((e.clientY - r.top) * (layoutHeight || r.height)) /
          Math.max(1, r.height),
      };
    };
    function sample(e: PointerEvent, final = false, rect?: DOMRect) {
      const p = local(e, rect);
      const accepted = current
        ? input.push(
            {
              ...p,
              pressure: e.pressure,
              pointerType: e.pointerType,
              timeStamp: e.timeStamp,
            },
            final,
          )
        : { ...p, p: pressure(e.pressure, e.pointerType) };
      if (!accepted) return;
      const w = toWorld(accepted.x, accepted.y, view);
      w.p = accepted.p;
      // Keep ink inside the same fixed page area exported to PDF.
      w.x = Math.max(0, Math.min(g.width, w.x));
      w.y = Math.max(0, Math.min(g.height, w.y));
      if (current) {
        if (current.points.length >= limits.perStroke) {
          end();
          setStatus("Stroke limit reached; lift pen");
          return;
        }
        current.points.push(w);
      }
      if (last) {
        history.erase(last, w, 12 / view.scale);
        last = w;
        changed();
      }
      requestPaint(true);
    }
    function down(e: PointerEvent) {
      if (controls.current.disabled || placementSaving || imageDrag) return;
      if (
        controls.current.tool === "image" &&
        pen === undefined &&
        !imageDrag &&
        e.button === 0
      ) {
        const p = local(e),
          w = toWorld(p.x, p.y, view);
        const raw = (e.target as HTMLElement).closest<HTMLElement>(
          "[data-image-corner]",
        )?.dataset.imageCorner;
        const corner = (
          ["nw", "ne", "sw", "se"].includes(raw ?? "") ? raw : undefined
        ) as ImageCorner | undefined;
        if (
          corner ||
          (w.x >= placement.x &&
            w.x <= placement.x + placement.width &&
            w.y >= placement.y &&
            w.y <= placement.y + placement.height)
        ) {
          e.preventDefault();
          touches.clear();
          imageDrag = {
            id: e.pointerId,
            x: w.x,
            y: w.y,
            original: { ...placement },
            corner,
          };
          el.setPointerCapture(e.pointerId);
          busy.current(true);
          return;
        }
      }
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
      if (controls.current.tool === "image") return;
      if (
        (controls.current.stylus && e.pointerType !== "pen") ||
        pen !== undefined ||
        (e.button !== 0 && e.button !== 5)
      )
        return;
      e.preventDefault();
      touches.clear();
      pen = e.pointerId;
      clearTimeout(saveTimer);
      input = new InkInput();
      timings.count("strokes");
      el.setPointerCapture(pen);
      busy.current(true);
      if (controls.current.tool === "eraser" || e.button === 5) {
        history.beginGroup();
        const p = local(e);
        last = toWorld(p.x, p.y, view);
      } else
        current = {
          rendering: "continuous-v1",
          color: controls.current.color,
          width: controls.current.width,
          points: [],
        };
      sample(e);
    }
    function move(e: PointerEvent) {
      if (imageDrag?.id === e.pointerId) {
        e.preventDefault();
        const p = local(e),
          w = toWorld(p.x, p.y, view),
          d = imageDrag;
        placement = d.corner
          ? resizeImage(
              d.original,
              d.corner,
              w.x - d.x,
              w.y - d.y,
              page.metadata,
            )
          : moveImage(d.original, w.x - d.x, w.y - d.y, page.metadata);
        painter.setImagePlacement(placement);
        requestPaint();
        return;
      }
      if (imageDrag) return;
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
        painter.invalidate(true);
        requestPaint();
        return;
      }
      if (e.pointerId !== pen) return;
      e.preventDefault();
      const began = performance.now(),
        rect = el.getBoundingClientRect(),
        coalesced = e.getCoalescedEvents?.() ?? [];
      timings.add("eventAgeMs", Math.max(0, began - e.timeStamp));
      timings.add("coalescedBatchSize", coalesced.length);
      const samples = (coalesced.length ? [...coalesced.slice(-256), e] : [e])
        .filter((p) => p.pointerId === pen)
        .sort((a, b) => a.timeStamp - b.timeStamp);
      timings.count(
        "coalescedSamplesClipped",
        Math.max(0, coalesced.length - 256),
      );
      if (samples.length) {
        const oldest = Math.min(began, samples[0].timeStamp);
        timings.add("oldestCoalescedAgeMs", Math.max(0, began - oldest));
        pendingInput = Math.min(pendingInput ?? began, oldest);
      }
      for (const p of samples) sample(p, false, rect);
      timings.add("pointerBatchMs", performance.now() - began);
    }
    function up(e: PointerEvent) {
      if (imageDrag?.id === e.pointerId) {
        move(e);
        const original = imageDrag.original,
          target = { ...placement };
        imageDrag = undefined;
        placementSaving = true;
        setImageSaving(true);
        setStatus("Saving image…");
        void place
          .current(page.id, target)
          .then(
            () => {
              if (alive) setStatus("Saved to IndexedDB");
            },
            (error) => {
              placement = original;
              painter.setImagePlacement(original);
              requestPaint();
              if (alive)
                setStatus(
                  "Image save failed; position restored: " + String(error),
                );
            },
          )
          .finally(() => {
            placementSaving = false;
            if (alive) setImageSaving(false);
            busy.current(false);
          });
        return;
      }
      touches.delete(e.pointerId);
      if (e.pointerId === pen) {
        sample(e, true);
        end();
      }
    }
    function cancel(e: PointerEvent) {
      if (imageDrag?.id === e.pointerId) {
        placement = imageDrag.original;
        imageDrag = undefined;
        painter.setImagePlacement(placement);
        requestPaint();
        busy.current(false);
      }
      touches.delete(e.pointerId);
      if (e.pointerId === pen) end(true);
    }
    function wheel(e: WheelEvent) {
      e.preventDefault();
      if (pen !== undefined || imageDrag || placementSaving) return;
      const r = el.getBoundingClientRect();
      view = zoom(
        view,
        e.clientX - r.left,
        e.clientY - r.top,
        Math.exp(-e.deltaY * 0.002),
      );
      painter.invalidate(true);
      requestPaint();
    }
    function blur() {
      if (imageDrag) cancel({ pointerId: imageDrag.id } as PointerEvent);
      touches.clear();
      if (pen !== undefined) end(true);
    }
    function frame(timestamp: number) {
      raf = 0;
      if (!alive || !dirty) return;
      const began = performance.now();
      painter.paint(view, history.strokes, current);
      const box = selection.current!;
      box.hidden = controls.current.tool !== "image";
      box.style.left = view.x + placement.x * view.scale + "px";
      box.style.top = view.y + placement.y * view.scale + "px";
      box.style.width = placement.width * view.scale + "px";
      box.style.height = placement.height * view.scale + "px";
      dirty = false;
      const ended = performance.now();
      timings.add("frameProcessingMs", ended - began);
      if (pendingInput !== undefined)
        timings.add("eventToCanvasSubmissionMs", ended - pendingInput);
      pendingInput = undefined;
      if (pen !== undefined && previousFrame !== undefined)
        timings.add("activeFrameIntervalMs", timestamp - previousFrame);
      previousFrame = pen !== undefined ? timestamp : undefined;
      if (image.complete && image.naturalWidth && firstPaint) {
        firstPaint = false;
        requestAnimationFrame(() => {
          if (alive) rendered.current(page.id);
        });
      }
    }
    const timingTimer = setInterval(() => {
      if (pen === undefined && timings.enabled && timingOutput.current)
        timingOutput.current.textContent = JSON.stringify(
          {
            ...timings.snapshot(),
            view,
            dpr: devicePixelRatio,
            canvas: {
              width: cv.width,
              height: cv.height,
              cssWidth: layoutWidth,
              cssHeight: layoutHeight,
            },
          },
          null,
          2,
        );
    }, 1000);
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", cancel);
    el.addEventListener("lostpointercapture", cancel);
    el.addEventListener("wheel", wheel, { passive: false });
    window.addEventListener("blur", blur);
    requestPaint();
    return () => {
      alive = false;
      if (flushRef.current === flushForExport) flushRef.current = undefined;
      clearTimeout(saveTimer);
      void flush();
      busy.current(false);
      cancelAnimationFrame(raf);
      clearInterval(timingTimer);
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
  useEffect(() => {
    actions.current.background(page.background ?? "ruled");
  }, [page.background]);
  useEffect(() => {
    actions.current.repaint();
  }, [tool]);
  useEffect(() => {
    actions.current.placement(
      page.imagePlacement ?? defaultPlacement(page.metadata),
    );
  }, [page.imagePlacement]);
  const tools = (
    <div className="ink-controls">
      <nav aria-label="Pen toolbar">
        <button
          disabled={imageSaving}
          onClick={() => setTool("pen")}
          aria-pressed={tool === "pen"}
        >
          Pen
        </button>
        <button
          disabled={imageSaving}
          onClick={() => setTool("image")}
          aria-pressed={tool === "image"}
        >
          Select/Move image
        </button>
        <button
          disabled={imageSaving}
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
      {tool === "image" && (
        <p className="image-help">
          Drag the image or its corner handles. Ink stays fixed on the page.
        </p>
      )}
      <p data-testid="ink-status" aria-live="polite">
        {status}
      </p>
      <details
        className="ink-timings"
        onToggle={(e) => {
          timings.enabled = e.currentTarget.open;
        }}
      >
        <summary>Ink timings · software only</summary>
        <pre ref={timingOutput} data-testid="ink-timings">
          Open before writing; lift the pen to refresh input/frame diagnostics.
          Latest 240 samples per metric. Canvas submission is not physical
          pen-to-display latency.
        </pre>
      </details>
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
        <canvas ref={canvas} aria-hidden="true" />
        <canvas ref={committed} aria-hidden="true" />
        <canvas ref={activeInk} aria-hidden="true" />
        <div
          ref={selection}
          className="image-selection"
          hidden
          data-testid="image-selection"
        >
          {(["nw", "ne", "sw", "se"] as const).map((corner) => (
            <button
              key={corner}
              type="button"
              data-image-corner={corner}
              aria-label={"Resize image " + corner}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

import { expect, it, vi } from "vitest";
import { InkRenderer, InkTimings } from "./renderer";
import type { Stroke } from "./index";
function setup() {
  const contexts = Array.from({ length: 3 }, () => ({
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    fillRect: vi.fn(),
    drawImage: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
  }));
  const canvases = contexts.map((ctx) => ({
    width: 0,
    height: 0,
    getContext: () => ctx,
  })) as unknown as HTMLCanvasElement[];
  const timings = new InkTimings();
  const renderer = new InkRenderer(
    canvases,
    { complete: true, naturalWidth: 640 } as HTMLImageElement,
    { width: 1000, imageHeight: 562.5, height: 1562.5 },
    timings,
  );
  renderer.resize(1280, 800, 2);
  return { contexts, canvases, timings, renderer };
}
const view = { x: 15, y: 15, scale: 0.65 };
const stroke: Stroke = {
  color: "#aa3311",
  width: 6,
  points: [
    { x: 10, y: 10, p: 0.2 },
    { x: 20, y: 20, p: 0.8 },
  ],
};
it("paints only new active segments and composites a finished stroke without replaying committed ink", () => {
  const { renderer, contexts } = setup(),
    s = structuredClone(stroke);
  renderer.paint(view, [stroke], s);
  const committed = contexts[1].stroke.mock.calls.length,
    background = contexts[0].drawImage.mock.calls.length;
  expect(contexts[2].stroke).toHaveBeenCalledTimes(2);
  s.points.push({ x: 30, y: 30, p: 0.5 });
  renderer.paint(view, [stroke], s);
  expect(contexts[2].stroke).toHaveBeenCalledTimes(3);
  expect(contexts[1].stroke).toHaveBeenCalledTimes(committed);
  expect(contexts[0].drawImage).toHaveBeenCalledTimes(background);
  renderer.commit(view, [stroke, s], s);
  expect(contexts[1].stroke).toHaveBeenCalledTimes(committed);
  expect(contexts[1].drawImage).toHaveBeenCalledTimes(1);
  renderer.paint(view, [stroke, s]);
  expect(contexts[1].stroke).toHaveBeenCalledTimes(committed);
});
it("replays after view/history invalidation, clears canceled ink, and bounds all layer buffers", () => {
  const { renderer, contexts, canvases } = setup();
  renderer.paint(view, [stroke], stroke);
  renderer.cancel();
  expect(contexts[2].clearRect).toHaveBeenCalled();
  renderer.invalidate(true);
  renderer.paint({ ...view, scale: 2 }, []);
  expect(contexts[0].drawImage).toHaveBeenCalledTimes(2);
  renderer.resize(10000, 10000, 4);
  for (const cv of canvases)
    expect(cv.width * cv.height).toBeLessThanOrEqual(4194304);
});
it("keeps optional timing samples bounded and disabled by default", () => {
  const t = new InkTimings();
  t.add("frameMs", 100);
  expect(t.snapshot()).not.toHaveProperty("frameMs");
  t.enabled = true;
  for (let i = 0; i < 500; i++) t.add("frameMs", i);
  expect(t.snapshot()).toMatchObject({
    softwareOnly: true,
    frameMs: { samples: 240, max: 499 },
  });
});

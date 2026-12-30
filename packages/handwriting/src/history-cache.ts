import { History, limits, validate, type Stroke } from "./index";
/** Page-local undo that survives navigation, with one shared bounded step budget. */
export class InkHistoryCache {
  private pages = new Map<string, History>();
  get(id: string, initial: Stroke[]): History {
    if (!id || id.length > 128) throw Error("Invalid history page");
    let history = this.pages.get(id);
    if (!history) {
      validate({ version: 1, strokes: initial });
      history = new History(() => this.touch(id));
      history.strokes = structuredClone(initial);
      if (this.pages.size >= 40)
        this.pages.delete(this.pages.keys().next().value!);
      this.pages.set(id, history);
    }
    this.touch(id);
    return history;
  }
  private touch(id: string) {
    const history = this.pages.get(id);
    if (!history) return;
    this.pages.delete(id);
    this.pages.set(id, history);
    let steps = [...this.pages.values()].reduce(
      (sum, h) => sum + h.retainedSteps,
      0,
    );
    for (const entry of this.pages.values()) {
      while (steps > limits.history && entry.retainedSteps) {
        entry.discardOldestStep();
        steps--;
      }
      if (steps <= limits.history) break;
    }
  }
}

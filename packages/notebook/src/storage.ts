import { mergeBackup } from "./backup";
import {
  blankNotebook,
  validateNotebook,
  descriptorSchema,
  pageBackgroundSchema,
  validatePlacement,
  type ImagePlacement,
  type PageBackground,
  type Notebook,
  type Page,
  type Descriptor,
} from "./index";
import { type Stroke } from "@picknote/handwriting";
export class NotebookStore {
  private queue: Promise<unknown> = Promise.resolve();
  private constructor(
    private db: IDBDatabase,
    public notebook: Notebook,
  ) {}
  static async open() {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const r = indexedDB.open("picknote-combined", 1);
      r.onupgradeneeded = () => {
        r.result.createObjectStore("books");
        r.result.createObjectStore("pages");
      };
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
      r.onblocked = () =>
        reject(Error("Close other combined tabs to open storage"));
    });
    db.onversionchange = () => db.close();
    try {
      const result = await new Promise<Notebook | undefined>(
        (resolve, reject) => {
          const tx = db.transaction(["books", "pages"]);
          const b = tx.objectStore("books").get("default"),
            p = tx.objectStore("pages").getAll();
          tx.oncomplete = () => {
            try {
              if (b.result === undefined) {
                if (p.result.length) throw Error("Orphan notebook pages");
                resolve(undefined);
                return;
              }
              const { order, ...book } = b.result;
              if (!Array.isArray(order) || order.length !== p.result.length)
                throw Error("Invalid notebook order");
              const map = new Map(
                p.result.map((page: Page) => [page.id, page]),
              );
              resolve(
                validateNotebook({
                  ...book,
                  pages: order.map((id: string) => map.get(id)),
                }),
              );
            } catch (e) {
              reject(e);
            }
          };
          tx.onabort = () => reject(tx.error);
          tx.onerror = () => reject(tx.error);
        },
      );
      return new NotebookStore(db, result ?? blankNotebook());
    } catch (e) {
      db.close();
      throw e;
    }
  }
  private enqueue<T>(work: () => Promise<T>): Promise<T> {
    const result = this.queue.then(work);
    this.queue = result.catch(() => {});
    return result;
  }
  private async commit(next: Notebook, page: Page) {
    validateNotebook(next);
    await new Promise<void>((resolve, reject) => {
      const tx = this.db.transaction(["books", "pages"], "readwrite");
      const { pages, ...book } = next;
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? Error("Notebook save aborted"));
      tx.onerror = () => reject(tx.error);
      try {
        tx.objectStore("books").put(
          { ...book, order: pages.map((p) => p.id) },
          "default",
        );
        tx.objectStore("pages").put(page, page.id);
      } catch (error) {
        tx.abort();
        reject(error);
      }
    });
    this.notebook = next;
  }
  add(descriptor: Descriptor, image: Blob, extraWritingArea = true) {
    return this.enqueue(async () => {
      descriptorSchema.parse(descriptor);
      this.acceptCapture(descriptor);
      const old = this.notebook.pages.find((p) => p.id === descriptor.id);
      if (old) {
        if (
          old.sha256 !== descriptor.sha256 ||
          JSON.stringify(old.metadata) !== JSON.stringify(descriptor.metadata)
        )
          throw Error("Conflicting duplicate capture");
        return { page: old, duplicate: true };
      }
      const now = new Date().toISOString();
      const page: Page = {
        id: descriptor.id,
        image,
        metadata: descriptor.metadata,
        sha256: descriptor.sha256,
        strokes: [],
        extraWritingArea,
        createdAt: now,
        modifiedAt: now,
      };
      await this.commit(
        {
          ...this.notebook,
          pages: [...this.notebook.pages, page],
          modifiedAt: now,
        },
        page,
      );
      return { page, duplicate: false };
    });
  }
  acceptCapture(descriptor: Descriptor) {
    if (descriptor.epoch !== this.notebook.captureEpoch)
      throw Error("Capture belongs to a previous notebook; capture again");
  }
  reset() {
    return this.enqueue(async () => {
      const next = { ...blankNotebook(), captureEpoch: crypto.randomUUID() };
      validateNotebook(next);
      await new Promise<void>((resolve, reject) => {
        const tx = this.db.transaction(["books", "pages"], "readwrite");
        tx.oncomplete = () => resolve();
        tx.onabort = () =>
          reject(tx.error ?? Error("Reset aborted; notebook preserved"));
        tx.onerror = () => reject(tx.error);
        try {
          const { pages, ...book } = next;
          tx.objectStore("pages").clear();
          tx.objectStore("books").put({ ...book, order: [] }, "default");
        } catch (error) {
          tx.abort();
          reject(error);
        }
      });
      this.notebook = next;
    });
  }
  saveInk(id: string, strokes: Stroke[]) {
    const snapshot = structuredClone(strokes);
    return this.enqueue(async () => {
      const old = this.notebook.pages.find((p) => p.id === id);
      if (!old) throw Error("Page no longer exists");
      const now = new Date().toISOString(),
        page = { ...old, strokes: snapshot, modifiedAt: now };
      await this.commit(
        {
          ...this.notebook,
          pages: this.notebook.pages.map((p) => (p.id === id ? page : p)),
          modifiedAt: now,
        },
        page,
      );
    });
  }
  setExtraWritingArea(id: string, extraWritingArea: boolean) {
    return this.enqueue(async () => {
      const old = this.notebook.pages.find((p) => p.id === id);
      if (!old) throw Error("Page no longer exists");
      const now = new Date().toISOString(),
        page = { ...old, extraWritingArea, modifiedAt: now };
      await this.commit(
        {
          ...this.notebook,
          pages: this.notebook.pages.map((p) => (p.id === id ? page : p)),
          modifiedAt: now,
        },
        page,
      );
    });
  }
  setBackground(id: string, background: PageBackground) {
    pageBackgroundSchema.parse(background);
    return this.enqueue(async () => {
      const old = this.notebook.pages.find((p) => p.id === id);
      if (!old) throw Error("Page no longer exists");
      const now = new Date().toISOString();
      const page = { ...old, background, modifiedAt: now };
      await this.commit(
        {
          ...this.notebook,
          pages: this.notebook.pages.map((p) => (p.id === id ? page : p)),
          modifiedAt: now,
        },
        page,
      );
    });
  }
  setImagePlacement(id: string, value: ImagePlacement) {
    const placement = structuredClone(value);
    return this.enqueue(async () => {
      const old = this.notebook.pages.find((p) => p.id === id);
      if (!old) throw Error("Page no longer exists");
      const imagePlacement = validatePlacement(placement, old.metadata);
      const now = new Date().toISOString(),
        page = { ...old, imagePlacement, modifiedAt: now };
      await this.commit(
        {
          ...this.notebook,
          pages: this.notebook.pages.map((p) => (p.id === id ? page : p)),
          modifiedAt: now,
        },
        page,
      );
    });
  }
  restoreBackup(incoming: Notebook) {
    return this.enqueue(async () => {
      const next = {
        ...mergeBackup(this.notebook, incoming),
        captureEpoch: this.notebook.captureEpoch,
      };
      await new Promise<void>((resolve, reject) => {
        const tx = this.db.transaction(["books", "pages"], "readwrite"),
          { pages, ...book } = next;
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error ?? Error("Restore aborted"));
        tx.onerror = () => reject(tx.error);
        try {
          tx.objectStore("books").put(
            { ...book, order: pages.map((p) => p.id) },
            "default",
          );
          for (const p of pages) tx.objectStore("pages").put(p, p.id);
        } catch (error) {
          tx.abort();
          reject(error);
        }
      });
      this.notebook = next;
    });
  }
  async settled() {
    await this.queue;
  }
  close() {
    this.db.close();
  }
}

import { validate, type Notebook } from "./index";
export async function openNotebook(): Promise<IDBDatabase> {
  if (!globalThis.indexedDB) throw Error("IndexedDB unavailable");
  return new Promise((resolve, reject) => {
    const r = indexedDB.open("picknote-s1", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("notebooks");
    r.onsuccess = () => {
      r.result.onversionchange = () => r.result.close();
      resolve(r.result);
    };
    r.onerror = () => reject(r.error);
    r.onblocked = () => reject(Error("Close other S1 tabs to upgrade storage"));
  });
}
export async function load(db: IDBDatabase): Promise<Notebook> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("notebooks", "readonly"),
      r = tx.objectStore("notebooks").get("default");
    r.onsuccess = () => {
      try {
        resolve(
          r.result === undefined
            ? { version: 1, strokes: [] }
            : validate(r.result),
        );
      } catch (e) {
        reject(e);
      }
    };
    r.onerror = () => reject(r.error);
  });
}
export async function save(db: IDBDatabase, notebook: Notebook): Promise<void> {
  validate(notebook);
  return new Promise((resolve, reject) => {
    const tx = db.transaction("notebooks", "readwrite");
    tx.objectStore("notebooks").put(notebook, "default");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? Error("Save aborted"));
  });
}

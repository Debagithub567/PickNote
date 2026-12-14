export type Sender = {
  id?: string;
  frameId?: number;
  url?: string;
  tab?: { id?: number };
};
type Listener = (
  m: unknown,
  s: Sender,
  reply: (r: unknown) => void,
) => boolean | void;
export const chromeAPI = (
  globalThis as unknown as {
    chrome: {
      scripting: {
        executeScript(options: {
          target: { tabId: number; frameIds: [0] };
          files: ["host.js"];
          world: "ISOLATED";
        }): Promise<unknown>;
      };
      action: {
        setBadgeText(options: { tabId: number; text: string }): Promise<void>;
        setTitle(options: { tabId: number; title: string }): Promise<void>;
      };
      runtime: {
        id: string;
        sendMessage(m: unknown): Promise<any>;
        onMessage: { addListener(l: Listener): void };
      };
      tabs: {
        query(q: { url: string }): Promise<{ id?: number; url?: string }[]>;
        sendMessage(id: number, m: unknown): Promise<any>;
      };
    };
  }
).chrome;
export const hostOrigin = __COMBINED_HOST__;
export function timeout<T>(promise: Promise<T>, ms = 24000): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => {
      timer = setTimeout(
        () =>
          reject(Error("Delivery not confirmed; check host/tablet and retry")),
        ms,
      );
    }),
  ]).finally(() => clearTimeout(timer));
}
declare global {
  const __COMBINED_HOST__: string;
}

// Narrow local types for the MV3 APIs this experiment actually uses.
export type Tab = { id?: number; windowId: number; url?: string };
type Listener = (
  message: unknown,
  sender: { id?: string; tab?: Tab; url?: string; frameId?: number },
  respond: (response: unknown) => void,
) => boolean | void;
export type ExtensionAPI = {
  runtime: {
    id: string;
    sendMessage(message: unknown): Promise<unknown>;
    onMessage: {
      addListener(listener: Listener): void;
      removeListener(listener: Listener): void;
    };
  };
  action: {
    onClicked: { addListener(listener: (tab: Tab) => void): void };
    setBadgeText(options: { tabId: number; text: string }): Promise<void>;
    setTitle(options: { tabId: number; title: string }): Promise<void>;
  };
  scripting: {
    executeScript(options: {
      target: { tabId: number; frameIds: [0] };
      files: ["content.js"];
      world: "ISOLATED";
    }): Promise<unknown>;
  };
  tabs: {
    query(options: { active: boolean; windowId: number }): Promise<Tab[]>;
    sendMessage(tabId: number, message: unknown): Promise<unknown>;
    captureVisibleTab(
      windowId: number,
      options: { format: "png" },
    ): Promise<string>;
  };
};
export const api = (globalThis as unknown as { chrome: ExtensionAPI }).chrome;
declare global {
  const __S2_FIXTURE__: boolean;
}

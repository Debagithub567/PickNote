import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import QRCode from "qrcode";
import { sha256, type TransferMetrics } from "@picknote/connection";
import {
  type Descriptor,
  type Notebook,
  type Page,
  type ImagePlacement,
  descriptorSchema,
  pageGeometry,
  hiddenAnnotationCount,
} from "@picknote/notebook";
import {
  notebookBackup,
  readNotebookBackup,
  BACKUP_MAX_BYTES,
} from "@picknote/notebook/backup";
import { NotebookStore } from "@picknote/notebook/storage";
import { exportPDF } from "@picknote/notebook/pdf";
import { verifyImage } from "@picknote/notebook/delivery";
import { CombinedSession } from "./session";
import { InkSurface, clearInkClipboard } from "./InkSurface";
import { InkHistoryCache } from "@picknote/handwriting/history-cache";
import { bridgeSchema, hostProbeSchema } from "./bridge";
import "./style.css";
function App() {
  const joinParams = new URLSearchParams(location.hash.slice(1));
  const tablet = joinParams.has("session") || joinParams.has("token");
  const [defaultExtraArea, setDefaultExtraArea] = useState(() => {
    try {
      return (
        localStorage.getItem("picknote-default-extra-writing-area-v1") !== "off"
      );
    } catch {
      return true;
    }
  });
  const defaultExtraAreaRef = useRef(defaultExtraArea);
  defaultExtraAreaRef.current = defaultExtraArea;
  function changeDefaultExtraArea(value: boolean) {
    try {
      localStorage.setItem(
        "picknote-default-extra-writing-area-v1",
        value ? "on" : "off",
      );
      setDefaultExtraArea(value);
    } catch {
      setStatus("Could not save the default writing-area preference");
    }
  }
  const wrongHostOrigin = !tablet && location.hostname !== "localhost";
  const [, render] = useState(0),
    [logs, setLogs] = useState<string[]>([]),
    [book, setBook] = useState<Notebook>(),
    [active, setActive] = useState(""),
    [writing, setWriting] = useState(false),
    [qr, setQR] = useState(""),
    [link, setLink] = useState(""),
    [status, setStatus] = useState("Starting…"),
    [measurements, setMeasurements] = useState<Record<string, unknown>>({}),
    [exporting, setExporting] = useState(false),
    [backgroundSaving, setBackgroundSaving] = useState(false),
    [backupBusy, setBackupBusy] = useState(false),
    [backupDownload, setBackupDownload] = useState<{
      url: string;
      name: string;
    }>(),
    [backupStatus, setBackupStatus] = useState(
      "Editable backups include all images, ink, backgrounds and image placement.",
    ),
    [newSlides, setNewSlides] = useState(0),
    [toolbar, setToolbar] = useState<HTMLDivElement | null>(null),
    [exportStatus, setExportStatus] = useState(
      "Export includes every saved slide and handwritten note.",
    ),
    [pdfReady, setPDFReady] = useState<{
      url: string;
      pages: number;
      revision: string;
    }>();
  const [resetCount, setResetCount] = useState<number>();
  const [resetWorking, setResetWorking] = useState(false);
  const [resetError, setResetError] = useState("");
  const resetDialog = useRef<HTMLDialogElement>(null);
  const resettingRef = useRef(false);
  const remoteEpoch = useRef<string | undefined>(undefined);
  const epochStartedAt = useRef(0);
  const epochInitialized = useRef(false);
  useEffect(() => {
    if (resetCount !== undefined && !resetDialog.current?.open)
      resetDialog.current?.showModal();
  }, [resetCount]);
  const flushInk = useRef<(() => Promise<void>) | undefined>(undefined),
    latestId = useRef(""),
    pdfURL = useRef(""),
    backupURL = useRef("");
  useEffect(
    () => () => {
      if (pdfURL.current) URL.revokeObjectURL(pdfURL.current);
      if (backupURL.current) URL.revokeObjectURL(backupURL.current);
    },
    [],
  );
  const displayWaiters = useRef(new Map<string, () => void>());
  const inkHistories = useRef(new InkHistoryCache());
  const connection = useRef<CombinedSession | undefined>(undefined),
    store = useRef<NotebookStore | undefined>(undefined),
    activeRef = useRef(""),
    writingRef = useRef(false),
    lastFailed = useRef<{ blob: Blob; d: Descriptor } | undefined>(undefined),
    retry = useRef<() => Promise<void>>(async () => {});
  const log = (s: string) => setLogs((old) => [s, ...old].slice(0, 80));
  const select = (id: string) => {
    if (writingRef.current || resettingRef.current) return;
    activeRef.current = id;
    setActive(id);
    if (id === latestId.current) setNewSlides(0);
  };
  useEffect(() => {
    let alive = true,
      release: (() => void) | undefined;
    const update = () => {
      if (alive) render((n) => n + 1);
    };
    const known = (d: Descriptor) => {
      if (resettingRef.current)
        throw Error(
          "Notebook reset confirmation is open; capture again afterward",
        );
      store.current?.acceptCapture(d);
      const p = store.current?.notebook.pages.find((p) => p.id === d.id);
      if (!p) return false;
      if (
        p.sha256 !== d.sha256 ||
        JSON.stringify(p.metadata) !== JSON.stringify(d.metadata)
      )
        throw Error("Conflicting duplicate capture");
      return true;
    };
    async function receive(blob: Blob, d: Descriptor, m: TransferMetrics) {
      if (!store.current) throw Error("Tablet storage is not ready");
      if (resettingRef.current)
        throw Error("Notebook reset in progress; capture again afterward");
      const epoch = store.current.notebook.captureEpoch;
      store.current.acceptCapture(d);
      const start = performance.now(),
        decodeStart = performance.now(),
        bitmap = await createImageBitmap(blob),
        decodeMs = performance.now() - decodeStart;
      if (
        bitmap.width !== d.metadata.width ||
        bitmap.height !== d.metadata.height
      ) {
        bitmap.close();
        throw Error("Decoded dimensions do not match");
      }
      bitmap.close();
      if (resettingRef.current || epoch !== store.current.notebook.captureEpoch)
        throw Error("Notebook changed during capture; capture again");
      const creationStart = performance.now(),
        result = await store.current.add(d, blob, defaultExtraAreaRef.current),
        pageCreationMs = performance.now() - creationStart;
      if (!alive) throw Error("Tablet page closed before confirmation");
      if (resettingRef.current || epoch !== store.current.notebook.captureEpoch)
        throw Error("Notebook changed during capture; capture again");
      const displayDeferred = Number(
        !!activeRef.current && activeRef.current !== result.page.id,
      );
      let displayed = Promise.resolve();
      if (!activeRef.current) {
        displayed = new Promise<void>((resolve, reject) => {
          const timer = setTimeout(() => {
            displayWaiters.current.delete(result.page.id);
            reject(Error("Page saved but display preparation timed out"));
          }, 2000);
          displayWaiters.current.set(result.page.id, () => {
            clearTimeout(timer);
            displayWaiters.current.delete(result.page.id);
            resolve();
          });
        });
      }
      latestId.current = store.current.notebook.pages.at(-1)?.id ?? "";
      setBook({ ...store.current.notebook });
      if (!activeRef.current) select(result.page.id);
      else if (!result.duplicate) setNewSlides((count) => count + 1);
      setStatus(
        result.duplicate
          ? "Duplicate capture retained once"
          : "New lecture page saved; current page unchanged",
      );
      // Allow React and the compositor to process the notification before confirming.
      await displayed;
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      );
      const metrics = {
        hostToTabletReceiveMs: m.durationMs,
        verificationMs: m.verificationMs ?? 0,
        imageDecodeMs: decodeMs,
        pageCreationMs,
        tabletPreparationMs: performance.now() - start,
        displayDeferred,
        duplicate: Number(result.duplicate),
      };
      setMeasurements(metrics);
      return metrics;
    }
    async function start() {
      if (tablet) {
        setStatus("Opening local notebook before connecting…");
        log("Editor lock acquired; opening IndexedDB");
        store.current = await NotebookStore.open();
        if (!alive) {
          store.current.close();
          return;
        }
        latestId.current = store.current.notebook.pages.at(-1)?.id ?? "";
        setBook({ ...store.current.notebook });
        if (store.current.notebook.pages[0])
          select(store.current.notebook.pages[0].id);
        log("Local notebook ready; starting signaling");
      }
      if (!alive) return;
      const c = new CombinedSession(
        tablet,
        update,
        log,
        receive,
        known,
        tablet
          ? {
              current: () => store.current?.notebook.captureEpoch,
            }
          : {
              received: (epoch) => {
                if (epoch !== remoteEpoch.current) {
                  remoteEpoch.current = epoch;
                  // This clock and capture metadata both originate on this laptop.
                  epochStartedAt.current = epochInitialized.current
                    ? Date.now()
                    : c.channelOpenedAt;
                  lastFailed.current = undefined;
                  update();
                }
                epochInitialized.current = true;
              },
            },
      );
      connection.current = c;
      setStatus(
        tablet
          ? "Notebook recovered locally; pair or resume connection"
          : "Open YouTube in this browser and pair a tablet",
      );
      const config = await fetch("/api/config").then((r) => {
        if (!r.ok) throw Error("Connection configuration HTTP " + r.status);
        return r.json();
      });
      if (!alive) return;
      c.peer.configuration = { iceServers: config.iceServers };
      pairingBase = config.pairingBaseUrl ?? location.origin;
      log("Connection configuration loaded");
      update();
    }
    let pairingBase = location.origin,
      lastPair = "";
    const pairing = setInterval(() => {
      const c = connection.current;
      if (!c || tablet) return;
      try {
        const url = c.pairing(pairingBase);
        if (url === lastPair) return;
        lastPair = url;
        setLink(url);
        if (url)
          void QRCode.toDataURL(url).then((image) => {
            if (alive) setQR(image);
          });
        else setQR("");
      } catch {
        log("Pairing URL unavailable; restart LAN configuration");
      }
    }, 200);
    if (tablet) {
      log("Tablet startup at " + location.origin);
      if (!isSecureContext) {
        setStatus(
          "Tablet startup blocked: trusted HTTPS is required. Trust the existing PickNote CA, then reopen the fresh laptop QR link. Do not bypass certificate warnings.",
        );
        log("Startup stopped before signaling: insecure context");
      } else if (!navigator.locks) {
        setStatus(
          "Storage editing requires browser Web Locks support. Open the fresh pairing QR in a supported browser such as current Chrome, with one notebook tab.",
        );
        log("Startup stopped before signaling: Web Locks unavailable");
      } else
        void navigator.locks
          .request(
            "picknote-combined-editor",
            { ifAvailable: true },
            async (lock) => {
              if (!lock) {
                setStatus("Close the other combined tablet tab before editing");
                log(
                  "Startup stopped before signaling: another editor holds the lock",
                );
                return;
              }
              try {
                await start();
                if (alive)
                  await new Promise<void>((resolve) => {
                    release = resolve;
                  });
              } catch (e) {
                log(
                  "Notebook startup failed before signaling; existing data preserved",
                );
                if (alive)
                  setStatus(
                    "Storage unavailable or invalid; existing data preserved: " +
                      String(e),
                  );
              }
            },
          )
          .catch(() => {
            if (alive) {
              setStatus(
                "Notebook editor lock unavailable; close other notebook tabs and reopen the fresh pairing QR in a supported browser. Existing data preserved.",
              );
              log(
                "Startup stopped before signaling: editor lock request failed",
              );
            }
          });
    } else void start().catch((e) => setStatus(String(e)));
    let queue = Promise.resolve(),
      queued = 0;
    async function deliver(blob: Blob, d: Descriptor) {
      if (d.epoch !== remoteEpoch.current)
        throw Error("Notebook was reset; capture again");
      const c = connection.current;
      if (!c?.ready || !c.delivery)
        throw Error(
          "Tablet is disconnected or session expired; pair/reconnect then retry",
        );
      const began = performance.now();
      setStatus("Sending capture " + d.id.slice(0, 8) + "…");
      const result = await c.delivery.send(blob, d);
      const totalMs = performance.now() - began + d.upstreamMs;
      const metrics = {
        captureProcessingMs: d.metadata.processingMs,
        hostToTabletAcknowledgedMs: result.transfer.durationMs,
        ...result.receipt.metrics,
        captureToNotebookReadyConfirmationMs: totalMs,
        ...(result.receipt.metrics?.displayDeferred === 0
          ? { captureToDisplayConfirmationMs: totalMs }
          : {}),
      };
      setMeasurements(metrics);
      setStatus("Tablet saved capture " + d.id.slice(0, 8));
      lastFailed.current = undefined;
      update();
      return metrics.captureToNotebookReadyConfirmationMs;
    }
    retry.current = async () => {
      const failed = lastFailed.current;
      if (!failed) return;
      try {
        await deliver(failed.blob, failed.d);
      } catch (e) {
        setStatus("Retry not confirmed: " + String(e));
      }
    };
    const onMessage = (e: MessageEvent) => {
      if (!tablet && e.source === window && e.origin === location.origin) {
        const probe = hostProbeSchema.safeParse(e.data);
        if (probe.success) {
          window.postMessage(
            {
              type: "combined-host-status",
              id: probe.data.id,
              ready: !!connection.current?.ready,
            },
            location.origin,
          );
          return;
        }
      }
      if (
        tablet ||
        e.source !== window ||
        e.origin !== location.origin ||
        e.data?.type !== "combined-deliver"
      )
        return;
      const parsed = bridgeSchema.safeParse({
        ...e.data,
        type: "combined-capture",
      });
      if (!parsed.success) return;
      const raw = parsed.data,
        received = performance.now(),
        extensionToHostMs = Math.max(0, Date.now() - raw.sentAt);
      const reply = (r: Record<string, unknown>) =>
        window.postMessage(
          { type: "combined-result", id: raw.id, ...r },
          location.origin,
        );
      if (queued >= 4) {
        reply({ ok: false, error: "Host capture queue full; wait then retry" });
        return;
      }
      const enqueuedEpoch = remoteEpoch.current;
      const epochKnown = !!connection.current?.delivery?.hasNotebookState;
      queued++;
      queue = queue.then(async () => {
        let blob: Blob | undefined, d: Descriptor | undefined;
        try {
          await connection.current?.delivery?.waitNotebookState();
          const captureEpoch = epochKnown ? enqueuedEpoch : remoteEpoch.current;
          if (captureEpoch !== remoteEpoch.current)
            throw Error("Notebook was reset; capture again");
          if (
            captureEpoch &&
            Date.parse(raw.metadata.capturedAt) <= epochStartedAt.current
          )
            throw Error("Capture predates notebook reset; capture again");
          if (performance.now() - received > 18000)
            throw Error("Queued capture expired; capture again");
          const decodedBlob = await fetch(raw.image).then((r) => r.blob());
          blob = decodedBlob;
          d = descriptorSchema.parse({
            version: 1,
            kind: "capture",
            epoch: captureEpoch,
            id: raw.id,
            metadata: raw.metadata,
            sha256: await sha256(
              new Uint8Array(await decodedBlob.arrayBuffer()),
            ),
            upstreamMs:
              raw.metadata.processingMs +
              raw.encodingMs +
              extensionToHostMs +
              performance.now() -
              received,
          });
          await verifyImage(decodedBlob, d);
          d.upstreamMs =
            raw.metadata.processingMs +
            raw.encodingMs +
            extensionToHostMs +
            performance.now() -
            received;
          const totalMs = await deliver(decodedBlob, d);
          setMeasurements((old) => ({
            ...old,
            extensionToHostMs,
            bridgeEncodingMs: raw.encodingMs,
            hostQueueAndPreparationMs:
              d!.upstreamMs -
              raw.metadata.processingMs -
              raw.encodingMs -
              extensionToHostMs,
          }));
          reply({ ok: true, totalMs });
        } catch (e) {
          if (blob && d && d.epoch === remoteEpoch.current)
            lastFailed.current = { blob, d };
          setStatus("Delivery not confirmed: " + String(e));
          update();
          reply({
            ok: false,
            error: (e instanceof Error ? e.message : "Capture failed").slice(
              0,
              200,
            ),
          });
        } finally {
          queued--;
        }
      });
    };
    window.addEventListener("message", onMessage);
    return () => {
      alive = false;
      clearInterval(pairing);
      window.removeEventListener("message", onMessage);
      connection.current?.close();
      store.current?.close();
      release?.();
    };
  }, []);
  const c = connection.current,
    page = book?.pages.find((p) => p.id === active);
  const saveInk = async (id: string, strokes: Page["strokes"]) => {
    if (!store.current) throw Error("Storage unavailable");
    await store.current.saveInk(id, strokes);
    setBook({ ...store.current.notebook });
  };
  const savePlacement = async (id: string, placement: ImagePlacement) => {
    if (!store.current) throw Error("Storage unavailable");
    await store.current.setImagePlacement(id, placement);
    setBook({ ...store.current.notebook });
  };
  async function changeExtraArea(value: boolean) {
    if (
      !page ||
      !store.current ||
      writingRef.current ||
      backupBusy ||
      exporting
    )
      return;
    setBackupBusy(true);
    try {
      await flushInk.current?.();
      await store.current.settled();
      const current = store.current.notebook.pages.find(
        (p) => p.id === page.id,
      )!;
      const hidden = hiddenAnnotationCount(
        current,
        pageGeometry({ ...current, extraWritingArea: false }).height,
      );
      if (
        !value &&
        hidden &&
        !window.confirm(
          `${hidden} handwritten stroke(s) will be hidden. They are preserved and return when Extra writing area is On. Hide these notes?`,
        )
      )
        return;
      await store.current.setExtraWritingArea(page.id, value);
      setBook({ ...store.current.notebook });
      setStatus("Extra writing area saved");
    } catch (error) {
      setStatus(
        "Layout save failed; existing page preserved: " + String(error),
      );
    } finally {
      setBackupBusy(false);
    }
  }
  async function changeBackground(value: "ruled" | "blank") {
    if (!page || !store.current || writingRef.current || backgroundSaving)
      return;
    setBackgroundSaving(true);
    try {
      await flushInk.current?.();
      await store.current.setBackground(page.id, value);
      setBook({ ...store.current.notebook });
      setStatus("Page background saved");
    } catch (error) {
      setStatus(
        "Background save failed; existing page preserved: " + String(error),
      );
    } finally {
      setBackgroundSaving(false);
    }
  }
  async function backup() {
    if (!store.current || writingRef.current || backupBusy) return;
    setBackupBusy(true);
    try {
      await flushInk.current?.();
      await store.current.settled();
      const blob = await notebookBackup(store.current.notebook),
        url = URL.createObjectURL(blob);
      if (backupURL.current) URL.revokeObjectURL(backupURL.current);
      backupURL.current = url;
      const name =
        "PickNote-Backup-" + new Date().toISOString().slice(0, 10) + ".json";
      setBackupDownload({ url, name });
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.hidden = true;
      document.body.append(a);
      a.click();
      a.remove();
      setBackupStatus(
        "Backup ready. Tap Save editable backup if needed. Verify the JSON file exists in Downloads and keep a copy outside browser storage.",
      );
    } catch (e) {
      setBackupStatus("Backup failed: " + String(e));
    } finally {
      setBackupBusy(false);
    }
  }
  async function restore(file: File) {
    if (!store.current || writingRef.current || backupBusy) return;
    setBackupBusy(true);
    try {
      if (file.size > BACKUP_MAX_BYTES)
        throw Error("Backup exceeds size limit");
      const incoming = await readNotebookBackup(file);
      if (writingRef.current)
        throw Error("Finish writing before restoring a backup");
      if (
        !window.confirm(
          "Restore " +
            incoming.pages.length +
            " backed-up pages? Only missing pages are added. Conflicting existing pages will never be overwritten. Download a current backup first if needed.",
        )
      )
        return;
      await flushInk.current?.();
      await store.current.restoreBackup(incoming);
      latestId.current = store.current.notebook.pages.at(-1)?.id ?? "";
      setBook({ ...store.current.notebook });
      if (!activeRef.current && store.current.notebook.pages[0])
        select(store.current.notebook.pages[0].id);
      setBackupStatus("Restore complete. Existing pages were preserved.");
    } catch (e) {
      setBackupStatus("Restore failed; existing data preserved: " + String(e));
    } finally {
      setBackupBusy(false);
    }
  }
  async function download() {
    if (writingRef.current || exporting) return;
    setExporting(true);
    setExportStatus("Saving notes before PDF export…");
    try {
      await flushInk.current?.();
      await store.current?.settled();
      const n = store.current?.notebook;
      if (!n)
        throw Error("Notebook storage is not ready. Wait for Saved and retry.");
      const hiddenPages = n.pages.filter(
        (p) => p.extraWritingArea === false && hiddenAnnotationCount(p),
      ).length;
      if (
        hiddenPages &&
        !window.confirm(
          `Hidden handwriting on ${hiddenPages} page(s) will be omitted from this PDF. Notes remain saved. Turn Extra writing area On to include them. Export the cropped PDF?`,
        )
      ) {
        setExportStatus("PDF export cancelled; hidden notes remain saved");
        return false;
      }
      const result = await exportPDF(
        n,
        ({ completed, total }) => {
          setExportStatus(
            completed === total
              ? `Finishing PDF · ${total} slides…`
              : `Generating PDF · slide ${completed + 1} of ${total}…`,
          );
        },
        { allowHiddenAnnotations: true },
      );
      const url = URL.createObjectURL(
        new Blob([new Uint8Array(result.bytes)], { type: "application/pdf" }),
      );
      if (pdfURL.current) URL.revokeObjectURL(pdfURL.current);
      pdfURL.current = url;
      setPDFReady({ url, pages: n.pages.length, revision: n.modifiedAt });
      // Keep a real download link available for a fresh Android user gesture.
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "PickNote-Lecture-Notes.pdf";
      anchor.hidden = true;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      setExportStatus(
        `PDF ready · ${n.pages.length} slides. Download requested; if nothing appears, tap Download PDF.`,
      );
      setMeasurements((old) => ({
        ...old,
        pdfGenerationMs: result.generationMs,
        pdfBytes: result.bytes.length,
      }));
      return true;
    } catch (e) {
      setExportStatus(
        `Export failed: ${e instanceof Error ? e.message : String(e)} Finish the stroke, check Saved status, and tap Export PDF to retry.`,
      );
      return false;
    } finally {
      setExporting(false);
    }
  }
  async function openReset() {
    if (
      !store.current ||
      writingRef.current ||
      backupBusy ||
      exporting ||
      backgroundSaving ||
      resettingRef.current
    )
      return;
    resettingRef.current = true;
    setBackupBusy(true);
    setResetError("");
    try {
      await store.current.settled();
      setBook({ ...store.current.notebook });
      setResetCount(store.current.notebook.pages.length);
    } catch (error) {
      resettingRef.current = false;
      setBackupBusy(false);
      setStatus("Could not open reset: " + String(error));
    }
  }
  function cancelReset() {
    if (resetWorking) return;
    resetDialog.current?.close();
    setResetCount(undefined);
    resettingRef.current = false;
    setBackupBusy(false);
  }
  async function confirmReset(withExport: boolean) {
    if (!store.current || resetCount === undefined || resetWorking) return;
    setResetWorking(true);
    setResetError("");
    try {
      if (withExport && !(await download()))
        throw Error(
          "PDF export failed. Notebook was not reset. Resolve the export error or cancel.",
        );
      await store.current.reset();
      // The transaction is durable before any editor/session state is discarded.
      clearInkClipboard();
      inkHistories.current = new InkHistoryCache();
      activeRef.current = "";
      latestId.current = "";
      setActive("");
      setNewSlides(0);
      for (const resolve of displayWaiters.current.values()) resolve();
      displayWaiters.current.clear();
      connection.current?.delivery?.invalidateIncoming();
      let synchronized = true;
      if (connection.current?.ready) {
        try {
          await connection.current.delivery?.syncNotebook();
        } catch {
          synchronized = false; /* Session tick retries without undoing the durable reset. */
        }
      }
      if (backupURL.current) URL.revokeObjectURL(backupURL.current);
      backupURL.current = "";
      setBackupDownload(undefined);
      if (!withExport) {
        if (pdfURL.current) URL.revokeObjectURL(pdfURL.current);
        pdfURL.current = "";
        setPDFReady(undefined);
        setExportStatus(
          "Export includes every saved slide and handwritten note.",
        );
      }
      setBook({ ...store.current.notebook });
      setStatus(
        synchronized
          ? "Notebook reset. Connection preserved; the next capture becomes Page 1."
          : "Notebook reset. Capture synchronization pending; wait before capturing again.",
      );
      resetDialog.current?.close();
      setResetCount(undefined);
      resettingRef.current = false;
      setBackupBusy(false);
    } catch (error) {
      setResetError(String(error));
    } finally {
      setResetWorking(false);
    }
  }
  const pageIndex = book?.pages.findIndex((p) => p.id === active) ?? -1,
    pageTotal = book?.pages.length ?? 0;
  const action = (fn: () => void) => {
    try {
      fn();
    } catch (e) {
      log(String(e));
    }
  };
  return (
    <main className={tablet ? "tablet-view" : undefined}>
      <dialog
        ref={resetDialog}
        aria-labelledby="reset-title"
        onCancel={(e) => {
          e.preventDefault();
          cancelReset();
        }}
      >
        <h2 id="reset-title">Reset Notebook?</h2>
        <p>
          Delete {resetCount ?? 0} page{resetCount === 1 ? "" : "s"}, including
          captured images and handwriting? This cannot be undone.
        </p>
        <p role="alert">{resetError}</p>
        <div className="reset-actions">
          <button
            disabled={resetWorking || resetCount === 0}
            onClick={() => void confirmReset(true)}
          >
            Export PDF &amp; Reset
          </button>
          <button
            disabled={resetWorking}
            onClick={() => void confirmReset(false)}
          >
            Reset Without Exporting
          </button>
          <button autoFocus disabled={resetWorking} onClick={cancelReset}>
            Cancel
          </button>
        </div>
      </dialog>
      <h1>PickNote · combined feasibility · {tablet ? "Tablet" : "Host"}</h1>
      <p>
        Signaling:{" "}
        <strong data-testid="signal-state">
          {c?.signalState ?? "not started"}
        </strong>{" "}
        · Peer:{" "}
        <strong data-testid="peer-state">{c?.peer.state ?? "idle"}</strong>
      </p>
      <p role="status" data-testid="status">
        {status}
      </p>
      {(!tablet || !c?.ready) && (
        <section className="pairing-controls" aria-label="Device pairing">
          <p role="status" data-testid="pairing-status">
            {wrongHostOrigin
              ? "This base URL has no tablet pairing credentials. Open https://localhost:5190/ on the laptop, create a session, then scan its fresh QR on the tablet."
              : (c?.pairingHint ??
                "Starting device pairing; check the startup status above.")}
          </p>
          {tablet ? (
            <button
              disabled={
                !c?.online || !c.validJoinLink || c.joining || !!c.session
              }
              onClick={() => action(() => c?.requestJoin())}
            >
              Request to join
            </button>
          ) : (
            <>
              <button
                disabled={wrongHostOrigin || !c?.online || !!c.session}
                onClick={() => action(() => c?.create())}
              >
                Create session
              </button>
              {c?.pending && (
                <span>
                  Tablet requests access.{" "}
                  <button onClick={() => action(() => c.approve())}>
                    Approve
                  </button>
                  <button onClick={() => action(() => c.reject())}>
                    Reject
                  </button>
                </span>
              )}
            </>
          )}
        </section>
      )}
      {!tablet ? (
        <section>
          {qr && (
            <img alt="Pairing QR code" width="220" height="220" src={qr} />
          )}
          {link && (
            <a data-testid="pairing-link" href={link}>
              Open tablet pairing link
            </a>
          )}
          <p>
            Keep the paired host tab open at https://localhost:5190/. Use the
            combined extension's Pick frame button on YouTube.
          </p>
          <button
            disabled={!lastFailed.current || !c?.ready}
            onClick={() => void retry.current()}
          >
            Retry failed capture
          </button>
        </section>
      ) : (
        <section className="notebook" aria-label="Tablet notebook">
          <div className="notebook-toolbar" aria-label="Notebook toolbar">
            <nav aria-label="Notebook page navigation">
              <button
                disabled={
                  !book ||
                  writing ||
                  backupBusy ||
                  exporting ||
                  backgroundSaving
                }
                onClick={() => void openReset()}
              >
                Reset Notebook
              </button>
              <label>
                New slides: extra writing area{" "}
                <select
                  aria-label="Default extra writing area for new slides"
                  value={defaultExtraArea ? "on" : "off"}
                  disabled={backupBusy || exporting || writing}
                  onChange={(e) =>
                    changeDefaultExtraArea(e.target.value === "on")
                  }
                >
                  <option value="on">On</option>
                  <option value="off">Off</option>
                </select>
              </label>
              {page && (
                <label>
                  Extra writing area —{" "}
                  <select
                    aria-label="Extra writing area"
                    value={page.extraWritingArea === false ? "off" : "on"}
                    disabled={
                      writing || backupBusy || exporting || backgroundSaving
                    }
                    onChange={(e) =>
                      void changeExtraArea(e.target.value === "on")
                    }
                  >
                    <option value="on">On</option>
                    <option value="off">Off</option>
                  </select>
                </label>
              )}
              {page && (
                <label>
                  Page background{" "}
                  <select
                    aria-label="Page background"
                    value={page.background ?? "ruled"}
                    disabled={
                      writing || backupBusy || backgroundSaving || exporting
                    }
                    onChange={(e) =>
                      void changeBackground(e.target.value as "ruled" | "blank")
                    }
                  >
                    <option value="ruled">Ruled</option>
                    <option value="blank">Blank</option>
                  </select>
                </label>
              )}
              <button
                disabled={writing || backupBusy || pageIndex <= 0}
                onClick={() => select(book!.pages[pageIndex - 1].id)}
              >
                Previous page
              </button>
              <strong data-testid="page-count" aria-live="polite">
                Page {pageIndex + 1} of {pageTotal}
              </strong>
              <button
                disabled={
                  writing || pageIndex < 0 || pageIndex >= pageTotal - 1
                }
                onClick={() => select(book!.pages[pageIndex + 1].id)}
              >
                Next page
              </button>
              <button
                disabled={
                  writing ||
                  backupBusy ||
                  !pageTotal ||
                  pageIndex === pageTotal - 1
                }
                onClick={() => select(book!.pages.at(-1)!.id)}
              >
                Latest slide
              </button>
              <button
                className="export-pdf"
                disabled={
                  !pageTotal ||
                  writing ||
                  backupBusy ||
                  exporting ||
                  backgroundSaving
                }
                aria-busy={exporting}
                onClick={() => void download()}
              >
                Export PDF
              </button>
            </nav>
            <p
              className="new-slide-notice"
              role="status"
              data-testid="new-slide-notice"
            >
              {newSlides
                ? `${newSlides} new slide${newSlides === 1 ? "" : "s"} saved. Your current page is unchanged; use Next page or Latest slide.`
                : pageTotal
                  ? "All slides saved locally. Use Previous and Next to review your notes."
                  : "Waiting for the first slide. Complete pairing above, then Pick frame on the laptop."}
            </p>
            <div
              className="export-feedback"
              role="status"
              data-testid="export-status"
            >
              <span>
                {!exporting &&
                !exportStatus.startsWith("Export failed:") &&
                pdfReady &&
                pdfReady.revision !== book?.modifiedAt
                  ? "Notebook changed since the last PDF. Export PDF again to include the latest slides and notes."
                  : exportStatus}
              </span>
              {pdfReady && (
                <a href={pdfReady.url} download="PickNote-Lecture-Notes.pdf">
                  Download PDF
                </a>
              )}
            </div>
            <div ref={setToolbar} />
          </div>
          {page ? (
            <InkSurface
              key={page.id}
              page={page}
              history={inkHistories.current.get(page.id, page.strokes)}
              disabled={backupBusy}
              toolbar={toolbar}
              flushRef={flushInk}
              onSave={saveInk}
              onPlace={savePlacement}
              onRendered={(id) => displayWaiters.current.get(id)?.()}
              onBusy={(v) => {
                writingRef.current = v;
                setWriting(v);
              }}
            />
          ) : (
            <div className="empty-notebook">
              Your captured slides will appear here.
            </div>
          )}
        </section>
      )}
      <details
        className="connection-details"
        open={!tablet || !c?.session ? true : undefined}
      >
        <summary>Connection and diagnostics</summary>
        {tablet && (
          <details>
            <summary>Notebook backup and recovery</summary>
            <button
              disabled={writing || backupBusy || backgroundSaving || exporting}
              onClick={() => void backup()}
            >
              Download editable backup
            </button>
            {backupDownload && (
              <a href={backupDownload.url} download={backupDownload.name}>
                Save editable backup
              </a>
            )}
            <label>
              Restore editable backup{" "}
              <input
                type="file"
                aria-label="Restore editable backup"
                accept=".json,application/json"
                disabled={
                  writing || backupBusy || backgroundSaving || exporting
                }
                onChange={(e) => {
                  const file = e.currentTarget.files?.[0];
                  e.currentTarget.value = "";
                  if (file) void restore(file);
                }}
              />
            </label>
            <p data-testid="backup-status">{backupStatus}</p>
            <p>
              Back up before changing Wi-Fi/IP or browser profile. PDFs are
              reading copies, not editable backups. Restore adds missing pages
              and refuses conflicting IDs.
            </p>
          </details>
        )}
        {tablet && page && (
          <p data-testid="page-metadata">{JSON.stringify(page.metadata)}</p>
        )}
        <nav>
          <button onClick={() => action(() => c?.signal.connect())}>
            Reconnect signaling
          </button>
          <button
            disabled={!c?.session || !c.online}
            onClick={() => void c?.peer.restart().catch((e) => log(String(e)))}
          >
            Reconnect peer
          </button>
          <button
            disabled={!c?.session || !c.online}
            onClick={() => action(() => c?.terminate())}
          >
            End session
          </button>
          <button disabled={!c?.ready} onClick={() => c?.peer.channel?.close()}>
            Interrupt connection
          </button>
        </nav>
        <details open>
          <summary>Measurements and diagnostics</summary>
          <pre data-testid="metrics">
            {JSON.stringify(measurements, null, 2)}
          </pre>
          <pre data-testid="logs">{logs.join("\n")}</pre>
        </details>
        <p>
          Local notebook: max 40 pages / 64 MiB image bytes; 2,000 strokes per
          page / 1,000,000 notebook points. Use one tablet editing tab. Wait for
          Saved before refreshing. No cloud backup. Pending strokes are not
          saved until lifted.
        </p>
      </details>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);

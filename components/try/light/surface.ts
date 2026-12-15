import type { Input, Output, render } from "./renderer";

/** Give each mount its own canvas. A transferred canvas cannot be reused on remount. */
export function mountLight(box: HTMLElement, host: HTMLElement, column?: HTMLElement | null) {
  const band = box === host;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const view = () => ({
    width: box.clientWidth,
    height: box.clientHeight,
    dpr: devicePixelRatio,
    column: column ? column.getBoundingClientRect().left / innerWidth : 0.45,
  });
  let canvas = document.createElement("canvas");
  let worker: Worker | undefined;
  let local: ReturnType<typeof render> | undefined;
  let visible = !band;
  let disposed = false;
  let stage = 0;
  let lift = 0;
  let tracking = false;
  const active = () => !document.hidden && visible;
  const sync = () => surface.send({ running: active(), paused: motion.matches || surface.paused });
  const surface = {
    ends: [] as [number, number][],
    paused: false,
    pause(value: boolean) {
      surface.paused = value;
      sync();
    },
    send(event: Input) {
      if (disposed) return;
      if ("stage" in event) ({ stage, lift } = event);
      if ("tracking" in event) tracking = event.tracking;
      if (worker) worker.postMessage(event);
      else local?.send(event);
    },
    resize: () => surface.send({ view: view() }),
    dispose() {
      if (disposed) return;
      disposed = true;
      worker?.terminate();
      local?.dispose();
      canvas.remove();
      seen?.disconnect();
      motion.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("pointermove", point);
    },
  };

  function point(event: PointerEvent) {
    if (!active() || motion.matches || surface.paused) return;
    const rect = box.getBoundingClientRect();
    surface.send({ pointer: [(event.clientX - rect.left) / rect.width - 0.5, (event.clientY - rect.top) / rect.height - 0.5] });
  }
  const showingFallback = () => !band && Number(getComputedStyle(host, "::before").opacity) > 0.1;
  function report(message: Output) {
    if (disposed) return;
    if (message === "ready") {
      // The static frame may have appeared while the worker compiled the shaders.
      if (!host.hasAttribute("data-warm") && showingFallback()) {
        host.setAttribute("data-warm", "");
        surface.send({ skipOpening: true });
        return;
      }
      host.dataset.ready = "";
    } else if (message === "lost") {
      if (band) delete host.dataset.ready;
      else host.dataset.ready = "flat";
      surface.dispose();
    } else surface.ends = message;
  }

  const seen = band ? new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }) : null;
  seen?.observe(box);
  motion.addEventListener("change", sync);
  document.addEventListener("visibilitychange", sync);
  window.addEventListener("pointermove", point, { passive: true });

  const init = () => {
    const warm = showingFallback();
    host.toggleAttribute("data-warm", warm);
    return { band, view: view(), warm };
  };
  async function fallback() {
    worker?.terminate();
    worker = undefined;
    try {
      const { render } = await import("./renderer");
      if (disposed) return;
      canvas.remove();
      canvas = document.createElement("canvas");
      box.append(canvas);
      local = render(canvas, init(), report);
      if (!local) return report("lost");
      local.send({ stage, lift });
      local.send({ tracking });
      sync();
    } catch {
      report("lost");
    }
  }

  try {
    box.append(canvas);
    if (canvas.transferControlToOffscreen && typeof Worker !== "undefined") {
      worker = new Worker(new URL("./fibres.worker.ts", import.meta.url));
      worker.onmessage = (event: MessageEvent<Output | "unsupported">) => {
        if (event.data === "unsupported") void fallback();
        else report(event.data);
      };
      worker.onerror = (event) => {
        event.preventDefault();
        void fallback();
      };
      const offscreen = canvas.transferControlToOffscreen();
      worker.postMessage({ ...init(), canvas: offscreen }, [offscreen]);
      sync();
    } else void fallback();
  } catch {
    void fallback();
  }
  return surface;
}

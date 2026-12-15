import { Fibres } from "./fibres";
import { poses, type View } from "./poses";

type Point = [number, number];
export type Input =
  | { view: View }
  | { stage: number; lift: number }
  | { running: boolean; paused: boolean }
  | { pointer: Point }
  | { tap: Point }
  | { choice: number | null }
  | { pluck: true }
  | { tracking: boolean }
  | { skipOpening: true };

export type Init = { view: View; band: boolean; warm: boolean };
export type Output = "ready" | "lost" | Point[];

/** The same scene runs in a worker or locally on browsers without canvas transfer. */
export function render(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  { view, band, warm }: Init,
  report: (message: Output) => void
) {
  let tracking = false;
  let ends: Point[] = [];
  const scene = poses(view, band);
  const light = new Fibres(canvas, scene, view.width, band, band ? undefined : (points) => {
    ends = points;
    if (tracking) report(points);
  });
  if (light.dead) return null;
  const lost = () => {
    light.stop();
    report("lost");
  };
  canvas.addEventListener("webglcontextlost", lost);
  if (warm) light.skipOpening();
  light.resize(view.width, view.height, view.dpr, scene);
  let ready = false;

  return {
    send(event: Input) {
      if ("running" in event) {
        light.paused = event.paused;
        if (!event.running) return light.stop();
        light.start();
        if (!ready) {
          ready = true;
          report("ready");
        }
      } else if ("skipOpening" in event) {
        light.skipOpening();
        report("ready");
      } else if ("view" in event) {
        const v = event.view;
        light.resize(v.width, v.height, v.dpr, poses(v, band));
      } else if ("stage" in event) light.follow(event.stage, event.lift);
      else if ("tracking" in event) {
        tracking = event.tracking;
        if (tracking) report(ends);
      } else if ("pointer" in event) light.point(...event.pointer);
      else if ("tap" in event) light.tap(...event.tap);
      else if ("choice" in event) light.choose(event.choice);
      else light.pluck();
    },
    dispose() {
      canvas.removeEventListener("webglcontextlost", lost);
      light.dispose();
    },
  };
}

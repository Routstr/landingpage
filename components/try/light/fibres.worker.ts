import { render, type Init, type Input, type Output } from "./renderer";

let scene: ReturnType<typeof render>;
self.onmessage = ({ data }: MessageEvent<(Init & { canvas: OffscreenCanvas }) | Input>) => {
  if ("canvas" in data) {
    scene = render(data.canvas, data, (result: Output) => self.postMessage(result));
    if (!scene) self.postMessage("unsupported");
  } else {
    scene?.send(data);
  }
};

"use client";

import { useEffect, useRef } from "react";
import { mountLight } from "@/components/try/light/surface";

/** A choice lights one of the lanes in the strip above the page. */
export function pulse() {
  window.dispatchEvent(new Event("routstr:pulse"));
}

export function Band() {
  const strip = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    const light = mountLight(el, el);
    let turn = 0;
    let fade = 0;
    const highlight = () => {
      light.send({ choice: turn++ % 4 });
      window.clearTimeout(fade);
      fade = window.setTimeout(() => light.send({ choice: null }), 700);
    };
    window.addEventListener("routstr:pulse", highlight);
    window.addEventListener("resize", light.resize);
    return () => {
      window.clearTimeout(fade);
      window.removeEventListener("routstr:pulse", highlight);
      window.removeEventListener("resize", light.resize);
      light.dispose();
    };
  }, []);

  return <div ref={strip} className="bd" aria-hidden="true" />;
}

"use client";

import * as React from "react";
import { useAnimationFrame, useInView } from "motion/react";

export type Frame = {
  g: CanvasRenderingContext2D;
  width: number;
  height: number;
  /** Milliseconds since the page started animating. */
  time: number;
  /** Seconds since the last frame, capped so a slow frame never makes things jump. */
  dt: number;
  /** True every few frames: the moment to read theme colours again. */
  repaint: boolean;
};

/**
 * Calls `draw` on every frame while the canvas is on screen. The canvas takes its size
 * from CSS and stays sharp on any display. Returns that size, or zeros before it is known.
 */
export function useCanvas(canvas: React.RefObject<HTMLCanvasElement | null>, draw: (frame: Frame) => void) {
  const [size, setSize] = React.useState({ width: 0, height: 0 });
  const seen = useInView(canvas);
  const frames = React.useRef(0);

  React.useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const watch = new ResizeObserver(() => setSize({ width: el.clientWidth, height: el.clientHeight }));
    watch.observe(el);
    return () => watch.disconnect();
  }, [canvas]);

  useAnimationFrame((time, delta) => {
    const el = canvas.current, g = el?.getContext("2d"), { width, height } = size;
    if (!seen || !el || !g || !width || !height) return;
    const sharp = Math.min(3, window.devicePixelRatio || 1);
    const w = Math.round(width * sharp), h = Math.round(height * sharp);
    if (el.width !== w || el.height !== h) Object.assign(el, { width: w, height: h });
    g.setTransform(sharp, 0, 0, sharp, 0, 0);
    g.clearRect(0, 0, width, height);
    draw({ g, width, height, time, dt: Math.min(0.034, delta / 1000), repaint: frames.current++ % 5 === 0 });
  });
  return size;
}

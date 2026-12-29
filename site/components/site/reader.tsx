"use client";

import * as React from "react";
import { animate, motion, type MotionValue, useMotionValue, useReducedMotion, useTransform } from "motion/react";

/**
 * The logo's character looks over the top edge of the prompt and reads it, line by line. It follows a pointer that
 * comes near, and ducks behind the edge with the prompt when someone copies it.
 */
export function Reader({ taken, onBack }: { taken: boolean; onBack: () => void }) {
  const calm = useReducedMotion();
  const face = React.useRef<SVGSVGElement>(null), watching = React.useRef(false), back = React.useRef(onBack);
  React.useEffect(() => { back.current = onBack; });
  // Where the pupils are, how far it has ducked, and how closed its eyes are.
  const x = useMotionValue(0), y = useMotionValue(1.5), duck = useMotionValue(0), lid = useMotionValue(0);
  const eyesX = useTransform(x, (v) => v * 0.55), eyesY = useTransform(y, (v) => v * 0.55), open = useTransform(lid, (v) => 1 - v);

  React.useEffect(() => {
    if (calm) { if (taken) back.current(); return; }
    let stop = false;
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const rest = (ms: number) => new Promise<void>((done) => {
      const timer = setTimeout(() => { timers.delete(timer); done(); }, ms);
      timers.add(timer);
    });
    // Waits for the time it takes, not for the animation: one that the pointer interrupts never says it has ended.
    const move = (value: MotionValue<number>, to: number, duration: number, ease: [number, number, number, number] = [0.4, 0, 0.3, 1]) => {
      if (!stop) animate(value, to, { duration, ease });
      return rest(duration * 1000);
    };

    async function read() {
      // It may have been on its way down when someone changed their mind.
      void move(duck, 0, 0.4);
      void move(lid, 0, 0.25);
      await rest(450);
      while (!stop) {
        for (let line = 0; line < 3 && !stop; line++) {
          if (watching.current) { await rest(400); continue; }
          void move(y, 0.8 + line * 0.7, 0.25);
          await move(x, -2.6, 0.28);
          if (!watching.current) await move(x, 2.6, 0.95);
        }
        await move(lid, 1, 0.09);
        await move(lid, 0, 0.14);
        await rest(1400);
      }
    }
    async function take() {
      await move(duck, 30, 0.32, [0.5, 0, 0.8, 0.4]);
      if (stop) return;
      lid.set(0.55); // It comes back up looking pleased.
      await rest(520);
      await move(duck, 0, 0.55, [0.2, 0, 0.1, 1]);
      await rest(900);
      await move(lid, 0, 0.25);
      if (!stop) back.current();
    }
    void (taken ? take() : read());
    return () => { stop = true; timers.forEach(clearTimeout); for (const value of [x, y, duck, lid]) value.stop(); };
  }, [calm, taken, x, y, duck, lid]);

  React.useEffect(() => {
    if (calm) return;
    let timer: ReturnType<typeof setTimeout>;
    const look = (e: PointerEvent) => {
      const box = face.current?.getBoundingClientRect();
      if (!box) return;
      const dx = e.clientX - box.left - box.width / 2, dy = e.clientY - box.top - box.height / 2, far = Math.hypot(dx, dy);
      if (far > 340) return;
      watching.current = true;
      animate(x, (dx / Math.max(60, far)) * 3, { duration: 0.2, ease: "easeOut" });
      animate(y, (dy / Math.max(60, far)) * 3, { duration: 0.2, ease: "easeOut" });
      clearTimeout(timer);
      timer = setTimeout(() => { watching.current = false; }, 900);
    };
    addEventListener("pointermove", look, { passive: true });
    return () => { removeEventListener("pointermove", look); clearTimeout(timer); };
  }, [calm, x, y]);

  const blink = { scaleY: open, transformOrigin: "22px 18px", transformBox: "view-box" } as const;
  return (
    <div aria-hidden className="pointer-events-none h-7 overflow-hidden pl-5">
      <motion.svg ref={face} viewBox="0 0 44 44" width="44" height="44" className="text-visitor" style={{ y: duck }}>
        <circle cx="22" cy="22" r="20" fill="currentColor" />
        <motion.g style={{ x: eyesX, y: eyesY }}>
          <motion.g style={blink}><circle cx="15.5" cy="18" r="5" fill="#fff" /><circle cx="28.5" cy="18" r="5" fill="#fff" /></motion.g>
          <motion.g style={{ x, y }}><motion.g style={blink}><circle cx="15.5" cy="18" r="2.5" fill="#171717" /><circle cx="28.5" cy="18" r="2.5" fill="#171717" /></motion.g></motion.g>
        </motion.g>
      </motion.svg>
    </div>
  );
}

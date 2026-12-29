"use client";

import * as React from "react";
import { flushSync } from "react-dom";
import { animate, motion, useMotionValue, useReducedMotion, useSpring, useTransform, type MotionValue } from "motion/react";

import { cn } from "@/lib/utils";

const TRAVEL = 44; // how far the sun rolls, in pixels
const INK = "#171717";

type ThemeSwitchProps = Omit<React.ComponentProps<"button">, "onChange" | "children"> & {
  /** True in dark mode. */
  checked: boolean;
  onCheckedChange: (dark: boolean) => void;
  /** Spread the new theme across the page from the switch. Browsers that can't do this just switch. */
  reveal?: boolean;
};

/**
 * A sun that rolls over and falls asleep as the moon. Tap it, or drag it across the sky.
 * It watches the pointer by day, and opens one eye at night if you come close.
 */
function ThemeSwitch({ checked, onCheckedChange, reveal = true, className, ...props }: ThemeSwitchProps) {
  const button = React.useRef<HTMLButtonElement>(null);
  const grab = React.useRef<{ from: number; x: number; moved: boolean } | null>(null);
  const calm = useReducedMotion();
  const [near, setNear] = React.useState(false);

  // Everything below follows one number: 0 is noon, 1 is midnight.
  const night = useMotionValue(checked ? 1 : 0);
  const x = useTransform(night, [0, 1], [0, TRAVEL]);
  const roll = useTransform(night, [0, 1], [0, 360]);
  const sky = useTransform(night, [0, 1], ["#c9e2ff", "#1c2342"]);
  const face = useTransform(night, [0.2, 0.8], ["#ffc42e", "#dde2f1"]);
  const rays = useTransform(night, [0, 0.5], [1, 0]);
  const raySize = useTransform(rays, [0, 1], [0.75, 1]);
  const moon = useTransform(night, [0.5, 1], [0, 1]);
  const cloudX = useTransform(night, [0, 0.8], [0, 16]);
  const starsY = useTransform(night, [0.3, 1], [8, 0]);

  const settle = React.useCallback((dark: boolean) => {
    if (calm) night.jump(dark ? 1 : 0);
    else animate(night, dark ? 1 : 0, { type: "spring", stiffness: 130, damping: 23 }); // rolls to a stop, no bounce
  }, [night, calm]);
  React.useEffect(() => settle(checked), [checked, settle]);

  const change = (dark: boolean) => {
    settle(dark);
    if (dark === checked) return;
    if (reveal && !calm && button.current) spread(button.current, () => onCheckedChange(dark));
    else onCheckedChange(dark);
  };

  return (
    <motion.button
      ref={button} type="button" role="switch" aria-checked={checked} aria-label="Dark mode" data-slot="theme-switch"
      style={{ backgroundColor: sky }}
      className={cn("relative h-11 w-22 shrink-0 cursor-pointer touch-pan-y select-none rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50", className)}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        night.stop();
        grab.current = { from: night.get(), x: e.clientX, moved: false };
      }}
      onPointerMove={(e) => {
        const g = grab.current;
        if (!g) return;
        const by = (e.clientX - g.x) / TRAVEL;
        if (Math.abs(by) > 0.1) g.moved = true;
        if (g.moved) night.set(Math.min(1, Math.max(0, g.from + by)));
      }}
      onPointerCancel={() => { grab.current = null; settle(checked); }}
      onPointerEnter={() => setNear(true)} onPointerLeave={() => setNear(false)}
      onClick={() => {
        const dragged = grab.current?.moved;
        grab.current = null;
        change(dragged ? night.get() > 0.5 : !checked);
      }}
      {...(props as React.ComponentProps<typeof motion.button>)}
    >
      <svg viewBox="0 0 88 44" className="absolute inset-0 size-full overflow-visible" aria-hidden>
        <motion.g style={{ x: cloudX, opacity: rays }} fill="#fff">
          <path d="M55 29a5 5 0 0 1 .6-10 7.5 7.5 0 0 1 14.2-1.3A5.7 5.7 0 0 1 74 29Z" />
        </motion.g>
        <motion.g style={{ y: starsY, opacity: moon }} fill="#fff">
          {[[17, 14, 2.6], [30, 27, 3.4], [14, 30, 1.8], [39, 12, 1.7]].map(([cx, cy, r], i) => (
            <motion.path
              key={i} d={`M${cx} ${cy - r}Q${cx} ${cy} ${cx + r} ${cy}Q${cx} ${cy} ${cx} ${cy + r}Q${cx} ${cy} ${cx - r} ${cy}Q${cx} ${cy} ${cx} ${cy - r}Z`}
              animate={calm ? undefined : { opacity: [1, 0.35, 1] }} transition={{ duration: 2.4, repeat: Infinity, delay: i * 0.7 }}
            />
          ))}
        </motion.g>
        {checked && !calm && [0, 1].map((i) => (
          <motion.text
            key={i} x={44} y={16} fontSize={9} fontWeight={700} fill="#dde2f1"
            initial={{ opacity: 0 }} animate={{ opacity: [0, 0.9, 0], x: [4, -3, 1], y: [4, -5, -13], scale: [0.6, 1, 1.2] }}
            transition={{ duration: 2.6, delay: 0.9 + i * 1.3, repeat: Infinity, ease: "easeOut" }}
          >
            z
          </motion.text>
        ))}
        <motion.g style={{ x }}>
          <g transform="translate(22 22)">
            <motion.g style={{ rotate: roll }}>
              <circle r={20} fill="none" /> {/* keeps the middle of the roll in the middle of the sun */}
              <motion.g style={{ opacity: rays, scale: raySize }} stroke="#ffb300" strokeWidth={2.6} strokeLinecap="round">
                {Array.from({ length: 10 }, (_, i) => <path key={i} d="M0 -16.5v-2.2" transform={`rotate(${i * 36})`} />)}
              </motion.g>
              <motion.circle r={13.5} style={{ fill: face }} />
              <motion.g style={{ opacity: moon }} fill="#c3cae0">
                <circle cx={7.5} cy={-7} r={2.4} /><circle cx={-9} cy={3.5} r={1.7} /><circle cx={5.5} cy={9} r={1.5} />
              </motion.g>
              <Face night={night} button={button} peek={near && checked} />
            </motion.g>
          </g>
        </motion.g>
      </svg>
    </motion.button>
  );
}

/** Awake by day, asleep by night. */
function Face({ night, button, peek }: { night: MotionValue<number>; button: React.RefObject<HTMLButtonElement | null>; peek: boolean }) {
  const calm = useReducedMotion();
  const lookX = useSpring(0, { stiffness: 220, damping: 30 }), lookY = useSpring(0, { stiffness: 220, damping: 30 });
  const awake = useTransform(night, [0.45, 0.75], [1, 0]);
  const asleep = useTransform(night, [0.65, 0.85], [0, 1]);

  React.useEffect(() => {
    const watch = (e: PointerEvent) => {
      const box = button.current?.getBoundingClientRect();
      if (!box) return;
      const dx = e.clientX - box.left - 22 - night.get() * TRAVEL, dy = e.clientY - box.top - 22, far = Math.max(40, Math.hypot(dx, dy));
      lookX.set((dx / far) * 1.6);
      lookY.set((dy / far) * 1.6);
    };
    window.addEventListener("pointermove", watch, { passive: true });
    return () => window.removeEventListener("pointermove", watch);
  }, [button, night, lookX, lookY]);

  const eye = (cx: number) => (
    <>
      <circle cx={cx} cy={-1.5} r={3.6} fill="#fff" />
      <motion.circle cx={cx} cy={-1.5} r={2} fill={INK} style={{ x: lookX, y: lookY }} />
    </>
  );
  const middle = { transformBox: "fill-box", transformOrigin: "center" } as const;
  return (
    <g strokeLinecap="round" fill="none">
      <motion.g style={{ scaleY: awake, ...middle }}>
        <motion.g
          style={middle} animate={calm ? undefined : { scaleY: [1, 0.1, 1] }}
          transition={{ duration: 0.2, repeat: Infinity, repeatDelay: 3.7 }}
        >
          {eye(-4.2)}{eye(4.2)}
        </motion.g>
      </motion.g>
      <motion.g style={{ opacity: asleep }} stroke={INK} strokeWidth={1.5}>
        <motion.path d="M-7 -1.5q2.8 2.8 5.6 0" animate={{ opacity: peek ? 0 : 1 }} transition={{ duration: 0.15 }} />
        <path d="M1.4 -1.5q2.8 2.8 5.6 0" />
        <motion.g stroke="none" initial={false} animate={{ scaleY: peek ? 1 : 0 }} transition={{ duration: 0.2 }} style={middle}>{eye(-4.2)}</motion.g>
      </motion.g>
      <path d="M-2.6 4.6q2.6 2.6 5.2 0" stroke={INK} strokeWidth={1.5} />
    </g>
  );
}

/** Makes a change to the page and uncovers it as a growing circle around an element. */
function spread(from: HTMLElement, change: () => void) {
  if (!document.startViewTransition) return change();
  const box = from.getBoundingClientRect(), x = box.left + box.width / 2, y = box.top + box.height / 2;
  const reach = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  // The switch gets its own layer, so it keeps moving on top of the circle.
  const style = document.createElement("style");
  style.textContent = "::view-transition-group(*),::view-transition-old(*),::view-transition-new(*){animation:none;mix-blend-mode:normal}::view-transition-old(theme-switch){display:none}";
  document.head.append(style);
  from.style.setProperty("view-transition-name", "theme-switch");
  const transition = document.startViewTransition(() => flushSync(change));
  transition.ready.then(() => {
    document.documentElement.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${reach}px at ${x}px ${y}px)`] },
      { duration: 700, easing: "cubic-bezier(.4, 0, .2, 1)", fill: "both", pseudoElement: "::view-transition-new(root)" },
    );
  }, () => {});
  transition.finished.finally(() => {
    style.remove();
    from.style.removeProperty("view-transition-name");
  });
}

export { ThemeSwitch };

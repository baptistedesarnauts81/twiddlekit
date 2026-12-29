"use client";

import * as React from "react";
import { flushSync } from "react-dom";
import { animate, motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "motion/react";

import { cn } from "@/lib/utils";

type ThemeSwitchProps = Omit<React.ComponentProps<"button">, "onChange" | "children"> & {
  /** True in dark mode. */
  checked: boolean;
  onCheckedChange: (dark: boolean) => void;
  /** Sweep the new theme across the page, like the edge of a shadow. Browsers that can't do this just switch. */
  reveal?: boolean;
};

const SUN = "#f5a800", MOON = "#dde2f1";
const EASE = [0.45, 0, 0.2, 1] as [number, number, number, number];
const RAYS = Array.from({ length: 8 }, (_, i) => i * 45);

/** The sun and the moon standing still. The `dark` class of the page picks one, so the right one is there before any script runs. */
function Still({ id }: { id: string }) {
  return (
    <>
      <g className="dark:hidden" fill={SUN} stroke={SUN} strokeWidth={2.6} strokeLinecap="round">
        <circle cx={22} cy={22} r={8.5} stroke="none" />
        {RAYS.map((angle) => <path key={angle} d="M22 9.2v-3.6" transform={`rotate(${angle} 22 22)`} />)}
      </g>
      <g className="hidden dark:inline">
        <mask id={id}><rect width="44" height="44" fill="#fff" /><circle cx={28.5} cy={17} r={11} fill="#000" /></mask>
        <circle cx={22} cy={22} r={13} fill={MOON} mask={`url(#${id})`} />
      </g>
    </>
  );
}

const never = () => () => {};
/** False on the server and for the first moments in the browser after it, when `checked` can still be a guess. */
function useAwake() {
  const inBrowser = React.useSyncExternalStore(never, () => true, () => false);
  const [awake, setAwake] = React.useState(inBrowser);
  React.useEffect(() => {
    if (awake) return;
    let frame = requestAnimationFrame(() => { frame = requestAnimationFrame(() => setAwake(true)); });
    return () => cancelAnimationFrame(frame);
  }, [awake]);
  return awake;
}

/**
 * A sun that goes into eclipse until only a crescent moon is left.
 * The shadow leans in a little when the pointer comes close. Set its size with `className`, such as `size-16`.
 */
function ThemeSwitch({ checked, onCheckedChange, reveal = true, className, onClick, onPointerEnter, onPointerLeave, ...props }: ThemeSwitchProps) {
  const id = React.useId();
  const calm = useReducedMotion();
  const awake = useAwake();

  // The drawing follows two numbers. Night: 0 is noon, 1 is midnight. Lean: 1 while the pointer is over it.
  const night = useMotionValue(checked ? 1 : 0);
  const lean = useSpring(0, { stiffness: 170, damping: 27 }); // no bounce
  const shadowX = useTransform([night, lean], ([n, l]: number[]) => 46 - 17.5 * n - l * (11.5 - 14 * n));
  const shadowY = useTransform([night, lean], ([n, l]: number[]) => 2 + 15 * n + l * (9 - 10.5 * n));
  const size = useTransform(night, [0, 1], [8.5, 13]);
  const color = useTransform(night, [0, 1], [SUN, MOON]);
  const rays = useTransform(night, [0, 0.45], [1, 0]);
  const turn = useTransform(night, [0, 1], [0, 90]);

  React.useEffect(() => {
    // The server can't know the theme, so the first answer from the browser is not a change to show.
    if (calm || !awake) { night.jump(checked ? 1 : 0); return; }
    const run = animate(night, checked ? 1 : 0, { duration: 0.95, ease: EASE });
    return () => run.stop();
  }, [checked, night, calm, awake]);

  return (
    <button
      type="button" role="switch" aria-checked={checked} aria-label="Dark mode" data-slot="theme-switch"
      className={cn("block size-11 shrink-0 cursor-pointer select-none rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50", className)}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented) return;
        const change = () => onCheckedChange(!checked);
        if (reveal && !calm) sweep(e.currentTarget, !checked, change);
        else change();
      }}
      onPointerEnter={(e) => { onPointerEnter?.(e); if (e.pointerType === "mouse" && !calm) lean.set(1); }}
      onPointerLeave={(e) => { onPointerLeave?.(e); lean.set(0); }}
      {...props}
    >
      <svg viewBox="0 0 44 44" className="size-full" aria-hidden>
        {!awake ? <Still id={id} /> : (
          <>
            <mask id={id}>
              <rect width="44" height="44" fill="#fff" />
              <motion.circle cx={shadowX} cy={shadowY} r={11} fill="#000" />
            </mask>
            <g mask={`url(#${id})`}><motion.circle cx={22} cy={22} r={size} style={{ fill: color }} /></g>
            <g transform="translate(22 22)">
              <motion.g style={{ rotate: turn, scale: rays, opacity: rays }} stroke={SUN} strokeWidth={2.6} strokeLinecap="round">
                <circle r={18} fill="none" stroke="none" /> {/* keeps the middle of the turn in the middle of the sun */}
                {RAYS.map((angle) => <path key={angle} d="M0 -12.8v-3.6" transform={`rotate(${angle})`} />)}
              </motion.g>
            </g>
          </>
        )}
      </svg>
    </button>
  );
}

let latest: ViewTransition | undefined;

/** Makes a change to the page and uncovers it behind the edge of a huge round shadow. Night comes from the right, day from the left. */
function sweep(from: HTMLElement, dark: boolean, change: () => void) {
  if (!document.startViewTransition) return change();
  const w = window.innerWidth, h = window.innerHeight, r = Math.hypot(w, h) * 1.15;
  // The switch gets its own layer, so it keeps moving on top of the shadow.
  const style = document.createElement("style");
  style.textContent = "::view-transition-group(*),::view-transition-old(*),::view-transition-new(*){animation:none;mix-blend-mode:normal}::view-transition-old(theme-switch){display:none}";
  document.head.append(style);
  from.style.setProperty("view-transition-name", "theme-switch");
  let shadow: Animation | undefined;
  const transition = document.startViewTransition(() => flushSync(change));
  latest = transition;
  transition.ready.then(() => {
    shadow = document.documentElement.animate(
      { clipPath: [`circle(${r}px at ${dark ? w + r : -r}px ${h / 2}px)`, `circle(${r}px at ${w / 2}px ${h / 2}px)`] },
      { duration: 950, easing: `cubic-bezier(${EASE})`, fill: "both", pseudoElement: "::view-transition-new(root)" },
    );
  }, () => {});
  transition.finished.finally(() => {
    shadow?.cancel(); // or it would still hide part of the next change
    style.remove();
    if (latest === transition) from.style.removeProperty("view-transition-name");
  });
}

export { ThemeSwitch };

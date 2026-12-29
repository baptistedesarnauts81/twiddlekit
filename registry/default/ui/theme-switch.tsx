"use client";

import * as React from "react";
import { flushSync } from "react-dom";
import { animate, motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "motion/react";

import { cn } from "@/lib/utils";
import { withLabels } from "@/registry/default/lib/twiddlekit";

type ThemeSwitchLabels = {
  /** What the switch turns on, for screen readers. */
  name: string;
};
const LABELS: ThemeSwitchLabels = { name: "Dark mode" };

type ThemeSwitchProps = Omit<React.ComponentProps<"button">, "onChange" | "children"> & {
  /** True in dark mode. */
  checked: boolean;
  onCheckedChange: (dark: boolean) => void;
  /**
   * Sweep the new theme across the page, like the edge of a shadow. Browsers that can't do this just switch.
   * While you pull the switch, the page already has the new theme underneath, and gets the old one back if you let go early.
   */
  reveal?: boolean;
  labels?: Partial<ThemeSwitchLabels>;
};

const SUN = "var(--sun)", MOON = "var(--moon)"; // set on the button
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

/** What happens to the page while the switch is held. */
type Pull = {
  id: number; from: number;
  /** -1 pulls to the left, 1 to the right. 0 until it is clear. */
  way: -1 | 0 | 1;
  /** The theme it had, and how far it is on the way to the other one. */
  dark: boolean; at: number;
  speed: number; last: number; time: number;
  page: Sweep | null;
};

/**
 * A sun that goes into eclipse until only a crescent moon is left. Press it, or pull it sideways to drag the night across the page.
 * The shadow leans in a little when the pointer comes close. Set its size with `className`, such as `size-16`.
 * Its colours are two CSS variables: `className="[--sun:orange] [--moon:silver]"`.
 */
function ThemeSwitch({ checked, onCheckedChange, reveal = true, labels, className, onClick, onPointerEnter, onPointerLeave, onPointerDown, onPointerMove, onPointerUp, onPointerCancel, ...props }: ThemeSwitchProps) {
  const id = React.useId();
  const calm = useReducedMotion();
  const awake = useAwake();

  // The drawing follows two numbers. Night: 0 is noon, 1 is midnight. Lean: 1 while the pointer is over it.
  const night = useMotionValue(checked ? 1 : 0);
  const lean = useSpring(0, { stiffness: 170, damping: 27 }); // no bounce
  const shadowX = useTransform([night, lean], ([n, l]: number[]) => 46 - 17.5 * n - l * (11.5 - 14 * n));
  const shadowY = useTransform([night, lean], ([n, l]: number[]) => 2 + 15 * n + l * (9 - 10.5 * n));
  const size = useTransform(night, [0, 1], [8.5, 13]);
  const color = useTransform(night, (n) => (n <= 0 ? SUN : n >= 1 ? MOON : `color-mix(in srgb-linear, ${MOON} ${(n * 100).toFixed(1)}%, ${SUN})`));
  const rays = useTransform(night, [0, 0.45], [1, 0]);
  const turn = useTransform(night, [0, 1], [0, 90]);

  const pull = React.useRef<Pull | null>(null);
  const pulled = React.useRef(false); // the click that ends a pull is not a press
  React.useEffect(() => {
    // The server can't know the theme, so the first answer from the browser is not a change to show.
    if (calm || !awake) { night.jump(checked ? 1 : 0); return; }
    if (pull.current) return; // the hand decides
    const run = animate(night, checked ? 1 : 0, { duration: 0.95, ease: EASE });
    return () => run.stop();
  }, [checked, night, calm, awake]);
  React.useEffect(() => () => { pull.current?.page?.end(true); pull.current = null; }, []);

  const drag = (e: React.PointerEvent<HTMLButtonElement>) => {
    const p = pull.current;
    if (!p || p.id !== e.pointerId) return;
    const by = e.clientX - p.from;
    if (!p.way) {
      if (Math.abs(by) < 6) return;
      p.way = by < 0 ? -1 : 1; p.from += p.way * 6; pulled.current = true;
      night.stop(); lean.set(0);
      if (reveal) p.page = sweep(e.currentTarget, p.way, (on) => onCheckedChange(on !== p.dark), { y: e.clientY });
    }
    // At the edge of the window the new theme covers the page. From close to that edge, there is still some way to go.
    const room = Math.max(96, p.way < 0 ? p.from : window.innerWidth - p.from);
    p.at = Math.min(1, Math.max(0, ((e.clientX - p.from) * p.way) / room));
    p.speed = p.speed * 0.6 + (((e.clientX - p.last) * p.way) / Math.max(1, e.timeStamp - p.time)) * 0.4;
    p.last = e.clientX; p.time = e.timeStamp;
    night.set(p.dark ? 1 - p.at : p.at);
    p.page?.to(p.at);
  };
  const drop = (e: React.PointerEvent<HTMLButtonElement>) => {
    const p = pull.current;
    if (!p || p.id !== e.pointerId) return;
    if (!p.way) { pull.current = null; return; }
    if (e.type !== "pointerup") p.speed = 0;
    const on = p.speed > 0.4 || (p.at > 0.35 && p.speed > -0.4), left = on ? 1 - p.at : p.at;
    const duration = 0.3 + 0.55 * left;
    p.id = -1;
    p.page?.end(on, duration);
    animate(night, p.dark === on ? 0 : 1, {
      duration, ease: [0.3, 0, 0.2, 1],
      onComplete: () => { if (pull.current === p) pull.current = null; if (on && !p.page) onCheckedChange(!p.dark); },
    });
  };

  return (
    <button
      type="button" role="switch" aria-checked={checked} aria-label={withLabels(LABELS, labels).name} data-slot="theme-switch"
      className={cn("block size-11 shrink-0 cursor-pointer touch-pan-y select-none rounded-full outline-none [--moon:#dde2f1] [--sun:#f5a800] focus-visible:ring-[3px] focus-visible:ring-ring/50", className)}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented || pull.current || (e.detail && pulled.current)) return;
        const change = () => onCheckedChange(!checked);
        if (reveal && !calm) sweep(e.currentTarget, checked ? 1 : -1, change)?.end(true, 0.95, EASE);
        else change();
      }}
      onPointerDown={(e) => {
        onPointerDown?.(e);
        pulled.current = false;
        if (e.defaultPrevented || calm || !awake || pull.current || (e.pointerType === "mouse" && e.button)) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        pull.current = { id: e.pointerId, from: e.clientX, way: 0, dark: checked, at: 0, speed: 0, last: e.clientX, time: e.timeStamp, page: null };
      }}
      onPointerMove={(e) => { onPointerMove?.(e); drag(e); }}
      onPointerUp={(e) => { onPointerUp?.(e); drop(e); }}
      onPointerCancel={(e) => { onPointerCancel?.(e); drop(e); }}
      onLostPointerCapture={drop}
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

type Sweep = {
  /** Puts the edge of the shadow somewhere on its way, from 0 to 1. */
  to: (at: number) => void;
  /** Goes on to the end, or back to where it came from. Without a duration, at once. */
  end: (on: boolean, duration?: number, ease?: number[]) => void;
};

let latest: ViewTransition | undefined;

/**
 * Makes a change to the page and uncovers it behind the edge of a huge round shadow, which comes in from the right (-1) or from the left (1).
 * The page stands still until `end`. Returns null where the browser can't do it, after making the change.
 */
function sweep(from: HTMLElement, way: -1 | 1, change: (on: boolean) => void, hand?: { y: number }): Sweep | null {
  if (!document.startViewTransition) { if (!hand) change(true); return null; }
  const w = window.innerWidth, h = window.innerHeight, r = Math.hypot(w, h) * 1.15, y = hand?.y ?? h / 2;
  // The switch gets its own layer, so it keeps moving on top of the shadow.
  const style = document.createElement("style");
  style.textContent = "::view-transition-group(*),::view-transition-old(*),::view-transition-new(*){animation:none;mix-blend-mode:normal}::view-transition-old(theme-switch){display:none}";
  document.head.append(style);
  from.style.setProperty("view-transition-name", "theme-switch");

  // The edge is round, so the corners need a little more than the width of the window.
  const deep = Math.max(y, h - y), more = r - Math.sqrt(r * r - deep * deep);
  const edge = (at: number) => { const across = at * (w + more * at); return way < 0 ? w - across + r : across - r; };
  const circle = (x: number) => `circle(${r}px at ${x}px ${y}px)`;
  const options = { fill: "both", pseudoElement: "::view-transition-new(root)" } as const;
  let shadow: Animation | undefined, at = 0, ending: Parameters<Sweep["end"]> | undefined, state: "soon" | "on" | "over" = "soon";
  const back = () => {
    // Colours that fade when they change must not do so now: this page was never gone.
    style.textContent += "*,::before,::after{transition:none!important}";
    flushSync(() => change(false));
    void document.documentElement.offsetWidth;
    for (const fade of document.getAnimations()) if (fade instanceof CSSTransition) fade.finish();
  };
  const draw = () => {
    if (state === "over" && ending?.[0] === false) back(); // something else ended it early
    if (state !== "on") return;
    const last = shadow;
    if (!ending) {
      // Paused, so the page waits for the hand.
      shadow = document.documentElement.animate({ clipPath: [circle(edge(at)), circle(edge(at))] }, { ...options, duration: 1000 });
      shadow.pause();
    } else {
      const [on, duration = 0, ease = [0.3, 0, 0.2, 1]] = ending;
      shadow = document.documentElement.animate({ clipPath: [circle(edge(at)), circle(on ? (hand ? edge(1) : w / 2) : edge(0))] }, { ...options, duration: duration * 1000, easing: `cubic-bezier(${ease})` });
      if (!on) shadow.finished.then(() => { state = "soon"; back(); transition.skipTransition(); }, () => {});
    }
    last?.cancel();
  };
  const transition = document.startViewTransition(() => flushSync(() => change(true)));
  latest = transition;
  transition.ready.then(() => { state = "on"; draw(); }, () => { state = "over"; draw(); });
  transition.finished.finally(() => {
    state = "over";
    shadow?.cancel(); // or it would still hide part of the next change
    style.remove();
    if (latest === transition) from.style.removeProperty("view-transition-name");
  });
  return {
    to: (next) => { if (ending) return; at = next; draw(); },
    end: (...how) => { if (ending) return; ending = how; draw(); },
  };
}

export { ThemeSwitch, type ThemeSwitchLabels };

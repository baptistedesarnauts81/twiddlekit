"use client";

import * as React from "react";
import { AnimatePresence, motion, useAnimationFrame, useInView, useReducedMotion } from "motion/react";

import { cn } from "@/lib/utils";
import { withLabels, type ClassNames } from "@/registry/default/lib/twiddlekit";

/** `wait` is the time until `onConfirm` is finished, when it returns a promise. `ask` is for people who can't hold a button. */
type HoldState = "idle" | "hold" | "wait" | "done" | "ask";

type HoldToConfirmLabels = {
  /** Shown for a moment after a press that was too short. */
  hint: string;
  /** Shown to people who can't hold a button, such as with a screen reader. They press twice instead. */
  again: string;
  /** After the check. */
  done: string;
};
const LABELS: HoldToConfirmLabels = { hint: "Keep holding", again: "Press again to confirm", done: "Done" };

type HoldToConfirmContextValue = {
  state: HoldState;
  hint: boolean;
  /** True when a `Done` has the last word. Without one, the label stays. */
  ended: boolean;
  /** Counts the `Done` parts on the page. */
  count: React.Dispatch<React.SetStateAction<number>>;
  words: HoldToConfirmLabels;
};
const HoldToConfirmContext = React.createContext<HoldToConfirmContextValue | null>(null);
/** True in the copy of the words that is drawn in the liquid. An id or a ref only goes on the other one. */
const Wet = React.createContext(false);

function useHoldToConfirm() {
  const context = React.useContext(HoldToConfirmContext);
  if (!context) throw new Error("HoldToConfirm parts must be placed inside <HoldToConfirm>.");
  return context;
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** A screen reader on a phone sends a press along with its click. That one has no size, or on Android no pressure. */
const isVirtual = ({ width, height, pressure, pointerType }: React.PointerEvent) =>
  /Android/.test(navigator.userAgent) ? width <= 1 && height <= 1 && !pressure && pointerType === "mouse" : !width && !height;

const COLUMNS = 40;
const SPEED = 150; // how fast a wave travels, in pixels a second
const WEIGHT = 130; // how strongly the surface wants to be level again
const EDGE = 7; // px that the floating words keep from the top of the button
const LEAN = 7; // degrees a word may tilt

type Liquid = {
  /** How full the button is, from 0 to 1. */
  level: number;
  /** How far each part of the surface is from level, in pixels, and how fast it moves. */
  y: Float32Array; v: Float32Array;
  /** Where the finger is, from 0 to 1. */
  hand: number; pressed: number; drain: number;
};

/** A word on the water: how far it is from its place, in pixels, how far it tilts, in degrees, and how fast both change. */
type Float = { y: number; vy: number; tilt: number; vt: number };

type HoldToConfirmProps = Omit<React.ComponentProps<"button">, "onClick"> & {
  /** Called once the button is full. Return a promise to keep it full until that is finished. If it fails, the button drains. */
  onConfirm?: () => unknown;
  /** Milliseconds to hold. */
  duration?: number;
  /** Milliseconds before a finished button goes back to the start. Left out, it stays finished. */
  resetAfter?: number;
  labels?: Partial<HoldToConfirmLabels>;
  classNames?: ClassNames<"liquid" | "wave">;
};

/**
 * A button to hold. It fills with liquid while you press, and drains when you let go too soon.
 * Its colour is two CSS variables: `className="[--hold:var(--destructive)] [--hold-foreground:white]"`.
 */
function HoldToConfirmRoot({
  onConfirm, duration = 1300, resetAfter, labels, disabled, className, classNames, children, ref,
  onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onContextMenu, onKeyDown, onKeyUp, onBlur, ...props
}: HoldToConfirmProps) {
  const [state, setState] = React.useState<HoldState>("idle");
  const [hint, setHint] = React.useState(false);
  const [ends, count] = React.useState(0);
  const calm = useReducedMotion();
  const button = React.useRef<HTMLButtonElement>(null);
  React.useImperativeHandle(ref, () => button.current as HTMLButtonElement);
  const wet = React.useRef<HTMLSpanElement>(null), deep = React.useRef<HTMLSpanElement>(null);
  const seen = useInView(button);
  const liquid = React.useRef<Liquid>({ level: 0, y: new Float32Array(COLUMNS), v: new Float32Array(COLUMNS), hand: 0.5, pressed: 0, drain: 0 });
  const dry = React.useRef<HTMLSpanElement>(null), floats = React.useRef(new WeakMap<Element, Float>());
  const now = React.useRef<HoldState>("idle");
  const byKey = React.useRef(false), byHand = React.useRef(false);
  /** True until every word is back in its place. */
  const afloat = React.useRef(false);
  const timers = React.useRef<Partial<Record<"hint" | "ask" | "reset" | "hand", number>>>({});
  /** One timer for each purpose: a new one replaces the one before. */
  const later = (what: keyof typeof timers.current, run: () => void, after: number) => { clearTimeout(timers.current[what]); timers.current[what] = window.setTimeout(run, after); };
  const go = (next: HoldState) => { now.current = next; setState(next); };
  React.useEffect(() => { const all = timers.current; return () => Object.values(all).forEach((timer) => clearTimeout(timer)); }, []);

  const finish = async () => {
    setHint(false);
    byKey.current = false; // a button that is switched off now never hears the key come up
    go("wait");
    try {
      await onConfirm?.();
    } catch {
      go("idle");
      return;
    }
    go("done");
    if (resetAfter !== undefined) later("reset", () => go("idle"), resetAfter);
  };
  const press = (at: number) => {
    if (now.current !== "idle" && now.current !== "ask") return;
    liquid.current.hand = at;
    go("hold");
  };
  const release = () => {
    if (now.current !== "hold") return;
    go("idle");
    // A short press is someone who doesn't know yet: say what to do.
    if (liquid.current.level < 0.4) { setHint(true); later("hint", () => setHint(false), 1600); }
  };

  useAnimationFrame((time, delta) => {
    const l = liquid.current, el = button.current, dt = Math.min(0.034, delta / 1000);
    if (!el || !wet.current || !deep.current) return;
    const on = now.current, before = l.level;
    if (on === "hold") {
      if (el.disabled) { release(); return; }
      l.level = Math.min(1, l.level + dt / (duration / 1000));
      if (l.level === 1) void finish();
    } else if (on === "wait" || on === "done") l.level = 1;
    // It runs out fast at first and slower at the end, like any liquid.
    else l.level = Math.max(0, Math.sqrt(l.level) - dt * 1.75) ** 2;
    const still = l.level === before && (before === 0 || on === "done");
    if (still && !l.v.some((v) => Math.abs(v) > 0.4) && !afloat.current) { if (!l.level) wet.current.style.clipPath = deep.current.style.clipPath = "inset(100% 0 0)"; if (!seen || !l.level) return; }

    const width = el.clientWidth, height = el.clientHeight;
    l.pressed += ((on === "hold" ? 1 : 0) - l.pressed) * Math.min(1, dt * 10);
    l.drain += ((l.level < before ? 1 : 0) - l.drain) * Math.min(1, dt * 9);
    if (calm) { l.y.fill(0); l.v.fill(0); } else flow(l, width, dt, on);
    // Empty is just below the bottom edge and full just above the top one, so no wave shows in either.
    const surface = height + 7 - l.level * (height + 14), room = Math.min(1, l.level * 5, (1 - l.level) * 6);
    const swell = calm ? 0 : 1.5 * Math.max(l.pressed, l.drain), t = time / 1000;
    const line = (side: 1 | -1) => Array.from(l.y, (y, i) => {
      const f = i / (COLUMNS - 1), own = swell * (Math.sin(f * 8 * side + t * 4.2) + 0.5 * Math.sin(f * 14 * side - t * 2.9 + side));
      return surface + room * (own + (side > 0 ? y : -y * 0.5));
    });
    const shape = (points: number[]) => `path("M0 ${height + 1}${points.map((y, i) => `L${((i / (COLUMNS - 1)) * width).toFixed(1)} ${y.toFixed(2)}`).join("")}L${width} ${height + 1}Z")`;
    const top = line(1);
    wet.current.style.clipPath = shape(top);
    deep.current.style.clipPath = shape(line(-1));
    if (!calm) afloat.current = carry(dry.current!, wet.current, floats.current, top, height, dt);
  });

  const where = (e: React.PointerEvent) => { const box = e.currentTarget.getBoundingClientRect(); return { x: (e.clientX - box.left) / box.width, near: e.clientX > box.left - 24 && e.clientX < box.right + 24 && e.clientY > box.top - 24 && e.clientY < box.bottom + 24 }; };
  const context = React.useMemo(() => ({ state, hint, count, ended: state === "done" && ends > 0, words: withLabels(LABELS, labels) }), [state, hint, ends, labels]);
  const full = state === "wait" || state === "done";
  return (
    <HoldToConfirmContext.Provider value={context}>
      <button
        ref={button} type="button" data-slot="hold-to-confirm" data-state={state} disabled={disabled} aria-disabled={full || undefined} aria-live="polite"
        className={cn(
          "relative isolate inline-grid h-14 min-w-52 cursor-pointer touch-none select-none place-items-center overflow-hidden rounded-full bg-card inset-ring inset-ring-border px-7 text-[17px] font-medium text-card-foreground outline-none [--hold-foreground:var(--card)] [--hold:var(--visitor)] [-webkit-touch-callout:none]",
          "transition-transform duration-300 ease-out focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 aria-disabled:cursor-default data-[state=hold]:scale-[.97] motion-reduce:transition-none",
          className,
        )}
        onPointerDown={(e) => {
          onPointerDown?.(e);
          if (e.pointerType === "mouse" && e.button) return;
          if (isVirtual(e)) return; // the click that follows is what counts
          byHand.current = true;
          byKey.current = false;
          clearTimeout(timers.current.hand);
          e.currentTarget.setPointerCapture(e.pointerId);
          press(where(e).x);
        }}
        onPointerMove={(e) => {
          onPointerMove?.(e);
          if (now.current !== "hold" || byKey.current) return;
          const { x, near } = where(e), l = liquid.current;
          if (!near) { release(); return; }
          stroke(l, x, clamp((x - l.hand) * 900, -40, 40));
          l.hand = clamp(x, 0, 1);
        }}
        onPointerUp={(e) => { onPointerUp?.(e); release(); later("hand", () => { byHand.current = false; }, 500); }}
        onPointerCancel={(e) => { onPointerCancel?.(e); release(); byHand.current = false; }}
        onContextMenu={(e) => { onContextMenu?.(e); e.preventDefault(); }} // a long press on a phone
        onKeyDown={(e) => {
          onKeyDown?.(e);
          if (e.key !== " " && e.key !== "Enter") return;
          e.preventDefault();
          if (e.repeat) return;
          byKey.current = true;
          press(0.5);
        }}
        onKeyUp={(e) => {
          onKeyUp?.(e);
          if (e.key !== " " && e.key !== "Enter") return;
          e.preventDefault();
          byKey.current = false;
          release();
        }}
        onBlur={(e) => { onBlur?.(e); byKey.current = false; release(); }}
        onClick={() => {
          // A click without a finger or a key comes from a screen reader or another aid. It asks once more instead.
          if (byHand.current) { byHand.current = false; return; }
          if (now.current === "ask") { void finish(); return; }
          if (now.current !== "idle") return;
          go("ask");
          later("ask", () => { if (now.current === "ask") go("idle"); }, 6000);
        }}
        {...props}
      >
        <span ref={dry} className="col-start-1 row-start-1 grid place-items-center">{children}</span>
        <span ref={deep} data-slot="hold-to-confirm-wave" aria-hidden className={cn("absolute inset-0 bg-(--hold) opacity-30", classNames?.wave)} style={{ clipPath: "inset(100% 0 0)" }} />
        <span ref={wet} data-slot="hold-to-confirm-liquid" aria-hidden className={cn("absolute inset-0 grid place-items-center bg-(--hold) px-7 text-(--hold-foreground)", classNames?.liquid)} style={{ clipPath: "inset(100% 0 0)" }}>
          <Wet.Provider value>{children}</Wet.Provider>
        </span>
      </button>
    </HoldToConfirmContext.Provider>
  );
}

/** Moves the surface: the liquid wells up under the finger, waves cross the button, and a dip forms where it drains. */
function flow(l: Liquid, width: number, dt: number, on: HoldState) {
  const dx = width / (COLUMNS - 1), steps = Math.max(1, Math.ceil((SPEED * dt) / dx / 0.5)), h = dt / steps;
  const pull = (SPEED / dx) ** 2, drag = Math.exp(-(on === "done" ? 5 : 2.2) * h);
  for (let s = 0; s < steps; s++) {
    let mean = 0;
    for (let i = 0; i < COLUMNS; i++) {
      const left = l.y[Math.max(0, i - 1)], right = l.y[Math.min(COLUMNS - 1, i + 1)], off = (i / (COLUMNS - 1) - l.hand) * width;
      const push = (l.drain * 640 - l.pressed * 640) * Math.exp(-((off / 26) ** 2));
      l.v[i] = (l.v[i] + (pull * (left + right - 2 * l.y[i]) - WEIGHT * l.y[i] + push) * h) * drag;
    }
    for (let i = 0; i < COLUMNS; i++) mean += (l.y[i] += l.v[i] * h) / COLUMNS;
    for (let i = 0; i < COLUMNS; i++) l.y[i] = clamp(l.y[i] - mean, -9, 9);
  }
}

/** Drags the surface sideways: it rises ahead of the finger and sinks behind it. */
function stroke(l: Liquid, at: number, power: number) {
  for (let i = 0; i < COLUMNS; i++) {
    const d = (i / (COLUMNS - 1) - at) / 0.1;
    l.v[i] -= power * d * Math.exp(-d * d) * 2.3;
  }
}

/**
 * Lets the words float. One lies still until the liquid reaches it, then rides on it: up to the top of the button,
 * over every wave, and tilted the way the surface is under it. Says if any of them is still on its way.
 */
function carry(dry: Element, wet: Element, floats: WeakMap<Element, Float>, top: number[], height: number, dt: number) {
  const box = dry.parentElement!.getBoundingClientRect(), copies = wet.querySelectorAll<HTMLElement>("[data-float]");
  const words = Array.from(dry.querySelectorAll<HTMLElement>("[data-float]"), (el) => ({ el, at: el.getBoundingClientRect(), tall: el.offsetHeight }));
  const level = (x: number) => { const at = clamp((x - box.left) / box.width, 0, 1) * (COLUMNS - 1), i = Math.min(COLUMNS - 2, Math.floor(at)); return top[i] + (top[i + 1] - top[i]) * (at - i); };
  let busy = false;
  words.forEach(({ el, at, tall }, n) => {
    const half = tall * 0.3, middle = (at.left + at.right) / 2, wide = Math.max(at.width, 24), here = (level(middle - wide / 3) + level(middle) + level(middle + wide / 3)) / 3 - height / 2;
    const slope = (level(middle + wide / 2) - level(middle - wide / 2)) / ((wide / box.width) * (dry.parentElement as HTMLElement).clientWidth);
    // Under water there is nothing left to float on, so it sinks back to its place.
    const wetted = clamp((half - here) / half, 0, 1) * clamp((here + height / 2 + 6) / 10, 0, 1);
    // It lies a third deep, like something light.
    const y = Math.max(-(height / 2 - half - EDGE), Math.min(0, here - half * 0.4)) * wetted, tilt = clamp((Math.atan(slope) * 180) / Math.PI, -LEAN, LEAN) * wetted;
    const f = floats.get(el) ?? { y, vy: 0, tilt, vt: 0 };
    floats.set(el, f);
    for (let k = 0; k < 2; k++) {
      f.vy += ((y - f.y) * 26 * 26 - 52 * f.vy) * (dt / 2); f.y += f.vy * (dt / 2);
      f.vt += ((tilt - f.tilt) * 15 * 15 - 30 * f.vt) * (dt / 2); f.tilt += f.vt * (dt / 2);
    }
    if (!y && !tilt && Math.abs(f.y) < 0.02 && Math.abs(f.tilt) < 0.02) Object.assign(f, { y: 0, vy: 0, tilt: 0, vt: 0 });
    else busy = true;
    const transform = f.y || f.tilt ? `translateY(${f.y.toFixed(2)}px) rotate(${f.tilt.toFixed(2)}deg)` : "";
    el.style.transform = transform;
    if (copies[n]) copies[n].style.transform = transform;
  });
  return busy;
}

/* ---------- words ---------- */

/** Makes every word, and everything else in a label, a thing that floats by itself. */
function float(children: React.ReactNode) {
  const isText = (child: unknown) => typeof child === "string" || typeof child === "number";
  // "Pay ${total}" comes as two pieces of text, and is one.
  const pieces = React.Children.toArray(children).reduce<React.ReactNode[]>((all, child) => {
    if (isText(child) && isText(all[all.length - 1])) all[all.length - 1] = `${all[all.length - 1]}${child}`;
    else all.push(child);
    return all;
  }, []);
  return pieces.map((piece, n) => isText(piece)
    ? <span key={n}>{`${piece}`.split(/(\s+)/).map((word, i) => (word.trim() ? <span key={i} data-float className="inline-block">{word}</span> : word))}</span>
    : <span key={n} data-float className="inline-flex items-center">{piece}</span>);
}

const EASE = [0.3, 0, 0.1, 1] as [number, number, number, number];

/** One set of words. The next one comes up from below as this one leaves. */
function Words({ show, className, children, id, ref, ...props }: React.ComponentProps<"span"> & { show: boolean }) {
  const wet = React.useContext(Wet);
  const calm = useReducedMotion();
  return (
    <AnimatePresence initial={false}>
      {show && (
        <motion.span
          className="col-start-1 row-start-1" transition={{ duration: calm ? 0 : 0.32, ease: EASE }}
          initial={{ y: "70%", opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: "-70%", opacity: 0 }}
        >
          <span id={wet ? undefined : id} ref={wet ? undefined : ref} className={cn("flex items-center gap-2.5 whitespace-nowrap", className)} {...props}>{float(children)}</span>
        </motion.span>
      )}
    </AnimatePresence>
  );
}

type LabelProps = React.ComponentProps<"span"> & {
  /** In place of the text in `labels`, when it needs more than words. */
  hint?: React.ReactNode;
  /** Shown while `onConfirm` is still busy. */
  wait?: React.ReactNode;
  /** In place of the text in `labels`. */
  again?: React.ReactNode;
  classNames?: ClassNames<"hint" | "wait" | "again">;
};

/** What the button does. Its children are drawn twice, once dry and once wet, so keep them presentational. */
function HoldToConfirmLabel({ hint: short, wait, again, id, ref, className, classNames, children, ...rest }: LabelProps) {
  const { state, hint, ended, words } = useHoldToConfirm();
  const shown = ended ? null : state === "ask" ? "again" : state === "wait" && wait ? "wait" : hint ? "hint" : "label";
  return (
    <span className="col-start-1 row-start-1 grid place-items-center">
      <Words data-slot="hold-to-confirm-label" id={id} ref={ref} show={shown === "label"} className={className} {...rest}>{children}</Words>
      <Words data-slot="hold-to-confirm-hint" show={shown === "hint"} className={cn(className, classNames?.hint)} {...rest}>{short ?? words.hint}</Words>
      <Words data-slot="hold-to-confirm-wait" show={shown === "wait"} className={cn(className, classNames?.wait)} {...rest}><span className="animate-pulse motion-reduce:animate-none">{wait}</span></Words>
      <Words data-slot="hold-to-confirm-again" show={shown === "again"} className={cn(className, classNames?.again)} {...rest}>{again ?? words.again}</Words>
    </span>
  );
}

/** What it says when it is done. The check draws itself. Without this part, the label stays. */
function HoldToConfirmDone({ children, classNames, ...props }: React.ComponentProps<"span"> & { classNames?: ClassNames<"check"> }) {
  const { ended, count, words } = useHoldToConfirm();
  React.useEffect(() => { count((n) => n + 1); return () => count((n) => n - 1); }, [count]);
  const calm = useReducedMotion();
  return (
    <span className="col-start-1 row-start-1 grid place-items-center">
      <Words data-slot="hold-to-confirm-done" show={ended} {...props}>
        <svg data-slot="hold-to-confirm-done-check" className={classNames?.check} viewBox="0 0 20 20" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <motion.path d="M3.5 10.8l4.3 4.2 8.7-9.6" initial={{ pathLength: calm ? 1 : 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.35, delay: 0.14, ease: "easeOut" }} />
        </svg>
        {children === undefined ? words.done : children}
      </Words>
    </span>
  );
}

const HoldToConfirm = Object.assign(HoldToConfirmRoot, { Label: HoldToConfirmLabel, Done: HoldToConfirmDone });

export { HoldToConfirm, HoldToConfirmLabel, HoldToConfirmDone, type HoldToConfirmLabels };

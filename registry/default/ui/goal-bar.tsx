"use client";

import * as React from "react";
import { motion, useAnimationFrame, useInView, useMotionValueEvent, useReducedMotion, useSpring, useTransform, type MotionValue } from "motion/react";

import { cn } from "@/lib/utils";

type GoalBarContextValue = {
  value: number;
  goal: number;
  /** True once the liquid is at the goal. */
  reached: boolean;
  /** The value as it pours in. The liquid and the number both follow it, so they always agree. */
  level: MotionValue<number>;
  print: (value: number) => string;
  titleId: string;
};
const GoalBarContext = React.createContext<GoalBarContextValue | null>(null);
/** True for the second, wet copy of what is in the tank. */
const WetContext = React.createContext(false);

function useGoalBar() {
  const context = React.useContext(GoalBarContext);
  if (!context) throw new Error("GoalBar parts must be placed inside <GoalBar>.");
  return context;
}

/** Seconds a drop takes to reach the liquid. The level starts to rise when it lands. */
const FALL = 0.42;
/** How far up the tank the goal is. The rest is room to go past it. */
const GOAL_AT = 0.8;
const heightOf = (value: number, goal: number) => Math.min(1.14, Math.max(0, goal > 0 ? value / goal : 0)) * GOAL_AT;

type GoalBarProps = React.ComponentProps<"div"> & {
  value: number;
  goal: number;
  locale?: string;
  /** Any `Intl.NumberFormat` options, such as `{ style: "currency", currency: "EUR" }`. */
  format?: Intl.NumberFormatOptions;
};

/**
 * A goal that fills with liquid. The closer it gets, the calmer the liquid.
 * Its colour is one CSS variable: `className="[--goal:var(--chart-1)]"`.
 */
function GoalBarRoot({ value, goal, locale = "en-US", format, className, children, ...props }: GoalBarProps) {
  const calm = useReducedMotion();
  const titleId = React.useId();
  const level = useSpring(value, { stiffness: 36, damping: 12 }); // settles without overshoot
  const latest = React.useRef(value);
  React.useEffect(() => {
    latest.current = value;
    if (calm) { level.jump(value); return; }
    if (value <= level.get()) { level.set(value); return; }
    // Not cancelled by the next change, or a value that changes all the time would never rise.
    // By the time the drop lands, the value may have gone down again.
    window.setTimeout(() => level.set(Math.min(value, latest.current)), FALL * 1000);
  }, [value, level, calm]);

  // The goal counts as reached when the liquid gets there, not while the drop is still falling.
  const [poured, setPoured] = React.useState(value);
  useMotionValueEvent(level, "change", (now) => {
    const line = goal * 0.995;
    if (now === value || now >= line !== poured >= line) setPoured(now);
  });
  const reached = goal > 0 && value >= goal && poured >= goal * 0.995;
  const context = React.useMemo(() => {
    const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 0, ...format });
    return { value, goal, reached, level, titleId, print: (n: number) => number.format(n) };
  }, [value, goal, reached, level, titleId, locale, format]);
  return (
    <GoalBarContext.Provider value={context}>
      <div
        data-slot="goal-bar" data-reached={reached}
        role="progressbar" aria-labelledby={titleId} aria-valuemin={0} aria-valuemax={goal} aria-valuenow={Math.min(value, goal)} aria-valuetext={`${context.print(value)} of ${context.print(goal)}`}
        className={cn(
          "w-full max-w-[360px] select-none overflow-hidden rounded-3xl border bg-card text-card-foreground",
          // Mixed with the text colour, so the words on it stay readable on light and dark cards.
          "[--goal-reached:color-mix(in_oklab,var(--sale)_64%,var(--foreground))] [--goal:var(--visitor)]",
          className,
        )}
        {...props}
      >
        {children}
      </div>
    </GoalBarContext.Provider>
  );
}

/* ---------- tank ---------- */

const COLUMNS = 56;
const SPEED = 190; // how fast a wave travels, in pixels a second
const WEIGHT = 95; // how strongly the surface wants to be level again
const HIGHEST = 13; // no wave gets taller than this

const DROPS = 4; // how many can be in the air at once

type Drop = { x: number; size: number; age: number; landed: boolean };
type Water = { y: Float32Array; v: Float32Array; drops: (Drop | null)[]; made: number; hand: { x: number; y: number; at: number } | null; calm: number };

/**
 * Holds the liquid. Everything inside is shown twice, once dry and once under the surface,
 * so words change colour exactly where the liquid covers them. Give it a height with `className`.
 */
function GoalBarTank({ className, children, onPointerMove, onPointerLeave, ...props }: React.ComponentProps<"div">) {
  const { value, goal, reached, level } = useGoalBar();
  const still = useReducedMotion();
  const tank = React.useRef<HTMLDivElement>(null);
  const front = React.useRef<HTMLDivElement>(null);
  const back = React.useRef<HTMLDivElement>(null);
  const beads = React.useRef<HTMLDivElement>(null);
  const water = React.useRef<Water>({ y: new Float32Array(COLUMNS), v: new Float32Array(COLUMNS), drops: Array(DROPS).fill(null), made: 0, hand: null, calm: 0 });
  const seen = useInView(tank);

  const before = React.useRef(value);
  React.useEffect(() => {
    const more = value - before.current;
    before.current = value;
    if (more <= 0 || still) return;
    const { drops } = water.current, free = drops.indexOf(null);
    if (free < 0) return;
    const share = Math.min(1, more / goal / 0.2);
    // Each drop falls a little beside the one before.
    drops[free] = { x: 0.5 + 0.1 * Math.sin(water.current.made++ * 2.4), size: 5 + 7 * Math.sqrt(share), age: 0, landed: false };
  }, [value, goal, still]);

  useAnimationFrame((time, delta) => {
    const el = tank.current, w = water.current;
    if (!el || !front.current || !back.current || !beads.current || !seen) return;
    const width = el.clientWidth, height = el.clientHeight, dt = Math.min(0.034, delta / 1000);
    const full = heightOf(level.get(), goal), surface = height * (1 - full);
    // The swell dies down on the way to the goal. Once there, the liquid is flat.
    const goalCalm = Math.min(1, full / GOAL_AT);
    w.calm += (goalCalm - w.calm) * Math.min(1, dt * 2);

    fall(w, dt, height, surface, beads.current);
    if (still) { w.y.fill(0); w.v.fill(0); } else flow(w, width, dt);

    const swell = still ? 0 : 2.6 * (1 - w.calm) * Math.min(1, full * 12), t = time / 1000;
    const shape = (side: 1 | -1) => {
      let d = `M0 ${height + 1}`;
      for (let i = 0; i < COLUMNS; i++) {
        const f = i / (COLUMNS - 1), x = f * width;
        const own = swell * (Math.sin(f * 7 * side + t * 1.3) + 0.5 * Math.sin(f * 12 * side - t * 0.9 + side));
        d += `L${x.toFixed(1)} ${(surface + own + (side > 0 ? w.y[i] : -w.y[i] * 0.6)).toFixed(2)}`;
      }
      return `path("${d}L${width} ${height + 1}Z")`;
    };
    front.current.style.clipPath = shape(1);
    back.current.style.clipPath = shape(-1);
  });

  return (
    <div
      ref={tank} data-slot="goal-bar-tank" data-reached={reached}
      className={cn("group/tank relative isolate h-72 touch-pan-y overflow-hidden", className)}
      onPointerMove={(e) => {
        onPointerMove?.(e);
        const box = e.currentTarget.getBoundingClientRect(), w = water.current;
        const x = (e.clientX - box.left) / box.width, y = e.clientY - box.top, last = w.hand;
        w.hand = { x, y, at: e.timeStamp };
        if (!last || still || e.timeStamp - last.at > 120) return;
        // A hand moves the surface less the further it is from it.
        const near = Math.exp(-Math.abs(y - box.height * (1 - heightOf(level.get(), goal))) / 45);
        stroke(w, x, (x - last.x) * 620 * near);
      }}
      onPointerLeave={(e) => { onPointerLeave?.(e); water.current.hand = null; }}
      {...props}
    >
      <div className="absolute inset-0">{children}</div>
      <div ref={back} aria-hidden className={cn(LIQUID, "opacity-30")} style={{ clipPath: "inset(100% 0 0)" }} />
      <div ref={beads} aria-hidden className="pointer-events-none absolute inset-0">
        {Array.from({ length: DROPS }, (_, i) => <span key={i} className={cn(LIQUID, "right-auto bottom-auto -ml-3 -mt-3 size-6 rounded-full opacity-0")} />)}
      </div>
      <div ref={front} aria-hidden inert className={cn(LIQUID, "text-card")} style={{ clipPath: "inset(100% 0 0)" }}>
        <WetContext.Provider value={true}>{children}</WetContext.Provider>
      </div>
    </div>
  );
}
const LIQUID = "pointer-events-none absolute inset-0 bg-(--goal) transition-[background-color] duration-1000 group-data-[reached=true]/tank:bg-(--goal-reached)";

/** Lets the drops fall. A drop touches the surface after `FALL` seconds and is gone once it is fully under it. */
function fall(w: Water, dt: number, height: number, surface: number, beads: HTMLElement) {
  w.drops.forEach((d, i) => {
    const bead = beads.children[i] as HTMLElement;
    if (!d) return;
    d.age += dt;
    const f = (d.age / FALL) ** 2, y = -d.size + surface * f, long = 1 + 0.3 * Math.min(1, f), size = d.size / 12;
    if (d.age >= FALL && !d.landed) {
      d.landed = true;
      push(w, d.x, d.size * 15, 0.045);
    }
    const under = y > Math.min(height, surface) + d.size * long + HIGHEST;
    bead.style.opacity = under ? "0" : "1";
    bead.style.left = `${d.x * 100}%`;
    bead.style.transform = `translateY(${y.toFixed(1)}px) scale(${size / Math.sqrt(long)}, ${size * long})`;
    if (under) w.drops[i] = null;
  });
}

/** Presses the surface down at one place. What goes down there comes up elsewhere, so no liquid is made or lost. */
function push(w: Water, at: number, power: number, wide: number) {
  const dent = Array.from(w.v, (_, i) => Math.exp(-(((i / (COLUMNS - 1) - at) / wide) ** 2)));
  const mean = dent.reduce((a, b) => a + b, 0) / COLUMNS;
  dent.forEach((d, i) => { w.v[i] += (d - mean) * power; });
}

/** Drags the surface sideways: it rises ahead of the hand and sinks behind it. */
function stroke(w: Water, at: number, power: number) {
  const p = Math.max(-34, Math.min(34, power));
  for (let i = 0; i < COLUMNS; i++) {
    const d = (i / (COLUMNS - 1) - at) / 0.07;
    w.v[i] -= p * d * Math.exp(-d * d) * 2.3;
  }
}

/** Waves that cross the tank, bounce off its sides and die out. */
function flow(w: Water, width: number, dt: number) {
  const dx = width / (COLUMNS - 1), steps = Math.max(1, Math.ceil((SPEED * dt) / dx / 0.5)), h = dt / steps;
  const pull = (SPEED / dx) ** 2, drag = Math.exp(-(1.1 + 2.4 * w.calm) * h);
  for (let s = 0; s < steps; s++) {
    for (let i = 0; i < COLUMNS; i++) {
      const l = w.y[Math.max(0, i - 1)], r = w.y[Math.min(COLUMNS - 1, i + 1)];
      w.v[i] = (w.v[i] + (pull * (l + r - 2 * w.y[i]) - WEIGHT * w.y[i]) * h) * drag;
    }
    let mean = 0;
    for (let i = 0; i < COLUMNS; i++) mean += (w.y[i] += w.v[i] * h) / COLUMNS;
    for (let i = 0; i < COLUMNS; i++) w.y[i] = Math.max(-HIGHEST, Math.min(HIGHEST, w.y[i] - mean));
  }
}

/* ---------- words ---------- */

/** What the goal is for. It stands on the goal's line, on the left. */
function GoalBarTitle({ className, style, ...props }: React.ComponentProps<"p">) {
  const { titleId } = useGoalBar();
  const wet = React.useContext(WetContext);
  return <p data-slot="goal-bar-title" id={wet ? undefined : titleId} className={cn("absolute left-6 mb-0.5 text-[15px] leading-7", className)} style={{ bottom: `${GOAL_AT * 100}%`, ...style }} {...props} />;
}

/** A line across the tank at a value. Leave `value` out for the goal itself. */
function GoalBarMark({ value, className, children, ...props }: React.ComponentProps<"div"> & { value?: number }) {
  const { goal, print } = useGoalBar();
  const at = value ?? goal;
  return (
    <div
      data-slot="goal-bar-mark" style={{ bottom: `${heightOf(at, goal) * 100}%` }}
      className={cn("absolute right-0 flex flex-col items-end text-[15px] leading-7 tabular-nums", value === undefined ? "left-0" : "w-20", className)}
      {...props}
    >
      <span className="whitespace-nowrap pr-6">{children ?? print(at)}</span>
      <span className="w-full border-t-2 border-dashed border-current opacity-35" />
    </div>
  );
}

/** Holds the value and what is left, at the bottom of the tank. */
function GoalBarFooter({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="goal-bar-footer" className={cn("absolute inset-x-6 bottom-5", className)} {...props} />;
}

/** The value. It counts up as the liquid rises. */
function GoalBarValue({ className, ...props }: Omit<React.ComponentProps<"p">, "children">) {
  const { level, print } = useGoalBar();
  return (
    <p data-slot="goal-bar-value" className={cn("text-[52px] font-semibold leading-[1.15] tracking-tight tabular-nums", className)} {...props}>
      <motion.span>{useTransform(level, (v) => print(v))}</motion.span>
    </p>
  );
}

/** How much is left. Its children are the words shown once the goal is reached. */
function GoalBarRemaining({ className, children = "Goal reached", ...props }: React.ComponentProps<"p">) {
  const { level, goal, reached, print } = useGoalBar();
  const left = useTransform(level, (v) => `${print(Math.max(0, goal - v))} to go`);
  return (
    <p data-slot="goal-bar-remaining" className={cn("text-[15px] leading-7 tabular-nums", className)} {...props}>
      {reached ? children : <motion.span>{left}</motion.span>}
    </p>
  );
}

const GoalBar = Object.assign(GoalBarRoot, {
  Tank: GoalBarTank,
  Title: GoalBarTitle,
  Mark: GoalBarMark,
  Footer: GoalBarFooter,
  Value: GoalBarValue,
  Remaining: GoalBarRemaining,
});

export { GoalBar, GoalBarTank, GoalBarTitle, GoalBarMark, GoalBarFooter, GoalBarValue, GoalBarRemaining };

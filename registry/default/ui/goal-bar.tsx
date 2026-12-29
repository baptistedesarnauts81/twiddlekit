"use client";

import * as React from "react";
import { motion, useAnimationFrame, useInView, useMotionValueEvent, useReducedMotion, useSpring, useTransform, type MotionValue } from "motion/react";

import { cn } from "@/lib/utils";
import { withLabels, write, type ClassNames, type Label } from "@/registry/default/lib/twiddlekit";

/** The texts the goal writes. Numbers come formatted. */
type GoalBarLabels = {
  remaining: Label<{ left: string; count: number }>;
  /** In its place once the goal is reached. */
  reached: string;
  /** How far it is, for screen readers. */
  progress: Label<{ value: string; goal: string }>;
};
const LABELS: GoalBarLabels = { remaining: "{left} to go", reached: "Goal reached", progress: "{value} of {goal}" };

type GoalBarContextValue = {
  value: number;
  goal: number;
  /** True once the liquid is at the goal. */
  reached: boolean;
  /** The value as it pours in. The liquid and the number both follow it, so they always agree. */
  level: MotionValue<number>;
  print: (value: number) => string;
  words: GoalBarLabels;
  /** The gains on their way into the tank. */
  gainsRef: React.RefObject<Gain[]>;
  titleId: string;
};

/** A gain hangs from the top of the tank as a drop, with its amount on it, and then falls in. */
type Gain = { amount: number; label: string; to: number; born: number; leaves: number; cancelled: number; timer: number };
const GoalBarContext = React.createContext<GoalBarContextValue | null>(null);
/** True for the second, wet copy of what is in the tank. */
const WetContext = React.createContext(false);

function useGoalBar() {
  const context = React.useContext(GoalBarContext);
  if (!context) throw new Error("GoalBar parts must be placed inside <GoalBar>.");
  return context;
}

/** Milliseconds a drop hangs, and then falls. The level starts to rise when it lands. */
const HANG = 640, FALL = 420;
/** Gains that come while a drop still hangs join it. After this long it falls anyway. */
const LONGEST = 1300;
/** How far up the tank the goal is. The rest is room to go past it. */
const GOAL_AT = 0.8;
const heightOf = (value: number, goal: number) => Math.min(1.14, Math.max(0, goal > 0 ? value / goal : 0)) * GOAL_AT;

type GoalBarProps = React.ComponentProps<"div"> & {
  value: number;
  goal: number;
  locale?: string;
  /** Any `Intl.NumberFormat` options, such as `{ style: "currency", currency: "EUR" }`. */
  format?: Intl.NumberFormatOptions;
  labels?: Partial<GoalBarLabels>;
};

/**
 * A goal that fills with liquid. Each gain hangs from the top as a drop with its amount, then falls in. Quick ones join the same drop.
 * The closer it gets, the calmer the liquid.
 * Its colour is one CSS variable: `className="[--goal:var(--chart-1)]"`.
 */
function GoalBarRoot({ value, goal, locale = "en-US", format, labels, className, children, ...props }: GoalBarProps) {
  const calm = useReducedMotion();
  const titleId = React.useId();
  const level = useSpring(value, { stiffness: 36, damping: 12 }); // settles without overshoot
  const latest = React.useRef(value);
  const gainsRef = React.useRef<Gain[]>([]);
  const amounts = React.useMemo(() => {
    const plain = new Intl.NumberFormat(locale, { maximumFractionDigits: format?.minimumFractionDigits ?? 0, ...format, signDisplay: "always" });
    const short = new Intl.NumberFormat(locale, { ...format, signDisplay: "always", notation: "compact", minimumFractionDigits: 0, maximumFractionDigits: 1 });
    return (n: number) => (n >= 10000 ? short : plain).format(n);
  }, [locale, format]);
  React.useEffect(() => {
    const more = value - latest.current, now = performance.now(), all = gainsRef.current;
    latest.current = value;
    if (calm) { level.jump(value); return; }
    if (!more) return;
    if (more < 0) {
      // What still hangs goes back up, and the level goes to the new value without it.
      for (const gain of all) if (now < gain.leaves) { gain.cancelled ||= now; window.clearTimeout(gain.timer); }
      level.set(value);
      return;
    }
    let gain = all.at(-1);
    if (gain && !gain.cancelled && now < gain.leaves - 50) {
      gain.amount += more;
      gain.leaves = Math.min(gain.born + LONGEST, Math.max(gain.leaves, now + HANG * 0.7));
      window.clearTimeout(gain.timer);
    } else {
      gain = { amount: more, label: "", to: value, born: now, leaves: now + HANG, cancelled: 0, timer: 0 };
      all.push(gain);
    }
    const drop = gain;
    drop.to = value; drop.label = amounts(drop.amount);
    // By the time it lands, the value may have gone down again.
    drop.timer = window.setTimeout(() => level.set(Math.min(drop.to, latest.current)), drop.leaves + FALL - now);
    gainsRef.current = all.filter((one) => now < one.leaves + 2000);
  }, [value, level, calm, amounts]);
  React.useEffect(() => () => { for (const gain of gainsRef.current) window.clearTimeout(gain.timer); }, []);

  // The goal counts as reached when the liquid gets there, not while the drop is still falling.
  const [poured, setPoured] = React.useState(value);
  useMotionValueEvent(level, "change", (now) => {
    const line = goal * 0.995;
    if (now === value || now >= line !== poured >= line) setPoured(now);
  });
  const reached = goal > 0 && value >= goal && poured >= goal * 0.995;
  const print = React.useMemo(() => {
    const number = new Intl.NumberFormat(locale, { maximumFractionDigits: format?.minimumFractionDigits ?? 0, ...format });
    return (n: number) => number.format(n);
  }, [locale, format]);
  const words = React.useMemo(() => withLabels(LABELS, labels), [labels]);
  const context = React.useMemo(() => ({ value, goal, reached, level, titleId, gainsRef, print, words }), [value, goal, reached, level, titleId, print, words]);
  return (
    <GoalBarContext.Provider value={context}>
      <div
        data-slot="goal-bar" data-reached={reached}
        role="progressbar" aria-labelledby={titleId} aria-valuemin={0} aria-valuemax={goal} aria-valuenow={Math.min(value, goal)} aria-valuetext={write(words.progress, { value: print(value), goal: print(goal) })}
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

const DROPS = 3; // how many can be on their way at once
const DROP_AT = 0.57; // between the title and the goal

/** What a drop looks like right now. Its size follows its amount, so it swells when another gain joins it. */
type Drop = { gain: Gain; size: number; landed: boolean };
type Water = { y: Float32Array; v: Float32Array; drops: (Drop | null)[]; hand: { x: number; y: number; at: number } | null; calm: number };

/**
 * Holds the liquid. Everything inside is shown twice, once dry and once under the surface,
 * so words change colour exactly where the liquid covers them. Give it a height with `className`.
 */
function GoalBarTank({
  ref, className, classNames, children, onPointerMove, onPointerLeave, ...props
}: React.ComponentProps<"div"> & { classNames?: ClassNames<"liquid" | "wave" | "drop" | "amount"> }) {
  const { goal, reached, level, gainsRef } = useGoalBar();
  const still = useReducedMotion();
  const tank = React.useRef<HTMLDivElement>(null);
  React.useImperativeHandle(ref, () => tank.current!, []);
  const front = React.useRef<HTMLDivElement>(null);
  const back = React.useRef<HTMLDivElement>(null);
  const beads = React.useRef<HTMLDivElement>(null);
  const water = React.useRef<Water>({ y: new Float32Array(COLUMNS), v: new Float32Array(COLUMNS), drops: Array(DROPS).fill(null), hand: null, calm: 0 });
  const seen = useInView(tank);

  useAnimationFrame((time, delta) => {
    const el = tank.current, w = water.current;
    if (!el || !front.current || !back.current || !beads.current || !seen) return;
    const width = el.clientWidth, height = el.clientHeight, dt = Math.min(0.034, delta / 1000);
    const full = heightOf(level.get(), goal), surface = height * (1 - full);
    // The swell dies down on the way to the goal. Once there, the liquid is flat.
    const goalCalm = Math.min(1, full / GOAL_AT);
    w.calm += (goalCalm - w.calm) * Math.min(1, dt * 2);

    if (!still) fall(w, gainsRef.current, goal, dt, height, surface, beads.current);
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
      <div ref={back} data-slot="goal-bar-tank-wave" aria-hidden className={cn(LIQUID, "opacity-30", classNames?.wave)} style={{ clipPath: "inset(100% 0 0)" }} />
      <div ref={beads} aria-hidden className="pointer-events-none absolute inset-0">
        {Array.from({ length: DROPS }, (_, i) => (
          <div key={i} className="absolute top-0 left-[57%] text-card opacity-0">
            <svg className="absolute overflow-visible" width="1" height="1">
              <path data-slot="goal-bar-tank-drop" className={cn("fill-(--goal) transition-[fill] duration-1000 group-data-[reached=true]/tank:fill-(--goal-reached)", classNames?.drop)} />
            </svg>
            <span data-slot="goal-bar-tank-amount" className={cn("absolute whitespace-nowrap text-[15px] leading-none font-semibold tabular-nums", classNames?.amount)} />
          </div>
        ))}
      </div>
      <div ref={front} data-slot="goal-bar-tank-liquid" aria-hidden inert className={cn(LIQUID, "text-card", classNames?.liquid)} style={{ clipPath: "inset(100% 0 0)" }}>
        <WetContext.Provider value={true}>{children}</WetContext.Provider>
      </div>
    </div>
  );
}
const LIQUID = "pointer-events-none absolute inset-0 bg-(--goal) transition-[background-color] duration-1000 group-data-[reached=true]/tank:bg-(--goal-reached)";

const ease = (t: number) => t * t * (3 - 2 * t);
const part = (now: number, from: number, to: number) => Math.min(1, Math.max(0, (now - from) / (to - from)));

/** Drops swell at the top edge, let go, and touch the surface after `FALL`. They are gone once they are fully under it. */
function fall(w: Water, gains: Gain[], goal: number, dt: number, height: number, surface: number, beads: HTMLElement) {
  const now = performance.now();
  for (const gain of gains) {
    if (now > gain.leaves + FALL || gain.cancelled || w.drops.some((d) => d?.gain === gain)) continue;
    const free = w.drops.indexOf(null);
    if (free >= 0) w.drops[free] = { gain, size: 0, landed: false };
  }
  w.drops.forEach((d, i) => {
    if (!d) return;
    const bead = beads.children[i] as HTMLElement, path = bead.querySelector("path")!, label = bead.querySelector("span")!;
    const { gain } = d;
    if (label.textContent !== gain.label) label.textContent = gain.label;
    const text = label.offsetWidth, most = Math.min(42, height * 0.15);
    const share = Math.sqrt(Math.min(1, gain.amount / Math.max(1, goal) / 0.2));
    const want = Math.min(most, Math.max(22 + 10 * share, text / 2 + 10));
    d.size += (want - d.size) * (d.size ? 1 - Math.exp(-dt * 9) : 1);
    const r = d.size;

    // It comes out of the edge, hangs there, and in the last moment its neck gets thin.
    const back = gain.cancelled ? 1 - part(now, gain.cancelled, gain.cancelled + 260) : 1;
    const out = ease(part(now, gain.born, Math.max(gain.born + HANG * 0.75, gain.leaves - 170))) * ease(back);
    const loose = gain.cancelled ? 0 : ease(part(now, gain.leaves - 170, gain.leaves));
    const hang = -r * 1.05 + r * 1.95 * out + r * 0.34 * loose;
    const t = Math.max(0, now - gain.leaves) / FALL;
    const y = gain.cancelled ? hang : hang + Math.max(r, surface - hang) * t * t;
    const long = 1 + 0.12 * Math.min(1, t * 1.5);

    if (t >= 1 && !d.landed && !gain.cancelled) { d.landed = true; push(w, DROP_AT, 70 + 120 * share, 0.07); }
    const gone = back <= 0 || y > Math.max(surface, 0) + r * long + HIGHEST || y > height + r * 2;
    bead.style.opacity = gone ? "0" : "1";
    path.setAttribute("d", shapeOf(r, y, long, t));
    const small = Math.min(1, (r * 2 - 12) / Math.max(1, text));
    label.style.transform = `translate(-50%, ${(y - 7.5).toFixed(1)}px) scale(${small.toFixed(3)})`;
    if (gone) w.drops[i] = null;
  });
}

/** A drop at `y`. While it hangs (`t` is 0) a neck joins it to the edge. Once it falls, both ends of the neck shrink away. */
function shapeOf(r: number, y: number, long: number, t: number) {
  const rx = r / Math.sqrt(long), ry = r * long;
  // Its shoulders are where the round part ends and the neck begins.
  const angle = 0.72, sx = rx * Math.cos(angle), sy = y - ry * Math.sin(angle), k = r * 0.42, lx = sx - Math.sin(angle) * k, ly = sy - Math.cos(angle) * k;
  const belly = `A${rx} ${ry} 0 1 1 ${-sx} ${sy}`;
  if (t > 0) {
    const left = Math.max(0, 1 - t * 3.2), tip = y - ry * (1 + 0.24 * left), flat = r * 0.24 * (1 - left);
    const drop = `M${sx} ${sy}${belly}C${-lx} ${ly} ${-flat} ${tip} 0 ${tip}C${flat} ${tip} ${lx} ${ly} ${sx} ${sy}Z`;
    return left ? `${drop}M${-r * 0.6 * left} 0H${r * 0.6 * left}Q${r * 0.08} 0 0 ${r * 0.22 * left}Q${-r * 0.08} 0 ${-r * 0.6 * left} 0Z` : drop;
  }
  if (sy <= 0) return `M${rx} ${y}A${rx} ${ry} 0 0 1 ${-rx} ${y}A${rx} ${ry} 0 0 1 ${rx} ${y}Z`;
  // The lower it hangs, the thinner the neck. All parts are drawn the same way round, or they would cut holes where they meet.
  const low = Math.min(1, sy / (r * 0.58)), neck = sx * (1 - low) ** 1.4 + r * 0.05, wide = Math.max(neck + r * 0.3, sx * (1.15 - 0.3 * low)), waist = sy * 0.3;
  const px = Math.max(neck, sx - Math.sin(angle) * k * low), py = Math.max(waist, sy - Math.cos(angle) * k * low);
  return `M${sx} ${sy}${belly}C${-px} ${py} ${-neck} ${(waist + py) / 2} ${-neck} ${waist}C${-neck} ${waist * 0.3} ${-(neck + wide) / 2} 0 ${-wide} 0`
    + `L${wide} 0C${(neck + wide) / 2} 0 ${neck} ${waist * 0.3} ${neck} ${waist}C${neck} ${(waist + py) / 2} ${px} ${py} ${sx} ${sy}Z`;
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
function GoalBarMark({ value, className, classNames, children, ...props }: React.ComponentProps<"div"> & { value?: number; classNames?: ClassNames<"label" | "line"> }) {
  const { goal, print } = useGoalBar();
  const at = value ?? goal;
  return (
    <div
      data-slot="goal-bar-mark" style={{ bottom: `${heightOf(at, goal) * 100}%` }}
      className={cn("absolute right-0 flex flex-col items-end text-[15px] leading-7 tabular-nums", value === undefined ? "left-0" : "w-20", className)}
      {...props}
    >
      <span data-slot="goal-bar-mark-label" className={cn("whitespace-nowrap pr-6", classNames?.label)}>{children ?? print(at)}</span>
      <span data-slot="goal-bar-mark-line" className={cn("w-full border-t-2 border-dashed border-current opacity-35", classNames?.line)} />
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
function GoalBarRemaining({ className, children, ...props }: React.ComponentProps<"p">) {
  const { level, goal, reached, print, words } = useGoalBar();
  const left = useTransform(level, (v) => { const count = Math.max(0, goal - v); return write(words.remaining, { left: print(count), count }); });
  return (
    <p data-slot="goal-bar-remaining" className={cn("text-[15px] leading-7 tabular-nums", className)} {...props}>
      {reached ? (children === undefined ? words.reached : children) : <motion.span>{left}</motion.span>}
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

export { GoalBar, GoalBarTank, GoalBarTitle, GoalBarMark, GoalBarFooter, GoalBarValue, GoalBarRemaining, type GoalBarLabels };

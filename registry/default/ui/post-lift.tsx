"use client";

import * as React from "react";
import { motion, useReducedMotion, useSpring, useTransform, useVelocity, type MotionValue } from "motion/react";

import { cn } from "@/lib/utils";
import { withLabels, write, type ClassNames, type Label } from "@/registry/default/lib/twiddlekit";

type PostLiftDay = {
  label: string;
  value: number;
  /** Does not count, such as a day that is not over yet. Drawn as an outline. */
  aside?: boolean;
};
/** The compared days: the first one, and the one after the last. `[12, 16]` is four days. */
type PostLiftRange = [start: number, end: number];
type Part = "all" | "start" | "end";
type Trend = "up" | "flat" | "down";

/** The texts the chart writes. Numbers come formatted. */
type PostLiftLabels = {
  /** The compared days, when there is more than one. */
  dates: Label<{ from: string; to: string }>;
  /** The average of the compared days. `count` is the plain number, for plurals. */
  value: Label<{ value: string; count: number }>;
  /** `verdict` is one of the three below. */
  summary: Label<{ usual: string; verdict: string }>;
  /** What the verdict can be. */
  up: string;
  flat: string;
  down: string;
  /** Above the window. */
  badge: Label<{ times: string }>;
  /** The window and its two edges, for screen readers. */
  window: string;
  start: string;
  end: string;
};
const LABELS: PostLiftLabels = {
  dates: "{from} to {to}", value: "{value} a day", summary: "{usual} on a usual day. {verdict}.",
  up: "Above usual", flat: "No clear change", down: "Below usual", badge: "{times}× usual",
  window: "Compared days", start: "First day", end: "Last day",
};

type PostLiftContextValue = {
  days: PostLiftDay[];
  range: PostLiftRange;
  /** Moves the window by some days. It settles on whole days when `snap` is set. */
  shift: (part: Part, from: PostLiftRange, by: number, snap: boolean) => void;
  left: MotionValue<number>;
  right: MotionValue<number>;
  inside: number;
  usual: number;
  times: number;
  trend: Trend;
  top: number;
  words: PostLiftLabels;
  print: (value: number) => string;
  printTimes: (value: number) => string;
};
const PostLiftContext = React.createContext<PostLiftContextValue | null>(null);

function usePostLift() {
  const context = React.useContext(PostLiftContext);
  if (!context) throw new Error("PostLift parts must be placed inside <PostLift>.");
  return context;
}

const mean = (n: number[]) => (n.length ? n.reduce((a, b) => a + b, 0) / n.length : 0);
/** The middle value, so one busy day elsewhere does not inflate what counts as usual. */
const median = (n: number[]) => {
  const sorted = [...n].sort((a, b) => a - b), m = sorted.length >> 1;
  return !sorted.length ? 0 : sorted.length % 2 ? sorted[m]! : (sorted[m - 1]! + sorted[m]!) / 2;
};
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const FOLLOW = { stiffness: 500, damping: 45 };

type PostLiftProps = Omit<React.ComponentProps<"div">, "defaultValue"> & {
  days: PostLiftDay[];
  /** The compared days. Set it together with `onValueChange` to control it yourself. */
  value?: PostLiftRange;
  defaultValue?: PostLiftRange;
  onValueChange?: (range: PostLiftRange) => void;
  /** Times the usual day before it counts as a real change. A rule of thumb, not a statistical test. */
  threshold?: number;
  /** Your own usual day, in place of the middle value of the other days. */
  usual?: number;
  /** Your own verdict, in place of the one from `threshold`. */
  trend?: Trend;
  /** How numbers are written. */
  locale?: string;
  /** Any `Intl.NumberFormat` options, such as `{ style: "currency", currency: "EUR" }`. */
  format?: Intl.NumberFormatOptions;
  labels?: Partial<PostLiftLabels>;
};

/** Did that post work? Compares the days after it with a usual day. */
function PostLiftRoot({
  days, value, defaultValue = [0, 4], onValueChange, threshold = 1.5, usual: ownUsual, trend: ownTrend, locale = "en-US", format, labels, className, children, ...props
}: PostLiftProps) {
  const count = days.length;
  const [own, setOwn] = React.useState(defaultValue);
  const [a, b] = value ?? own;
  const start = clamp(a, 0, count - 1), end = clamp(b, start + 1, count);
  const left = useSpring(start, FOLLOW), right = useSpring(end, FOLLOW);
  const aim = React.useRef<PostLiftRange>([start, end]); // where the edges are heading, in part days while dragging
  const steer = React.useCallback((s: number, e: number) => {
    aim.current = [s, e];
    left.set(s);
    right.set(e);
  }, [left, right]);
  React.useEffect(() => {
    // Follow a value set from outside. A drag has already steered there.
    if (Math.round(aim.current[0]) !== start || Math.round(aim.current[1]) !== end) steer(start, end);
  }, [start, end, steer]);

  const writing = React.useMemo(() => {
    const number = new Intl.NumberFormat(locale, { maximumFractionDigits: format?.minimumFractionDigits ?? 0, ...format });
    const times = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    return { words: withLabels(LABELS, labels), print: (value: number) => number.format(value), printTimes: (value: number) => times.format(value) };
  }, [locale, format, labels]);
  const context = React.useMemo(() => {
    const counted = (some: PostLiftDay[]) => some.filter((d) => !d.aside).map((d) => d.value);
    const inside = mean(counted(days.slice(start, end)));
    const usual = ownUsual ?? median(counted([...days.slice(0, start), ...days.slice(end)]));
    const times = usual ? inside / usual : 1;
    const shift: PostLiftContextValue["shift"] = (part, from, by, snap) => {
      let [s, e] = from;
      if (part === "all") { const move = clamp(by, -s, count - e); s += move; e += move; }
      if (part === "start") s = clamp(s + by, 0, e - 1);
      if (part === "end") e = clamp(e + by, s + 1, count);
      const next: PostLiftRange = [Math.round(s), Math.round(e)];
      steer(...(snap ? next : ([s, e] as const)));
      if (next[0] === start && next[1] === end) return;
      setOwn(next);
      onValueChange?.(next);
    };
    return {
      days, range: [start, end] as PostLiftRange, shift, left, right, inside, usual, times,
      trend: ownTrend ?? (times >= threshold ? "up" : times <= 1 / threshold ? "down" : "flat"),
      top: Math.max(1, usual, ...days.map((d) => d.value)) * 1.08, ...writing,
    };
  }, [days, count, start, end, threshold, ownUsual, ownTrend, left, right, steer, onValueChange, writing]);

  return (
    <PostLiftContext.Provider value={context}>
      <div
        data-slot="post-lift" data-trend={context.trend}
        className={cn("w-full max-w-[400px] select-none rounded-3xl border bg-card p-6 pt-5 text-card-foreground", className)}
        {...props}
      >
        {children}
      </div>
    </PostLiftContext.Provider>
  );
}

/** A number that counts to its new value, with the words around it. */
function Count({ value, text }: { value: number; text: (value: number) => string }) {
  const smooth = useSpring(value, { stiffness: 200, damping: 29 });
  React.useEffect(() => { smooth.set(value); }, [value, smooth]);
  return <motion.span>{useTransform(smooth, (v) => text(v))}</motion.span>;
}

/** The compared days, such as "13 Dec to 16 Dec". */
function PostLiftDates({ className, ...props }: Omit<React.ComponentProps<"p">, "children">) {
  const { days, range: [a, b], words } = usePostLift();
  return <p data-slot="post-lift-dates" className={cn("text-[15px] leading-7 text-muted-foreground", className)} {...props}>{datesOf(days, a, b, words)}</p>;
}
const datesOf = (days: PostLiftDay[], a: number, b: number, words: PostLiftLabels) =>
  b - a > 1 ? write(words.dates, { from: days[a]!.label, to: days[b - 1]!.label }) : days[a]!.label;

/** The daily average inside the window. Its children are the words after the number. */
function PostLiftValue({ className, children, ...props }: React.ComponentProps<"p">) {
  const { inside, words, print } = usePostLift();
  return (
    <p data-slot="post-lift-value" className={cn("text-[32px] font-semibold leading-tight tracking-tight tabular-nums", className)} {...props}>
      {children === undefined
        ? <Count value={inside} text={(v) => write(words.value, { value: print(v), count: v })} />
        : <><Count value={inside} text={print} /> {children}</>}
    </p>
  );
}

/** What a usual day looks like, and whether the window beats it. */
function PostLiftSummary({ className, ...props }: Omit<React.ComponentProps<"p">, "children">) {
  const { usual, trend, words, print } = usePostLift();
  return (
    <p data-slot="post-lift-summary" className={cn("mt-1 text-[15px] text-muted-foreground tabular-nums", className)} {...props}>
      <Count value={usual} text={(v) => write(words.summary, { usual: print(v), verdict: words[trend] })} />
    </p>
  );
}

/** Holds the bars, the window, the usual line and the badge, in any order. */
function PostLiftChart({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="post-lift-chart" className={cn("relative isolate mt-15 h-44", className)} {...props} />;
}

const percent = (value: number, of: number) => `${(value / of) * 100}%`;

/** One bar for each day. The compared days take the accent colour, and a day that does not count is an outline. */
function PostLiftBars({ className, classNames, ...props }: Omit<React.ComponentProps<"div">, "children"> & { classNames?: ClassNames<"day" | "bar"> }) {
  const { days, range: [a, b], top } = usePostLift();
  const calm = useReducedMotion();
  return (
    <div data-slot="post-lift-bars" aria-hidden className={cn("pointer-events-none absolute inset-0 z-10 flex items-end text-visitor", className)} {...props}>
      {days.map((day, i) => (
        <div key={day.label} data-slot="post-lift-bars-day" className={cn("flex h-full flex-1 items-end px-[1.5px]", classNames?.day)}>
          <motion.div
            data-slot="post-lift-bars-bar" data-active={i >= a && i < b} data-aside={day.aside || undefined}
            className={cn("w-full rounded-[4px] bg-muted-foreground/35 transition-colors duration-300 data-[active=true]:bg-current data-aside:border-[1.5px] data-aside:border-dashed data-aside:border-muted-foreground/60 data-aside:bg-transparent data-aside:data-[active=true]:border-current data-aside:data-[active=true]:bg-current/20", classNames?.bar)}
            initial={calm ? false : { height: "0%" }} animate={{ height: percent(day.value, top) }} transition={{ duration: 0.6, ease: [0.3, 0, 0.1, 1] }}
          />
        </div>
      ))}
    </div>
  );
}

/** A dashed line at the height of a usual day. */
function PostLiftUsual({ className, ...props }: Omit<React.ComponentProps<typeof motion.div>, "children">) {
  const { usual, top } = usePostLift();
  return (
    <motion.div
      data-slot="post-lift-usual" aria-hidden
      className={cn("pointer-events-none absolute inset-x-0 z-20 border-t-2 border-dashed border-foreground", className)}
      initial={false} animate={{ bottom: percent(usual, top) }} transition={{ duration: 0.4, ease: "easeOut" }}
      {...props}
    />
  );
}

/** The window. Drag it to compare other days, or pull an edge to resize it. Arrow keys work too. */
function PostLiftWindow({ className, classNames, ...props }: Omit<React.ComponentProps<"div">, "children"> & { classNames?: ClassNames<"box" | "edge" | "grip"> }) {
  const { days, range: [a, b], left, right, words } = usePostLift();
  const count = days.length;
  const boxLeft = useTransform(left, (v) => percent(v, count));
  const boxRight = useTransform(right, (v) => percent(count - v, count));
  const edge = "z-30 grid w-7 cursor-ew-resize place-items-center focus-visible:*:ring-[3px] focus-visible:*:ring-ring/50";
  const grip = <span data-slot="post-lift-window-grip" className={cn("h-9 w-1.5 rounded-full bg-current ring-2 ring-card", classNames?.grip)} />;
  return (
    <div data-slot="post-lift-window" className={cn("absolute inset-0 text-visitor", className)} {...props}>
      <Slider
        part="all" data-slot="post-lift-window-box" aria-label={words.window} aria-valuenow={a} aria-valuetext={datesOf(days, a, b, words)} style={{ left: boxLeft, right: boxRight }}
        className={cn("cursor-grab rounded-xl bg-current/12 focus-visible:ring-[3px] focus-visible:ring-ring/50 active:cursor-grabbing", classNames?.box)}
      />
      <Slider part="start" data-slot="post-lift-window-edge" aria-label={words.start} aria-valuenow={a} aria-valuetext={days[a]!.label} style={{ left: boxLeft }} className={cn(edge, "-ml-4", classNames?.edge)}>{grip}</Slider>
      <Slider part="end" data-slot="post-lift-window-edge" aria-label={words.end} aria-valuenow={b} aria-valuetext={days[b - 1]!.label} style={{ right: boxRight }} className={cn(edge, "-mr-4", classNames?.edge)}>{grip}</Slider>
    </div>
  );
}

/** One thing to drag: the whole window or one of its edges. */
function Slider({ part, className, ...props }: React.ComponentProps<typeof motion.div> & { part: Part }) {
  const { days, range, shift } = usePostLift();
  const grab = React.useRef<{ x: number; from: PostLiftRange } | null>(null);
  const drop = () => {
    if (grab.current) shift("all", range, 0, true);
    grab.current = null;
  };
  return (
    <motion.div
      role="slider" tabIndex={0} aria-valuemin={0} aria-valuemax={days.length}
      className={cn("absolute inset-y-0 touch-pan-y outline-none", className)}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        grab.current = { x: e.clientX, from: range };
      }}
      onPointerMove={(e) => {
        const width = e.currentTarget.parentElement!.offsetWidth;
        if (grab.current) shift(part, grab.current.from, ((e.clientX - grab.current.x) / width) * days.length, false);
      }}
      onPointerUp={drop} onPointerCancel={drop}
      onKeyDown={(e) => {
        const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
        if (by) { e.preventDefault(); shift(part, range, by, true); }
      }}
      {...props}
    />
  );
}

/** A tag above the window with how many times a usual day it is. Its children are the words after the number. It swings a little when you drag. */
function PostLiftBadge({ className, children, ...props }: React.ComponentProps<"span">) {
  const { days, left, right, times, trend, words, printTimes } = usePostLift();
  const count = days.length;
  const calm = useReducedMotion();
  const middle = useTransform([left, right], ([a = 0, b = 0]: number[]) => `clamp(58px, ${percent((a + b) / 2, count)}, calc(100% - 58px))`);
  const swing = useSpring(useTransform(useVelocity(left), [-60, 60], [4, -4]), { stiffness: 160, damping: 26 });
  return (
    <motion.div style={{ left: middle, rotate: calm ? 0 : swing, x: "-50%" }} className="pointer-events-none absolute bottom-full z-30 origin-bottom pb-1">
      <span
        data-slot="post-lift-badge" data-trend={trend}
        className={cn(
          "block whitespace-nowrap rounded-full bg-muted-foreground px-3.5 py-1.5 text-[15px] font-semibold text-background tabular-nums transition-colors duration-300",
          "data-[trend=up]:bg-[color-mix(in_oklab,var(--sale)_60%,var(--foreground))] data-[trend=down]:bg-[color-mix(in_oklab,var(--destructive)_80%,var(--foreground))]",
          className,
        )}
        {...props}
      >
        {children === undefined
          ? <Count value={times} text={(v) => write(words.badge, { times: printTimes(v) })} />
          : <><Count value={times} text={printTimes} />× {children}</>}
      </span>
    </motion.div>
  );
}

/** The first and last day, below the chart. */
function PostLiftAxis({ className, classNames, ...props }: Omit<React.ComponentProps<"div">, "children"> & { classNames?: ClassNames<"first" | "last"> }) {
  const { days } = usePostLift();
  return (
    <div data-slot="post-lift-axis" className={cn("mt-2 flex justify-between text-sm text-muted-foreground", className)} {...props}>
      <span data-slot="post-lift-axis-first" className={classNames?.first}>{days[0]!.label}</span>
      <span data-slot="post-lift-axis-last" className={classNames?.last}>{days[days.length - 1]!.label}</span>
    </div>
  );
}

const PostLift = Object.assign(PostLiftRoot, {
  Dates: PostLiftDates,
  Value: PostLiftValue,
  Summary: PostLiftSummary,
  Chart: PostLiftChart,
  Bars: PostLiftBars,
  Usual: PostLiftUsual,
  Window: PostLiftWindow,
  Badge: PostLiftBadge,
  Axis: PostLiftAxis,
});

export {
  PostLift, PostLiftDates, PostLiftValue, PostLiftSummary, PostLiftChart, PostLiftBars, PostLiftUsual, PostLiftWindow, PostLiftBadge, PostLiftAxis,
  type PostLiftDay, type PostLiftLabels, type PostLiftRange,
};

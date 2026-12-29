"use client";

import * as React from "react";
import {
  animate, AnimatePresence, motion, useReducedMotion, useSpring, useTransform, type MotionValue,
} from "motion/react";

import { cn } from "@/lib/utils";
import { withLabels, write, type ClassNames, type Label } from "@/registry/default/lib/twiddlekit";

type StatRange = {
  /** Shown on the range's button, such as "7 days". Must be unique. */
  label: string;
  value: number;
  previous: number;
  /** What `previous` is, such as "last week". */
  against: string;
  points: { label: string; value: number }[];
};

/** The texts the card writes. The rest comes with your ranges. */
type StatCardLabels = {
  /** `change` is a percentage without its sign, and `against` is what the range compares with. */
  change: Label<{ change: string; against: string }>;
  /** Read out before the change, because a screen reader can't see the arrow. */
  up: string;
  down: string;
  /** The buttons together, for screen readers. */
  ranges: string;
};
const LABELS: StatCardLabels = { change: "{change} vs {against}", up: "Up", down: "Down", ranges: "Range" };

type StatCardContextValue = {
  ranges: StatRange[];
  range: StatRange;
  select: (label: string) => void;
  /** The point being looked at, while someone slides along the chart. */
  spot: number | null;
  setSpot: (spot: number | null) => void;
  words: StatCardLabels;
  locale: string;
  format?: Intl.NumberFormatOptions;
};
const StatCardContext = React.createContext<StatCardContextValue | null>(null);

function useStatCard() {
  const context = React.useContext(StatCardContext);
  if (!context) throw new Error("StatCard parts must be placed inside <StatCard>.");
  return context;
}

const EASE = [0.3, 0, 0.1, 1] as [number, number, number, number];
const SMOOTH = { duration: 0.35, ease: EASE };

type StatCardProps = React.ComponentProps<"div"> & {
  ranges: StatRange[];
  /** Label of the range to show. Set it together with `onRangeChange` to control it yourself. */
  range?: string;
  defaultRange?: string;
  onRangeChange?: (label: string) => void;
  /** How numbers are written. */
  locale?: string;
  /** Any `Intl.NumberFormat` options for the value, such as `{ style: "currency", currency: "EUR" }`. */
  format?: Intl.NumberFormatOptions;
  labels?: Partial<StatCardLabels>;
};

/**
 * A stat whose digits roll like wheels and whose chart glides between ranges.
 * Its accent is one CSS variable: `className="[--stat:var(--visitor)]"`.
 */
function StatCardRoot({ ranges, range, defaultRange, onRangeChange, locale = "en-US", format, labels, className, children, ...props }: StatCardProps) {
  const [own, setOwn] = React.useState(defaultRange);
  const [spot, setSpot] = React.useState<number | null>(null);
  const shown = ranges.find((r) => r.label === (range ?? own)) ?? ranges[0];
  const context = React.useMemo(() => ({
    ranges, range: shown, setSpot, locale, format, words: withLabels(LABELS, labels),
    spot: spot === null ? null : Math.min(spot, shown.points.length - 1),
    select: (label: string) => { setOwn(label); onRangeChange?.(label); },
  }), [ranges, shown, spot, onRangeChange, locale, format, labels]);
  return (
    <StatCardContext.Provider value={context}>
      <div
        data-slot="stat-card"
        className={cn("w-full max-w-[360px] select-none overflow-hidden rounded-3xl border bg-card pt-5 text-card-foreground [--stat:var(--sale)]", className)}
        {...props}
      >
        {children}
      </div>
    </StatCardContext.Provider>
  );
}

/** A row for the title and the change. */
function StatCardHeader({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="stat-card-header" className={cn("flex h-7 items-center justify-between px-6 text-[15px] text-muted-foreground", className)} {...props} />;
}

/** The title. It names the day or hour instead while someone slides along the chart. */
function StatCardTitle({ className, children, ...props }: React.ComponentProps<"span">) {
  const { range, spot } = useStatCard();
  return <span data-slot="stat-card-title" className={className} {...props}>{spot === null ? children : range.points[spot].label}</span>;
}

/** How much the value went up or down. */
function StatCardChange({ className, classNames, ...props }: Omit<React.ComponentProps<"span">, "children"> & { classNames?: ClassNames<"arrow"> }) {
  const { range, spot, words, locale } = useStatCard();
  if (spot !== null) return null;
  const change = range.previous ? Math.round((range.value / range.previous - 1) * 100) : 0;
  const up = change >= 0;
  return (
    <span
      data-slot="stat-card-change" data-trend={up ? "up" : "down"}
      className={cn(
        "flex items-center gap-1.5 font-medium",
        // Mixed with the text colour, so it stays readable on light and dark cards.
        "text-[color-mix(in_oklab,var(--sale)_60%,var(--foreground))] data-[trend=down]:text-[color-mix(in_oklab,var(--destructive)_80%,var(--foreground))]",
        className,
      )}
      {...props}
    >
      <motion.svg data-slot="stat-card-change-arrow" viewBox="0 0 12 12" width="12" height="12" aria-hidden className={classNames?.arrow} initial={false} animate={{ rotate: up ? 0 : 180 }} transition={SMOOTH}>
        <path d="M6 10.5v-9M2 5.5l4-4 4 4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </motion.svg>
      <span className="sr-only">{up ? words.up : words.down}</span>
      {write(words.change, { change: new Intl.NumberFormat(locale, { style: "percent" }).format(Math.abs(change) / 100), against: range.against })}
    </span>
  );
}

/* ---------- value ---------- */

type StatCardValueProps = Omit<React.ComponentProps<"div">, "children"> & {
  /** Set these here or on the whole card. */
  locale?: string;
  format?: Intl.NumberFormatOptions;
  classNames?: RollingClassNames;
};
type RollingClassNames = ClassNames<"digit" | "symbol">;

/** The number, on wheels. */
function StatCardValue({ locale, format, classNames, className, ...props }: StatCardValueProps) {
  const { range, spot, ...card } = useStatCard();
  const own = format ?? card.format;
  const text = new Intl.NumberFormat(locale ?? card.locale, { maximumFractionDigits: own?.minimumFractionDigits ?? 0, numberingSystem: "latn", ...own })
    .format(spot === null ? range.value : range.points[spot].value);
  return (
    <div data-slot="stat-card-value" className={cn("mt-1 px-6 text-[60px] font-semibold leading-[1.2] tracking-tight tabular-nums", className)} {...props}>
      <Rolling text={text} classNames={classNames} />
    </div>
  );
}

const isDigit = (char: string) => char >= "0" && char <= "9";

/** Rolls the digits of any formatted number. Everything else, such as "$" or ",", stays as it is. */
function Rolling({ text, classNames }: { text: string; classNames?: RollingClassNames }) {
  const chars = [...text];
  const first = chars.findIndex(isDigit), last = chars.length - 1 - [...chars].reverse().findIndex(isDigit);
  const digits = chars.filter(isDigit);
  let place = digits.length;
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden dir="ltr" className="flex w-fit whitespace-pre leading-[1.2]">
        {chars.slice(0, first).join("")}
        <AnimatePresence initial={false}>
          {chars.slice(first, last + 1).map((char, i) => {
            if (isDigit(char)) {
              place--;
              // How many times this wheel has turned: 1,234 has turned the tens wheel 123 times.
              return <Digit key={place} className={classNames?.digit} place={place} turns={Number(digits.slice(0, digits.length - place).join(""))} />;
            }
            return (
              <motion.span
                key={`mark-${last - first - i}`} data-slot="stat-card-value-symbol" className={classNames?.symbol} transition={SMOOTH}
                initial={{ width: 0, opacity: 0 }} animate={{ width: "auto", opacity: 1 }} exit={{ width: 0, opacity: 0 }}
              >
                {char}
              </motion.span>
            );
          })}
        </AnimatePresence>
        {chars.slice(last + 1).join("")}
      </span>
    </>
  );
}

function Digit({ turns, place, className }: { turns: number; place: number; className?: string }) {
  const calm = useReducedMotion();
  const stiffness = 150 - Math.min(8, place) * 14;
  const wheel = useSpring(turns - 3, { stiffness, damping: 2 * Math.sqrt(stiffness) }); // settles without overshoot
  React.useEffect(() => {
    if (calm) { wheel.jump(turns); return; }
    const now = wheel.get(), gap = turns - now;
    // Skip whole turns, so a wheel never travels more than one turn however big the change.
    if (Math.abs(gap) > 10) wheel.jump(now + Math.sign(gap) * 10 * Math.floor(Math.abs(gap) / 10));
    wheel.set(turns);
  }, [turns, wheel, calm]);
  return (
    <motion.span
      data-slot="stat-card-value-digit" initial={{ width: 0, opacity: 0 }} animate={{ width: "0.62em", opacity: 1 }} exit={{ width: 0, opacity: 0 }} transition={SMOOTH}
      className={cn("relative inline-block h-[1.2em] overflow-hidden [mask-image:linear-gradient(transparent,#000_18%,#000_82%,transparent)]", className)}
    >
      {Array.from({ length: 10 }, (_, n) => <Face key={n} n={n} wheel={wheel} />)}
    </motion.span>
  );
}

function Face({ n, wheel }: { n: number; wheel: MotionValue<number> }) {
  const y = useTransform(wheel, (turns) => {
    const away = (((n - turns) % 10) + 10) % 10;
    return `${(away > 5 ? away - 10 : away) * 100}%`;
  });
  return <motion.span style={{ y }} className="absolute inset-0 grid place-items-center">{n}</motion.span>;
}

/* ---------- chart ---------- */

const SAMPLES = 60;
/** Height of a value on the chart, as a percentage from the top. Leaves room for the line at both ends. */
const heightOf = (value: number, points: StatRange["points"]) => 92 - (value / Math.max(1, ...points.map((p) => p.value))) * 80;

/** Every range as the same number of points, so any line can glide into any other. */
function sample(points: StatRange["points"]) {
  return Array.from({ length: SAMPLES }, (_, i) => {
    const at = (i / (SAMPLES - 1)) * (points.length - 1), a = Math.floor(at), f = at - a;
    const from = points[a].value, to = points[Math.min(points.length - 1, a + 1)].value;
    return heightOf(from + (to - from) * f * f * (3 - 2 * f), points);
  });
}

/** The line. Slide along it and the title and value follow. Set its height with `className`. */
function StatCardChart({
  className, classNames, onPointerDown, onPointerMove, onPointerUp, onPointerLeave, onPointerCancel, ...props
}: Omit<React.ComponentProps<"div">, "children"> & { classNames?: ClassNames<"line" | "area" | "dot"> }) {
  const { range, spot, setSpot } = useStatCard();
  const { points } = range;
  const line = React.useRef<SVGPathElement>(null);
  const fill = React.useRef<SVGPathElement>(null);
  const shape = React.useRef<number[]>(Array(SAMPLES).fill(92));
  const calm = useReducedMotion();

  React.useEffect(() => {
    const from = [...shape.current], to = sample(points);
    const paint = (t: number) => {
      shape.current = from.map((y, i) => y + (to[i] - y) * t);
      const d = shape.current.map((y, i) => `${i ? "L" : "M"}${((i / (SAMPLES - 1)) * 300).toFixed(1)} ${y.toFixed(2)}`).join("");
      line.current?.setAttribute("d", d);
      fill.current?.setAttribute("d", `${d}L300 100L0 100Z`);
    };
    if (calm) { paint(1); return; }
    const run = animate(0, 1, { duration: 0.6, ease: EASE, onUpdate: paint });
    return () => run.stop();
  }, [points, calm]);

  const scrub = (e: React.PointerEvent) => {
    const box = e.currentTarget.getBoundingClientRect();
    setSpot(Math.round(Math.max(0, Math.min(1, (e.clientX - box.left) / box.width)) * (points.length - 1)));
  };
  const at = spot === null ? null : { left: `${(spot / Math.max(1, points.length - 1)) * 100}%`, top: `${heightOf(points[spot].value, points)}%` };
  return (
    <div
      data-slot="stat-card-chart"
      className={cn("relative mt-2 h-25 cursor-ew-resize touch-pan-y text-(--stat)", className)}
      onPointerDown={(e) => { onPointerDown?.(e); e.currentTarget.setPointerCapture(e.pointerId); scrub(e); }}
      onPointerMove={(e) => { onPointerMove?.(e); if (e.pointerType === "mouse" || e.buttons) scrub(e); }}
      onPointerUp={(e) => { onPointerUp?.(e); if (e.pointerType !== "mouse") setSpot(null); }}
      onPointerLeave={(e) => { onPointerLeave?.(e); setSpot(null); }} onPointerCancel={(e) => { onPointerCancel?.(e); setSpot(null); }}
      {...props}
    >
      <svg viewBox="0 0 300 100" preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden>
        <path ref={fill} data-slot="stat-card-chart-area" className={classNames?.area} fill="currentColor" opacity=".12" />
        <path ref={line} data-slot="stat-card-chart-line" className={classNames?.line} fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      {at && (
        <motion.i
          data-slot="stat-card-chart-dot" className={cn("pointer-events-none absolute -ml-2 -mt-2 size-4 rounded-full border-[3px] border-card bg-current", classNames?.dot)}
          initial={{ scale: 0.6, ...at }} animate={{ scale: 1, ...at }} transition={{ type: "spring", stiffness: 600, damping: 49 }}
        />
      )}
    </div>
  );
}

/** Carries the chart's colour on to the bottom of the card. Put the ranges, or anything else, inside. */
function StatCardFooter({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="stat-card-footer" className={cn("bg-(--stat)/12 p-3", className)} {...props} />;
}

/** One button for each range. */
function StatCardRanges({ className, classNames, ...props }: Omit<React.ComponentProps<"div">, "children"> & { classNames?: ClassNames<"highlight" | "button"> }) {
  const { ranges, range, select, words } = useStatCard();
  const at = ranges.indexOf(range);
  return (
    <div
      data-slot="stat-card-ranges" role="group" aria-label={words.ranges}
      className={cn("relative flex rounded-2xl bg-muted p-1 in-data-[slot=stat-card-footer]:bg-card", className)}
      {...props}
    >
      {/* Placed in percentages, not measured, so it stays put when the rest of the card changes size. */}
      <span aria-hidden className="pointer-events-none absolute inset-1">
        <motion.span data-slot="stat-card-ranges-highlight" className={cn("block h-full rounded-xl bg-primary", classNames?.highlight)} style={{ width: `${100 / ranges.length}%` }} initial={false} animate={{ x: `${at * 100}%` }} transition={SMOOTH} />
      </span>
      {ranges.map(({ label }) => (
        <button
          key={label} type="button" data-slot="stat-card-ranges-button" aria-pressed={label === range.label} onClick={() => select(label)}
          className={cn("relative h-11 min-w-0 flex-1 cursor-pointer rounded-xl text-[15px] font-medium text-muted-foreground outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-pressed:text-primary-foreground", classNames?.button)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

const StatCard = Object.assign(StatCardRoot, {
  Header: StatCardHeader,
  Title: StatCardTitle,
  Change: StatCardChange,
  Value: StatCardValue,
  Chart: StatCardChart,
  Footer: StatCardFooter,
  Ranges: StatCardRanges,
});

export {
  StatCard, StatCardHeader, StatCardTitle, StatCardChange, StatCardValue, StatCardChart, StatCardFooter, StatCardRanges,
  type StatCardLabels, type StatRange,
};

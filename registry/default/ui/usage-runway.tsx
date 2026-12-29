"use client";

import * as React from "react";
import { useReducedMotion } from "motion/react";

import { cn } from "@/lib/utils";
import { withLabels, write, type ClassNames, type Label } from "@/registry/default/lib/twiddlekit";
import { RollingNumber } from "@/registry/default/ui/rolling-number";

/** The texts of the runway. Numbers and dates come formatted. */
type UsageRunwayLabels = {
  left: Label<{ left: string; limit: string; used: string }>;
  /** Under the pace, before someone pulls: when it runs out like this, or that there is enough. */
  runsOut: Label<{ date: string; pace: string }>;
  enough: Label<{ date: string; pace: string }>;
  /** Once someone pulled it: how long it lasts, and how that compares to the pace so far. */
  slower: Label<{ date: string; percent: string }>;
  faster: Label<{ date: string; percent: string }>;
  same: Label<{ date: string }>;
  /** When nothing is left. */
  gone: Label<{ limit: string }>;
  /** On the button. */
  action: Label<{ pace: string; date: string }>;
  /** Under the days. */
  today: string;
  /** For screen readers: the end you pull, and what it says. */
  name: string;
  value: Label<{ date: string; pace: string }>;
};
const LABELS: UsageRunwayLabels = {
  left: "{left} of {limit} left",
  runsOut: "At this pace, it runs out on {date}", enough: "You can use this much until {date}",
  slower: "Lasts until {date} if you use {percent} less", faster: "Lasts until {date}, even using {percent} more", same: "Lasts until {date}, like now",
  gone: "All {limit} used", action: "Cap it at {pace} a day", today: "Today", name: "How long it lasts", value: "Until {date}, {pace} a day",
};

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const DAY = 86_400_000;
const dayAfter = (date: string, days: number) => new Date(Date.parse(`${date.slice(0, 10)}T00:00:00Z`) + days * DAY);

type UsageRunwayContextValue = {
  /** The days that are over, and how much each of them took. */
  usage: number[];
  /** How many days there are in all, and how many of them are still to come. */
  days: number;
  ahead: number;
  limit: number;
  used: number;
  left: number;
  /** What a day took so far. */
  pace: number;
  /** For how many days what is left lasts. It has a fraction until someone pulls. */
  span: number;
  /** The fewest days it can be pressed into: higher than the chart it can't get. */
  least: number;
  /** What a bar as high as the chart stands for. */
  top: number;
  pulled: boolean;
  each: number;
  pull: (span: number) => void;
  amount: (value: number) => string;
  amountFormat: (value: number) => Intl.NumberFormatOptions | undefined;
  /** The day, counted from the first one. */
  day: (index: number) => string;
  locale: string;
  words: UsageRunwayLabels;
};
const UsageRunwayContext = React.createContext<UsageRunwayContextValue | null>(null);

function useUsageRunway() {
  const context = React.useContext(UsageRunwayContext);
  if (!context) throw new Error("UsageRunway parts must be placed inside <UsageRunway>.");
  return context;
}

const DATE: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" };

type UsageRunwayProps = Omit<React.ComponentProps<"div">, "defaultValue"> & {
  /** How much there is for the whole period. */
  limit: number;
  /** What each day used, from the first day to yesterday. */
  usage: number[];
  /** The first and the last day, such as "2026-12-01". */
  from: string;
  to: string;
  /** The last day it should last, such as "2026-12-31". Set it together with `onValueChange` to control it yourself. */
  value?: string | null;
  /** Without one, it starts at the pace so far. */
  defaultValue?: string;
  /** Called with that day, and with how much each day can use until then. */
  onValueChange?: (day: string, perDay: number) => void;
  locale?: string;
  /** Any `Intl.NumberFormat` options, such as `{ style: "currency", currency: "EUR" }`. */
  format?: Intl.NumberFormatOptions;
  /** Any `Intl.DateTimeFormat` options, such as `{ dateStyle: "medium" }`. */
  dateFormat?: Intl.DateTimeFormatOptions;
  labels?: Partial<UsageRunwayLabels>;
};

/** What is left of a plan, spread over the days to come. Pull its end to make it last, and see how much that leaves for each day. */
function UsageRunwayRoot({ limit, usage, from, to, value, defaultValue, onValueChange, locale = "en-US", format, dateFormat = DATE, labels, className, children, ...props }: UsageRunwayProps) {
  const [own, setOwn] = React.useState<string | null>(defaultValue ?? null);
  const context = React.useMemo<UsageRunwayContextValue>(() => {
    const days = Math.max(1, usage.length, Math.round((+dayAfter(to, 1) - +dayAfter(from, 0)) / DAY) || 1), done = usage.length, ahead = days - done;
    const used = usage.reduce((sum, one) => sum + one, 0), pace = done ? Math.max(0, used / done) : 0;
    // A sum of decimals can miss the limit by a hair, and that is not something left.
    const left = limit - used > limit * 1e-9 ? limit - used : 0;
    // High enough to press it into fewer days, also when there is plenty left.
    const top = Math.max(...usage, pace * 1.4, ahead ? left / clamp(Math.round(ahead * 0.75), 1, Math.max(1, ahead - 1)) : 0) || 1, least = Math.min(ahead, Math.max(1, Math.ceil(left / top - 1e-6)));
    const until = value === undefined ? own : value, asked = until ? Math.round((+dayAfter(until, 1) - +dayAfter(from, 0)) / DAY) - done : NaN, pulled = !Number.isNaN(asked);
    const span = !left || !ahead ? 0 : pulled ? clamp(asked, least, ahead) : Math.min(pace ? left / pace : ahead, ahead), each = span ? left / span : 0;
    // Without a wish for decimals, only small numbers and prices get some.
    const { minimumFractionDigits: fewest, maximumFractionDigits: most, maximumSignificantDigits: digits, style, notation } = format ?? {}, whole = (amount: number) => Math.abs(amount - Math.round(amount)) < 0.005;
    const amountFormat = (amount: number): Intl.NumberFormatOptions | undefined =>
      most !== undefined || digits !== undefined || notation === "compact" ? format
      : fewest !== undefined ? { ...format, maximumFractionDigits: fewest }
      : style === "currency" ? (whole(amount) ? { ...format, minimumFractionDigits: 0 } : format)
      : { ...format, maximumFractionDigits: Math.abs(amount) < 20 ? 1 : 0 };
    const dates = new Intl.DateTimeFormat(locale, { timeZone: "UTC", ...dateFormat });
    return {
      usage, days, ahead, limit, used, left, pace, span, least, top, pulled, each, locale, amountFormat, words: withLabels(LABELS, labels),
      amount: (amount) => new Intl.NumberFormat(locale, amountFormat(amount)).format(amount),
      day: (index) => { const at = dayAfter(from, index); return Number.isNaN(+at) ? "" : dates.format(at); },
      pull: (next) => {
        const to = clamp(Math.round(next), least, ahead);
        if (!left || !ahead || (pulled && to === span)) return;
        const day = dayAfter(from, done + to - 1).toISOString().slice(0, 10);
        setOwn(day); onValueChange?.(day, left / to);
      },
    };
  }, [limit, usage, from, to, value, own, onValueChange, locale, format, dateFormat, labels]);
  return (
    <UsageRunwayContext.Provider value={context}>
      <div data-slot="usage-runway" className={cn("@container w-full max-w-[380px] rounded-3xl border bg-card p-6 text-card-foreground max-[359px]:p-4 [--runway:var(--visitor)]", className)} {...props}>{children}</div>
    </UsageRunwayContext.Provider>
  );
}

/* ---------- words ---------- */

/** A row for the title and what is left. */
function UsageRunwayHeader({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="usage-runway-header" className={cn("flex items-baseline justify-between gap-3 text-[15px] leading-6 @max-[248px]:text-sm", className)} {...props} />;
}
function UsageRunwayTitle({ className, ...props }: React.ComponentProps<"p">) {
  return <p data-slot="usage-runway-title" className={cn("truncate font-medium", className)} {...props} />;
}
/** What is left of the limit. Children replace the text. */
function UsageRunwayLeft({ className, children, ...props }: React.ComponentProps<"p">) {
  const { left, limit, used, amount, words } = useUsageRunway();
  return <p data-slot="usage-runway-left" className={cn("shrink-0 text-muted-foreground tabular-nums", className)} {...props}>{children ?? write(words.left, { left: amount(left), limit: amount(limit), used: amount(used) })}</p>;
}

/** What each day can use. Put what it is for behind it as children, such as "a day". */
function UsageRunwayPace({ className, classNames, children, ...props }: React.ComponentProps<"p"> & { classNames?: ClassNames<"number" | "digit" | "symbol"> }) {
  const { each, locale, amountFormat } = useUsageRunway();
  return (
    <p data-slot="usage-runway-pace" className={cn("mt-3 flex items-baseline gap-1.5 text-muted-foreground", className)} {...props}>
      <RollingNumber data-slot="usage-runway-number" value={each} locale={locale} format={amountFormat(each)} classNames={{ digit: classNames?.digit, symbol: classNames?.symbol }} className={cn("text-5xl leading-tight font-semibold tracking-tight text-foreground", classNames?.number)} />
      {children}
    </p>
  );
}

/** Until when it lasts, and what that takes. Change the texts with `labels`. In a narrow place it keeps room for two lines, so nothing moves while someone pulls. */
function UsageRunwayNote({ className, ...props }: Omit<React.ComponentProps<"p">, "children">) {
  const { usage, ahead, left, limit, pace, span, each, pulled, day, amount, locale, words } = useUsageRunway();
  const short = !pulled && span < ahead, last = day(usage.length + Math.ceil(span - 1e-6) - 1), change = pace ? each / pace - 1 : 0;
  const percent = new Intl.NumberFormat(locale, { style: "percent" }).format(Math.abs(change));
  const text = !left ? write(words.gone, { limit: amount(limit) })
    : !ahead ? "\u00a0"
    : !pulled || !pace ? write(short ? words.runsOut : words.enough, { date: last, pace: amount(each) })
    : Math.abs(change) < 0.005 ? write(words.same, { date: last }) : write(change < 0 ? words.slower : words.faster, { date: last, percent });
  return <p data-slot="usage-runway-note" data-short={short || !left || undefined} role="status" className={cn("text-[15px] leading-6 text-pretty text-muted-foreground tabular-nums @max-[304px]:text-sm @max-[304px]:leading-6 @max-[260px]:min-h-12", className)} {...props}>{text}</p>;
}

/** A button for what they chose. Children replace the text. */
function UsageRunwayAction({ className, children, ...props }: React.ComponentProps<"button">) {
  const { each, left, ahead, usage, span, amount, day, words } = useUsageRunway();
  return (
    <button
      type="button" data-slot="usage-runway-action" disabled={!left || !ahead}
      className={cn("mt-5 h-12 w-full cursor-pointer truncate rounded-2xl bg-primary px-4 text-[15px] font-medium text-primary-foreground tabular-nums outline-none transition-opacity hover:opacity-90 focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-default disabled:opacity-40", className)} {...props}
    >
      {children ?? write(words.action, { pace: amount(each), date: day(usage.length + Math.ceil(span - 1e-6) - 1) })}
    </button>
  );
}

/* ---------- the days ---------- */

const PACE = 13; // how fast the end gets to a day, a spring that never goes past
const REST = 3; // px of a day without anything

type UsageRunwayChartProps = Omit<React.ComponentProps<"div">, "children"> & {
  /** `past` is a day that is over, `next` one with something left for it, `empty` one without. `line` is the pace so far. */
  classNames?: ClassNames<"past" | "next" | "empty" | "line" | "handle" | "grip" | "axis" | "tooltip">;
};

/** The days, and what is left spread over those to come. Pull its end to the side, or press the day it should last until. A swipe up or down still scrolls the page. */
function UsageRunwayChart({ ref, className, classNames, ...props }: UsageRunwayChartProps) {
  const { usage, days, ahead, left, pace, span, least, top, each, pull, amount, day, words } = useUsageRunway();
  const calm = useReducedMotion() ?? false;
  const chart = React.useRef<HTMLDivElement>(null), field = React.useRef<HTMLDivElement>(null), handle = React.useRef<HTMLDivElement>(null);
  React.useImperativeHandle(ref, () => chart.current!, []);
  const done = usage.length, open = left > 0 && ahead > 0;
  const [start] = React.useState({ span, each });
  const [seen, setSeen] = React.useState<number | null>(null), [held, setHeld] = React.useState(false);
  /** Where the end is right now, in days from today, and how high each day stands. */
  const now = React.useRef({ span, speed: 0, tall: [] as number[] });
  const drag = React.useRef<{ pointer: number; x: number; from: number; column: number; going: boolean } | null>(null);
  const dragged = React.useRef(false), wake = React.useRef(() => {});

  React.useEffect(() => {
    const box = field.current!, bars = [...box.querySelectorAll<HTMLElement>("[data-next]")], state = now.current;
    let frame = 0, last = 0;
    if (state.tall.length !== bars.length) state.tall = bars.map((_, j) => (j < state.span ? each / top : 0));
    const draw = () => {
      bars.forEach((bar, j) => {
        const part = clamp(state.span - j, 0, 1);
        bar.style.height = `${(state.tall[j] * 100).toFixed(2)}%`; bar.style.width = `${(part * 100).toFixed(1)}%`;
      });
      if (handle.current) handle.current.style.left = `${(((done + state.span) / days) * 100).toFixed(3)}%`;
    };
    const loop = (time: number) => {
      const dt = clamp((time - last) / 1000, 0, 0.034);
      let busy = false;
      last = time;
      if (drag.current?.going) state.speed = 0;
      else {
        state.speed += ((span - state.span) * PACE * PACE - 2 * PACE * state.speed) * dt;
        state.span += state.speed * dt;
        if (calm || (Math.abs(span - state.span) < 0.002 && Math.abs(state.speed) < 0.02)) { state.span = span; state.speed = 0; } else busy = true;
      }
      // The same amount over more days: they get lower, first the ones next to the end, like something you stretch.
      const full = state.span ? left / state.span / top : 0;
      state.tall = state.tall.map((tall, j) => {
        const to = j < state.span ? full : 0, far = Math.max(0, state.span - j) / Math.max(1, ahead), next = calm ? to : tall + (to - tall) * (1 - Math.exp(-(20 - 11 * Math.min(1, far)) * dt));
        if (Math.abs(to - next) > 0.0008) busy = true; else return to;
        return next;
      });
      draw();
      frame = busy ? requestAnimationFrame(loop) : 0;
    };
    wake.current = () => { if (!frame) { last = performance.now(); frame = requestAnimationFrame(loop); } };
    draw(); wake.current();
    return () => { cancelAnimationFrame(frame); wake.current = () => {}; };
  }, [span, each, top, left, ahead, days, done, calm]);

  /** The day under the pointer, counted from the first one, with a fraction. */
  const at = (x: number) => { const box = field.current!.getBoundingClientRect(); return ((x - box.left) / box.width) * days; };
  const drop = () => { const was = drag.current?.going; drag.current = null; setHeld(false); if (was) { pull(now.current.span); wake.current(); } };
  // More than a season of days are too thin to stand apart.
  const dense = days > 92, gap = dense ? 0 : days > 45 ? 1 : days > 16 ? 3 : 5, bar = cn("absolute bottom-0 left-0 w-full", !dense && "rounded-[3px]");
  const edges = [done > days * 0.2, done < days * 0.8];

  return (
    <div
      ref={chart} dir="ltr" data-slot="usage-runway-chart" data-held={held || undefined}
      className={cn("group/chart relative isolate mt-5 touch-pan-y pr-3 select-none", open && "cursor-ew-resize", className)} {...props}
      onPointerDown={(e) => {
        props.onPointerDown?.(e);
        if (drag.current?.going) return; // a second finger
        dragged.current = false;
        if (e.defaultPrevented || (e.pointerType === "mouse" && e.button)) return;
        const box = field.current!.getBoundingClientRect();
        if (open) drag.current = { pointer: e.pointerId, x: e.clientX, from: now.current.span, column: box.width / days, going: false };
      }}
      onPointerMove={(e) => {
        props.onPointerMove?.(e);
        const pulling = drag.current;
        if (pulling && pulling.pointer !== e.pointerId) return;
        if (pulling && e.pointerType === "mouse" && !e.buttons) { drop(); return; }
        if (!pulling) { const index = Math.floor(at(e.clientX)); if (e.pointerType === "mouse") setSeen(index >= 0 && index < done ? index : null); return; }
        const by = e.clientX - pulling.x;
        if (!pulling.going) {
          if (Math.abs(by) < 4) return;
          pulling.going = dragged.current = true; setHeld(true); setSeen(null);
          e.currentTarget.setPointerCapture(e.pointerId);
        }
        now.current.span = clamp(pulling.from + by / pulling.column, Math.min(least, pulling.from), ahead);
        pull(now.current.span);
        wake.current();
      }}
      onPointerUp={(e) => { props.onPointerUp?.(e); if (drag.current?.pointer === e.pointerId) drop(); }}
      onPointerCancel={(e) => { props.onPointerCancel?.(e); if (drag.current?.pointer === e.pointerId) { dragged.current = false; drop(); } }}
      onPointerLeave={(e) => { props.onPointerLeave?.(e); if (e.pointerType === "mouse") setSeen(null); }}
      onClick={(e) => {
        props.onClick?.(e);
        if (dragged.current || e.defaultPrevented) { dragged.current = false; return; }
        const index = Math.floor(at(e.clientX));
        if (index < done) setSeen((was) => (was === index && e.detail ? null : Math.max(0, index)));
        else { setSeen(null); const beside = ((at(e.clientX) - done - span) * field.current!.offsetWidth) / days; if (open && (beside < 0 || beside > 12)) pull(index - done + 1); }
      }}
    >
      <div ref={field} className="relative flex h-32" style={{ gap }}>
        {Array.from({ length: days }, (_, i) => (
          <span key={i} aria-hidden className="relative min-w-0 flex-1">
            {i < done
              ? <i data-slot="usage-runway-past" data-seen={i === seen || undefined} className={cn(bar, "bg-foreground/22 transition-colors duration-150 data-seen:bg-foreground/60", classNames?.past)} style={{ height: `${(usage[i] / top) * 100}%`, minHeight: REST }} />
              : <>
                  <i data-slot="usage-runway-empty" className={cn(bar, "bg-foreground/14", classNames?.empty)} style={{ height: REST }} />
                  <i data-next data-slot="usage-runway-next" className={cn(bar, "bg-(--runway)", classNames?.next)} style={{ height: `${i - done < start.span ? (start.each / top) * 100 : 0}%`, width: `${clamp(start.span - i + done, 0, 1) * 100}%` }} />
                </>}
          </span>
        ))}
        {pace > 0 && ahead > 0 && <span aria-hidden data-slot="usage-runway-line" className={cn("pointer-events-none absolute right-0 border-t border-dashed border-foreground/35", classNames?.line)} style={{ bottom: `${(pace / top) * 100}%`, left: `${(done / days) * 100}%` }} />}
        {open && (
          <div
            ref={handle} role="slider" tabIndex={0} aria-label={words.name} aria-valuemin={Math.min(least, Math.round(span))} aria-valuemax={ahead} aria-valuenow={Math.round(span)} aria-valuetext={write(words.value, { date: day(done + Math.ceil(span - 1e-6) - 1), pace: amount(each) })}
            data-slot="usage-runway-handle" className={cn("group/handle absolute inset-y-0 z-10 -ml-4 grid w-11 place-items-center outline-none", classNames?.handle)} style={{ left: `${((done + start.span) / days) * 100}%` }}
            onKeyDown={(e) => {
              const here = Math.round(span), to = { ArrowRight: Math.floor(span) + 1, ArrowUp: Math.floor(span) + 1, ArrowLeft: Math.ceil(span) - 1, ArrowDown: Math.ceil(span) - 1, PageUp: here + 7, PageDown: here - 7, Home: least, End: ahead }[e.key];
              if (to === undefined) return;
              e.preventDefault(); pull(to);
            }}
          >
            <span data-slot="usage-runway-grip" className={cn("h-10 w-1.5 rounded-full bg-foreground/70 transition-[height,background-color] duration-200 group-hover/chart:bg-foreground group-focus-visible/handle:h-14 group-focus-visible/handle:outline-[2.5px] group-focus-visible/handle:outline-offset-3 group-focus-visible/handle:outline-ring group-focus-visible/handle:outline-solid group-data-held/chart:h-14 group-data-held/chart:bg-foreground motion-reduce:transition-none", classNames?.grip)} />
          </div>
        )}
        {seen !== null && seen < done && (
          <span data-slot="usage-runway-tooltip" className={cn("pointer-events-none absolute z-20 mb-1.5 rounded-lg bg-foreground px-2.5 py-1 text-xs font-medium whitespace-nowrap text-background tabular-nums", classNames?.tooltip)} style={{ bottom: `${(usage[seen] / top) * 100}%`, left: `${((seen + 0.5) / days) * 100}%`, translate: `${-clamp(((seen + 0.5) / days) * 100, 8, 92)}%` }}>
            {`${day(seen)} · ${amount(usage[seen])}`}
          </span>
        )}
      </div>
      <div aria-hidden data-slot="usage-runway-axis" className={cn("relative mt-2 h-4 text-xs leading-4 text-muted-foreground tabular-nums", classNames?.axis)}>
        {(edges[0] || !ahead) && <span className="absolute left-0">{day(0)}</span>}
        {ahead > 0 && <span className="absolute text-foreground" style={{ left: `${((done + 0.5) / days) * 100}%`, translate: `${-clamp(((done + 0.5) / days) * 100, 0, 100)}%` }}>{words.today}</span>}
        {(edges[1] || !ahead) && <span className="absolute right-0">{day(days - 1)}</span>}
      </div>
    </div>
  );
}

const UsageRunway = Object.assign(UsageRunwayRoot, { Header: UsageRunwayHeader, Title: UsageRunwayTitle, Left: UsageRunwayLeft, Pace: UsageRunwayPace, Note: UsageRunwayNote, Chart: UsageRunwayChart, Action: UsageRunwayAction });

export { UsageRunway, UsageRunwayHeader, UsageRunwayTitle, UsageRunwayLeft, UsageRunwayPace, UsageRunwayNote, UsageRunwayChart, UsageRunwayAction, type UsageRunwayLabels };

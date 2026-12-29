"use client";

import * as React from "react";
import { animate, motion, useMotionValue, useMotionValueEvent, useReducedMotion, useTransform, type MotionValue } from "motion/react";

import { cn } from "@/lib/utils";
import { withLabels, write, type ClassNames, type Label } from "@/registry/default/lib/twiddlekit";

/* ---------- dates: plain day numbers, so time zones can't move a day ---------- */

type DateRange = { /** Such as "2026-12-29". */ from: string; to: string };

const DAY = 86400000;
const mod = (n: number, by: number) => ((n % by) + by) % by;
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const dayOf = (date: string) => Math.round(Date.parse(`${date}T00:00:00Z`) / DAY);
const dateOf = (day: number) => new Date(day * DAY).toISOString().slice(0, 10);
const monthOf = (day: number) => { const date = new Date(day * DAY); return date.getUTCFullYear() * 12 + date.getUTCMonth(); };
const firstOf = (month: number) => Date.UTC(Math.floor(month / 12), mod(month, 12), 1) / DAY;

const HEIGHT = 264; // of the weeks, always the same, so nothing below moves from month to month
/** Where the days of a month are. Four, five or six weeks share the same height. */
function sheetOf(month: number, weekStart: number) {
  const first = firstOf(month), last = firstOf(month + 1) - 1;
  const start = first - mod(first + 4 - weekStart, 7); // the first cell, a day of the month before. Day 0 was a Thursday
  const rows = Math.ceil((last - start + 1) / 7), pitch = Math.min(56, HEIGHT / rows);
  return { month, first, last, start, rows, pitch, top: (HEIGHT - pitch * rows) / 2 };
}
type Sheet = ReturnType<typeof sheetOf>;

const never = () => () => {};
const localToday = () => { const now = new Date(); return dateOf(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / DAY); };

/* ---------- the picker ---------- */

/** What it writes by itself. Pass your own to `labels`, all or a few. */
type DatePickerLabels = {
  /** Read out for the arrows. */
  previous: string;
  next: string;
  /** Shown until something is picked. */
  placeholder: string;
  /** Both ends of a range, already written out. */
  range: Label<{ from: string; to: string }>;
  /** The number comes along twice: as it is written, and plain as `count`, for plurals. */
  days: Label<{ days: string; count: number }>;
};
const LABELS: DatePickerLabels = {
  previous: "Previous month", next: "Next month", placeholder: "Pick a date", range: "{from} – {to}",
  days: ({ days, count }) => `${days} ${count === 1 ? "day" : "days"}`,
};

/** `Intl.DateTimeFormat` options, such as `{ dateStyle: "medium" }`, or a function that gets a date, such as "2026-12-29". */
type DateFormat<T = string> = Intl.DateTimeFormatOptions | ((date: string) => T);
function writer<T>(locale: string, format: DateFormat<T>) {
  if (typeof format === "function") return (day: number) => format(dateOf(day));
  const print = new Intl.DateTimeFormat(locale, { ...format, timeZone: "UTC" });
  return (day: number) => print.format(day * DAY);
}
/** Writes a month and its year in the order of the locale, with your own name for the month if there is one. */
function monthWriter(locale: string, names: "long" | "short" | string[]) {
  const print = new Intl.DateTimeFormat(locale, { month: typeof names === "string" ? names : "long", year: "numeric", timeZone: "UTC" });
  return (day: number) => typeof names === "string" ? print.format(day * DAY)
    : print.formatToParts(day * DAY).map(({ type, value }) => (type === "month" ? names[mod(monthOf(day), 12)] ?? value : value)).join("");
}

/** What is picked, or being picked. `from` is the end that is held, so while someone stretches it `to` can be earlier. */
type Span = { from: number; to: number };

type DatePickerContextValue = {
  range: boolean;
  span: Span | null;
  /** True between the first and the second date of a range. */
  choosing: boolean;
  choose: (span: Span | null) => void;
  commit: (span: Span) => void;
  /** The month in front. Null on the server when nothing says which month it is. */
  view: number | null;
  setView: (month: number) => void;
  /** The months as they slide. 0.5 more is half a month further. */
  slide: MotionValue<number>;
  bounds: [number, number];
  isOff: (day: number) => boolean;
  /** Turned off by `disabled`, not only out of bounds. */
  isTaken: (day: number) => boolean;
  /** The furthest day the elastic can be stretched to. */
  reach: (from: number, to: number) => number;
  today: number | null;
  weekStart: number;
  locale: string;
  /** Seven, starting with `weekStart`. */
  weekdays: string[];
  /** The month a day is in, and the day itself, in words. */
  sayMonth: (day: number) => string;
  sayDay: (day: number) => string;
  labels: DatePickerLabels;
};
const DatePickerContext = React.createContext<DatePickerContextValue | null>(null);

function useDatePicker() {
  const context = React.useContext(DatePickerContext);
  if (!context) throw new Error("DatePicker parts must be placed inside <DatePicker>.");
  return context;
}

type DatePickerProps = Omit<React.ComponentProps<"div">, "defaultValue"> & {
  /** The first and last day that can be picked, such as "2026-12-29". */
  min?: string;
  max?: string;
  /** Return true for days that can't be picked. A range can't run across them. */
  disabled?: (date: string) => boolean;
  /** Today where your visitor is, when left out. */
  today?: string;
  /** A day of the month to start on, when nothing is picked. */
  defaultMonth?: string;
  /** 0 for Sunday, 1 for Monday. */
  weekStart?: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  /** Writes every date and weekday, such as "fr-FR". */
  locale?: string;
  /** How the weekdays are written, or seven names of your own, starting with Sunday. */
  weekdayNames?: "narrow" | "short" | "long" | string[];
  /** How the months are written, or twelve names of your own, starting with January. */
  monthNames?: "long" | "short" | string[];
  /** How a day is read out. In full by default, such as "Tuesday, December 29, 2026". */
  dayFormat?: DateFormat;
  labels?: Partial<DatePickerLabels>;
  /** Sends the date along with a form. For a range, the names end in `-from` and `-to`. */
  name?: string;
} & ({
  mode?: "single";
  /** The picked day. Set it together with `onValueChange` to control it yourself. */
  value?: string | null;
  defaultValue?: string | null;
  onValueChange?: (value: string) => void;
  maxDays?: undefined;
} | {
  mode: "range";
  value?: DateRange | null;
  defaultValue?: DateRange | null;
  /** Called once both ends are picked. */
  onValueChange?: (value: DateRange) => void;
  /** The most days in a range. The elastic won't stretch further. */
  maxDays?: number;
});

const FULL: Intl.DateTimeFormatOptions = { dateStyle: "full" };
const read = (value: string | DateRange | null | undefined): Span | null =>
  !value ? null : typeof value === "string" ? { from: dayOf(value), to: dayOf(value) } : { from: dayOf(value.from), to: dayOf(value.to) };

/**
 * A calendar whose months slide under your finger. In range mode, the dates are held together by an elastic that you stretch.
 * Its colour is one CSS variable: `className="[--dates:var(--primary)]"`.
 */
function DatePickerRoot({
  mode = "single", value, defaultValue, onValueChange, min, max, disabled, maxDays, today: todayDate, defaultMonth, weekStart = 1, locale = "en-US", weekdayNames = "narrow", monthNames = "long", dayFormat = FULL, labels, name, className, children, ...props
}: DatePickerProps) {
  const range = mode === "range";
  const now = React.useSyncExternalStore(never, localToday, () => ""); // the server can't know what day it is for a visitor
  const today = todayDate || now ? dayOf(todayDate || now) : null;

  const [own, setOwn] = React.useState(() => read(defaultValue));
  const [pending, setPending] = React.useState<Span | null>(null);
  const picked = value === undefined ? own : read(value);
  const from = picked?.from, to = picked?.to;

  const [moved, setMoved] = React.useState<number | null>(() => (picked ? monthOf(picked.from) : defaultMonth ? monthOf(dayOf(defaultMonth)) : null));
  const bounds = React.useMemo<[number, number]>(() => [min ? dayOf(min) : -Infinity, max ? dayOf(max) : Infinity], [min, max]);
  const home = today === null ? null : clamp(today, ...bounds);
  const view = moved ?? (home === null ? null : monthOf(home));
  const slide = useMotionValue(view ?? 0);

  // Dates that are changed from outside are shown.
  const [last, setLast] = React.useState({ from, to });
  if (last.from !== from || last.to !== to) {
    setLast({ from, to });
    if (from !== undefined && to !== undefined && view !== monthOf(from) && view !== monthOf(to)) setMoved(monthOf(from));
  }

  const weekdays = React.useMemo(() => Array.from({ length: 7 }, (_, i) => {
    const day = (weekStart + i) % 7;
    return typeof weekdayNames === "string" ? writer<string>(locale, { weekday: weekdayNames })(3 + day) : weekdayNames[day] ?? ""; // day 3 was a Sunday
  }), [locale, weekStart, weekdayNames]);
  const sayMonth = React.useMemo(() => monthWriter(locale, monthNames), [locale, monthNames]);
  const sayDay = React.useMemo(() => writer(locale, dayFormat), [locale, dayFormat]);

  const context = React.useMemo<DatePickerContextValue>(() => {
    const isTaken = (day: number) => !!disabled?.(dateOf(day)), isOff = (day: number) => day < bounds[0] || day > bounds[1] || isTaken(day);
    return {
      range, view, setView: setMoved, slide, bounds, isOff, isTaken, today, weekStart, locale, weekdays, sayMonth, sayDay, labels: withLabels(LABELS, labels),
      span: pending ?? (from === undefined || to === undefined ? null : { from, to }),
      choosing: pending !== null, choose: setPending,
      reach: (start, end) => {
        const way = Math.sign(end - start);
        let day = start;
        while (day !== end && Math.abs(day + way - start) < (maxDays ?? 3660) && !isOff(day + way)) day += way;
        return day;
      },
      commit: (span) => {
        const next = { from: Math.min(span.from, span.to), to: Math.max(span.from, span.to) };
        setPending(null);
        setOwn(next);
        const dates = { from: dateOf(next.from), to: dateOf(next.to) };
        (onValueChange as ((value: string | DateRange) => void) | undefined)?.(range ? dates : dates.from);
      },
    };
  }, [range, view, slide, bounds, disabled, today, weekStart, locale, weekdays, sayMonth, sayDay, labels, pending, from, to, maxDays, onValueChange, setMoved, setPending, setOwn]);
  return (
    <DatePickerContext.Provider value={context}>
      <div
        data-slot="date-picker" data-choosing={pending !== null || undefined}
        className={cn("w-full max-w-[360px] select-none rounded-3xl border bg-card p-4 text-card-foreground [--dates:var(--visitor)]", className)}
        {...props}
      >
        {children}
        {name && picked && (range
          ? <><input type="hidden" name={`${name}-from`} value={dateOf(picked.from)} /><input type="hidden" name={`${name}-to`} value={dateOf(picked.to)} /></>
          : <input type="hidden" name={name} value={dateOf(picked.from)} />)}
      </div>
    </DatePickerContext.Provider>
  );
}

/** A row for the month's name and the arrows. */
function DatePickerHeader({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="date-picker-header" className={cn("mb-2 flex items-center gap-1", className)} {...props} />;
}

/** The name of the month. It moves along when the months slide. */
function DatePickerTitle({ format, className, ...props }: Omit<React.ComponentProps<"div">, "children"> & {
  /** `Intl.DateTimeFormat` options, or a function that gets the first day of the month, such as "2026-12-01". */
  format?: DateFormat<React.ReactNode>;
}) {
  const { view, slide, locale, sayMonth } = useDatePicker();
  const near = useNear(slide, view);
  const say = format ? writer(locale, format) : sayMonth;
  return (
    <div data-slot="date-picker-title" className={cn("relative mr-auto h-11 min-w-0 flex-1 pl-2 text-[19px] font-semibold leading-[44px] tracking-tight", className)} {...props}>
      {view !== null && [near - 1, near, near + 1].map((month) => (
        <TitleName key={month} month={month} slide={slide} shown={month === view}>{say(firstOf(month))}</TitleName>
      ))}
    </div>
  );
}
function TitleName({ month, slide, shown, children }: { month: number; slide: MotionValue<number>; shown: boolean; children: React.ReactNode }) {
  const x = useTransform(slide, (at) => (month - at) * 56), opacity = useTransform(slide, (at) => clamp(1 - Math.abs(month - at) * 2.1, 0, 1));
  return <motion.span aria-hidden={!shown} style={{ x, opacity }} className="absolute inset-x-0 whitespace-nowrap p-[inherit] capitalize">{children}</motion.span>;
}

type ArrowProps = React.ComponentProps<"button">;
/** Goes one month back. Hold it to keep going. */
const DatePickerPrevious = (props: ArrowProps) => <Arrow by={-1} data-slot="date-picker-previous" {...props} />;
/** Goes one month ahead. Hold it to keep going. */
const DatePickerNext = (props: ArrowProps) => <Arrow by={1} data-slot="date-picker-next" {...props} />;

function Arrow({ by, className, children, onClick, ...props }: ArrowProps & { by: 1 | -1 }) {
  const { view, setView, bounds, labels } = useDatePicker();
  const timer = React.useRef(0), ran = React.useRef(false);
  const go = () => {
    if (view === null) return false;
    const next = view + by;
    if (firstOf(next) > bounds[1] || firstOf(next + 1) - 1 < bounds[0]) return false;
    setView(next);
    return true;
  };
  const latest = React.useRef(go);
  React.useEffect(() => { latest.current = go; });
  React.useEffect(() => () => clearTimeout(timer.current), []);
  const stop = () => clearTimeout(timer.current);
  const end = view === null || firstOf(view + by) > bounds[1] || firstOf(view + by + 1) - 1 < bounds[0];
  return (
    <button
      type="button" aria-label={by < 0 ? labels.previous : labels.next} aria-disabled={end}
      className={cn("grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl text-muted-foreground outline-none transition-[color,opacity] hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-disabled:cursor-default aria-disabled:opacity-30", className)}
      {...props}
      onPointerDown={(e) => {
        props.onPointerDown?.(e);
        ran.current = false;
        if (e.button || e.ctrlKey) return; // a menu opens, and it can swallow the release
        const run = () => { ran.current = true; if (latest.current()) timer.current = window.setTimeout(run, 170); };
        timer.current = window.setTimeout(run, 420);
      }}
      onPointerUp={(e) => { props.onPointerUp?.(e); stop(); }}
      onPointerLeave={(e) => { props.onPointerLeave?.(e); stop(); }}
      onPointerCancel={(e) => { props.onPointerCancel?.(e); stop(); }}
      onClick={(e) => { onClick?.(e); stop(); if (!e.defaultPrevented && !ran.current) go(); ran.current = false; }}
    >
      {children ?? <svg viewBox="0 0 16 16" className="size-4" aria-hidden><path d={by < 0 ? "M10 3L5 8l5 5" : "M6 3l5 5-5 5"} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>}
    </button>
  );
}

/** The month that is mostly in view while they slide. */
function useNear(slide: MotionValue<number>, view: number | null) {
  const [near, setNear] = React.useState(() => Math.round(slide.get()));
  useMotionValueEvent(slide, "change", (at) => setNear(Math.round(at)));
  // Until the browser says what day it is there is no month, so the first one doesn't slide in from the year 0.
  return view !== null && Math.abs(near - view) > 3 ? view : near;
}

/* ---------- the elastic ---------- */

const n = (value: number) => value.toFixed(2);

const bead = (x: number, y: number, r: number) => (r < 0.2 ? "" : `M${n(x - r)} ${n(y)}A${n(r)} ${n(r)} 0 1 1 ${n(x + r)} ${n(y)}A${n(r)} ${n(r)} 0 1 1 ${n(x - r)} ${n(y)}Z`);

/** The band on one week. Where it ends at a bead it widens to its size, like something soft that is being pulled. */
function band(from: number, to: number, y: number, r: number, thin: number, startsHere: boolean, endsHere: boolean) {
  if (to - from < 0.5) return "";
  const fillet = r * 0.9, whole = to - from, room = startsHere && endsHere ? whole / 2 : whole;
  const reach = Math.min(room, Math.sqrt((r + fillet) ** 2 - (thin + fillet) ** 2));
  const half = Math.max(thin, Math.sqrt(Math.max(0, (r + fillet) ** 2 - reach ** 2)) - fillet);
  const touch = (r * reach) / (r + fillet); // where the bead's edge turns into the band's
  const height = (away: number) => (away >= reach ? half : away <= touch ? Math.sqrt(Math.max(0, r * r - away * away)) : half + fillet - Math.sqrt(Math.max(0, fillet ** 2 - (reach - away) ** 2)));
  const points: [number, number][] = [], STEPS = 14;
  if (startsHere) for (let i = 0; i <= STEPS; i++) points.push([from + (reach * i) / STEPS, height((reach * i) / STEPS)]);
  if (endsHere) for (let i = STEPS; i >= 0; i--) points.push([to - (reach * i) / STEPS, height((reach * i) / STEPS)]);
  const round = Math.min(half, 5, whole / 2);
  let d = "";
  if (startsHere) d += `M${n(points[0][0])} ${n(y - points[0][1])}`;
  else d += `M${n(from)} ${n(y - half + round)}Q${n(from)} ${n(y - half)} ${n(from + round)} ${n(y - half)}`;
  for (const [x, up] of points) d += `L${n(x)} ${n(y - up)}`;
  if (!endsHere) d += `L${n(to - round)} ${n(y - half)}Q${n(to)} ${n(y - half)} ${n(to)} ${n(y - half + round)}V${n(y + half - round)}Q${n(to)} ${n(y + half)} ${n(to - round)} ${n(y + half)}`;
  for (const [x, up] of points.reverse()) d += `L${n(x)} ${n(y + up)}`;
  if (!startsHere) d += `L${n(from + round)} ${n(y + half)}Q${n(from)} ${n(y + half)} ${n(from)} ${n(y + half - round)}`;
  return `${d}Z`;
}

/**
 * One end of the elastic. Its bead goes straight to its place, in columns and rows, so it never runs past the end of a week.
 * The band follows it from day to day: `day` is a day number, and 0.5 is the edge between two days.
 */
type End = Record<"day" | "x" | "y" | "month" | "size", MotionValue<number>>;
type Elastic = { held: End; pulled: End } & Record<"rest" | "size", MotionValue<number>> & { old: { held: End; pulled: End; size: MotionValue<number> } };
/** For a single day: a drop that runs straight to the next one. In columns and rows. */
type Drop = Record<"x" | "y" | "tailX" | "tailY" | "month", MotionValue<number>>;

function drawRange(sheet: Sheet, cell: number, ends: End[], rest: number, size: number) {
  const r = Math.min(cell, sheet.pitch, 42) / 2 - 1;
  const [low, high] = ends.map((end) => {
    const day = end.day.get(), row = Math.floor((day - sheet.start + 0.5) / 7), away = Math.hypot(sheet.start + row * 7 + end.x.get() - day, end.y.get() - row);
    return { day, soft: end.month.get() === sheet.month && away > 0.3 ? 0 : 1 }; // the band only widens towards a bead that is there
  }).sort((a, b) => a.day - b.day);
  // The same amount of elastic, so the longer it is pulled the thinner it gets.
  const thin = r * size * clamp((0.82 * (rest + 2)) / (high.day - low.day + 2), 0.3, 0.96);
  let line = "";
  for (let row = 0; row < sheet.rows; row++) {
    const start = sheet.start + row * 7, y = sheet.top + sheet.pitch * (row + 0.5);
    const left = (Math.max(start, sheet.first) - start) * cell, right = (Math.min(start + 6, sheet.last) - start + 1) * cell;
    const from = (low.day - start + 0.5) * cell, to = (high.day - start + 0.5) * cell;
    if (to > left && from < right) line += band(Math.max(from, left), Math.min(to, right), y, r * size, thin, from >= left && !!low.soft, to <= right && !!high.soft);
  }
  const beads = ends.map((end) => (end.month.get() === sheet.month ? bead((end.x.get() + 0.5) * cell, sheet.top + (end.y.get() + 0.5) * sheet.pitch, r * size * end.size.get()) : "")).join("");
  return { beads, line };
}

function drawDrop(sheet: Sheet, cell: number, x: number, y: number, tailX: number, tailY: number, size: number) {
  const r = (Math.min(cell, sheet.pitch, 42) / 2 - 1) * size;
  const ax = (x + 0.5) * cell, ay = sheet.top + (y + 0.5) * sheet.pitch, bx = (tailX + 0.5) * cell, by = sheet.top + (tailY + 0.5) * sheet.pitch;
  const far = Math.hypot(bx - ax, by - ay), tail = r * (1 - 0.62 * Math.min(1, far / (cell * 2.5)));
  if (far <= r - tail + 0.5) return bead(ax, ay, r);
  const ux = (bx - ax) / far, uy = (by - ay) / far, cos = (r - tail) / far, sin = Math.sqrt(1 - cos * cos);
  const side = (s: 1 | -1) => [ux * cos - uy * sin * s, uy * cos + ux * sin * s];
  const [px, py] = side(1), [qx, qy] = side(-1);
  return `M${n(ax + px * r)} ${n(ay + py * r)}L${n(bx + px * tail)} ${n(by + py * tail)}A${n(tail)} ${n(tail)} 0 0 0 ${n(bx + qx * tail)} ${n(by + qy * tail)}L${n(ax + qx * r)} ${n(ay + qy * r)}A${n(r)} ${n(r)} 0 1 0 ${n(ax + px * r)} ${n(ay + py * r)}Z`;
}

/** A spring that never overshoots. A higher speed means a tighter hold. */
const hold = (speed: number) => ({ type: "spring" as const, stiffness: speed * speed, damping: 2 * speed, restDelta: 0.002, restSpeed: 0.02 });

function useEnd(day: number, at: { x: number; y: number; month: number }): End {
  return { day: useMotionValue(day), x: useMotionValue(at.x), y: useMotionValue(at.y), month: useMotionValue(at.month), size: useMotionValue(1) };
}

/** Moves the elastic whenever other dates are picked. */
function useElastic(span: Span | null, range: boolean, sheet: (day: number) => Sheet, handRef: React.RefObject<boolean>, held: boolean) {
  const calm = useReducedMotion();
  const first = span ?? { from: 0, to: 0 };
  const spot = (day: number) => { const s = sheet(day); return { x: mod(day - s.start, 7), y: Math.floor((day - s.start) / 7), month: s.month }; };
  const [begin] = React.useState(() => spot(first.from));
  const [finish] = React.useState(() => spot(first.to));
  const elastic: Elastic = {
    held: useEnd(first.from, begin), pulled: useEnd(first.to, finish), rest: useMotionValue(Math.abs(first.to - first.from)), size: useMotionValue(span ? 1 : 0),
    old: { held: useEnd(0, begin), pulled: useEnd(0, begin), size: useMotionValue(0) },
  };
  /** Puts an end somewhere at once. */
  const put = (end: End, day: number) => { const at = spot(day); end.day.jump(day); end.x.jump(at.x); end.y.jump(at.y); end.month.jump(at.month); end.size.jump(1); };
  /** Sends an end to a day. `over` is how far past the middle of that day it is pulled. */
  const send = (end: End, day: number, speed: number, over = 0) => {
    const at = spot(day);
    if (calm) { put(end, day); return; }
    animate(end.day, day + over, hold(speed));
    if (end.month.get() !== at.month) {
      // In another month there is no way to go there, so it grows where it is needed.
      end.x.jump(at.x + over); end.y.jump(at.y); end.month.jump(at.month);
      end.size.jump(0.3);
    } else { animate(end.x, at.x + over, hold(speed)); animate(end.y, at.y, hold(speed)); }
    if (end.size.get() < 1) animate(end.size, 1, hold(20));
  };
  const copy = (from: End, to: End) => { for (const key of ["day", "x", "y", "month", "size"] as const) to[key].jump(from[key].get()); };
  /** The old one lets go: it gets thin and small where it is, and is gone. */
  const letGo = () => {
    if (calm) return;
    copy(elastic.held, elastic.old.held); copy(elastic.pulled, elastic.old.pulled);
    elastic.old.size.jump(elastic.size.get()); animate(elastic.old.size, 0, { duration: 0.2, ease: "easeIn" });
  };
  const swap = () => {
    const { held: a, pulled: b } = elastic;
    for (const key of ["day", "x", "y", "month", "size"] as const) { const [x, y] = [a[key].get(), b[key].get()]; a[key].jump(y); b[key].jump(x); }
  };
  const drop: Drop = { x: useMotionValue(begin.x), y: useMotionValue(begin.y), tailX: useMotionValue(begin.x), tailY: useMotionValue(begin.y), month: useMotionValue(begin.month) };
  const was = React.useRef(span);
  const key = span ? `${span.from} ${span.to}` : "";

  React.useLayoutEffect(() => {
    const before = was.current;
    was.current = span;
    if (before?.from === span?.from && before?.to === span?.to) return;
    const { held: a, pulled: b, size } = elastic;
    const go = (value: MotionValue<number>, to: number, speed: number) => { if (calm) value.jump(to); else animate(value, to, hold(speed)); };
    if (!span) { go(size, 0, 16); return; }
    const appear = () => {
      put(a, span.from); put(b, span.to);
      if (calm) { size.jump(1); return; }
      size.jump(0.3); animate(size, 1, hold(20));
    };

    if (!range) {
      const to = spot(span.from);
      if (!before || size.get() < 0.2 || drop.month.get() !== to.month) {
        drop.month.jump(to.month);
        for (const [value, at] of [[drop.x, to.x], [drop.y, to.y], [drop.tailX, to.x], [drop.tailY, to.y]] as const) value.jump(at);
        appear();
        return;
      }
      go(size, 1, 20);
      go(drop.x, to.x, 24); go(drop.y, to.y, 24); go(drop.tailX, to.x, 13); go(drop.tailY, to.y, 13);
      return;
    }
    if (handRef.current) return; // someone is pulling it right now
    if (!before) { appear(); return; }
    const single = span.from === span.to, known = span.from === before.from || span.from === before.to;
    const far = Math.min(Math.abs(span.from - before.from) + Math.abs(span.to - before.to), Math.abs(span.from - before.to) + Math.abs(span.to - before.from));
    if ((single && !known) || far > 62) {
      letGo();
      appear();
      return;
    }
    // Both ends look the same, so each goes to the date that is nearest to it.
    const [x, y] = [a.day.get(), b.day.get()];
    if (Math.abs(x - span.from) + Math.abs(y - span.to) > Math.abs(x - span.to) + Math.abs(y - span.from) + 0.01) swap();
    go(size, 1, 20); send(a, span.from, 20); send(b, span.to, 20);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only other dates move it
  }, [key, range]);

  // Its length at rest. In a hand it stays a little too short, so it looks pulled.
  const length = span ? Math.abs(span.to - span.from) : 0;
  React.useEffect(() => {
    if (calm) { elastic.rest.jump(length); return; }
    const run = animate(elastic.rest, length * (held ? 0.55 : 1), hold(held ? 12 : 8));
    return () => run.stop();
  }, [length, held, calm, elastic.rest]);
  return { elastic, drop, calm, put, send, swap, letGo };
}

/* ---------- the months ---------- */

const GAP = 12; // px beside the days, where a month fades while it slides away
const EDGE = 16; // px from the side where a pulled elastic turns the page
type Grip = { kind: "slide" | "pull"; /** Pulls a new range, not an end of the one there was. */ fresh?: boolean; x: number; y: number; at: number; from: number; moved: boolean; last: { x: number; time: number }; speed: number };

/** The days. Swipe to slide the months, and drag from one day to another to pick a range. */
type DatePickerMonthsProps = Omit<React.ComponentProps<"div">, "children"> & {
  /** For what is inside. `band` is the elastic, `picked` the dots at its ends, `today` the small mark under today. */
  classNames?: ClassNames<"weekdays" | "weekday" | "day" | "band" | "picked" | "today">;
};
function DatePickerMonths({ className, classNames, onKeyDown, ...props }: DatePickerMonthsProps) {
  const { range, span, choosing, choose, commit, view, setView, slide, bounds, isOff, isTaken, reach, today, weekStart, weekdays, sayMonth, sayDay } = useDatePicker();
  const box = React.useRef<HTMLDivElement>(null);
  const grip = React.useRef<Grip | null>(null);
  const handRef = React.useRef(false), dragged = React.useRef(false);
  const [held, setHeld] = React.useState(false);
  const [width, setWidth] = React.useState(0);
  const sheet = React.useCallback((day: number) => sheetOf(monthOf(day), weekStart), [weekStart]);
  const { elastic, drop, calm, put, send, swap, letGo } = useElastic(span, range, sheet, handRef, held);

  React.useLayoutEffect(() => {
    const look = () => setWidth(box.current!.clientWidth);
    look();
    const watch = new ResizeObserver(look);
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);

  /* the months */

  const near = useNear(slide, view);
  /** While it goes to a month far away, the one it leaves stands next to it. */
  const [stand, setStand] = React.useState<{ at: number; month: number } | null>(null);
  const shown = React.useRef(view);
  React.useLayoutEffect(() => {
    const before = shown.current;
    shown.current = view;
    if (view === null || before === view) return;
    if (before === null || calm) { slide.jump(view); return; }
    const far = Math.abs(view - slide.get()) > 2.5, at = view - Math.sign(view - before);
    setStand(far ? { at, month: before } : null);
    if (far) slide.jump(at);
    const ahead = view - slide.get(), limit = Math.abs(ahead) * 13; // any faster and it would go past
    const run = animate(slide, view, { ...hold(13), velocity: clamp(slide.getVelocity(), -limit, limit), onComplete: () => setStand(null) });
    return () => run.stop();
  }, [view, calm, slide]);
  const months = view === null ? [] : [near - 1, near, near + 1];
  const allowed = (month: number) => firstOf(month) <= bounds[1] && firstOf(month + 1) - 1 >= bounds[0];
  /** Lets go of the months. They settle on one of them. */
  const settle = (speed: number) => {
    if (view === null) return;
    const goal = clamp(Math.round(slide.get() + speed * 0.18), view - 1, view + 1), next = allowed(goal) ? goal : view;
    if (next !== view) { setView(next); return; }
    const limit = Math.abs(view - slide.get()) * 13;
    animate(slide, view, { ...hold(13), velocity: clamp(-speed, -limit, limit) });
  };
  const drag = (to: number) => {
    if (view === null) return;
    if (stand) setStand(null);
    const goal = Math.round(to) === view || allowed(to > view ? view + 1 : view - 1) ? to : view;
    const over = to - view;
    slide.set((over > 0 ? allowed(view + 1) : allowed(view - 1)) || !over ? goal : view + 0.12 * Math.tanh(over * 4));
  };

  // Two fingers on a trackpad slide them too. React can't stop the browser from going back a page here.
  const wheel = React.useRef<(e: WheelEvent) => void>(() => {});
  const wheeling = React.useRef(0);
  React.useEffect(() => {
    wheel.current = (e) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || !width) return;
      e.preventDefault();
      if (calm) return;
      drag(clamp(slide.get() + e.deltaX / width, (view ?? 0) - 0.95, (view ?? 0) + 0.95));
      clearTimeout(wheeling.current);
      wheeling.current = window.setTimeout(() => settle(0), 90);
    };
  });
  React.useEffect(() => {
    const el = box.current!, listen = (e: WheelEvent) => wheel.current(e);
    el.addEventListener("wheel", listen, { passive: false });
    return () => { el.removeEventListener("wheel", listen); clearTimeout(wheeling.current); };
  }, []);

  /* the days */

  const place = (x: number, y: number) => {
    const area = box.current!.getBoundingClientRect(), s = sheetOf(view!, weekStart), scale = area.width / width || 1; // not 1 where the page shows it smaller
    const row = clamp(Math.floor(((y - area.top) / scale - s.top) / s.pitch), 0, s.rows - 1);
    const at = clamp(s.start + row * 7 + clamp(((x - area.left) / area.width) * 7 - 0.5, 0, 6), s.first, s.last);
    return { at, day: Math.round(at), left: (x - area.left) / scale, right: (area.right - x) / scale };
  };
  const pointer = React.useRef({ x: 0, y: 0 });
  const turning = React.useRef(0), turned = React.useRef(false); // the first page turns soon, the next ones wait a little longer
  const pull = () => {
    if (!grip.current || view === null) return;
    const { x, y } = pointer.current, { from } = grip.current;
    const { at, day, left, right } = place(x, y), end = reach(from, day), way = Math.sign(day - from);
    // It follows the hand between two days. Past the last possible day it only gives a little.
    const over = (at - end) * way;
    send(elastic.pulled, end, 34, end === day ? at - day : way * 0.42 * Math.tanh(over / 2.5));
    if (span?.from !== from || span.to !== end) choose({ from, to: end });
    // At the side of the calendar it goes on to the next month.
    const turn = left < EDGE ? -1 : right < EDGE ? 1 : 0;
    if (!turn) { clearTimeout(turning.current); turning.current = 0; turned.current = false; }
    else if (!turning.current) turning.current = window.setTimeout(() => { turning.current = 0; turned.current = true; if (allowed(view + turn)) setView(view + turn); }, turned.current ? 900 : 480);
  };
  // After the page has turned, another day is under the hand.
  const again = React.useRef(pull);
  React.useEffect(() => { again.current = pull; });
  React.useEffect(() => { if (handRef.current) again.current(); }, [view]);

  const cellOf = (e: React.SyntheticEvent) => { const day = (e.target as Element).closest<HTMLElement>("[data-day]")?.dataset.day; return day === undefined ? null : Number(day); };
  const down = (e: React.PointerEvent) => {
    dragged.current = false;
    if (view === null || (e.pointerType === "mouse" && e.button)) return;
    const day = cellOf(e), isEnd = range && span && (day === span.from || day === span.to);
    const from = isEnd ? (day === span.to ? span.from : span.to) : day;
    const kind = range && from !== null && (isEnd || (e.pointerType === "mouse" && !isOff(day!))) ? "pull" : "slide";
    grip.current = { kind, x: e.clientX, y: e.clientY, at: slide.get(), from: from ?? 0, moved: false, last: { x: e.clientX, time: e.timeStamp }, speed: 0 };
  };
  const move = (e: React.PointerEvent) => {
    const g = grip.current;
    if (!g) {
      // Between the first and the second click, the elastic follows the mouse from day to day.
      if (!choosing || !span || e.pointerType !== "mouse" || view === null) return;
      const day = cellOf(e);
      if (day === null) return;
      const to = reach(span.from, day);
      if (to !== span.to) choose({ from: span.from, to });
      return;
    }
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.moved) {
      if (Math.hypot(dx, dy) < 6) return;
      if (g.kind === "slide" && Math.abs(dx) < Math.abs(dy)) { grip.current = null; return; }
      g.moved = dragged.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      if (g.kind === "pull") {
        // The end that was taken is the one that moves.
        if (span && Math.abs(elastic.held.day.get() - g.from) > Math.abs(elastic.pulled.day.get() - g.from)) swap();
        const taken = !!span && (span.from === g.from || span.to === g.from);
        g.fresh = !taken;
        if (!taken) { if (span) letGo(); put(elastic.held, g.from); put(elastic.pulled, g.from); elastic.rest.jump(0); elastic.size.jump(calm ? 1 : 0.3); }
        animate(elastic.size, 1, hold(24));
        handRef.current = true;
        setHeld(true);
      } else g.x = e.clientX;
    }
    if (g.kind === "pull") { pointer.current = { x: e.clientX, y: e.clientY }; pull(); return; }
    const time = Math.max(1, e.timeStamp - g.last.time), wide = Math.max(1, box.current!.getBoundingClientRect().width);
    g.speed = g.speed * 0.5 - (((e.clientX - g.last.x) / wide) * 1000 * 0.5) / time;
    g.last = { x: e.clientX, time: e.timeStamp };
    if (!calm) drag(g.at - clamp((e.clientX - g.x) / wide, -0.98, 0.98));
  };
  const up = (e: React.PointerEvent) => {
    const g = grip.current;
    grip.current = null;
    clearTimeout(turning.current); turning.current = 0; turned.current = false;
    if (!g?.moved) return;
    if (g.kind === "slide") {
      if (calm) { const by = g.last.x > g.x ? -1 : 1; if (allowed(view! + by)) setView(view! + by); return; }
      settle(e.timeStamp - g.last.time > 80 ? 0 : g.speed);
      return;
    }
    handRef.current = false;
    setHeld(false);
    if (!span) return;
    send(elastic.pulled, span.to, 20);
    if (e.type === "pointercancel") choose(null);
    else if (!g.fresh || span.from !== span.to) commit(span); // still on the day it began: that was a click, and the other end comes next
  };
  React.useEffect(() => () => clearTimeout(turning.current), []);
  const pick = (day: number) => {
    if (!range) { commit({ from: day, to: day }); return; }
    if (choosing && span) commit({ from: span.from, to: reach(span.from, day) });
    else choose({ from: day, to: day });
  };

  /* the keyboard */

  const [focus, setFocus] = React.useState<number | null>(null);
  const jump = React.useRef(false);
  const start = view === null ? 0 : firstOf(view), finish = view === null ? 0 : firstOf(view + 1) - 1;
  const inView = (day: number | null | undefined): day is number => day != null && day >= start && day <= finish;
  const stop = inView(focus) ? focus : inView(span?.to) ? span!.to : inView(span?.from) ? span!.from : inView(today) ? today : start; // the one day that Tab goes to
  React.useEffect(() => {
    if (!jump.current) return;
    const day = box.current!.querySelector<HTMLElement>(`[data-month="${view}"] [data-day="${stop}"]`);
    if (!day) return; // its month is still on its way
    jump.current = false;
    day.focus({ preventScroll: true });
  }, [stop, view, near, stand]);
  const keys = (e: React.KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(e);
    if (e.defaultPrevented || view === null) return;
    if (e.key === "Escape" && choosing) { e.preventDefault(); e.stopPropagation(); choose(null); return; }
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -mod(stop - sheetOf(view, weekStart).start, 7), End: 6 - mod(stop - sheetOf(view, weekStart).start, 7) }[e.key];
    const months = { PageUp: e.shiftKey ? -12 : -1, PageDown: e.shiftKey ? 12 : 1 }[e.key];
    if (by === undefined && months === undefined) return;
    e.preventDefault();
    let day = stop + (by ?? 0);
    if (months) { const to = firstOf(view + months); day = Math.min(to + stop - start, firstOf(view + months + 1) - 1); }
    day = clamp(day, ...bounds);
    if (day === stop) return;
    jump.current = true;
    setFocus(day);
    if (monthOf(day) !== view) setView(monthOf(day));
    if (choosing && span) choose({ from: span.from, to: reach(span.from, day) });
  };

  return (
    <div data-slot="date-picker-months" className={cn("relative", className)} onKeyDown={keys} {...props}>
      <div aria-hidden data-slot="date-picker-weekdays" className={cn("grid grid-cols-7 pb-1 text-center text-[13px] leading-6 text-muted-foreground", classNames?.weekdays)}>{weekdays.map((day, i) => <span key={i} data-slot="date-picker-weekday" className={cn("truncate", classNames?.weekday)}>{day}</span>)}</div>
      <div
        className={cn("touch-pan-y overflow-clip", held && "cursor-grabbing")}
        style={{ height: HEIGHT, marginInline: -GAP, paddingInline: GAP, maskImage: `linear-gradient(to right, transparent, #000 ${GAP}px, #000 calc(100% - ${GAP}px), transparent)` }}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        // Out of reach, the elastic goes back to where it is held.
        onPointerLeave={(e) => { if (!grip.current && choosing && span && e.pointerType === "mouse") choose({ from: span.from, to: span.from }); }}
        onClickCapture={(e) => { if (dragged.current) { e.preventDefault(); e.stopPropagation(); dragged.current = false; } }}
        onClick={(e) => { const day = cellOf(e); if (day !== null && !isOff(day)) { setFocus(day); pick(day); } }}
        onDragStart={(e) => e.preventDefault()}
      >
        <div ref={box} className="relative h-full">{months.map((at) => (
          <Month
            key={at} at={at} sheet={sheetOf(stand?.at === at ? stand.month : at, weekStart)} front={at === view} width={width} slide={slide} elastic={elastic} drop={drop}
            range={range} span={span} today={today} stop={stop} isOff={isOff} isTaken={isTaken} sayMonth={sayMonth} sayDay={sayDay} classNames={classNames}
          />
        ))}</div>
      </div>
      <span role="status" className="sr-only">{view !== null && sayMonth(firstOf(view))}</span>
    </div>
  );
}

type MonthProps = {
  at: number; sheet: Sheet; front: boolean; width: number; slide: MotionValue<number>; elastic: Elastic; drop: Drop; range: boolean; span: Span | null;
  today: number | null; stop: number; isOff: (day: number) => boolean; isTaken: (day: number) => boolean; sayMonth: (day: number) => string; sayDay: (day: number) => string; classNames: DatePickerMonthsProps["classNames"];
};
/** One month. Its numbers are drawn twice: the second copy only shows through the beads. */
function Month({ at, sheet, front, width, slide, elastic, drop, range, span, today, stop, isOff, isTaken, sayMonth, sayDay, classNames }: MonthProps) {
  const x = useTransform(slide, (now) => `calc(${(at - now) * 100}% + ${(at - now) * GAP * 2}px)`);
  const cell = width / 7, { held, pulled, rest, size, old } = elastic;
  const shape = useTransform(() => {
    if (!range) return drop.month.get() === sheet.month && size.get() > 0.01 ? { line: "", beads: drawDrop(sheet, cell, drop.x.get(), drop.y.get(), drop.tailX.get(), drop.tailY.get(), size.get()) } : { line: "", beads: "" };
    const now = size.get() > 0.01 ? drawRange(sheet, cell, [held, pulled], rest.get(), size.get()) : { line: "", beads: "" };
    if (old.size.get() < 0.01) return now;
    const before = drawRange(sheet, cell, [old.held, old.pulled], Math.abs(old.held.day.get() - old.pulled.day.get()), old.size.get());
    return { line: now.line + before.line, beads: now.beads + before.beads };
  });
  const line = useTransform(shape, (s) => s.line || "M0 0"), beads = useTransform(shape, (s) => `path("${s.beads || "M0 0"}")`);
  const low = span ? Math.min(span.from, span.to) : 0, high = span ? Math.max(span.from, span.to) : -1;
  const days = Array.from({ length: sheet.last - sheet.first + 1 }, (_, i) => sheet.first + i);
  const spot = (day: number): React.CSSProperties => ({ left: `${(mod(day - sheet.start, 7) / 7) * 100}%`, top: sheet.top + Math.floor((day - sheet.start) / 7) * sheet.pitch, height: sheet.pitch });
  const number = cn("absolute grid w-[14.2857%] place-items-center text-[15px] font-medium tabular-nums", classNames?.day);
  const weeks = Array.from({ length: sheet.rows }, (_, row) => days.filter((day) => Math.floor((day - sheet.start) / 7) === row));
  return (
    <motion.div data-month={sheet.month} inert={!front} style={{ x }} className="absolute inset-0">
      {width > 0 && <svg aria-hidden className="pointer-events-none absolute inset-0 size-full overflow-visible"><motion.path d={line} data-slot="date-picker-band" className={cn("fill-(--dates) opacity-15 dark:opacity-25", classNames?.band)} /></svg>}
      <div role="grid" aria-label={sayMonth(sheet.first)} aria-multiselectable={range || undefined}>
        {weeks.map((week) => (
          <div key={week[0]} role="row">
            {week.map((day) => {
              const off = isOff(day), inside = day >= low && day <= high, end = day === low || day === high;
              return (
                <div key={day} role="gridcell" data-slot="date-picker-day" aria-selected={inside} className={number} style={spot(day)}>
                  <button
                    type="button" data-day={day} tabIndex={day === stop ? 0 : -1} aria-disabled={off || undefined} aria-label={sayDay(day)} aria-current={day === today ? "date" : undefined}
                    className={cn(
                      "group relative grid size-full cursor-pointer place-items-center outline-none aria-disabled:cursor-default aria-disabled:text-muted-foreground/45",
                      off && isTaken(day) && "line-through",
                      // Taking an end with a finger must not scroll the page.
                      range && inside && end && "cursor-grab touch-none active:cursor-grabbing",
                      !width && inside && (end ? "text-card before:absolute before:-z-10 before:size-10 before:rounded-full before:bg-(--dates)" : "before:absolute before:inset-x-0 before:-z-10 before:h-8 before:bg-(--dates)/15"),
                    )}
                  >
                    <i aria-hidden className={cn("absolute size-10 max-w-full rounded-full transition-[background-color,box-shadow] group-focus-visible:ring-[3px] group-focus-visible:ring-ring/50", !off && !(inside && end) && "group-hover:bg-foreground/6")} />
                    <span className="relative">{day - sheet.first + 1}</span>
                    {day === today && <Today className={cn("bg-(--dates)", classNames?.today)} />}
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>
      {width > 0 && (
        <motion.div aria-hidden data-slot="date-picker-picked" style={{ clipPath: beads }} className={cn("pointer-events-none absolute inset-0 bg-(--dates) text-card", classNames?.picked)}>
          {days.map((day) => <span key={day} className={number} style={spot(day)}>{day - sheet.first + 1}{day === today && <Today className={cn(classNames?.today, "bg-current")} />}</span>)}
        </motion.div>
      )}
    </motion.div>
  );
}
const Today = ({ className }: { className?: string }) => <i aria-hidden data-slot="date-picker-today" className={cn("absolute left-1/2 top-[calc(50%+10px)] size-1 -translate-x-1/2 rounded-full", className)} />;

/* ---------- words ---------- */

/** A row for what is picked. */
function DatePickerFooter({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="date-picker-footer" className={cn("mt-2 flex min-h-11 items-center justify-between gap-3 px-2 text-[15px]", className)} {...props} />;
}

type DatePickerValueProps = React.ComponentProps<"span"> & {
  /** `Intl.DateTimeFormat` options, such as `{ dateStyle: "medium" }`, or a function that gets a date, such as "2026-12-29". */
  format?: DateFormat;
};
/** The picked dates in words. Its children show until something is picked. */
function DatePickerValue({ format = { month: "short", day: "numeric" }, className, children, ...props }: DatePickerValueProps) {
  const { span, range, locale, labels } = useDatePicker(), say = writer(locale, format);
  const low = span && say(Math.min(span.from, span.to)), high = span && say(Math.max(span.from, span.to));
  return (
    <span data-slot="date-picker-value" className={cn("font-medium tabular-nums", !span && "font-normal text-muted-foreground", className)} {...props}>
      {!low || !high ? children ?? labels.placeholder : range && low !== high ? write(labels.range, { from: low, to: high }) : low}
    </span>
  );
}

/** How many days the range has. Its children can write it another way, such as `{(days) => `${days - 1} nights`}`. */
function DatePickerLength({ className, children, ...props }: Omit<React.ComponentProps<"span">, "children"> & { children?: (days: number) => React.ReactNode }) {
  const { span, labels, locale } = useDatePicker();
  if (!span) return null;
  const days = Math.abs(span.to - span.from) + 1;
  return <span data-slot="date-picker-length" className={cn("tabular-nums text-muted-foreground", className)} {...props}>{children ? children(days) : write(labels.days, { days: days.toLocaleString(locale), count: days })}</span>;
}

const DatePicker = Object.assign(DatePickerRoot, {
  Header: DatePickerHeader, Title: DatePickerTitle, Previous: DatePickerPrevious, Next: DatePickerNext,
  Months: DatePickerMonths, Footer: DatePickerFooter, Value: DatePickerValue, Length: DatePickerLength,
});

export {
  DatePicker, DatePickerHeader, DatePickerTitle, DatePickerPrevious, DatePickerNext, DatePickerMonths, DatePickerFooter, DatePickerValue, DatePickerLength,
  type DateRange, type DatePickerLabels,
};

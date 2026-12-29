"use client";

import * as React from "react";
import { useReducedMotion } from "motion/react";

import { cn } from "@/lib/utils";
import { withLabels, write, type ClassNames, type Label } from "@/registry/default/lib/twiddlekit";
import { useCanvas, type Frame } from "@/registry/default/hooks/use-canvas";

type StreakDay = {
  /** Such as "2026-12-29". Days you leave out count as empty. */
  date: string;
  value: number;
};
/** The texts the calendar writes. Dates and numbers come formatted, and `count` is the plain number, for plurals. */
type StreakCalendarLabels = {
  /** What was counted, on one day or in the whole year. `unit` is one of the two words you pass as `unit`. */
  amount: Label<{ value: string; unit: string; count: number }>;
  /** How long a streak is, for one day and for more. */
  day: Label<{ value: string; count: number }>;
  days: Label<{ value: string; count: number }>;
  /** The current streak and the best one. `days` is one of the two above. */
  streak: Label<{ days: string; count: number }>;
  best: Label<{ days: string; count: number }>;
  /** Where a day sits in its streak, a streak of one, and a day without any. */
  place: Label<{ day: string; length: string }>;
  alone: string;
  off: string;
  /** The slider that the days are to a screen reader, and what it reads out for each. */
  grid: string;
  date: Label<{ date: string; amount: string }>;
};
const LABELS: StreakCalendarLabels = {
  amount: "{value} {unit}", day: "{value} day", days: "{value} days", streak: "{days} in a row", best: "Best this year: {days}",
  place: "Day {day} of {length} in a row", alone: "A day on its own", off: "Day off", grid: "Day", date: "{date}, {amount}",
};
type Cell = { label: string; value: number; level: number; row: number; week: number; month: string | null; /** First and last day of the streak it belongs to. */ run: [number, number] | null };

type StreakCalendarContextValue = {
  cells: Cell[];
  /** Days in a row up to today. An empty today doesn't break it until tomorrow. */
  current: number;
  best: number;
  spot: number | null;
  setSpot: (spot: number | null) => void;
  /** Writes what was counted, how long a streak is, and a plain number. */
  amount: (n: number) => string;
  length: (n: number) => string;
  print: (n: number) => string;
  words: StreakCalendarLabels;
  /** False on the server when no date was passed, because it can't know the visitor's day. */
  ready: boolean;
  /** One for each row, and whether its name always shows. */
  weekdays: { name: string; shown: boolean }[];
};
const StreakCalendarContext = React.createContext<StreakCalendarContextValue | null>(null);

function useStreakCalendar() {
  const context = React.useContext(StreakCalendarContext);
  if (!context) throw new Error("StreakCalendar parts must be placed inside <StreakCalendar>.");
  return context;
}

const DAYS = 365, DAY = 86400000;
const DAY_FORMAT: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" };
type Names = "short" | "narrow" | "long" | string[];

function readYear(days: StreakDay[], end: string, weekStart: number, locale: string, dayFormat: Intl.DateTimeFormatOptions, monthNames: Names): Cell[] {
  const values = new Map(days.map((d) => [d.date, d.value]));
  const last = Date.parse(`${end}T00:00:00Z`); // dates only, so time zones can't move a day
  const name = new Intl.DateTimeFormat(locale, { ...dayFormat, timeZone: "UTC" });
  const month = typeof monthNames === "string" ? new Intl.DateTimeFormat(locale, { month: monthNames, timeZone: "UTC" }) : null;
  const monthOf = (d: Date) => (month ? month.format(d) : (monthNames[d.getUTCMonth()] ?? ""));
  const dates = Array.from({ length: DAYS }, (_, i) => new Date(last - (DAYS - 1 - i) * DAY));
  const found = dates.map((d) => Math.max(0, values.get(d.toISOString().slice(0, 10)) ?? 0));
  // Four levels with as many busy days in each, so one huge day doesn't make the others look empty.
  const busy = found.filter(Boolean).sort((a, b) => a - b);
  const steps = [0.25, 0.5, 0.75].map((q) => busy[Math.floor(q * busy.length)]), most = busy[busy.length - 1];
  // The busiest days are always the darkest, also when every day counts for one.
  const levelOf = (n: number) => (!n ? 0 : n === most ? 4 : 1 + steps.filter((s) => n > s).length);
  const shift = (dates[0].getUTCDay() - weekStart + 7) % 7;
  const cells = dates.map((d, i): Cell => ({
    label: name.format(d), value: found[i], level: levelOf(found[i]),
    row: (i + shift) % 7, week: Math.floor((i + shift) / 7), month: d.getUTCDate() === 1 ? monthOf(d) : null, run: null,
  }));
  for (let i = 0; i < DAYS; i++) {
    if (!found[i]) continue;
    let e = i;
    while (e + 1 < DAYS && found[e + 1]) e++;
    for (let k = i; k <= e; k++) cells[k].run = [i, e];
    i = e;
  }
  return cells;
}

/** The names beside the rows, in the order of the rows. */
function readWeekdays(shown: "all" | number[], names: Names, weekStart: number, locale: string) {
  const format = typeof names === "string" ? new Intl.DateTimeFormat(locale, { weekday: names, timeZone: "UTC" }) : null;
  return Array.from({ length: 7 }, (_, row) => {
    const day = (row + weekStart) % 7;
    return { name: format ? format.format(Date.UTC(2023, 0, 1 + day)) : names[day] ?? "", shown: shown === "all" || shown.includes(day) }; // 1 January 2023 is a Sunday
  });
}
const lengthOf = (run: Cell["run"]) => (run ? run[1] - run[0] + 1 : 0);

type StreakCalendarProps = React.ComponentProps<"div"> & {
  days: StreakDay[];
  /**
   * The last day shown, such as "2026-12-29". Today in UTC when left out, so pass the date where your visitor is.
   * It also puts the total and the streaks in the server's HTML. Without it, they stay blank until the browser knows the date.
   */
  today?: string;
  /** What is being counted, for one and for many. */
  unit?: [one: string, many: string];
  /** 0 for Sunday, 1 for Monday. */
  weekStart?: 0 | 1;
  /** The weekdays named beside the rows, from 0 for Sunday to 6 for Saturday, or "all". An empty list hides the names. */
  weekdays?: "all" | number[];
  /** How the weekdays are written, or seven names of your own, starting with Sunday. */
  weekdayNames?: Names;
  /** How the months are written, or twelve names of your own, starting with January. */
  monthNames?: Names;
  /** How the day someone points at is written: any `Intl.DateTimeFormat` options, such as `{ dateStyle: "long" }`. */
  dayFormat?: Intl.DateTimeFormatOptions;
  locale?: string;
  labels?: Partial<StreakCalendarLabels>;
};
const EVERY_OTHER = [1, 3, 5];
const BLANK = "\u00a0"; // keeps the line's place
const never = () => () => {};
const readToday = () => new Date().toISOString().slice(0, 10);

/**
 * A year of days that ripples out from the one you point at.
 * Its colour is one CSS variable: `className="[--streak:var(--sale)]"`.
 */
function StreakCalendarRoot({
  days, today, unit: [one, many] = ["entry", "entries"], weekStart = 1, weekdays = EVERY_OTHER, weekdayNames = "short", monthNames = "short",
  dayFormat = DAY_FORMAT, locale = "en-US", labels, className, children, ...props
}: StreakCalendarProps) {
  const [spot, setSpot] = React.useState<number | null>(null);
  // The date is read in the browser only. A page made in advance would keep the day it was made.
  const now = React.useSyncExternalStore(never, readToday, () => null);
  const ready = !!(today ?? now), end = today ?? now ?? "2000-01-01";
  const cells = React.useMemo(() => readYear(days, end, weekStart, locale, dayFormat, monthNames), [days, end, weekStart, locale, dayFormat, monthNames]);
  const writing = React.useMemo(() => {
    const words = withLabels(LABELS, labels), print = (n: number) => n.toLocaleString(locale);
    return {
      words, print,
      amount: (n: number) => write(words.amount, { value: print(n), unit: n === 1 ? one : many, count: n }),
      length: (n: number) => write(n === 1 ? words.day : words.days, { value: print(n), count: n }),
    };
  }, [labels, locale, one, many]);
  const context = React.useMemo(() => ({
    cells, spot, setSpot, ready, ...writing,
    current: lengthOf((cells[DAYS - 1].run ?? cells[DAYS - 2].run)),
    best: Math.max(...cells.map((c) => lengthOf(c.run))),
    weekdays: readWeekdays(weekdays, weekdayNames, weekStart, locale),
  }), [cells, spot, ready, writing, locale, weekdays, weekdayNames, weekStart]);
  return (
    <StreakCalendarContext.Provider value={context}>
      <div
        data-slot="streak-calendar"
        className={cn("w-full max-w-[640px] select-none rounded-3xl border bg-card p-6 pt-5 text-card-foreground [--streak:var(--visitor)]", className)}
        {...props}
      >
        {children}
      </div>
    </StreakCalendarContext.Provider>
  );
}

/** A row for the title and the total. */
function StreakCalendarHeader({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="streak-calendar-header" className={cn("flex justify-between gap-4 text-[15px] leading-7 text-muted-foreground max-[359px]:gap-2 max-[359px]:text-sm/7", className)} {...props} />;
}

/** The title. It names the day instead while someone points at one. */
function StreakCalendarTitle({ className, children, ...props }: React.ComponentProps<"span">) {
  const { cells, spot } = useStreakCalendar();
  return <span data-slot="streak-calendar-title" className={cn("min-w-0 truncate", className)} {...props}>{spot === null ? children : cells[spot].label}</span>;
}

/** Everything in the year, added up. */
function StreakCalendarTotal({ className, ...props }: Omit<React.ComponentProps<"span">, "children">) {
  const { cells, amount, ready } = useStreakCalendar();
  return <span data-slot="streak-calendar-total" className={cn("shrink-0 tabular-nums", className)} {...props}>{ready ? amount(cells.reduce((a, c) => a + c.value, 0)) : BLANK}</span>;
}

/** The current streak, or what happened on the day someone points at. */
function StreakCalendarCount({ className, ...props }: Omit<React.ComponentProps<"p">, "children">) {
  const { cells, spot, current, amount, length, words, ready } = useStreakCalendar();
  return (
    <p data-slot="streak-calendar-count" className={cn("text-[32px] font-semibold leading-tight tracking-tight tabular-nums max-[359px]:text-[26px]", className)} {...props}>
      {!ready ? BLANK : spot === null ? write(words.streak, { days: length(current), count: current }) : amount(cells[spot].value)}
    </p>
  );
}

/** The best streak, or where a day sits in its own. */
function StreakCalendarDetail({ className, ...props }: Omit<React.ComponentProps<"p">, "children">) {
  const { cells, spot, best, length, print, words, ready } = useStreakCalendar();
  const about = () => {
    if (spot === null) return write(words.best, { days: length(best), count: best });
    const run = cells[spot].run;
    if (!run) return words.off;
    return run[0] === run[1] ? words.alone : write(words.place, { day: print(spot - run[0] + 1), length: print(lengthOf(run)) });
  };
  return (
    <p data-slot="streak-calendar-detail" className={cn("mt-1 text-[15px] text-muted-foreground tabular-nums", className)} {...props}>
      {ready ? about() : BLANK}
    </p>
  );
}

/* ---------- grid ---------- */

const HEAD = 22, GAP = 12; // room for the months above a band of weeks, and between two bands
type Ripple = { week: number; row: number; age: number; power: number; reach: number };
type Memory = { size: number[]; ink: number[]; joined: number[]; /** From 0 for an empty day to 1 for a busy one. */ full: number[]; ripples: Ripple[]; /** The day pointed at, until it has sent its ripple. */ rest: { at: number; age: number } | null; lens: { week: number; row: number; on: number }; cells: Cell[] | null; age: number; look: { accent: string; quiet: string; font: string } };

/** One band of 53 weeks, or two bands of 27 on a narrow card. */
function layout(width: number, height: number) {
  const columns = height / width > 0.3 ? 27 : 53, pitch = width / columns, first = columns === 27 ? 26 : 53;
  return {
    pitch, columns,
    place: (c: Cell) => {
      const band = c.week < first ? 0 : 1;
      return { band, x: (c.week - band * first + 0.5) * pitch, top: band * (pitch * 7 + HEAD + GAP), y: band * (pitch * 7 + HEAD + GAP) + HEAD + (c.row + 0.5) * pitch };
    },
  };
}

type GridClassNames = ClassNames<"days" | "weekdays" | "weekday">;

/** The weekdays beside the rows, once for each band of weeks. The one you point at always shows its name, and the ones it would touch make room. */
function StreakCalendarWeekdays({ at, pitch, classNames }: {
  at: { band: number; row: number } | null;
  /** The height of a row, 0 until it is measured. */
  pitch: number;
  classNames?: GridClassNames;
}) {
  const { weekdays } = useStreakCalendar();
  if (!weekdays.some((d) => d.shown)) return null;
  const close = weekdays.some((d, row) => d.shown && weekdays[row + 1]?.shown); // names in rows next to each other are as small as the rows
  // Rows can be too low for that. Then a name leaves room for the one above it.
  const fits = weekdays.reduce<boolean[]>((all, d, row) => [...all, pitch > 0 && d.shown && !(pitch < 9 && all[row - 1])], []);
  return (
    <div aria-hidden data-slot="streak-calendar-weekdays" className={cn("flex flex-col pr-2 text-muted-foreground", close ? "text-[clamp(9px,3.2cqw,12px)] @md/streak:text-[clamp(9px,1.7cqw,12px)]" : "text-[clamp(9px,4cqw,12px)]", classNames?.weekdays)}>
      {[0, 1].map((band) => (
        <div key={band} className={cn("grid flex-1 grid-rows-7 pt-[22px]", band === 1 && "mt-3 @md/streak:hidden")}>
          {weekdays.map(({ name }, row) => {
            const off = at?.band === band ? Math.abs(at.row - row) : 9, here = off === 0;
            const seen = here || (fits[row] && !(off === 1 && !fits[at!.row]));
            // Without a height of their own, the names can't make the rows taller than the days.
            return <span key={row} data-slot="streak-calendar-weekday" className={cn("flex h-0 items-center self-center whitespace-nowrap transition-[color,opacity] duration-200", here && "text-foreground", !seen && "opacity-0", classNames?.weekday)}>{name}</span>;
          })}
        </div>
      ))}
    </div>
  );
}

/** The days. Point at one, or slide a finger along them. Arrow keys work too. */
function StreakCalendarGrid({ className, classNames, ...props }: Omit<React.ComponentProps<"div">, "children"> & { classNames?: GridClassNames }) {
  const { cells, spot, setSpot, amount, words, ready } = useStreakCalendar();
  const canvas = React.useRef<HTMLCanvasElement>(null);
  const memory = React.useRef<Memory>({
    size: [], ink: [], joined: [], full: [], ripples: [], rest: null, lens: { week: 0, row: 0, on: 0 }, cells: null, age: 0, look: { accent: "", quiet: "", font: "" },
  });
  const calm = useReducedMotion();
  const later = React.useRef(0);
  React.useEffect(() => () => window.clearTimeout(later.current), []);

  const { width, height } = useCanvas(canvas, (frame) => {
    const m = memory.current;
    if (frame.repaint) {
      const css = getComputedStyle(canvas.current!);
      m.look = { accent: css.color, quiet: css.caretColor, font: css.fontFamily }; // the caret colour is only a way to read a second one
    }
    drawYear(m, frame, cells, spot, !!calm);
  });

  const point = (e: React.PointerEvent<HTMLElement>) => {
    const el = e.currentTarget, box = el.getBoundingClientRect(), { place, pitch } = layout(width, height);
    if (!width) return;
    // It may be in something that is made smaller.
    const x = ((e.clientX - box.left) * el.offsetWidth) / box.width, y = ((e.clientY - box.top) * el.offsetHeight) / box.height;
    let near = -1, best = (pitch * 1.6) ** 2;
    cells.forEach((c, i) => { const p = place(c), d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < best) { best = d; near = i; } });
    if (near < 0) { setSpot(null); return; }
    if (near !== spot) { setSpot(near); memory.current.rest = { at: near, age: 0 }; }
  };
  const leave = () => { memory.current.rest = null; setSpot(null); };
  const { place, pitch } = layout(width, height);

  return (
    <div data-slot="streak-calendar-grid" className={cn("@container/streak mt-4", className)} {...props}>
      <div className="flex">
        <StreakCalendarWeekdays classNames={classNames} pitch={pitch} at={spot === null ? null : { band: place(cells[spot]).band, row: cells[spot].row }} />
        <div className="@container min-w-0 flex-1">
          <canvas
            ref={canvas} data-slot="streak-calendar-days" role="slider" tabIndex={0} aria-label={words.grid} aria-valuemin={0} aria-valuemax={DAYS - 1} aria-valuenow={spot ?? DAYS - 1}
            aria-valuetext={ready ? write(words.date, { date: cells[spot ?? DAYS - 1].label, amount: amount(cells[spot ?? DAYS - 1].value) }) : undefined}
            className={cn("block h-[calc(200cqw/27*7+56px)] w-full cursor-crosshair touch-pan-y rounded-lg text-(--streak) caret-muted-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-offset-4 focus-visible:ring-offset-card @md/streak:h-[calc(100cqw/53*7+22px)]", classNames?.days)}
            onPointerDown={(e) => { window.clearTimeout(later.current); e.currentTarget.setPointerCapture(e.pointerId); point(e); }}
            onPointerMove={(e) => { if (e.pointerType === "mouse" || e.buttons) point(e); }}
            // After a tap the day stays a moment, or a finger would cover it all the time it shows.
            onPointerUp={(e) => { if (e.pointerType !== "mouse") later.current = window.setTimeout(leave, 1600); }}
            onPointerLeave={(e) => { if (e.pointerType === "mouse") leave(); }} onPointerCancel={leave} onBlur={leave}
            onKeyDown={(e) => {
              const by = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 }[e.key];
              if (e.key === "Escape") leave();
              if (!by) return;
              e.preventDefault();
              const next = Math.max(0, Math.min(DAYS - 1, spot === null ? DAYS - 1 : spot + by));
              setSpot(next);
              memory.current.rest = { at: next, age: 0 };
            }}
          />
        </div>
      </div>
    </div>
  );
}

const SIZES = [0.34, 0.54, 0.65, 0.76, 0.86], INKS = [0.24, 0.45, 0.62, 0.82, 1];
const smooth = (t: number) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };
/** Seconds a ripple lasts. */
const lifeOf = (r: Ripple) => 1.1 + r.reach * 0.035;
const toward = (from: number, to: number, dt: number, speed: number) => from + (to - from) * (1 - Math.exp(-speed * dt));

function drawYear(m: Memory, { g, width, height, dt }: Frame, cells: Cell[], spot: number | null, calm: boolean) {
  const { pitch, columns, place } = layout(width, height);
  const today = cells[DAYS - 1];
  m.age += dt;
  // More on a day than before: the news travels through the year from there.
  if (m.cells && m.cells !== cells && !calm) {
    const old = m.cells, more = cells.filter((c, i) => c.label === old[i].label && c.value > old[i].value);
    // A few days that change are news. More than that is another set of data.
    if (more.length < 4) for (const { week, row } of more) m.ripples.push({ week, row, age: 0, power: 0.6, reach: 46 });
  }
  m.cells = cells;
  // A day sends its ripple once the pointer rests on it, and not right after another, so sliding along the year stays quiet.
  if (m.rest && (m.rest.age += dt) > 0.12 && !m.ripples.some((r) => r.age < 0.6)) {
    const { week, row } = cells[m.rest.at];
    if (!calm) m.ripples.push({ week, row, age: 0, power: 0.55, reach: 13 });
    m.rest = null;
  }
  m.ripples = m.ripples.filter((r) => (r.age += dt) < lifeOf(r)).slice(-12);
  const waves = m.ripples.map((r) => {
    const t = r.age / lifeOf(r), front = r.reach * (1 - (1 - t) ** 2); // it slows down as it spreads
    return { ...r, front, wide: 2.4 + front * 0.06, power: r.power * smooth(t / 0.18) * (1 - smooth(t)) };
  });

  const lens = m.lens, at = spot === null ? null : cells[spot];
  if (at) {
    if (lens.on < 0.05) { lens.week = at.week; lens.row = at.row; }
    lens.week = toward(lens.week, at.week, dt, 22);
    lens.row = toward(lens.row, at.row, dt, 22);
  }
  // The days of one streak grow until they join up: the current one, or the one pointed at.
  const run = at ? at.run : today.run ?? cells[DAYS - 2].run;
  lens.on = calm ? (at ? 1 : 0) : toward(lens.on, at ? 1 : 0, dt, 12);

  cells.forEach((c, i) => {
    const { x, y } = place(c);
    const inRun = !!run && i >= run[0] && i <= run[1];
    // At first the days appear in a wave that starts from today.
    const born = calm || m.age * 60 > Math.hypot(today.week - c.week, today.row - c.row);
    const k = calm ? 1000 : 9;
    m.size[i] = toward(m.size[i] ?? 0, born ? SIZES[c.level] : 0, dt, k);
    m.ink[i] = toward(m.ink[i] ?? INKS[c.level], INKS[c.level], dt, k);
    const full = (m.full[i] = toward(m.full[i] ?? (c.level ? 1 : 0), c.level ? 1 : 0, dt, k));
    m.joined[i] = toward(m.joined[i] ?? 0, inRun && born ? 1 : 0, dt, calm ? 1000 : 10);

    let wave = 0;
    for (const { week, row, front, wide, power } of waves) {
      const off = (Math.hypot(c.week - week, c.row - row) - front) / wide;
      if (Math.abs(off) < 3) wave += power * Math.exp(-off * off);
    }
    wave = Math.min(1, wave);
    const close = lens.on * Math.exp(-((c.week - lens.week) ** 2 + (c.row - lens.row) ** 2) / 2.6);
    const up = Math.max(wave, close);
    // Days grow only into the space around them, so nothing ever overlaps.
    const own = m.size[i] + (0.9 - m.size[i]) * m.joined[i] * full;
    const size = pitch * (own + (0.98 - own) * up * (0.6 + 0.4 * full));
    g.beginPath();
    g.roundRect(x - size / 2, y - size / 2, size, size, size * (0.5 - 0.2 * full));
    const lit = Math.max(wave, 0.25 * m.joined[i]) * full + wave * 0.3 * (1 - full), ink = m.ink[i] + (1 - m.ink[i]) * lit;
    // A day that fills up or empties fades from one colour into the other.
    for (const [color, part] of [[m.look.quiet, 1 - full], [m.look.accent, full]] as const) {
      if (part < 0.01) continue;
      g.fillStyle = color;
      g.globalAlpha = ink * part;
      g.fill();
    }
  });

  g.globalAlpha = 1;
  g.fillStyle = m.look.quiet;
  g.font = `12px ${m.look.font}`;
  g.textBaseline = "top";
  let last = -9, end = -9;
  for (const c of cells) {
    const { x, top } = place(c), column = Math.round(x / pitch - 0.5), from = Math.max(2, x - pitch * 0.45); // the first letter may lean out a little
    if (!c.month || column > columns - 2.2 || (column >= last && (column - last < 3 || from < end + 3))) continue;
    g.fillText(c.month, from, top);
    last = column;
    end = from + g.measureText(c.month).width;
  }
}

const StreakCalendar = Object.assign(StreakCalendarRoot, {
  Header: StreakCalendarHeader,
  Title: StreakCalendarTitle,
  Total: StreakCalendarTotal,
  Count: StreakCalendarCount,
  Detail: StreakCalendarDetail,
  Grid: StreakCalendarGrid,
});

export {
  StreakCalendar, StreakCalendarHeader, StreakCalendarTitle, StreakCalendarTotal, StreakCalendarCount, StreakCalendarDetail, StreakCalendarGrid,
  type StreakCalendarLabels, type StreakDay,
};

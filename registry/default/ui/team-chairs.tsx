"use client";

import * as React from "react";
import { useReducedMotion } from "motion/react";

import { cn } from "@/lib/utils";
import { useCanvas } from "@/registry/default/hooks/use-canvas";
import { withLabels, write, type ClassNames, type Label } from "@/registry/default/lib/twiddlekit";
import { RollingNumber } from "@/registry/default/ui/rolling-number";

type Member = { name: string; /** A picture. Without one, the initials are shown. */ src?: string };
/** The texts around the table. Numbers come formatted, and `count` is the plain one, for plurals. */
type TeamChairsLabels = {
  /** Behind the number of seats. */
  seats: Label<{ count: number }>;
  /** Who sits already. */
  note: Label<{ taken: string; free: string; count: number }>;
  full: Label<{ taken: string; count: number }>;
  /** The same place, when you don't say who sits already. */
  empty: string;
  each: Label<{ price: string }>;
  /** For screen readers: the end of the table you pull, what it says, and the two buttons. */
  name: string;
  value: Label<{ seats: string; total: string; count: number }>;
  add: string;
  remove: string;
};
const LABELS: TeamChairsLabels = {
  seats: ({ count }) => (count === 1 ? "seat" : "seats"),
  note: "{taken} taken, {free} free", full: ({ taken, count }) => (count === 1 ? "Taken" : `All ${taken} taken`), empty: "Pull the table for more", each: "{price} a seat",
  name: "Seats", value: ({ seats, total, count }) => `${seats} ${count === 1 ? "seat" : "seats"}, ${total}`, add: "Add a seat", remove: "Remove a seat",
};

type TeamChairsContextValue = {
  seats: number;
  min: number;
  max: number;
  members: Member[];
  set: (seats: number) => void;
  each: number;
  total: number;
  count: (value: number) => string;
  money: (value: number) => string;
  moneyFormat: (value: number) => Intl.NumberFormatOptions;
  locale: string;
  words: TeamChairsLabels;
};
const TeamChairsContext = React.createContext<TeamChairsContextValue | null>(null);

function useTeamChairs() {
  const context = React.useContext(TeamChairsContext);
  if (!context) throw new Error("TeamChairs parts must be placed inside <TeamChairs>.");
  return context;
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const NOBODY: Member[] = [];

type TeamChairsProps = Omit<React.ComponentProps<"div">, "defaultValue"> & {
  /** How many seats. Set it together with `onValueChange` to control it yourself. */
  value?: number;
  defaultValue?: number;
  onValueChange?: (seats: number) => void;
  min?: number;
  /** With more `members` than this, there is a seat for each of them. */
  max?: number;
  /** The price of one seat, or a function that gives it for a number of seats. */
  price?: number | ((seats: number) => number);
  /** Who sits already. They take the first chairs. */
  members?: Member[];
  /** Sends the number along with a form. */
  name?: string;
  locale?: string;
  /** How prices are written: any `Intl.NumberFormat` options, such as `{ style: "currency", currency: "EUR" }`. */
  format?: Intl.NumberFormatOptions;
  labels?: Partial<TeamChairsLabels>;
};

/** Seats for a team, as chairs around a table. Pull the table longer and more chairs come up to it. */
function TeamChairsRoot({ value, defaultValue, onValueChange, min = 1, max = 100, price = 0, members = NOBODY, name, locale = "en-US", format, labels, className, children, ...props }: TeamChairsProps) {
  const top = Math.max(1, Math.round(max), members.length), least = clamp(Math.max(Math.round(min), members.length), 1, top);
  const [own, setOwn] = React.useState(defaultValue ?? least);
  const seats = clamp(Math.round(value ?? own), least, top);
  const context = React.useMemo<TeamChairsContextValue>(() => {
    const whole = new Intl.NumberFormat(locale), each = typeof price === "function" ? price(seats) : price;
    // Cents only when there are some, and the currency has them.
    const moneyFormat = (amount: number): Intl.NumberFormatOptions => ({ style: "currency", currency: "USD", ...(Math.abs(amount - Math.round(amount)) < 0.005 && format?.notation !== "compact" ? { minimumFractionDigits: 0 } : {}), ...format });
    return {
      seats, min: least, max: top, members, each, total: each * seats, locale, moneyFormat, words: withLabels(LABELS, labels),
      count: (n) => whole.format(n), money: (amount) => new Intl.NumberFormat(locale, moneyFormat(amount)).format(amount),
      set: (to) => { const next = clamp(Math.round(to), least, top); if (next !== seats) { setOwn(next); onValueChange?.(next); } },
    };
  }, [seats, least, top, members, price, locale, format, labels, onValueChange]);
  return (
    <TeamChairsContext.Provider value={context}>
      <div data-slot="team-chairs" className={cn("w-full max-w-[380px] select-none rounded-3xl border bg-card py-5 text-card-foreground", className)} {...props}>
        {children}
        {name && <input type="hidden" name={name} value={seats} />}
      </div>
    </TeamChairsContext.Provider>
  );
}

/* ---------- words ---------- */

/** How many seats. Children replace the word behind the number. */
function TeamChairsCount({ className, classNames, children, ...props }: React.ComponentProps<"p"> & { classNames?: ClassNames<"number" | "digit" | "symbol"> }) {
  const { seats, locale, words } = useTeamChairs();
  return (
    <p data-slot="team-chairs-count" className={cn("flex items-baseline gap-1.5 px-6 text-muted-foreground", className)} {...props}>
      <RollingNumber data-slot="team-chairs-number" value={seats} locale={locale} classNames={{ digit: classNames?.digit, symbol: classNames?.symbol }} className={cn("text-5xl leading-tight font-semibold tracking-tight text-foreground", classNames?.number)} />
      {children ?? write(words.seats, { count: seats })}
    </p>
  );
}

/** What they cost together. Put what it is for behind it as children, such as "a month". */
function TeamChairsPrice({ className, classNames, children, ...props }: React.ComponentProps<"p"> & { classNames?: ClassNames<"total" | "digit" | "symbol"> }) {
  const { total, locale, moneyFormat } = useTeamChairs();
  return (
    <p data-slot="team-chairs-price" className={cn("flex items-baseline gap-1 px-6 text-[15px] leading-7 text-muted-foreground", className)} {...props}>
      <RollingNumber data-slot="team-chairs-total" value={total} locale={locale} format={moneyFormat(total)} classNames={{ digit: classNames?.digit, symbol: classNames?.symbol }} className={cn("font-medium text-foreground", classNames?.total)} />
      {children}
    </p>
  );
}

/** The price of one seat, for when it depends on how many there are. */
function TeamChairsEach({ className, children, ...props }: React.ComponentProps<"span">) {
  const { each, money, words } = useTeamChairs();
  return <span data-slot="team-chairs-each" className={cn("tabular-nums", className)} {...props}>{children ?? write(words.each, { price: money(each) })}</span>;
}

/** How many seats are taken, or how to get more when nobody sits yet. */
function TeamChairsNote({ className, children, ...props }: React.ComponentProps<"p">) {
  const { seats, min, max, members, count, words } = useTeamChairs();
  const taken = members.length, free = seats - taken;
  return <p data-slot="team-chairs-note" className={cn("text-[15px] leading-5 text-balance text-muted-foreground tabular-nums", className)} {...props}>{children ?? write(!taken ? (max > min ? words.empty : "") : free ? words.note : words.full, { taken: count(taken), free: count(free), count: taken })}</p>;
}

/* ---------- buttons ---------- */

/** A row for the buttons and the note. */
function TeamChairsFooter({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="team-chairs-footer" className={cn("mt-1 flex items-center gap-2 px-6", className)} {...props} />;
}

/** Does it once, and again and again, faster and faster, while someone holds the button. */
function useHold(act: () => void) {
  const latest = React.useRef(act), timer = React.useRef<ReturnType<typeof setTimeout>>(undefined), pressed = React.useRef(false);
  React.useLayoutEffect(() => { latest.current = act; });
  const stop = React.useCallback(() => clearTimeout(timer.current), []);
  React.useEffect(() => stop, [stop]);
  return {
    onPointerDown: (e: React.PointerEvent) => {
      if (e.pointerType === "mouse" && e.button) return;
      pressed.current = false;
      let wait = 150;
      const again = () => { pressed.current = true; latest.current(); wait = Math.max(28, wait * 0.93); timer.current = setTimeout(again, wait); };
      stop(); timer.current = setTimeout(again, 380);
    },
    onPointerUp: stop, onPointerCancel: stop,
    // A finger also leaves when it lifts, just before the click. A mouse that leaves won't click any more.
    onPointerLeave: (e: React.PointerEvent) => { stop(); if (e.pointerType === "mouse") pressed.current = false; },
    // The click that ends a hold doesn't count. One from the keyboard always does.
    onClick: (e: React.MouseEvent) => { stop(); if (!pressed.current || !e.detail) latest.current(); pressed.current = false; },
  };
}

function Round({ by, label, className, children, onClick, onPointerDown, onPointerUp, onPointerLeave, onPointerCancel, ...props }: React.ComponentProps<"button"> & { by: 1 | -1; label: string }) {
  const { seats, min, max, set } = useTeamChairs();
  const hold = useHold(() => set(seats + by)), end = by > 0 ? seats >= max : seats <= min;
  return (
    <button
      type="button" aria-label={label} aria-disabled={end || undefined}
      className={cn("grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-muted outline-none transition-[opacity,background-color] hover:bg-[color-mix(in_oklab,var(--muted),var(--foreground)_7%)] focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-disabled:cursor-default aria-disabled:opacity-40", className)}
      onPointerDown={(e) => { onPointerDown?.(e); if (!e.defaultPrevented) hold.onPointerDown(e); }}
      onPointerUp={(e) => { onPointerUp?.(e); hold.onPointerUp(); }} onPointerLeave={(e) => { onPointerLeave?.(e); hold.onPointerLeave(e); }} onPointerCancel={(e) => { onPointerCancel?.(e); hold.onPointerCancel(); }}
      onClick={(e) => { onClick?.(e); if (!e.defaultPrevented) hold.onClick(e); }}
      {...props}
    >
      {children ?? <svg viewBox="0 0 16 16" aria-hidden className="size-4 fill-none stroke-current" strokeWidth="1.8" strokeLinecap="round"><path d={by > 0 ? "M8 3v10M3 8h10" : "M3 8h10"} /></svg>}
    </button>
  );
}
/** One seat less. Hold it to go on. Children replace the icon. */
function TeamChairsRemove(props: React.ComponentProps<"button">) {
  return <Round data-slot="team-chairs-remove" by={-1} label={useTeamChairs().words.remove} {...props} />;
}
/** One seat more. */
function TeamChairsAdd(props: React.ComponentProps<"button">) {
  return <Round data-slot="team-chairs-add" by={1} label={useTeamChairs().words.add} {...props} />;
}

/* ---------- the table ---------- */

const SHORT = 0.25; // how long the table is for one seat, as a part of the longest
const BOW = 1.25; // how that grows: the first seats make it longer than the last ones
const FACES = 60; // the people who get a picture or initials, the others are a dot
const MANY = 1500; // the chairs there are at most: with more seats, they are as full as the seats are
const LEFT = 26; // px beside the table, as much as beside the words
const PACE = 13; // how fast things get to their place, springs that never go past

/** How long the table is, from SHORT to 1. */
const lengthFor = (seats: number, max: number) => (max <= 1 ? 1 : SHORT + (1 - SHORT) * (Math.log(Math.max(1, seats)) / Math.log(max)) ** BOW);
const seatsFor = (length: number, max: number) => Math.round(Math.exp(Math.log(max) * clamp((length - SHORT) / (1 - SHORT), 0, 1) ** (1 / BOW)));

/** How many tables there are, how big a chair is, and how deep a table. Another table joins when it makes the chairs clearly bigger. */
function hallFor(seats: number, length: number, height: number) {
  const sizes = (rows: number) => {
    const pitch = length / Math.ceil(Math.ceil(seats / rows) / 2), tall = height / rows, chair = Math.min(34, pitch * 0.8, tall / 3.5);
    // A table, its chairs on both sides, and room to walk to the next one.
    const deep = clamp(tall - chair * 2.5, chair, Math.max(chair, Math.min(46, pitch * 1.15)));
    return { rows, pitch, chair, deep, row: Math.min(tall, deep + chair * 2.5) };
  };
  let best = sizes(1);
  for (let rows = 2; rows <= seats; rows++) { const next = sizes(rows); if (next.chair > best.chair * 1.2) best = next; else if (next.chair < best.chair * 0.8) break; }
  return best;
}

type Spot = { row: number; side: 1 | -1; column: number };
type Chair = Spot & {
  /** Along the table from 0 to 1, across it from -1 to 1, and which table in px. Each with its speed. */
  along: number; alongV: number; at: number; atV: number; y: number; yV: number;
  /** 0 is at the table, 1 is away from it and gone. */
  away: number; awayV: number; late: number; gone: boolean;
  /** Who sits on it, or -1. */
  who: number;
};
type Hall = { length: number; lengthV: number; chair: number; deep: number; rows: number[]; chairs: Chair[]; key: string;
  /** What it was drawn for, and the drawing, once nothing moves any more. */
  goal: string; still: Drawing | null;
};
type Shape = [bottom: Path2D, back: Path2D];
type Drawing = { thick: number; chairs: { kind: "chair" | "taken"; shape: Shape; seen: number }[]; tables: Path2D; leaves: Path2D };

/** The places at the tables, table by table. The tables are as full as each other. */
function spotsFor(seats: number, rows: number) {
  const spots: Spot[] = [];
  for (let row = 0; row < rows; row++) for (let i = 0; i < Math.floor(seats / rows) + (row < seats % rows ? 1 : 0); i++) spots.push({ row, side: i % 2 ? 1 : -1, column: i >> 1 });
  return spots;
}
const nameOf = (spot: Spot) => `${spot.row} ${spot.side} ${spot.column}`;

/** Gives every chair a place, and moves as few of them as it can. People sit together at the first table. */
function seat(chairs: Chair[], seats: number, rows: number, people: number, fresh: (spot: Spot) => Chair) {
  const spots = spotsFor(seats, rows), left = new Map(spots.map((spot) => [nameOf(spot), spot] as const));
  const here = new Map(chairs.filter((chair) => !chair.gone).map((chair) => [nameOf(chair), chair] as const));
  const sitting = new Map(chairs.filter((chair) => chair.who >= 0 && !chair.gone).map((chair) => [chair.who, chair] as const));
  const next = new Set<Chair>(), take = (chair: Chair, spot: Spot, who: number) => { chair.row = spot.row; chair.side = spot.side; chair.column = spot.column; chair.who = who; next.add(chair); left.delete(nameOf(spot)); };
  for (let who = 0; who < people && who < spots.length; who++) {
    const spot = spots[who], there = here.get(nameOf(spot));
    take(sitting.get(who) ?? (there && there.who < 0 && !next.has(there) ? there : fresh(spot)), spot, who);
  }
  const lost: Chair[] = [];
  for (const chair of here.values()) if (!next.has(chair)) { const spot = left.get(nameOf(chair)); if (spot) take(chair, spot, -1); else lost.push(chair); }
  // Whoever lost their place takes the closest free one.
  for (const chair of lost) {
    let best: Spot | undefined, far = Infinity;
    for (const spot of left.values()) { const d = Math.abs(spot.column - chair.column) + Math.abs(spot.row - chair.row) * 3; if (d < far) { far = d; best = spot; } }
    if (best) take(chair, best, -1); else { chair.gone = true; chair.who = -1; }
  }
  for (const spot of [...left.values()]) take(fresh(spot), spot, -1);
  return [...next, ...chairs.filter((chair) => chair.gone)];
}

/** One step towards a place, for a spring that never goes past it. */
const ease = (at: number, speed: number, to: number, dt: number, pace = PACE): [number, number] => { const v = speed + ((to - at) * pace * pace - 2 * pace * speed) * dt; return [at + v * dt, v]; };

function initials(name: string) {
  const words = name.trim().split(/\s+/);
  return ((words[0]?.[0] ?? "") + (words.length > 1 ? words[words.length - 1][0] : "")).toUpperCase();
}

type TeamChairsTableProps = Omit<React.ComponentProps<"div">, "children"> & {
  /** `table`, `chair` and `taken` are drawn: give them a `bg-` colour, and a `border-` colour for the edge or the back. The others are elements. */
  classNames?: ClassNames<"canvas" | "table" | "chair" | "taken" | "member" | "tooltip" | "handle" | "grip">;
};

/** The table and its chairs. Pull its end to make it longer. With many seats, more tables join. */
function TeamChairsTable({ ref, className, classNames, ...props }: TeamChairsTableProps) {
  const { seats, min, max, members, set, total, count, money, words } = useTeamChairs();
  const calm = useReducedMotion() ?? false;
  const shown = Math.min(MANY, seats), faces = shown === seats, taken = faces ? members.length : Math.max(Math.min(1, members.length), Math.floor((members.length * shown) / seats));
  const scene = React.useRef<HTMLDivElement>(null), canvas = React.useRef<HTMLCanvasElement>(null), handle = React.useRef<HTMLDivElement>(null);
  React.useImperativeHandle(ref, () => scene.current!, []);
  const looks = React.useRef<Record<"table" | "chair" | "taken", HTMLElement | null>>({ table: null, chair: null, taken: null });
  const paint = React.useRef<Record<string, string>>({});
  const people = React.useRef<(HTMLElement | null)[]>([]);
  const hall = React.useRef<Hall | null>(null);
  const pull = React.useRef<{ off: number; length: number; zoom: number } | null>(null);
  const [held, setHeld] = React.useState(false);

  useCanvas(canvas, ({ g, width, height, dt, repaint }) => {
    if (repaint || !paint.current.table) for (const key of ["table", "chair", "taken"] as const) {
      const css = getComputedStyle(looks.current[key]!);
      paint.current[key] = css.backgroundColor; paint.current[`${key}Edge`] = css.borderTopColor;
    }
    const room = roomIn(width), long = lengthFor(seats, max) * room, goal = hallFor(shown, long, height - 12), across = Math.ceil(Math.ceil(shown / goal.rows) / 2);
    const rowAt = (row: number) => (Math.min(row, goal.rows - 1) - (goal.rows - 1) / 2) * goal.row, alongAt = (spot: Spot) => (spot.column + 0.5) / across;
    const first = !hall.current, h = (hall.current ??= { length: long, lengthV: 0, chair: goal.chair, deep: goal.deep, rows: Array.from({ length: goal.rows }, (_, i) => rowAt(i)), chairs: [], key: "", goal: "", still: null });

    const wanted = [width, height, long, goal.rows, goal.chair, goal.deep, shown, taken, calm].join(" ");
    if (h.still && !pull.current && h.goal === wanted) { drawHall(g, h.still, paint.current); return; }
    h.goal = wanted; h.still = null;

    // The table: under the hand, or on its way to the length it should have.
    if (pull.current) { h.length = pull.current.length; h.lengthV = 0; }
    else if (calm) h.length = long;
    else [h.length, h.lengthV] = ease(h.length, h.lengthV, long, dt);
    const near = calm ? 1 : 1 - Math.exp(-9 * dt);
    h.chair += (goal.chair - h.chair) * near; h.deep += (goal.deep - h.deep) * near;
    // A new table comes out of the last one, and goes back into it.
    while (h.rows.length < goal.rows) h.rows.push(h.rows[h.rows.length - 1]);
    h.rows = h.rows.map((y, i) => y + (rowAt(i) - y) * near).filter((y, i) => i < goal.rows || Math.abs(y - rowAt(i)) > 0.6);

    // The chairs: new ones come up from outside one after the other, the ones that are too many back away.
    const key = `${shown} ${goal.rows} ${taken}`;
    if (key !== h.key) {
      let late = 0;
      h.key = key;
      h.chairs = seat(h.chairs, shown, goal.rows, taken, (spot) => ({ ...spot, along: alongAt(spot), alongV: 0, at: spot.side, atV: 0, y: rowAt(spot.row), yV: 0, away: first ? 0 : 1, awayV: 0, late: first ? 0 : Math.min(0.3, late++ * 0.03), gone: false, who: -1 }));
    }
    for (const chair of h.chairs) {
      const along = alongAt(chair), y = rowAt(chair.row);
      if (calm) { chair.along = along; chair.at = chair.side; chair.y = y; chair.away = chair.gone ? 1 : 0; continue; }
      if (!chair.gone) { [chair.along, chair.alongV] = ease(chair.along, chair.alongV, along, dt); [chair.at, chair.atV] = ease(chair.at, chair.atV, chair.side, dt); [chair.y, chair.yV] = ease(chair.y, chair.yV, y, dt); }
      chair.late = Math.max(0, chair.late - dt);
      if (!chair.late) [chair.away, chair.awayV] = ease(chair.away, chair.awayV, chair.gone ? 1.15 : 0, dt, chair.gone ? 11 : 9);
    }
    h.chairs = h.chairs.filter((chair) => !chair.gone || chair.away < 1);

    // What moves is drawn chair by chair, what is at rest as one shape: with a thousand of them that is a lot faster.
    const middle = height / 2, size = h.chair, thick = Math.max(1.4, size * 0.15), spare = size * 0.12, shape = (): Shape => [new Path2D(), new Path2D()], rest = { chair: shape(), taken: shape() };
    const drawing: Drawing = { thick, chairs: [], tables: new Path2D(), leaves: new Path2D() };
    let still = !pull.current && Math.abs(h.length - long) < 0.02 && Math.abs(h.chair - goal.chair) < 0.01 && Math.abs(h.deep - goal.deep) < 0.02 && h.rows.length === goal.rows && h.rows.every((y, i) => Math.abs(y - rowAt(i)) < 0.05);
    for (const chair of h.chairs) {
      const x = LEFT + chair.along * h.length, out = chair.side, y = middle + chair.y + chair.at * (h.deep / 2 + size * 0.24) + out * chair.away * Math.max(16, size), kind = chair.who < 0 ? "chair" : "taken";
      if (chair.gone || chair.away > 0.001 || Math.abs(chair.along - alongAt(chair)) * h.length > 0.05 || Math.abs(chair.at - chair.side) > 0.002 || Math.abs(chair.y - rowAt(chair.row)) > 0.05) still = false;
      const alone = chair.away < 0.01 ? rest[kind] : shape();
      chairPath(alone, x, y, size, thick, out);
      if (alone !== rest[kind]) drawing.chairs.push({ kind, shape: alone, seen: Math.max(0, 1 - chair.away) });
      const person = faces && chair.who >= 0 ? people.current[chair.who] : null;
      if (!person) continue;
      person.style.transform = `translate(${x.toFixed(2)}px,${(y + out * size * 0.06).toFixed(2)}px)`;
      person.style.setProperty("--size", (size / 34).toFixed(3));
      person.style.setProperty("--x", `${x.toFixed(1)}px`);
      person.toggleAttribute("data-small", size < 15);
      person.style.opacity = Math.max(0, 1 - chair.away).toFixed(2);
      person.style.visibility = "visible";
    }
    drawing.chairs.push({ kind: "chair", shape: rest.chair, seen: 1 }, { kind: "taken", shape: rest.taken, seen: 1 });
    for (const y of h.rows) {
      const top = middle + y - h.deep / 2;
      drawing.tables.roundRect(LEFT - spare, top, h.length + spare * 2, h.deep, Math.min(12, h.deep * 0.3));
      // The leaves it is made of.
      if (h.length / across > 9) for (let i = 2; i < across; i += 2) { const x = LEFT + (i / across) * h.length; drawing.leaves.moveTo(x, top + 0.5); drawing.leaves.lineTo(x, top + h.deep - 0.5); }
    }
    if (handle.current) { handle.current.style.transform = `translateX(${(LEFT + h.length + spare).toFixed(2)}px)`; handle.current.style.visibility = "visible"; }
    if (still) h.still = drawing;
    drawHall(g, drawing, paint.current);
  });

  const move = (x: number) => {
    const box = scene.current!.getBoundingClientRect(), held = pull.current!, room = roomIn(scene.current!.offsetWidth);
    held.length = clamp((x - box.left) / held.zoom - held.off, lengthFor(min, max) * room, room);
    set(seatsFor(held.length / room, max));
  };
  const drop = () => { pull.current = null; setHeld(false); };
  return (
    <div ref={scene} data-slot="team-chairs-table" className={cn("relative h-52 w-full", className)} {...props}>
      {(["table", "chair", "taken"] as const).map((key) => (
        <i
          key={key} hidden ref={(element) => { looks.current[key] = element; }} data-slot={`team-chairs-look-${key}`}
          className={cn({
            table: "border-[color-mix(in_oklab,var(--foreground)_14%,var(--card))] bg-[color-mix(in_oklab,var(--foreground)_6%,var(--card))]",
            chair: "border-[color-mix(in_oklab,var(--foreground)_30%,var(--card))] bg-[color-mix(in_oklab,var(--foreground)_12%,var(--card))]",
            taken: "border-(--visitor) bg-[color-mix(in_oklab,var(--visitor)_30%,var(--card))]",
          }[key], classNames?.[key])}
        />
      ))}
      <canvas ref={canvas} aria-hidden data-slot="team-chairs-canvas" className={cn("pointer-events-none absolute inset-0 size-full", classNames?.canvas)} />
      {faces && members.slice(0, FACES).map((member, i) => (
        <span key={i} ref={(element) => { people.current[i] = element; }} className="group/member invisible absolute top-0 left-0 size-0 hover:z-20">
          <span data-slot="team-chairs-member" role="img" aria-label={member.name} className={cn("absolute -top-3.5 -left-3.5 grid size-7 scale-(--size) place-items-center overflow-hidden rounded-full bg-[color-mix(in_oklab,var(--visitor)_84%,black)] text-[11px] font-semibold tracking-wide text-white", classNames?.member)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {member.src ? <img src={member.src} alt="" draggable={false} className="size-full object-cover" /> : <span aria-hidden className="group-data-small/member:opacity-0">{initials(member.name)}</span>}
          </span>
          <span aria-hidden data-slot="team-chairs-tooltip" className={cn("pointer-events-none absolute bottom-[calc(14px*var(--size)+5px)] left-0 translate-x-[max(-50%,calc(10px-var(--x)))] rounded-lg bg-foreground px-2.5 py-1 text-xs font-medium whitespace-nowrap text-background opacity-0 transition-opacity duration-150 group-hover/member:opacity-100", classNames?.tooltip)}>{member.name}</span>
        </span>
      ))}
      <div
        ref={handle} role="slider" tabIndex={0} aria-label={words.name} aria-valuemin={min} aria-valuemax={max} aria-valuenow={seats} aria-valuetext={write(words.value, { seats: count(seats), total: money(total), count: seats })}
        data-slot="team-chairs-handle" data-held={held || undefined}
        className={cn("group/handle invisible absolute inset-y-0 left-0 z-10 -ml-3 grid w-11 cursor-ew-resize touch-pan-y place-items-center outline-none", classNames?.handle)}
        onPointerDown={(e) => {
          if ((e.pointerType === "mouse" && e.button) || !hall.current) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          const box = scene.current!.getBoundingClientRect(), zoom = box.width / scene.current!.offsetWidth || 1;
          pull.current = { off: (e.clientX - box.left) / zoom - hall.current.length, length: hall.current.length, zoom };
          setHeld(true);
        }}
        onPointerMove={(e) => { if (pull.current) move(e.clientX); }}
        onPointerUp={drop} onPointerCancel={drop} onLostPointerCapture={drop}
        onKeyDown={(e) => {
          const to = { ArrowRight: seats + 1, ArrowUp: seats + 1, ArrowLeft: seats - 1, ArrowDown: seats - 1, PageUp: seats + 10, PageDown: seats - 10, Home: min, End: max }[e.key];
          if (to === undefined) return;
          e.preventDefault(); set(to);
        }}
      >
        <span data-slot="team-chairs-grip" className={cn("h-9 w-1.5 rounded-full bg-foreground/70 transition-[height,background-color] duration-200 group-hover/handle:h-12 group-hover/handle:bg-foreground group-focus-visible/handle:h-12 group-focus-visible/handle:outline-[2.5px] group-focus-visible/handle:outline-offset-3 group-focus-visible/handle:outline-ring group-focus-visible/handle:outline-solid group-data-held/handle:h-12 group-data-held/handle:bg-foreground motion-reduce:transition-none", classNames?.grip)} />
      </div>
    </div>
  );
}
/** The longest a table gets: room is kept for the handle. */
const roomIn = (width: number) => Math.max(40, width - LEFT - 42);

function drawHall(g: CanvasRenderingContext2D, { thick, chairs, tables, leaves }: Drawing, ink: Record<string, string>) {
  g.lineCap = "round"; g.lineWidth = thick;
  for (const { kind, shape: [bottom, back], seen } of chairs) { g.globalAlpha = seen; g.fillStyle = ink[kind]; g.fill(bottom); g.strokeStyle = ink[`${kind}Edge`]; g.stroke(back); }
  g.globalAlpha = 1; g.lineWidth = 1;
  g.fillStyle = ink.table; g.fill(tables); g.strokeStyle = ink.tableEdge; g.stroke(tables); g.stroke(leaves);
}

/** A chair from above: the seat, and the back that bends round whoever sits there. */
function chairPath([bottom, back]: Shape, x: number, y: number, size: number, thick: number, out: number) {
  const w = size * 0.88, deep = size * 0.84, edge = y + out * (deep / 2 + thick * 0.35), arm = size * 0.2;
  bottom.roundRect(x - w / 2, y - deep / 2, w, deep, size * 0.24);
  back.moveTo(x - w / 2, edge - out * arm); back.quadraticCurveTo(x - w / 2, edge, x - w / 2 + arm, edge); back.lineTo(x + w / 2 - arm, edge); back.quadraticCurveTo(x + w / 2, edge, x + w / 2, edge - out * arm);
}

const TeamChairs = Object.assign(TeamChairsRoot, {
  Count: TeamChairsCount, Price: TeamChairsPrice, Each: TeamChairsEach, Table: TeamChairsTable, Footer: TeamChairsFooter, Note: TeamChairsNote, Remove: TeamChairsRemove, Add: TeamChairsAdd,
});

export { TeamChairs, TeamChairsCount, TeamChairsPrice, TeamChairsEach, TeamChairsTable, TeamChairsFooter, TeamChairsNote, TeamChairsRemove, TeamChairsAdd, type Member, type TeamChairsLabels };

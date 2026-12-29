"use client";

import * as React from "react";
import { AnimatePresence, motion, useAnimationFrame, useInView, useReducedMotion } from "motion/react";

import { cn } from "@/lib/utils";
import { withLabels, write, type ClassNames, type Label } from "@/registry/default/lib/twiddlekit";

/** The texts the shelf writes, all for screen readers. `badge` is the label of the badge. */
type TrophyShelfLabels = {
  /** Read out when a new one comes in. */
  earned: Label<{ badge: string }>;
  /** A badge that is still an outline, for screen readers. */
  notEarned: Label<{ badge: string }>;
};
const LABELS: TrophyShelfLabels = { earned: "Earned: {badge}", notEarned: "{badge}, not earned yet" };

/** One badge as the shelf sees it: a disc that can only roll. `x` and `y` are how far it is from its own place. */
type Disc = {
  value: string; el: HTMLElement; earned: boolean; label: string;
  home: { x: number; y: number } | null; r: number;
  x: number; y: number; vx: number; vy: number;
  state: "still" | "rolling" | "new" | "falling" | "landed" | "held" | "leaving";
  /** Called when it has dropped out of sight, this far down. */
  gone?: () => void;
  drop: number;
};
type Spot = { value: string; label: React.ReactNode; detail?: React.ReactNode };

type TrophyShelfContextValue = {
  discsRef: React.RefObject<Map<string, Disc>>;
  /** What was earned while the page was open, in that order. Goes after what was already there. */
  log: string[];
  earn: (value: string) => void;
  lose: (value: string) => void;
  readyRef: React.RefObject<boolean>;
  /** True while something moves. The shelves rest the remaining time. */
  awakeRef: React.RefObject<boolean>;
  /** The last one earned, for screen readers. */
  news: string;
  setNews: (label: string) => void;
  spot: Spot | null;
  setSpot: (spot: Spot | null, forHowLong?: number) => void;
  /** The badge that the Tab key goes to. */
  stop: string | null;
  setStop: React.Dispatch<React.SetStateAction<string | null>>;
  /** How many badges there are, once they are on the page. */
  count: number;
  setCount: (count: number) => void;
  words: TrophyShelfLabels;
};
const TrophyShelfContext = React.createContext<TrophyShelfContextValue | null>(null);

function useTrophyShelf() {
  const context = React.useContext(TrophyShelfContext);
  if (!context) throw new Error("TrophyShelf parts must be placed inside <TrophyShelf>.");
  return context;
}

/** Badges on shelves. A new one drops in, lands with its own weight and rolls up to the others. */
function TrophyShelfRoot({ labels, className, ...props }: React.ComponentProps<"div"> & { labels?: Partial<TrophyShelfLabels> }) {
  const discsRef = React.useRef(new Map<string, Disc>());
  const readyRef = React.useRef(false);
  const awakeRef = React.useRef(false);
  const timer = React.useRef(0);
  const [log, setLog] = React.useState<string[]>([]);
  const [spot, show] = React.useState<Spot | null>(null);
  const [news, setNews] = React.useState("");
  const [stop, setStop] = React.useState<string | null>(null);
  const [count, setCount] = React.useState(0);
  React.useEffect(() => () => window.clearTimeout(timer.current), []);
  const context = React.useMemo<TrophyShelfContextValue>(() => ({
    discsRef, readyRef, awakeRef, log, news, setNews, spot, stop, setStop, count, setCount, words: withLabels(LABELS, labels),
    earn: (value) => setLog((all) => [...all.filter((v) => v !== value), value]),
    lose: (value) => setLog((all) => all.filter((v) => v !== value)),
    setSpot: (next, forHowLong) => {
      window.clearTimeout(timer.current);
      show(next);
      if (forHowLong) timer.current = window.setTimeout(() => show(null), forHowLong);
    },
  }), [log, news, spot, stop, count, labels]);
  return (
    <TrophyShelfContext.Provider value={context}>
      <div data-slot="trophy-shelf" className={cn("w-full max-w-[400px] select-none overflow-hidden rounded-3xl border bg-card p-6 text-card-foreground", className)} {...props} />
    </TrophyShelfContext.Provider>
  );
}

/** A row for the title and how many there are. */
function TrophyShelfHeader({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="trophy-shelf-header" className={cn("flex justify-between gap-4 text-[15px] leading-7 text-muted-foreground tabular-nums", className)} {...props} />;
}

function TrophyShelfTitle({ className, ...props }: React.ComponentProps<"p">) {
  return <p data-slot="trophy-shelf-title" className={cn("min-w-0 flex-1 font-medium text-card-foreground", className)} {...props} />;
}

/** How much bigger or smaller the page draws it, in case something around it is scaled. */
const zoomOf = (el: HTMLElement) => el.getBoundingClientRect().width / el.offsetWidth || 1;

/* ---------- shelves ---------- */

const GRAVITY = 1500;
const PULL = 7.5; // how eagerly a disc rolls home. It is damped just enough never to go past it.
const DRAG = 300; // how much speed a new one loses each second, once it rolls along the shelf
const LINE = 4; // how thick a shelf is
const SAG = 15; // how fast a shelf is level again
/** Discs get smaller when there are many, so that every collection fits. */
const sizeFor = (count: number) => (count <= 12 ? 64 : count <= 30 ? 50 : count <= 60 ? 38 : 28);

/** How many there are, also when some come in a fragment. */
const countOf = (children: React.ReactNode): number => React.Children.toArray(children).reduce<number>((sum, child) =>
  sum + (React.isValidElement<React.PropsWithChildren>(child) && child.type === React.Fragment ? countOf(child.props.children) : 1), 0);

type Dip = { row: number; at: number; push: number; age: number };

type TrophyShelfShelvesProps = React.ComponentProps<"ul"> & {
  /** How wide a badge is, in pixels. Depends on how many there are when left out. */
  size?: number;
  classNames?: ClassNames<"frame" | "shelf">;
};

/** The shelves. There are as many as it takes. */
function TrophyShelfShelves({ ref, size, className, classNames, style, children, onKeyDown, ...props }: TrophyShelfShelvesProps) {
  const { discsRef, readyRef, awakeRef, log, news, setStop, count, words } = useTrophyShelf();
  const calm = useReducedMotion();
  const list = React.useRef<HTMLUListElement>(null);
  React.useImperativeHandle(ref, () => list.current!);
  const lines = React.useRef<SVGPathElement>(null);
  const seen = useInView(list);
  const dips = React.useRef<Dip[]>([]);
  const width = size ?? sizeFor(count || countOf(children));

  /** Finds everyone's place again. A disc whose place has moved stays where it is, and rolls there. */
  const measure = React.useCallback((jump = false) => {
    const box = list.current!;
    for (const disc of discsRef.current.values()) {
      const item = disc.el.parentElement!, r = disc.el.offsetWidth / 2;
      const home = { x: item.offsetLeft + item.offsetWidth / 2, y: item.offsetTop + item.offsetHeight };
      if (!disc.earned) { disc.home = home; disc.r = r; continue; }
      if (disc.home && !jump && !calm && disc.state !== "new") {
        disc.x += disc.home.x - home.x; disc.y += disc.home.y - home.y;
        if (disc.state === "still" && (disc.x || disc.y)) disc.state = "rolling";
      }
      disc.home = home; disc.r = r;
      if (jump && disc.state === "rolling") { disc.x = disc.y = 0; }
      if (disc.state === "new") {
        disc.state = calm ? "still" : "falling";
        if (!calm) {
          // From above the card, to the side where there is room. It comes down with just the speed that brings it to its place.
          const high = home.y + (box.getBoundingClientRect().top - box.closest("[data-slot=trophy-shelf]")!.getBoundingClientRect().top) / zoomOf(box) + 8;
          disc.x = Math.max(0, Math.min(r * 7, box.clientWidth - r - home.x)); disc.y = -high;
          const lost = Math.sqrt((4 * DRAG * high) / GRAVITY), roll = (Math.sqrt(lost * lost + 4 * disc.x) - lost) / 2;
          disc.vx = -Math.sqrt(2 * DRAG) * roll; disc.vy = 0;
        }
      }
      place(disc);
    }
    awakeRef.current = true;
  }, [awakeRef, calm, discsRef]);

  React.useLayoutEffect(() => {
    // A new one only has its place once it is in the log, which is right after this and still before anything is painted.
    for (const disc of discsRef.current.values()) if (disc.state === "new" && !log.includes(disc.value)) return;
    measure(!readyRef.current);
  });
  React.useLayoutEffect(() => {
    readyRef.current = true;
    const box = list.current!;
    let was = box.clientWidth;
    const watch = new ResizeObserver(() => { if (box.clientWidth !== was) { was = box.clientWidth; measure(true); } });
    watch.observe(box);
    return () => { readyRef.current = false; watch.disconnect(); };
  }, [measure, readyRef]);

  useAnimationFrame((_, delta) => {
    if (!awakeRef.current || !seen || !list.current) return;
    const all = [...discsRef.current.values()].filter((d) => d.home && d.earned), wide = list.current.clientWidth;
    const dt = Math.min(0.034, delta / 1000), steps = 4, h = dt / steps;
    const rows = new Map<number, Disc[]>();
    for (const d of all) if (d.state !== "leaving") rows.set(d.home!.y, [...(rows.get(d.home!.y) ?? []), d]);
    for (let s = 0; s < steps; s++) {
      for (const d of all) move(d, h, dips.current);
      for (const row of rows.values()) part(row, wide);
    }
    dips.current = dips.current.filter((dip) => (dip.age += dt) < 0.8);

    const sagAt = (row: number, x: number) => dips.current.reduce((sum, dip) => {
      if (dip.row !== row) return sum;
      const f = (x - dip.at) / (x < dip.at ? dip.at : wide - dip.at); // the ends are fixed to the wall
      return sum + dip.push * dip.age * Math.exp(-SAG * dip.age) * Math.max(0, 1 - f * f);
    }, 0);
    let busy = dips.current.length > 0;
    for (const d of all) {
      if (d.state !== "still") busy = true;
      place(d, d.state === "falling" || d.state === "leaving" ? 0 : sagAt(d.home!.y, d.home!.x + d.x));
    }
    // The shelves themselves: one line for each row, that gives a little under a landing.
    let path = "";
    for (let y = rowHeight(list.current); y <= list.current.clientHeight + 1; y += rowHeight(list.current)) {
      const bent = dips.current.some((dip) => Math.abs(dip.row - y) < 1);
      path += `M0 ${y - LINE / 2}`;
      if (!bent) path += `H${wide}`;
      else for (let i = 1; i <= 32; i++) path += `L${(wide * i) / 32} ${(y - LINE / 2 + sagAt(y, (wide * i) / 32)).toFixed(2)}`;
    }
    lines.current?.setAttribute("d", path);
    list.current.style.backgroundImage = "none";
    awakeRef.current = busy;
  });

  /** Where the arrow keys go. */
  const next = (from: Disc, key: string) => {
    const all = [...discsRef.current.values()].filter((d) => d.home).sort((a, b) => a.home!.y - b.home!.y || a.home!.x - b.home!.x), i = all.indexOf(from);
    if (key === "ArrowRight") return all[i + 1];
    if (key === "ArrowLeft") return all[i - 1];
    if (key === "Home") return all[0];
    if (key === "End") return all[all.length - 1];
    const side = key === "ArrowDown" ? 1 : key === "ArrowUp" ? -1 : 0;
    const rows = [...new Set(all.map((d) => d.home!.y))], row = rows[rows.indexOf(from.home!.y) + side];
    if (!side || row === undefined) return;
    return all.filter((d) => d.home!.y === row).sort((a, b) => Math.abs(a.home!.x - from.home!.x) - Math.abs(b.home!.x - from.home!.x))[0];
  };
  return (
    <div data-slot="trophy-shelf-shelves-frame" className={cn("relative mt-3", classNames?.frame)}>
      <svg data-slot="trophy-shelf-shelves-shelf" aria-hidden className={cn("pointer-events-none absolute inset-0 size-full overflow-visible", classNames?.shelf)} fill="none" stroke="currentColor" strokeWidth={LINE} strokeLinecap="round"><path ref={lines} /></svg>
      <ul
        ref={list} data-slot="trophy-shelf-shelves"
        className={cn("relative flex list-none flex-wrap content-start gap-x-1 px-1", className)}
        style={{
          "--trophy": `${width}px`, "--row": `${Math.round(width * 1.22) + 14 + LINE}px`, minHeight: "var(--row)",
          // The shelves until the script runs.
          backgroundImage: `repeating-linear-gradient(transparent 0 calc(var(--row) - ${LINE}px), currentColor 0 var(--row))`, ...style,
        } as React.CSSProperties}
        onKeyDown={(e) => {
          onKeyDown?.(e);
          const from = discsRef.current.get((e.target as HTMLElement).dataset.value ?? ""), to = from && !e.defaultPrevented && next(from, e.key);
          if (!to) return;
          e.preventDefault(); setStop(to.value); to.el.focus();
        }}
        {...props}
      >
        {children}
      </ul>
      <p role="status" className="sr-only">{news && write(words.earned, { badge: news })}</p>
    </div>
  );
}
const rowHeight = (list: HTMLElement) => parseFloat(list.style.getPropertyValue("--row")) || 90;

/** Shows a disc where it is. It turns just as far as it has rolled. */
function place(d: Disc, sag = 0) {
  const y = d.y + sag;
  d.el.style.transform = d.x || y ? `translate(${d.x.toFixed(2)}px, ${y.toFixed(2)}px) rotate(${(d.x / d.r).toFixed(4)}rad)` : "";
  d.el.style.zIndex = d.state === "falling" || d.state === "leaving" || Math.abs(d.y) > 1 ? "2" : "";
}

/** Moves one disc. It falls until it reaches the shelf, then rolls to its place. */
function move(d: Disc, h: number, dips: Dip[]) {
  if (d.state === "still" || d.state === "held") return;
  if (d.state === "falling" || d.state === "leaving") {
    d.vy += GRAVITY * h; d.y += d.vy * h; d.x += d.vx * h;
    if (d.state === "leaving" && d.y > d.drop) d.gone?.();
    if (d.state === "falling" && d.y >= 0) {
      // Heavier discs and longer falls press the shelf down more, but never by much.
      dips.push({ row: d.home!.y, at: d.home!.x + d.x, push: Math.min(4.5, 1.4 + (d.vy * d.r) / 14000) * SAG * Math.E, age: 0 });
      d.y = d.vy = 0; d.state = "landed";
    }
    return;
  }
  if (d.state === "landed") {
    // Slows down evenly, the way a rolling thing does, and stops right at its place.
    const want = -Math.sign(d.x) * Math.sqrt(2 * DRAG * Math.abs(d.x)), most = 5 * DRAG * h;
    d.vx += Math.max(-most, Math.min(most, want - d.vx)); d.x += d.vx * h;
    if (Math.abs(d.x) < 0.2 && Math.abs(d.vx) < 30) { d.x = d.vx = 0; d.state = "still"; }
    return;
  }
  for (const [at, speed] of [["x", "vx"], ["y", "vy"]] as const) {
    d[speed] += (-PULL * PULL * d[at] - 2 * PULL * d[speed]) * h;
    d[at] += d[speed] * h;
  }
  if (Math.abs(d.x) + Math.abs(d.y) < 0.05 && Math.abs(d.vx) + Math.abs(d.vy) < 0.6) { d.x = d.y = d.vx = d.vy = 0; d.state = "still"; }
}

/** Keeps the discs of one shelf from rolling through each other. They push, and never bounce. */
function part(row: Disc[], wide: number) {
  const here = row.filter((d) => Math.abs(d.y) < 2 || (d.state === "falling" && d.y > -3 * d.r)).sort((a, b) => a.home!.x - b.home!.x);
  if (here.every((d) => d.state === "still")) return;
  const at = (d: Disc) => d.home!.x + d.x;
  /** Two discs touch when they are this far apart sideways. One that comes down between others makes room as it gets lower. */
  const reach = (a: Disc, b: Disc) => Math.min(Math.sqrt(Math.max(0, (a.r + b.r) ** 2 - (a.y - a.r - b.y + b.r) ** 2)), b.home!.x - a.home!.x);
  const wake = (d: Disc) => { if (d.state === "still") d.state = "rolling"; };
  // A held disc can only go as far as the others can make room.
  const held = here.findIndex((d) => d.state === "held");
  if (held >= 0) {
    const d = here[held];
    let low = here[0].r, high = wide - here[here.length - 1].r;
    for (let i = 0; i < held; i++) low += reach(here[i], here[i + 1]);
    for (let i = held; i < here.length - 1; i++) high -= reach(here[i], here[i + 1]);
    d.x = Math.max(low, Math.min(high, at(d))) - d.home!.x;
  }
  for (let pass = 0; pass < 12; pass++) {
    let done = true;
    for (let i = 0; i < here.length - 1; i++) {
      const a = here[i], b = here[i + 1], deep = reach(a, b) - (at(b) - at(a));
      if (deep <= 0.001) continue;
      done = false;
      const ma = a.state === "held" ? 0 : b.r * b.r, mb = b.state === "held" ? 0 : a.r * a.r, sum = ma + mb || 1;
      a.x -= (deep * ma) / sum; b.x += (deep * mb) / sum;
      if (a.vx > b.vx) { const v = (a.vx * mb + b.vx * ma) / sum; if (ma) a.vx = v; if (mb) b.vx = v; }
      wake(a); wake(b);
    }
    for (const d of here) {
      if (d.state === "held") continue;
      const low = d.r - d.home!.x, high = wide - d.r - d.home!.x; // the walls
      if (d.x < low || d.x > high) { d.x = d.x < low ? low : high; d.vx = 0; }
    }
    if (done) break;
  }
}

/* ---------- badges ---------- */

type TrophyShelfBadgeProps = Omit<React.ComponentProps<"button">, "value" | "color"> & {
  /** A name of its own among the badges. */
  value: string;
  /** What it is for. Shown in the detail line and read by screen readers. */
  label: string;
  /** More about it, such as when it was earned or how to get there. */
  detail?: React.ReactNode;
  /** False shows only its outline. Turn it on and the badge drops in. */
  earned?: boolean;
  /** Colour of the disc. */
  color?: string;
  /** Larger than the others and with a wavy edge, for what matters most. */
  big?: boolean;
  classNames?: ClassNames<"item" | "wave" | "rim" | "outline" | "icon">;
};

/** A badge. Its children are what is on it, such as an icon or a number. Roll it along the shelf and it pushes the others. */
function TrophyShelfBadge({
  value, label, detail, earned = true, color = "var(--visitor)", big, ref, className, classNames, style, children, onFocus, onBlur, onPointerEnter, onPointerLeave, onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onLostPointerCapture, onClickCapture, ...props
}: TrophyShelfBadgeProps) {
  const { discsRef, readyRef, awakeRef, log, earn, lose, setNews, setSpot, stop, setStop, setCount, words } = useTrophyShelf();
  const about = React.useId();
  const calm = useReducedMotion();
  const [shown, setShown] = React.useState(earned); // a badge that is taken away still has to fall
  if (earned && !shown) setShown(true);
  const disc = React.useRef<HTMLButtonElement>(null);
  React.useImperativeHandle(ref, () => disc.current!);
  const pull = React.useRef<{ x: number; from: number; at: number; time: number; zoom: number } | null>(null);
  const rolled = React.useRef(false); // whether the last press moved it
  const latest = React.useRef({ label, detail });
  React.useLayoutEffect(() => { latest.current = { label, detail }; });
  const show = (forHowLong?: number) => setSpot({ value, label, detail }, forHowLong);

  const before = React.useRef(earned);
  React.useLayoutEffect(() => {
    const all = discsRef.current, el = disc.current!;
    const mine: Disc = { value, el, earned: before.current, label, home: null, r: 1, x: 0, y: 0, vx: 0, vy: 0, state: "still", drop: 0 };
    all.set(value, mine); setCount(all.size);
    setStop((now) => now ?? value);
    if (readyRef.current && before.current) { mine.state = "new"; earn(value); }
    return () => { all.delete(value); setCount(all.size); setStop((now) => (now === value ? all.keys().next().value ?? null : now)); };
    // Only when it joins or leaves. The label is read again below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  React.useLayoutEffect(() => {
    const mine = discsRef.current.get(value);
    if (!mine || before.current === earned) return;
    before.current = earned;
    awakeRef.current = true;
    if (earned) {
      // Given back while it was still on its way out, it returns to its own place.
      if (mine.state === "leaving" && mine.earned) mine.state = "rolling"; else { mine.earned = true; mine.state = "new"; earn(value); }
      setNews(latest.current.label); setSpot({ value, ...latest.current }, 3600);
      return;
    }
    mine.gone = () => { mine.gone = undefined; mine.earned = false; setShown(false); lose(value); };
    if (calm) mine.gone(); else {
      pull.current = null;
      if (mine.state !== "falling") mine.vx = mine.vy = 0;
      mine.state = "leaving";
      const card = mine.el.closest<HTMLElement>("[data-slot=trophy-shelf]")!;
      mine.drop = mine.y + (card.getBoundingClientRect().bottom - mine.el.getBoundingClientRect().top) / zoomOf(card);
    }
  }, [earned, value, calm, awakeRef, discsRef, earn, lose, setNews, setSpot]);

  // Out of sight, it becomes an outline again, back in its place.
  React.useLayoutEffect(() => {
    const mine = discsRef.current.get(value);
    if (!mine || shown) return;
    mine.state = "still"; mine.x = mine.y = mine.vx = mine.vy = 0; place(mine);
  }, [shown, value, discsRef]);

  const release = () => {
    const mine = discsRef.current.get(value);
    if (!pull.current || !mine) return;
    pull.current = null;
    if (mine.state === "held") mine.state = "rolling";
  };
  return (
    <li data-slot="trophy-shelf-badge-item" className={cn("flex h-(--row) items-end pb-1", classNames?.item)} style={{ order: shown ? log.indexOf(value) + 1 : 9999 }}>
      <button
        ref={disc} type="button" data-slot="trophy-shelf-badge" data-value={value} data-earned={shown}
        aria-label={earned ? label : write(words.notEarned, { badge: label })} aria-describedby={detail ? about : undefined} tabIndex={stop === value ? 0 : -1}
        className={cn(
          "group/badge relative grid shrink-0 touch-pan-y place-items-center rounded-full outline-none will-change-transform focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-offset-2 focus-visible:ring-offset-card",
          "text-[calc(var(--trophy)*0.3)] leading-none font-semibold tracking-tight [&_svg]:size-[46%]",
          big ? "size-[calc(var(--trophy)*1.22)] text-[calc(var(--trophy)*0.36)]" : "size-(--trophy)",
          shown ? cn("cursor-grab text-white active:cursor-grabbing", !big && "bg-(--badge)") : "cursor-help text-muted-foreground",
          className,
        )}
        style={{ "--badge": color, ...style } as React.CSSProperties}
        onFocus={(e) => { onFocus?.(e); setStop(value); if (e.currentTarget.matches(":focus-visible")) show(); }} onBlur={(e) => { onBlur?.(e); setSpot(null); }}
        onPointerEnter={(e) => { onPointerEnter?.(e); if (e.pointerType === "mouse") show(); }}
        onPointerLeave={(e) => { onPointerLeave?.(e); if (e.pointerType === "mouse" && !pull.current) setSpot(null); }}
        onPointerDown={(e) => {
          onPointerDown?.(e);
          show(e.pointerType === "mouse" ? undefined : 2600);
          rolled.current = false;
          const mine = discsRef.current.get(value);
          if (!earned || !mine || mine.state === "falling" || mine.state === "leaving" || (e.pointerType === "mouse" && e.button)) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          pull.current = { x: e.clientX, from: mine.x, at: e.clientX, time: e.timeStamp, zoom: zoomOf(e.currentTarget.closest("ul")!) };
        }}
        onPointerMove={(e) => {
          onPointerMove?.(e);
          const held = pull.current, mine = discsRef.current.get(value);
          if (!held || !mine || (mine.state !== "held" && Math.abs(e.clientX - held.x) < 4)) return;
          rolled.current = true;
          mine.state = "held"; mine.y = mine.vy = 0;
          mine.vx = mine.vx * 0.5 + ((e.clientX - held.at) / held.zoom / Math.max(4, e.timeStamp - held.time)) * 500;
          mine.x = held.from + (e.clientX - held.x) / held.zoom;
          held.at = e.clientX; held.time = e.timeStamp;
          awakeRef.current = true;
        }}
        onPointerUp={(e) => { onPointerUp?.(e); release(); }} onPointerCancel={(e) => { onPointerCancel?.(e); rolled.current = false; release(); }} onLostPointerCapture={(e) => { onLostPointerCapture?.(e); release(); }}
        onClickCapture={(e) => {
          // Browsers also call it a click when it was rolled along.
          if (rolled.current && e.detail) { rolled.current = false; e.preventDefault(); e.stopPropagation(); } else onClickCapture?.(e);
        }}
        {...props}
      >
        {shown && big && <svg data-slot="trophy-shelf-badge-wave" aria-hidden viewBox="-50 -50 100 100" className={cn("pointer-events-none absolute inset-0 size-full!", classNames?.wave)}><path d={WAVY} fill="var(--badge)" /></svg>}
        {shown
          ? <span data-slot="trophy-shelf-badge-rim" aria-hidden className={cn("pointer-events-none absolute inset-[7%] rounded-full border-[max(1.5px,calc(var(--trophy)*0.03))] border-white/30", classNames?.rim)} />
          : <Outline className={classNames?.outline} />}
        <span data-slot="trophy-shelf-badge-icon" className={cn("pointer-events-none relative grid size-full place-items-center", !shown && "opacity-45", classNames?.icon)}>{children}</span>
      </button>
      {detail && <span id={about} hidden>{detail}</span>}
    </li>
  );
}

/** The edge of a big badge: a circle with a small wave in it. */
const WAVY = `M${Array.from({ length: 180 }, (_, i) => {
  const turn = (i / 180) * Math.PI * 2, r = 48.4 + 1.6 * Math.cos(turn * 20);
  return `${(r * Math.cos(turn)).toFixed(1)} ${(r * Math.sin(turn)).toFixed(1)}`;
}).join("L")}Z`;

/** Where a badge will stand once it is earned. */
const Outline = ({ className }: { className?: string }) => (
  <svg data-slot="trophy-shelf-badge-outline" aria-hidden viewBox="0 0 40 40" className={cn("pointer-events-none absolute inset-0 size-full!", className)} fill="none" stroke="currentColor">
    <circle cx="20" cy="20" r="19" pathLength={48} strokeDasharray="1.1 1.9" strokeWidth="1.6" vectorEffect="non-scaling-stroke" strokeLinecap="round" opacity=".55" />
  </svg>
);

/** Says what the badge under the pointer is for. Its children show when there is none. */
function TrophyShelfDetail({ className, classNames, children, ...props }: React.ComponentProps<"div"> & { classNames?: ClassNames<"label" | "text"> }) {
  const { spot } = useTrophyShelf();
  const calm = useReducedMotion();
  return (
    <div data-slot="trophy-shelf-detail" aria-hidden={!!spot} className={cn("mt-4 grid min-h-11 text-[15px] leading-[22px] text-muted-foreground", className)} {...props}>
      <AnimatePresence initial={false}>
        <motion.div key={spot?.value ?? ""} className="[grid-area:1/1]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: calm ? 0 : 0.18 }}>
          {spot ? (
            <>
              <p data-slot="trophy-shelf-detail-label" className={cn("font-medium text-card-foreground", classNames?.label)}>{spot.label}</p>
              {spot.detail && <p data-slot="trophy-shelf-detail-text" className={classNames?.text}>{spot.detail}</p>}
            </>
          ) : children}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

const TrophyShelf = Object.assign(TrophyShelfRoot, {
  Header: TrophyShelfHeader,
  Title: TrophyShelfTitle,
  Shelves: TrophyShelfShelves,
  Badge: TrophyShelfBadge,
  Detail: TrophyShelfDetail,
});

export { TrophyShelf, TrophyShelfHeader, TrophyShelfTitle, TrophyShelfShelves, TrophyShelfBadge, TrophyShelfDetail, type TrophyShelfLabels };

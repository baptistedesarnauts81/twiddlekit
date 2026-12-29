"use client";

import * as React from "react";
import { useReducedMotion } from "motion/react";

import { cn } from "@/lib/utils";
import { withLabels, write, type ClassNames, type Label } from "@/registry/default/lib/twiddlekit";

type PriorityItem = {
  id: string;
  name: string;
  /** What it takes, such as hours or money. Without any amounts, each item counts as one. */
  amount?: number;
};
/** The ids of what is above the knot and of what is below it, the most important first. */
type PriorityValue = { now: string[]; later: string[] };

type PriorityStringLabels = {
  /** The part above the knot, and the part below it. */
  now: string;
  later: string;
  /** Beside `now` when there is a limit. */
  of: Label<{ amount: string; limit: string }>;
  /** Shown when there is more above the knot than the limit. */
  over: Label<{ amount: string }>;
  /** The list, for screen readers. */
  list: string;
  /** Read out for each item, about the keys. */
  hint: Label<{ now: string; later: string }>;
  /** The knot, for screen readers, and where it is. */
  knot: string;
  place: Label<{ count: number; now: string; rest: number; later: string }>;
  /** Read out after each change. */
  picked: Label<{ item: string }>;
  moved: Label<{ item: string; place: number; total: number; part: string }>;
};
const LABELS: PriorityStringLabels = {
  now: "Now", later: "Later", of: "{amount} of {limit}", over: "{amount} over. Slide the knot up.",
  list: "Priorities", hint: "Press Enter to move it between {now} and {later}. Press Space, then the arrow keys, to give it another place.",
  knot: "Where the first part ends", place: "{count} in {now}, {rest} in {later}", picked: "{item} picked up", moved: "{item}, {place} of {total} in {part}",
};

const KNOT = "::knot::"; // the knot has a place among the items, like any of them
const amountIn = (items: PriorityItem[]) => { const some = items.some((one) => one.amount !== undefined); return (item: PriorityItem) => (some ? item.amount ?? 0 : 1); };

type PriorityStringContextValue = {
  items: Map<string, PriorityItem>;
  /** Every id in its order, with the knot between them. While something is dragged, as it would be. */
  order: string[];
  /** Shows an order without keeping it, or the kept one again. */
  show: (order: string[] | null) => void;
  /** Keeps an order. `id` is what moved, to read it out. */
  keep: (order: string[], id: string) => void;
  /** What an item takes, and how it is written. */
  amountOf: (item: PriorityItem) => number;
  written: (amount: number) => string;
  limit: number | undefined;
  /** How much is above the knot, and which of those no longer fit. */
  total: number;
  over: Set<string>;
  disabled: boolean;
  news: string;
  tell: (news: string) => void;
  id: string;
  words: PriorityStringLabels;
};
const PriorityStringContext = React.createContext<PriorityStringContextValue | null>(null);

function usePriorityString() {
  const context = React.useContext(PriorityStringContext);
  if (!context) throw new Error("PriorityString parts must be placed inside <PriorityString>.");
  return context;
}

type PriorityStringProps = Omit<React.ComponentProps<"div">, "defaultValue"> & {
  items: PriorityItem[];
  /** Set it together with `onValueChange` to control it yourself. Items that are in neither part go to the end of `later`, and ids that are not in `items` are kept. */
  value?: PriorityValue;
  defaultValue?: PriorityValue;
  onValueChange?: (value: PriorityValue) => void;
  /** How much fits above the knot. What no longer fits changes colour. */
  limit?: number;
  /** How amounts are written, such as `{ style: "currency", currency: "USD" }`. */
  format?: Intl.NumberFormatOptions;
  locale?: string;
  disabled?: boolean;
  /** Sends the ids above the knot along with a form, one field for each. */
  name?: string;
  labels?: Partial<PriorityStringLabels>;
};

/** A list in order of importance, threaded on a string. A knot you can slide says how far you get. */
function PriorityStringRoot({ items, value, defaultValue, onValueChange, limit, format, locale = "en-US", disabled = false, name, labels, className, children, ...props }: PriorityStringProps) {
  const [own, setOwn] = React.useState<PriorityValue>(() => defaultValue ?? { now: [], later: [] });
  const [shown, show] = React.useState<string[] | null>(null), [news, tell] = React.useState(""), id = React.useId();
  const words = withLabels(LABELS, labels), map = new Map(items.map((item) => [item.id, item])), kept = value ?? own;
  const now = [...new Set(kept.now)].filter((one) => map.has(one)), later = [...new Set(kept.later)].filter((one) => map.has(one) && !now.includes(one));
  const known = new Set([...now, ...later]);
  const real = [...now, KNOT, ...later, ...items.map((item) => item.id).filter((one) => !known.has(one))];
  // While something is dragged, an item can still come or go.
  const order = shown && shown.length === real.length && real.every((one) => shown.includes(one)) ? shown : real;
  const amountOf = amountIn(items), number = new Intl.NumberFormat(locale, format), over = new Set<string>();
  let total = 0;
  for (const one of order.slice(0, order.indexOf(KNOT))) { total += amountOf(map.get(one)!); if (limit !== undefined && total > limit + 1e-9) over.add(one); }

  const keep = (next: string[], moved: string) => {
    show(null);
    if (next.every((one, i) => one === real[i])) return;
    const cut = next.indexOf(KNOT), made = { now: next.slice(0, cut), later: next.slice(cut + 1) };
    // What isn't in `items` right now, such as behind a filter, keeps its place.
    for (const part of ["now", "later"] as const) kept[part].forEach((one, i) => { if (!map.has(one) && !made.now.includes(one) && !made.later.includes(one)) made[part].splice(i, 0, one); });
    setOwn(made); onValueChange?.(made);
    if (moved === KNOT) return; // a slider says its own value
    const above = next.indexOf(moved) < cut, part = above ? next.slice(0, cut) : next.slice(cut + 1);
    tell(write(words.moved, { item: map.get(moved)?.name ?? "", place: part.indexOf(moved) + 1, total: part.length, part: above ? words.now : words.later }));
  };
  const context: PriorityStringContextValue = { items: map, order, show, keep, amountOf, written: (amount) => number.format(amount), limit, total, over, disabled, news, tell, id, words };
  return (
    <PriorityStringContext.Provider value={context}>
      <div
        data-slot="priority-string" data-over={over.size > 0 || undefined} data-disabled={disabled || undefined}
        className={cn("w-full max-w-[400px] text-foreground [--keep:var(--visitor)] [--over:oklch(0.7_0.17_50)] data-disabled:pointer-events-none data-disabled:opacity-50", className)}
        {...props}
      >
        {children}
        {name && now.map((one) => <input key={one} type="hidden" name={name} value={one} disabled={disabled} />)}
      </div>
    </PriorityStringContext.Provider>
  );
}

type PriorityStringHeaderProps = React.ComponentProps<"div"> & {
  /** For what is inside: `amount` is how much there is above the knot. */
  classNames?: ClassNames<"amount">;
};

/** The name of the part above the knot, and how much is in it. Children replace the name. */
function PriorityStringHeader({ className, classNames, children, ...props }: PriorityStringHeaderProps) {
  const { limit, total, over, written, words } = usePriorityString();
  return (
    <div data-slot="priority-string-header" className={cn("flex items-baseline justify-between gap-3 px-3 text-[15px] font-medium leading-6", className)} {...props}>
      <span className="min-w-0">{children ?? words.now}</span>
      <span data-slot="priority-string-amount" data-over={over.size > 0 || undefined} className={cn("shrink-0 tabular-nums text-muted-foreground transition-colors duration-200 data-over:text-[color-mix(in_oklab,var(--over)_72%,var(--foreground))]", classNames?.amount)}>
        {limit === undefined ? written(total) : write(words.of, { amount: written(total), limit: written(limit) })}
      </span>
    </div>
  );
}

/* ---------- the string ---------- */

const ABOVE = 10, BELOW = 26; // px of string before the first item, and after the last
const MID = 22, SLACK = 6.5; // px from the side to the string, and how far it hangs to the side where it is loose
const TURNS = "M-5.5 -3.6L5.5 -6.6M-6.5 1.5L6.5 -1.5M-5.5 6.6L5.5 3.6"; // the knot
const EDGE = 56; // px from the edge of the screen where the page starts to scroll along
const useIsoLayoutEffect = typeof window === "undefined" ? React.useEffect : React.useLayoutEffect;
const between = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Glides to where it is sent, and never goes past it. Returns how far it still is. */
type Soft = { at: number; speed: number };
function glide(s: Soft, to: number, hurry: number, dt: number) {
  const off = s.at - to, pull = (s.speed + hurry * off) * dt, left = Math.exp(-hurry * dt);
  s.at = to + (off + pull) * left;
  s.speed = (s.speed - hurry * pull) * left;
  return Math.abs(s.at - to) + Math.abs(s.speed) * 0.02;
}

/** The middle of a row, how far it is from there, and how far the string behind it hangs to the side. */
type Row = { el: HTMLElement; home: number; tall: number; y: Soft; hang: Soft };
type Hand = { id: string; pointer: number; startX: number; startY: number; x: number; y: number; grab: number; moving: boolean; finger: boolean; timer: number };

const scrollerOf = (el: HTMLElement) => {
  for (let up = el.parentElement; up; up = up.parentElement) if (/auto|scroll/.test(getComputedStyle(up).overflowY) && up.scrollHeight > up.clientHeight + 1) return up;
  return document.scrollingElement as HTMLElement;
};
const dots = <svg aria-hidden viewBox="0 0 10 16" className="h-4 w-2.5" fill="currentColor">{[2, 8, 14].map((y) => [2, 8].map((x) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.35" />))}</svg>;
const arrows = <svg aria-hidden viewBox="0 0 12 18" className="h-[18px] w-3" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 6L6 2.5 9.5 6M2.5 12L6 15.5 9.5 12" /></svg>;

type PriorityStringListProps = Omit<React.ComponentProps<"div">, "children"> & {
  /** What stands in each row. Without it, that is the name. */
  children?: (item: PriorityItem) => React.ReactNode;
  /** For what is inside. `tight` and `loose` are the string above and below the knot, `strained` the part above it that holds too much, `knot` the knot (all strokes), `row` each item, `bead`, `content`, `amount` and `grip` what is in it, `divider` the row of the knot. */
  classNames?: ClassNames<"tight" | "strained" | "loose" | "knot" | "row" | "bead" | "content" | "amount" | "grip" | "divider">;
};

/** The items on their string, with the knot between the two parts. */
function PriorityStringList({ className, classNames, children, ...props }: PriorityStringListProps) {
  const { items, order, show, keep, amountOf, written, over, disabled, news, tell, id, words } = usePriorityString();
  const calm = useReducedMotion();
  const list = React.useRef<HTMLUListElement>(null), svg = React.useRef<SVGSVGElement>(null), tight = React.useRef<SVGPathElement>(null), strained = React.useRef<SVGPathElement>(null), loose = React.useRef<SVGPathElement>(null), knot = React.useRef<SVGGElement>(null);
  const rows = React.useRef(new Map<string, Row>()), hand = React.useRef<Hand | null>(null), frame = React.useRef(0), refocus = React.useRef<string | null>(null);
  const [held, setHeld] = React.useState<string | null>(null), [lifted, setLifted] = React.useState<{ id: string; before: string[] } | null>(null), [stop, setStop] = React.useState<string | null>(null);
  const numbers = new Map([...items.keys()].map((one, i) => [one, i])), cut = order.indexOf(KNOT), some = [...items.values()].some((item) => item.amount !== undefined);
  /** How many of them still fit. */
  const fits = cut - over.size;
  const latest = React.useRef({ order, fits, calm: !!calm, show, keep });
  useIsoLayoutEffect(() => { latest.current = { order, fits, calm: !!calm, show, keep }; });

  /** A row that changes place in the page loses the focus, so this notes who has it, just before. */
  const note = React.useCallback(() => { const at = document.activeElement; refocus.current = at && list.current?.contains(at) ? at.closest<HTMLElement>("[data-row]")?.dataset.row ?? null : null; }, []);

  /** Puts what is held under the hand, and finds the place for it. */
  const carry = React.useCallback(() => {
    const h = hand.current!, ul = list.current!, row = rows.current.get(h.id);
    if (!row) return;
    const box = ul.getBoundingClientRect(), scale = box.height / ul.offsetHeight || 1, half = row.tall / 2;
    const y = between((h.y - box.top) / scale + h.grab, ABOVE + half - 6, ul.offsetHeight - BELOW - half + 6);
    row.y = { at: y - row.home, speed: 0 };
    const { order } = latest.current, others = order.filter((one) => one !== h.id), had = order.indexOf(h.id);
    let best = had, least = Infinity, top = ABOVE;
    for (let i = 0; i <= others.length; i++) {
      // The place it has now is worth a little more, so it doesn't flicker between two.
      const far = Math.abs(top + half - y) - (i === had ? 6 : 0);
      if (far < least) { least = far; best = i; }
      top += rows.current.get(others[i])?.tall ?? 0;
    }
    if (best === had) return;
    const next = [...others.slice(0, best), h.id, ...others.slice(best)];
    latest.current.order = next;
    note();
    latest.current.show(next);
  }, [note]);

  /** One moment. True once everything is still. */
  const step = React.useCallback((dt: number) => {
    const { calm, fits } = latest.current, h = hand.current, holding = h?.moving ? h.id : null;
    let moving = 0;
    const go = (s: Soft, to: number, hurry: number) => { if (calm) { s.at = to; s.speed = 0; } else moving = Math.max(moving, glide(s, to, hurry, dt)); };
    if (h && holding) {
      // Near the top or the bottom of the screen, the page goes along.
      const scroller = scrollerOf(list.current!), page = scroller === document.scrollingElement, box = page ? { top: 0, bottom: innerHeight } : scroller.getBoundingClientRect();
      const by = between((h.y - box.bottom + EDGE) / EDGE, 0, 1) - between((box.top + EDGE - h.y) / EDGE, 0, 1), ul = list.current!.getBoundingClientRect();
      if (by && (by > 0 ? ul.bottom > box.bottom - 12 : ul.top < box.top + 12)) scroller.scrollTop += by * 620 * dt;
      carry();
    }
    const line = [...rows.current].map(([one, row]) => { if (one !== holding) go(row.y, 0, 17); return { one, row, at: row.home + row.y.at }; }).sort((a, b) => a.at - b.at);
    const knotAt = line.findIndex(({ one }) => one === KNOT), n = (v: number) => v.toFixed(1);
    let d = `M${MID} 1`, y = 1, side = 0;
    const cutHere = (path: React.RefObject<SVGPathElement | null>, at: number) => { path.current!.setAttribute("d", d); d = `M${MID} ${n(at)}`; };
    if (!fits) cutHere(tight, 1);
    line.forEach(({ one, row, at }, i) => {
      // Tight above the knot. Below it the string hangs, to one side and then to the other.
      const long = at - y, bend = side * 1.33 * between(long / 40, 0, 1.2);
      d += `C${n(MID + bend)} ${n(y + long / 3)} ${n(MID + bend)} ${n(at - long / 3)} ${MID} ${n(at)}`;
      y = at;
      go(row.hang, i < knotAt ? 0 : (i - knotAt) % 2 ? -SLACK : SLACK, i < knotAt ? 20 : 8);
      side = row.hang.at;
      if (i === fits - 1) cutHere(tight, at);
      if (one === KNOT) { cutHere(strained, at); knot.current!.setAttribute("transform", `translate(${MID} ${n(at)})`); }
      row.el.style.transform = row.y.at ? `translateY(${row.y.at.toFixed(2)}px)` : "";
    });
    loose.current!.setAttribute("d", `${d}c${n(side)} 7 ${n(side)} 13 ${n(side * 0.2)} 20`);
    return moving < 0.12 && !holding;
  }, [carry]);
  /** Runs until everything is still, then stops by itself. */
  const wake = React.useCallback(() => {
    if (frame.current) return;
    let last = performance.now();
    const tick = (now: number) => {
      const still = step(between((now - last) / 1000, 0.001, 0.034));
      last = now;
      frame.current = still ? 0 : requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  }, [step]);
  useIsoLayoutEffect(() => () => {
    cancelAnimationFrame(frame.current); frame.current = 0;
    window.clearTimeout(hand.current?.timer); hand.current = null;
  }, []); // with the refs, which are empty a moment before a plain effect ends

  /** Reads where everything belongs now. What moved stays where it was on screen, and goes there from there. */
  const measure = React.useCallback((stay: boolean) => {
    const seen = new Set<string>();
    for (const el of list.current!.querySelectorAll<HTMLElement>("[data-row]")) {
      const one = el.dataset.row!, tall = el.offsetHeight, home = el.offsetTop + tall / 2, old = rows.current.get(one);
      seen.add(one);
      if (old) { if (stay) old.y.at += old.home - home; Object.assign(old, { el, home, tall }); }
      else rows.current.set(one, { el, home, tall, y: { at: 0, speed: 0 }, hang: { at: 0, speed: 0 } });
    }
    rows.current.forEach((_, one) => { if (!seen.has(one)) rows.current.delete(one); });
    step(0); wake();
    svg.current!.dataset.ready = "";
  }, [step, wake]);
  const shape = order.join("\n");
  useIsoLayoutEffect(() => {
    measure(true);
    if (refocus.current !== null && document.activeElement === document.body) list.current!.querySelector<HTMLElement>(`[data-row="${CSS.escape(refocus.current)}"] [data-stop]`)?.focus({ preventScroll: true });
    refocus.current = null;
  }, [shape, measure]);
  useIsoLayoutEffect(() => {
    const ul = list.current!, watch = new ResizeObserver(() => measure(false));
    for (const el of [ul, ...ul.children]) watch.observe(el);
    // While a finger moves something, the page doesn't scroll.
    const still = (e: TouchEvent) => { if (hand.current?.moving && e.cancelable) e.preventDefault(); };
    ul.addEventListener("touchmove", still, { passive: false });
    return () => { watch.disconnect(); ul.removeEventListener("touchmove", still); };
  }, [measure, items.size]);

  const start = () => {
    const h = hand.current!;
    window.clearTimeout(h.timer);
    h.moving = true;
    list.current!.setPointerCapture(h.pointer); // the list holds it, because a row that changes place in the page would lose it
    setHeld(h.id); setLifted(null); wake();
  };
  const press = (e: React.PointerEvent, one: string) => {
    const target = e.target as Element, own = target.closest("[data-stop],[data-grip]");
    if (e.button || disabled || hand.current || (!own && target.closest("a,button,input,select,textarea,[contenteditable]"))) return;
    const ul = list.current!, box = ul.getBoundingClientRect(), scale = box.height / ul.offsetHeight || 1, row = rows.current.get(one)!, finger = e.pointerType === "touch";
    hand.current = { id: one, pointer: e.pointerId, startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY, grab: row.home + row.y.at - (e.clientY - box.top) / scale, moving: false, finger: finger && one !== KNOT && !target.closest("[data-grip]"), timer: 0 };
    // A finger on the row itself scrolls the page, unless it holds the row for a moment first.
    if (hand.current.finger) hand.current.timer = window.setTimeout(() => { if (hand.current && !hand.current.moving) start(); }, 240);
    // From an edge, the first move can be a fast one. Elsewhere a press can still be a click on something in the row.
    else if (one === KNOT || target.closest("[data-grip]")) ul.setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent) => {
    const h = hand.current;
    if (!h || h.pointer !== e.pointerId) return;
    if (!e.buttons && !h.moving) { hand.current = null; return; } // let go outside, where nothing told us
    h.x = e.clientX; h.y = e.clientY;
    if (h.moving) { wake(); return; }
    if (Math.hypot(h.x - h.startX, h.y - h.startY) < (h.finger ? 8 : 4)) return;
    if (h.finger) { window.clearTimeout(h.timer); hand.current = null; return; }
    start();
  };
  const drop = (e: React.PointerEvent, good: boolean) => {
    const h = hand.current;
    if (!h || h.pointer !== e.pointerId) return;
    window.clearTimeout(h.timer);
    if (h.moving && good) { h.y = e.clientY; carry(); }
    hand.current = null;
    if (!h.moving) return;
    setHeld(null);
    if (good && !disabled) keep(latest.current.order, h.id); else { note(); show(null); }
    wake();
  };

  const change = (next: string[], one: string) => { if (next.some((other, i) => other !== order[i])) { note(); keep(next, one); } };
  /** Gives something another place, with the keys. */
  const place = (one: string, to: number) => {
    const at = between(to, 0, order.length - 1), next = order.filter((other) => other !== one);
    if (at === order.indexOf(one)) return;
    next.splice(at, 0, one);
    change(next, one);
    requestAnimationFrame(() => rows.current.get(one)?.el.scrollIntoView({ block: "nearest" }));
  };
  /** To the other side of the knot, right beside it. */
  const cross = (one: string) => {
    const next = order.filter((other) => other !== one);
    next.splice(next.indexOf(KNOT) + (order.indexOf(one) < cut ? 1 : 0), 0, one);
    setLifted(null); change(next, one);
  };
  const names = order.filter((one) => one !== KNOT), tabbed = stop !== null && names.includes(stop) ? stop : names[0];
  const focusOn = (one: string | undefined) => { if (one !== undefined) list.current!.querySelector<HTMLElement>(`[data-row="${CSS.escape(one)}"] [data-stop]`)?.focus(); };
  const keys = (e: React.KeyboardEvent, one: string) => {
    if (e.ctrlKey || e.metaKey) return;
    const up = lifted?.id === one, way = { ArrowUp: -1, ArrowDown: 1 }[e.key], i = names.indexOf(one);
    if (e.key === " ") { e.preventDefault(); if (e.repeat) return; setLifted(up ? null : { id: one, before: order }); if (!up) tell(write(words.picked, { item: items.get(one)!.name })); }
    else if (way !== undefined) {
      e.preventDefault();
      if (up || e.altKey) place(one, order.indexOf(one) + way); else focusOn(names[i + way]);
    } else if (e.key === "Home" || e.key === "End") { e.preventDefault(); const last = e.key === "End"; if (up) place(one, last ? order.length - 1 : 0); else focusOn(names[last ? names.length - 1 : 0]); }
    else if (e.key === "Escape" && up) { e.preventDefault(); e.stopPropagation(); change(lifted.before, one); setLifted(null); }
  };

  const rest = order.slice(cut + 1), restAmount = rest.reduce((sum, one) => sum + amountOf(items.get(one)!), 0);
  const surface = "relative isolate before:pointer-events-none before:absolute before:inset-y-0 before:-start-2 before:end-0 before:-z-10 before:rounded-xl before:transition-[background-color,box-shadow] before:duration-200";
  const raised = "z-10 [&>[data-surface]]:before:bg-card [&>[data-surface]]:before:shadow-[0_0_0_1px_var(--border),0_8px_20px_-6px_rgb(0_0_0/.22)]";
  return (
    <div data-slot="priority-string-list" className={cn("relative", className)} {...props}>
      <svg ref={svg} aria-hidden className="pointer-events-none absolute start-0 top-0 h-full overflow-visible opacity-0 transition-opacity duration-300 data-ready:opacity-100" width={MID * 2} fill="none" strokeLinecap="round">
        <path ref={loose} data-slot="priority-string-loose" className={cn("stroke-[color-mix(in_oklab,var(--foreground)_26%,var(--card))]", classNames?.loose)} strokeWidth="2" />
        <path ref={tight} data-slot="priority-string-tight" className={cn("stroke-(--keep)", classNames?.tight)} strokeWidth="2" />
        <path ref={strained} data-slot="priority-string-strained" className={cn("stroke-(--keep) transition-[stroke] duration-200", over.size > 0 && "stroke-(--over)", classNames?.strained)} strokeWidth="2" />
        <circle cx={MID} cy="1" r="3" className="fill-(--keep)" />
      </svg>
      <ul ref={list} aria-label={words.list} className="relative" style={{ paddingTop: ABOVE, paddingBottom: BELOW }} onPointerMove={move} onPointerUp={(e) => drop(e, true)} onPointerCancel={(e) => drop(e, false)}>
        {order.map((one, i) => {
          const up = held === one || lifted?.id === one;
          if (one === KNOT) {
            return (
              <li
                key={KNOT} data-row={KNOT} data-slot="priority-string-divider" data-held={up || undefined}
                className={cn("relative flex h-12 touch-none select-none items-center cursor-grab [-webkit-tap-highlight-color:transparent] [-webkit-touch-callout:none] data-held:cursor-grabbing", up && raised, classNames?.divider)}
                onPointerDown={(e) => press(e, KNOT)}
              >
                <span
                  data-stop role="slider" tabIndex={disabled ? undefined : 0} aria-orientation="vertical" aria-label={words.knot} aria-valuemin={0} aria-valuemax={names.length} aria-valuenow={cut} aria-disabled={disabled || undefined}
                  aria-valuetext={write(words.place, { count: cut, now: words.now, rest: rest.length, later: words.later })}
                  className="absolute inset-y-0.5 inset-x-0 rounded-xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                  onKeyDown={(e) => {
                    const to = { ArrowUp: cut - 1, ArrowLeft: cut - 1, ArrowDown: cut + 1, ArrowRight: cut + 1, PageUp: cut - 5, PageDown: cut + 5, Home: 0, End: names.length }[e.key];
                    if (to === undefined || e.ctrlKey || e.metaKey || e.altKey) return;
                    e.preventDefault(); place(KNOT, to);
                  }}
                />
                <i aria-hidden className="w-11 shrink-0" />
                <span data-surface className={cn("pointer-events-none flex h-11 min-w-0 flex-1 items-center", surface)}>
                  <span className="flex min-w-0 flex-1 items-center gap-3 ps-1 text-[15px] font-medium leading-6">
                    <span>{words.later}</span><i aria-hidden className="h-px min-w-0 flex-1 bg-border" />
                    <span data-slot="priority-string-rest" className={cn("tabular-nums text-muted-foreground", classNames?.amount)}>{written(restAmount)}</span>
                  </span>
                  <span data-grip aria-hidden data-slot="priority-string-grip" className={cn("grid h-11 w-11 shrink-0 place-items-center text-foreground", classNames?.grip)}>{arrows}</span>
                </span>
              </li>
            );
          }
          const item = items.get(one)!, kept = i < cut, state = { "data-kept": kept || undefined, "data-over": over.has(one) || undefined };
          return (
            <li
              key={one} data-row={one} data-slot="priority-string-row" data-held={up || undefined} {...state}
              className={cn("group/row relative flex touch-pan-y select-none items-stretch cursor-grab [-webkit-tap-highlight-color:transparent] [-webkit-touch-callout:none] data-held:cursor-grabbing", up && raised, classNames?.row)}
              onPointerDown={(e) => press(e, one)}
            >
              <button
                type="button" data-stop data-bead disabled={disabled} tabIndex={one === tabbed ? 0 : -1} aria-pressed={kept} aria-labelledby={`${id}item${numbers.get(one)}`} aria-describedby={`${id}hint`}
                className="peer group/bead grid min-h-11 w-11 shrink-0 cursor-pointer place-items-center outline-none"
                onFocus={() => setStop(one)} onBlur={() => { if (lifted && refocus.current === null) setLifted(null); }}
                onKeyDown={(e) => keys(e, one)} onKeyUp={(e) => { if (e.key === " ") e.preventDefault(); }} onClick={() => cross(one)}
              >
                <span
                  data-slot="priority-string-bead" {...state}
                  className={cn("size-[15px] rounded-full border-2 border-[color-mix(in_oklab,var(--foreground)_34%,var(--card))] bg-card transition-[background-color,border-color,scale] duration-200 data-kept:border-(--keep) data-kept:bg-(--keep) data-over:border-(--over) data-over:bg-(--over) group-hover/bead:scale-[1.2] motion-reduce:transition-none", classNames?.bead)}
                />
              </button>
              <span data-surface className={cn("flex min-w-0 flex-1 items-center peer-focus-visible:before:ring-[3px] peer-focus-visible:before:ring-ring/50", surface)}>
                <span id={`${id}item${numbers.get(one)}`} data-slot="priority-string-content" className={cn("min-w-0 flex-1 py-2.5 ps-1 [overflow-wrap:anywhere] text-[15px] leading-6 text-muted-foreground transition-colors duration-200 group-data-kept/row:text-foreground", classNames?.content)}>{children ? children(item) : item.name}</span>
                {some && <span data-slot="priority-string-item-amount" className={cn("shrink-0 ps-3 text-[15px] tabular-nums text-muted-foreground transition-colors duration-200 group-data-over/row:text-[color-mix(in_oklab,var(--over)_72%,var(--foreground))]", classNames?.amount)}>{written(amountOf(item))}</span>}
                <span data-grip aria-hidden data-slot="priority-string-grip" className={cn("grid min-h-11 w-11 shrink-0 touch-none place-items-center self-stretch text-muted-foreground/60", classNames?.grip)}>{dots}</span>
              </span>
            </li>
          );
        })}
      </ul>
      {/* Above everything, so that nothing covers the knot. */}
      <svg aria-hidden className="pointer-events-none absolute start-0 top-0 z-20 overflow-visible" width={MID * 2} height="1" fill="none" strokeLinecap="round">
        <g ref={knot} data-slot="priority-string-knot" className={cn("stroke-(--keep) transition-[stroke] duration-200", over.size > 0 && "stroke-(--over)", classNames?.knot)}>
          {/* The string goes round itself three times. */}
          <path d={TURNS} strokeWidth="6.5" className="stroke-card" />
          <path d={TURNS} strokeWidth="3.6" />
        </g>
      </svg>
      <p id={`${id}hint`} hidden>{write(words.hint, { now: words.now, later: words.later })}</p>
      <p role="status" className="sr-only">{news}</p>
    </div>
  );
}

/** A line under the list. It gives way to a warning when more is above the knot than fits. */
function PriorityStringNote({ className, children, ...props }: React.ComponentProps<"p">) {
  const { limit, total, over, written, words } = usePriorityString(), much = over.size > 0 && limit !== undefined;
  return (
    <p role="status" data-slot="priority-string-note" data-over={much || undefined} className={cn("min-h-6 px-3 text-[15px] leading-6 text-muted-foreground transition-colors duration-200 data-over:text-[color-mix(in_oklab,var(--over)_72%,var(--foreground))]", className)} {...props}>
      {much ? write(words.over, { amount: written(total - limit) }) : children}
    </p>
  );
}

const PriorityString = Object.assign(PriorityStringRoot, { Header: PriorityStringHeader, List: PriorityStringList, Note: PriorityStringNote });

export { PriorityString, PriorityStringHeader, PriorityStringList, PriorityStringNote, type PriorityItem, type PriorityValue, type PriorityStringLabels };

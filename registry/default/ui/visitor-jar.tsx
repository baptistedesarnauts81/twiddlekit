"use client";

import * as React from "react";
import { useReducedMotion } from "motion/react";

import { cn } from "@/lib/utils";
import { useCanvas } from "@/registry/default/hooks/use-canvas";
import { withLabels, write, type ClassNames, type Label } from "@/registry/default/lib/twiddlekit";
import {
  clamp, countCrowd, drawPerson, drawTop, HEAD, makePerson, nextId, simulate, SIZES, STEP, sum, WAYS,
  type Exit, type Hand, type Jar, type Look, type Person, type Visitor,
} from "@/registry/default/lib/visitor-jar";

/** The texts the jar writes. Numbers come formatted, and `count` is the plain number, for plurals. */
type VisitorJarLabels = {
  /** The jar in one sentence, for screen readers. */
  summary: Label<{ people: string; buyers: string; count: number }>;
  /** Above the jar. */
  here: Label<{ people: string; count: number }>;
  /** In the tooltip: someone without a label of their own, and that they bought something. */
  visitor: string;
  bought: string;
  /** In the tooltip of a character that stands for many people. */
  people: Label<{ people: string; count: number }>;
  buyers: Label<{ buyers: string; count: number }>;
  /** On a character that stands for many people, such as "1k". Keep it short. */
  group: Label<{ size: string; count: number }>;
};
const LABELS: VisitorJarLabels = {
  summary: "{people} people here now, {buyers} bought something",
  here: "{people} here now",
  visitor: "1 visitor",
  bought: "Bought something",
  people: "{people} people",
  buyers: "About {buyers} bought",
  group: "{size}",
};

/** What the tooltip is about: one visitor, or a group of `people` of whom about `bought` have bought. */
type VisitorJarTip = { key: number; people: number; bought: number; visitor?: Visitor };

type VisitorJarContextValue = {
  count: number;
  tip: VisitorJarTip | null;
  bubble: React.RefObject<HTMLDivElement | null>;
  words: VisitorJarLabels;
  print: (value: number) => string;
};
const VisitorJarContext = React.createContext<VisitorJarContextValue | null>(null);

function useVisitorJar() {
  const context = React.useContext(VisitorJarContext);
  if (!context) throw new Error("VisitorJar parts must be placed inside <VisitorJar>.");
  return context;
}

type VisitorJarProps = React.ComponentProps<"div"> & {
  visitors: Visitor[];
  /** Everyone, when `visitors` lists only the latest few of a big crowd. */
  total?: number;
  /** How many of `total` have bought. Fills the groups with green to that level. */
  buyers?: number;
  /** How people leave. */
  exit?: Exit;
  /** Join people into bigger characters past `max`. When false, only the latest `max` people are drawn. */
  group?: boolean;
  /** Most characters drawn at once: 70 when grouping, 200 when not. */
  max?: number;
  /** How numbers are written. */
  locale?: string;
  /** Any `Intl.NumberFormat` options, such as `{ notation: "compact" }`. */
  format?: Intl.NumberFormatOptions;
  labels?: Partial<VisitorJarLabels>;
  classNames?: ClassNames<"people">;
};

/**
 * Everyone on your site right now. People drop in when they arrive, turn green when they buy,
 * and leave the way you choose. Pick them up and toss them around.
 *
 * Any crowd fits. Past `max` characters, ten people join up into one bigger character with
 * its number on it, then ten of those, and so on. The numbers always add up to the exact
 * total, and at least a few single people stay visible, so every arrival still shows.
 */
function VisitorJarRoot({
  visitors, total, buyers, exit = "close", group = true, max = group ? 70 : 200,
  locale = "en-US", format, labels, classNames, className, children, ...props
}: VisitorJarProps) {
  const canvas = React.useRef<HTMLCanvasElement>(null);
  const paper = React.useRef<HTMLSpanElement>(null);
  const bubble = React.useRef<HTMLDivElement>(null);
  const [tip, setTip] = React.useState<VisitorJarTip | null>(null);
  const calm = useReducedMotion();
  const people = React.useRef<Person[]>([]);
  const hand = React.useRef<Hand>({ x: 0, y: 0, near: false, touch: false, held: null, tapped: null, dx: 0, dy: 0 });
  const memory = React.useRef({
    hits: new Map<number, [number, number]>(), clock: 0, radius: 0, settle: false, counts: null as number[] | null,
    share: 0, tip: null as Person | null, tipEnds: 0, look: { visitor: "", sale: "", line: "", paper: "", font: "" } as Look,
  });
  const way = React.useRef(exit);
  React.useEffect(() => { way.current = exit; }, [exit]);

  const count = Math.max(total ?? 0, visitors.length);
  const bought = buyers ?? visitors.filter((v) => v.bought).length;
  const { words, print, sizes } = React.useMemo(() => {
    const words = withLabels(LABELS, labels), number = new Intl.NumberFormat(locale, format);
    return { words, print: (value: number) => number.format(value), sizes: SIZES.map((size, i) => write(words.group, { size, count: 10 ** i })) };
  }, [labels, locale, format]);

  const { width, height } = useCanvas(canvas, ({ g, width, height, dt, time, repaint }) => {
    const m = memory.current, h = hand.current, jar = shape(width, height);
    if (repaint) m.look = readLook(canvas.current!, paper.current!);
    m.look.sizes = sizes;

    const live = (d: number) => {
      for (const p of people.current) {
        const goal = m.radius * p.size;
        if (p.wait > 0) {
          if ((p.wait -= d) > 0) continue;
          // Come in where there is room, or wait a moment.
          const blocked = (x: number) => people.current.some((q) => q !== p && q.wait <= 0 && !q.free && Math.hypot(q.x - x, q.y - p.y) < q.r + goal);
          for (let i = 0; i < 6 && blocked(p.x); i++) p.x = width * (0.12 + 0.76 * ((p.x / width + 0.618034) % 1));
          if (blocked(p.x)) p.wait = 0.03;
          else p.r = goal;
          continue;
        }
        if (p.grown < 1) { p.grown = Math.min(1, p.grown + d / 0.22); p.r = goal; continue; }
        p.r += clamp(goal - p.r, -40 * d, 45 * d);
        if (p.out) { p.out += d; WAYS[p.exit].step(p, d, jar); }
      }
      people.current = people.current.filter((p) => !p.done);
    };
    if (calm && m.settle) for (let i = 0; i < 2400; i++) { live(STEP); simulate(people.current, jar, h, m); }
    m.settle = false;
    live(dt);
    for (m.clock += dt; m.clock >= STEP; m.clock -= STEP) simulate(people.current, jar, h, m); // same speed on every screen
    animateFaces(people.current, h, dt, time, m.share);

    // The tooltip follows whoever is under the pointer, and lingers a little after a touch.
    const b = bubble.current;
    if (b) {
      const over = h.held ?? h.tapped ?? (h.near ? personAt(people.current, h.x, h.y, 1) : null);
      if (over) { m.tip = over; m.tipEnds = time + (h.touch ? 1800 : 90); }
      else if (time > m.tipEnds || m.tip?.out) m.tip = null;
      const q = m.tip;
      b.style.opacity = q && tip?.key === q.key ? "1" : "0";
      if (q) {
        const size = 10 ** q.level, paid = q.level ? Math.round(size * m.share) : Number(q.bought);
        if (tip?.key !== q.key || tip.bought !== paid) setTip({ key: q.key, people: size, bought: paid, visitor: q.level ? undefined : q.who });
        const half = b.offsetWidth / 2, above = q.y - q.r - b.offsetHeight - 10;
        b.style.transform = `translate(${clamp(q.x - half, 0, Math.max(0, width - half * 2))}px, ${above > 0 ? above : q.y + q.r + 10}px)`;
      }
    }
    h.tapped = null; // a quick tap can start and end between two frames

    const here = people.current.filter((p) => p.wait <= 0);
    for (const p of here) if (!p.out) drawTop(g, p, m.look);
    for (const p of here) if (!p.out) drawPerson(g, p, p === h.held, m.look);
    for (const p of here.filter((p) => p.out).sort((a, b) => a.out - b.out)) {
      WAYS[p.exit].under?.(g, p, m.look);
      drawTop(g, p, m.look);
      drawPerson(g, p, false, m.look);
      WAYS[p.exit].over?.(g, p, m.look);
    }
  });

  // Match the people in the jar to the data.
  React.useEffect(() => {
    if (!width || !height) return;
    const m = memory.current;
    const latest = group ? visitors : visitors.slice(-max);
    const listed = new Map(latest.map((v) => [v.id, v]));
    const counts = group ? countCrowd(count, max, m.counts) : [Math.min(count, max)];
    m.counts = group ? counts : null;
    const here = people.current.filter((p) => !p.out);
    const leave = (p: Person, how: Person["exit"], into: Person | null = null) => {
      p.out = 0.001; p.exit = how; p.into = into; p.ax = p.x; p.ay = how === "balloon" ? p.y - p.r : p.y;
      if (p.wait > 0 || p.grown < 1) p.done = true; // not here yet, so nothing to show
      if (hand.current.held === p) hand.current.held = null;
    };

    // Who stays, who has left, and who is now one too many at each size.
    const gone: Person[] = [], spare: Person[][] = [], need: number[] = [];
    for (let i = 0; i < Math.max(counts.length, ...here.map((p) => p.level + 1)); i++) {
      const stay = here.filter((p) => p.level === i && (i || listed.has(p.id) || (typeof p.id === "string" && p.id.startsWith("more-"))));
      if (!i) gone.push(...here.filter((p) => !p.level && !stay.includes(p)));
      const want = counts[i] ?? 0;
      spare[i] = stay.slice(0, Math.max(0, stay.length - want));
      need[i] = Math.max(0, want - stay.length);
    }
    for (const p of here) {
      const v = listed.get(p.id);
      if (p.level || !v) continue;
      p.who = v;
      if (v.bought && !p.bought) { p.bought = true; p.joy = 2; }
    }
    // Join up: spare people run together into the next size.
    for (let i = 1; i < need.length; i++) while (need[i] > 0 && spare[i - 1].length > 1) {
      const lead = spare[i - 1][0];
      const team = spare[i - 1].sort((a, b) => Math.hypot(a.x - lead.x, a.y - lead.y) - Math.hypot(b.x - lead.x, b.y - lead.y)).splice(0, 10);
      const big = makePerson({ id: nextId("group") }, width, 0, i);
      big.x = sum(team.map((p) => p.x)) / team.length; big.y = sum(team.map((p) => p.y)) / team.length;
      big.grown = 1; big.r = lead.r * 0.6;
      team.forEach((p) => leave(p, "join", big));
      people.current.push(big); need[i]--;
    }
    const known = new Set(here.map((p) => p.id));
    const next = latest.slice(-400).filter((v) => !known.has(v.id));
    const newcomer = (level: number, wait: number) => {
      const p = makePerson(level ? { id: nextId("group") } : next.pop() ?? { id: nextId("more") }, width, wait, level);
      people.current.push(p);
      return p;
    };
    // Open up: a spare group turns back into ten smaller ones, right where it stood.
    for (let i = spare.length - 1; i > 0; i--) for (const p of spare[i]) {
      const n = Math.min(10, need[i - 1]);
      for (let k = 0; k < n; k++) {
        const q = newcomer(i - 1, 0), a = (k / n) * Math.PI * 2;
        q.x = p.x + Math.cos(a) * p.r * 0.6; q.y = p.y + Math.sin(a) * p.r * 0.6; q.grown = 1; q.r = p.r * 0.22;
      }
      need[i - 1] -= n;
      if (n) p.done = true; else leave(p, "away");
    }
    // Everyone else leaves on their own, or drops in from the top, biggest first.
    gone.push(...spare[0]);
    const present = new Set(group ? [] : visitors.map((v) => v.id)); // still here, just no longer among the latest
    gone.forEach((p, i) => leave(p, i < 5 && !present.has(p.id) ? way.current : "away"));
    const gap = Math.min(0.13, 1.6 / Math.max(1, sum(need)));
    let queue = Math.max(0, ...people.current.map((p) => p.wait));
    for (let i = need.length - 1; i >= 0; i--) for (let k = 0; k < need[i]; k++) newcomer(i, (queue += gap));

    // Size everyone so they fill a bit under half the jar, and only when it changed enough to matter.
    const room = width * Math.max(60, height - HEAD), load = sum(counts.map((c, i) => c * 1.48 ** (2 * i)));
    const fit = Math.min(width * 0.095, Math.sqrt((0.46 * room) / (Math.max(1, load) * Math.PI)));
    if (Math.abs(fit / (m.radius || 1) - 1) > 0.12) m.radius = fit;
    m.settle = true;

    // Groups fill with green to the share of their people who bought.
    const single = people.current.filter((p) => !p.out && !p.level);
    m.share = clamp((bought - single.filter((p) => p.bought).length) / Math.max(1, count - single.length), 0, 1);
  }, [visitors, count, bought, width, height, max, group]);

  // Touching a person grabs them. Touching anywhere else still scrolls the page.
  React.useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const hold = (e: TouchEvent) => {
      const { x, y } = within(el, e.touches[0]);
      if (e.cancelable && personAt(people.current, x, y)) e.preventDefault();
    };
    el.addEventListener("touchstart", hold, { passive: false });
    return () => el.removeEventListener("touchstart", hold);
  }, []);

  const point = (e: React.PointerEvent<HTMLElement>) => {
    return Object.assign(hand.current, { ...within(e.currentTarget, e), near: true, touch: e.pointerType !== "mouse" });
  };
  const release = (e: React.PointerEvent) => {
    hand.current.held = null;
    if (e.pointerType !== "mouse") hand.current.near = false;
  };
  const context = React.useMemo(() => ({ count, tip, bubble, words, print }), [count, tip, words, print]);

  return (
    <VisitorJarContext.Provider value={context}>
      <div data-slot="visitor-jar" className={cn("@container relative h-[420px] w-full max-w-xs select-none", className)} {...props}>
        <canvas
          ref={canvas} data-slot="visitor-jar-people" role="img" aria-label={write(words.summary, { people: print(count), buyers: print(bought), count })}
          className={cn("absolute inset-0 z-10 size-full cursor-grab touch-pan-y active:cursor-grabbing", classNames?.people)}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            const h = point(e), p = personAt(people.current, h.x, h.y);
            h.held = h.tapped = p;
            if (p) { h.dx = p.x - h.x; h.dy = p.y - h.y; }
          }}
          onPointerMove={point} onPointerUp={release} onPointerCancel={release}
          onPointerLeave={() => { if (!hand.current.held) hand.current.near = false; }}
        />
        <span ref={paper} hidden className="text-card" />
        {children}
      </div>
    </VisitorJarContext.Provider>
  );
}

/** The outline of the jar. Leave it out to let people pile up at the bottom of your own card. */
function VisitorJarGlass({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      aria-hidden data-slot="visitor-jar-glass" style={{ top: HEAD }}
      className={cn(
        "pointer-events-none absolute inset-x-px bottom-px z-10 rounded-b-[calc(17cqw+4px)] border-4 border-t-0 border-current text-foreground",
        "before:absolute before:-left-1 before:-top-0.5 before:size-1 before:rounded-full before:bg-current",
        "after:absolute after:-right-1 after:-top-0.5 after:size-1 after:rounded-full after:bg-current",
        className,
      )}
      {...props}
    />
  );
}

/** The exact number of people, above the jar. Its children are the words after the number. */
function VisitorJarCount({ className, children, ...props }: React.ComponentProps<"p">) {
  const { count, words, print } = useVisitorJar();
  return (
    <p data-slot="visitor-jar-count" className={cn("absolute inset-x-0 top-3 text-center text-[40px] font-semibold leading-none tracking-tight tabular-nums", className)} {...props}>
      {children === undefined ? write(words.here, { people: print(count), count }) : <>{print(count)} {children}</>}
    </p>
  );
}

/** Says who is under the pointer. Pass a function as its child to write your own. */
function VisitorJarTooltip({
  className, classNames, children, ...props
}: Omit<React.ComponentProps<"div">, "children"> & {
  children?: (tip: VisitorJarTip) => React.ReactNode;
  classNames?: ClassNames<"title" | "detail">;
}) {
  const { tip, bubble, words, print } = useVisitorJar();
  return (
    <div ref={bubble} data-slot="visitor-jar-tooltip" className="pointer-events-none absolute left-0 top-0 z-20 opacity-0 transition-opacity duration-150">
      {tip && (
        <div className={cn("whitespace-nowrap rounded-xl bg-foreground px-3 py-2 text-center text-sm leading-snug text-background", className)} {...props}>
          {children ? children(tip) : (
            <>
              <b data-slot="visitor-jar-tooltip-title" className={cn("block font-medium", classNames?.title)}>
                {tip.visitor ? tip.visitor.label ?? words.visitor : write(words.people, { people: print(tip.people), count: tip.people })}
              </b>
              {tip.bought > 0 && (
                <span data-slot="visitor-jar-tooltip-detail" className={cn("block opacity-70", classNames?.detail)}>
                  {tip.visitor ? words.bought : write(words.buyers, { buyers: print(tip.bought), count: tip.bought })}
                </span>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

/* ---------- helpers ---------- */

const shape = (width: number, height: number): Jar => ({ left: 5, right: width - 5, floor: height - 5, rim: HEAD, corner: width * 0.17 });

/** Where a pointer is in an element, also when that is in something that is made smaller. */
const within = (el: HTMLElement, at: { clientX: number; clientY: number }) => {
  const box = el.getBoundingClientRect();
  return { x: ((at.clientX - box.left) * el.offsetWidth) / box.width, y: ((at.clientY - box.top) * el.offsetHeight) / box.height };
};
const personAt = (people: Person[], x: number, y: number, reach = 7) =>
  people.find((p) => p.grown >= 1 && !p.out && Math.hypot(p.x - x, p.y - y) < p.r + reach) ?? null;

/** Canvas can't use CSS variables, so read what they stand for. */
function readLook(canvas: HTMLElement, paper: HTMLElement): Look {
  const css = getComputedStyle(canvas);
  return {
    visitor: css.getPropertyValue("--visitor"), sale: css.getPropertyValue("--sale"),
    line: css.color, paper: getComputedStyle(paper).color, font: css.fontFamily,
  };
}

function animateFaces(people: Person[], h: Hand, dt: number, time: number, share: number) {
  // Everyone watches your hand, else whoever is coming or going, else just looks about.
  const event = people.find((p) => p.out > 0 && p.fly < 1 && !p.into && p.exit !== "away") ?? people.find((p) => p.wait <= 0 && p.vy > 200);
  for (const p of people) {
    let lx = Math.sin(time / 2300 + p.key * 2.4) * 40, ly = Math.cos(time / 3100 + p.key * 1.7) * 16;
    if (h.held === p) { lx = p.vx * 0.2; ly = p.vy * 0.2; }
    else if (p.exit === "close" && p.out) { lx = 40; ly = -40; }
    else if (p.out) { lx = 0; ly = -60; }
    else if (h.near) { lx = h.x - p.x; ly = h.y - p.y; }
    else if (event && event !== p) { lx = event.x - p.x; ly = event.y - p.y; }
    const len = Math.max(36, Math.hypot(lx, ly)), k = Math.min(1, dt * 9);
    p.lookX += (lx / len - p.lookX) * k; p.lookY += (ly / len - p.lookY) * k;
    p.blink -= dt; if (p.blink < -0.16) p.blink = 1.8 + Math.random() * 4.5;
    p.joy = Math.max(0, p.joy - dt);
    if (p.level) p.green += (share - p.green) * Math.min(1, dt * 3);
    else if (p.bought) p.green = Math.min(1, p.green + dt / 0.6);
    p.tilt += (p.spin * 0.8 - p.tilt * 3.2) * dt; // tips as they roll, then finds upright again
    p.squashV += (-p.squash * 420 - p.squashV * 38) * dt; p.squash = clamp(p.squash + p.squashV * dt, -0.04, 0.12);
  }
}

const VisitorJar = Object.assign(VisitorJarRoot, {
  Glass: VisitorJarGlass,
  Count: VisitorJarCount,
  Tooltip: VisitorJarTooltip,
});

export { VisitorJar, VisitorJarGlass, VisitorJarCount, VisitorJarTooltip, type Exit, type Visitor, type VisitorJarLabels, type VisitorJarTip };

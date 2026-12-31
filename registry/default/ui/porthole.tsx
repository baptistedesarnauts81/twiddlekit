"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { useInView, useReducedMotion } from "motion/react";

import { cn } from "@/lib/utils";
import { withLabels, write, type ClassNames, type Label } from "@/registry/default/lib/twiddlekit";

type PortholePage = {
  href: string;
  title: string;
  /** What the page looks like: a screenshot, such as `<img src="/home.webp" className="w-full" alt="" />`, or anything else you can render. It gets a box as large as the window. */
  view: React.ReactNode;
  /** The spot of the page that is in the middle of the hole, from the left and from the top, in parts of 1. */
  at?: [number, number];
};

type PortholeLabels = {
  /** The number, for screen readers. */
  code: Label<{ code: string }>;
  /** The hole, for screen readers. */
  open: Label<{ title: string }>;
  /** The list of pages. */
  pages: string;
};
const LABELS: PortholeLabels = { code: "Error {code}", open: "Step through to {title}", pages: "Other pages" };

type PortholeContextValue = {
  pages: PortholePage[];
  /** The one behind the hole. */
  active: number;
  show: (index: number) => void;
  /** Goes through the hole to the page behind it. */
  go: (index: number, event?: React.MouseEvent) => void;
  holeRef: React.RefObject<Hole | null>;
  words: PortholeLabels;
};
const PortholeContext = React.createContext<PortholeContextValue | null>(null);

function usePorthole() {
  const context = React.useContext(PortholeContext);
  if (!context) throw new Error("Porthole parts must be placed inside <Porthole>.");
  return context;
}

const useIsoLayoutEffect = typeof window === "undefined" ? React.useEffect : React.useLayoutEffect;
const between = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const FAR = 1.75; // how much more of a page is behind the hole than what fits in it
const EDGE = 0.4; // how round the hole is at the top and the bottom, as a part of its height
const TIME = 1050; // ms to go through

/** Where the page behind the hole is, on screen: its corner, and how small it looks from here. */
type Sight = { x: number; y: number; scale: number };
type Hole = { row: HTMLElement; box: () => DOMRect; sight: () => Sight; /** Whether this page is behind it by now. */ shows: (index: number) => boolean };

type PortholeProps = React.ComponentProps<"div"> & {
  /** The pages someone can go to, the best first. Three is a good number. */
  pages: PortholePage[];
  /** Opens a page, such as `(page) => router.push(page.href)`. Without it, the browser does. Return `false` to come back out of the hole. */
  onGo?: (page: PortholePage) => void | boolean | Promise<void | boolean>;
  labels?: Partial<PortholeLabels>;
};

/** A 404 with a hole for a zero. Look through it at the pages that do exist, and step through to one. */
function PortholeRoot({ pages, onGo, labels, className, children, ...props }: PortholeProps) {
  const [at, setAt] = React.useState(0), [trip, setTrip] = React.useState<{ index: number; hole: Hole; back: boolean } | null>(null);
  const holeRef = React.useRef<Hole | null>(null), wait = React.useRef(0), calm = useReducedMotion(), words = withLabels(LABELS, labels), active = Math.min(at, Math.max(0, pages.length - 1));
  const open = async (page: PortholePage) => {
    if (!onGo) { window.location.assign(page.href); return; }
    let stay = true; // also when it fails
    try { stay = (await onGo(page)) === false; } finally { if (stay) setTrip((now) => now && { ...now, back: true }); }
  };
  const go = (index: number, event?: React.MouseEvent) => {
    if (event && (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) return; // a new tab is up to the browser
    event?.preventDefault();
    if (trip || wait.current) return;
    setAt(index);
    if (calm || !holeRef.current) { void open(pages[index]!); return; }
    // The page comes behind the hole first.
    const start = () => { const hole = holeRef.current; if (hole && !hole.shows(index)) { wait.current = requestAnimationFrame(start); return; } wait.current = 0; if (hole) setTrip({ index, hole, back: false }); };
    start();
  };
  React.useEffect(() => {
    // Back from there with the browser's button, the hole is a hole again.
    const back = (e: PageTransitionEvent) => { if (e.persisted) setTrip(null); };
    window.addEventListener("pageshow", back);
    return () => { window.removeEventListener("pageshow", back); cancelAnimationFrame(wait.current); wait.current = 0; };
  }, []);
  const page = trip && pages[trip.index];
  return (
    <PortholeContext.Provider value={{ pages, active, show: (index) => { if (!trip && !wait.current) setAt(index); }, go, holeRef, words }}>
      <div data-slot="porthole" data-leaving={!!trip} className={cn("w-full max-w-[600px] text-center text-foreground [--wall:color-mix(in_oklab,var(--background),black_26%)]", className)} {...props}>{children}</div>
      {page && <Through page={page} hole={trip.hole} back={trip.back} onArrive={() => void open(page)} onReturn={() => setTrip(null)} />}
    </PortholeContext.Provider>
  );
}

/* ---------- the number ---------- */

const shape = "rounded-[50%/40%]"; // the outline of a zero
type PortholeCodeProps = Omit<React.ComponentProps<"div">, "children"> & {
  /** The number. Its first zero is the hole. */
  children?: string;
  classNames?: ClassNames<"digit" | "hole" | "wall" | "view">;
};

/** The number, with the hole in it. */
function PortholeCode({ children = "404", className, classNames, ...props }: PortholeCodeProps) {
  const { pages, active, go, holeRef, words } = usePorthole(), calm = useReducedMotion();
  const row = React.useRef<HTMLDivElement>(null), hole = React.useRef<HTMLAnchorElement>(null), opening = React.useRef<HTMLSpanElement>(null), wall = React.useRef<HTMLSpanElement>(null), strip = React.useRef<HTMLSpanElement>(null);
  // Everything is measured from the middle: -1 is the left or the top of what there is to see, 1 the right or the bottom.
  const eye = React.useRef({ x: 0, y: -0.55, toX: 0, toY: -0.55, page: active, shown: active, speed: 0, looking: false }), size = React.useRef({ wide: 1, high: 1, vw: 1, vh: 1, scale: 1 }), frame = React.useRef(0);
  const finger = React.useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null), seen = useInView(hole, { amount: 0.8, once: true }), latest = React.useRef({ calm: !!calm, pages });
  useIsoLayoutEffect(() => { latest.current = { calm: !!calm, pages }; });
  const zero = children.indexOf("0"), current = pages[active];

  /** Where to look when nobody looks around: at the spot the page asks for, or else near its top. */
  const rest = React.useCallback(() => {
    const { wide, high, vw, vh, scale } = size.current, spot = latest.current.pages[eye.current.page]?.at, part = (at: number, all: number, hole: number) => between(((at - 0.5) * 2 * all) / Math.max(1, all - hole), -1, 1);
    Object.assign(eye.current, { looking: false, toX: spot ? part(spot[0], vw * scale, wide) : 0, toY: spot ? part(spot[1], vh * scale, high) : -0.55 });
  }, []);
  /** Where the page with this number is, from the corner of the hole. */
  const sight = React.useCallback((index: number): Sight => {
    const { wide, high, vw, vh, scale } = size.current, e = eye.current, w = vw * scale, h = vh * scale;
    return { x: wide / 2 - w / 2 - (e.x * (w - wide)) / 2 + (index - e.shown) * (w + 40), y: high / 2 - h / 2 - (e.y * (h - high)) / 2, scale };
  }, []);
  const draw = React.useCallback(() => {
    const e = eye.current, { wide, vw, vh } = size.current, depth = wide * 0.035, first = sight(0);
    strip.current!.style.transform = `translate(${first.x.toFixed(2)}px, ${first.y.toFixed(2)}px) scale(${first.scale.toFixed(4)})`;
    strip.current!.style.columnGap = `${40 / first.scale}px`;
    for (const view of strip.current!.children) Object.assign((view as HTMLElement).style, { width: `${vw}px`, height: `${vh}px` });
    // The far side of the hole moves less than the near side, so its wall shows on one side.
    opening.current!.style.transform = `translate(${(-e.x * depth).toFixed(2)}px, ${(depth * (0.55 - e.y * 0.6)).toFixed(2)}px)`;
    hole.current!.dataset.ready = "";
  }, [sight]);
  const wake = React.useCallback(() => {
    if (frame.current || !hole.current) return; // no hole, or not any more: a timer can come in just after it has left the page
    let last = performance.now();
    const tick = (now: number) => {
      const e = eye.current, dt = between((now - last) / 1000, 0, 0.034), near = latest.current.calm ? 1 : 1 - Math.exp(-dt * 7);
      last = Math.max(last, now);
      e.x += (e.toX - e.x) * near; e.y += (e.toY - e.y) * near;
      // Along the row of pages it speeds up and slows down, without going past.
      const hurry = 9, off = e.shown - e.page, pull = (e.speed + hurry * off) * dt, left = Math.exp(-hurry * dt);
      if (latest.current.calm) { e.shown = e.page; e.speed = 0; } else { e.shown = e.page + (off + pull) * left; e.speed = (e.speed - hurry * pull) * left; }
      const still = Math.abs(e.toX - e.x) + Math.abs(e.toY - e.y) < 0.002 && Math.abs(e.shown - e.page) + Math.abs(e.speed) < 0.001;
      if (still) { e.x = e.toX; e.y = e.toY; e.shown = e.page; e.speed = 0; }
      draw();
      frame.current = still ? 0 : requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  }, [draw]);
  useIsoLayoutEffect(() => () => { cancelAnimationFrame(frame.current); frame.current = 0; }, []);

  useIsoLayoutEffect(() => {
    if (!hole.current) return;
    const measure = () => {
      const wide = hole.current!.offsetWidth, high = hole.current!.offsetHeight, vw = document.documentElement.clientWidth, vh = window.innerHeight;
      size.current = { wide, high, vw, vh, scale: Math.min(1, Math.max(wide / vw, high / vh) * FAR) };
      if (!eye.current.looking) { rest(); eye.current.x = eye.current.toX; eye.current.y = eye.current.toY; }
      draw();
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(hole.current); window.addEventListener("resize", measure);
    return () => { watch.disconnect(); window.removeEventListener("resize", measure); };
  }, [draw, rest, zero, pages.length]);
  useIsoLayoutEffect(() => {
    if (!hole.current) return;
    holeRef.current = { row: row.current!, box: () => hole.current!.getBoundingClientRect(), sight: () => sight(eye.current.page), shows: (index) => eye.current.page === index && Math.abs(eye.current.shown - index) < 0.004 };
    return () => { holeRef.current = null; };
  }, [holeRef, sight, zero]);
  React.useEffect(() => { const e = eye.current; if (e.page === active) return; e.page = active; if (hole.current) { rest(); wake(); } }, [active, rest, wake]);
  React.useEffect(() => {
    if (!seen || latest.current.calm) return;
    // One look around, so that everyone sees that there is something behind it.
    const e = eye.current, x = e.toX, y = e.toY, timers = [[500, x > 0 ? x - 0.8 : x + 0.8, y - 0.2], [1300, x > 0 ? x - 0.2 : x + 0.2, y + 0.4], [2100, x, y]].map(([after, toX, toY]) => window.setTimeout(() => { if (e.looking || finger.current || e.page !== 0) return; e.toX = between(toX!, -1, 1); e.toY = between(toY!, -1, 1); wake(); }, after));
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [seen, wake]);

  const look = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse" || !hole.current) return;
    const box = hole.current.getBoundingClientRect(), to = eye.current;
    to.looking = true;
    to.toX = between((e.clientX - box.left - box.width / 2) / (box.width * 1.5), -1, 1); to.toY = between((e.clientY - box.top - box.height / 2) / (box.height * 0.8), -1, 1);
    wake();
  };
  return (
    <div {...props} data-slot="porthole-code" className={cn("@container", className)} onPointerMove={(e) => { props.onPointerMove?.(e); look(e); }} onPointerLeave={(e) => { props.onPointerLeave?.(e); if (e.pointerType === "mouse" && hole.current) { rest(); wake(); } }}>
      <span className="sr-only">{write(words.code, { code: children })}</span>
      <div ref={row} dir="ltr" className="flex items-baseline justify-center gap-[.03em] text-[46cqi] font-bold leading-[.95] tracking-[-.02em]">
        {[...children].map((digit, i) => i !== zero || !current ? <span key={i} aria-hidden data-slot="porthole-digit" className={classNames?.digit}>{digit}</span> : (
          <a
            key={i} ref={hole} href={current.href} aria-label={write(words.open, { title: current.title })} draggable={false} data-slot="porthole-hole"
            className={cn("group/hole relative inline-block h-[.735em] w-[.58em] shrink-0 cursor-pointer touch-pan-y select-none overflow-clip bg-(--wall) align-baseline outline-none ring-ring/50 [-webkit-tap-highlight-color:transparent] [-webkit-touch-callout:none] focus-visible:ring-4", shape, classNames?.hole)}
            onPointerDown={(e) => { finger.current = e.pointerType === "mouse" ? null : { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false }; }}
            onPointerMove={(e) => {
              const f = finger.current;
              if (!f || f.id !== e.pointerId) return;
              const dx = e.clientX - f.x, dy = e.clientY - f.y, { wide, high, vw, vh, scale } = size.current, to = eye.current;
              if (!f.moved && Math.hypot(dx, dy) < 6) return;
              if (!f.moved) e.currentTarget.setPointerCapture(e.pointerId);
              Object.assign(f, { x: e.clientX, y: e.clientY, moved: true }); to.looking = true;
              // The page behind it goes along with the finger.
              to.x = to.toX = between(to.x - (2 * dx) / (vw * scale - wide), -1, 1); to.y = to.toY = between(to.y - (2 * dy) / (vh * scale - high), -1, 1);
              wake();
            }}
            // After a slide the browser may still send a click, or not.
            onPointerUp={() => { const f = finger.current; if (f?.moved) window.setTimeout(() => { if (finger.current === f) finger.current = null; }, 80); }} onPointerCancel={() => { finger.current = null; }}
            onClick={(e) => { const moved = finger.current?.moved; finger.current = null; if (moved) { e.preventDefault(); return; } go(active, e); }}
          >
            <span ref={wall} aria-hidden data-slot="porthole-wall" className={cn("pointer-events-none absolute inset-0", classNames?.wall)}>
              <span ref={opening} className={cn("absolute inset-0 overflow-clip bg-card", shape)}>
                <span ref={strip} inert data-slot="porthole-view" className={cn("absolute left-0 top-0 flex origin-top-left text-left text-base font-normal leading-normal tracking-normal text-foreground opacity-0 transition-opacity duration-300 group-data-ready/hole:opacity-100", classNames?.view)}>
                  {pages.map((page) => <span key={page.href} className="relative block shrink-0 overflow-clip bg-background">{page.view}</span>)}
                </span>
                <span className={cn("absolute inset-0 shadow-[inset_0_.03em_.07em_rgb(0_0_0/.42),inset_0_0_.012em_rgb(0_0_0/.5)]", shape)} />
              </span>
            </span>
          </a>
        ))}
      </div>
    </div>
  );
}

/* ---------- through the hole ---------- */

const hide = (el: HTMLElement, hidden: boolean) => { el.style.visibility = hidden ? "hidden" : ""; };
/** The way through: the hole comes closer until it is all around you, and the page behind it is the page you are on. */
function Through({ page, hole, back, onArrive, onReturn }: { page: PortholePage; hole: Hole; back: boolean; onArrive: () => void; onReturn: () => void }) {
  const paper = React.useRef<HTMLDivElement>(null), front = React.useRef<HTMLDivElement>(null), view = React.useRef<HTMLDivElement>(null), inside = React.useRef<HTMLDivElement>(null), shade = React.useRef<HTMLDivElement>(null);
  const [start] = React.useState(() => {
    const box = hole.box(), row = hole.row.getBoundingClientRect(), look = getComputedStyle(hole.row), sight = hole.sight();
    return { box, row, sight, font: { fontFamily: look.fontFamily, fontSize: look.fontSize, fontWeight: look.fontWeight, letterSpacing: look.letterSpacing, lineHeight: look.lineHeight, color: look.color }, vw: document.documentElement.clientWidth, vh: window.innerHeight };
  });
  const done = React.useRef({ onArrive, onReturn }), place = React.useRef(0);
  useIsoLayoutEffect(() => { done.current = { onArrive, onReturn }; });
  useIsoLayoutEffect(() => {
    const clone = hole.row.cloneNode(true) as HTMLElement, { box, row, sight, vw, vh } = start;
    clone.querySelectorAll("a").forEach((a) => { a.removeAttribute("href"); a.style.visibility = "hidden"; });
    Object.assign(clone.style, { width: `${row.width}px`, fontSize: "inherit" });
    front.current!.replaceChildren(clone);
    hide(hole.row, true);
    const c0 = { x: box.left + box.width / 2, y: box.top + box.height / 2 }, px = (c0.x - box.left - sight.x) / sight.scale, py = (c0.y - box.top - sight.y) / sight.scale;
    const draw = (t: number) => {
      // Coming closer at a steady speed makes things grow by the same part each moment, near ones more than far ones.
      // The hole ends up as large as the window, and its corners open up on the way.
      const nearX = (vw / box.width) ** t, nearY = (vh / box.height) ** t, near = Math.max(nearX, nearY), scale = sight.scale ** (1 - t), wide = box.width * nearX, high = box.height * nearY;
      const cx = mix(c0.x, vw / 2, t), cy = mix(c0.y, vh / 2, t), left = cx - wide / 2, top = cy - high / 2, open = 1 - t ** 4, round = `${(wide / 2) * open}px / ${high * EDGE * open}px`;
      front.current!.style.transformOrigin = `${c0.x - row.left}px ${c0.y - row.top}px`;
      front.current!.style.transform = `translate(${cx - c0.x}px, ${cy - c0.y}px) scale(${near})`;
      view.current!.style.clipPath = `inset(${top}px ${vw - left - wide}px ${vh - top - high}px ${left}px round ${round})`;
      // The spot of the page in the middle of the hole moves to the middle of the window, and the page always fills the hole.
      const x = between(cx - mix(px, vw / 2, t) * scale, left + wide - vw * scale, left), y = between(cy - mix(py, vh / 2, t) * scale, top + high - vh * scale, top);
      inside.current!.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
      Object.assign(shade.current!.style, { left: `${left}px`, top: `${top}px`, width: `${wide}px`, height: `${high}px`, borderRadius: round, opacity: `${1 - t}`, boxShadow: `inset 0 ${0.045 * high}px ${0.1 * high}px rgb(0 0 0 / .42)` });
      paper.current!.style.opacity = `${between(t * 5, 0, 1)}`;
    };
    let frame = 0;
    const from = place.current, to = back ? 0 : 1, begin = performance.now();
    draw(from);
    const tick = (now: number) => {
      const t = between((now - begin) / TIME, 0, 1), eased = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
      place.current = mix(from, to, eased); draw(place.current);
      if (t < 1) { frame = requestAnimationFrame(tick); return; }
      if (back) { hide(hole.row, false); done.current.onReturn(); } else done.current.onArrive();
    };
    frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); hide(hole.row, false); };
  }, [back, hole, start]);
  return createPortal(
    <div aria-hidden data-slot="porthole-through" className="fixed inset-0 z-[2147483000] overflow-clip text-left">
      <div ref={paper} className="absolute inset-0 bg-background opacity-0" />
      <div ref={front} className="absolute" style={{ left: start.row.left, top: start.row.top, width: start.row.width, ...start.font }} />
      <div ref={view} className="absolute inset-0 bg-card">
        <div ref={inside} className="absolute left-0 top-0 origin-top-left overflow-clip bg-background text-foreground" style={{ width: start.vw, height: start.vh }}>{page.view}</div>
      </div>
      <div ref={shade} className="pointer-events-none absolute" />
    </div>,
    document.body,
  );
}

/* ---------- the pages ---------- */

type PortholePagesProps = Omit<React.ComponentProps<"ul">, "children"> & {
  /** What stands in each link. Without it, the title of the page. */
  children?: (page: PortholePage) => React.ReactNode;
  classNames?: ClassNames<"link">;
};

/** The pages. Point at one to see it through the hole, press it to go there. */
function PortholePages({ className, classNames, children, ...props }: PortholePagesProps) {
  const { pages, active, show, go, words } = usePorthole();
  return (
    <ul data-slot="porthole-pages" aria-label={words.pages} className={cn("mt-6 flex flex-wrap justify-center gap-1", className)} {...props}>
      {pages.map((page, i) => (
        <li key={page.href}>
          <a
            href={page.href} data-slot="porthole-link" data-active={i === active}
            className={cn("grid min-h-11 place-items-center rounded-full px-4 text-[17px] font-medium text-muted-foreground outline-none transition-colors duration-300 [-webkit-tap-highlight-color:transparent] hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 data-[active=true]:bg-card data-[active=true]:text-foreground", classNames?.link)}
            onPointerEnter={(e) => { if (e.pointerType === "mouse") show(i); }} onFocus={() => show(i)} onClick={(e) => go(i, e)}
          >{children ? children(page) : page.title}</a>
        </li>
      ))}
    </ul>
  );
}

const Porthole = Object.assign(PortholeRoot, { Code: PortholeCode, Pages: PortholePages });

export { Porthole, PortholeCode, PortholePages, type PortholePage, type PortholeLabels };

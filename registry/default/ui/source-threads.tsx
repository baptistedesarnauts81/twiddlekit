"use client";

import * as React from "react";
import { useAnimationFrame, useReducedMotion } from "motion/react";

import { cn } from "@/lib/utils";
import { withLabels, write, type ClassNames, type Label } from "@/registry/default/lib/twiddlekit";

type Source = {
  id: string;
  title: string;
  /** Where it is from, such as "stripe.com" or "Support inbox". */
  site?: string;
  href?: string;
  /** The words in the source that say the same. */
  quote?: string;
};

type SourceThreadsLabels = {
  /** The small tag at the end of a sentence, for screen readers. */
  open: Label<{ number: string; title: string }>;
  /** The name of the list. */
  list: string;
};
const LABELS: SourceThreadsLabels = { open: "Source {number}: {title}", list: "Sources" };

/** The tag that is off its place now: which source, the small button it came from, and the sentence it is tied to. */
type Held = { key: string; id: string; button: HTMLElement; claim: HTMLElement };
/** Where the hand is, on screen, or what should happen without one. */
type Hand = { /** The tag it holds. */ key: string; x: number; y: number; dx: number; dy: number; down: boolean; moved: boolean; goal: "hang" | "home"; keyboard: boolean };

type SourceThreadsContextValue = {
  sources: Map<string, Source & { number: string }>;
  held: Held | null;
  setHeld: (held: Held | null) => void;
  handRef: React.RefObject<Hand>;
  /** The source you point at in the list. */
  pointed: string | null;
  point: (id: string | null) => void;
  words: SourceThreadsLabels;
};
const SourceThreadsContext = React.createContext<SourceThreadsContextValue | null>(null);

function useSourceThreads() {
  const context = React.useContext(SourceThreadsContext);
  if (!context) throw new Error("SourceThreads parts must be placed inside <SourceThreads>.");
  return context;
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (n: number) => { const t = clamp(n, 0, 1); return t * t * (3 - 2 * t); };

type SourceThreadsProps = React.ComponentProps<"div"> & {
  sources: Source[];
  labels?: Partial<SourceThreadsLabels>;
  locale?: string;
};

/**
 * Sentences that are sewn to their sources. Pull the small tag at the end of one: its stitches come out, and the source hangs on the thread.
 * Its colour is one CSS variable: `className="[--thread:var(--sale)]"`.
 */
function SourceThreadsRoot({ sources, labels, locale = "en-US", className, ...props }: SourceThreadsProps) {
  const [held, setHeld] = React.useState<Held | null>(null), [pointed, point] = React.useState<string | null>(null);
  const handRef = React.useRef<Hand>({ key: "", x: 0, y: 0, dx: 0, dy: 0, down: false, moved: false, goal: "home", keyboard: false });
  const context = React.useMemo(() => {
    const number = new Intl.NumberFormat(locale);
    return { sources: new Map(sources.map((one, i) => [one.id, { ...one, number: number.format(i + 1) }])), held, setHeld, handRef, pointed, point, words: withLabels(LABELS, labels) };
  }, [sources, held, pointed, labels, locale]);
  return (
    <SourceThreadsContext.Provider value={context}>
      <div data-slot="source-threads" className={cn("relative min-w-0 [--thread-ink:white] [--thread:var(--visitor)]", className)} {...props} />
    </SourceThreadsContext.Provider>
  );
}

/* ---------- a sentence ---------- */

const stitch = (color: string) => `repeating-linear-gradient(90deg, ${color} 0 6px, transparent 6px 10px)`;

type ClaimProps = React.ComponentProps<"span"> & {
  /** The `id` of its source, or of several. One that isn't in `sources` is left out. */
  source: string | string[];
  classNames?: ClassNames<"tag">;
};

/** A sentence, or a few words, with a source. */
function SourceThreadsClaim({ source, className, classNames, style, children, ...props }: ClaimProps) {
  const { sources, held, setHeld, handRef, pointed, words } = useSourceThreads();
  const own = React.useId(), claim = React.useRef<HTMLSpanElement>(null);
  const ids = [source].flat().filter((id) => sources.has(id));
  React.useImperativeHandle(props.ref as React.Ref<HTMLSpanElement>, () => claim.current!, []);
  const mine = held?.key.startsWith(`${own}/`) ?? false, lit = mine || (pointed !== null && ids.includes(pointed));
  const take = (id: string, button: HTMLElement, hand: Partial<Hand>) => {
    const key = `${own}/${id}`;
    Object.assign(handRef.current, hand);
    if (held?.key !== key) setHeld({ key, id, button, claim: claim.current! });
  };
  return (
    <span
      {...props} ref={claim} data-slot="source-threads-claim" data-lit={lit}
      className={cn(
        "group/claim bg-no-repeat transition-[background-size] duration-500 ease-out [--on:0] motion-reduce:transition-none",
        ids.length > 0 && "hover:[--on:1] data-[lit=true]:[--on:1]", mine && "transition-none", className,
      )}
      style={ids.length ? {
        backgroundImage: `${stitch("var(--thread)")}, ${stitch("color-mix(in oklab, currentColor 32%, transparent)")}`,
        backgroundPosition: "0 100%, 0 100%", backgroundSize: "calc((100% - var(--out, 0px)) * var(--on)) 1.5px, calc(100% - var(--out, 0px)) 1.5px", ...style,
      } : style}
    >
      {children}
      {ids.map((id) => {
        const { number, title } = sources.get(id)!, away = held?.key === `${own}/${id}`;
        return (
          // The tag stays on the line of the last word.
          <span key={id} className="whitespace-nowrap">
            &#8288;
            <button
              type="button" data-slot="source-threads-claim-tag" data-away={away} aria-expanded={away} aria-label={write(words.open, { number, title })}
              className={cn(
                "relative ml-[9px] inline-grid h-[18px] min-w-[18px] cursor-grab touch-none select-none place-items-center rounded-[5px] bg-[color-mix(in_oklab,var(--card),var(--foreground)_9%)] px-1 align-[-0.32em] text-[11px] leading-none font-semibold text-muted-foreground tabular-nums outline-none transition-colors duration-300",
                "after:absolute after:-inset-x-1.5 after:-inset-y-2.5 focus-visible:ring-[3px] focus-visible:ring-ring/50 group-hover/claim:bg-(--thread) group-hover/claim:text-(--thread-ink) active:cursor-grabbing group-data-[lit=true]/claim:bg-(--thread) group-data-[lit=true]/claim:text-(--thread-ink) data-[away=true]:pointer-events-none data-[away=true]:opacity-0",
                classNames?.tag,
              )}
              onPointerDown={(e) => {
                if (e.pointerType === "mouse" && e.button) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                const at = e.currentTarget.getBoundingClientRect();
                Object.assign(handRef.current, { key: `${own}/${id}`, x: e.clientX, y: e.clientY, dx: at.left + at.width / 2 - e.clientX, dy: at.top + at.height / 2 - e.clientY, down: true, moved: false, keyboard: false });
              }}
              onPointerMove={(e) => {
                const h = handRef.current;
                if (!h.down) return;
                if (!h.moved && Math.hypot(e.clientX - h.x, e.clientY - h.y) < 4) return;
                h.moved = true;
                take(id, e.currentTarget, { x: e.clientX, y: e.clientY });
              }}
              onPointerUp={() => { handRef.current.down = false; }} onPointerCancel={() => { handRef.current.down = false; }}
              onClick={(e) => {
                if (handRef.current.moved && e.detail) { handRef.current.moved = false; return; } // it was pulled, not pressed
                take(id, e.currentTarget, { down: false, goal: away && handRef.current.goal === "hang" ? "home" : "hang", keyboard: e.detail === 0 });
              }}
            >
              {/* The thread that it hangs on. */}
              <svg aria-hidden viewBox="0 0 12 18" className="pointer-events-none absolute top-0 -left-[11px] h-[18px] w-3 overflow-visible text-[color-mix(in_oklab,var(--foreground)_32%,transparent)] transition-colors duration-300 group-hover/claim:text-(--thread) group-data-[lit=true]/claim:text-(--thread)" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M1 15.200C6 15.8 5 9 11.5 9" /></svg>
              {number}
            </button>
          </span>
        );
      })}
    </span>
  );
}

/* ---------- the tag ---------- */

const WIDE = 272, SMALL = 18; // px, open and closed
const EYE = 11; // from the top of the tag to the hole that the thread goes through
const REST = 30; // how much thread it hangs on
const HOME = 30; // let go nearer than this, and it goes back
const EDGE = 12; // how far you can take it out at the sides
const PULL = 1500; // gravity, in px a second a second

type TagProps = Omit<React.ComponentProps<"div">, "children"> & {
  /** What is on the tag, if you want something else than the title, the site and the quote. */
  children?: (source: Source) => React.ReactNode;
  classNames?: ClassNames<"thread" | "content" | "site" | "title" | "quote">;
};

/** The source, once it is pulled out. Put it once, anywhere inside `SourceThreads`. */
function SourceThreadsTag({ children, className, classNames, ...props }: TagProps) {
  const { held, sources } = useSourceThreads();
  const source = held && sources.get(held.id);
  return held && source ? <Tag key={held.key} held={held} source={source} className={className} classNames={classNames} rest={props}>{children ? children(source) : null}</Tag> : null;
}

type InnerProps = { held: Held; source: Source & { number: string }; className?: string; classNames?: TagProps["classNames"]; rest: Omit<TagProps, "children" | "classNames" | "className">; children: React.ReactNode };

function Tag({ held, source, className, classNames, rest: { ref, onPointerDown, onPointerMove, onPointerUp, onPointerCancel, ...rest }, children }: InnerProps) {
  const { setHeld, handRef } = useSourceThreads();
  const calm = useReducedMotion();
  const frame = React.useRef<HTMLDivElement>(null), card = React.useRef<HTMLDivElement>(null), inside = React.useRef<HTMLDivElement>(null), rope = React.useRef<SVGPathElement>(null), small = React.useRef<HTMLSpanElement>(null);
  React.useImperativeHandle(ref, () => card.current!, []);
  /** The hole of the tag, seen from where the thread leaves the sentence, in px. */
  const now = React.useRef({ x: 0, y: 0, vx: 0, vy: 0, turn: 0, spin: 0, open: 0, thread: 0, spot: 0, started: false, focused: false, whole: false });

  const close = React.useCallback((focus: boolean) => { const h = handRef.current; h.down = false; h.goal = "home"; if (focus) held.button.focus({ preventScroll: true }); }, [handRef, held]);
  React.useEffect(() => {
    // In a dialog, the first Escape puts the tag back, and the next one closes the dialog.
    const key = (e: KeyboardEvent) => { if (e.key !== "Escape" || handRef.current.goal === "home") return; e.preventDefault(); e.stopPropagation(); close(!!card.current?.contains(document.activeElement)); };
    const press = (e: PointerEvent) => { if (!card.current?.contains(e.target as Node) && !held.button.contains(e.target as Node)) close(false); };
    // Before anything else hears them: a press on the next tag, or a dialog that closes on Escape.
    window.addEventListener("keydown", key, true);
    window.addEventListener("pointerdown", press, true);
    const { claim } = held;
    return () => { window.removeEventListener("keydown", key, true); window.removeEventListener("pointerdown", press, true); claim.style.removeProperty("--out"); };
  }, [close, held, handRef]);

  const draw = (dt: number) => {
    const n = now.current, h = handRef.current, holds = h.down && h.key === held.key, el = card.current, own = frame.current;
    if (!el || !own || !inside.current || !rope.current || !small.current) return;
    if (!held.button.isConnected) { setHeld(null); return; }
    const outer = own.getBoundingClientRect(), zoom = outer.width / own.offsetWidth || 1, at = held.button.getBoundingClientRect();
    // Where the thread leaves the sentence, and where the small tag has its place.
    const ax = (at.left - outer.left) / zoom - 10, ay = (at.bottom - outer.top) / zoom - 2.8, hx = 10 + at.width / zoom / 2, hy = 2.8 - at.height / zoom / 2;
    if (!n.started) { n.started = true; n.x = hx; n.y = hy; }
    const room = own.offsetWidth, wide = Math.min(WIDE, room), tall = inside.current.offsetHeight, step = Math.max(dt, 0.001);
    const most = clamp(Array.from(held.claim.getClientRects()).reduce((sum, r) => sum + r.width, 0) / zoom - 24, 40, 190);
    const wasX = n.vx;
    if (holds) {
      // In the hand. The thread is only as long as the sentence.
      const tx = (h.x + h.dx - outer.left) / zoom - ax, ty = (h.y + h.dy - outer.top) / zoom - ay, far = Math.hypot(tx, ty) || 1, reach = far > most ? most + 16 * (1 - Math.exp((most - far) / 50)) : far;
      const x = (tx / far) * reach, y = (ty / far) * reach;
      n.vx = mix(n.vx, (x - n.x) / step, 0.35); n.vy = mix(n.vy, (y - n.y) / step, 0.35); n.x = x; n.y = y;
      // Pulled out of the sentence it opens with the distance. Picked up once it is open, it stays whole, so the place you hold stays under your hand.
      const from = Math.hypot(x - hx, y - hy);
      n.thread = Math.max(reach, 14); h.goal = from < HOME ? "home" : "hang";
      if (calm) n.open = 1; else if (n.whole) n.open += clamp(mix(0.84, 1, smooth(from / HOME)) - n.open, -5 * dt, 5 * dt); else n.open = Math.max(n.open - dt * 5, Math.min(1, from / 62));
    } else if (h.goal === "home") {
      const k = calm ? 1 : 1 - Math.exp(-13 * dt);
      n.x += (hx - n.x) * k; n.y += (hy - n.y) * k; n.vx = n.vy = 0; n.thread += (14 - n.thread) * k;
      n.open += (0 - n.open) * (calm ? 1 : 1 - Math.exp(-15 * dt));
      if (Math.hypot(n.x - hx, n.y - hy) < 0.6 && n.open < 0.012) { setHeld(null); return; }
    } else {
      // It hangs: gravity pulls, and the thread holds. Thread that is too long is drawn in again.
      const k = calm ? 1 : 1 - Math.exp(-7 * dt), long = clamp(n.thread, REST, 74);
      n.thread += (long - n.thread) * k; if (n.thread < REST) n.thread = Math.min(REST, n.thread + 260 * dt);
      n.open += (1 - n.open) * (calm ? 1 : 1 - Math.exp(-10 * dt));
      if (calm) { n.x = 0; n.y = n.thread; } else for (let i = 0; i < 4; i++) {
        const s = dt / 4, drag = Math.exp(-5.2 * s);
        n.vy += PULL * s; n.vx *= drag; n.vy *= drag; n.x += n.vx * s; n.y += n.vy * s;
        const far = Math.hypot(n.x, n.y);
        if (far > n.thread) {
          const ux = n.x / far, uy = n.y / far, away = n.vx * ux + n.vy * uy;
          n.x = ux * n.thread; n.y = uy * n.thread;
          if (away > 0) { n.vx -= away * ux; n.vy -= away * uy; } // the thread doesn't give
        }
      }
    }
    // The tag swings a little on its hole when that moves, but not while you hold it further down.
    if (calm) n.turn = 0; else if (holds && n.whole) { n.turn *= Math.exp(-16 * dt); n.spin = 0; } else {
      const push = clamp((n.vx - wasX) / step, -4000, 4000);
      n.spin += (-60 * n.turn - 9 * n.spin - push * 0.006) * dt; n.turn = clamp(n.turn + n.spin * dt, -0.14, 0.14);
    }
    const o = smooth(n.open), w = mix(Math.max(SMALL, at.width / zoom), wide, o), t = mix(SMALL, tall, o), eye = mix(SMALL / 2, EYE, o);
    const px = ax + n.x, py = ay + n.y;
    // Open, the hole is in the middle of the top edge, or nearer to one end if there is no room for that. The tag grows out from the hole.
    const want = clamp(px - clamp(px - wide / 2, 0, room - wide), 16, wide - 16);
    if (holds && n.whole) n.spot = clamp(px - clamp(px - n.spot, -EDGE, room - wide + EDGE), 16, wide - 16);
    else n.spot = n.whole && !calm ? n.spot + (want - n.spot) * (1 - Math.exp(-9 * dt)) : want;
    const spot = n.spot, hole = mix(w / 2, (spot * w) / wide, o);
    Object.assign(el.style, { width: `${w}px`, height: `${t}px`, borderRadius: `${mix(5, 14, o)}px`, transformOrigin: `${hole}px ${eye}px`, transform: `translate(${(px - hole).toFixed(2)}px, ${(py - eye).toFixed(2)}px) rotate(${(n.turn * o).toFixed(4)}rad)` });
    el.style.setProperty("--o", o.toFixed(3)); el.style.setProperty("--ink", clamp(o * 2.6 - 0.3, 0, 1).toFixed(3)); el.style.setProperty("--hole", `${hole}px`);
    inside.current.style.width = `${wide}px`; inside.current.style.transform = `scale(${(w / wide).toFixed(4)})`;
    const far = Math.hypot(n.x, n.y), slack = Math.sqrt(Math.max(0, n.thread ** 2 - far ** 2)) * 0.42;
    rope.current.setAttribute("d", `M${ax.toFixed(1)} ${ay.toFixed(1)}Q${(ax + n.x / 2).toFixed(1)} ${(ay + n.y / 2 + slack).toFixed(1)} ${px.toFixed(1)} ${py.toFixed(1)}`);
    held.claim.style.setProperty("--out", `${Math.max(0, n.thread - 14).toFixed(1)}px`);
    if (h.goal === "hang" && h.keyboard && !n.focused) { n.focused = true; el.focus({ preventScroll: true }); }
  };
  const live = React.useRef(draw);
  React.useLayoutEffect(() => { live.current = draw; });
  React.useLayoutEffect(() => { live.current(0); }, []);
  useAnimationFrame((_, delta) => live.current(Math.min(0.034, delta / 1000)));

  const letGo = () => { handRef.current.down = false; };
  return (
    <div ref={frame} className="pointer-events-none absolute inset-0 z-20">
      <div
        {...rest} ref={card} tabIndex={-1} role="group" aria-label={source.title} data-slot="source-threads-tag"
        className={cn("pointer-events-auto absolute top-0 left-0 cursor-grab touch-none select-none overflow-hidden border border-[color-mix(in_oklab,var(--border)_calc(var(--ink,0)*100%),transparent)] bg-[color-mix(in_oklab,var(--thread),var(--card)_calc(var(--ink,0)*100%))] text-card-foreground shadow-[0_10px_30px_-12px_rgb(0_0_0/calc(var(--o,0)*0.35))] outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 active:cursor-grabbing", className)}
        onPointerDown={(e) => {
          onPointerDown?.(e);
          if (e.defaultPrevented || (e.pointerType === "mouse" && e.button) || (e.target as Element).closest("a, button")) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          const n = now.current; n.whole = true;
          const own = frame.current!, outer = own.getBoundingClientRect(), zoom = outer.width / own.offsetWidth || 1, at = held.button.getBoundingClientRect();
          Object.assign(handRef.current, { key: held.key, x: e.clientX, y: e.clientY, dx: at.left - 10 * zoom + n.x * zoom - e.clientX, dy: at.bottom - 2.8 * zoom + n.y * zoom - e.clientY, down: true, moved: false });
        }}
        onPointerMove={(e) => { onPointerMove?.(e); const h = handRef.current; if (h.down) Object.assign(h, { x: e.clientX, y: e.clientY }); }}
        onPointerUp={(e) => { onPointerUp?.(e); letGo(); }} onPointerCancel={(e) => { onPointerCancel?.(e); letGo(); }}
      >
        <span aria-hidden className="absolute top-[7px] left-(--hole) -ml-1 size-2 rounded-full bg-foreground/15 opacity-(--ink) inset-shadow-[0_1px_1.5px_rgb(0_0_0/0.35)]" />
        <span ref={small} aria-hidden className="absolute inset-0 grid place-items-center text-[11px] leading-none font-semibold text-(--thread-ink) tabular-nums" style={{ opacity: "calc(1 - var(--ink, 0) * 3)" }}>{source.number}</span>
        <div ref={inside} data-slot="source-threads-tag-content" className={cn("absolute top-0 left-0 grid origin-top-left grid-cols-[minmax(0,1fr)] gap-1 p-4 [overflow-wrap:anywhere] pt-5 text-left opacity-(--ink)", classNames?.content)}>
          {children ?? (
            <>
              {source.site && <span data-slot="source-threads-tag-site" className={cn("truncate text-[13px] leading-5 text-muted-foreground", classNames?.site)}>{source.site}</span>}
              {source.href
                ? <a href={source.href} target="_blank" rel="noreferrer" data-slot="source-threads-tag-title" className={cn("rounded-sm text-[15px] leading-5 font-semibold underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50", classNames?.title)}>{source.title}</a>
                : <span data-slot="source-threads-tag-title" className={cn("text-[15px] leading-5 font-semibold", classNames?.title)}>{source.title}</span>}
              {source.quote && <span data-slot="source-threads-tag-quote" className={cn("mt-1 text-[14px] leading-5 text-muted-foreground", classNames?.quote)}>{source.quote}</span>}
            </>
          )}
        </div>
      </div>
      <svg aria-hidden className="absolute inset-0 size-full overflow-visible" fill="none"><path ref={rope} data-slot="source-threads-tag-thread" strokeWidth="1.5" strokeLinecap="round" className={cn("stroke-(--thread)", classNames?.thread)} /></svg>
    </div>
  );
}

/* ---------- the list ---------- */

type ListProps = Omit<React.ComponentProps<"ol">, "children"> & { classNames?: ClassNames<"item" | "number" | "title" | "site"> };

/** All sources, in order. Point at one to see which sentences are sewn to it. */
function SourceThreadsList({ className, classNames, ...props }: ListProps) {
  const { sources, point, words } = useSourceThreads();
  return (
    <ol data-slot="source-threads-list" aria-label={words.list} className={cn("mt-4 grid gap-0.5 text-[14px] leading-5", className)} {...props}>
      {[...sources.values()].map(({ id, title, site, href, number }) => {
        const line = (
          <>
            <span aria-hidden data-slot="source-threads-list-number" className={cn("grid h-[18px] min-w-[18px] shrink-0 place-items-center rounded-[5px] bg-[color-mix(in_oklab,var(--card),var(--foreground)_9%)] px-1 text-[11px] leading-none font-semibold text-muted-foreground tabular-nums transition-colors duration-300 group-hover/source:bg-(--thread) group-hover/source:text-(--thread-ink)", classNames?.number)}>{number}</span>
            <span data-slot="source-threads-list-title" className={cn("min-w-0 truncate font-medium", classNames?.title)}>{title}</span>
            {site && <span data-slot="source-threads-list-site" className={cn("ml-auto shrink-0 pl-2 text-muted-foreground", classNames?.site)}>{site}</span>}
          </>
        );
        const look = cn("group/source -mx-2 flex min-h-9 items-center gap-2.5 rounded-lg px-2 outline-none", href && "focus-visible:ring-[3px] focus-visible:ring-ring/50", classNames?.item);
        const on = { onPointerEnter: () => point(id), onPointerLeave: () => point(null), onFocus: () => point(id), onBlur: () => point(null) };
        return <li key={id} className="min-w-0">{href ? <a href={href} target="_blank" rel="noreferrer" data-slot="source-threads-list-item" className={look} {...on}>{line}</a> : <span data-slot="source-threads-list-item" className={look} {...on}>{line}</span>}</li>;
      })}
    </ol>
  );
}

const SourceThreads = Object.assign(SourceThreadsRoot, { Claim: SourceThreadsClaim, Tag: SourceThreadsTag, List: SourceThreadsList });

export { SourceThreads, SourceThreadsClaim, SourceThreadsTag, SourceThreadsList, type Source, type SourceThreadsLabels };

"use client";

import * as React from "react";
import { animate, motion, useMotionValue, useReducedMotion, useTransform, type MotionValue } from "motion/react";

import { cn } from "@/lib/utils";

/** A card on its way round the pile: out to one side, then back in, below the others or on top of them. */
type Trip = { side: 1 | -1; to: "bottom" | "top"; back: boolean };

type TestimonialPileContextValue = {
  /** How far through the pile we are. It keeps counting, the cards go round. */
  top: number;
  trips: Record<number, Trip>;
  spread: boolean;
  flick: (by: 1 | -1, side?: 1 | -1) => void;
  setSpread: (spread: boolean, top?: number) => void;
  endTrip: (card: number, back: boolean) => void;
  countRef: React.RefObject<number>;
  /** The row, once the cards are spread out: slide it, or ask which card is at the front. */
  rowRef: React.RefObject<{ slide: (by: 1 | -1) => void; front: () => number }>;
};
const TestimonialPileContext = React.createContext<TestimonialPileContextValue | null>(null);

function useTestimonialPile() {
  const context = React.useContext(TestimonialPileContext);
  if (!context) throw new Error("TestimonialPile parts must be placed inside <TestimonialPile>.");
  return context;
}

const EASE = [0.35, 0, 0.1, 1] as [number, number, number, number];
const GLIDE = { duration: 0.6, ease: EASE };
const GAP = 16, EDGE = 20, SHOWN = 4; // SHOWN: cards you can see in the pile
const wrap = (n: number, count: number) => ((n % count) + count) % count;

type TestimonialPileProps = React.ComponentProps<"div"> & {
  /** True when the cards are spread out. Set it together with `onSpreadChange` to control it yourself. */
  spread?: boolean;
  defaultSpread?: boolean;
  onSpreadChange?: (spread: boolean) => void;
};

/** A loose pile of quotes. Flick the top one away and it goes to the bottom, or spread them all out in a row. */
function TestimonialPileRoot({ spread, defaultSpread = false, onSpreadChange, className, ...props }: TestimonialPileProps) {
  const [own, setOwn] = React.useState(defaultSpread);
  const [top, setTop] = React.useState(0);
  const [trips, setTrips] = React.useState<Record<number, Trip>>({});
  const countRef = React.useRef(1);
  const rowRef = React.useRef<TestimonialPileContextValue["rowRef"]["current"]>({ slide: () => {}, front: () => 0 });
  const shown = spread ?? own;
  const context = React.useMemo<TestimonialPileContextValue>(() => ({
    top, trips, spread: shown, countRef, rowRef,
    flick: (by, side = 1) => {
      if (countRef.current < 2) return;
      const card = wrap(by > 0 ? top : top - 1, countRef.current);
      setTrips((all) => ({ ...all, [card]: { side, to: by > 0 ? "bottom" : "top", back: false } }));
      setTop(top + by);
    },
    endTrip: (card, back) => setTrips((all) => {
      const { [card]: trip, ...rest } = all;
      if (!trip) return all;
      return back ? { ...rest, [card]: { ...trip, back: true } } : rest;
    }),
    setSpread: (next, card) => {
      setTrips({});
      if (!next) setTop(card ?? top + rowRef.current.front()); // gathers under the card you were looking at
      setOwn(next); onSpreadChange?.(next);
    },
  }), [top, trips, shown, onSpreadChange]);
  return (
    <TestimonialPileContext.Provider value={context}>
      <div data-slot="testimonial-pile" data-spread={shown} className={cn("w-full", className)} {...props} />
    </TestimonialPileContext.Provider>
  );
}

/** The cards. Set the height of all of them with `className`. Only those in view are drawn, so hundreds are fine. */
function TestimonialPileCards({ className, children, onKeyDown, ...props }: React.ComponentProps<"div">) {
  const { top, trips, spread, flick, setSpread, countRef, rowRef } = useTestimonialPile();
  const calm = useReducedMotion();
  const cards = React.Children.toArray(children);
  const n = cards.length;
  const stage = React.useRef<HTMLDivElement>(null);
  const [size, setSize] = React.useState({ stage: 0, card: 0 });
  const pan = useMotionValue(0);
  const [from, setFrom] = React.useState(0); // first card in view while spread out
  const [moving, setMoving] = React.useState(false); // between the pile and the row
  const drag = React.useRef<{ x: number; pan: number; last: number; time: number; v: number } | null>(null);
  const slid = React.useRef(false);
  React.useLayoutEffect(() => { countRef.current = Math.max(1, n); }, [countRef, n]);

  const step = size.card + GAP;
  const total = n * step - GAP;
  const start = Math.max(EDGE, (size.stage - total) / 2); // a short row sits in the middle
  const min = Math.min(0, size.stage - EDGE * 2 - total);
  const inView = Math.ceil(size.stage / Math.max(1, step)) + 2;

  React.useLayoutEffect(() => {
    const el = stage.current!;
    const measure = () => setSize({ stage: el.offsetWidth, card: Math.min(300, el.offsetWidth - 56) });
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const [was, setWas] = React.useState(spread);
  if (was !== spread) { setWas(spread); setMoving(true); if (spread) setFrom(0); }
  React.useEffect(() => {
    if (!moving) return;
    if (!spread) { if (calm) pan.jump(0); else animate(pan, 0, GLIDE); }
    const t = setTimeout(() => setMoving(false), calm ? 30 : 950);
    return () => clearTimeout(t);
  }, [moving, spread, pan, calm]);
  React.useEffect(() => {
    if (!spread) return;
    if (pan.get() < min) pan.set(min);
    return pan.on("change", (at) => setFrom(Math.max(0, Math.floor(-at / step) - 1)));
  }, [spread, pan, step, min]);

  /** Slides to the nearest card, or to the end of the row. */
  const slideTo = (to: number) => {
    const at = Math.max(min, Math.min(0, Math.round(to / step) * step));
    if (calm) pan.jump(at); else animate(pan, at, GLIDE);
  };
  React.useEffect(() => {
    rowRef.current = {
      slide: (by) => slideTo((Math.round(pan.get() / step) - by) * step),
      front: () => Math.max(0, Math.min(n - 1, Math.round(-pan.get() / step))),
    };
  });

  // A sideways scroll slides the row. The listener can't be passive, or the browser would also go back a page.
  React.useEffect(() => {
    const el = stage.current!;
    const wheel = (e: WheelEvent) => {
      if (!spread || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault(); pan.stop(); pan.set(Math.max(min, Math.min(0, pan.get() - e.deltaX)));
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [spread, min, pan]);

  const release = () => {
    const held = drag.current;
    drag.current = null;
    if (!held || !slid.current) return;
    slideTo(pan.get() + held.v * 220);
  };
  return (
    <div
      ref={stage} data-slot="testimonial-pile-cards" role="group" aria-roledescription="carousel" aria-label="Testimonials" tabIndex={0}
      className={cn("relative h-52 touch-pan-y select-none rounded-3xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50", spread && "cursor-grab active:cursor-grabbing", className)}
      onKeyDown={(e) => {
        onKeyDown?.(e);
        const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
        if (!by || e.defaultPrevented) return;
        e.preventDefault();
        if (spread) rowRef.current.slide(by); else flick(by, by);
      }}
      onPointerDown={(e) => {
        slid.current = false;
        if (!spread || (e.pointerType === "mouse" && e.button)) return;
        pan.stop();
        drag.current = { x: e.clientX, pan: pan.get(), last: e.clientX, time: e.timeStamp, v: 0 };
      }}
      onPointerMove={(e) => {
        const held = drag.current;
        if (!held) return;
        const by = e.clientX - held.x;
        if (!slid.current) { if (Math.abs(by) < 5) return; slid.current = true; e.currentTarget.setPointerCapture(e.pointerId); }
        held.v = held.v * 0.6 + ((e.clientX - held.last) / Math.max(1, e.timeStamp - held.time)) * 0.4;
        held.last = e.clientX; held.time = e.timeStamp;
        const to = held.pan + by;
        pan.set(to > 0 ? to * 0.25 : to < min ? min + (to - min) * 0.25 : to); // resists at both ends
      }}
      onPointerUp={release} onPointerCancel={release}
      {...props}
    >
      {/* Cards fade out at both sides. The layer is taller than the pile, so a card can be lifted without being cut off. */}
      <div className="pointer-events-none absolute inset-x-0 -inset-y-20 overflow-clip mask-[linear-gradient(to_right,transparent,#000_20px,#000_calc(100%-20px),transparent)]">
      {cards.map((card, i) => {
        const depth = wrap(i - top, n);
        const inRow = depth >= from && depth < from + inView;
        if (!(spread ? inRow || (moving && depth < SHOWN) : depth < SHOWN || trips[i] || (moving && size.card > 0 && Math.abs(depth - n / 2) >= n / 2 - inView))) return null;
        return (
          <Frame
            key={i} card={i} depth={depth} n={n} trip={trips[i]} pan={pan} spread={spread} width={size.card} moving={moving}
            slot={start + depth * step - (size.stage - size.card) / 2}
            onPick={() => { if (!slid.current) setSpread(false, top + depth); }}
          >
            {card}
          </Frame>
        );
      })}
      </div>
    </div>
  );
}

/** A loose pile, but the same one every time: each card keeps its own small tilt. */
const tilt = (card: number) => [-2.2, 1.6, -0.8, 2.6, -1.7, 0.9, -2.8, 2][card % 8];
const nudge = (card: number) => [0, 5, -6, 3, -3, 7, -4, 2][card % 8];

/** How far a card leans while you drag it. */
const swing = (x: number) => Math.max(-6, Math.min(6, x * 0.03));

const LookContext = React.createContext<MotionValue<number> | null>(null);

function Frame({ card, depth, n, trip, pan, spread, slot, width, moving, onPick, children }: {
  card: number; depth: number; n: number; trip?: Trip; pan: MotionValue<number>; spread: boolean; slot: number; width: number; moving: boolean;
  onPick: () => void; children: React.ReactNode;
}) {
  const { flick, endTrip } = useTestimonialPile();
  const calm = useReducedMotion();
  const level = Math.min(depth, SHOWN - 1);
  const home = spread ? { x: slot, y: 0, turn: 0, scale: 1 }
    : { x: depth === 0 ? 0 : nudge(card), y: level * 7, turn: depth === 0 ? tilt(card) * 0.3 : tilt(card), scale: 1 - level * 0.025 };
  const out = trip && !trip.back ? { x: trip.side * (width * 1.04), y: 6, turn: trip.side * 5, scale: 1 } : null;
  const to = out ?? home;

  // A card that joins the row or the pile starts from below the pile.
  const [first] = React.useState(() => (spread && !moving ? home : { x: nudge(card), y: (SHOWN - 1) * 7, turn: tilt(card), scale: 1 - (SHOWN - 1) * 0.025 }));
  const begin = depth < SHOWN && !trip && !spread ? home : first;
  const x = useMotionValue(begin.x), y = useMotionValue(begin.y), turn = useMotionValue(begin.turn), scale = useMotionValue(begin.scale);
  const held = useMotionValue(0);
  const left = useTransform(() => x.get() + pan.get());
  const lean = useTransform(() => turn.get() + (held.get() ? swing(x.get()) : 0));
  const look = useMotionValue(0);
  const grab = React.useRef<{ x: number; y: number; fx: number; fy: number; lx: number; time: number; v: number; moved: boolean } | null>(null);

  const go = React.useCallback((target: typeof home, options: object, done?: () => void) => {
    if (calm) { x.jump(target.x); y.jump(target.y); turn.jump(target.turn); scale.jump(target.scale); done?.(); return () => {}; }
    const runs = [animate(x, target.x, { ...options, onComplete: done }), animate(y, target.y, options), animate(turn, target.turn, options), animate(scale, target.scale, options)];
    return () => runs.forEach((run) => run.stop());
  }, [calm, scale, turn, x, y]);

  const phase = trip ? (trip.back ? "back" : "out") : "home";
  React.useEffect(() => {
    if (grab.current?.moved) return;
    const left = Math.abs(to.x - x.get()) / Math.max(1, width);
    if (phase === "out") return go(to, { duration: 0.16 + 0.2 * Math.min(1, left), ease: [0.3, 0.2, 0.5, 1] }, () => endTrip(card, true));
    if (phase === "back") return go(to, { duration: 0.42, ease: EASE }, () => endTrip(card, false));
    return go(to, GLIDE);
    // The target is made of these.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, to.x, to.y, to.turn, to.scale, go]);

  const isTop = !spread && depth === 0 && !trip;
  const over = trip && (trip.to === "bottom") !== trip.back; // still, or already, on top of the others
  const release = (e: React.PointerEvent) => {
    const g = grab.current;
    if (!g) return;
    grab.current = null;
    animate(look, 0, GLIDE);
    if (!g.moved) { if (e.type === "pointerup") flick(1, 1); return; }
    const far = x.get();
    turn.jump(turn.get() + swing(far)); held.set(0);
    if (n > 1 && e.type === "pointerup" && (Math.abs(far) > 80 || Math.abs(g.v) > 0.45)) flick(1, (Math.abs(g.v) > 0.45 ? g.v : far) > 0 ? 1 : -1);
    else go(home, { duration: 0.45, ease: EASE });
  };
  return (
    <LookContext.Provider value={look}>
      <motion.div
        data-slot="testimonial-pile-frame" aria-hidden={!spread && depth !== 0} inert={!spread && depth !== 0}
        className={cn("pointer-events-auto absolute top-20 bottom-26 left-1/2 w-[min(300px,calc(100%-56px))]", isTop && "cursor-grab active:cursor-grabbing")}
        style={{ x: left, y, rotate: lean, scale, marginLeft: "calc(min(300px, 100% - 56px) / -2)", zIndex: over ? n + 1 + (trip.to === "bottom" ? 1 : 0) : trip ? 0 : n - depth }}
        onClick={spread ? onPick : undefined}
        onPointerDown={isTop ? (e) => {
          if (e.pointerType === "mouse" && e.button) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          for (const value of [x, y, turn]) value.stop();
          grab.current = { x: e.clientX, y: e.clientY, fx: x.get(), fy: y.get(), lx: e.clientX, time: e.timeStamp, v: 0, moved: false };
        } : undefined}
        onPointerMove={(e) => {
          const g = grab.current;
          if (!g) return;
          const dx = e.clientX - g.x, dy = e.clientY - g.y;
          if (!g.moved && Math.hypot(dx, dy) < 5) return;
          g.moved = true; held.set(1);
          g.v = g.v * 0.6 + ((e.clientX - g.lx) / Math.max(1, e.timeStamp - g.time)) * 0.4;
          g.lx = e.clientX; g.time = e.timeStamp;
          x.set(g.fx + dx); y.set(g.fy + 64 * Math.tanh((dy * 0.7) / 64)); // up and down it only gives a little
          look.set(Math.max(-1, Math.min(1, dx / 70)));
        }}
        onPointerUp={release} onPointerCancel={release}
      >
        {children}
      </motion.div>
    </LookContext.Provider>
  );
}

/** One testimonial. */
function TestimonialPileCard({ className, ...props }: React.ComponentProps<"figure">) {
  return <figure data-slot="testimonial-pile-card" className={cn("flex h-full flex-col justify-between gap-4 rounded-3xl border bg-card p-6 text-card-foreground", className)} {...props} />;
}

function TestimonialPileQuote({ className, ...props }: React.ComponentProps<"blockquote">) {
  return <blockquote data-slot="testimonial-pile-quote" className={cn("text-[17px] leading-snug text-pretty", className)} {...props} />;
}

type TestimonialPileAuthorProps = React.ComponentProps<"figcaption"> & {
  /** A picture. Without one there is a small face, that looks where the card is going. */
  avatar?: React.ReactNode;
  /** Colour of the face. */
  color?: string;
};

function TestimonialPileAuthor({ avatar, color, className, children, ...props }: TestimonialPileAuthorProps) {
  return (
    <figcaption data-slot="testimonial-pile-author" className={cn("flex items-center gap-2.5 text-[15px] leading-tight text-muted-foreground", className)} {...props}>
      {avatar ?? <Look color={color} />}
      <span className="min-w-0">{children}</span>
    </figcaption>
  );
}

function Look({ color = "var(--visitor)" }: { color?: string }) {
  const still = useMotionValue(0);
  const look = React.useContext(LookContext) ?? still;
  const x = useTransform(look, (at) => at * 5);
  return (
    <svg viewBox="0 0 36 36" className="size-9 shrink-0" aria-hidden>
      <circle cx="18" cy="18" r="18" fill={color} />
      <motion.g style={{ x }} fill="none" stroke="#fff" strokeLinecap="round">
        <path d="M13 14.5v2.5M23 14.5v2.5" strokeWidth="3.2" />
        <path d="M14.5 23.5q3.5 2.6 7 0" strokeWidth="2" />
      </motion.g>
    </svg>
  );
}

/** A row for the buttons. */
function TestimonialPileControls({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="testimonial-pile-controls" className={cn("mt-3 flex items-center justify-center gap-2", className)} {...props} />;
}

const button = "grid h-11 min-w-11 cursor-pointer place-items-center rounded-full border bg-card text-[15px] font-medium text-card-foreground outline-none transition-opacity focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-40";
const Arrow = ({ flip }: { flip?: boolean }) => (
  <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden className={flip ? "rotate-180" : undefined}>
    <path d="M3 8h10M9 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

function TestimonialPilePrevious({ className, children = <Arrow flip />, ...props }: React.ComponentProps<"button">) {
  const { flick, spread, rowRef } = useTestimonialPile();
  return <button type="button" aria-label="Previous" data-slot="testimonial-pile-previous" onClick={() => (spread ? rowRef.current.slide(-1) : flick(-1, -1))} className={cn(button, className)} {...props}>{children}</button>;
}

function TestimonialPileNext({ className, children = <Arrow />, ...props }: React.ComponentProps<"button">) {
  const { flick, spread, rowRef } = useTestimonialPile();
  return <button type="button" aria-label="Next" data-slot="testimonial-pile-next" onClick={() => (spread ? rowRef.current.slide(1) : flick(1, 1))} className={cn(button, className)} {...props}>{children}</button>;
}

/** Spreads the cards out, and gathers them again. */
function TestimonialPileSpread({ labels = ["Spread out", "Gather"], className, ...props }: Omit<React.ComponentProps<"button">, "children"> & { labels?: [string, string] }) {
  const { spread, setSpread } = useTestimonialPile();
  return (
    <button type="button" data-slot="testimonial-pile-spread" onClick={() => setSpread(!spread)} className={cn(button, "px-5", className)} {...props}>
      {/* Both labels are there, so the button keeps its width. */}
      {labels.map((label, i) => <span key={label} aria-hidden={spread !== (i === 1)} className={cn("transition-opacity duration-300 [grid-area:1/1]", spread !== (i === 1) && "opacity-0")}>{label}</span>)}
    </button>
  );
}

const TestimonialPile = Object.assign(TestimonialPileRoot, {
  Cards: TestimonialPileCards,
  Card: TestimonialPileCard,
  Quote: TestimonialPileQuote,
  Author: TestimonialPileAuthor,
  Controls: TestimonialPileControls,
  Previous: TestimonialPilePrevious,
  Next: TestimonialPileNext,
  Spread: TestimonialPileSpread,
});

export {
  TestimonialPile, TestimonialPileCards, TestimonialPileCard, TestimonialPileQuote, TestimonialPileAuthor, TestimonialPileControls,
  TestimonialPilePrevious, TestimonialPileNext, TestimonialPileSpread,
};

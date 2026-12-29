"use client";

import * as React from "react";
import { animate, motion, useMotionValue, useReducedMotion, useSpring, useTransform, type MotionValue } from "motion/react";

import { cn } from "@/lib/utils";
import { withLabels, type ClassNames } from "@/registry/default/lib/twiddlekit";

type TestimonialPileLabels = {
  /** The pile, for screen readers: its name, and what kind of thing it is. */
  name: string;
  carousel: string;
  /** The buttons with an arrow, for screen readers. */
  previous: string;
  next: string;
  /** The button that spreads the cards out, and gathers them again. */
  spread: string;
  gather: string;
};
const LABELS: TestimonialPileLabels = { name: "Testimonials", carousel: "carousel", previous: "Previous", next: "Next", spread: "Spread out", gather: "Gather" };

/** A card on its way round the pile: out to one side, then back in, below the others or on top of them. */
type Trip = { side: 1 | -1; to: "bottom" | "top"; back: boolean };

type TestimonialPileContextValue = {
  /** How far through the pile we are. It keeps counting, the cards go round. */
  top: number;
  trips: Record<number, Trip>;
  spread: boolean;
  /** Set while the pile is pulled open by hand: to the left (-1) or to the right (1). */
  pulled: -1 | 1 | null;
  flick: (by: 1 | -1, side?: 1 | -1) => void;
  setSpread: (spread: boolean, top?: number) => void;
  /** Takes hold of the pile, and lets go of it: open, or closed again. */
  pull: (way: -1 | 1) => void;
  letGo: (open: boolean) => void;
  endTrip: (card: number, back: boolean) => void;
  countRef: React.RefObject<number>;
  /** The row, once the cards are spread out: slide it, or ask which card is at the front. */
  rowRef: React.RefObject<{ slide: (by: 1 | -1) => void; front: () => number }>;
  words: TestimonialPileLabels;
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
  labels?: Partial<TestimonialPileLabels>;
};

/** A loose pile of quotes. Pull it open by hand and it becomes a row, where every face turns to the card you point at. */
function TestimonialPileRoot({ spread, defaultSpread = false, onSpreadChange, labels, className, ...props }: TestimonialPileProps) {
  const [own, setOwn] = React.useState(defaultSpread);
  const [top, setTop] = React.useState(0);
  const [trips, setTrips] = React.useState<Record<number, Trip>>({});
  const [pulled, setPulled] = React.useState<-1 | 1 | null>(null);
  const countRef = React.useRef(1);
  const rowRef = React.useRef<TestimonialPileContextValue["rowRef"]["current"]>({ slide: () => {}, front: () => 0 });
  const shown = spread ?? own;
  const context = React.useMemo<TestimonialPileContextValue>(() => ({
    top, trips, spread: shown, pulled, countRef, rowRef, words: withLabels(LABELS, labels),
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
    // Pulled to the right, the card in your hand makes room for the one before it.
    pull: (way) => { setTrips({}); setPulled(way); if (way > 0) setTop(top - 1); },
    letGo: (open) => {
      setPulled(null);
      if (open) { setOwn(true); onSpreadChange?.(true); }
      else if (pulled === 1) setTop(top + 1);
    },
  }), [top, trips, shown, pulled, onSpreadChange, labels]);
  return (
    <TestimonialPileContext.Provider value={context}>
      <div data-slot="testimonial-pile" data-spread={shown} className={cn("w-full", className)} {...props} />
    </TestimonialPileContext.Provider>
  );
}

/** The cards. Set the height of all of them with `className`. Only those in view are drawn, so hundreds are fine. */
function TestimonialPileCards({
  ref, className, classNames, children, onKeyDown, onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onPointerLeave, ...props
}: React.ComponentProps<"div"> & { classNames?: ClassNames<"view" | "frame"> }) {
  const { top, trips, spread, pulled, flick, setSpread, pull, letGo, countRef, rowRef, words } = useTestimonialPile();
  const calm = useReducedMotion();
  const cards = React.Children.toArray(children);
  const n = cards.length;
  const stage = React.useRef<HTMLDivElement>(null);
  React.useImperativeHandle(ref, () => stage.current!, []);
  const [size, setSize] = React.useState({ stage: 0, card: 0 });
  const pan = useMotionValue(0);
  const [from, setFrom] = React.useState(0); // first card in view while spread out
  const [moving, setMoving] = React.useState(false); // between the pile and the row
  const drag = React.useRef<{ x: number; pan: number; last: number; time: number; v: number; way: -1 | 1 } | null>(null);
  const slid = React.useRef(false);
  const hand = useMotionValue(0); // how far the pile is pulled, in px
  const [lead, setLead] = React.useState(0); // the card that was in the hand: 0 is the first of the row
  // Who is speaking: every face turns to that card. It glides from one to the next.
  const speaker = useSpring(0, { stiffness: 120, damping: 24 }), interest = useSpring(0, { stiffness: 120, damping: 24 });
  const listen = (to: number | null) => {
    if (to !== null) { if (interest.get() < 0.05) speaker.jump(to); else speaker.set(to); }
    interest.set(to === null ? 0 : 1);
  };
  React.useLayoutEffect(() => { countRef.current = Math.max(1, n); }, [countRef, n]);

  const step = size.card + GAP;
  const total = n * step - GAP;
  const start = Math.max(EDGE, (size.stage - total) / 2); // a short row sits in the middle
  const min = Math.min(0, size.stage - EDGE * 2 - total);
  const inView = Math.ceil(size.stage / Math.max(1, step)) + 2;
  // Pulled to the right, the second card of the row ends at the right edge, so the hand and the card go the same way.
  const right = Math.min(0, Math.max(min, size.stage - EDGE - size.card - start - step));

  React.useLayoutEffect(() => {
    const el = stage.current!;
    const measure = () => setSize({ stage: el.offsetWidth, card: Math.min(300, el.offsetWidth - 56) });
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const [was, setWas] = React.useState(spread);
  if (was !== spread) { setWas(spread); setMoving(true); if (spread) setFrom(0); else setLead(0); }
  React.useEffect(() => {
    if (!moving) return;
    if (!spread) { interest.set(0); if (calm) pan.jump(0); else animate(pan, 0, GLIDE); }
    const t = setTimeout(() => setMoving(false), calm ? 30 : 950);
    return () => clearTimeout(t);
  }, [moving, spread, pan, calm, interest]);
  React.useEffect(() => {
    if (!spread) return;
    if (pan.get() < min) pan.set(min);
    return pan.on("change", (at) => setFrom(Math.max(0, Math.floor(-at / step) - 1)));
  }, [spread, pan, step, min]);

  /** Slides to the nearest card, or to the end of the row. */
  const slideTo = (to: number) => {
    const at = Math.max(min, Math.min(0, Math.round(to / step) * step));
    if (calm) pan.jump(at); else animate(pan, at, GLIDE);
    if (interest.get() > 0.5) listen(Math.round(-at / step));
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

  const release = (e: React.PointerEvent) => {
    const held = drag.current;
    drag.current = null;
    if (!held || !slid.current) return;
    if (e.timeStamp - held.time > 90) held.v = 0; // it stood still before letting go
    if (!pulled) { slideTo(pan.get() + held.v * 220); return; }
    const open = e.type === "pointerup" && (hand.get() * held.way > OPEN * 0.4 || held.v * held.way > 0.45);
    if (!open) setLead(0);
    letGo(open);
    const to = open && held.way > 0 ? right : 0;
    if (calm) pan.jump(to); else animate(pan, to, GLIDE);
    animate(hand, 0, GLIDE);
    if (open) { listen(held.way > 0 ? 1 : 0); if (e.pointerType !== "touch") interest.set(0); }
  };
  return (
    <div
      ref={stage} data-slot="testimonial-pile-cards" role="group" aria-roledescription={words.carousel} aria-label={words.name} tabIndex={0}
      className={cn("relative h-52 touch-pan-y select-none rounded-3xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50", spread && "cursor-grab active:cursor-grabbing", className)}
      onKeyDown={(e) => {
        onKeyDown?.(e);
        const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
        if (!by || e.defaultPrevented) return;
        e.preventDefault();
        if (spread) rowRef.current.slide(by); else flick(by, by);
      }}
      onPointerDown={(e) => {
        onPointerDown?.(e);
        slid.current = false;
        if ((e.pointerType === "mouse" && e.button) || (!spread && (n < 2 || moving || !(e.target as Element).closest("[data-slot=testimonial-pile-frame]")))) return;
        pan.stop();
        drag.current = { x: e.clientX, pan: pan.get(), last: e.clientX, time: e.timeStamp, v: 0, way: 1 };
      }}
      onPointerMove={(e) => {
        onPointerMove?.(e);
        const held = drag.current;
        if (!held) return;
        const by = e.clientX - held.x;
        if (!slid.current) {
          if (Math.abs(by) < 5) return;
          slid.current = true; e.currentTarget.setPointerCapture(e.pointerId);
          if (!spread) { held.way = by < 0 ? -1 : 1; held.x += held.way * 5; hand.jump(0); setLead(held.way > 0 ? 1 : 0); setFrom(0); pull(held.way); }
        }
        held.v = held.v * 0.6 + ((e.clientX - held.last) / Math.max(1, e.timeStamp - held.time)) * 0.4;
        held.last = e.clientX; held.time = e.timeStamp;
        if (!spread) {
          const far = Math.max(0, (e.clientX - held.x) * held.way);
          hand.set(far * held.way);
          if (held.way > 0) pan.set(right * opening(far));
          return;
        }
        const to = held.pan + by;
        pan.set(to > 0 ? to * 0.25 : to < min ? min + (to - min) * 0.25 : to); // resists at both ends
      }}
      onPointerUp={(e) => { onPointerUp?.(e); release(e); }} onPointerCancel={(e) => { onPointerCancel?.(e); release(e); }}
      onPointerLeave={(e) => { onPointerLeave?.(e); if (spread && e.pointerType === "mouse") listen(null); }}
      {...props}
    >
      {/* Cards fade out at both sides. The layer is taller than the pile, so a card can be lifted without being cut off. */}
      <div data-slot="testimonial-pile-view" className={cn("pointer-events-none absolute inset-x-0 -inset-y-20 overflow-clip mask-[linear-gradient(to_right,transparent,#000_20px,#000_calc(100%-20px),transparent)]", classNames?.view)}>
      {cards.map((card, i) => {
        const depth = wrap(i - top, n);
        const inRow = depth >= from && depth < from + inView;
        if (!(spread || pulled ? inRow || ((moving || pulled) && depth < SHOWN + 1) : depth < SHOWN || trips[i] || (moving && size.card > 0 && Math.abs(depth - n / 2) >= n / 2 - inView))) return null;
        return (
          <Frame
            key={i} className={classNames?.frame} card={i} depth={depth} n={n} trip={trips[i]} pan={pan} spread={spread} width={size.card} moving={moving}
            slot={start + depth * step - (size.stage - size.card) / 2} lead={lead} hand={hand} speaker={speaker} interest={interest}
            onPick={(e) => { if (!slid.current && !(e.target as Element).closest("a, button")) { if (spread) setSpread(false, top + depth); else if (n > 1) setSpread(true); } }}
            onPoint={() => { if (spread && !drag.current) listen(depth); }}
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

const OPEN = 190; // px to pull until the pile is a row
/** How open the pile is when it is pulled this far: slowly at first, then with the hand. */
const opening = (far: number) => { const t = Math.min(1, far / OPEN); return t * t * (1.8 - 0.8 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

const LookContext = React.createContext<MotionValue<number> | null>(null);

function Frame({ className, card, depth, n, trip, pan, spread, slot, width, moving, lead, hand, speaker, interest, onPick, onPoint, children }: {
  className?: string; card: number; depth: number; n: number; trip?: Trip; pan: MotionValue<number>; spread: boolean; slot: number; width: number; moving: boolean;
  lead: number; hand: MotionValue<number>; speaker: MotionValue<number>; interest: MotionValue<number>;
  onPick: (e: React.MouseEvent) => void; onPoint: () => void; children: React.ReactNode;
}) {
  const { endTrip, pulled } = useTestimonialPile();
  const calm = useReducedMotion();
  const under = pulled ? wrap(depth - lead, n) : depth; // how deep it lies in the pile
  const level = Math.min(under, SHOWN - 1);
  const piled = { x: under === 0 ? 0 : nudge(card), y: level * 7, turn: under === 0 ? tilt(card) * 0.3 : tilt(card), scale: 1 - level * 0.025 };
  const home = spread ? { x: slot, y: 0, turn: 0, scale: 1 } : piled;
  const out = trip && !trip.back ? { x: trip.side * (width * 1.04), y: 6, turn: trip.side * 5, scale: 1 } : null;
  const to = out ?? home;

  // A card that joins the row or the pile starts from below the pile.
  const [first] = React.useState(() => (spread && !moving ? home : { x: nudge(card), y: (SHOWN - 1) * 7, turn: tilt(card), scale: 1 - (SHOWN - 1) * 0.025 }));
  const begin = under < SHOWN && !trip && !spread ? home : first;
  const x = useMotionValue(begin.x), y = useMotionValue(begin.y), turn = useMotionValue(begin.turn), scale = useMotionValue(begin.scale);
  const left = useTransform(() => x.get() + pan.get());
  // Faces look where the hand goes, and later at who is speaking.
  const look = useTransform(() => Math.tanh(hand.get() / 70) * (1 - interest.get()) + interest.get() * Math.tanh((speaker.get() - depth) * 1.3));

  const go = React.useCallback((target: typeof home, options: object, done?: () => void) => {
    if (calm) { x.jump(target.x); y.jump(target.y); turn.jump(target.turn); scale.jump(target.scale); done?.(); return () => {}; }
    const runs = [animate(x, target.x, { ...options, onComplete: done }), animate(y, target.y, options), animate(turn, target.turn, options), animate(scale, target.scale, options)];
    return () => runs.forEach((run) => run.stop());
  }, [calm, scale, turn, x, y]);

  const phase = pulled ? "pulled" : trip ? (trip.back ? "back" : "out") : "home";
  React.useEffect(() => {
    if (phase === "pulled") {
      // Between its place in the pile and its place in the row, as far as the hand says. The card in the hand goes with it.
      const follow = () => {
        const by = hand.get(), open = opening(Math.abs(by));
        const goal = slot + (lead ? pan.get() : 0), most = Math.max(64, Math.abs(goal));
        x.set(under === 0 ? most * Math.tanh(by / most) - (lead ? pan.get() : 0) : mix(piled.x, slot, open));
        y.set(mix(piled.y, 0, open)); turn.set(mix(piled.turn, 0, open)); scale.set(mix(piled.scale, 1, open));
      };
      follow();
      return hand.on("change", follow);
    }
    const left = Math.abs(to.x - x.get()) / Math.max(1, width);
    if (phase === "out") return go(to, { duration: 0.16 + 0.2 * Math.min(1, left), ease: [0.3, 0.2, 0.5, 1] }, () => endTrip(card, true));
    if (phase === "back") return go(to, { duration: 0.42, ease: EASE }, () => endTrip(card, false));
    return go(to, GLIDE);
    // The targets are made of these.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, to.x, to.y, to.turn, to.scale, slot, go]);

  const isTop = !spread && under === 0 && !trip;
  const over = trip && (trip.to === "bottom") !== trip.back; // still, or already, on top of the others
  return (
    <LookContext.Provider value={look}>
      <motion.div
        data-slot="testimonial-pile-frame" aria-hidden={!spread && under !== 0} inert={!spread && under !== 0}
        className={cn("pointer-events-auto absolute top-20 bottom-26 left-1/2 w-[min(300px,calc(100%-56px))]", isTop && n > 1 && "cursor-grab active:cursor-grabbing", className)}
        style={{ x: left, y, rotate: turn, scale, marginLeft: "calc(min(300px, 100% - 56px) / -2)", zIndex: over ? n + 1 + (trip.to === "bottom" ? 1 : 0) : trip ? 0 : n - (spread ? Math.abs(depth - lead) : under) }}
        onClick={onPick} onPointerEnter={(e) => { if (e.pointerType === "mouse") onPoint(); }}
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
  /** A picture. Without one there is a small face, that looks at whoever is speaking. */
  avatar?: React.ReactNode;
  /** Colour of the face. */
  color?: string;
  classNames?: ClassNames<"face" | "text">;
};

function TestimonialPileAuthor({ avatar, color, className, classNames, children, ...props }: TestimonialPileAuthorProps) {
  return (
    <figcaption data-slot="testimonial-pile-author" className={cn("flex items-center gap-2.5 text-[15px] leading-tight text-muted-foreground", className)} {...props}>
      {avatar ?? <Look color={color} className={classNames?.face} />}
      <span data-slot="testimonial-pile-author-text" className={cn("min-w-0", classNames?.text)}>{children}</span>
    </figcaption>
  );
}

function Look({ color = "var(--visitor)", className }: { color?: string; className?: string }) {
  const still = useMotionValue(0);
  const look = React.useContext(LookContext) ?? still;
  // The eyes go further than the mouth, so it looks like the head turns.
  const eyes = useTransform(look, (at) => at * 6.5), mouth = useTransform(look, (at) => at * 4.5);
  return (
    <svg data-slot="testimonial-pile-author-face" viewBox="0 0 36 36" className={cn("size-9 shrink-0", className)} aria-hidden>
      <circle cx="18" cy="18" r="18" fill={color} />
      <g fill="none" stroke="#fff" strokeLinecap="round">
        <motion.path style={{ x: eyes }} d="M13 14.5v2.5M23 14.5v2.5" strokeWidth="3.2" />
        <motion.path style={{ x: mouth }} d="M14.5 23.5q3.5 2.6 7 0" strokeWidth="2" />
      </g>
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

function TestimonialPilePrevious(props: React.ComponentProps<"button">) {
  const { words } = useTestimonialPile();
  return <Go by={-1} aria-label={words.previous} data-slot="testimonial-pile-previous" {...props} />;
}

function TestimonialPileNext(props: React.ComponentProps<"button">) {
  const { words } = useTestimonialPile();
  return <Go by={1} aria-label={words.next} data-slot="testimonial-pile-next" {...props} />;
}

/** One card on or back. The children take the place of the arrow. */
function Go({ by, className, children, onClick, ...props }: React.ComponentProps<"button"> & { by: 1 | -1 }) {
  const { flick, spread, rowRef } = useTestimonialPile();
  return (
    <button
      type="button" className={cn(button, className)}
      onClick={(e) => { onClick?.(e); if (e.defaultPrevented) return; if (spread) rowRef.current.slide(by); else flick(by, by); }}
      {...props}
    >
      {children ?? <Arrow flip={by < 0} />}
    </button>
  );
}

/** Spreads the cards out, and gathers them again. */
function TestimonialPileSpread({ className, onClick, ...props }: Omit<React.ComponentProps<"button">, "children">) {
  const { spread, setSpread, words } = useTestimonialPile();
  return (
    <button type="button" data-slot="testimonial-pile-spread" onClick={(e) => { onClick?.(e); if (!e.defaultPrevented) setSpread(!spread); }} className={cn(button, "px-5", className)} {...props}>
      {/* Both labels are there, so the button keeps its width. */}
      {[words.spread, words.gather].map((label, i) => <span key={i} aria-hidden={spread !== (i === 1)} className={cn("transition-opacity duration-300 [grid-area:1/1]", spread !== (i === 1) && "opacity-0")}>{label}</span>)}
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
  TestimonialPilePrevious, TestimonialPileNext, TestimonialPileSpread, type TestimonialPileLabels,
};

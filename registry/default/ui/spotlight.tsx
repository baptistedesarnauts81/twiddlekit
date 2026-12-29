"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { animate, motion, useMotionValue, useReducedMotion } from "motion/react";

import { cn } from "@/lib/utils";
import { withLabels, write, type ClassNames, type Label } from "@/registry/default/lib/twiddlekit";

type SpotlightStep = {
  /** What to light up: a CSS selector, such as `"#search"`, or a ref. Leave it out to talk about the page as a whole. */
  target?: string | React.RefObject<Element | null>;
  title: React.ReactNode;
  text?: React.ReactNode;
};

type SpotlightLabels = {
  skip: string;
  back: string;
  next: string;
  /** In place of `next` at the last step. */
  done: string;
  /** Where you are. `count` is the total as a plain number, for plurals. */
  count: Label<{ step: string; total: string; count: number }>;
  /** What is on the Escape key. */
  escape: string;
};
const LABELS: SpotlightLabels = { skip: "Skip", back: "Back", next: "Next", done: "Done", count: "{step} of {total}", escape: "Esc" };

type SpotlightContextValue = {
  steps: SpotlightStep[];
  at: number;
  open: boolean;
  next: () => void;
  back: () => void;
  close: () => void;
  light: React.RefObject<HTMLCanvasElement | null>;
  tip: React.RefObject<HTMLDivElement | null>;
  titleId: string;
  words: SpotlightLabels;
};
const SpotlightContext = React.createContext<SpotlightContextValue | null>(null);

function useSpotlight() {
  const context = React.useContext(SpotlightContext);
  if (!context) throw new Error("Spotlight parts must be placed inside <Spotlight>.");
  return context;
}

const EASE = [0.45, 0, 0.15, 1] as [number, number, number, number];
const noChanges = () => () => {};
const EDGE = 12; // room between the tip and the edge of the screen

type SpotlightProps = {
  steps: SpotlightStep[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called when someone reaches the end, but not when they skip. */
  onFinish?: () => void;
  labels?: Partial<SpotlightLabels>;
  children?: React.ReactNode;
};

/**
 * A tour of the page. The room goes dark around the first thing, a pool of light glides from one to the next with a tip beside it,
 * and at the end the light opens up until the whole page is lit again.
 */
function SpotlightRoot({ steps, open, onOpenChange, onFinish, labels, children }: SpotlightProps) {
  const [shown, setShown] = React.useState(false); // stays true while the lights come back on
  const [at, setAt] = React.useState(0);
  const light = React.useRef<HTMLCanvasElement>(null);
  const tip = React.useRef<HTMLDivElement>(null);
  const titleId = React.useId();
  const [wasOpen, setWasOpen] = React.useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) { setAt(0); setShown(true); }
  }
  const mounted = React.useSyncExternalStore(noChanges, () => true, () => false); // there is no page to put it on while rendering on a server
  const hide = React.useCallback(() => setShown(false), []);
  if (!shown || !mounted || !steps.length) return null;

  const step = Math.min(at, steps.length - 1);
  const close = () => onOpenChange(false);
  const context: SpotlightContextValue = {
    steps, at: step, open, light, tip, titleId, close, words: withLabels(LABELS, labels),
    next: () => { if (step < steps.length - 1) setAt(step + 1); else { onFinish?.(); close(); } },
    back: () => setAt(Math.max(0, step - 1)),
  };
  return createPortal(
    <SpotlightContext.Provider value={context}><Room onLit={hide}>{children}</Room></SpotlightContext.Provider>,
    document.body,
  );
}

/** Middle, half the width and half the height of the part that is fully lit. */
type Pool = { x: number; y: number; rx: number; ry: number };
type Place = { x: number; y: number };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

function targetOf(step: SpotlightStep) {
  return (typeof step.target === "string" ? document.querySelector(step.target) : step.target?.current) ?? null;
}
/** The pool of light that falls on a target. */
function poolOn(target: Element | null): Pool {
  if (!target) return { x: innerWidth / 2, y: innerHeight * 0.4, rx: 0, ry: 0 };
  const box = target.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height / 2, rx: box.width / 2 + 10, ry: box.height / 2 + 10 };
}
/** Under the target if it fits, or else above it, or else at the bottom of the screen. */
function placeFor(target: Element | null, tip: HTMLElement): Place {
  const w = tip.offsetWidth, h = tip.offsetHeight, W = document.documentElement.clientWidth, H = innerHeight;
  if (!target) return { x: (W - w) / 2, y: Math.max(EDGE, H * 0.4 - h / 2) };
  const box = target.getBoundingClientRect(), gap = 24;
  const x = Math.max(EDGE, Math.min(W - w - EDGE, box.left + box.width / 2 - w / 2));
  const below = box.bottom + gap, above = box.top - gap - h;
  return { x, y: below + h + EDGE <= H ? Math.max(EDGE, below) : above >= EDGE ? above : H - h - EDGE };
}

const SOFT = 40; // width of the edge between light and dark
const LAYERS = 14;
const COARSE = 3; // the light is blurry anyway, so a ninth of the pixels is plenty and keeps phones cool

/** Fills the canvas with dark and takes a soft pool of light out of it. */
function shine(canvas: HTMLCanvasElement, pool: Pool, focus: number) {
  const g = canvas.getContext("2d");
  if (!g) return;
  const W = Math.ceil(innerWidth / COARSE), H = Math.ceil(innerHeight / COARSE);
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  const look = getComputedStyle(canvas), all = Math.hypot(innerWidth, innerHeight);
  // With the lights on, the pool is a circle bigger than the screen.
  const rx = mix(all, pool.rx, focus), ry = mix(all, pool.ry, focus), soft = mix(SOFT * 6, SOFT, focus);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = "copy"; g.fillStyle = look.color; g.fillRect(0, 0, W, H);
  g.setTransform(1 / COARSE, 0, 0, 1 / COARSE, pool.x / COARSE, pool.y / COARSE);
  const shape = (more: number) => {
    const w = rx + more, h = ry + more, r = Math.min(w, h, mix(all * 2, 44 + more, focus));
    g.beginPath(); g.roundRect(-w, -h, w * 2, h * 2, r); g.fill();
  };
  // From the outside in, each layer lets a little more light through.
  g.globalCompositeOperation = "destination-out"; g.fillStyle = "#000";
  let left = 1;
  for (let i = 1; i <= LAYERS; i++) {
    const s = i / LAYERS, dark = 1 - s * s * (3 - 2 * s);
    g.globalAlpha = 1 - dark / left; left = dark || 1;
    shape(soft * (1 - s));
  }
  g.globalAlpha = 1;
  // On a dark page the missing dark hardly shows, so there the lamp adds some light of its own.
  const beam = look.getPropertyValue("--beam").trim();
  if (beam && beam !== "transparent") {
    g.globalCompositeOperation = "source-over"; g.fillStyle = beam; g.globalAlpha = focus;
    for (let i = 0; i < 5; i++) shape(soft * (0.5 - i * 0.12));
    g.globalAlpha = 1;
  }
}

/** Moves the light and the tip. It reads where things are on every frame, so both stay right while the page scrolls or resizes. */
function Room({ onLit, children }: { onLit: () => void; children: React.ReactNode }) {
  const { steps, at, open, light, tip, next, back, close } = useSpotlight();
  const calm = useReducedMotion();
  const travel = useMotionValue(1); // from the last target, 0, to this one, 1
  const follow = useMotionValue(1); // the same for the tip, which trails a little
  const focus = useMotionValue(0); // 0 lights the whole page, 1 only the target
  const now = React.useRef<{ pool: Pool; place: Place } | null>(null);
  const from = React.useRef<{ pool: Pool; place: Place } | null>(null);
  const target = React.useRef<Element | null>(null);

  React.useLayoutEffect(() => {
    target.current = targetOf(steps[at]);
    const box = target.current?.getBoundingClientRect();
    if (box && (box.top < 60 || box.bottom > innerHeight - 60)) target.current!.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
    from.current = now.current;
    if (!from.current || calm) { travel.jump(1); follow.jump(1); return; }
    travel.jump(0); follow.jump(0);
    const runs = [animate(travel, 1, { duration: 0.9, ease: EASE }), animate(follow, 1, { duration: 0.95, delay: 0.06, ease: EASE })];
    return () => runs.forEach((run) => run.stop());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new list with the same steps must not start the trip again
  }, [at, calm]);

  React.useEffect(() => {
    const run = animate(focus, open ? 1 : 0, { duration: calm ? 0 : open ? 1 : 0.8, ease: open ? [0.2, 0, 0.1, 1] : [0.6, 0, 0.6, 1], onComplete: () => { if (!open) onLit(); } });
    return () => run.stop();
  }, [open, calm, focus, onLit]);

  React.useLayoutEffect(() => {
    let frame = 0;
    const draw = () => {
      frame = requestAnimationFrame(draw);
      if (target.current && !target.current.isConnected) target.current = null;
      const goal = poolOn(target.current), start = from.current?.pool ?? goal, t = travel.get(), f = focus.get();
      const dx = goal.x - start.x, dy = goal.y - start.y, far = Math.hypot(dx, dy), swing = Math.sin(Math.PI * t);
      const pool: Pool = {
        // A slight arc, and a pool that draws out in the direction it moves, as when a lamp is tilted.
        x: mix(start.x, goal.x, t) - (far ? dy / far : 0) * swing * far * 0.06, y: mix(start.y, goal.y, t) + (far ? dx / far : 0) * swing * far * 0.06,
        rx: mix(start.rx, goal.rx, t) + swing * Math.min(70, Math.abs(dx) * 0.12), ry: mix(start.ry, goal.ry, t) + swing * Math.min(70, Math.abs(dy) * 0.12),
      };
      const place = tip.current ? placeFor(target.current, tip.current) : { x: 0, y: 0 }, was = from.current?.place ?? place, p = follow.get();
      now.current = { pool, place: { x: mix(was.x, place.x, p), y: mix(was.y, place.y, p) } };
      if (light.current) shine(light.current, pool, f);
      if (tip.current) tip.current.style.transform = `translate(${now.current.place.x.toFixed(1)}px, ${now.current.place.y.toFixed(1)}px)`;
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [travel, follow, focus, light, tip]);

  // The tour has the keyboard while it runs, and gives it back afterwards.
  const keys = React.useRef({ next, back, close });
  React.useEffect(() => { keys.current = { next, back, close }; });
  React.useEffect(() => {
    if (!open) return;
    const last = document.activeElement as HTMLElement | null;
    const card = tip.current;
    card?.querySelector<HTMLElement>("[data-slot=spotlight-next]")?.focus({ preventScroll: true });
    // The keys on the card go down with the real ones.
    const release = () => card?.removeAttribute("data-down");
    release();
    const press = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return; // those belong to the browser, such as Alt and left to go back a page
      const name = ({ Escape: "skip", ArrowRight: "next", ArrowLeft: "back" } as const)[e.key];
      if (name) {
        card?.setAttribute("data-down", name);
        // A key that is held down goes one step, not to the end of the tour.
        if (!e.repeat) keys.current[name === "skip" ? "close" : name]();
      }
      else if (e.key === "Tab" && tip.current) {
        const stops = [...tip.current.querySelectorAll<HTMLElement>("button, a[href], input")].filter((stop) => !stop.closest("[inert]"));
        if (!stops.length) { e.preventDefault(); return; }
        const i = stops.indexOf(document.activeElement as HTMLElement);
        e.preventDefault();
        stops[(i + (e.shiftKey ? -1 : 1) + stops.length) % stops.length].focus();
        return;
      } else return;
      e.preventDefault();
    };
    document.addEventListener("keydown", press); document.addEventListener("keyup", release); window.addEventListener("blur", release);
    return () => { document.removeEventListener("keydown", press); document.removeEventListener("keyup", release); window.removeEventListener("blur", release); last?.focus?.({ preventScroll: true }); };
  }, [open, tip]);

  return children;
}

/** The dark, with a soft pool of light in it. The text colour sets how dark: `className="text-black/80"`. */
function SpotlightLight({ ref, className, ...props }: Omit<React.ComponentProps<"canvas">, "children">) {
  const { light } = useSpotlight();
  React.useImperativeHandle(ref, () => light.current!, [light]);
  return (
    <canvas
      ref={light} aria-hidden data-slot="spotlight-light"
      className={cn("fixed inset-0 z-50 size-full text-black/60 [--beam:transparent] dark:text-black/70 dark:[--beam:rgb(255_255_255/.02)]", className)}
      {...props}
    />
  );
}

/** The card that travels with the light. It is as wide as its buttons need, and never changes size on the way. */
function SpotlightTip({ className, classNames, children, ...props }: React.ComponentProps<"div"> & { classNames?: ClassNames<"frame"> }) {
  const { tip, open, titleId } = useSpotlight();
  return (
    <div
      ref={tip} data-slot="spotlight-tip-frame" role="dialog" aria-modal="true" aria-labelledby={titleId} inert={!open}
      className={cn("group/tip fixed left-0 top-0 z-50 w-max min-w-[min(300px,calc(100vw-24px))] max-w-[min(440px,calc(100vw-24px))]", classNames?.frame)}
    >
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: open ? 1 : 0 }} transition={{ duration: open ? 0.5 : 0.25, delay: open ? 0.45 : 0 }}>
        <div data-slot="spotlight-tip" className={cn("rounded-2xl border bg-card p-4 text-card-foreground shadow-lg", className)} {...props}>{children}</div>
      </motion.div>
    </div>
  );
}

/** The title and text of each step. As high as the longest one, so the card keeps its size on the way. */
function SpotlightText({ className, classNames, ...props }: Omit<React.ComponentProps<"div">, "children"> & { classNames?: ClassNames<"step" | "title" | "body"> }) {
  const { steps, at, titleId } = useSpotlight();
  const calm = useReducedMotion();
  return (
    <div data-slot="spotlight-text" aria-live="polite" className={cn("grid w-0 min-w-full overflow-hidden", className)} {...props}>
      {steps.map((step, i) => (
        <motion.div
          key={i} data-slot="spotlight-text-step" aria-hidden={i !== at} className={cn("col-start-1 row-start-1", classNames?.step)} initial={false}
          animate={{ opacity: i === at ? 1 : 0, x: i === at || calm ? 0 : i < at ? -18 : 18 }}
          transition={{ duration: i === at ? 0.5 : 0.25, delay: i === at ? 0.25 : 0, ease: EASE }}
        >
          <p id={i === at ? titleId : undefined} data-slot="spotlight-text-title" className={cn("text-[17px] font-semibold leading-snug", classNames?.title)}>{step.title}</p>
          {step.text && <p data-slot="spotlight-text-body" className={cn("mt-1 text-[15px] leading-normal text-muted-foreground", classNames?.body)}>{step.text}</p>}
        </motion.div>
      ))}
    </div>
  );
}

/** A row for the count and the buttons. */
function SpotlightFooter({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="spotlight-footer" className={cn("mt-4 flex flex-wrap items-center justify-end gap-1", className)} {...props} />;
}

/** Where you are, such as "2 of 4". */
function SpotlightCount({ className, ...props }: Omit<React.ComponentProps<"span">, "children">) {
  const { steps, at, words } = useSpotlight();
  const text = (step: number) => write(words.count, { step: `${step}`, total: `${steps.length}`, count: steps.length });
  return <span data-slot="spotlight-count" className={cn("mr-auto whitespace-nowrap text-sm tabular-nums text-muted-foreground", className)} {...props}><Widest of={text(steps.length)}>{text(at + 1)}</Widest></span>;
}

/** Keeps the room that its widest text needs, so nothing next to it moves when the text changes. */
function Widest({ of, children }: { of: React.ReactNode; children: React.ReactNode }) {
  return (
    <span className="grid">
      <span className="col-start-1 row-start-1">{children}</span>
      <span aria-hidden className="invisible col-start-1 row-start-1">{of}</span>
    </span>
  );
}

/** The key that does the same as the button it is on. Only shown where there is likely to be a keyboard. */
function Key({ down, className, children }: { down: string; className?: string; children: React.ReactNode }) {
  return (
    <kbd
      aria-hidden data-slot="spotlight-key"
      className={cn(
        "hidden h-5 min-w-5 place-items-center rounded-md border border-current/30 px-1 font-sans text-xs font-medium leading-none shadow-[0_2px_0_color-mix(in_srgb,currentColor_30%,transparent)] transition-[translate,box-shadow] duration-100 ease-out sm:pointer-fine:inline-grid motion-reduce:transition-none",
        "group-active/button:translate-y-0.5 group-active/button:shadow-none", down, className,
      )}
    >
      {children}
    </kbd>
  );
}
const Arrow = ({ back }: { back?: boolean }) => (
  <svg viewBox="0 0 12 12" className={cn("size-3", back && "rotate-180")}><path d="M2 6h8M6.5 2.5L10 6l-3.5 3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
);

type SpotlightButtonProps = React.ComponentProps<"button"> & {
  /** Shows the key that does the same, on screens with a mouse. The key works either way. */
  showKey?: boolean;
  classNames?: ClassNames<"key">;
};

const quiet = "group/button inline-flex h-11 cursor-pointer whitespace-nowrap items-center gap-2 rounded-xl px-3 text-[15px] font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50";

/** Leaves the tour. The Escape key does too. Not there at the last step, where "done" does the same. */
function SpotlightSkip({ className, classNames, children, onClick, showKey = true, ...props }: SpotlightButtonProps) {
  const { steps, at, close, words } = useSpotlight();
  const last = at === steps.length - 1;
  return (
    <button
      type="button" data-slot="spotlight-skip" aria-keyshortcuts="Escape" onClick={(e) => { onClick?.(e); if (!e.defaultPrevented) close(); }} inert={last}
      className={cn(quiet, "transition-[opacity,color] duration-300", last && "opacity-0", className)} {...props}
    >
      {children === undefined ? words.skip : children}
      {showKey && <Key className={classNames?.key} down="group-data-[down=skip]/tip:translate-y-0.5 group-data-[down=skip]/tip:shadow-none">{words.escape}</Key>}
    </button>
  );
}

/** Goes back one step. The left arrow key does too. */
function SpotlightBack({ className, classNames, children, onClick, showKey = true, ...props }: SpotlightButtonProps) {
  const { at, back, words } = useSpotlight();
  return (
    <button
      type="button" data-slot="spotlight-back" aria-keyshortcuts="ArrowLeft" onClick={(e) => { onClick?.(e); if (!e.defaultPrevented) back(); }} inert={at === 0}
      className={cn(quiet, "transition-[opacity,color] duration-300", at === 0 && "opacity-0", className)} {...props}
    >
      {showKey && <Key className={classNames?.key} down="group-data-[down=back]/tip:translate-y-0.5 group-data-[down=back]/tip:shadow-none"><Arrow back /></Key>}
      {children === undefined ? words.back : children}
    </button>
  );
}

/** Goes to the next step, and at the last one ends the tour. The right arrow key does too. */
function SpotlightNext({ className, classNames, children, last, onClick, showKey = true, ...props }: SpotlightButtonProps & { /** In place of the children at the last step. */ last?: React.ReactNode }) {
  const { steps, at, next, words } = useSpotlight();
  const texts = [children === undefined ? words.next : children, last ?? words.done], end = at === steps.length - 1 ? 1 : 0;
  return (
    <button
      type="button" data-slot="spotlight-next" aria-keyshortcuts="ArrowRight" onClick={(e) => { onClick?.(e); if (!e.defaultPrevented) next(); }}
      className={cn("group/button inline-flex h-11 min-w-20 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-primary px-4 text-[15px] font-medium text-primary-foreground outline-none transition-opacity hover:opacity-90 focus-visible:ring-[3px] focus-visible:ring-ring/50", className)}
      {...props}
    >
      <Widest of={texts[1 - end]}>{texts[end]}</Widest>
      {showKey && <Key className={classNames?.key} down="group-data-[down=next]/tip:translate-y-0.5 group-data-[down=next]/tip:shadow-none"><Arrow /></Key>}
    </button>
  );
}

const Spotlight = Object.assign(SpotlightRoot, {
  Light: SpotlightLight,
  Tip: SpotlightTip,
  Text: SpotlightText,
  Footer: SpotlightFooter,
  Count: SpotlightCount,
  Skip: SpotlightSkip,
  Back: SpotlightBack,
  Next: SpotlightNext,
});

export {
  Spotlight, SpotlightLight, SpotlightTip, SpotlightText, SpotlightFooter, SpotlightCount, SpotlightSkip, SpotlightBack, SpotlightNext,
  type SpotlightLabels, type SpotlightStep,
};

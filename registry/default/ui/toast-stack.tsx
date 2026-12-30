"use client";

import * as React from "react";
import { animate, AnimatePresence, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";

import { cn } from "@/lib/utils";
import { withLabels, write, type ClassNames, type Label } from "@/registry/default/lib/twiddlekit";

/* ---------- the notifications ---------- */

type ToastKind = "plain" | "success" | "error" | "loading";
type ToastOptions = {
  /** Reuse an id to change the text of a notification that is already there. */
  id?: string;
  description?: React.ReactNode;
  action?: { label: React.ReactNode; onClick: () => void };
  /** Takes the place of the ring or the tick. Null for none. */
  icon?: React.ReactNode;
  /** Classes for the paper of this one. */
  className?: string;
  /** Milliseconds on top of the pile before it turns over and goes. `Infinity` keeps it. */
  duration?: number;
  onDismiss?: () => void;
};
type Exit = "turn" | "left" | "right";
type Item = ToastOptions & { id: string; kind: ToastKind; title: React.ReactNode; version: number; leaving?: Exit; /** Its turn to leave, when several go at once. */ wait?: number };

const NONE: Item[] = [];
let items = NONE; // the newest is last
let made = 0;
const listeners = new Set<() => void>();
const store = {
  subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
  now: () => items,
  server: () => NONE,
};
function change(next: Item[]) { items = next; listeners.forEach((listener) => listener()); }

function add(kind: ToastKind, title: React.ReactNode, options: ToastOptions = {}) {
  const id = options.id ?? `toast-${made}`;
  const item: Item = { ...options, id, kind, title, version: made++ };
  const known = items.some((one) => one.id === id && !one.leaving);
  change(known ? items.map((one) => (one.id === id ? item : one)) : [...items.filter((one) => one.id !== id), item]);
  return id;
}
/** Takes it off the list, once it has left the screen. */
const remove = (gone: Item) => change(items.filter((one) => one !== gone));
function dismiss(id?: string, exit: Exit = "turn") {
  const going = items.filter((one) => !one.leaving && (id === undefined || one.id === id));
  if (!going.length) return;
  // Only sheets that are on screen need time to leave.
  const seen = listeners.size ? items.filter((one) => !one.leaving).slice(-SPREAD) : [];
  change(items.flatMap((one) => (!going.includes(one) ? one : seen.includes(one) ? { ...one, leaving: exit, wait: id === undefined ? seen.length - 1 - seen.indexOf(one) : 0 } : [])));
  going.forEach((one) => one.onDismiss?.());
}

type ToastPromiseTexts<T> = { loading: React.ReactNode; success: React.ReactNode | ((value: T) => React.ReactNode); error: React.ReactNode | ((reason: unknown) => React.ReactNode) };

/** Shows a notification, from anywhere in your code. Place one `<ToastStack />` on the page to see them. */
const toast = Object.assign((title: React.ReactNode, options?: ToastOptions) => add("plain", title, options), {
  success: (title: React.ReactNode, options?: ToastOptions) => add("success", title, options),
  error: (title: React.ReactNode, options?: ToastOptions) => add("error", title, options),
  /** Stays until you change it, with the same `id`, or dismiss it. */
  loading: (title: React.ReactNode, options?: ToastOptions) => add("loading", title, options),
  /** Follows a promise on one sheet: waiting, then done or failed. */
  promise: <T,>(promise: Promise<T>, texts: ToastPromiseTexts<T>, options?: ToastOptions) => {
    const id = add("loading", texts.loading, options);
    promise.then(
      (value) => add("success", typeof texts.success === "function" ? texts.success(value) : texts.success, { ...options, id }),
      (reason) => add("error", typeof texts.error === "function" ? texts.error(reason) : texts.error, { ...options, id }),
    );
    return promise;
  },
  /** Dismisses one, or all of them. */
  dismiss: (id?: string) => dismiss(id),
});

/* ---------- the pile ---------- */

type ToastStackLabels = {
  /** The pile, for screen readers. */
  name: string;
  /** The button that takes them all away. */
  clear: Label<{ count: number }>;
  /** The cross on each one, for screen readers. */
  close: string;
};
const LABELS: ToastStackLabels = { name: "Notifications", clear: "Clear all {count}", close: "Dismiss" };
const WordsContext = React.createContext(LABELS);

type SheetClassNames = ClassNames<"sheet" | "paper" | "content" | "back">;

const PILE = 3, SPREAD = 5; // sheets you can see, in a pile and spread out
const LEVEL = 9, GAP = 8;
/** A spring that never overshoots. A higher speed means a tighter hold. */
const hold = (speed: number) => ({ type: "spring" as const, stiffness: speed * speed, damping: 2 * speed });

type ToastStackProps = Omit<React.ComponentProps<"div">, "children"> & {
  side?: "top" | "bottom";
  align?: "start" | "center" | "end";
  /** Milliseconds a notification stays on top. Only the top one counts down, so none leaves before it could be read. */
  duration?: number;
  /** What is on each sheet, made of the parts below. Leave it out for the usual layout. */
  children?: React.ReactNode;
  labels?: Partial<ToastStackLabels>;
  /** `paper` is the front of a sheet, `content` the row on it, and `back` its other side, seen when it turns over. `clear` is the button that takes them all away. */
  classNames?: SheetClassNames & ClassNames<"clear">;
};

/** Notifications on sheets of paper. They settle on each other in a loose pile, which spreads out when you point at it. */
function ToastStackRoot({
  ref, side = "bottom", align = "center", duration = 5000, children, labels, className, classNames,
  onPointerEnter, onPointerLeave, onFocus, onBlur, ...props
}: ToastStackProps) {
  const words = withLabels(LABELS, labels);
  const all = React.useSyncExternalStore(store.subscribe, store.now, store.server);
  const live = all.filter((item) => !item.leaving);
  const [heights, setHeights] = React.useState<Record<string, number>>({});
  const [over, setOver] = React.useState(false); // under the pointer
  const [tapped, setTapped] = React.useState(false);
  const [focused, setFocused] = React.useState(false);
  const [hidden, setHidden] = React.useState(false); // another browser tab is open
  const root = React.useRef<HTMLDivElement>(null);
  React.useImperativeHandle(ref, () => root.current!, []);
  const timer = React.useRef<ReturnType<typeof setTimeout>>(undefined);

  const looking = over || tapped || focused;
  const spread = looking && live.length > 1;
  const count = live.length;

  React.useEffect(() => {
    const look = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", look);
    return () => { document.removeEventListener("visibilitychange", look); clearTimeout(timer.current); };
  }, []);
  React.useEffect(() => {
    if (!tapped) return;
    const away = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setTapped(false); };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [tapped]);
  // A sheet can leave with the focus in it, and not every browser sends a blur for that.
  React.useEffect(() => { if (focused && !root.current?.contains(document.activeElement)) setFocused(false); }, [focused, all]);
  // The last sheet can leave from under the pointer without the pointer ever leaving.
  const empty = all.length === 0;
  const [wasEmpty, setWasEmpty] = React.useState(empty);
  if (wasEmpty !== empty) { setWasEmpty(empty); if (empty) { setOver(false); setTapped(false); setFocused(false); setHeights({}); } }

  const measure = React.useCallback((id: string, height: number) => setHeights((now) => (now[id] === height ? now : { ...now, [id]: height })), []);
  const heightOf = (item: Item | undefined) => (item ? heights[item.id] ?? 64 : 64);
  const front = live[count - 1];
  const up = side === "bottom" ? -1 : 1; // the way the pile grows

  let offset = 0;
  const places = new Map<string, { depth: number; y: number; height: number }>();
  for (let depth = 0; depth < count; depth++) {
    const item = live[count - 1 - depth]!;
    places.set(item.id, spread ? { depth, y: up * offset, height: heightOf(item) } : { depth, y: up * Math.min(depth, PILE - 1) * LEVEL, height: heightOf(front) });
    if (depth < SPREAD) offset += heightOf(item) + GAP;
  }
  const visible = all.filter((item) => item.leaving || places.get(item.id)!.depth < SPREAD);
  const top = spread ? offset : heightOf(front) + (PILE - 1) * LEVEL + 10;
  const newest = [...all].reverse().find((item) => item.kind !== "error"), trouble = [...all].reverse().find((item) => item.kind === "error");
  return (
    <div
      ref={root} role="region" data-slot="toast-stack" data-spread={spread} aria-label={words.name}
      className={cn(
        "pointer-events-none fixed z-50 h-0 w-[min(360px,calc(100%-32px))]",
        side === "bottom" ? "bottom-[max(1rem,env(safe-area-inset-bottom))]" : "top-[max(1rem,env(safe-area-inset-top))]",
        align === "center" ? "inset-x-0 mx-auto" : align === "start" ? "left-4" : "right-4",
        className,
      )}
      onPointerEnter={(e) => { onPointerEnter?.(e); if (e.pointerType !== "mouse") return; clearTimeout(timer.current); setOver(true); }}
      onPointerLeave={(e) => { onPointerLeave?.(e); clearTimeout(timer.current); timer.current = setTimeout(() => setOver(false), items.some((item) => item.leaving) ? 600 : 140); }}
      onFocus={(e) => { onFocus?.(e); if (e.target.matches(":focus-visible")) setFocused(true); }}
      onBlur={(e) => { onBlur?.(e); if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false); }}
      {...props}
    >
      <ol>
        {visible.map((item) => (
          <Sheet
            key={item.id} item={item} place={places.get(item.id)} up={up} spread={spread} duration={duration} measure={measure} classNames={classNames}
            running={!looking && !hidden && item === front} onTap={() => { if (count > 1) setTapped(true); }}
          >
            <WordsContext.Provider value={words}>{children ?? <ToastStackLayout />}</WordsContext.Provider>
          </Sheet>
        ))}
      </ol>
      <AnimatePresence>
        {(spread || count > PILE) && (
          <motion.div
            key="more" className={cn("absolute inset-x-0 flex justify-center", side === "bottom" ? "bottom-0" : "top-0")}
            initial={{ opacity: 0, y: up * top }} animate={{ opacity: 1, y: up * top }} exit={{ opacity: 0 }}
            transition={{ ...hold(14), opacity: { duration: 0.25 } }}
          >
            <button
              type="button" data-slot="toast-stack-clear" onClick={() => dismiss()} tabIndex={spread ? 0 : -1}
              className={cn("pointer-events-auto relative grid h-8 cursor-pointer place-items-center rounded-full border bg-card px-3.5 text-[13px] font-medium text-muted-foreground outline-none transition-colors after:absolute after:-inset-1.5 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50", classNames?.clear)}
            >
              <span className={cn("transition-opacity duration-300 [grid-area:1/1]", !spread && "opacity-0")}>{write(words.clear, { count })}</span>
              <span aria-hidden className={cn("transition-opacity duration-300 [grid-area:1/1]", spread && "opacity-0")}>{count}</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
      {/* Always on the page, or screen readers would miss the first one. */}
      <div role="status" className="sr-only">{newest && <>{newest.title} {newest.description}</>}</div>
      <div role="alert" className="sr-only">{trouble && <>{trouble.title} {trouble.description}</>}</div>
    </div>
  );
}

/* ---------- one sheet ---------- */

/** A loose pile, but every sheet keeps its own small tilt. */
const tilt = (n: number) => [-1.1, 0.9, -0.5, 1.3, -0.8, 0.6][n % 6]!;
const nudge = (n: number) => [3, -4, 2, 4, -3, -2][n % 6]!;
const swing = (x: number) => 9 * Math.tanh(x / 260);

/** Hands the focus to a sheet that stays, for people who use the keyboard. */
function focusNext(from: Element) {
  const sheet = from.closest("[data-slot=toast-stack-sheet]");
  ((sheet?.previousElementSibling ?? sheet?.nextElementSibling) as HTMLElement | null | undefined)?.focus({ preventScroll: true });
}

type Point = [number, number];
/** The part of a sheet on one side of a fold. `f` is how far the fold is from the corner, in the direction `u`. */
function part(w: number, h: number, u: Point, f: number, turned: boolean) {
  const past = ([x, y]: Point) => ((x - w) * u[0] + (y - h) * u[1] - f) * (turned ? -1 : 1);
  const corners: Point[] = [[0, 0], [w, 0], [w, h], [0, h]], points: Point[] = [];
  corners.forEach((a, i) => {
    const b = corners[(i + 1) % 4]!, da = past(a), db = past(b);
    if (da >= 0) points.push(a);
    if (da * db < 0) points.push([a[0] + ((b[0] - a[0]) * da) / (da - db), a[1] + ((b[1] - a[1]) * da) / (da - db)]);
  });
  return points.length > 2 ? `polygon(${points.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(",")})` : "polygon(0 0)";
}

/**
 * Turns a sheet over from its bottom right corner. `ear` folds just the corner, in px. `turn` takes the whole sheet, from 0 to 1:
 * the fold runs across it, and what is already turned stands up more and more, until the sheet leaves on its edge.
 */
function turnOver(w: number, h: number, ear: number, turn: number) {
  if ((ear < 0.5 && turn <= 0) || !w) return { face: "none", flap: "polygon(0 0)", move: "none", shade: "none" };
  const angle = ((45 - 34 * Math.min(1, turn * 3)) * Math.PI) / 180;
  const u: Point = [-Math.cos(angle), -Math.sin(angle)];
  const all = -(w * u[0] + h * u[1]);
  const f = Math.max(ear, turn * all), lie = 1 - turn; // how flat the turned part lies
  const [x, y] = u, k = 1 + lie, push = k * (f + w * x + h * y);
  const edge = f * k, degrees = (Math.atan2(x, -y) * 180) / Math.PI;
  return {
    face: part(w, h, u, f, false), flap: part(w, h, u, f, true),
    // Mirrored in the fold, and shorter the more it stands up.
    move: `matrix(${1 - k * x * x},${-k * x * y},${-k * x * y},${1 - k * y * y},${push * x},${push * y})`,
    shade: `linear-gradient(${degrees}deg, rgb(0 0 0 / ${0.02 + 0.08 * Math.min(1, turn * 5)}) ${edge}px, transparent ${edge + 5 + 20 * Math.min(1, turn * 4)}px)`,
  };
}

const ItemContext = React.createContext<Item | null>(null);
function useItem() {
  const item = React.useContext(ItemContext);
  if (!item) throw new Error("ToastStack parts must be placed inside <ToastStack>.");
  return item;
}

function Sheet({ item, place, up, spread, running, duration, measure, onTap, classNames, children }: {
  item: Item; place?: { depth: number; y: number; height: number }; up: number; spread: boolean; running: boolean; duration: number;
  measure: (id: string, height: number) => void; onTap: () => void; classNames?: SheetClassNames; children: React.ReactNode;
}) {
  const calm = useReducedMotion();
  const sheet = React.useRef<HTMLLIElement>(null);
  const inside = React.useRef<HTMLDivElement>(null);
  const grab = React.useRef<{ x: number; from: number; last: number; time: number; v: number; moved: boolean } | null>(null);
  const [held, setHeld] = React.useState(false);
  const [seed] = React.useState(item.version);
  const { leaving, id } = item;

  // Older sheets start in the pile. New ones come in from outside.
  const [begin] = React.useState(() => (place && place.depth > 0 ? { x: nudge(seed), y: place.y, turn: tilt(seed), air: 0, opacity: 0 } : { x: 0, y: up * -130, turn: tilt(seed) * 0.4, air: 1, opacity: calm ? 0 : 1 }));
  const x = useMotionValue(begin.x), y = useMotionValue(calm ? place?.y ?? 0 : begin.y), turn = useMotionValue(begin.turn);
  const height = useMotionValue(place?.height ?? 64), width = useMotionValue(0);
  const air = useMotionValue(calm ? 0 : begin.air); // 1 in the air, 0 once it lies on the pile
  const opacity = useMotionValue(begin.opacity);
  const time = useMotionValue(0), ear = useMotionValue(0), over = useMotionValue(0);

  useIsoLayoutEffect(() => {
    const look = () => { width.set(sheet.current!.offsetWidth); measure(id, inside.current!.offsetHeight); };
    look();
    const watch = new ResizeObserver(look);
    watch.observe(inside.current!);
    return () => watch.disconnect();
  }, [id, measure, width]);

  // Where it should be, in the pile or spread out.
  const depth = place?.depth ?? 0, flat = spread || depth === 0;
  const to = { x: spread || depth === 0 ? 0 : nudge(seed), y: place?.y ?? 0, turn: spread ? 0 : tilt(seed) * (depth === 0 ? 0.4 : 1), height: place?.height ?? 64, opacity: spread || depth < PILE ? 1 : 0 };
  React.useEffect(() => {
    if (leaving || held) return;
    if (calm) { x.jump(to.x); y.jump(to.y); turn.jump(to.turn); height.jump(to.height); animate(opacity, to.opacity, { duration: 0.2 }); return; }
    const spring = hold(spread ? 15 : 12 - Math.min(depth, 3) * 1.3);
    const runs = [animate(x, to.x, spring), animate(y, to.y, spring), animate(turn, to.turn, spring), animate(height, to.height, hold(16)), animate(opacity, to.opacity, { duration: 0.25 })];
    return () => runs.forEach((run) => run.stop());
  }, [leaving, held, calm, spread, depth, to.x, to.y, to.turn, to.height, to.opacity, x, y, turn, height, opacity]);
  React.useEffect(() => {
    if (!air.get()) return;
    const run = animate(air, 0, hold(7));
    return () => run.stop();
  }, [air]);

  // Its time only runs on top of the pile. Towards the end the corner starts to lift.
  const lasts = item.kind === "loading" ? Infinity : item.duration ?? duration;
  React.useEffect(() => { time.set(0); }, [item.version, time]);
  React.useEffect(() => {
    if (leaving) return;
    if (!running || held || !Number.isFinite(lasts)) {
      time.set(Math.min(time.get(), lasts * 0.5)); // after a pause there is always some time left
      const run = animate(ear, 0, { duration: 0.35 });
      return () => run.stop();
    }
    const run = animate(time, lasts, {
      duration: Math.max(0, lasts - time.get()) / 1000, ease: "linear",
      onUpdate: (at) => { if (!calm) ear.set(18 * Math.max(0, (at / lasts - 0.55) / 0.45) ** 1.5); },
      onComplete: () => dismiss(id),
    });
    return () => run.stop();
  }, [running, held, lasts, leaving, calm, id, item.version, time, ear]);

  // On its way out.
  React.useEffect(() => {
    if (!leaving) { over.set(0); return; } // shown again before it was gone, so it lies flat again
    const done = () => remove(item);
    if (calm) { const run = animate(opacity, 0, { duration: 0.15, onComplete: done }); return () => run.stop(); }
    if (leaving === "turn") { const run = animate(over, 1, { duration: 0.7, delay: (item.wait ?? 0) * 0.07, ease: [0.45, 0.05, 0.55, 0.95], onComplete: done }); return () => run.stop(); }
    const way = leaving === "right" ? 1 : -1, far = way * (width.get() + 140), speed = Math.max(900, Math.abs(x.getVelocity()));
    const lasting = Math.min(0.5, Math.abs(far - x.get()) / speed);
    const runs = [animate(x, far, { duration: lasting, ease: [0.2, 0.4, 0.6, 1], onComplete: done }), animate(opacity, 0, { duration: lasting * 0.5, delay: lasting * 0.5 })];
    return () => runs.forEach((run) => run.stop());
  }, [leaving, calm, item, over, opacity, width, x]);

  const left = useTransform(() => x.get() + 15 * air.get() * Math.sin(air.get() * 5) * (seed % 2 ? 1 : -1));
  const lean = useTransform(() => turn.get() + swing(x.get()) * (flat ? 1 : 0) + air.get() * (seed % 2 ? 4 : -4));
  const size = useTransform(air, [0, 1], [1, 1.07]);
  const paper = useTransform(() => turnOver(width.get(), height.get(), ear.get(), over.get()));
  const face = useTransform(paper, (p) => p.face), flap = useTransform(paper, (p) => p.flap), move = useTransform(paper, (p) => p.move), shade = useTransform(paper, (p) => p.shade);
  const ground = useTransform(over, [0, 0.5], [1, 0]);

  const release = (e: React.PointerEvent) => {
    const g = grab.current;
    grab.current = null;
    if (!g) return;
    if (!g.moved) { if (e.type === "pointerup" && e.pointerType !== "mouse") onTap(); return; }
    setHeld(false);
    const v = e.timeStamp - g.time > 80 ? 0 : g.v, far = x.get();
    if (e.type === "pointerup" && (Math.abs(far) > 110 || Math.abs(v) > 0.4)) dismiss(id, (Math.abs(v) > 0.4 ? v : far) > 0 ? "right" : "left");
  };
  return (
    <motion.li
      ref={sheet} data-slot="toast-stack-sheet" data-kind={item.kind} tabIndex={0} inert={!!leaving || !(spread || depth === 0)}
      className={cn("pointer-events-auto absolute inset-x-0 cursor-grab touch-pan-y select-none rounded-2xl outline-none after:absolute after:inset-x-0 after:-z-10 after:h-3 focus-visible:ring-[3px] focus-visible:ring-ring/50 active:cursor-grabbing", up < 0 ? "bottom-0 after:-top-3" : "top-0 after:-bottom-3", classNames?.sheet)}
      style={{ x: left, y, rotate: lean, scale: size, height, opacity, zIndex: leaving ? 1000 : 100 - depth }}
      onKeyDown={(e) => {
        if (e.key !== "Escape" && e.key !== "Delete" && e.key !== "Backspace") return;
        e.preventDefault();
        focusNext(e.currentTarget);
        dismiss(id);
      }}
      onPointerDown={(e) => {
        if ((e.pointerType === "mouse" && e.button) || (e.target as Element).closest("button, a, input, textarea, select")) return;
        grab.current = { x: e.clientX, from: x.get(), last: e.clientX, time: e.timeStamp, v: 0, moved: false };
      }}
      onPointerMove={(e) => {
        const g = grab.current;
        if (!g) return;
        const by = e.clientX - g.x;
        if (!g.moved) { if (Math.abs(by) < 5) return; g.moved = true; g.from -= by; setHeld(true); e.currentTarget.setPointerCapture(e.pointerId); }
        g.v = g.v * 0.6 + ((e.clientX - g.last) / Math.max(1, e.timeStamp - g.time)) * 0.4;
        g.last = e.clientX; g.time = e.timeStamp;
        x.set(g.from + by);
      }}
      onPointerUp={release} onPointerCancel={release}
    >
      {/* Two shadows: one on the pile, and a wider one that is only there while the sheet is in the air. */}
      <motion.span aria-hidden style={{ opacity: ground }} className="absolute inset-0 rounded-[inherit] shadow-[0_1px_2px_rgb(0_0_0/.05),0_4px_12px_rgb(0_0_0/.06)]" />
      <motion.span aria-hidden style={{ opacity: air }} className="absolute inset-0 rounded-[inherit] shadow-[0_18px_40px_rgb(0_0_0/.22)]" />
      <motion.div data-slot="toast-stack-paper" className={cn("absolute inset-0 overflow-hidden rounded-[inherit] border bg-card text-card-foreground", classNames?.paper, item.className)} style={{ clipPath: face }}>
        <div ref={inside} data-slot="toast-stack-content" className={cn("flex min-h-15 items-center gap-3 py-3 pr-2.5 pl-4", classNames?.content)}>
          <ItemContext.Provider value={item}>{children}</ItemContext.Provider>
        </div>
        <motion.span aria-hidden className="pointer-events-none absolute -inset-px" style={{ backgroundImage: shade }} />
      </motion.div>
      <motion.span
        aria-hidden data-slot="toast-stack-back" className={cn("pointer-events-none absolute inset-0 origin-top-left rounded-[inherit] border bg-[color-mix(in_oklab,var(--card)_90%,var(--foreground))]", classNames?.back)}
        style={{ clipPath: flap, transform: move }}
      />
    </motion.li>
  );
}

const useIsoLayoutEffect = typeof window === "undefined" ? React.useEffect : React.useLayoutEffect;

/* ---------- what is on a sheet ---------- */

function ToastStackLayout() {
  return (
    <>
      <ToastStackIcon />
      <div className="min-w-0 flex-1"><ToastStackTitle /><ToastStackDescription /></div>
      <ToastStackAction />
      <ToastStackClose />
    </>
  );
}

/** A ring that turns while something is loading, then closes around a tick or an exclamation mark. Nothing for plain notifications, unless they have an `icon`. */
function ToastStackIcon({ className, ...props }: Omit<React.ComponentProps<"span">, "children">) {
  const { kind, icon } = useItem();
  const calm = useReducedMotion();
  if (icon === null || (icon === undefined && kind === "plain")) return null;
  const mark = { initial: { pathLength: calm ? 1 : 0 }, animate: { pathLength: 1 }, transition: { duration: calm ? 0 : 0.35, delay: calm ? 0 : 0.25, ease: "easeOut" as const } };
  return (
    <span data-slot="toast-stack-icon" className={cn("size-5 shrink-0", kind === "success" ? "text-[var(--sale,#16a34a)]" : kind === "error" ? "text-destructive" : "text-muted-foreground", className)} {...props}>
      {icon ?? <svg viewBox="0 0 20 20" className="size-full" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <g className={cn("origin-center", kind === "loading" && "animate-[spin_1.1s_linear_infinite]")}>
          <motion.circle cx="10" cy="10" r="8.4" initial={{ pathLength: kind === "loading" || calm ? (kind === "loading" ? 0.3 : 1) : 0.3 }} animate={{ pathLength: kind === "loading" ? 0.3 : 1 }} transition={{ duration: calm ? 0 : 0.45, ease: "easeInOut" }} />
        </g>
        {kind === "success" && <motion.path key="tick" d="M6.5 10.3l2.4 2.4 4.6-5" {...mark} />}
        {kind === "error" && <motion.path key="mark" d="M10 5.8v5M10 14v.01" {...mark} />}
      </svg>}
    </span>
  );
}

/** Text that changes in place, for a notification that goes from loading to done. */
function Swap({ of, children }: { of: number; children: React.ReactNode }) {
  const calm = useReducedMotion();
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.span key={of} className="block" initial={{ opacity: 0, y: calm ? 0 : 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: calm ? 0 : -8 }} transition={{ duration: calm ? 0 : 0.3 }}>
        {children}
      </motion.span>
    </AnimatePresence>
  );
}

function ToastStackTitle({ className, ...props }: Omit<React.ComponentProps<"p">, "children">) {
  const { title, version } = useItem();
  return <p data-slot="toast-stack-title" className={cn("relative text-[15px] font-medium leading-snug", className)} {...props}><Swap of={version}>{title}</Swap></p>;
}

function ToastStackDescription({ className, ...props }: Omit<React.ComponentProps<"p">, "children">) {
  const { description } = useItem();
  if (!description) return null;
  return <p data-slot="toast-stack-description" className={cn("text-sm leading-snug text-muted-foreground", className)} {...props}>{description}</p>;
}

/** The button for the notification's `action`. */
function ToastStackAction({ className, onClick, ...props }: Omit<React.ComponentProps<"button">, "children">) {
  const { id, action } = useItem();
  if (!action) return null;
  return (
    <button
      type="button" data-slot="toast-stack-action"
      onClick={(e) => { onClick?.(e); if (e.defaultPrevented) return; action.onClick(); dismiss(id); }}
      className={cn("relative h-8 shrink-0 cursor-pointer rounded-lg bg-muted px-3 text-sm font-medium outline-none transition-opacity after:absolute after:-inset-y-1.5 after:inset-x-0 hover:opacity-80 focus-visible:ring-[3px] focus-visible:ring-ring/50", className)}
      {...props}
    >
      {action.label}
    </button>
  );
}

/** Dismisses the notification. The children take the place of the cross. */
function ToastStackClose({ className, children, onClick, ...props }: React.ComponentProps<"button">) {
  const { id } = useItem(), words = React.useContext(WordsContext);
  return (
    <button
      type="button" aria-label={words.close} data-slot="toast-stack-close"
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented) return;
        if (!e.detail) focusNext(e.currentTarget); // pressed with the keyboard
        dismiss(id);
      }}
      className={cn("relative grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg text-muted-foreground outline-none transition-colors after:absolute after:-inset-1.5 after:left-0 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50", className)}
      {...props}
    >
      {children ?? <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden><path d="M2 2l8 8M10 2l-8 8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>}
    </button>
  );
}

const ToastStack = Object.assign(ToastStackRoot, {
  Icon: ToastStackIcon, Title: ToastStackTitle, Description: ToastStackDescription, Action: ToastStackAction, Close: ToastStackClose,
});

export { toast, ToastStack, ToastStackIcon, ToastStackTitle, ToastStackDescription, ToastStackAction, ToastStackClose, type ToastOptions, type ToastStackLabels };

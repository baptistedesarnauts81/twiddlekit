"use client";

import * as React from "react";
import { animate, AnimatePresence, motion, useMotionValue, useMotionValueEvent, usePresence, useReducedMotion, useTransform, type MotionValue } from "motion/react";

import { cn } from "@/lib/utils";

type NotificationBellContextValue = {
  count: number;
  open: boolean;
  setOpen: (open: boolean) => void;
  buttonRef: React.RefObject<HTMLButtonElement | null>;
  /** Where the number is: in the bell, on its way to the list and back, or just back in the bell. */
  ball: "bell" | "list" | "back";
  setBall: (ball: "bell" | "list" | "back") => void;
};
const NotificationBellContext = React.createContext<NotificationBellContextValue | null>(null);

function useNotificationBell() {
  const context = React.useContext(NotificationBellContext);
  if (!context) throw new Error("NotificationBell parts must be placed inside <NotificationBell>.");
  return context;
}

type NotificationBellProps = React.ComponentProps<"div"> & {
  /** How many are unread. When it goes up the bell swings, and harder the higher it is. */
  count?: number;
  /** Set it together with `onOpenChange` to open and close it yourself. */
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
};

/**
 * A bell whose clapper is the number of unread news. It swings harder the more there is. When it opens, its rim stretches
 * out into the list, and the clapper rolls along the rim to become the dot of the first unread one.
 * The colour of the clapper is one CSS variable: `className="[--news:var(--destructive)]"`.
 */
function NotificationBellRoot({ count = 0, open: controlled, defaultOpen = false, onOpenChange, className, onBlur, ...props }: NotificationBellProps) {
  const [own, setOwn] = React.useState(defaultOpen);
  const open = controlled ?? own;
  const buttonRef = React.useRef<HTMLButtonElement>(null);
  const [ball, setBall] = React.useState<NotificationBellContextValue["ball"]>("bell");
  const setOpen = React.useCallback((next: boolean) => { setOwn(next); onOpenChange?.(next); }, [onOpenChange]);

  React.useEffect(() => {
    if (!open) return;
    const within = (el: Node | null) => !!buttonRef.current?.closest("[data-slot=notification-bell]")?.contains(el);
    const away = (e: PointerEvent) => { if (!within(e.target as Node)) setOpen(false); };
    // On the whole page, because a button that was just used up, such as "Mark all read", loses the focus.
    const escape = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      setOpen(false);
      if (!document.activeElement || document.activeElement === document.body || within(document.activeElement)) buttonRef.current?.focus({ preventScroll: true });
    };
    document.addEventListener("pointerdown", away); document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", escape); };
  }, [open, setOpen]);

  const context = React.useMemo(() => ({ count, open, setOpen, buttonRef, ball, setBall }), [count, open, setOpen, ball, setBall]);
  return (
    <NotificationBellContext.Provider value={context}>
      <div
        data-slot="notification-bell" data-open={open || undefined}
        className={cn("relative inline-block text-foreground [--news:var(--visitor)]", open && "z-50", className)}
        onBlur={(e) => { onBlur?.(e); if (open && e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}
        {...props}
      />
    </NotificationBellContext.Provider>
  );
}

/* ---------- the bell ---------- */

const SIZE = 48, HANG = 7; // the button, and how far down the bell hangs from
const RIM = { left: 11, right: 37, y: 32, thick: 2.4 };
const rad = (degrees: number) => (degrees * Math.PI) / 180;

/** Two pendulums on one hook: the bell, and the clapper that hangs inside. Angles in radians. */
type Swing = { bell: number; bellV: number; ball: number; ballV: number; /** Speed the bell is still being given. */ push: number; long: number };
const BELL = (2 * Math.PI) / 0.78, BALL = (2 * Math.PI) / 0.62; // how fast each swings by itself
const ROOM = rad(8); // the clapper touches the side of the bell here
const MOST = rad(42);

function swing(s: Swing, h: number, heavy: number, open: boolean) {
  const given = s.push * Math.min(1, h / 0.045); // a push takes a moment, so it never starts with a jerk
  s.push -= given;
  s.bellV += given + (-(BELL ** 2) * Math.sin(s.bell) - (open ? 26 : 2.3) * s.bellV) * h;
  s.ballV += (-(BALL ** 2) * Math.sin(s.ball) - (open ? 26 : 1.9) * s.ballV) * h;
  s.bell += s.bellV * h; s.ball += s.ballV * h;
  const apart = s.ball - s.bell, side = Math.sign(apart);
  if (Math.abs(apart) <= ROOM) return;
  s.ball = s.bell + side * ROOM;
  const hit = (s.ballV - s.bellV) * side;
  if (hit <= 0) return;
  // They knock each other. The heavier the clapper, the more the bell feels it.
  s.bellV += (heavy / (1 + heavy)) * 1.3 * hit * side;
  s.ballV -= (1 / (1 + heavy)) * 1.3 * hit * side;
}
/** How far one piece of news swings the bell, when this many are unread. */
const reachOf = (count: number) => rad(11 + 34 * (1 - Math.exp(-count / 9)));

const textOf = (count: number) => (count > 99 ? "99+" : `${count}`);

/** The bell. Its clapper is the number of unread ones. */
function NotificationBellButton({ className, onClick, onPointerMove, onPointerLeave, ...props }: Omit<React.ComponentProps<"button">, "children">) {
  const { count, open, setOpen, buttonRef, ball: whereabouts, setBall } = useNotificationBell();
  const calm = useReducedMotion();
  const bell = React.useRef<SVGGElement>(null), ball = React.useRef<HTMLSpanElement>(null);
  const state = React.useRef<Swing>({ bell: 0, bellV: 0, ball: 0, ballV: 0, push: 0, long: count ? 31.5 : 28 });
  const frame = React.useRef(0), latest = React.useRef({ count, open });

  /** Runs until everything hangs still, then stops by itself. */
  const wake = React.useCallback(() => {
    if (frame.current) return;
    let last = performance.now();
    const tick = (now: number) => {
      const s = state.current, { count, open } = latest.current, dt = Math.min(0.034, (now - last) / 1000), heavy = count ? 0.16 + 0.2 * Math.min(1, count / 20) : 0.08;
      last = now;
      for (let i = 0; i < 8; i++) swing(s, dt / 8, heavy, open);
      s.long += ((count ? 31.5 : 28) - s.long) * (1 - Math.exp(-dt * 12));
      const still = !s.push && Math.abs(s.bell) + Math.abs(s.ball) + (Math.abs(s.bellV) + Math.abs(s.ballV)) / 10 < 0.004 && Math.abs(s.long - (count ? 31.5 : 28)) < 0.05;
      if (still) Object.assign(s, { bell: 0, bellV: 0, ball: 0, ballV: 0 });
      if (Math.abs(s.push) < 0.01) s.push = 0;
      bell.current?.setAttribute("transform", `rotate(${((s.bell * 180) / Math.PI).toFixed(2)} ${SIZE / 2} ${HANG})`);
      if (ball.current) ball.current.style.transform = `translate(${(-Math.sin(s.ball) * s.long).toFixed(2)}px, ${(Math.cos(s.ball) * s.long).toFixed(2)}px)`;
      frame.current = still ? 0 : requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  }, []);
  React.useEffect(() => () => { cancelAnimationFrame(frame.current); frame.current = 0; }, []);

  /** Pushes the bell the way it is already going, but never further than it can swing. */
  const push = React.useCallback((angle: number, way?: number) => {
    const s = state.current, going = Math.abs(s.bellV) > 0.3 ? Math.sign(s.bellV) : way ?? 1;
    const now = Math.hypot(s.bell, s.bellV / BELL), more = Math.max(0, Math.min(angle, MOST - now));
    s.push = going * more * BELL;
    wake();
  }, [wake]);
  React.useEffect(() => {
    const more = count - latest.current.count;
    latest.current = { count, open };
    if (calm) { state.current.long = count ? 31.5 : 28; wake(); return; }
    if (more > 0 && !open) push(reachOf(count), count % 2 ? 1 : -1);
    else wake();
  }, [count, open, calm, push, wake]);

  React.useEffect(() => {
    if (whereabouts !== "back") return;
    const next = requestAnimationFrame(() => setBall("bell"));
    return () => cancelAnimationFrame(next);
  }, [whereabouts, setBall]);

  const hand = React.useRef<{ x: number; time: number } | null>(null);
  // Found from its drawing, so the button's own `ref` stays yours.
  const found = React.useCallback((svg: SVGSVGElement | null) => { buttonRef.current = svg?.closest("button") ?? null; }, [buttonRef]);
  return (
    <button
      type="button" data-slot="notification-bell-button"
      aria-label={count ? `Notifications, ${count} unread` : "Notifications"} aria-expanded={open} aria-haspopup="dialog"
      className={cn("relative block size-12 cursor-pointer select-none rounded-2xl outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50", className)}
      onClick={(e) => { onClick?.(e); if (!e.defaultPrevented) setOpen(!open); }}
      onPointerMove={(e) => {
        onPointerMove?.(e);
        // Brushing past it sets it going too.
        const last = hand.current;
        hand.current = { x: e.clientX, time: e.timeStamp };
        if (!last || calm || open || e.pointerType !== "mouse" || e.timeStamp - last.time > 100) return;
        const speed = (e.clientX - last.x) / Math.max(4, e.timeStamp - last.time);
        if (Math.abs(speed) > 0.15 && Math.abs(state.current.push) < 0.1) { state.current.push = -Math.max(-1, Math.min(1, speed)) * reachOf(count) * 1.4; wake(); }
      }}
      onPointerLeave={(e) => { onPointerLeave?.(e); hand.current = null; }}
      {...props}
    >
      <svg ref={found} viewBox={`0 0 ${SIZE} ${SIZE}`} className="absolute inset-0 size-full overflow-visible" fill="none" stroke="currentColor" strokeWidth={RIM.thick} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <g ref={bell}>
          <path d={`M24 ${HANG}v3M24 10c-5.6 0-9.1 4.1-9.1 9.4 0 6-1.2 9.4-3 ${RIM.y - 19.4}M24 10c5.6 0 9.1 4.1 9.1 9.4 0 6 1.2 9.4 3 ${RIM.y - 19.4}M${RIM.left} ${RIM.y}H${RIM.right}`} />
        </g>
      </svg>
      <span ref={ball} aria-hidden className="absolute left-1/2 size-0" style={{ top: HANG, transform: `translateY(${count ? 31.5 : 28}px)` }}>
        <Clapper count={count} away={open || whereabouts === "list"} calm={!!calm || whereabouts !== "bell"} />
      </span>
    </button>
  );
}

/** A plain little ball while there is no news. It grows into the number, and is gone while the list is open. */
function Clapper({ count, away, calm }: { count: number; away: boolean; calm: boolean }) {
  const text = textOf(count);
  const [shown, setShown] = React.useState(text); // the number stays on the ball while it shrinks
  if (count && shown !== text) setShown(text);
  return (
    <span
      data-ball
      className={cn(
        "absolute grid -translate-1/2 place-items-center overflow-hidden rounded-full text-[11px] font-semibold leading-none tabular-nums text-card ease-[cubic-bezier(.3,0,.1,1)]",
        calm ? "transition-none" : "transition-[width,height,background-color,translate,scale,opacity] duration-400",
        count ? "h-[18px] bg-(--news)" : "size-[7px] bg-foreground",
        away && "-translate-y-[20px] scale-30 opacity-0",
      )}
      style={count ? { width: 11 + 7 * text.length } : undefined}
    >
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span
          key={shown} className={cn("transition-opacity duration-200", !count && "opacity-0")}
          initial={calm ? false : { y: -12 }} animate={{ y: 0 }} exit={calm ? { opacity: 0, transition: { duration: 0 } } : { y: 12 }} transition={{ duration: 0.3, ease: [0.3, 0, 0.1, 1] }}
        >{shown}</motion.span>
      </AnimatePresence>
    </span>
  );
}

/* ---------- the list ---------- */

/** A spring that never overshoots. A higher speed means a tighter hold. */
const hold = (speed: number) => ({ type: "spring" as const, stiffness: speed * speed, damping: 2 * speed });
const MARGIN = 12; // px kept free at the sides of the window
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const useIsoLayoutEffect = typeof window === "undefined" ? React.useEffect : React.useLayoutEffect;

type NotificationBellPanelProps = React.ComponentProps<"div"> & {
  /** The side of the bell it lines up with. It moves over when there is no room. */
  align?: "start" | "center" | "end";
};

/** What the bell opens. Its rim stretches as wide as the list, then the list rolls down from it. Set its width with `className`. */
function NotificationBellPanel(props: NotificationBellPanelProps) {
  const { open } = useNotificationBell();
  return <AnimatePresence>{open && <Panel key="panel" {...props} />}</AnimatePresence>;
}

/** Where the list goes: in line with the bell, and never outside the window. */
function placeOf(align: "start" | "center" | "end", button: Element, page: HTMLElement) {
  const box = button.getBoundingClientRect(), screen = document.documentElement.clientWidth, room = screen - 2 * MARGIN, width = Math.min(page.offsetWidth, room);
  const wish = align === "start" ? -10 : align === "center" ? (SIZE - width) / 2 : SIZE + 10 - width;
  return { left: Math.max(MARGIN - box.left, Math.min(screen - MARGIN - width - box.left, wish)), width, room, max: Math.max(220, Math.min(460, window.innerHeight - box.top - RIM.y - 16)) };
}

type Trip = { text: string; from: { x: number; y: number; width: number }; to: { x: number; y: number } };
const DOT = 8, BALL_SIZE = 18;
const part = (value: number, from: number, to: number) => { const t = Math.min(1, Math.max(0, (value - from) / (to - from))); return t * t * (3 - 2 * t); };

/** The number on its way: it rolls along the rim, loses its number, and drops into the list as a dot. Then all of it backwards. */
function Rolling({ trip, along, edge, slide }: { trip: Trip; along: MotionValue<number>; /** The left end of the rim. */ edge: MotionValue<number>; slide: MotionValue<number> }) {
  const { from, to } = trip, rim = RIM.y - RIM.thick / 2;
  const size = useTransform(along, (t) => mix(BALL_SIZE, DOT, part(t, 0.1, 0.75)));
  const width = useTransform(along, (t) => mix(mix(from.width, BALL_SIZE, part(t, 0, 0.16)), DOT, part(t, 0.1, 0.75)));
  const x = useTransform(() => Math.max(edge.get() + 9, mix(from.x, to.x, 1 - (1 - Math.min(1, along.get() / 0.82)) ** 1.6)));
  const y = useTransform(() => mix(mix(from.y, rim - size.get() / 2, part(along.get(), 0, 0.2)), to.y + slide.get(), part(along.get(), 0.72, 0.99)));
  // It turns as far as it travels: this is what makes it roll instead of slide.
  const rotate = useTransform(() => ((x.get() - from.x) / (BALL_SIZE / 2)) * (180 / Math.PI) * part(along.get(), 0.04, 0.2));
  const number = useTransform(along, [0.22, 0.5], [1, 0]);
  return (
    <motion.span aria-hidden className="pointer-events-none absolute left-0 top-0 size-0" style={{ x, y }}>
      <motion.span className="absolute grid place-items-center rounded-full bg-(--news) text-[11px] font-semibold leading-none tabular-nums text-card" style={{ width, height: size, x: "-50%", y: "-50%", rotate }}>
        <motion.span style={{ opacity: number }}>{trip.text}</motion.span>
      </motion.span>
    </motion.span>
  );
}

function Panel({ align = "end", className, style, children, ...props }: NotificationBellPanelProps) {
  const { buttonRef, open, count, setBall } = useNotificationBell();
  const calm = useReducedMotion();
  const inner = React.useRef<HTMLDivElement>(null);
  const wide = useMotionValue(0), down = useMotionValue(0), tall = useMotionValue(0), seen = useMotionValue(calm ? 0 : 1);
  const [here, remove] = usePresence();
  const leave = React.useRef(remove);
  React.useEffect(() => { leave.current = remove; });
  const gone = React.useCallback(() => leave.current?.(), []);
  const [place, setPlace] = React.useState({ left: 0, width: 0, max: 440, room: 360 });

  useIsoLayoutEffect(() => {
    const look = () => {
      const { left, width, max, room } = placeOf(align, buttonRef.current!, inner.current!);
      setPlace((now) => (now.left === left && now.width === width && now.max === max && now.room === room ? now : { left, width, max, room }));
    };
    look();
    window.addEventListener("resize", look);
    const watch = new ResizeObserver(() => {
      look();
      const height = inner.current!.offsetHeight;
      if (down.get() < 0.05 || calm) tall.jump(height); else animate(tall, height, hold(16));
    });
    watch.observe(inner.current!);
    tall.jump(inner.current!.offsetHeight);
    return () => { window.removeEventListener("resize", look); watch.disconnect(); };
  }, [align, buttonRef, calm, down, tall]);

  // The number leaves the bell and becomes the dot of the first unread one, if that one is in sight.
  const along = useMotionValue(0);
  const [trip, setTrip] = React.useState<Trip | null>(null), [rolling, setRolling] = React.useState(false);
  const dot = React.useRef<HTMLElement | null>(null);
  const text = textOf(count), some = count > 0;
  useIsoLayoutEffect(() => {
    if (calm) return;
    const button = buttonRef.current!, home = button.getBoundingClientRect(), page = inner.current!, sheet = page.getBoundingClientRect(), list = page.querySelector("[data-slot=notification-bell-list]")?.getBoundingClientRect();
    const mark = page.querySelector<HTMLElement>("[data-unread] i"), at = mark?.parentElement?.getBoundingClientRect(), high = at && at.top + at.height / 2 - sheet.top;
    if (!some || !mark || !at || !list || high! < list.top - sheet.top + 6 || high! > page.offsetHeight - 12) { if (!here) setBall("bell"); return; }
    const ball = button.querySelector<HTMLElement>("[data-ball]")!, now = ball.parentElement!.getBoundingClientRect(); // where it hangs right now, even in mid-swing
    const from = here ? { x: now.left - home.left, y: now.top - home.top, width: ball.offsetWidth } : { x: SIZE / 2, y: HANG + 31.5, width: 11 + 7 * text.length };
    setTrip((last) => ({ text, from: last && here ? last.from : from, to: { x: placeOf(align, button, page).left + at.left + at.width / 2 - sheet.left, y: RIM.y - RIM.thick / 2 + high! } }));
    setRolling(true); setBall("list");
    dot.current = mark; mark.style.visibility = "hidden";
    const run = animate(along, here ? 1 : 0, here ? hold(14) : hold(19));
    return () => { run.stop(); mark.style.visibility = ""; };
    // Only when it opens and closes: what happens to the news in between changes nothing on the way.
  }, [here, calm]);
  useMotionValueEvent(along, "change", (t) => { if (here && t > 0.99 && dot.current) { dot.current.style.visibility = ""; dot.current = null; setRolling(false); } });
  React.useEffect(() => () => setBall("back"), [setBall]);

  // First as wide as the list, then down. Closing goes the other way round, and quicker.
  React.useEffect(() => {
    if (calm) {
      wide.jump(1); down.jump(1);
      const run = animate(seen, here ? 1 : 0, { duration: 0.15, onComplete: () => { if (!here) gone(); } });
      return () => run.stop();
    }
    seen.jump(1);
    const runs = here
      ? [animate(wide, 1, hold(20)), animate(down, 1, { ...hold(13), delay: 0.14 * (1 - wide.get()) })]
      : [animate(down, 0, hold(24)), animate(wide, 0, { ...hold(22), delay: 0.12, onComplete: gone })];
    return () => runs.forEach((run) => run.stop());
  }, [calm, here, gone, seen, wide, down]);
  // Someone who opened it with the keyboard goes on inside.
  React.useEffect(() => { if (buttonRef.current?.matches(":focus-visible")) inner.current?.closest<HTMLElement>("[role=dialog]")?.focus({ preventScroll: true }); }, [buttonRef]);

  const left = useTransform(() => mix(RIM.left - 1, place.left, wide.get())), width = useTransform(() => mix(RIM.right - RIM.left + 2, place.width, wide.get()));
  const height = useTransform(() => mix(mix(RIM.thick, 1.4, wide.get()), Math.min(tall.get(), place.max), down.get()));
  const shift = useTransform(() => place.left - left.get()), slide = useTransform(down, [0, 1], [-28, 0]);
  const words = useTransform(wide, [0.9, 1], [0, 1]);
  const ink = useTransform(() => (1 - wide.get() * 0.75) * Math.max(0, 1 - down.get() * 14));
  // The corners stay clear of the bell.
  const topLeft = useTransform(() => Math.min(height.get() / 2, Math.max(6, Math.min(20, RIM.left - place.left - 2)))), topRight = useTransform(() => Math.min(height.get() / 2, Math.max(6, Math.min(20, place.left + place.width - RIM.right - 2))));
  const bottom = useTransform(() => Math.min(height.get() / 2, 22));
  return (
    <>
    <motion.div
      role="dialog" aria-label="Notifications" tabIndex={-1} data-slot="notification-bell-panel" inert={!open}
      className="absolute overflow-clip bg-card text-card-foreground shadow-[0_12px_32px_rgb(0_0_0/.1)] outline-none"
      style={{ top: RIM.y - RIM.thick / 2, opacity: seen, left, width, height, borderTopLeftRadius: topLeft, borderTopRightRadius: topRight, borderBottomLeftRadius: bottom, borderBottomRightRadius: bottom }}
      {...(props as object)}
    >
      <motion.div style={{ x: shift, y: slide, opacity: words }} className="absolute left-0 top-0">
        <div ref={inner} className={cn("flex w-[360px] flex-col", className)} style={{ maxHeight: place.max, maxWidth: place.room, ...style }}>{children}</div>
      </motion.div>
      <span aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit] border" />
      <motion.span aria-hidden style={{ opacity: ink }} className="pointer-events-none absolute inset-0 bg-foreground" />
    </motion.div>
    {trip && rolling && <Rolling trip={trip} along={along} edge={left} slide={slide} />}
    </>
  );
}

/** A row for the title and a button. */
function NotificationBellHeader({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="notification-bell-header" className={cn("flex h-14 shrink-0 items-center justify-between gap-3 pl-5 pr-3 pt-1", className)} {...props} />;
}

function NotificationBellTitle({ className, ...props }: React.ComponentProps<"h2">) {
  return <h2 data-slot="notification-bell-title" className={cn("text-[17px] font-semibold tracking-tight", className)} {...props} />;
}

/** A quiet button for the header, such as "Mark all read". */
function NotificationBellAction({ className, ...props }: React.ComponentProps<"button">) {
  return (
    <button
      type="button" data-slot="notification-bell-action"
      className={cn("h-11 cursor-pointer rounded-xl px-2.5 text-sm font-medium text-muted-foreground outline-none transition-[color,opacity] hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-0", className)}
      {...props}
    />
  );
}

type NotificationBellListProps = React.ComponentProps<"ul"> & {
  /** Shown when there are no items. */
  empty?: React.ReactNode;
};

/** The news, newest first. Give each item a `key`: a new one comes out from under the bell and moves the others down. */
function NotificationBellList({ empty = "Nothing new", className, children, ...props }: NotificationBellListProps) {
  const calm = useReducedMotion();
  const items = React.Children.toArray(children).filter(React.isValidElement);
  const smooth = { duration: calm ? 0 : 0.42, ease: [0.3, 0, 0.1, 1] as [number, number, number, number] };
  const folded = { height: 0, opacity: 0 };
  return (
    <ul
      data-slot="notification-bell-list"
      className={cn(
        "relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-2 [scrollbar-color:transparent_transparent] [scrollbar-width:thin] hover:[scrollbar-color:color-mix(in_oklab,var(--foreground)_22%,transparent)_transparent]",
        "[mask-image:linear-gradient(transparent,#000_8px,#000_calc(100%-14px),transparent)]", className,
      )}
      {...props}
    >
      <AnimatePresence initial={false}>
        {items.map((item) => (
          <motion.li key={item.key} className="overflow-clip" initial={folded} animate={{ height: "auto", opacity: 1 }} exit={folded} transition={smooth}>{item}</motion.li>
        ))}
        {!items.length && <motion.li key="empty" className="overflow-clip" initial={folded} animate={{ height: "auto", opacity: 1 }} exit={folded} transition={smooth}><p className="px-3 pt-3 pb-6 text-center text-[15px] text-muted-foreground">{empty}</p></motion.li>}
      </AnimatePresence>
    </ul>
  );
}

type NotificationBellItemProps = Omit<React.ComponentProps<"button">, "title"> & {
  unread?: boolean;
  /** When it happened, in your own words, such as "2 min". */
  time?: React.ReactNode;
};

/** One piece of news. Its children are the text. */
function NotificationBellItem({ unread = false, time, className, children, ...props }: NotificationBellItemProps) {
  return (
    <button
      type="button" data-slot="notification-bell-item" data-unread={unread || undefined}
      className={cn("flex w-full cursor-pointer items-start gap-3 rounded-[14px] px-3 py-2.5 text-left text-[15px] leading-snug text-muted-foreground outline-none transition-colors hover:bg-foreground/5 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset data-unread:text-foreground", className)}
      {...props}
    >
      <span className="grid h-5 w-2 shrink-0 place-items-center">
        <i aria-hidden className={cn("size-2 rounded-full bg-(--news) transition-transform duration-300", !unread && "scale-0")} />
      </span>
      <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{unread && <span className="sr-only">Unread: </span>}{children}</span>
      {time && <span className="shrink-0 text-[13px] leading-5 text-muted-foreground tabular-nums">{time}</span>}
    </button>
  );
}

const NotificationBell = Object.assign(NotificationBellRoot, {
  Button: NotificationBellButton, Panel: NotificationBellPanel, Header: NotificationBellHeader, Title: NotificationBellTitle,
  Action: NotificationBellAction, List: NotificationBellList, Item: NotificationBellItem,
});

export {
  NotificationBell, NotificationBellButton, NotificationBellPanel, NotificationBellHeader, NotificationBellTitle, NotificationBellAction, NotificationBellList, NotificationBellItem,
};

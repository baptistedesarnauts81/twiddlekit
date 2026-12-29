"use client";

import * as React from "react";
import { AnimatePresence, motion, usePresence, useReducedMotion } from "motion/react";

import { cn } from "@/lib/utils";
import { withLabels, write, type ClassNames, type Label } from "@/registry/default/lib/twiddlekit";

/** What it writes by itself. Pass your own to `labels`, all or a few. */
type NotificationBellLabels = {
  /** Read out for the bell. */
  button: Label<{ count: number }>;
  /** Written on the clapper. Keep it short, such as "99+". */
  count: Label<{ count: number }>;
  /** Read out for the list. */
  panel: string;
  /** Read out before an unread item. */
  unread: string;
  /** Shown when there are no items. */
  empty: string;
};
const LABELS: NotificationBellLabels = {
  button: ({ count }) => (count ? `Notifications, ${count} unread` : "Notifications"),
  count: ({ count }) => (count > 99 ? "99+" : `${count}`),
  panel: "Notifications", unread: "Unread:", empty: "Nothing new",
};

type NotificationBellContextValue = {
  count: number;
  labels: NotificationBellLabels;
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
  labels?: Partial<NotificationBellLabels>;
};

/**
 * A bell whose clapper is the number of unread news. It swings harder the more there is. When it opens, the clapper drops
 * and pulls the list out of the rim like a cloth, then stays behind as the dot of the first unread one.
 * The colour of the clapper is one CSS variable: `className="[--news:var(--destructive)]"`.
 */
function NotificationBellRoot({ count = 0, open: controlled, defaultOpen = false, onOpenChange, labels, className, onBlur, onKeyDown, ...props }: NotificationBellProps) {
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
    // It is the first to hear it, so a dialog around it stays open.
    const escape = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || within(e.target as Node)) return;
      e.preventDefault(); e.stopPropagation();
      setOpen(false); buttonRef.current?.focus({ preventScroll: true });
    };
    document.addEventListener("pointerdown", away); document.addEventListener("keydown", escape, true);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", escape, true); };
  }, [open, setOpen]);

  const context = React.useMemo(() => ({ count, open, setOpen, buttonRef, ball, setBall, labels: withLabels(LABELS, labels) }), [count, open, setOpen, ball, setBall, labels]);
  return (
    <NotificationBellContext.Provider value={context}>
      <div
        data-slot="notification-bell" data-open={open || undefined}
        className={cn("relative inline-block text-foreground [--news:var(--visitor)]", open && "z-50", className)}
        onKeyDown={(e) => {
          onKeyDown?.(e);
          if (!open || e.key !== "Escape" || e.defaultPrevented) return;
          e.preventDefault(); e.stopPropagation();
          setOpen(false); buttonRef.current?.focus({ preventScroll: true });
        }}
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

type NotificationBellButtonProps = Omit<React.ComponentProps<"button">, "children"> & {
  /** For what is inside. `icon` is the drawing, `count` the clapper. */
  classNames?: ClassNames<"icon" | "count">;
};

/** The bell. Its clapper is the number of unread ones. */
function NotificationBellButton({ className, classNames, onClick, onPointerMove, onPointerLeave, ...props }: NotificationBellButtonProps) {
  const { count, open, setOpen, buttonRef, ball: whereabouts, setBall, labels } = useNotificationBell();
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
      aria-label={write(labels.button, { count })} aria-expanded={open} aria-haspopup="dialog"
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
      <svg ref={found} viewBox={`0 0 ${SIZE} ${SIZE}`} data-slot="notification-bell-icon" className={cn("absolute inset-0 size-full overflow-visible", classNames?.icon)} fill="none" stroke="currentColor" strokeWidth={RIM.thick} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <g ref={bell}>
          <path d={`M24 ${HANG}v3M24 10c-5.6 0-9.1 4.1-9.1 9.4 0 6-1.2 9.4-3 ${RIM.y - 19.4}M24 10c5.6 0 9.1 4.1 9.1 9.4 0 6 1.2 9.4 3 ${RIM.y - 19.4}M${RIM.left} ${RIM.y}H${RIM.right}`} />
        </g>
      </svg>
      <span ref={ball} aria-hidden className="absolute left-1/2 size-0" style={{ top: HANG, transform: `translateY(${count ? 31.5 : 28}px)` }}>
        <Clapper count={count} text={write(labels.count, { count })} className={classNames?.count} away={open || whereabouts === "list"} calm={!!calm || whereabouts !== "bell"} />
      </span>
    </button>
  );
}

/** A plain little ball while there is no news. It grows into the number, and is gone while the list is open. */
function Clapper({ count, text, away, calm, className }: { count: number; text: string; away: boolean; calm: boolean; className?: string }) {
  const [shown, setShown] = React.useState(text); // the number stays on the ball while it shrinks
  if (count && shown !== text) setShown(text);
  return (
    <span
      data-slot="notification-bell-count"
      className={cn(
        "absolute grid -translate-1/2 place-items-center overflow-hidden rounded-full text-[11px] font-semibold leading-none tabular-nums text-card ease-[cubic-bezier(.3,0,.1,1)]",
        calm ? "transition-none" : "transition-[width,height,background-color,translate,scale,opacity] duration-400",
        count ? "h-[18px] bg-(--news)" : "size-[7px] bg-foreground",
        className, away && "-translate-y-[20px] scale-30 opacity-0",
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

const MARGIN = 12; // px kept free at the sides of the window
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const part = (value: number, from: number, to: number) => { const t = Math.min(1, Math.max(0, (value - from) / (to - from))); return t * t * (3 - 2 * t); };
const useIsoLayoutEffect = typeof window === "undefined" ? React.useEffect : React.useLayoutEffect;

/** A value that glides to where it is sent, and never goes past it. */
type Soft = { at: number; speed: number };
const soft = (at = 0): Soft => ({ at, speed: 0 });
function glide(s: Soft, to: number, hurry: number, dt: number) {
  const off = s.at - to, pull = (s.speed + hurry * off) * dt, left = Math.exp(-hurry * dt);
  s.at = to + (off + pull) * left;
  s.speed = (s.speed - hurry * pull) * left;
  return Math.abs(s.at - to) + Math.abs(s.speed) * 0.02;
}

type NotificationBellPanelProps = React.ComponentProps<"div"> & {
  /** The side of the bell it lines up with. It moves over when there is no room. */
  align?: "start" | "center" | "end";
  /** For what is inside. `frame` is the shape that is pulled out: fill it, and give it a stroke. `shadow` lies around it. */
  classNames?: ClassNames<"frame" | "shadow">;
};

const never = () => () => {};

/** What the bell opens. The clapper drops, and pulls the list out of the rim like a cloth. Set its width and height with `className`, such as `w-80 max-h-[600px]`. */
function NotificationBellPanel(props: NotificationBellPanelProps) {
  const { open } = useNotificationBell();
  // Its place depends on the window, so there is nothing to show before the page runs. Open from the start, it is simply there.
  const ready = React.useSyncExternalStore(never, () => true, () => false);
  const [early, setEarly] = React.useState(open);
  if (early && !open) setEarly(false);
  return <AnimatePresence>{open && ready && <Panel key="panel" early={early} {...props} />}</AnimatePresence>;
}

/** `max` and `room` are the height and the width that the window leaves. */
type Place = { left: number; width: number; max: number; room: number };
/** How big it is on screen: not 1 where the page shows it smaller. */
const scaleOf = (el: HTMLElement) => el.getBoundingClientRect().width / el.offsetWidth || 1;

/** Where the list goes: in line with the bell, and never outside the window. */
function placeOf(align: "start" | "center" | "end", button: HTMLElement, page: HTMLElement): Place {
  const box = button.getBoundingClientRect(), scale = scaleOf(button), start = MARGIN - box.left / scale, end = (document.documentElement.clientWidth - box.left) / scale - MARGIN, room = end - start, width = Math.min(page.offsetWidth, room);
  const wish = align === "start" ? -10 : align === "center" ? (SIZE - width) / 2 : SIZE + 10 - width;
  return { left: Math.max(start, Math.min(end - width, wish)), width, room, max: Math.max(220, (window.innerHeight - box.top) / scale - RIM.y - 16) };
}

const FOLDS = 24; // places along the lower edge that fall on their own
const TOP = RIM.y - RIM.thick / 2;
const DOT = 8, BALL_SIZE = 18;
/** The clapper on its way to a dot. Places are in px from the top left of the bell. */
type Trip = { text: string; from: { x: number; y: number; width: number }; to: { x: number; y: number }; mark: HTMLElement; /** Its colour in the bell and in the list, and the colour of the number. */ colors: [string, string, string] };
type Cloth = { wide: Soft; falls: Soft[]; ball: Soft; trip: Trip | null; rolling: boolean; tall: number; settled: boolean };

/** It rolls to the side first, between the title and the first news, and only then drops into its place. */
const across = (t: number) => 1 - (1 - Math.min(1, t)) ** 1.5;

/** The outline of the cloth: straight along the rim, and hanging wherever its lower edge is by now. */
function outline({ wide, falls }: Cloth, { left, width }: Place) {
  const w = wide.at, l = mix(RIM.left - 1 - left, 0, w), r = mix(RIM.right + 1 - left, width, w), thin = mix(RIM.thick, 1.4, Math.min(1, w));
  const low = (x: number) => { const at = Math.min(FOLDS, Math.max(0, ((x - l) / (r - l)) * FOLDS)), i = Math.min(FOLDS - 1, Math.floor(at)); return Math.max(thin, mix(falls[i].at, falls[i + 1].at, at - i)); };
  // The upper corners stay clear of the bell.
  const corner = (space: number, side: number) => Math.min(side / 2, Math.max(6, Math.min(20, space - 2)));
  const yl = low(l), yr = low(r), tl = corner(RIM.left - left, yl), tr = corner(left + width - RIM.right, yr), bl = Math.min(22, yl / 2), br = Math.min(22, yr / 2), k = 0.448, n = (v: number) => v.toFixed(2);
  let d = `M${n(l)} ${n(tl)}A${n(tl)} ${n(tl)} 0 0 1 ${n(l + tl)} 0H${n(r - tr)}A${n(tr)} ${n(tr)} 0 0 1 ${n(r)} ${n(tr)}V${n(yr - br)}C${n(r)} ${n(yr - br * k)} ${n(r - br * k)} ${n(low(r - br * k))} ${n(r - br)} ${n(low(r - br))}`;
  const step = (r - br - l - bl) / FOLDS;
  for (let i = 1; i < FOLDS; i++) { const x = r - br - step * i, next = x - step / 2; d += `Q${n(x)} ${n(low(x))} ${n(next)} ${n((low(x) + low(x - step)) / 2)}`; }
  d += `L${n(l + bl)} ${n(low(l + bl))}C${n(l + bl * k)} ${n(low(l + bl * k))} ${n(l)} ${n(yl - bl * k)} ${n(l)} ${n(yl - bl)}Z`;
  return { d, low };
}

function Panel({ align = "end", early, className, classNames, style, children, ...props }: NotificationBellPanelProps & { early: boolean }) {
  const { buttonRef, open, count, setBall, labels } = useNotificationBell();
  const calm = useReducedMotion();
  const inner = React.useRef<HTMLDivElement>(null), shape = React.useRef<SVGPathElement>(null), rim = React.useRef<SVGPathElement>(null);
  const ball = React.useRef<HTMLSpanElement>(null), skin = React.useRef<HTMLSpanElement>(null), number = React.useRef<HTMLSpanElement>(null);
  const cloth = React.useRef<Cloth | null>(null), frame = React.useRef(0);
  const [here, remove] = usePresence();
  const [place, setPlace] = React.useState<Place>({ left: 0, width: 360, max: 420, room: 360 });
  const latest = React.useRef({ here, remove, place });

  /** One moment of the fall. True once nothing moves any more. */
  const fall = React.useCallback((dt: number) => {
    const c = (cloth.current ??= { wide: soft(), falls: Array.from({ length: FOLDS + 1 }, () => soft()), ball: soft(), trip: null, rolling: false, tall: 0, settled: false });
    const { here, place } = latest.current, { trip } = c, to = here ? 1 : 0;
    // The clapper pulls here, so this is where it falls first.
    const w = c.wide.at, l = mix(RIM.left - 1 - place.left, 0, w), r = mix(RIM.right + 1 - place.left, place.width, w), pulled = ((trip ? mix(trip.from.x, trip.to.x, across(c.ball.at)) : SIZE / 2) - place.left - l) / (r - l);
    // The longer the cloth, the more even the fall: the belly is never deeper than about 60 px.
    const uneven = 6 * Math.min(1, 200 / Math.max(1, c.tall));
    let moving = 0, most = 0;
    c.falls.forEach((one, i) => {
      const near = Math.exp(-(((i / FOLDS - pulled) * 2.1) ** 2));
      moving = Math.max(moving, glide(one, here ? c.tall : 0, c.settled ? 16 : here ? 17 - uneven * (1 - near) : 21 + 8 * (1 - near), dt));
      most = Math.max(most, one.at);
    });
    // The rim goes back once most of the cloth is in.
    moving = Math.max(moving, glide(c.wide, here || most > c.tall * 0.4 ? 1 : 0, here ? 15 : 24, dt) * 100);
    moving = Math.max(moving, trip ? glide(c.ball, to, here ? 11.5 : 17, dt) * 100 : 0);

    const page = inner.current!.parentElement!; // found this way, so the panel's own `ref` stays yours
    const { d, low } = outline(c, place), ink = (1 - part(c.wide.at, 0, 0.8)) * (1 - part(most, 3, 16));
    shape.current!.setAttribute("d", d); rim.current!.setAttribute("d", d); rim.current!.style.opacity = `${ink}`;
    page.style.clipPath = here && moving < 0.3 ? "" : `path("${d}")`;
    page.style.opacity = `${part(most, 16, Math.max(17, Math.min(90, c.tall)))}`; // no words on a cloth that is still too short for them
    inner.current!.style.transform = `translateY(${mix(-18, 0, Math.min(1, most / Math.max(1, c.tall))).toFixed(2)}px)`;
    if (trip && c.rolling) {
      const t = c.ball.at, size = mix(BALL_SIZE, DOT, part(t, 0.15, 0.85)), width = mix(mix(trip.from.width, BALL_SIZE, part(t, 0, 0.2)), DOT, part(t, 0.15, 0.85));
      const bx = mix(trip.from.x, trip.to.x, across(t)), by = Math.min(mix(trip.from.y, trip.to.y, Math.max(0, t) ** 2.2), Math.max(trip.from.y, TOP + low(bx - place.left) - size / 2 - 3));
      ball.current!.style.transform = `translate(${bx.toFixed(2)}px, ${by.toFixed(2)}px)`;
      // It turns as far as it travels: this is what makes it roll instead of slide.
      Object.assign(skin.current!.style, { color: trip.colors[2], width: `${width}px`, height: `${size}px`, backgroundColor: `color-mix(in oklab, ${trip.colors[1]} ${(part(t, 0.2, 0.9) * 100).toFixed(1)}%, ${trip.colors[0]})`, transform: `translate(-50%, -50%) rotate(${((bx - trip.from.x) / (BALL_SIZE / 2)) * (180 / Math.PI) * part(t, 0.04, 0.2)}deg)` });
      number.current!.style.opacity = `${1 - part(t, 0.25, 0.6)}`;
      if (here && t > 0.992) { c.rolling = false; trip.mark.style.visibility = ""; }
    }
    ball.current!.style.visibility = c.rolling ? "visible" : "hidden";
    return moving < 0.3;
  }, []);
  /** Keeps going until the cloth hangs still, then stops by itself. */
  const wake = React.useCallback(() => {
    if (frame.current) return;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.034, Math.max(0.001, (now - last) / 1000)), still = fall(dt), { here, remove } = latest.current;
      last = now;
      frame.current = still ? 0 : requestAnimationFrame(tick);
      if (still && here) cloth.current!.settled = true;
      if (still && !here) remove?.();
    };
    frame.current = requestAnimationFrame(tick);
  }, [fall]);
  useIsoLayoutEffect(() => () => { cancelAnimationFrame(frame.current); frame.current = 0; }, []); // with the refs, which are empty a moment before a plain effect ends

  /** Puts everything where it ends up, for people who prefer less motion. */
  const settle = React.useCallback(() => {
    fall(0.001);
    const c = cloth.current!;
    c.wide = soft(1); c.falls = c.falls.map(() => soft(c.tall)); c.settled = true;
    fall(0.001);
  }, [fall]);

  useIsoLayoutEffect(() => { latest.current = { here, remove, place }; });
  useIsoLayoutEffect(() => {
    const look = () => {
      const next = placeOf(align, buttonRef.current!, inner.current!), old = latest.current.place;
      if ((Object.keys(next) as (keyof Place)[]).some((key) => next[key] !== old[key])) { latest.current.place = next; setPlace(next); }
      const first = !cloth.current;
      if (first) fall(0);
      cloth.current!.tall = Math.min(inner.current!.offsetHeight, next.max);
      if (calm || (early && first)) settle(); else wake();
    };
    look();
    window.addEventListener("resize", look);
    const watch = new ResizeObserver(look);
    watch.observe(inner.current!);
    return () => { window.removeEventListener("resize", look); watch.disconnect(); };
  }, [align, buttonRef, calm, early, fall, settle, wake]);

  // The clapper leaves the bell and becomes the dot of the first unread one, if that one is in sight.
  const text = write(labels.count, { count }), some = count > 0;
  const [shown, setShown] = React.useState(text);
  useIsoLayoutEffect(() => {
    if (here && early) return;
    const c = cloth.current!, button = buttonRef.current!, scale = scaleOf(button), sheet = inner.current!.getBoundingClientRect(), list = inner.current!.querySelector("[data-slot=notification-bell-scroll]")?.getBoundingClientRect();
    c.settled = false;
    if (calm) return;
    wake();
    const mark = inner.current!.querySelector<HTMLElement>("[data-unread] i"), at = mark?.parentElement?.getBoundingClientRect(), high = at && (at.top + at.height / 2 - sheet.top) / scale;
    if (!some || !mark || !at || !list || high! < (list.top - sheet.top) / scale + 6 || high! > Math.min(c.tall, sheet.height / scale) - 12) { c.trip = null; c.rolling = false; if (!here) setBall("bell"); return; }
    const home = button.getBoundingClientRect(), bob = button.querySelector<HTMLElement>("[data-slot=notification-bell-count]")!, now = bob.parentElement!.getBoundingClientRect(); // where it hangs right now, even in mid-swing
    const from = !here ? { x: SIZE / 2, y: HANG + 31.5, width: 11 + 7 * text.length } : c.trip?.from ?? { x: (now.left - home.left) / scale, y: (now.top - home.top) / scale, width: bob.offsetWidth };
    if (!here && !c.trip) c.ball = soft(1);
    c.trip = { text, from, mark, colors: [getComputedStyle(bob).backgroundColor, getComputedStyle(mark).backgroundColor, getComputedStyle(bob).color], to: { x: latest.current.place.left + (at.left + at.width / 2 - sheet.left) / scale, y: TOP + high! } };
    c.rolling = true;
    setShown(text); setBall("list");
    mark.style.visibility = "hidden";
    return () => { mark.style.visibility = ""; };
    // Only when it opens and closes: what happens to the news in between changes nothing on the way.
  }, [here, calm]);
  React.useEffect(() => () => setBall("back"), [setBall]);

  React.useEffect(() => {
    if (!calm || here) return;
    const wait = setTimeout(() => latest.current.remove?.(), 150);
    return () => clearTimeout(wait);
  }, [calm, here]);
  // Someone who opened it with the keyboard goes on inside.
  React.useEffect(() => { if (buttonRef.current?.matches(":focus-visible")) inner.current?.parentElement?.focus({ preventScroll: true }); }, [buttonRef]);

  return (
    <div
      className={cn("absolute", calm && "transition-opacity duration-150 starting:opacity-0", calm && !here && "opacity-0")}
      style={{ top: TOP, left: place.left, width: place.width }}
    >
      <svg aria-hidden data-slot="notification-bell-shadow" className={cn("pointer-events-none absolute left-0 top-0 size-px overflow-visible drop-shadow-[0_12px_16px_rgb(0_0_0/.1)]", classNames?.shadow)}><path ref={shape} data-slot="notification-bell-frame" className={cn("fill-card stroke-border", classNames?.frame)} /></svg>
      <div role="dialog" aria-label={labels.panel} tabIndex={-1} data-slot="notification-bell-panel" inert={!open} className="relative flex flex-col text-card-foreground outline-none" style={{ maxHeight: place.max }} {...props}>
        <div ref={inner} className={cn("flex max-h-[420px] min-h-0 w-[360px] flex-col", className)} style={{ maxWidth: place.room, ...style }}>{children}</div>
      </div>
      <svg aria-hidden className="pointer-events-none absolute left-0 top-0 size-px overflow-visible"><path ref={rim} className="fill-foreground" /></svg>
      <span ref={ball} aria-hidden className="pointer-events-none invisible absolute size-0" style={{ left: -place.left, top: -TOP }}>
        <span ref={skin} className="absolute grid place-items-center rounded-full text-[11px] font-semibold leading-none tabular-nums"><span ref={number}>{shown}</span></span>
      </span>
    </div>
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
  /** Shown when there are no items, instead of `labels.empty`. */
  empty?: React.ReactNode;
  /** For what is around it. `scroll` is the box that scrolls, `scrollbar` its bar, `empty` the line for an empty list. */
  classNames?: ClassNames<"scroll" | "scrollbar" | "empty">;
};

/** The news, newest first. Give each item a `key`: a new one comes out from under the bell and moves the others down. */
function NotificationBellList({ empty, className, classNames, children, ...props }: NotificationBellListProps) {
  const calm = useReducedMotion();
  const { labels } = useNotificationBell();
  const items = React.Children.toArray(children).filter(React.isValidElement);
  const smooth = { duration: calm ? 0 : 0.42, ease: [0.3, 0, 0.1, 1] as [number, number, number, number] };
  const folded = { height: 0, opacity: 0 };
  return (
    <Scroll classNames={classNames}>
      <ul data-slot="notification-bell-list" className={cn("px-2 pb-2", className)} {...props}>
        <AnimatePresence initial={false}>
          {items.map((item) => (
            <motion.li key={item.key} className="overflow-clip" initial={folded} animate={{ height: "auto", opacity: 1 }} exit={folded} transition={smooth}>{item}</motion.li>
          ))}
          {!items.length && <motion.li key="empty" className="overflow-clip" initial={folded} animate={{ height: "auto", opacity: 1 }} exit={folded} transition={smooth}><div data-slot="notification-bell-empty" className={cn("px-3 pt-3 pb-6 text-center text-[15px] text-muted-foreground", classNames?.empty)}>{empty ?? labels.empty}</div></motion.li>}
        </AnimatePresence>
      </ul>
    </Scroll>
  );
}

const GAP = 6; // px between the scrollbar and the ends of the list

/** Scrolls, and shows it: a slim bar that is there as long as there is more to see. It stretches when you go fast, and you can drag it. */
function Scroll({ classNames, children }: Pick<NotificationBellListProps, "classNames" | "children">) {
  const calm = useReducedMotion();
  const box = React.useRef<HTMLDivElement>(null), bar = React.useRef<HTMLSpanElement>(null), frame = React.useRef(0);
  const tail = React.useRef<Soft>(soft()), grip = React.useRef<{ y: number; top: number } | null>(null);

  const wake = React.useCallback(() => {
    if (frame.current) return;
    let last = performance.now();
    const tick = (now: number) => {
      frame.current = 0;
      const view = box.current, thumb = bar.current;
      if (!view || !thumb) return;
      const { scrollTop, scrollHeight, clientHeight } = view, more = scrollHeight - clientHeight, track = clientHeight - 2 * GAP, dt = Math.min(0.034, Math.max(0.001, (now - last) / 1000));
      last = now;
      const size = Math.max(36, (clientHeight / Math.max(1, scrollHeight)) * track), at = more > 1 ? Math.min(1, Math.max(0, scrollTop / more)) * (track - size) : 0;
      // Its far end comes along a little later, so it gets longer the faster you go.
      const off = calm ? 0 : glide(tail.current, at, 16, dt);
      if (calm) tail.current = soft(at);
      const from = Math.max(Math.min(at, tail.current.at), at - 48), to = Math.min(Math.max(at, tail.current.at), at + 48) + size;
      thumb.style.transform = `translateY(${(GAP + from).toFixed(2)}px)`; thumb.style.height = `${(to - from).toFixed(2)}px`;
      thumb.toggleAttribute("data-more", more > 1);
      // The news fades out only at an end where there is more.
      view.style.setProperty("--above", `${Math.min(20, Math.max(0, scrollTop))}px`); view.style.setProperty("--below", `${Math.min(36, Math.max(0, more - scrollTop))}px`);
      if (off > 0.2) frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  }, [calm]);
  React.useEffect(() => {
    const watch = new ResizeObserver(wake);
    watch.observe(box.current!); watch.observe(box.current!.firstElementChild!);
    return () => { watch.disconnect(); cancelAnimationFrame(frame.current); frame.current = 0; };
  }, [wake]);

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        ref={box} data-slot="notification-bell-scroll" onScroll={wake}
        className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain [mask-image:linear-gradient(transparent,#000_var(--above,0px),#000_calc(100%-var(--below,0px)),transparent)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden", classNames?.scroll)}
      >{children}</div>
      <span
        ref={bar} aria-hidden
        className="group/bar pointer-events-none absolute right-0 top-0 w-3.5 cursor-grab touch-none opacity-0 transition-opacity duration-200 active:cursor-grabbing data-more:pointer-events-auto data-more:opacity-100"
        onPointerDown={(e) => { if (e.button) return; e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); grip.current = { y: e.clientY, top: box.current!.scrollTop }; }}
        onPointerMove={(e) => {
          const view = box.current!, track = view.clientHeight - 2 * GAP, size = Math.max(36, (view.clientHeight / view.scrollHeight) * track);
          if (grip.current) view.scrollTop = grip.current.top + ((e.clientY - grip.current.y) * (view.scrollHeight - view.clientHeight)) / Math.max(1, track - size) / scaleOf(view);
        }}
        onPointerUp={() => { grip.current = null; }} onPointerCancel={() => { grip.current = null; }}
      >
        <span data-slot="notification-bell-scrollbar" className={cn("absolute inset-y-0 right-1 w-1 rounded-full bg-foreground/20 transition-[width,background-color] duration-150 group-hover/bar:w-1.5 group-hover/bar:bg-foreground/35 group-active/bar:w-1.5 group-active/bar:bg-foreground/50", classNames?.scrollbar)} />
      </span>
    </div>
  );
}

type NotificationBellItemProps = Omit<React.ComponentProps<"button">, "title"> & {
  unread?: boolean;
  /** When it happened, in your own words, such as "2 min". */
  time?: React.ReactNode;
  classNames?: ClassNames<"dot" | "text" | "time">;
};

/** One piece of news. Its children are the text. */
function NotificationBellItem({ unread = false, time, className, classNames, children, ...props }: NotificationBellItemProps) {
  const { labels } = useNotificationBell();
  return (
    <button
      type="button" data-slot="notification-bell-item" data-unread={unread || undefined}
      className={cn("flex w-full cursor-pointer items-start gap-3 rounded-[14px] px-3 py-2.5 text-left text-[15px] leading-snug text-muted-foreground outline-none transition-colors hover:bg-foreground/5 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset data-unread:text-foreground", className)}
      {...props}
    >
      <span className="grid h-5 w-2 shrink-0 place-items-center">
        <i aria-hidden data-slot="notification-bell-dot" className={cn("size-2 rounded-full bg-(--news) transition-transform duration-300", classNames?.dot, !unread && "scale-0")} />
      </span>
      <span data-slot="notification-bell-text" className={cn("min-w-0 flex-1 [overflow-wrap:anywhere]", classNames?.text)}>{unread && <span className="sr-only">{labels.unread} </span>}{children}</span>
      {time && <span data-slot="notification-bell-time" className={cn("shrink-0 text-[13px] leading-5 text-muted-foreground tabular-nums", classNames?.time)}>{time}</span>}
    </button>
  );
}

const NotificationBell = Object.assign(NotificationBellRoot, {
  Button: NotificationBellButton, Panel: NotificationBellPanel, Header: NotificationBellHeader, Title: NotificationBellTitle,
  Action: NotificationBellAction, List: NotificationBellList, Item: NotificationBellItem,
});

export {
  NotificationBell, NotificationBellButton, NotificationBellPanel, NotificationBellHeader, NotificationBellTitle, NotificationBellAction, NotificationBellList, NotificationBellItem,
  type NotificationBellLabels,
};

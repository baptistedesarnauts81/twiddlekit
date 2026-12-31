"use client";

import * as React from "react";
import { useInView, useReducedMotion } from "motion/react";

import { cn } from "@/lib/utils";
import { withLabels, write, type ClassNames, type Label } from "@/registry/default/lib/twiddlekit";

type LinkMenderLabels = {
  /** Where the link was, when that is known and when it isn't. */
  from: Label<{ from: string }>;
  unknown: string;
  /** Under the link: before, while it is sent, and once it is. */
  hint: string;
  sending: string;
  mended: string;
  /** The button that does the same as the thread, and what it turns into: the way back to where the link was. */
  mend: string;
  back: string;
  /** Shown when `onMend` fails without a message of its own. */
  failed: string;
};
const LABELS: LinkMenderLabels = {
  from: "The link on {from} is hanging by a thread.", unknown: "This link is hanging by a thread.",
  hint: "Pull the thread to report it.", sending: "Sending the report", mended: "Mended. Thanks for telling us.", mend: "Report the broken link", back: "Take me back", failed: "That didn't go through. Try again.",
};

/** The page the broken link is on. */
type LinkMenderFrom = { href: string; title: string };
type LinkMenderContextValue = {
  /** Null until the browser has told which address it is. */
  address: string | null;
  from: LinkMenderFrom | null;
  status: "broken" | "sending" | "mended";
  error: string | null;
  /** Runs once the two halves are together. */
  mend: () => void;
  /** Pulls the thread for whoever presses the button. */
  pullRef: React.RefObject<(() => void) | null>;
  words: LinkMenderLabels;
};
const LinkMenderContext = React.createContext<LinkMenderContextValue | null>(null);

function useLinkMender() {
  const context = React.useContext(LinkMenderContext);
  if (!context) throw new Error("LinkMender parts must be placed inside <LinkMender>.");
  return context;
}

const useIsoLayoutEffect = typeof window === "undefined" ? React.useEffect : React.useLayoutEffect;
const decoded = (path: string) => { try { return decodeURI(path); } catch { return path; } };
const listen = () => () => {};
type Visited = { currentEntry?: { index: number } | null; entries: () => { url: string | null }[] };
/** The page before this one. A router that changes pages by itself leaves `document.referrer` as it was, so that only counts for the address the browser really loaded. */
const cameFrom = () => {
  const visited = (window as unknown as { navigation?: Visited }).navigation, before = (visited?.currentEntry?.index ?? 0) - 1, loaded = performance.getEntriesByType("navigation")[0]?.name;
  return (before >= 0 && visited!.entries()[before]?.url) || (!loaded || new URL(loaded).pathname === window.location.pathname ? document.referrer : "");
};

type LinkMenderProps = React.ComponentProps<"div"> & {
  /** The address that doesn't exist. Leave it out on your 404 page: it is read from the browser. */
  address?: string;
  /** The page the link is on. Without it, the page the visitor came from, if the browser tells. `null` for none. */
  from?: LinkMenderFrom | null;
  /** Tells you about the broken link. Return a promise, and the thread waits for it. Throw an error, and it comes loose again. */
  onMend?: (link: { address: string; from: string | null }) => void | Promise<void>;
  labels?: Partial<LinkMenderLabels>;
};

/** A broken link that hangs by a thread. Pull the thread to put it back together, and the owner of the site knows about it. */
function LinkMenderRoot({ address, from, onMend, labels, className, ...props }: LinkMenderProps) {
  const here = React.useSyncExternalStore(listen, () => decoded(window.location.pathname), () => null), referrer = React.useSyncExternalStore(listen, cameFrom, () => "");
  const [status, setStatus] = React.useState<LinkMenderContextValue["status"]>("broken"), [error, setError] = React.useState<string | null>(null);
  const pullRef = React.useRef<(() => void) | null>(null), sending = React.useRef<string | null>(null), words = withLabels(LABELS, labels), path = address === undefined ? here : decoded(address);
  const [last, setLast] = React.useState(path);
  if (last !== path) { setLast(path); setStatus("broken"); setError(null); }
  const page = from === undefined ? (referrer ? { href: referrer, title: decoded(referrer.replace(/^https?:\/\/(www\.)?/, "").replace(/[?#].*$/, "").replace(/\/$/, "")) } : null) : from;
  const latest = React.useRef(path);
  useIsoLayoutEffect(() => { latest.current = path; });
  const mend = async () => {
    if (path === null || sending.current === path || status === "mended") return;
    sending.current = path; setError(null); setStatus("sending");
    let failed: string | null = null;
    try { await onMend?.({ address: path, from: page?.href ?? null }); } catch (reason) { failed = (reason instanceof Error && reason.message) || words.failed; }
    if (sending.current === path) sending.current = null;
    if (latest.current !== path) return; // another address by now, with a thread of its own
    setError(failed); setStatus(failed === null ? "mended" : "broken");
  };
  return (
    <LinkMenderContext.Provider value={{ address: path, from: page, status, error, mend: () => void mend(), pullRef, words }}>
      <div data-slot="link-mender" data-status={status} className={cn("@container w-full max-w-[440px] text-center text-foreground [--done:var(--sale)] [--thread:var(--visitor)]", className)} {...props} />
    </LinkMenderContext.Provider>
  );
}

/** Where the broken link is, with the way back there. */
function LinkMenderSource({ className, classNames, children, ...props }: React.ComponentProps<"p"> & { classNames?: ClassNames<"link"> }) {
  const { from, words } = useLinkMender();
  const [before, after] = from ? write(words.from, { from: "\u0000" }).split("\u0000") : [words.unknown];
  return (
    <p data-slot="link-mender-source" className={cn("text-balance text-[17px] leading-7 text-muted-foreground [overflow-wrap:anywhere]", className)} {...props}>
      {children ?? <>{before}{from && <a href={from.href} data-slot="link-mender-source-link" className={cn("rounded-sm font-medium text-foreground underline decoration-1 underline-offset-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50", classNames?.link)}>{from.title}</a>}{after}</>}
    </p>
  );
}

/* ---------- the link ---------- */

const HANG = 38, CORD = 32, RING = 16; // px: the thread the half hangs by, the end with the ring at rest, and the ring
const G = 1500; // px per second squared: at this size, a letter is about as tall as a thumb
const LEAN = 0.3, TILT = 0.15; // how the half hangs at rest: the thread leans a little, and the half a little less
const PARTS = 9;
const between = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const smooth = (t: number) => { const s = between(t, 0, 1); return s * s * (3 - 2 * s); };
const n = (v: number) => v.toFixed(2);

type Point = { x: number; y: number; px: number; py: number };
type Swing = { at: number; speed: number };
type World = {
  /** Where the thread starts and where the link broke, how long the loose half is, and what there is under the letters. */
  x0: number; x1: number; y: number; long: number;
  /** Until it breaks for the first time. From 0 to 1, the crack opens just before. */
  whole: boolean; breaking: boolean; crack: number;
  /** How much thread the half hangs by, how fast that grows, and the same without the shaking of a hand. */
  out: number; fall: number; pace: number;
  lean: Swing; tilt: Swing;
  cord: Point[];
  hand: { x: number; y: number } | null;
  /** A pull without a hand: when it began, how far it goes, and how long it takes. */
  pull: { since: number; far: number; time: number } | null;
  /** From 0 to 1: the end of the thread is wound up and knotted. */
  knot: number;
  still: number;
};

type LinkMenderLinkProps = Omit<React.ComponentProps<"div">, "children"> & {
  /** For what is inside: `half` is each half of the address, `thread` all of the thread, `ring` its end. */
  classNames?: ClassNames<"half" | "thread" | "ring">;
};

/** The broken address, and the thread that pulls it back together. */
function LinkMenderLink({ ref, className, classNames, ...props }: LinkMenderLinkProps) {
  const { address, status, mend, pullRef } = useLinkMender(), calm = useReducedMotion();
  const stage = React.useRef<HTMLDivElement>(null), left = React.useRef<HTMLSpanElement>(null), right = React.useRef<HTMLSpanElement>(null), whole = React.useRef<HTMLSpanElement>(null);
  const thread = React.useRef<SVGPathElement>(null), cord = React.useRef<SVGPathElement>(null), ring = React.useRef<SVGGElement>(null), knot = React.useRef<SVGPathElement>(null);
  const world = React.useRef<World | null>(null), frame = React.useRef(0), grip = React.useRef<{ pointer: number; dx: number; dy: number } | null>(null);
  const [room, setRoom] = React.useState(Infinity), [held, setHeld] = React.useState(false), seen = useInView(stage, { amount: 0.6, once: true });
  React.useImperativeHandle(ref, () => stage.current!, []);
  const letters = [...(address ?? "")], shown = letters.length > room ? ["…", ...letters.slice(letters.length - room + 1)] : letters, cut = Math.ceil(shown.length / 2);
  const latest = React.useRef({ status, calm: !!calm, mend });
  useIsoLayoutEffect(() => { latest.current = { status, calm: !!calm, mend }; });

  const draw = React.useCallback(() => {
    const w = world.current!, x2 = w.x1 + Math.sin(w.lean.at) * w.out + w.crack * 1.8, y2 = w.y + Math.cos(w.lean.at) * w.out, turn = w.tilt.at * smooth(w.out / 16) + w.crack * 0.022;
    right.current!.style.transform = w.out + w.crack < 0.02 ? "" : `translate(${n(x2 - w.x1)}px, ${n(y2 - w.y)}px) rotate(${n(turn * 57.2958)}deg)`;
    thread.current!.setAttribute("d", `M${n(w.x0)} ${n(w.y)}H${n(w.x1)}L${n(x2)} ${n(y2)}l${n(Math.cos(turn) * w.long)} ${n(Math.sin(turn) * w.long)}`);
    let d = `M${n(w.cord[0]!.x)} ${n(w.cord[0]!.y)}`;
    for (let i = 1; i < PARTS; i++) { const a = w.cord[i]!, b = w.cord[i + 1]!, last = i === PARTS - 1; d += `Q${n(a.x)} ${n(a.y)} ${n(last ? b.x : (a.x + b.x) / 2)} ${n(last ? b.y : (a.y + b.y) / 2)}`; }
    cord.current!.setAttribute("d", d);
    const end = w.cord[PARTS]!, size = 1 - smooth(w.knot * 1.4);
    ring.current!.setAttribute("transform", `translate(${n(end.x)} ${n(end.y)}) scale(${n(size)})`);
    ring.current!.style.visibility = size < 0.02 ? "hidden" : "";
    knot.current!.setAttribute("transform", `translate(${n(w.x0)} ${n(w.y)}) scale(${n(smooth(w.knot * 1.6 - 0.6))})`);
    stage.current!.dataset.ready = "";
  }, []);

  /** One moment. True once everything is still. */
  const step = React.useCallback((dt: number, now: number) => {
    const w = world.current!, { status, mend } = latest.current, fixed = status !== "broken", first = w.cord[0]!, end = w.cord[PARTS]!, had = w.out;
    let at = w.hand;
    if (w.pull) {
      // It goes out to the side and takes the thread along. A small pull comes back the same way.
      const t = (now - w.pull.since) / w.pull.time, all = w.pull.far > HANG, go = all ? smooth(t) : Math.sin(Math.PI * between(t, 0, 1)) ** 2, side = all ? 1.2 * smooth(t * 1.3) : 0.9 * go, far = CORD + w.pull.far * go;
      if (t >= 1 && !all) w.pull = null; else at = { x: w.x0 - Math.sin(side) * far, y: w.y + Math.cos(side) * far };
    }
    // Before it breaks, the crack opens slowly.
    if (w.breaking) { w.crack = Math.min(1, w.crack + dt / 0.34); if (w.crack === 1) { w.breaking = w.whole = false; } } else w.crack = Math.max(0, w.crack - dt / 0.25);
    // The hand takes thread out on one side, and what hangs on the other side comes up by as much.
    const taken = at ? between(Math.hypot(at.x - w.x0, at.y - w.y) - CORD, 0, HANG) : 0, down = fixed || w.whole ? 0 : HANG - taken;
    if (w.out > down) { w.out = fixed ? Math.max(0, w.out - 170 * dt) : down; w.fall = 0; }
    // The thread runs through under the letters, so it brakes the fall and catches it.
    else if (w.out < down) { w.fall = Math.min(w.fall + 1250 * dt, Math.sqrt(2 * 1350 * (down - w.out)) + 14); w.out = Math.min(down, w.out + w.fall * dt); if (w.out === down) w.fall = 0; }
    // The half is a stick held at one end. Its other end falls on when the thread catches it, and the longer it is, the slower it turns.
    const was = w.pace, long = Math.max(w.long, 90), stiff = (1.5 * G) / (long * TILT);
    w.pace += ((w.out - had) / dt - w.pace) * (1 - Math.exp(-dt * 60));
    w.tilt.speed += ((1.5 * (G - between((w.pace - was) / dt, -2600, 2600))) / long - stiff * w.tilt.at - 0.95 * Math.sqrt(stiff) * w.tilt.speed) * dt; w.tilt.at = between(w.tilt.at + w.tilt.speed * dt, -0.2, 0.5);
    w.lean.speed += ((-G / Math.max(w.out, 14)) * 0.55 * Math.sin(w.lean.at - LEAN) - w.lean.speed * 5) * dt; w.lean.at += w.lean.speed * dt;
    if (status === "mended") w.knot = Math.min(1, w.knot + dt / 0.5); else w.knot = Math.max(0, w.knot - dt / 0.3);

    // The end with the ring: a thread of a given length, with a weight on it.
    const length = Math.max(0.5, (CORD + HANG - w.out) * (1 - smooth(w.knot))), part = length / PARTS;
    first.x = w.x0; first.y = w.y;
    for (const one of w.cord.slice(1)) { const vx = (one.x - one.px) * 0.992, vy = (one.y - one.py) * 0.992; one.px = one.x; one.py = one.y; one.x += vx; one.y += vy + G * dt * dt; }
    if (at) {
      const far = Math.hypot(at.x - w.x0, at.y - w.y) || 1, most = Math.min(1, length / far);
      end.x = w.x0 + (at.x - w.x0) * most; end.y = w.y + (at.y - w.y) * most;
      end.px = end.x; end.py = end.y; // let go of, it falls from where it is
    }
    for (let i = 0; i < 24; i++) for (let j = 0; j < PARTS; j++) {
      const a = w.cord[j]!, b = w.cord[j + 1]!, dx = b.x - a.x, dy = b.y - a.y, far = Math.hypot(dx, dy), off = (far - part) / far;
      if (far <= part) continue; // a thread can pull, but not push
      const ma = j === 0 ? 0 : 1, mb = j + 1 === PARTS ? (at ? 0 : 0.12) : 1, all = ma + mb || 1;
      a.x += dx * off * (ma / all); a.y += dy * off * (ma / all); b.x -= dx * off * (mb / all); b.y -= dy * off * (mb / all);
    }
    if (!fixed && w.out < 4 && at) { // close enough: the rest goes by itself
      w.pull = null; if (w.hand) { w.hand = null; grip.current = null; setHeld(false); } latest.current.status = "sending"; mend(); }
    const busy = Math.abs(w.lean.speed) + Math.abs(w.tilt.speed) + Math.abs(w.fall) * 0.1 + Math.hypot(end.x - end.px, end.y - end.py) * 2;
    w.still = busy < 0.03 && !at ? w.still + dt : 0;
    return w.still > 0.25 && (w.knot === 0 || w.knot === 1) && !w.crack && (fixed || w.whole ? w.out === 0 : w.out === HANG);
  }, []);

  /** Runs until everything hangs still, then stops by itself. */
  const wake = React.useCallback(() => {
    if (!world.current || !right.current) return; // a timer can come in just after it has left the page
    world.current.still = 0;
    if (frame.current) return;
    let last = performance.now();
    const tick = (now: number) => {
      const time = between((now - last) / 1000, 0, 0.034), parts = Math.max(1, Math.round(time / 0.004));
      last = Math.max(last, now);
      let still = false;
      if (time > 0) for (let i = 0; i < parts; i++) still = step(time / parts, now);
      if (latest.current.calm && !world.current!.hand) { settle(world.current!, latest.current.status); still = true; }
      draw();
      frame.current = still ? 0 : requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  }, [draw, step]);

  const text = shown.join("");
  useIsoLayoutEffect(() => {
    const box = stage.current!;
    const measure = () => {
      const wide = whole.current!.offsetWidth, all = letters.length, space = box.clientWidth - 96;
      setRoom(wide > space && all ? Math.max(6, Math.floor((all * space) / wide) - 1) : Infinity);
      if (!text || !left.current) return;
      const x0 = left.current.offsetLeft, x1 = right.current!.offsetLeft, y = left.current.offsetTop + left.current.offsetHeight, long = right.current!.offsetWidth, w = world.current;
      if (w) {
        const dx = x0 - w.x0, dy = y - w.y;
        for (const one of w.cord) { one.x += dx; one.px += dx; one.y += dy; one.py += dy; }
        Object.assign(w, { x0, x1, y, long });
      } else {
        // It starts as a whole link with a loose thread, and breaks once someone can see it.
        const cord = Array.from({ length: PARTS + 1 }, (_, i) => ({ x: x0, y: y + ((CORD + HANG) * i) / PARTS, px: x0, py: y + ((CORD + HANG) * i) / PARTS }));
        world.current = { x0, x1, y, long, whole: true, breaking: false, crack: 0, out: 0, fall: 0, pace: 0, lean: { at: 0.02, speed: 0 }, tilt: { at: 0, speed: 0 }, cord, hand: null, pull: null, knot: 0, still: 0 };
      }
      draw();
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(box); watch.observe(whole.current!);
    return () => watch.disconnect();
  }, [text, letters.length, draw]);

  const ready = seen && text !== "";
  React.useEffect(() => {
    if (!ready) return;
    if (status !== "broken" || latest.current.calm) { wake(); return; }
    const w = world.current!;
    if (!w.whole) { wake(); return; } // it came loose again
    let timer = window.setTimeout(() => {
      w.breaking = true; wake();
      // A small pull shows what the ring does.
      timer = window.setTimeout(() => { if (!w.hand && !w.pull && latest.current.status === "broken") { w.pull = { since: performance.now(), far: 12, time: 1300 }; wake(); } }, 2200);
    }, 450);
    return () => window.clearTimeout(timer);
  }, [ready, status, wake]);
  React.useEffect(() => {
    pullRef.current = () => {
      const w = world.current;
      if (!w || latest.current.calm) { latest.current.mend(); return; }
      if (w.hand || latest.current.status !== "broken") return;
      w.pull = { since: performance.now(), far: HANG + 4, time: 700 }; wake();
    };
    return () => { pullRef.current = null; };
  }, [pullRef, wake]);
  useIsoLayoutEffect(() => {
    // A finger on the ring pulls in any direction. Anywhere else on the link, up and down still scrolls the page.
    const end = ring.current!, still = (e: TouchEvent) => { if (e.cancelable) e.preventDefault(); };
    end.addEventListener("touchmove", still, { passive: false });
    return () => { end.removeEventListener("touchmove", still); cancelAnimationFrame(frame.current); frame.current = 0; };
  }, []);

  const place = (e: React.PointerEvent) => { const box = stage.current!.getBoundingClientRect(); return { x: ((e.clientX - box.left) * stage.current!.offsetWidth) / box.width, y: ((e.clientY - box.top) * stage.current!.offsetHeight) / box.height }; };
  const release = (e: React.PointerEvent) => { if (grip.current?.pointer !== e.pointerId) return; grip.current = null; world.current!.hand = null; setHeld(false); wake(); };
  const loose = status === "broken";
  return (
    <div
      ref={stage} data-slot="link-mender-link" data-status={status} data-held={held || undefined}
      className={cn("group/link relative mt-2 h-[calc(clamp(1.125rem,10.5cqi-.7rem,2.25rem)*2.3+74px)] touch-pan-y select-none text-[clamp(1.125rem,10.5cqi-.7rem,2.25rem)] font-semibold tracking-[-.02em] [-webkit-tap-highlight-color:transparent] [-webkit-touch-callout:none]", loose && "cursor-grab data-held:cursor-grabbing", className)}
      onPointerDown={(e) => {
        const w = world.current;
        if (e.button || !w || !loose || grip.current || w.out < 1) return;
        const at = place(e), end = w.cord[PARTS]!;
        e.currentTarget.setPointerCapture(e.pointerId);
        grip.current = { pointer: e.pointerId, dx: end.x - at.x, dy: end.y - at.y };
        w.pull = null; w.hand = { x: end.x, y: end.y }; setHeld(true); wake();
      }}
      onPointerMove={(e) => {
        const w = world.current;
        if (!w || !loose) return;
        const at = place(e);
        if (grip.current?.pointer === e.pointerId) { w.hand = { x: at.x + grip.current.dx, y: at.y + grip.current.dy }; wake(); return; }
        // Whoever brushes past the half gives it a push.
        if (e.pointerType === "mouse" && !calm && w.out === HANG && at.x > w.x1 && at.x < w.x1 + w.long + 20 && at.y > w.y - 6 && at.y < w.y + HANG + 16 && Math.abs(e.movementX) > 1) { w.lean.speed = between(w.lean.speed + e.movementX * 0.03, -2.4, 2.4); w.tilt.speed = between(w.tilt.speed - e.movementY * 0.03, -1.6, 1.6); wake(); }
      }}
      onPointerUp={release} onPointerCancel={release}
      {...props}
    >
      <span className="sr-only">{address}</span>
      <span ref={whole} aria-hidden className="invisible absolute start-0 top-0 whitespace-pre">{address}</span>
      <span aria-hidden dir="ltr" className={cn("absolute inset-x-0 top-0 flex justify-center leading-[1.3]", room === Infinity && "overflow-clip [overflow-clip-margin:200px]")}>
        <span ref={left} data-slot="link-mender-half" className={cn("block whitespace-pre pb-[.06em]", classNames?.half)}>{shown.slice(0, cut).join("")}</span>
        <span ref={right} data-slot="link-mender-half" className={cn("block origin-bottom-left whitespace-pre pb-[.06em]", classNames?.half)}>{shown.slice(cut).join("")}</span>
      </span>
      <svg aria-hidden className={cn("pointer-events-none absolute inset-0 size-full overflow-visible stroke-(--thread) opacity-0 transition-[stroke] duration-500 group-data-ready/link:opacity-100 group-data-[status=mended]/link:stroke-(--done)", classNames?.thread)} fill="none" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <path ref={thread} data-slot="link-mender-thread" /><path ref={cord} data-slot="link-mender-cord" />
        <path ref={knot} data-slot="link-mender-knot" d="M-1 1.5C-4.5 2.5 -7 5.5 -7 9.5M1.6 0A1.6 1.6 0 1 1 1.6 -.1" strokeWidth="2.5" />
        <g ref={ring} data-slot="link-mender-ring" className={cn("pointer-events-auto touch-none fill-(--thread) stroke-none", classNames?.ring)}>
          <circle r="24" className="fill-transparent" /><circle r={RING} className="transition-[r] duration-200 group-data-held/link:[r:18px]" />
          <path d="M-3.5 -4.5L-8 0L-3.5 4.5M3.5 -4.5L8 0L3.5 4.5" className="fill-none stroke-white" strokeWidth="2" />
        </g>
      </svg>
    </div>
  );
}

/** Where everything ends up, for people who asked for less motion. */
function settle(w: World, status: LinkMenderContextValue["status"]) {
  const broken = status === "broken";
  Object.assign(w, { whole: false, breaking: false, crack: 0, pace: 0, out: broken ? HANG : 0, fall: 0, lean: { at: LEAN, speed: 0 }, tilt: { at: TILT, speed: 0 }, pull: null, knot: broken ? 0 : 1 });
  w.cord.forEach((one, i) => { one.x = one.px = w.x0; one.y = one.py = w.y + (broken ? (CORD * i) / PARTS : 0); });
}

/** A button that pulls the thread. Afterwards it leads back to where the link was, if that is known. Children replace its first words. */
function LinkMenderButton({ className, children, onClick, ...props }: React.ComponentProps<"button">) {
  const { status, from, pullRef, mend, words } = useLinkMender(), over = status === "mended", link = React.useRef<HTMLAnchorElement>(null), pressed = React.useRef(false);
  // The button makes way for a link, which takes over the place of whoever goes through the page by keyboard.
  useIsoLayoutEffect(() => { if (over && pressed.current && document.activeElement === document.body) link.current?.focus({ preventScroll: true }); if (over) pressed.current = false; }, [over]);
  const look = cn("mt-4 inline-grid h-12 cursor-pointer place-items-center rounded-xl bg-primary px-5 text-base font-medium text-primary-foreground outline-none transition-[opacity,visibility] duration-300 focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-disabled:cursor-default aria-disabled:opacity-40", over && !from && "invisible opacity-0", className);
  if (over && from) return <a ref={link} id={props.id} style={props.style} href={from.href} data-slot="link-mender-button" className={look}>{words.back}</a>;
  return (
    <button
      type="button" data-slot="link-mender-button" aria-disabled={status !== "broken" || undefined} className={look}
      onClick={(e) => { onClick?.(e); if (e.defaultPrevented || status !== "broken") return; pressed.current = true; if (pullRef.current) pullRef.current(); else mend(); }}
      {...props}
    >{children ?? words.mend}</button>
  );
}

/** What happens to the report. Children replace the hint. */
function LinkMenderNote({ className, children, ...props }: React.ComponentProps<"p">) {
  const { status, error, words } = useLinkMender();
  return (
    <p role="status" data-slot="link-mender-note" data-failed={!!error || undefined} className={cn("min-h-7 text-balance text-[17px] leading-7 text-muted-foreground data-failed:text-[color-mix(in_oklab,var(--destructive)_85%,var(--foreground))]", className)} {...props}>
      {error ?? (status === "broken" ? children ?? words.hint : words[status])}
    </p>
  );
}

const LinkMender = Object.assign(LinkMenderRoot, { Source: LinkMenderSource, Link: LinkMenderLink, Note: LinkMenderNote, Button: LinkMenderButton });

export { LinkMender, LinkMenderSource, LinkMenderLink, LinkMenderNote, LinkMenderButton, type LinkMenderLabels };

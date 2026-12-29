"use client";

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

import { cn } from "@/lib/utils";
import { withLabels, write, type ClassNames, type Label } from "@/registry/default/lib/twiddlekit";

type MoodLineLabels = {
  /** What stands under the line until someone bends it. */
  empty: string;
  /** What stands there once it is sent. */
  sent: string;
  /** The line, for screen readers, when there is no `MoodLine.Question`. */
  line: string;
  /** The answer, for screen readers. */
  answer: Label<{ mood: string; place: number; total: number }>;
  /** The comment, for screen readers, and what stands in it while it is empty. */
  comment: string;
  placeholder: string;
  /** The button, and what it says while it sends. */
  send: string;
  sending: string;
  /** Shown when `onSend` fails without a message of its own. */
  failed: string;
};
const LABELS: MoodLineLabels = {
  empty: "Bend the line", sent: "Thank you", line: "Your mood", answer: "{mood}, {place} of {total}",
  comment: "Comment", placeholder: "Anything to add?", send: "Send", sending: "Sending", failed: "That didn't go through. Try again.",
};
const useIsoLayoutEffect = typeof window === "undefined" ? React.useEffect : React.useLayoutEffect;
const MOODS = ["Awful", "Not great", "Okay", "Good", "Love it"];

type MoodLineContextValue = {
  /** From 1, the first of `moods`. Undefined until there is an answer. */
  value: number | undefined;
  choose: (value: number) => void;
  moods: string[];
  comment: string;
  setComment: (comment: string) => void;
  status: "open" | "sending" | "sent";
  error: string | null;
  send: () => void;
  disabled: boolean;
  wordRef: React.RefObject<HTMLParagraphElement | null>;
  id: string;
  words: MoodLineLabels;
};
const MoodLineContext = React.createContext<MoodLineContextValue | null>(null);

function useMoodLine() {
  const context = React.useContext(MoodLineContext);
  if (!context) throw new Error("MoodLine parts must be placed inside <MoodLine>.");
  return context;
}

type MoodLineProps = Omit<React.ComponentProps<"div">, "defaultValue"> & {
  /** The answer, from 1. Set it together with `onValueChange` to control it yourself. */
  value?: number;
  defaultValue?: number;
  onValueChange?: (value: number) => void;
  /** The answers, from the deepest frown to the widest smile. */
  moods?: string[];
  /** Runs when someone presses `MoodLine.Send`. Return a promise, and the line waits for it. Throw an error to show its message. */
  onSend?: (answer: { value: number; comment: string }) => void | Promise<void>;
  disabled?: boolean;
  /** Sends the answer along with a form. */
  name?: string;
  labels?: Partial<MoodLineLabels>;
};

/** One line to say how it was: bend it into a smile or a frown. */
function MoodLineRoot({ ref, value, defaultValue, onValueChange, moods = MOODS, onSend, disabled = false, name, labels, className, children, ...props }: MoodLineProps) {
  const [own, setOwn] = React.useState(defaultValue), [comment, setComment] = React.useState("");
  const [status, setStatus] = React.useState<MoodLineContextValue["status"]>("open"), [error, setError] = React.useState<string | null>(null);
  const box = React.useRef<HTMLDivElement>(null), wordRef = React.useRef<HTMLParagraphElement>(null), busy = React.useRef(false), id = React.useId();
  React.useImperativeHandle(ref, () => box.current!, []);
  // A page that keeps the answer itself can also take it away again.
  const [given, setGiven] = React.useState(value);
  if (given !== value) { setGiven(value); if (value === undefined) setOwn(undefined); }
  const now = value ?? own, words = withLabels(LABELS, labels);
  const send = async () => {
    if (now === undefined || busy.current || status !== "open") return;
    busy.current = true;
    setStatus("sending"); setError(null);
    try {
      await onSend?.({ value: now, comment: comment.trim() });
      // The button goes away, so the focus moves to the thanks.
      if (box.current?.contains(document.activeElement)) wordRef.current?.focus({ preventScroll: true });
      setStatus("sent");
    } catch (reason) {
      setStatus("open"); setError(reason instanceof Error && reason.message ? reason.message : words.failed);
    }
    busy.current = false;
  };
  useIsoLayoutEffect(() => {
    const root = box.current!;
    if (status !== "sent") { root.style.removeProperty("--sink"); return; }
    const all = root.getBoundingClientRect(), end = (root.querySelector("[data-slot=mood-line-note-thanks]") ?? wordRef.current)?.getBoundingClientRect();
    if (end) root.style.setProperty("--sink", `${Math.max(0, (all.bottom - end.bottom) / 2 / (all.width / root.offsetWidth || 1)).toFixed(1)}px`);
  }, [status]);
  const context: MoodLineContextValue = {
    value: now, moods, comment, setComment, status, error, send, disabled, wordRef, id, words,
    choose: (next) => { if (next === now) return; setOwn(next); onValueChange?.(next); },
  };
  return (
    <MoodLineContext.Provider value={context}>
      <div
        ref={box} data-slot="mood-line" data-status={status} data-disabled={disabled || undefined}
        className={cn("flex w-full max-w-[360px] flex-col items-center text-center text-foreground [--mood-frown:oklch(0.7_0.17_50)] [--mood-smile:var(--sale)] data-disabled:pointer-events-none data-disabled:opacity-50", className)}
        {...props}
      >
        {children}
        {name && now !== undefined && <input type="hidden" name={name} value={now} disabled={disabled} />}
      </div>
    </MoodLineContext.Provider>
  );
}

/** Once it is sent, what is left moves to the middle of the room that the comment and the button leave. */
const sinks = "translate-y-(--sink,0px) transition-[translate] duration-500 ease-[cubic-bezier(.3,0,.1,1)] motion-reduce:transition-none";

function MoodLineQuestion({ className, ...props }: React.ComponentProps<"p">) {
  return <p id={`${useMoodLine().id}question`} data-slot="mood-line-question" className={cn("text-lg font-medium leading-6 text-balance", sinks, className)} {...props} />;
}

/* ---------- the line ---------- */

const WIDTH = 220, HEIGHT = 124, LENGTH = 168, PIECES = 48; // px, and how many pieces the line is made of
const BEND = 2.2; // how far the widest smile turns from one end to the other, in radians
const NEAR = 16; // px around the line where a press takes hold of it
const between = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Glides to where it is sent, and never goes past it. Returns how far it still is. */
type Soft = { at: number; speed: number };
function glide(s: Soft, to: number, hurry: number, dt: number) {
  const off = s.at - to, pull = (s.speed + hurry * off) * dt, left = Math.exp(-hurry * dt);
  s.at = to + (off + pull) * left;
  s.speed = (s.speed - hurry * pull) * left;
  return Math.abs(s.at - to) + Math.abs(s.speed) * 0.02;
}

/** The points of the line around its own middle. It is made of short pieces that each turn a little, so it bends and never stretches. */
function pointsOf(turn: number, lean = 0, done = 0, wave = 0, time = 0) {
  const long = (LENGTH * (1 - 0.42 * done)) / PIECES, points: [number, number][] = [[0, 0]];
  let x = 0, y = 0, midX = 0, midY = 0;
  for (let i = 0; i < PIECES; i++) {
    const s = ((i + 0.5) / PIECES) * 2 - 1, fold = between((s + 0.38) / 0.12, 0, 1);
    // Bent evenly, a bit more on the side that is held. Once it is sent, one fold makes it a tick.
    const bent = (-turn / 2) * (s + lean * (s * s - 1 / 3)) + wave * Math.sin((s * 0.9 - time / 1.3) * Math.PI * 2), tick = 0.82 - fold * 1.74;
    const angle = bent + (tick - bent) * done;
    x += Math.cos(angle) * long; y += Math.sin(angle) * long;
    points.push([x, y]);
    midX += x / (PIECES + 1); midY += y / (PIECES + 1);
  }
  return points.map(([a, b]) => [a - midX, b - midY] as [number, number]);
}
const pathOf = (points: [number, number][], x = 0, y = 0) => points.map((p, i) => `${i ? "L" : "M"}${(p[0] + x + WIDTH / 2).toFixed(2)} ${(p[1] + y + HEIGHT / 2).toFixed(2)}`).join("");

/** How low a place on the line hangs when it is bent this far. Near the ends the middle stays where it is, near the middle the ends do. */
function hangs(s: number, turn: number) {
  const r = LENGTH / (Math.abs(turn) < 1e-4 ? 1e-4 : turn), side = Math.abs(s);
  return side > 0.6 ? r * (Math.cos((turn * Math.max(0.8, side)) / 2) - 1) : r * (Math.cos((turn * side) / 2) - Math.cos(turn / 2));
}
/** The bend that brings this place `by` px lower. */
function bendFor(s: number, turn: number, by: number) {
  const want = hangs(s, turn) + by, way = Math.abs(s) > 0.6 ? -1 : 1;
  let low = -BEND * 1.05, high = BEND * 1.05;
  for (let i = 0; i < 18; i++) { const mid = (low + high) / 2; if ((hangs(s, mid) - want) * way < 0) low = mid; else high = mid; }
  return (low + high) / 2;
}
const bendOf = (value: number | undefined, total: number) => (value === undefined || total < 2 ? 0 : (between((value - 1) / (total - 1), 0, 1) * 2 - 1) * BEND);
const toneOf = (bend: number, ink: number) => ({ "--smile": `${(between(bend / BEND, 0, 1) * 100).toFixed(1)}%`, "--frown": `${(between(-bend / BEND, 0, 1) * 100).toFixed(1)}%`, "--ink": `${(35 + between(ink, 0, 1) * 65).toFixed(1)}%` });

type MoodLineLineProps = React.ComponentProps<"div"> & {
  /** For what is inside: `line` is the line itself. */
  classNames?: ClassNames<"line">;
};

/** The line. Take it anywhere and bend it, or use the arrow keys. */
function MoodLineLine({ ref, className, classNames, onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onPointerLeave, onKeyDown, ...props }: MoodLineLineProps) {
  const { value, choose, moods, status, disabled, id, words } = useMoodLine();
  const calm = useReducedMotion(), total = moods.length;
  const own = React.useRef<HTMLDivElement>(null), line = React.useRef<SVGPathElement>(null);
  React.useImperativeHandle(ref, () => own.current!, []);
  const [first] = React.useState(() => ({ d: pathOf(pointsOf(bendOf(value, total))), tone: toneOf(bendOf(value, total), value === undefined ? 0 : 1) }));
  const [now] = React.useState(() => {
    const still = (at = 0): Soft => ({ at, speed: 0 });
    return { bend: still(bendOf(value, total)), lean: still(), x: still(), y: still(), offX: still(), offY: still(), hover: still(), ink: still(value === undefined ? 0 : 1), done: still(), wave: still(), time: 0 };
  });
  const parts = React.useRef(now), frame = React.useRef(0), hoverTo = React.useRef(0);
  /** The hand: where it is, the piece it holds, and how the line was then. */
  const hand = React.useRef<{ pointer: number; piece: number; from: number; hung: [number, number]; x: number; y: number; far: boolean; before: number | undefined } | null>(null);
  const latest = React.useRef({ value, total, status, calm });

  /** One moment. True once everything is still. */
  const step = React.useCallback((dt: number) => {
    const p = parts.current, { value, total, status, calm } = latest.current, h = hand.current;
    let moving = 0;
    const go = (s: Soft, to: number, hurry: number, worth = 1) => { if (calm) { s.at = to; s.speed = 0; } else moving = Math.max(moving, glide(s, to, hurry, dt) * worth); };
    go(p.ink, value === undefined && !h ? 0 : 1, 10, 20);
    go(p.done, status === "sent" ? 1 : 0, 9, 60);
    go(p.wave, status === "sending" && !calm ? 0.3 : 0, 7, 60);
    if (p.wave.at > 0.001) { p.time += dt; moving = 9; }
    let points: [number, number][];
    if (h) {
      // The place that is held stays under the hand. After a press beside the line, the line comes to the hand first.
      const s = (h.piece / PIECES) * 2 - 1;
      if (h.far) { go(p.offX, 0, 22); go(p.offY, 0, 22); }
      const x = h.x + p.offX.at, y = h.y + p.offY.at;
      go(p.lean, Math.abs(s) > 0.6 ? Math.sign(s) * 0.22 : 0, 14, 30);
      p.bend = { at: bendFor(s, h.from, y - h.hung[1]), speed: 0 };
      p.hover = { at: 0, speed: 0 };
      points = pointsOf(p.bend.at, p.lean.at);
      const [hx, hy] = points[h.piece], soft = (v: number) => Math.sign(v) * (Math.abs(v) < 18 ? Math.abs(v) : 18 + 8 * (1 - Math.exp(-(Math.abs(v) - 18) / 40)));
      p.x = { at: soft(x - hx), speed: 0 }; p.y = { at: soft(y - hy), speed: 0 };
    } else {
      go(p.bend, bendOf(value, total), 13, 30); go(p.lean, 0, 13, 30); go(p.x, 0, 13); go(p.y, 0, 13); go(p.hover, hoverTo.current, 12, 60);
      points = pointsOf(p.bend.at + p.hover.at, p.lean.at, p.done.at, p.wave.at, p.time);
    }
    line.current!.setAttribute("d", pathOf(points, p.x.at, p.y.at));
    const tone = toneOf(p.bend.at + (BEND - p.bend.at) * p.done.at, p.ink.at);
    for (const [key, text] of Object.entries(tone)) line.current!.style.setProperty(key, text);
    return moving < 0.1;
  }, []);
  /** Runs until everything is still, then stops by itself. */
  const wake = React.useCallback(() => {
    if (frame.current) return;
    let last = performance.now();
    const tick = (time: number) => {
      const still = step(between((time - last) / 1000, 0.001, 0.034));
      last = time;
      frame.current = still && !hand.current ? 0 : requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  }, [step]);
  useIsoLayoutEffect(() => () => { cancelAnimationFrame(frame.current); frame.current = 0; }, []); // with the refs, which are empty a moment before a plain effect ends
  useIsoLayoutEffect(() => { latest.current = { value, total, status, calm }; });
  React.useEffect(() => { wake(); }, [value, total, status, wake]);

  /** The pointer from the middle of the box, also when the page shows it smaller or larger. */
  const pointIn = (e: React.PointerEvent) => {
    const box = own.current!.getBoundingClientRect(), scale = box.width / own.current!.offsetWidth || 1;
    return { x: (e.clientX - box.left - box.width / 2) / scale, y: (e.clientY - box.top - box.height / 2) / scale };
  };
  /** The piece of the line nearest to the pointer. */
  const pieceAt = (x: number, y: number) => {
    const p = parts.current, points = pointsOf(p.bend.at, p.lean.at).map(([a, b]) => [a + p.x.at, b + p.y.at] as [number, number]);
    let piece = 0, far = Infinity;
    points.forEach(([a, b], i) => { const d = Math.hypot(a - x, b - y); if (d < far) { far = d; piece = i; } });
    // Beside the line, the side it is on counts more than the height: a press under the end takes the end.
    if (far > NEAR) { let best = Infinity; points.forEach(([a, b], i) => { const d = Math.hypot((a - x) * 3, b - y); if (d < best) { best = d; piece = i; } }); }
    return { piece, far, hung: points[piece] };
  };
  const nearest = (bend: number) => {
    const at = ((bend / BEND + 1) / 2) * (total - 1) + 1, round = between(Math.round(at), 1, total);
    // It has to be a bit past the middle between two before it changes, so it doesn't flicker there.
    return value !== undefined && Math.abs(at - value) < 0.56 ? value : round;
  };
  const answer = () => {
    const h = hand.current!, far = h.far ? 0 : 1, p = parts.current;
    choose(nearest(bendFor((h.piece / PIECES) * 2 - 1, h.from, h.y + p.offY.at * far - h.hung[1])));
  };
  const letGo = (keep: boolean) => {
    const h = hand.current;
    hand.current = null;
    // Something else took the touch: back to the answer before it, if there was one.
    if (h && !keep && h.before !== undefined) choose(h.before);
    wake();
  };
  const off = disabled || status !== "open", shown = value === undefined ? undefined : between(Math.round(value), 1, total);
  return (
    <div
      ref={own} role="slider" tabIndex={disabled ? undefined : 0} data-slot="mood-line-line" data-empty={value === undefined || undefined}
      aria-label={words.line} aria-labelledby={`${id}question`} aria-valuemin={1} aria-valuemax={total} aria-valuenow={shown ?? Math.ceil(total / 2)} aria-disabled={off || undefined}
      aria-valuetext={shown === undefined ? words.empty : write(words.answer, { mood: moods[shown - 1], place: shown, total })}
      className={cn("relative mt-2 w-full touch-none select-none [-webkit-tap-highlight-color:transparent] rounded-2xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50", !off && "cursor-grab active:cursor-grabbing", sinks, className)}
      style={{ height: HEIGHT, maxWidth: WIDTH }}
      onPointerDown={(e) => {
        onPointerDown?.(e);
        if (e.defaultPrevented || e.button || off || hand.current) return;
        const { x, y } = pointIn(e), { piece, far, hung } = pieceAt(x, y), p = parts.current;
        p.offX = { at: hung[0] - x, speed: 0 }; p.offY = { at: hung[1] - y, speed: 0 };
        hand.current = { pointer: e.pointerId, piece, from: p.bend.at, hung, x, y, far: far > NEAR, before: value };
        e.currentTarget.setPointerCapture(e.pointerId);
        answer(); wake();
      }}
      onPointerMove={(e) => {
        onPointerMove?.(e);
        const { x, y } = pointIn(e), h = hand.current;
        if (h && h.pointer === e.pointerId) { h.x = x; h.y = y; answer(); return; }
        if (h || off || e.pointerType === "touch") return;
        // Without a press it only leans to the pointer a little.
        const { piece, hung } = pieceAt(x, y), bend = parts.current.bend.at;
        hoverTo.current = between((bendFor((piece / PIECES) * 2 - 1, bend, y - hung[1]) - bend) * 0.12, -0.2, 0.2);
        wake();
      }}
      onPointerUp={(e) => { onPointerUp?.(e); if (hand.current?.pointer === e.pointerId) letGo(true); }}
      onPointerCancel={(e) => { onPointerCancel?.(e); if (hand.current?.pointer === e.pointerId) letGo(false); }}
      onPointerLeave={(e) => { onPointerLeave?.(e); hoverTo.current = 0; wake(); }}
      onKeyDown={(e) => {
        onKeyDown?.(e);
        if (e.defaultPrevented || off || e.ctrlKey || e.metaKey || e.altKey) return;
        const from = shown ?? (total + 1) / 2, to = { ArrowUp: Math.floor(from + 1), ArrowRight: Math.floor(from + 1), ArrowDown: Math.ceil(from - 1), ArrowLeft: Math.ceil(from - 1), Home: 1, End: total, " ": Math.ceil(from), Enter: Math.ceil(from) }[e.key];
        if (to === undefined) return;
        e.preventDefault();
        choose(between(to, 1, total));
      }}
      {...props}
    >
      {/* The line itself is absolute, so this asks for a width where the parent leaves it open. */}
      <svg aria-hidden width={WIDTH} height="0" className="max-w-full" />
      <svg aria-hidden className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 overflow-visible" width={WIDTH} height={HEIGHT} fill="none">
        <path
          ref={line} data-slot="mood-line-stroke" d={first.d} strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" style={first.tone as React.CSSProperties}
          className={cn("[stroke:color-mix(in_oklab,var(--mood-smile)_var(--smile),color-mix(in_oklab,var(--mood-frown)_var(--frown),color-mix(in_oklab,var(--foreground)_var(--ink),var(--card))))]", classNames?.line)}
        />
      </svg>
    </div>
  );
}

/** The answer in words, under the line. */
function MoodLineWord({ ref, className, ...props }: Omit<React.ComponentProps<"p">, "children">) {
  const { value, moods, status, wordRef, words } = useMoodLine(), calm = useReducedMotion();
  React.useImperativeHandle(ref, () => wordRef.current!, [wordRef]);
  const at = value === undefined ? 0 : between(Math.round(value), 1, moods.length), text = status === "sent" ? words.sent : at ? moods[at - 1] : words.empty;
  const [last, setLast] = React.useState({ at, way: 1 });
  if (last.at !== at) setLast({ at, way: at > last.at ? 1 : -1 });
  const way = calm ? 0 : 7 * last.way;
  return (
    <p ref={wordRef} tabIndex={-1} role={status === "sent" ? "status" : undefined} data-slot="mood-line-word" data-empty={!at || undefined} className={cn("grid min-h-7 w-full justify-items-center text-lg font-medium leading-7 outline-none data-empty:text-muted-foreground", sinks, className)} {...props}>
      <AnimatePresence initial={false} custom={way}>
        <motion.span
          key={text} custom={way} className="[grid-area:1/1]" variants={{ from: (by: number) => ({ opacity: 0, y: by }), here: { opacity: 1, y: 0 }, gone: (by: number) => ({ opacity: 0, y: -by }) }}
          initial="from" animate="here" exit="gone" transition={{ duration: 0.18, ease: [0.3, 0, 0.1, 1] }}
        >{text}</motion.span>
      </AnimatePresence>
    </p>
  );
}

type MoodLineNoteProps = React.ComponentProps<"div"> & {
  /** `error` is what went wrong, `thanks` is around the children. */
  classNames?: ClassNames<"error" | "thanks">;
};

/** The line under the answer. It tells what went wrong, and shows its children once the answer is sent. Put it before the comment. */
function MoodLineNote({ className, classNames, children, ...props }: MoodLineNoteProps) {
  const { status, error } = useMoodLine();
  return (
    <div role="status" data-slot="mood-line-note" className={cn("relative min-h-6 w-full text-[15px] leading-6 text-balance text-muted-foreground", sinks, className)} {...props}>
      {error && <p data-slot="mood-line-note-error" className={cn("text-[color-mix(in_oklab,var(--destructive)_85%,var(--foreground))]", classNames?.error)}>{error}</p>}
      {status === "sent" && <div data-slot="mood-line-note-thanks" className={cn("absolute inset-x-0 top-0 transition-opacity delay-200 duration-400 starting:opacity-0 motion-reduce:transition-none", classNames?.thanks)}>{children}</div>}
    </div>
  );
}

const leaves = "transition-[opacity,visibility] duration-200 motion-reduce:transition-none";

/** A few words more, if someone wants to. */
function MoodLineComment({ className, onChange, ...props }: Omit<React.ComponentProps<"textarea">, "value" | "defaultValue">) {
  const { comment, setComment, status, disabled, words } = useMoodLine();
  return (
    <textarea
      data-slot="mood-line-comment" rows={2} aria-label={words.comment} placeholder={words.placeholder} value={comment} readOnly={status !== "open"} disabled={disabled}
      className={cn("mt-1 block w-full resize-none rounded-xl border bg-transparent px-3.5 py-2.5 text-left text-base leading-6 outline-none placeholder:text-muted-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50", leaves, status === "sent" && "invisible opacity-0", className)}
      onChange={(e) => { onChange?.(e); setComment(e.target.value); }}
      {...props}
    />
  );
}

/** Sends the answer. It waits until there is one. */
function MoodLineSend({ className, children, onClick, ...props }: React.ComponentProps<"button">) {
  const { value, status, send, disabled, words } = useMoodLine(), empty = value === undefined;
  return (
    <button
      type="button" data-slot="mood-line-send" disabled={disabled || empty} aria-disabled={status !== "open" || undefined}
      className={cn("mt-3 h-11 w-full cursor-pointer rounded-xl bg-primary px-5 text-[15px] font-medium text-primary-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-default disabled:opacity-40", leaves, status === "sending" && "cursor-default opacity-60", status === "sent" && "invisible opacity-0", className)}
      onClick={(e) => { onClick?.(e); if (!e.defaultPrevented) send(); }}
      {...props}
    >{status === "open" ? children ?? words.send : words.sending}</button>
  );
}

const MoodLine = Object.assign(MoodLineRoot, { Question: MoodLineQuestion, Line: MoodLineLine, Word: MoodLineWord, Note: MoodLineNote, Comment: MoodLineComment, Send: MoodLineSend });

export { MoodLine, MoodLineQuestion, MoodLineLine, MoodLineWord, MoodLineNote, MoodLineComment, MoodLineSend, type MoodLineLabels };

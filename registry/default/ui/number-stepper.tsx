"use client";

import * as React from "react";
import { useAnimationFrame, useReducedMotion } from "motion/react";

import { cn } from "@/lib/utils";
import { withLabels, write, type ClassNames, type Label } from "@/registry/default/lib/twiddlekit";

/** The texts the stepper writes, all for screen readers. */
type NumberStepperLabels = {
  /** The two buttons, for screen readers. */
  decrease: string;
  increase: string;
  /** The number as a screen reader reads it, such as "{value} seats". `count` is the plain number, for plurals. */
  value: Label<{ value: string; count: number }>;
};
const LABELS: NumberStepperLabels = { decrease: "Decrease", increase: "Increase", value: "{value}" };

type NumberStepperContextValue = {
  value: number;
  min: number;
  max: number;
  step: number;
  disabled: boolean;
  /** Goes to a value, on the nearest step. */
  set: (value: number) => void;
  /** Goes some steps up or down. Says no at the end of the range. */
  move: (by: number) => boolean;
  /** Turns steadily, faster and faster, until `stop`. */
  hold: (way: 1 | -1) => void;
  stop: () => void;
  /** Lets a wheel run on after a flick, in changes a second. */
  flick: (speed: number, by: number) => void;
  /** Counts the times someone pushed on at the end of the range, up or down. */
  stuck: React.RefObject<number>;
  /** Takes over what someone is still typing, before anything else moves the number. */
  typingRef: React.RefObject<(() => void) | null>;
  labelId: string;
  number: Intl.NumberFormat;
  /** How many times bigger the number is written than it is: 100 for percent. */
  scale: number;
  words: NumberStepperLabels;
};
const NumberStepperContext = React.createContext<NumberStepperContextValue | null>(null);

function useNumberStepper() {
  const context = React.useContext(NumberStepperContext);
  if (!context) throw new Error("NumberStepper parts must be placed inside <NumberStepper>.");
  return context;
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

const WAIT = 0.34; // seconds before holding starts to repeat
const PACE = 7; // steps a second when it does

type NumberStepperProps = Omit<React.ComponentProps<"div">, "defaultValue"> & {
  /** Set it together with `onValueChange` to control it yourself. */
  value?: number;
  defaultValue?: number;
  onValueChange?: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  /** Sends the value along with a form. */
  name?: string;
  locale?: string;
  /** Any `Intl.NumberFormat` options but `notation`, such as `{ style: "currency", currency: "EUR" }`. */
  format?: Omit<Intl.NumberFormatOptions, "notation" | "compactDisplay">;
  labels?: Partial<NumberStepperLabels>;
};

/** A number on wheels. Press a button for one step, hold it to go faster and faster, wind it like a crank, or roll any digit yourself. */
function NumberStepperRoot({
  value, defaultValue, onValueChange, min = 0, max = Infinity, step = 1, disabled = false, name, locale = "en-US", format, labels, className, children, ...props
}: NumberStepperProps) {
  const base = Number.isFinite(min) ? min : 0;
  const [own, setOwn] = React.useState(() => clamp(defaultValue ?? base, min, max));
  const [, again] = React.useReducer((n: number) => n + 1, 0);
  const labelId = React.useId();
  const shown = clamp(value ?? own, min, max);
  const now = React.useRef(shown), stuck = React.useRef(0), typing = React.useRef<(() => void) | null>(null);
  const run = React.useRef<{ kind: "hold" | "flick"; way: number; by: number; speed: number; time: number; part: number } | null>(null);
  // After every change, also one that `onValueChange` turned down. A number that comes from outside ends a hold or a flick.
  React.useLayoutEffect(() => {
    if (now.current !== shown) run.current = null;
    now.current = shown;
  });

  const go = React.useCallback((to: number) => {
    // Rounded again, or steps of 0.1 would give 0.30000000000000004.
    const next = clamp(Number(to.toFixed(6)), min, max);
    if (next === now.current) return false;
    now.current = next;
    setOwn(next);
    again();
    onValueChange?.(next);
    return true;
  }, [min, max, onValueChange]);
  const move = React.useCallback((by: number) => {
    // From a value between two steps, the first move goes to the next step.
    const at = Number(((now.current - base) / step).toFixed(6)), from = by > 0 ? Math.floor(at) : Math.ceil(at);
    const moved = go(base + (from + by) * step);
    if (!moved) stuck.current += Math.sign(by);
    return moved;
  }, [base, step, go]);

  React.useEffect(() => { if (disabled) run.current = null; }, [disabled]);
  const top = Number.isFinite(max - min) ? clamp((max - min) / step / 2.5, 10, 400) : 400;
  useAnimationFrame((_, delta) => {
    const r = run.current;
    if (!r) return;
    const dt = Math.min(0.05, delta / 1000);
    r.time += dt;
    if (r.kind === "hold") r.speed = r.time < WAIT ? 0 : Math.min(top, PACE * Math.exp((r.time - WAIT) / 0.85));
    else r.speed *= Math.exp(-dt / 0.3);
    r.part += r.speed * dt;
    const whole = Math.floor(r.part);
    r.part -= whole;
    if (whole && !move(r.way * r.by * whole)) run.current = null;
    if (r.kind === "flick" && r.speed < 2.5) run.current = null;
  });

  const context = React.useMemo<NumberStepperContextValue>(() => {
    const scale = format?.style === "percent" ? 100 : 1, used = Math.max(...[step, base, shown].map((n) => decimalsOf(n * scale)));
    // Money has all its cents or none: $19.50, not $19.5.
    const decimals = used && format?.style === "currency" ? Math.max(used, new Intl.NumberFormat(locale, format).resolvedOptions().maximumFractionDigits ?? 0) : used;
    // One limit that someone sets never contradicts the other one.
    const least = format?.minimumFractionDigits ?? Math.min(decimals, format?.maximumFractionDigits ?? decimals);
    const settle = () => { const take = typing.current; typing.current = null; take?.(); run.current = null; };
    return {
      value: shown, min, max, step, disabled, stuck, typingRef: typing, labelId, scale, words: withLabels(LABELS, labels),
      number: new Intl.NumberFormat(locale, { numberingSystem: "latn", ...format, minimumFractionDigits: least, maximumFractionDigits: format?.maximumFractionDigits ?? Math.max(decimals, least) }),
      // The ends count as well, when they are not on a step.
      set: (to) => { run.current = null; if (!disabled) go(to >= max ? max : to <= min ? min : base + Math.round((to - base) / step) * step); },
      move: (by) => { if (disabled) return false; settle(); return move(by); },
      hold: (way) => { if (disabled) return; settle(); run.current = move(way) ? { kind: "hold", way, by: 1, speed: 0, time: 0, part: 0 } : null; },
      stop: () => { run.current = null; },
      flick: (speed, by) => { if (!disabled) run.current = { kind: "flick", way: Math.sign(speed), by, speed: Math.min(40, Math.abs(speed)), time: 0, part: 0 }; },
    };
  }, [shown, min, max, step, disabled, labelId, locale, format, labels, base, go, move]);
  return (
    <NumberStepperContext.Provider value={context}>
      <div data-slot="number-stepper" data-disabled={disabled || undefined} className={cn("w-fit select-none data-disabled:pointer-events-none data-disabled:opacity-50", className)} {...props}>
        {children}
        {name && <input type="hidden" name={name} value={shown} disabled={disabled} />}
      </div>
    </NumberStepperContext.Provider>
  );
}
const decimalsOf = (step: number) => (`${Number(step.toFixed(6))}`.split(".")[1] ?? "").length;

/** What the number is. */
function NumberStepperLabel({ className, children, ...props }: React.ComponentProps<"p">) {
  const { labelId } = useNumberStepper();
  return <p data-slot="number-stepper-label" className={cn("mb-1.5 text-[15px] leading-7 text-muted-foreground", className)} {...props}><span id={labelId}>{children}</span></p>;
}

/** Holds the number and its two buttons. */
function NumberStepperField({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="number-stepper-field"
      className={cn("flex h-16 items-center rounded-full border bg-card p-1.5 text-card-foreground has-[input:focus-visible]:ring-[3px] has-[input:focus-visible]:ring-ring/50", className)}
      {...props}
    />
  );
}

/* ---------- buttons ---------- */

const SPIN = 13; // how tightly the sign follows, a spring without overshoot
const NOTCH = 30; // degrees to wind it for one step
const START = 35; // degrees round the middle before a press counts as winding

/** A press that may turn into winding. Angles are in degrees, clockwise. */
type Crank = {
  /** Where the finger is around the middle of the button. */
  angle: number | null;
  /** How far it went round lately. Once that is enough, `gear` says if clockwise is up (1) or down (-1). */
  swept: number; gear: number;
  /** What is left over from the last step, and how fast it goes, in degrees a second. */
  left: number; speed: number; time: number;
};

/** Where the pointer is around the middle of a button, or null when it is too near the middle to tell. */
function angleIn(e: React.PointerEvent) {
  const box = e.currentTarget.getBoundingClientRect(), x = e.clientX - box.left - box.width / 2, y = e.clientY - box.top - box.height / 2;
  return Math.hypot(x, y) < 9 ? null : (Math.atan2(y, x) * 180) / Math.PI;
}
/** The shortest way round, from -180 to 180. */
const turnTo = (degrees: number) => ((((degrees + 180) % 360) + 360) % 360) - 180;

/** The children take the place of the sign. */
type NumberStepperButtonProps = React.ComponentProps<"button"> & { classNames?: ClassNames<"sign" | "grip"> };

/**
 * A button whose sign is a crank, with a small grip that comes to the pointer. Every press turns it: a quarter turn for
 * the plus, half a turn for the minus. Circle it with a finger to wind it yourself, wind back to go back, or let go in
 * the middle of a turn to let it run on.
 */
function Turn({
  way, className, classNames, children, onPointerEnter, onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onPointerLeave, onLostPointerCapture, onContextMenu, onMouseDown, onClick, ...props
}: NumberStepperButtonProps & { way: 1 | -1 }) {
  const { value, min, max, disabled, move, hold, stop, flick } = useNumberStepper();
  const calm = useReducedMotion();
  const sign = React.useRef<HTMLSpanElement>(null), grip = React.useRef<HTMLSpanElement>(null);
  const turn = React.useRef({ at: 0, speed: 0, goal: 0 });
  /** The grip's place on the sign, and the angle it goes to, on the screen. It rides along with the sign when that is null. */
  const knob = React.useRef<{ at: number; goal: number | null }>({ at: 0, goal: null });
  const crank = React.useRef<Crank | null>(null), last = React.useRef(value);
  const [winding, setWinding] = React.useState(false);
  const quarter = way > 0 ? 90 : 180; // it looks the same again after this
  React.useEffect(() => {
    const t = turn.current;
    if (Math.sign(value - last.current) === way && crank.current && !crank.current.gear) {
      t.goal += way * quarter;
      while ((t.goal - t.at) * way > 225) t.goal -= way * quarter; // at full speed it can skip some
    }
    last.current = value;
  }, [value, way, quarter]);
  // A button that is switched off doesn't hear the finger leave.
  if (disabled && winding) setWinding(false);
  React.useEffect(() => {
    if (!disabled || !crank.current) return;
    const t = turn.current;
    crank.current = knob.current.goal = null;
    t.goal = Math.round(t.at / quarter) * quarter;
  }, [disabled, quarter]);
  useAnimationFrame((_, delta) => {
    const t = turn.current, k = knob.current, dt = Math.min(0.034, delta / 1000);
    if (!sign.current || !grip.current || (t.at === t.goal && !t.speed && k.goal === null)) return;
    if (crank.current?.gear) t.at += (t.goal - t.at) * Math.min(1, dt * 30); // right under the finger
    else {
      for (let n = 0; n < 2; n++) { t.speed += ((t.goal - t.at) * SPIN * SPIN - 2 * SPIN * t.speed) * (dt / 2); t.at += t.speed * (dt / 2); }
      if (calm) t.goal = 0;
      if (calm || (Math.abs(t.goal - t.at) < 0.05 && Math.abs(t.speed) < 1)) { t.at = t.goal %= 360; t.speed = 0; }
    }
    if (k.goal !== null) k.at += turnTo(k.goal - t.at - k.at) * Math.min(1, dt * 14);
    sign.current.style.transform = `rotate(${t.at.toFixed(2)}deg)`;
    grip.current.style.transform = `rotate(${k.at.toFixed(1)}deg)`;
  });

  const wind = (e: React.PointerEvent) => {
    const c = crank.current, t = turn.current, angle = angleIn(e);
    if (!c || c.gear) knob.current.goal = angle ?? knob.current.goal;
    if (!c) return;
    if (angle === null) { c.angle = null; return; }
    const by = c.angle === null ? 0 : turnTo(angle - c.angle), dt = Math.max(0.004, (e.timeStamp - c.time) / 1000);
    Object.assign(c, { angle, time: e.timeStamp });
    if (!c.gear) {
      c.swept = c.swept * Math.exp(-dt / 0.5) + by; // a finger that only drifts doesn't count
      if (Math.abs(c.swept) < START) return;
      // Whichever way round it starts does what the button says. The other way takes it back.
      c.gear = Math.sign(c.swept) * way;
      stop();
      t.goal = t.at;
      t.speed = 0;
      setWinding(true);
      return;
    }
    c.speed = c.speed * 0.6 + (by / dt) * 0.4;
    c.left += by * c.gear;
    // At the end of the range it doesn't turn any further.
    if (c.left * by * c.gear > 0 && (by * c.gear > 0 ? value >= max : value <= min)) c.speed = 0;
    else t.goal += by;
    const steps = Math.trunc(c.left / NOTCH);
    if (steps) { c.left -= steps * NOTCH; move(steps); }
  };
  const release = (e: React.PointerEvent) => {
    const c = crank.current, t = turn.current;
    if (!c) return;
    crank.current = null;
    knob.current.goal = null;
    stop();
    if (!c.gear) return;
    setWinding(false);
    const fast = e.type === "pointerup" && e.timeStamp - c.time < 60 && Math.abs(c.speed) > 5 * NOTCH && !calm;
    if (fast) flick((c.speed / NOTCH) * c.gear, 1);
    // It comes to rest upright, some way on if it was still turning.
    t.speed = fast ? clamp(c.speed, -900, 900) : 0;
    t.goal = Math[!fast ? "round" : c.speed > 0 ? "ceil" : "floor"]((t.at + t.speed * 0.3) / quarter) * quarter;
  };

  const end = way > 0 ? value >= max : value <= min;
  return (
    <button
      type="button" tabIndex={-1} aria-disabled={end || undefined} disabled={disabled} data-winding={winding || undefined}
      className={cn(
        "group/turn relative grid aspect-square h-full shrink-0 cursor-pointer touch-none place-items-center rounded-full bg-muted outline-none transition-[scale,opacity,color] duration-200 active:scale-94 aria-disabled:cursor-default aria-disabled:text-muted-foreground/50 data-winding:cursor-grabbing motion-reduce:transition-none [-webkit-touch-callout:none]",
        className,
      )}
      onPointerEnter={(e) => { onPointerEnter?.(e); if (!crank.current) knob.current.at = (angleIn(e) ?? -45) - turn.current.at; }}
      onPointerDown={(e) => {
        onPointerDown?.(e);
        if (e.pointerType === "mouse" && e.button) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        crank.current = { angle: angleIn(e), swept: 0, gear: 0, left: 0, speed: 0, time: e.timeStamp };
        knob.current.goal = null;
        hold(way);
      }}
      onPointerMove={(e) => { onPointerMove?.(e); wind(e); }}
      onPointerUp={(e) => { onPointerUp?.(e); release(e); }} onPointerCancel={(e) => { onPointerCancel?.(e); release(e); }}
      onLostPointerCapture={(e) => { onLostPointerCapture?.(e); release(e); }}
      onPointerLeave={(e) => { onPointerLeave?.(e); if (!crank.current) knob.current.goal = null; }}
      onContextMenu={(e) => { onContextMenu?.(e); e.preventDefault(); }} // a long press on a phone
      onMouseDown={(e) => { onMouseDown?.(e); e.preventDefault(); }} // the number keeps the focus
      onClick={(e) => { onClick?.(e); if (!e.detail) move(way); }} // from a screen reader, without a pointer
      {...props}
    >
      <span ref={sign} data-slot="number-stepper-sign" className={cn("absolute inset-0 grid place-items-center", classNames?.sign)}>
        {children ?? <Sign plus={way > 0} />}
        <span ref={grip} aria-hidden className="absolute inset-0 opacity-0 transition-opacity duration-300 group-hover/turn:opacity-35 group-active/turn:opacity-35 group-data-winding/turn:opacity-60 motion-reduce:transition-none">
          <span data-slot="number-stepper-grip" className={cn("absolute right-[10%] top-1/2 size-[5px] -translate-y-1/2 rounded-full bg-current", classNames?.grip)} />
        </span>
      </span>
    </button>
  );
}
const Sign = ({ plus }: { plus: boolean }) => (
  <svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden><path d={plus ? "M3 10h14M10 3v14" : "M3 10h14"} /></svg>
);

/** One step down. Hold it to keep going, or wind it. */
function NumberStepperDecrease(props: NumberStepperButtonProps) {
  const { words } = useNumberStepper();
  return <Turn data-slot="number-stepper-decrease" aria-label={words.decrease} way={-1} {...props} />;
}
/** One step up. Hold it to keep going, or wind it. */
function NumberStepperIncrease(props: NumberStepperButtonProps) {
  const { words } = useNumberStepper();
  return <Turn data-slot="number-stepper-increase" aria-label={words.increase} way={1} {...props} />;
}

/* ---------- the number ---------- */

/** The digits of a number, from the ones up, and what stands around and between them. */
function read(number: Intl.NumberFormat, value: number) {
  const parts = number.formatToParts(value), marks = new Map<number, string>();
  const isDigits = (type: string) => type === "integer" || type === "fraction";
  const spots = parts.flatMap((p, i) => (isDigits(p.type) ? [i] : [])), first = spots[0], last = spots[spots.length - 1];
  let place = 0;
  for (let i = last; i >= first; i--) {
    if (isDigits(parts[i].type)) place += parts[i].value.length;
    else marks.set(place, parts[i].value);
  }
  const text = (from: number, to: number) => parts.slice(from, to).map((p) => p.value).join("");
  const digits = parts.filter((p) => isDigits(p.type)).map((p) => p.value).join("");
  const decimals = parts.find((p) => p.type === "fraction")?.value.length ?? 0;
  return { before: parts.slice(0, first), after: text(last + 1, parts.length), marks, whole: Number(digits), count: place, decimals };
}

/** Reads what someone typed, with the signs of their language: "1,500" is 1500 in English, and one and a half in German. */
function parse(text: string, locale: string) {
  const sign = (type: string) => new Intl.NumberFormat(locale, { useGrouping: true }).formatToParts(1234567.8).find((part) => part.type === type)?.value;
  const group = sign("group"), decimal = sign("decimal") ?? ".";
  // One sign without three digits after it is someone who writes decimals the other way.
  const cut = group && /[.,]/.test(group) ? text.split(group) : [text];
  const plain = cut.length > 2 || /^\d{3}(?!\d)/.test(cut[1] ?? "") ? cut.join("") : text;
  const clean = plain.replace("\u2212", "-").replace(decimal, ".").replace(",", ".").replace(/[^\d.-]/g, "");
  return clean ? Number(clean) : NaN;
}

/** One digit: the whole turns and part of a turn it has made, how fast it turns, and where it was last drawn. */
type Wheel = { at: number; speed: number; drawn?: number };
const paceOf = (place: number) => 15 - Math.min(5, place) * 0.9; // higher places are a little heavier
const turnsOf = (whole: number, place: number) => Math.floor(whole / 10 ** place);

/** Where a face is on the drum. It gets flatter and fades as it turns away. */
function faceStyle(face: number, at: number) {
  const away = ((((face - at) % 10) + 15) % 10) - 5, angle = away * 1.05;
  if (Math.abs(away) > 1.2) return { transform: "", opacity: "0", visibility: "hidden" } as const;
  return { transform: `translateY(${(Math.sin(angle) * 1.02).toFixed(3)}em) scaleY(${Math.cos(angle).toFixed(3)})`, opacity: `${clamp(1.08 - away * away * 1.08, 0, 1).toFixed(3)}`, visibility: "inherit" } as const;
}

/** The number. Click it to type, or roll any of its digits. Its children are the words after the number. */
function NumberStepperValue({
  className, classNames, children, "aria-label": name, "aria-labelledby": namedBy, onPointerDown, onPointerMove, onPointerUp, onPointerCancel, ...props
}: React.ComponentProps<"div"> & { classNames?: ClassNames<"digit" | "symbol" | "unit" | "input"> }) {
  const { value, min, max, step, disabled, set, move, stop, flick, stuck, typingRef, labelId, number, scale, words } = useNumberStepper();
  const calm = useReducedMotion();
  const id = React.useId();
  const now = React.useMemo(() => read(number, value), [number, value]);
  const input = React.useRef<HTMLInputElement>(null);
  const [typed, setTyped] = React.useState<string | null>(null);
  const { locale } = number.resolvedOptions();
  /** The number as people type it, with the decimal sign of their language and nothing else around it. */
  const text = React.useMemo(() => new Intl.NumberFormat(locale, { numberingSystem: "latn", useGrouping: false, maximumFractionDigits: 6 }).format(value * scale), [locale, value, scale]);

  // One wheel for every digit there has been, and one spare. The ones not needed now take no room.
  const [size, setSize] = React.useState(() => ({ places: now.count + 1, marks: now.marks }));
  if (now.count >= size.places || [...now.marks].some(([place, mark]) => size.marks.get(place) !== mark)) {
    setSize({ places: Math.max(size.places, now.count + 1), marks: new Map([...size.marks, ...now.marks]) });
  }
  const { places, marks } = size;
  // The minus keeps its place, so it can slide in and out.
  const signed = React.useMemo(() => read(number, -1).before, [number]);
  const plain = (parts: Intl.NumberFormatPart[]) => parts.filter((part) => part.type !== "minusSign").map((part) => part.value).join("");
  const before = min < 0 && plain(signed) === plain(now.before) ? signed : now.before;

  const drums = React.useRef<HTMLSpanElement>(null);
  const wheels = React.useRef<Wheel[]>([]);
  const pushed = React.useRef(0);
  const goal = React.useRef(now.whole);
  React.useEffect(() => { goal.current = now.whole; });
  /** Shows a number at once, without rolling. */
  const jump = (whole: number) => { goal.current = whole; wheels.current = Array.from({ length: Math.max(places, wheels.current.length) }, (_, place) => ({ at: turnsOf(whole, place), speed: 0 })); };

  const [first] = React.useState(now.whole); // where it is first drawn, also on the server
  useAnimationFrame((_, delta) => {
    const el = drums.current, dt = Math.min(0.034, delta / 1000);
    if (!el) return;
    if (!wheels.current.length) jump(first);
    // Counted on the page: a new digit can be there one frame before this function knows about it.
    const all = el.querySelectorAll<HTMLElement>("[data-place]");
    while (wheels.current.length < all.length) wheels.current.push({ at: turnsOf(goal.current, wheels.current.length), speed: 0 });
    const push = stuck.current - pushed.current;
    pushed.current = stuck.current;
    if (push && !calm) wheels.current[0].speed += Math.sign(push) * 3.4; // a small give, like a wheel against its stop
    for (const drum of all) {
      const place = Number(drum.dataset.place), wheel = wheels.current[place], to = turnsOf(goal.current, place), pace = paceOf(place);
      if (wheel.at === to && !wheel.speed && wheel.drawn === to) continue;
      // Skip whole turns, so a wheel never has more than one turn to make up for.
      const gap = to - wheel.at;
      if (Math.abs(gap) > 10) wheel.at += Math.sign(gap) * 10 * Math.floor(Math.abs(gap) / 10);
      for (let k = 0; k < 3; k++) { wheel.speed += ((to - wheel.at) * pace * pace - 2 * pace * wheel.speed) * (dt / 3); wheel.at += wheel.speed * (dt / 3); }
      if (calm || (Math.abs(to - wheel.at) < 0.002 && Math.abs(wheel.speed) < 0.02)) Object.assign(wheel, { at: to, speed: 0 });
      wheel.drawn = wheel.at;
      Array.from(drum.querySelectorAll<HTMLElement>("[data-face]")).forEach((face, n) => Object.assign(face.style, faceStyle(n, wheel.at)));
      // Too fast to read: the digits smear, like on a real counter.
      const smear = clamp((Math.abs(wheel.speed) - 9) * 0.22, 0, 7);
      drum.style.filter = smear ? `url(#${CSS.escape(id)}${place})` : "";
      if (smear) drum.querySelector("feGaussianBlur")?.setAttribute("stdDeviation", `0 ${smear.toFixed(2)}`);
    }
  });

  /* Rolling a digit by hand */
  const held = React.useRef<{ y: number; by: number; done: number; speed: number; at: number; moved: boolean } | null>(null);
  const drop = (e: React.PointerEvent) => {
    const h = held.current;
    held.current = null;
    if (!h) return;
    if (!h.moved) { if (e.type === "pointerup") { setTyped(text); input.current?.focus({ preventScroll: true }); input.current?.select(); } return; }
    if (e.timeStamp - h.at < 60 && Math.abs(h.speed) > 5 && !calm) flick(h.speed, h.by);
  };
  const type = () => {
    typingRef.current = null;
    setTyped(null);
    if (typed === null || typed === text) return;
    const to = Number((parse(typed, locale) / scale).toFixed(6));
    if (Number.isNaN(to)) return;
    const { whole, count } = read(number, clamp(to, -1e15, 1e15));
    if (count <= places) jump(whole); // it is already there, unless it was out of range
    set(to);
  };
  React.useEffect(() => { typingRef.current = typed === null ? null : type; });
  // Whatever is typed next takes the place of the number.
  React.useEffect(() => { if (typed === null && document.activeElement === input.current) input.current?.select(); }, [typed, value]);

  const widest = Number.isFinite(min) && Number.isFinite(max) ? [min, max].map((end) => number.format(end)).reduce((a, b) => (b.length > a.length ? b : a)) : "";
  const room = "inline-grid overflow-hidden transition-[grid-template-columns] duration-300 ease-out motion-reduce:transition-none";
  return (
    <div
      data-slot="number-stepper-value"
      className={cn("relative grid h-full min-w-24 flex-1 cursor-text touch-none place-content-center place-items-center px-2.5 text-[32px] font-semibold leading-none tracking-tight tabular-nums", className)}
      onPointerDown={(e) => {
        onPointerDown?.(e);
        if (typed !== null || (e.pointerType === "mouse" && e.button)) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        stop();
        const place = Number((document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest<HTMLElement>("[data-place]")?.dataset.place ?? 0);
        const worth = 10 ** (place - now.decimals) / scale / step;
        held.current = { y: e.clientY, by: Math.max(1, Math.round(worth)), done: 0, speed: 0, at: e.timeStamp, moved: false };
      }}
      onPointerMove={(e) => {
        onPointerMove?.(e);
        const h = held.current;
        if (!h) return;
        const steps = Math.round((h.y - e.clientY) / 20), more = steps - h.done;
        if (Math.abs(h.y - e.clientY) > 5) h.moved = true;
        h.speed = h.speed * 0.6 + ((-e.movementY / 20) / Math.max(0.004, (e.timeStamp - h.at) / 1000)) * 0.4;
        h.at = e.timeStamp;
        if (more) { h.done = steps; move(more * h.by); }
      }}
      onPointerUp={(e) => { onPointerUp?.(e); drop(e); }} onPointerCancel={(e) => { onPointerCancel?.(e); drop(e); }}
      {...props}
    >
      <span aria-hidden className="invisible col-start-1 row-start-1 h-0 whitespace-pre">{widest}</span>
      <span aria-hidden dir="ltr" className={cn("col-start-1 row-start-1 flex items-baseline whitespace-pre", typed !== null && "invisible")}>
        {before.map(({ type, value: text }, i) => type === "minusSign"
          ? <span key={i} className={room} style={{ gridTemplateColumns: now.before.some((part) => part.type === "minusSign") ? "1fr" : "0fr" }}><span className="min-w-0 overflow-hidden">{text}</span></span>
          : text)}
        <span ref={drums} className="flex">
          {Array.from({ length: places }, (_, i) => places - 1 - i).map((place) => (
            <React.Fragment key={place}>
              <span
                data-slot="number-stepper-value-digit" data-place={place}
                className={cn(room, "relative h-[1.5em] cursor-ns-resize [mask-image:linear-gradient(transparent,#000_16%,#000_84%,transparent)]", classNames?.digit)}
                style={{ gridTemplateColumns: place < now.count ? "1fr" : "0fr" }}
              >
                <svg width="0" height="0" className="absolute"><filter id={`${id}${place}`} x="-10%" width="120%" y="-30%" height="160%"><feGaussianBlur stdDeviation="0 0" /></filter></svg>
                <span className="invisible min-w-0 self-center overflow-hidden text-center">0</span>
                {Array.from({ length: 10 }, (_, face) => <span key={face} data-face className="absolute inset-0 grid place-items-center" style={faceStyle(face, turnsOf(first, place)) as React.CSSProperties}>{face}</span>)}
              </span>
              {marks.has(place) && <span data-slot="number-stepper-value-symbol" className={cn(room, "self-center", classNames?.symbol)} style={{ gridTemplateColumns: now.marks.has(place) ? "1fr" : "0fr" }}><span className="min-w-0 overflow-hidden">{marks.get(place)}</span></span>}
            </React.Fragment>
          ))}
        </span>
        {now.after}
        {children && <span data-slot="number-stepper-value-unit" className={cn("ml-1.5 text-[15px] font-normal tracking-normal text-muted-foreground", classNames?.unit)}>{children}</span>}
      </span>
      <input
        ref={input} data-slot="number-stepper-value-input" type="text" inputMode={now.decimals || decimalsOf(step * scale) ? "decimal" : "numeric"} autoComplete="off" role="spinbutton" disabled={disabled}
        aria-label={name} aria-labelledby={namedBy ?? (name ? undefined : labelId)}
        aria-valuenow={value} aria-valuemin={Number.isFinite(min) ? min : undefined} aria-valuemax={Number.isFinite(max) ? max : undefined} aria-valuetext={write(words.value, { value: number.format(value), count: value })}
        className={cn("absolute inset-0 w-full bg-transparent text-center outline-none", typed === null && "pointer-events-none text-transparent caret-transparent selection:bg-transparent", classNames?.input)}
        value={typed ?? text}
        onChange={(e) => setTyped(e.target.value)} onFocus={(e) => e.target.select()} onBlur={type}
        onKeyDown={(e) => {
          if (e.key === "Enter" && typed !== null) { e.preventDefault(); type(); return; }
          if (e.key === "Escape" && typed !== null) { e.stopPropagation(); setTyped(null); return; }
          const by = { ArrowUp: 1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[e.key];
          if (by) { e.preventDefault(); move(by); }
          if (typed === null && e.key === "Home" && Number.isFinite(min)) { e.preventDefault(); set(min); }
          if (typed === null && e.key === "End" && Number.isFinite(max)) { e.preventDefault(); set(max); }
        }}
      />
    </div>
  );
}

const NumberStepper = Object.assign(NumberStepperRoot, {
  Label: NumberStepperLabel,
  Field: NumberStepperField,
  Decrease: NumberStepperDecrease,
  Value: NumberStepperValue,
  Increase: NumberStepperIncrease,
});

export { NumberStepper, NumberStepperLabel, NumberStepperField, NumberStepperDecrease, NumberStepperValue, NumberStepperIncrease, type NumberStepperLabels };

"use client";

import * as React from "react";
import { useAnimationFrame, useInView, useReducedMotion } from "motion/react";

import { cn } from "@/lib/utils";
import { withLabels, write, type ClassNames, type Label } from "@/registry/default/lib/twiddlekit";

type StringSliderLabels = {
  /** The value as a screen reader reads it, such as "{value} visitors". `count` is the plain number, for plurals. */
  value: Label<{ value: string; count: number }>;
};
const LABELS: StringSliderLabels = { value: "{value}" };

type StringSliderContextValue = {
  value: number;
  min: number;
  max: number;
  step: number;
  /** Goes to the nearest step. */
  set: (value: number) => void;
  labelId: string;
  print: (value: number) => string;
  words: StringSliderLabels;
};
const StringSliderContext = React.createContext<StringSliderContextValue | null>(null);

function useStringSlider() {
  const context = React.useContext(StringSliderContext);
  if (!context) throw new Error("StringSlider parts must be placed inside <StringSlider>.");
  return context;
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

type StringSliderProps = Omit<React.ComponentProps<"div">, "defaultValue"> & {
  /** Set it together with `onValueChange` to control it yourself. */
  value?: number;
  defaultValue?: number;
  onValueChange?: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  /** Sends the value along with a form. */
  name?: string;
  locale?: string;
  /** Any `Intl.NumberFormat` options, such as `{ style: "currency", currency: "EUR" }`. */
  format?: Intl.NumberFormatOptions;
  labels?: Partial<StringSliderLabels>;
};

/**
 * A slider on a taut string. Drag the bead, or pluck the string on either side of it.
 * Its colour is one CSS variable: `className="[--string:var(--sale)]"`.
 */
function StringSliderRoot({
  value, defaultValue, onValueChange, min = 0, max = 100, step = 1, name, locale = "en-US", format, labels, className, children, ...props
}: StringSliderProps) {
  const [own, setOwn] = React.useState(defaultValue ?? min);
  const labelId = React.useId();
  const shown = clamp(value ?? own, min, max);
  const context = React.useMemo(() => {
    const number = new Intl.NumberFormat(locale, format);
    return {
      value: shown, min, max, step, labelId, print: (n: number) => number.format(n), words: withLabels(LABELS, labels),
      set: (to: number) => {
        // Rounded again, or steps of 0.1 would give 0.30000000000000004.
        const next = clamp(Number((min + Math.round((to - min) / step) * step).toFixed(6)), min, max);
        if (next === shown) return;
        setOwn(next);
        onValueChange?.(next);
      },
    };
  }, [shown, min, max, step, labelId, locale, format, labels, onValueChange]);
  return (
    <StringSliderContext.Provider value={context}>
      <div
        data-slot="string-slider"
        className={cn("w-full max-w-[360px] select-none rounded-3xl border bg-card p-6 pt-5 text-card-foreground [--string:var(--visitor)]", className)}
        {...props}
      >
        {children}
        {name && <input type="hidden" name={name} value={shown} />}
      </div>
    </StringSliderContext.Provider>
  );
}

/** What the slider sets. */
function StringSliderLabel({ className, ...props }: React.ComponentProps<"p">) {
  const { labelId } = useStringSlider();
  return <p data-slot="string-slider-label" id={labelId} className={cn("text-[15px] leading-7 text-muted-foreground", className)} {...props} />;
}

/** The value. Its children are the words after the number. */
function StringSliderValue({ className, classNames, children, ...props }: React.ComponentProps<"p"> & { classNames?: ClassNames<"unit"> }) {
  const { value, print } = useStringSlider();
  return (
    <p data-slot="string-slider-value" className={cn("text-[52px] font-semibold leading-[1.15] tracking-tight tabular-nums", className)} {...props}>
      {print(value)}
      {children && <span data-slot="string-slider-value-unit" className={cn("ml-1.5 text-[15px] font-normal tracking-normal text-muted-foreground", classNames?.unit)}>{children}</span>}
    </p>
  );
}

/* ---------- string ---------- */

const HEIGHT = 88, MIDDLE = HEIGHT / 2; // pixels
const REACH = 32; // how far the string can be pulled
const TONES = 8, POINTS = 32;

/**
 * One side of the string. A real string moves as a sum of tones, each a sine that swings faster and
 * dies sooner than the one before, so that is what this keeps: how far each tone is out, and its speed.
 */
type Side = { out: Float64Array; speed: Float64Array };
type Pull = { side: 0 | 1; at: number; by: number };
type Hold = { kind: "wait" | "bead" | "pluck"; x: number; y: number; grab: number };
const side = (): Side => ({ out: new Float64Array(TONES), speed: new Float64Array(TONES) });

/** Turns a pull at one point into tones. Letting go then carries on from exactly the same shape. */
function pullTones(s: Side, at: number, by: number) {
  const p = clamp(at, 0.06, 0.94);
  for (let n = 1; n <= TONES; n++) {
    const x = (n * Math.PI) / (TONES + 1), smooth = Math.sin(x) / x; // or so few tones would leave the string wavy
    s.out[n - 1] = (smooth * 2 * by * Math.sin(n * Math.PI * p)) / (n * n * Math.PI ** 2 * p * (1 - p));
    s.speed[n - 1] = 0;
  }
}

function swing(s: Side, length: number, dt: number) {
  const pitch = 2 * Math.PI * clamp(3.4 / Math.sqrt(Math.max(0.05, length)), 4, 9); // a shorter string swings faster
  const steps = 12, h = dt / steps;
  for (let n = 1; n <= TONES; n++) {
    const w = pitch * n, fade = Math.exp(-(1.5 + 0.9 * n * n) * h);
    for (let k = 0; k < steps; k++) {
      s.speed[n - 1] = (s.speed[n - 1] - w * w * s.out[n - 1] * h) * fade;
      s.out[n - 1] += s.speed[n - 1] * h;
    }
  }
}

const heightAt = (s: Side, at: number) => s.out.reduce((sum, a, n) => sum + a * Math.sin((n + 1) * Math.PI * at), 0);

type StringSliderStringProps = Omit<React.ComponentProps<"div">, "children"> & {
  /** Play a soft note when the string is plucked. The shorter the side, the higher the note. */
  sound?: boolean;
  classNames?: ClassNames<"string" | "rest" | "start" | "end" | "bead">;
};

/** The string and its bead. */
function StringSliderString({ sound = false, className, classNames, "aria-label": label, ...props }: StringSliderStringProps) {
  const { value, min, max, step, set, labelId, print, words } = useStringSlider();
  const calm = useReducedMotion();
  const goal = max > min ? (value - min) / (max - min) : 0;
  // Where it is first drawn. From then on every frame is drawn below, so React must not move it.
  const [start] = React.useState(goal);
  const before = React.useRef<SVGPathElement>(null), after = React.useRef<SVGPathElement>(null);
  const bead = React.useRef<HTMLDivElement>(null);
  const seen = useInView(bead);
  const state = React.useRef({ x: goal, vx: 0, y: 0, vy: 0, sides: [side(), side()] as [Side, Side], pull: null as Pull | null, drag: null as { x: number; y: number } | null, last: null as { x: number; y: number; at: number } | null });
  const hold = React.useRef<Hold | null>(null);
  const audio = React.useRef<AudioContext | null>(null);
  React.useEffect(() => () => { void audio.current?.close(); audio.current = null; }, []);

  useAnimationFrame((_, delta) => {
    const s = state.current, dt = Math.min(0.034, delta / 1000);
    const lines = [before.current, after.current];
    if (!seen || !bead.current || !lines[0] || !lines[1]) return;
    const toX = s.drag ? s.drag.x : goal, toY = s.drag ? s.drag.y : 0;
    if (calm) { s.x = toX; s.y = 0; s.vx = s.vy = 0; } else {
      // Springs with just enough damping to settle without going past.
      for (let k = 0; k < 4; k++) {
        const h = dt / 4;
        s.vx += ((toX - s.x) * 900 - s.vx * 60) * h; s.x += s.vx * h;
        s.vy += ((toY - s.y) * 500 - s.vy * 45) * h; s.y += s.vy * h;
      }
    }
    const lengths = [s.x, 1 - s.x];
    s.sides.forEach((part, i) => {
      if (s.pull?.side === i) pullTones(part, s.pull.at, s.pull.by);
      else swing(part, lengths[i], dt);
      const room = Math.min(1, lengths[i] * 8); // hardly any string left: hardly any room to swing
      let d = "";
      for (let k = 0; k <= POINTS; k++) {
        const f = k / POINTS, x = i ? s.x + (1 - s.x) * f : s.x * f, tilt = i ? s.y * (1 - f) : s.y * f;
        d += `${k ? "L" : "M"}${(x * 100).toFixed(2)} ${(MIDDLE + tilt + room * heightAt(part, f)).toFixed(2)}`;
      }
      if (lines[i]!.getAttribute("d") !== d) lines[i]!.setAttribute("d", d);
    });
    bead.current.style.left = `${s.x * 100}%`;
    bead.current.style.top = `${MIDDLE + s.y}px`;
  });

  const where = (e: React.PointerEvent) => {
    const box = e.currentTarget.getBoundingClientRect();
    return { x: clamp((e.clientX - box.left) / box.width, 0, 1), y: e.clientY - box.top - MIDDLE, width: box.width };
  };
  /** Which side of the bead a place is on, and how far along that side. */
  const spotOf = (x: number) => {
    const b = state.current.x, i: 0 | 1 = x < b ? 0 : 1, length = i ? 1 - b : b;
    return { side: i, length, at: i ? (x - b) / Math.max(0.001, length) : x / Math.max(0.001, length) };
  };
  const note = (length: number, loud: number) => { if (sound && audio.current) play(audio.current, 165 / Math.max(0.16, length), loud); };

  const drop = () => {
    const s = state.current;
    if (s.pull) {
      note(s.pull.side ? 1 - s.x : s.x, Math.min(1, Math.abs(s.pull.by) / REACH));
      if (calm) pullTones(s.sides[s.pull.side], 0.5, 0);
    }
    s.pull = null; s.drag = null; hold.current = null;
  };

  return (
    <div data-slot="string-slider-string" className={cn("-mb-2 mx-2 mt-1", className)} {...props}>
      <div
        className="relative cursor-pointer touch-none text-(--string)" style={{ height: HEIGHT }}
        onMouseDown={(e) => e.preventDefault()} // or the click would take the focus away from the bead
        onPointerDown={(e) => {
          const p = where(e), b = state.current.x;
          e.currentTarget.setPointerCapture(e.pointerId);
          bead.current?.focus({ preventScroll: true, focusVisible: false } as FocusOptions); // the ring is for the keyboard
          if (sound) { audio.current ??= new AudioContext(); void audio.current.resume(); }
          const near = Math.abs(p.x - b) * p.width < 26;
          hold.current = { kind: near ? "bead" : "wait", x: p.x, y: p.y, grab: near ? p.x - b : 0 };
        }}
        onPointerMove={(e) => {
          const p = where(e), s = state.current, h = hold.current;
          if (!h) {
            // Crossing the string without pressing strums it.
            const last = s.last;
            s.last = { x: p.x, y: p.y, at: e.timeStamp };
            if (calm || e.pointerType !== "mouse" || !last || e.timeStamp - last.at > 100 || last.y * p.y > 0 || last.y === p.y) return;
            const { side: i, at, length } = spotOf(p.x);
            if (length * p.width < 40 || Math.abs(p.x - s.x) * p.width < 18) return;
            const force = clamp((p.y - last.y) * 26, -300, 300);
            for (let n = 1; n <= TONES; n++) s.sides[i].speed[n - 1] += (force * Math.sin(n * Math.PI * at)) / n;
            note(length, Math.abs(force) / 600);
            return;
          }
          const dx = (p.x - h.x) * p.width, dy = p.y - h.y;
          if (h.kind === "wait" && Math.hypot(dx, dy) > 5) {
            // Along the string takes the bead with you, across it plucks.
            const long = spotOf(h.x).length * p.width > 40;
            h.kind = Math.abs(dy) > Math.abs(dx) && long ? "pluck" : "bead";
          }
          if (h.kind === "bead") {
            const x = clamp(p.x - h.grab, 0, 1);
            s.drag = { x, y: 20 * Math.tanh(dy / 70) };
            set(min + x * (max - min));
          }
          if (h.kind === "pluck") {
            const spot = spotOf(clamp(p.x, 0, 1)), kept = s.pull?.side ?? spot.side;
            const at = spot.side === kept ? spot.at : kept ? 0 : 1; // stays on the side where it began
            const room = Math.min(1, (kept ? 1 - s.x : s.x) * 3); // a short side gives less
            s.pull = { side: kept, at, by: REACH * room * Math.tanh((dy * 1.1) / REACH) };
          }
        }}
        onPointerUp={() => {
          const h = hold.current;
          if (h?.kind === "wait") set(min + h.x * (max - min));
          drop();
        }}
        onPointerCancel={drop} onPointerLeave={() => { state.current.last = null; }}
      >
        <svg viewBox={`0 0 100 ${HEIGHT}`} preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path ref={after} data-slot="string-slider-string-rest" vectorEffect="non-scaling-stroke" className={cn("stroke-muted-foreground/40", classNames?.rest)} d={`M${start * 100} ${MIDDLE}L100 ${MIDDLE}`} />
          <path ref={before} data-slot="string-slider-string-string" vectorEffect="non-scaling-stroke" className={classNames?.string} stroke="currentColor" d={`M0 ${MIDDLE}L${start * 100} ${MIDDLE}`} />
        </svg>
        <i data-slot="string-slider-string-start" aria-hidden className={cn("absolute left-0 size-2.5 -translate-1/2 rounded-full bg-current", classNames?.start)} style={{ top: MIDDLE }} />
        <i data-slot="string-slider-string-end" aria-hidden className={cn("absolute left-full size-2.5 -translate-1/2 rounded-full bg-[color-mix(in_oklab,var(--muted-foreground)_40%,var(--card))]", classNames?.end)} style={{ top: MIDDLE }} />
        <div
          ref={bead} data-slot="string-slider-string-bead" role="slider" tabIndex={0} aria-label={label} aria-labelledby={label ? undefined : labelId} aria-valuemin={min} aria-valuemax={max} aria-valuenow={value} aria-valuetext={write(words.value, { value: print(value), count: value })}
          className={cn("absolute size-8 -translate-1/2 cursor-grab rounded-full border-[3px] border-card bg-current outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 active:cursor-grabbing", classNames?.bead)}
          style={{ left: `${start * 100}%`, top: MIDDLE }}
          onKeyDown={(e) => {
            const leap = Math.max(step, (max - min) / 10);
            const to = { ArrowRight: value + step, ArrowUp: value + step, ArrowLeft: value - step, ArrowDown: value - step, PageUp: value + leap, PageDown: value - leap, Home: min, End: max }[e.key];
            if (to !== undefined) { e.preventDefault(); set(to); }
          }}
        />
      </div>
    </div>
  );
}

/** A plucked string: a burst of noise going round a loop that gets softer each time. */
function play(audio: AudioContext, pitch: number, loud: number) {
  if (audio.state !== "running" || loud < 0.03) return;
  const rate = audio.sampleRate, loop = Math.round(rate / pitch), buffer = audio.createBuffer(1, rate * 1.4, rate), wave = buffer.getChannelData(0);
  let soft = 0;
  for (let i = 0; i < loop; i++) wave[i] = soft += (Math.random() * 2 - 1 - soft) * 0.35;
  for (let i = loop; i < wave.length; i++) wave[i] = (wave[i - loop] + wave[Math.max(0, i - loop - 1)]) * 0.498;
  const source = audio.createBufferSource(), volume = audio.createGain();
  source.buffer = buffer;
  volume.gain.setValueAtTime(0.35 * loud, audio.currentTime);
  volume.gain.linearRampToValueAtTime(0, audio.currentTime + 1.4);
  source.connect(volume).connect(audio.destination);
  source.start();
}

const StringSlider = Object.assign(StringSliderRoot, {
  Label: StringSliderLabel,
  Value: StringSliderValue,
  String: StringSliderString,
});

export { StringSlider, StringSliderLabel, StringSliderValue, StringSliderString, type StringSliderLabels };

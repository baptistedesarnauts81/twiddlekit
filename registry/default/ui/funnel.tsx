"use client";

import * as React from "react";
import { motion, useAnimationFrame, useInView, useReducedMotion, useSpring, useTransform } from "motion/react";

import { cn } from "@/lib/utils";
import { withLabels, write, type ClassNames, type Label } from "@/registry/default/lib/twiddlekit";

type FunnelStep = { label: string; value: number };
/** The texts the funnel writes. Numbers and shares come formatted. */
type FunnelLabels = {
  /** Under the big share. `count` is the plain value, for plurals. */
  note: Label<{ value: string; total: string; count: number }>;
  /** On the way to a step: how many leave, and the same where most people do. */
  leave: Label<{ rate: string }>;
  worst: Label<{ rate: string }>;
  /** While someone tries out a change: the title, and the note, where `real` is the real number. */
  trying: Label<{ step: string; rate: string }>;
  instead: Label<{ value: string; real: string }>;
  /** Without steps. */
  empty: string;
  /** A grip and where it is, for screen readers. `value` is how many get to the last step, `last`. */
  whatIf: Label<{ step: string }>;
  whatIfValue: Label<{ rate: string; value: string; last: string }>;
};
const LABELS: FunnelLabels = {
  note: "{value} of {total}", leave: "{rate} leave", worst: "Biggest leak, {rate}",
  trying: "{step} at {rate}", instead: "{value} instead of {real}", empty: "Nothing yet",
  whatIf: "What if more people went on to: {step}", whatIfValue: "{rate}, {value} {last}",
};

type FunnelContextValue = {
  steps: FunnelStep[];
  /** The value of each step as it is shown: the real one, or what it would be while someone pulls a grip. */
  flow: number[];
  /** The part of the step before that goes on to each step, from 0 to 1. */
  rates: number[];
  /** The value as wide as the whole stream. */
  full: number;
  /** The step that loses the most people on the way to it. 0 when nobody leaves. */
  worst: number;
  picked: number | null;
  pick: (step: number | null) => void;
  pulled: number | null;
  pull: (what: { step: number; rate: number } | null) => void;
  print: (value: number) => string;
  percent: (part: number) => string;
  words: FunnelLabels;
  /** The grips on the edge of the stream, for the stream to carry along. */
  grips: React.RefObject<Map<number, HTMLElement>>;
};
const FunnelContext = React.createContext<FunnelContextValue | null>(null);

function useFunnel() {
  const context = React.useContext(FunnelContext);
  if (!context) throw new Error("Funnel parts must be placed inside <Funnel>.");
  return context;
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** Writes a share, such as 27%, 3.5% or 0.21%. It never rounds a few people away: not to 0%, and not to 100%. */
function percentIn(locale: string) {
  const styles = [0, 1, 2].map((digits) => new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: digits }));
  return (part: number) => {
    if (part > 0 && part < 0.0001) return `<${styles[2].format(0.0001)}`;
    if (part > 0.995 && part < 1) return styles[1].format(Math.min(part, 0.999));
    return styles[part === 0 || part >= 0.0995 ? 0 : part >= 0.00995 ? 1 : 2].format(part);
  };
}

type FunnelProps = React.ComponentProps<"div"> & {
  /** From everyone at the start to the few at the end. */
  steps: FunnelStep[];
  locale?: string;
  /** Any `Intl.NumberFormat` options, such as `{ notation: "compact" }`. */
  format?: Intl.NumberFormatOptions;
  labels?: Partial<FunnelLabels>;
};

/**
 * Visitors pour from step to step, and the ones who leave sink away under the stream.
 * Its colours are two CSS variables: `className="[--funnel:var(--chart-1)] [--funnel-end:var(--chart-2)]"`.
 */
function FunnelRoot({ steps, locale = "en-US", format, labels, className, children, ...props }: FunnelProps) {
  const [picked, pick] = React.useState<number | null>(null);
  const [what, pull] = React.useState<{ step: number; rate: number } | null>(null);
  const grips = React.useRef(new Map<number, HTMLElement>());
  const context = React.useMemo<FunnelContextValue>(() => {
    const pulled = what && what.step < steps.length ? what : null;
    const real = steps.map((step, i) => (i && steps[i - 1].value > 0 ? Math.max(0, step.value) / steps[i - 1].value : 0));
    const rates = real.map((rate, i) => (pulled?.step === i ? pulled.rate : rate));
    const flow = steps.map((step) => Math.max(0, step.value));
    for (let i = pulled?.step ?? steps.length; i < steps.length; i++) flow[i] = flow[i - 1] * rates[i];
    const lost = real.map((rate, i) => (i && steps[i - 1].value > 0 ? 1 - rate : 0));
    const number = new Intl.NumberFormat(locale, { maximumFractionDigits: format?.minimumFractionDigits ?? 0, ...format });
    return {
      steps, flow, rates, pick, pull, grips, picked: picked !== null && picked < steps.length ? picked : null, pulled: pulled?.step ?? null,
      full: Math.max(1, ...steps.map((step) => step.value)),
      worst: Math.max(...lost) > 0 ? lost.indexOf(Math.max(...lost)) : 0,
      print: (value) => number.format(value),
      percent: percentIn(locale),
      words: withLabels(LABELS, labels),
    };
  }, [steps, what, picked, locale, format, labels]);
  return (
    <FunnelContext.Provider value={context}>
      <div
        data-slot="funnel"
        className={cn("w-full max-w-[400px] select-none overflow-hidden rounded-3xl border bg-card pt-5 text-card-foreground [--funnel-end:var(--sale)] [--funnel:var(--visitor)]", className)}
        {...props}
      >
        {children}
      </div>
    </FunnelContext.Provider>
  );
}

/* ---------- words ---------- */

/** A number that counts to its new value, with the words around it. */
function Count({ value, text }: { value: number; text: (value: number) => string }) {
  const smooth = useSpring(value, { stiffness: 240, damping: 31 });
  React.useEffect(() => { smooth.set(value); }, [value, smooth]);
  return <motion.span>{useTransform(smooth, (v) => text(Math.max(0, v)))}</motion.span>;
}

/** The title. It names the step someone points at, or the change they are trying out. */
function FunnelTitle({ className, children, ...props }: React.ComponentProps<"p">) {
  const { steps, rates, picked, pulled, percent, words } = useFunnel();
  return (
    <p data-slot="funnel-title" className={cn("truncate px-6 text-[15px] leading-7 text-muted-foreground", className)} {...props}>
      {pulled !== null ? write(words.trying, { step: steps[pulled].label, rate: percent(rates[pulled]) }) : picked !== null ? steps[picked].label : children}
    </p>
  );
}

/** How many of the people at the start get to the end, or to the step someone points at. */
function FunnelValue({ className, ...props }: Omit<React.ComponentProps<"p">, "children">) {
  const { steps, flow, picked, pulled, percent } = useFunnel();
  const to = pulled === null && picked !== null ? picked : steps.length - 1;
  return (
    <p data-slot="funnel-value" className={cn("px-6 text-[52px] font-semibold leading-[1.15] tracking-tight tabular-nums", className)} {...props}>
      <Count value={flow[0] ? flow[to] / flow[0] : 0} text={percent} />
    </p>
  );
}

/** The same in numbers, such as "168 of 4,820". While someone tries out a change it compares: "255 instead of 168". */
function FunnelNote({ className, ...props }: Omit<React.ComponentProps<"p">, "children">) {
  const { steps, flow, picked, pulled, print, words } = useFunnel();
  const last = steps.length - 1, to = pulled === null && picked !== null ? picked : last;
  return (
    <p data-slot="funnel-note" className={cn("px-6 text-[15px] leading-7 text-muted-foreground tabular-nums", className)} {...props}>
      {!steps.length ? words.empty : (
        <Count
          value={flow[to]}
          text={(v) => pulled === null ? write(words.note, { value: print(v), total: print(flow[0]), count: v }) : write(words.instead, { value: print(v), real: print(steps[last].value) })}
        />
      )}
    </p>
  );
}

/* ---------- the flow ---------- */

const ROW = 48; // px where the stream keeps its width, one stretch for each step
const TAIL = 26; // px the end of the stream runs on, out of the card
const POUR = 420; // px a second at which a change travels down the stream
const gapOf = (count: number) => (count > 5 ? 36 : 50); // px between two steps, where the stream gets narrower

/** The bend between two widths: straight down at both ends, with round corners. */
const BEND = Array.from({ length: 65 }, (_, i) => {
  let a = 0, b = 1;
  for (let k = 0; k < 20; k++) { const t = (a + b) / 2; if (1.62 * (1 - t) * (1 - t) * t + 1.38 * (1 - t) * t * t + t * t * t < i / 64) a = t; else b = t; }
  return a * a * (3 - 2 * a);
});
const bend = (f: number) => { const at = clamp(f, 0, 1) * 64, i = Math.min(63, Math.floor(at)); return BEND[i] + (BEND[i + 1] - BEND[i]) * (at - i); };

/** Holds the stream and the words beside it. */
function FunnelFlow({ className, style, onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onPointerLeave, ...props }: React.ComponentProps<"div">) {
  const { steps, pick } = useFunnel();
  const gap = gapOf(steps.length);
  const at = (e: React.PointerEvent) => {
    const box = e.currentTarget.getBoundingClientRect();
    const y = ((e.clientY - box.top) * (e.currentTarget as HTMLElement).offsetHeight) / box.height; // also when the page shows it smaller
    pick(clamp(Math.floor((y + gap / 2) / (ROW + gap)), 0, steps.length - 1));
  };
  return (
    <div
      data-slot="funnel-flow" className={cn("relative isolate mt-5 touch-pan-y", className)}
      style={{ height: steps.length * (ROW + gap) - gap + TAIL, ...style }}
      onPointerDown={(e) => { onPointerDown?.(e); at(e); }}
      onPointerMove={(e) => { onPointerMove?.(e); if (e.pointerType === "mouse" || e.buttons) at(e); }}
      onPointerUp={(e) => { onPointerUp?.(e); if (e.pointerType !== "mouse") pick(null); }}
      onPointerCancel={(e) => { onPointerCancel?.(e); pick(null); }} onPointerLeave={(e) => { onPointerLeave?.(e); pick(null); }}
      {...props}
    />
  );
}

/** The words of each step, and how many leave before the next one. */
function FunnelSteps({ className, classNames, ...props }: Omit<React.ComponentProps<"ol">, "children"> & { classNames?: ClassNames<"step" | "leave" | "value" | "label"> }) {
  const { steps, flow, rates, worst, picked, print, percent, words } = useFunnel();
  const gap = gapOf(steps.length);
  return (
    <ol data-slot="funnel-steps" className={cn("absolute inset-y-0 left-6 w-32", className)} {...props}>
      {steps.map((step, i) => (
        <li key={i} data-slot="funnel-steps-step" className={cn("absolute inset-x-0 flex flex-col justify-center", classNames?.step)} style={{ top: i * (ROW + gap), height: ROW }}>
          {i > 0 && (
            <span
              data-slot="funnel-steps-leave" data-worst={i === worst} style={{ top: -gap, height: gap }}
              className={cn(
                "absolute inset-x-0 flex items-center whitespace-nowrap text-sm text-muted-foreground tabular-nums data-[worst=true]:font-medium data-[worst=true]:text-[color-mix(in_oklab,var(--destructive)_80%,var(--foreground))]",
                classNames?.leave,
              )}
            >
              {rates[i] < 1 && flow[i - 1] > 0 && <Count value={1 - rates[i]} text={(v) => write(i === worst ? words.worst : words.leave, { rate: percent(v) })} />}
            </span>
          )}
          <span data-slot="funnel-steps-value" className={cn("text-xl font-semibold leading-6 tracking-tight tabular-nums", classNames?.value)}><Count value={flow[i]} text={print} /></span>
          <span data-slot="funnel-steps-label" className={cn("line-clamp-2 shrink-0 text-[15px] leading-5 text-muted-foreground transition-colors duration-200", i === picked && "text-foreground", classNames?.label)}>{step.label}</span>
        </li>
      ))}
    </ol>
  );
}

type Stream = {
  clock: number;
  /** How wide each step wants to be compared to the one before, and how fast that is changing. */
  rates: number[]; speeds: number[];
  first: number;
  /** How wide the stream has been where each step begins, newest last. */
  past: { at: number; widths: number[] }[];
};

/** How wide the stream was at a step, some time ago. */
function before({ past, clock }: Stream, step: number, ago: number) {
  let i = past.length - 1;
  while (i > 0 && past[i].at > clock - ago) i--;
  const a = past[i], b = past[Math.min(past.length - 1, i + 1)];
  const f = b.at > a.at ? clamp((clock - ago - a.at) / (b.at - a.at), 0, 1) : 0;
  return a.widths[step] + (b.widths[step] - a.widths[step]) * f;
}

/** How wide the stream is at a height, from 0 to 1. A change at one step reaches the next ones a little later. */
function widthAt(s: Stream, y: number, gap: number) {
  const count = s.rates.length, step = clamp(Math.floor(y / (ROW + gap)), 0, count - 1), down = y - step * (ROW + gap);
  const own = before(s, step, down / POUR);
  if (down <= ROW || step === count - 1) return own;
  return own + (before(s, step + 1, 0) - own) * bend((down - ROW) / gap);
}

const startOf = (rates: number[], first: number): Stream => {
  const widths = rates.reduce<number[]>((all, rate, i) => [...all, i ? all[i - 1] * rate : first], []);
  return { clock: 0, rates: [...rates], speeds: rates.map(() => 0), first, past: [{ at: 0, widths }] };
};

/** Everything is drawn 100 wide and stretched to size. `sharp` is how many of those make a pixel. */
function shapeOf(s: Stream, gap: number, sharp: number, swell: number) {
  const count = s.rates.length, end = count * (ROW + gap) - gap + TAIL, n = (value: number) => value.toFixed(2);
  const edge = (y: number) => {
    const wide = widthAt(s, y, gap) * 100, thin = wide > 0 ? Math.max(wide, 3 * sharp) : 0;
    // Long, slow and hardly a pixel high: the edge breathes more than it ripples.
    const wave = Math.sin(y / 27 - s.clock * 1.5) + 0.5 * Math.sin(y / 17 - s.clock * 1.1);
    return thin + swell * wave * Math.min(0.6 * sharp, thin * 0.04);
  };
  const top = edge(0), round = Math.min(10 * sharp, top / 2);
  let body = `M0 10Q0 0 ${n(round)} 0H${n(top - round)}Q${n(top)} 0 ${n(top)} 10`;
  for (let y = 14; y < end; y += 4) body += `L${n(edge(y))} ${y}`;
  body += `L${n(edge(end))} ${end}H0Z`;
  return body;
}

/** Where the edge of the stream is. It never gets thinner than 3 pixels. */
const leftOf = (wide: number) => `max(3px, ${(wide * 100).toFixed(2)}%)`;

const SHEETS = [0, 1 / 3, 2 / 3];
/** What is lost: the same shape again, sinking and getting paler. Only the part that leaves sticks out from under the stream. */
const sheetAt = (start: number, clock: number) => {
  const f = (start + clock / 10) % 1;
  return { transform: `translate(0 ${(46 * f).toFixed(2)})`, opacity: (0.24 * (1 - f) ** 1.3).toFixed(3) };
};

/** The stream. It is as wide as the number of people in it. What is lost sinks away under each step. */
function FunnelStream({ className, classNames, ref, ...props }: Omit<React.ComponentProps<"svg">, "children"> & { classNames?: ClassNames<"flow" | "loss"> }) {
  const { flow, rates, full, pulled, grips } = useFunnel();
  const calm = useReducedMotion();
  const id = React.useId();
  const count = rates.length, gap = gapOf(count), height = Math.max(1, count * (ROW + gap) - gap + TAIL);
  const svg = React.useRef<SVGSVGElement>(null);
  React.useImperativeHandle(ref, () => svg.current as SVGSVGElement);
  const seen = useInView(svg);
  const first = (flow[0] ?? 0) / full;
  const [start] = React.useState(() => startOf(rates, first));
  const state = React.useRef(start);
  // Where it is first drawn, also on the server. From then on every frame is drawn below.
  const [still] = React.useState(() => (count ? shapeOf(start, gap, 0.5, 0) : ""));

  useAnimationFrame((_, delta) => {
    const el = svg.current;
    if (!el || !seen || !el.clientWidth) return;
    let s = state.current;
    if (s.rates.length !== count) s = state.current = startOf(rates, first);
    const dt = Math.min(0.034, delta / 1000), sharp = 100 / el.clientWidth;
    s.clock += dt;
    // Springs with just enough damping to settle without going past.
    const pace = pulled === null ? 9 : 26;
    s.first = calm ? first : s.first + (first - s.first) * Math.min(1, dt * 7);
    for (let i = 1; i < count; i++) {
      if (calm) { s.rates[i] = rates[i]; s.speeds[i] = 0; continue; }
      for (let k = 0; k < 2; k++) {
        s.speeds[i] += ((rates[i] - s.rates[i]) * pace * pace - 2 * pace * s.speeds[i]) * (dt / 2);
        s.rates[i] += s.speeds[i] * (dt / 2);
      }
    }
    const widths = [s.first];
    for (let i = 1; i < count; i++) widths[i] = Math.max(0, s.rates[i]) * (calm ? widths[i - 1] : before(s, i - 1, (ROW + gap) / POUR));
    s.past.push({ at: s.clock, widths });
    while (s.past.length > 2 && s.past[1].at < s.clock - (ROW + gap + TAIL) / POUR - 0.1) s.past.shift();
    if (calm) s.past = [{ at: s.clock, widths }];

    const body = count ? shapeOf(s, gap, sharp, calm ? 0 : Math.min(1, s.clock)) : "";
    el.querySelectorAll("[data-part=body]").forEach((path) => path.setAttribute("d", body));
    if (!calm) el.querySelectorAll("[data-part=sheet]").forEach((sheet, i) => { const { transform, opacity } = sheetAt(SHEETS[i], s.clock); sheet.setAttribute("transform", transform); sheet.setAttribute("opacity", opacity); });
    grips.current.forEach((grip, i) => { grip.style.left = leftOf(widthAt(s, i * (ROW + gap) + ROW / 2, gap)); });
  });

  const last = height - TAIL - ROW;
  return (
    <svg
      ref={svg} data-slot="funnel-stream" viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" aria-hidden
      className={cn("pointer-events-none absolute inset-y-0 right-6 left-42 h-full w-[calc(100%-12rem)] text-(--funnel)", className)} {...props}
    >
      <defs>
        <linearGradient id={`${id}body`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={last - gap} y2={last}>
          <stop stopColor="var(--funnel)" /><stop offset="1" stopColor="var(--funnel-end)" />
        </linearGradient>
      </defs>
      {SHEETS.map((start) => <g key={start} data-slot="funnel-stream-loss" data-part="sheet" className={classNames?.loss} {...sheetAt(start, 0)}><path data-part="body" d={still} fill="currentColor" /></g>)}
      <path data-slot="funnel-stream-flow" data-part="body" className={classNames?.flow} d={still} fill={`url(#${id}body)`} />
    </svg>
  );
}

/**
 * A grip on the edge of the stream at each step, to try out what would happen if more people went on.
 * The stream goes back to the real numbers when someone lets go. Leave it out for a plain chart.
 */
function FunnelWhatIf({ className, classNames, ref, ...props }: Omit<React.ComponentProps<"div">, "children"> & { classNames?: ClassNames<"handle" | "grip"> }) {
  const { steps, flow, rates, full, pull, pulled, grips, print, percent, words } = useFunnel();
  const track = React.useRef<HTMLDivElement>(null);
  React.useImperativeHandle(ref, () => track.current as HTMLDivElement);
  const held = React.useRef<{ x: number; from: number; wide: number } | null>(null);
  const gap = gapOf(steps.length), last = steps.length - 1;
  const drop = () => { held.current = null; pull(null); };
  return (
    <div ref={track} data-slot="funnel-what-if" className={cn("pointer-events-none absolute inset-y-0 right-6 left-42", className)} {...props}>
      {steps.map(({ label }, i) => i > 0 && flow[i - 1] > 0 && (
        <div
          key={i} ref={(grip) => { if (!grip) return; const all = grips.current; all.set(i, grip); return () => { all.delete(i); }; }}
          role="slider" tabIndex={0} aria-label={write(words.whatIf, { step: label })} aria-valuemin={0} aria-valuemax={100}
          aria-valuenow={Math.round(rates[i] * 100)} aria-valuetext={write(words.whatIfValue, { rate: percent(rates[i]), value: print(flow[last]), last: steps[last].label })}
          data-slot="funnel-what-if-handle" data-pulled={pulled === i}
          className={cn("group/grip pointer-events-auto absolute z-10 -ml-4 grid w-8 cursor-ew-resize touch-pan-y place-items-center outline-none", classNames?.handle)}
          style={{ top: i * (ROW + gap), height: ROW, left: leftOf(flow[i] / full) }}
          onPointerDown={(e) => {
            if (e.pointerType === "mouse" && e.button) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            // A thin stream gets more room, or one pixel would change it too much.
            held.current = { x: e.clientX, from: rates[i], wide: Math.max(90, (flow[i - 1] / full) * track.current!.getBoundingClientRect().width) };
          }}
          onPointerMove={(e) => {
            const from = held.current;
            if (from && (pulled === i || Math.abs(e.clientX - from.x) > 2)) pull({ step: i, rate: clamp(from.from + (e.clientX - from.x) / from.wide, 0, 1) });
          }}
          onPointerUp={drop} onPointerCancel={drop} onLostPointerCapture={drop} onBlur={() => pull(null)}
          onKeyDown={(e) => {
            const now = rates[i];
            const to = { ArrowRight: now + 0.01, ArrowUp: now + 0.01, ArrowLeft: now - 0.01, ArrowDown: now - 0.01, PageUp: now + 0.1, PageDown: now - 0.1, Home: 0, End: 1 }[e.key];
            if (e.key === "Escape") pull(null);
            if (to === undefined) return;
            e.preventDefault();
            pull({ step: i, rate: clamp(to, 0, 1) });
          }}
        >
          <span
            data-slot="funnel-what-if-grip"
            className={cn(
              "h-6 w-1.5 rounded-full ring-2 ring-card transition-[height] duration-200 group-hover/grip:h-9", i === last ? "bg-(--funnel-end)" : "bg-(--funnel)",
              "group-focus-visible/grip:outline-[2.5px] outline-offset-3 outline-foreground group-focus-visible/grip:outline-solid group-data-[pulled=true]/grip:h-9 motion-reduce:transition-none", classNames?.grip,
            )}
          />
        </div>
      ))}
    </div>
  );
}

const Funnel = Object.assign(FunnelRoot, {
  Title: FunnelTitle,
  Value: FunnelValue,
  Note: FunnelNote,
  Flow: FunnelFlow,
  Stream: FunnelStream,
  Steps: FunnelSteps,
  WhatIf: FunnelWhatIf,
});

export { Funnel, FunnelTitle, FunnelValue, FunnelNote, FunnelFlow, FunnelStream, FunnelSteps, FunnelWhatIf, type FunnelLabels, type FunnelStep };

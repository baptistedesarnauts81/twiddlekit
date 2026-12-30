"use client";

import * as React from "react";
import { motion, useAnimationFrame, useInView, useReducedMotion, useSpring, useTransform } from "motion/react";

import { cn } from "@/lib/utils";
import { along, clamp, draw as drawLights, flow, noLights, type Lights, type Stream } from "@/registry/default/lib/traffic-river";
import { withLabels, write, type ClassNames, type Label } from "@/registry/default/lib/twiddlekit";
import { useCanvas } from "@/registry/default/hooks/use-canvas";

type TrafficSource = {
  label: string;
  value: number;
  /** Written after the number, such as what this source sold. */
  extra?: string;
  /** Any CSS colour. Left out, each source gets its own shade of the river. */
  color?: string;
};
/** The texts the river writes. Shares come formatted. */
type TrafficRiverLabels = {
  /** The stream that joins the smallest sources. */
  others: string;
  /** Under the total, about the biggest source. */
  biggest: Label<{ source: string; share: string }>;
  /** The same about the source someone points at, whose name is then the title. */
  share: Label<{ source: string; share: string }>;
  /** Without traffic. */
  empty: string;
};
const LABELS: TrafficRiverLabels = {
  others: "Others", biggest: "{source} brings {share} of all traffic", share: "{share} of all traffic", empty: "Nothing yet",
};
type Lane = TrafficSource & { color: string; /** The smallest sources together. */ others?: boolean };

type TrafficRiverContextValue = {
  lanes: Lane[];
  total: number;
  /** The total that fills the river from bank to bank. */
  full: number;
  /** The source someone points at. */
  picked: number | null;
  pick: (lane: number | null) => void;
  print: (value: number) => string;
  percent: (part: number) => string;
  words: TrafficRiverLabels;
  /** The name of each source, for the river to carry along. */
  names: React.RefObject<Map<number, HTMLElement>>;
};
const TrafficRiverContext = React.createContext<TrafficRiverContextValue | null>(null);

function useTrafficRiver() {
  const context = React.useContext(TrafficRiverContext);
  if (!context) throw new Error("TrafficRiver parts must be placed inside <TrafficRiver>.");
  return context;
}

/** Writes a share, such as 27%, 3.5% or 0.21%. It never rounds a few people away: not to 0%, and not to 100%. */
function percentIn(locale: string) {
  const styles = [0, 1, 2].map((digits) => new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: digits }));
  return (part: number) => {
    if (part > 0 && part < 0.0001) return `<${styles[2]!.format(0.0001)}`;
    if (part > 0.995 && part < 1) return styles[1]!.format(Math.min(part, 0.999));
    return styles[part === 0 || part >= 0.0995 ? 0 : part >= 0.00995 ? 1 : 2]!.format(part);
  };
}

/** Shades that stay easy to tell apart when they flow side by side. */
const SHADES = [74, 52, 100, 38, 64, 86, 46, 92];
const shade = (i: number) => `color-mix(in oklab, var(--river) ${SHADES[i % SHADES.length]}%, var(--card))`;

type TrafficRiverProps = React.ComponentProps<"div"> & {
  /** Where visitors come from, from top to bottom. */
  sources: TrafficSource[];
  /** The traffic that fills the river from bank to bank, so one day can be compared with another. Left out, it is the most seen so far. */
  max?: number;
  /** How many streams to draw. The smallest sources beyond that flow together. */
  limit?: number;
  locale?: string;
  /** Any `Intl.NumberFormat` options, such as `{ notation: "compact" }`. */
  format?: Intl.NumberFormatOptions;
  labels?: Partial<TrafficRiverLabels>;
};

/**
 * Each source is a stream, and they join into one river as wide as your traffic.
 * Its colour is one CSS variable: `className="[--river:var(--chart-1)]"`.
 */
function TrafficRiverRoot({ sources, max, limit = 6, locale = "en-US", format, labels, className, children, ...props }: TrafficRiverProps) {
  const [picked, pick] = React.useState<number | null>(null);
  const names = React.useRef(new Map<number, HTMLElement>());
  const total = sources.reduce((sum, source) => sum + Math.max(0, source.value), 0);
  const [most, setMost] = React.useState(total);
  if (total > most) setMost(total);
  const context = React.useMemo<TrafficRiverContextValue>(() => {
    const room = Math.max(1, limit), words = withLabels(LABELS, labels);
    // The biggest ones keep their place and their shade.
    const kept = sources.length > room ? new Set([...sources].sort((a, b) => b.value - a.value).slice(0, room - 1)) : new Set(sources);
    const lanes: Lane[] = sources.map((source, i) => ({ ...source, value: Math.max(0, source.value), color: source.color ?? shade(i) })).filter((_, i) => kept.has(sources[i]!));
    if (kept.size < sources.length) {
      const rest = sources.filter((source) => !kept.has(source));
      lanes.push({ label: words.others, others: true, value: rest.reduce((sum, source) => sum + Math.max(0, source.value), 0), color: "color-mix(in oklab, var(--muted-foreground) 45%, var(--card))" });
    }
    const number = new Intl.NumberFormat(locale, { maximumFractionDigits: format?.minimumFractionDigits ?? 0, ...format });
    return {
      lanes, total, full: Math.max(1, total, max ?? most), pick, names,
      picked: picked !== null && picked < lanes.length ? picked : null,
      print: (value) => number.format(value),
      percent: percentIn(locale),
      words,
    };
  }, [sources, total, max, most, limit, labels, picked, locale, format]);
  return (
    <TrafficRiverContext.Provider value={context}>
      <div
        data-slot="traffic-river"
        className={cn("w-full max-w-[460px] select-none overflow-hidden rounded-3xl border bg-card pt-5 text-card-foreground [--river:var(--visitor)]", className)}
        {...props}
      >
        {children}
      </div>
    </TrafficRiverContext.Provider>
  );
}

/* ---------- words ---------- */

/** A number that counts to its new value. */
function Count({ value, print }: { value: number; print: (value: number) => string }) {
  const smooth = useSpring(value, { stiffness: 170, damping: 26.1 });
  React.useEffect(() => { smooth.set(value); }, [value, smooth]);
  return <motion.span>{useTransform(smooth, (v) => print(Math.max(0, v)))}</motion.span>;
}

/** The title. It names the source someone points at. */
function TrafficRiverTitle({ className, children, ...props }: React.ComponentProps<"p">) {
  const { lanes, picked } = useTrafficRiver();
  return <p data-slot="traffic-river-title" className={cn("truncate px-6 text-[15px] leading-7 text-muted-foreground", className)} {...props}>{picked === null ? children : lanes[picked]!.label}</p>;
}

/** All the traffic together, or that of the source someone points at. */
function TrafficRiverValue({ className, ...props }: Omit<React.ComponentProps<"p">, "children">) {
  const { lanes, total, picked, print } = useTrafficRiver();
  return (
    <p data-slot="traffic-river-value" className={cn("px-6 text-[52px] font-semibold leading-[1.15] tracking-tight tabular-nums", className)} {...props}>
      <Count value={picked === null ? total : lanes[picked]!.value} print={print} />
    </p>
  );
}

/** The biggest source, or the share of the one someone points at. */
function TrafficRiverNote({ className, ...props }: Omit<React.ComponentProps<"p">, "children">) {
  const { lanes, total, picked, percent, words } = useTrafficRiver();
  const biggest = lanes.reduce((best, lane, i) => (!lane.others && lane.value > lanes[best]!.value ? i : best), 0), lane = lanes[picked ?? biggest];
  return (
    <p data-slot="traffic-river-note" className={cn("truncate px-6 text-[15px] leading-7 text-muted-foreground tabular-nums", className)} {...props}>
      {total > 0 && lane ? write(picked === null ? words.biggest : words.share, { source: lane.label, share: percent(lane.value / total) }) : words.empty}
    </p>
  );
}

/* ---------- the river ---------- */

const heightOf = (count: number) => 300 + Math.max(0, count - 6) * 31; // px
const NAME = 23; // px above each stream, for its name
const WIDE = 114; // px from bank to bank when the river is full
/** Px from the edge where the names are. No stream turns to the others before that. */
const roomForNames = (lanes: { extra?: string }[]) => (lanes.some((lane) => lane.extra) ? 200 : 150);
const SWELL = 200; // px a second at which a change travels down the river
const POINTS = 56;

type River = {
  clock: number;
  values: number[]; speeds: number[]; full: number;
  /** The value of each source a moment ago, newest last. */
  past: { at: number; values: number[] }[];
  /** The value each stream has room for. It stays until the last high water has passed the names. */
  room: number[];
  lights: Lights;
};

const clear = (values: number[], full: number): River => ({
  clock: 0, values: [...values], speeds: values.map(() => 0), full, past: [{ at: 0, values: [...values] }],
  room: [...values], lights: noLights(values.length),
});
/** Makes room when sources come and go. `from` says where each one was, or -1 for a new one, which starts dry. */
function rearrange(r: River, from: number[]): River {
  const take = (list: number[]) => from.map((i) => (i < 0 ? 0 : list[i]!));
  return {
    ...r, values: take(r.values), speeds: take(r.speeds), room: take(r.room),
    past: r.past.map(({ at, values }) => ({ at, values: take(values) })),
    lights: {
      ...r.lights, due: take(r.lights.due), made: from.map((i) => (i < 0 ? 1 : r.lights.made[i]!)), // 1: a new stream starts at its source
      all: r.lights.all.map((light) => ({ ...light, lane: from.indexOf(light.lane) })),
    },
  };
}
const ease = (f: number) => { const t = clamp(f, 0, 1); return t * t * t * (t * (6 * t - 15) + 10); };

/** Finds the values from some time ago. */
function valuesAt(past: River["past"], then: number, last = past.length - 1) {
  let i = last;
  while (i > 0 && past[i]!.at > then) i--;
  const a = past[i]!, b = past[Math.min(past.length - 1, i + 1)]!, f = b.at > a.at ? clamp((then - a.at) / (b.at - a.at), 0, 1) : 0;
  return { i, values: a.values.map((value, k) => value + (b.values[k]! - value) * f) };
}

function courseOf({ values, room: rooms, full, past, clock }: River, width: number, swell: number, names: number) {
  const count = values.length, height = heightOf(count), scale = WIDE / full;
  const wideOf = (value: number) => (value > 0.01 ? Math.max(2, value * scale) : 0);
  const inlets: number[] = [], now = rooms.map(wideOf), sum = now.reduce((a, b) => a + b, 0);
  const room = Math.max(0, height - NAME * count - sum) / (count + 0.4);
  let y = room * 0.3;
  for (const w of now) { inlets.push(y + NAME + w / 2); y += NAME + w + room; }

  const steps = Array.from({ length: POINTS + 1 }, (_, k) => (k / POINTS) * width), dx = width / POINTS;
  // The river runs where most of the water comes in, so the big streams turn the least.
  const most = sum ? now.reduce((all, w, i) => all + w * inlets[i]!, 0) / sum : height / 2, middle = most * 0.7 + (height * 0.55) * 0.3;
  const bed = (x: number) => middle + 13 * Math.sin((x / width) * 5 - 2.6) * ease((x / width - 0.25) / 0.5);
  const lanes: Stream[] = values.map(() => ({ middle: [], half: [], wide: [] }));
  // How far each stream has to come to join the others. The nearest ones meet first.
  let above = -sum / 2;
  const far = now.map((w, i) => { const at = middle + above + w / 2; above += w; return Math.min(1, Math.abs(inlets[i]! - at) / 126); });
  const from = Math.min(names, width * 0.5);
  let last = past.length - 1;
  steps.forEach((x, k) => {
    const then = valuesAt(past, clock - x / SWELL, last), wide = then.values.map(wideOf);
    last = then.i;
    const lean = Math.hypot(1, (bed(x + 1) - bed(x - 1)) / 2);
    let offset = -wide.reduce((p, q) => p + q, 0) / 2;
    wide.forEach((w, i) => {
      const joined = ease((x - from) / (width * (0.64 + 0.24 * far[i]!) - from));
      lanes[i]!.middle.push(inlets[i]! + (bed(x) + (offset + w / 2) * lean - inlets[i]!) * joined);
      lanes[i]!.wide.push(w);
      offset += w;
      // Side by side, the streams keep their own water for a while. Its edges curl.
      if (k && i && swell) {
        const thin = Math.min(w, wide[i - 1]!), curl = swell * joined * Math.min(1.9, thin * 0.22) * Math.sin(x / 13 - clock * 3.4 + i * 2.1);
        lanes[i]!.middle[k]! += curl / 2; lanes[i]!.wide[k]! -= curl;
        lanes[i - 1]!.middle[k]! += curl / 2; lanes[i - 1]!.wide[k]! += curl;
      }
    });
  });
  for (const lane of lanes) {
    lane.half = lane.wide.map((w, k) => {
      const slope = (lane.middle[Math.min(POINTS, k + 1)]! - lane.middle[Math.max(0, k - 1)]!) / (dx * (k && k < POINTS ? 2 : 1));
      return (w / 2) * Math.hypot(1, slope);
    });
  }
  return { lanes, tops: inlets.map((at, i) => at - now[i]! / 2 - NAME) };
}

/** The outline of a stream, 100 wide, to be stretched to size. */
function outline({ middle, half, wide }: Stream) {
  if (!wide.some((w) => w > 0)) return "";
  // A hair more at the bottom, so no light shows between two streams.
  return `M${curve(middle.map((y, k) => y - half[k]!))}L${curve(middle.map((y, k) => y + half[k]! + 0.35), true)}Z`;
}
/** A smooth line through a height at every point. */
function curve(heights: number[], back = false) {
  const at = (k: number) => `${((k / POINTS) * 100).toFixed(2)} ${heights[k]!.toFixed(2)}`;
  const between = (k: number, next: number) => `${(((k + next) / 2 / POINTS) * 100).toFixed(2)} ${((heights[k]! + heights[next]!) / 2).toFixed(2)}`;
  let d = at(back ? POINTS : 0);
  for (let i = 1; i < POINTS; i++) { const k = back ? POINTS - i : i; d += `Q${at(k)} ${between(k, back ? k - 1 : k + 1)}`; }
  return `${d}L${at(back ? 0 : POINTS)}`;
}
/** Where a stream would run. It only shows while the stream is dry. */
const bedOf = ({ middle, wide }: Stream) => (wide.some((w) => !w) ? `M${curve(middle)}` : "");

/** Holds the water and the names. It is as high as the number of streams asks for. */
function TrafficRiverMap({ className, style, ...props }: React.ComponentProps<"div">) {
  const { lanes } = useTrafficRiver();
  return <div data-slot="traffic-river-map" className={cn("relative isolate mt-4", className)} style={{ ...style, height: heightOf(lanes.length) }} {...props} />;
}

/** The name and the number of each source, above its stream. */
function TrafficRiverSources({ className, classNames, ...props }: Omit<React.ComponentProps<"ul">, "children"> & { classNames?: ClassNames<"source" | "name" | "value" | "extra"> }) {
  const { lanes, full, names, picked, pick, print } = useTrafficRiver();
  // Where they are first drawn, also on the server. From then on the river carries them.
  const [tops] = React.useState(() => courseOf(clear(lanes.map((lane) => lane.value), full), 400, 0, roomForNames(lanes)).tops);
  return (
    <ul data-slot="traffic-river-sources" className={cn("pointer-events-none absolute inset-0", className)} {...props}>
      {lanes.map(({ label, value, extra }, i) => (
        <li
          key={i} data-slot="traffic-river-sources-source" ref={(name) => { if (!name) return; const all = names.current; all.set(i, name); return () => { all.delete(i); }; }}
          className={cn("pointer-events-auto absolute left-6 top-0 flex gap-1.5 whitespace-nowrap text-sm leading-[21px] transition-opacity duration-300", picked !== null && picked !== i && "opacity-40", roomForNames(lanes) > 150 ? "max-w-64" : "max-w-36", classNames?.source)}
          style={{ transform: `translateY(${tops[i] ?? 0}px)` }}
          onPointerEnter={(e) => { if (e.pointerType === "mouse") pick(i); }} onPointerLeave={(e) => { if (e.pointerType === "mouse") pick(null); }}
        >
          <span data-slot="traffic-river-sources-name" className={cn("truncate font-medium", classNames?.name)}>{label}</span>
          <span data-slot="traffic-river-sources-value" className={cn("text-muted-foreground tabular-nums", classNames?.value)}><Count value={value} print={print} /></span>
          {extra && <span data-slot="traffic-river-sources-extra" className={cn("font-medium text-sale tabular-nums", classNames?.extra)}>{extra}</span>}
        </li>
      ))}
    </ul>
  );
}

/** The streams and the river. Point at the water to part it, and to follow one source all the way down. */
function TrafficRiverWater({
  className, classNames, ref, onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onPointerLeave, ...props
}: Omit<React.ComponentProps<"div">, "children"> & { classNames?: ClassNames<"bed" | "stream" | "river" | "lights"> }) {
  const { lanes, full, names, picked, pick } = useTrafficRiver();
  const calm = useReducedMotion();
  const id = React.useId();
  const box = React.useRef<HTMLDivElement>(null), canvas = React.useRef<HTMLCanvasElement>(null);
  React.useImperativeHandle(ref, () => box.current as HTMLDivElement);
  const seen = useInView(box);
  const [start] = React.useState(() => clear(lanes.map((lane) => lane.value), full));
  const [still] = React.useState(() => courseOf(start, 400, 0, roomForNames(lanes)).lanes);
  const river = React.useRef(start);
  const known = React.useRef(lanes.map((lane) => lane.label));
  const courses = React.useRef<Stream[]>(still);
  const rest = React.useRef<{ lane: number | null; timer: number }>({ lane: null, timer: 0 });
  React.useEffect(() => () => clearTimeout(rest.current.timer), []);

  useAnimationFrame((_, delta) => {
    const el = box.current, width = el?.clientWidth;
    if (!el || !width || !seen) return;
    const labels = lanes.map((lane) => lane.label);
    if (labels.join("\n") !== known.current.join("\n")) river.current = rearrange(river.current, labels.map((label) => known.current.indexOf(label)));
    known.current = labels;
    const r = river.current, dt = Math.min(0.034, delta / 1000);
    r.clock += dt;
    lanes.forEach(({ value }, i) => {
      if (calm) { r.values[i] = value; r.speeds[i] = 0; return; }
      // Springs with just enough damping to settle without going past.
      for (let k = 0; k < 2; k++) { r.speeds[i]! += ((value - r.values[i]!) * 49 - 14 * r.speeds[i]!) * (dt / 2); r.values[i]! += r.speeds[i]! * (dt / 2); }
    });
    r.full = calm ? full : r.full + (full - r.full) * Math.min(1, dt * 5);
    r.past.push({ at: r.clock, values: [...r.values] });
    while (r.past.length > 2 && r.past[1]!.at < r.clock - width / SWELL - 0.1) r.past.shift();
    if (calm) r.past = [{ at: r.clock, values: [...r.values] }];
    const edge = roomForNames(lanes), passing = valuesAt(r.past, r.clock - edge / SWELL).values;
    r.room = r.room.map((room, i) => (calm ? r.values[i]! : Math.max(r.values[i]!, room + (Math.max(passing[i]!, r.values[i]!) - room) * Math.min(1, dt * 7))));

    const { lanes: course, tops } = courseOf(r, width, calm ? 0 : Math.min(1, r.clock), edge);
    courses.current = course;
    const shapes = course.map(outline);
    const draw = (part: string, d: string) => el.querySelector(`[data-part="${part}"]`)?.setAttribute("d", d);
    shapes.forEach((d, i) => { draw(`lane-${i}`, d); draw(`bed-${i}`, bedOf(course[i]!)); });
    draw("mix", shapes.join(""));
    names.current.forEach((name, i) => { name.style.transform = `translateY(${tops[i]?.toFixed(2)}px)`; });
  });

  const color = React.useRef("");
  useCanvas(canvas, ({ g, width, dt, repaint }) => {
    if (calm) return;
    const { lights, clock } = river.current;
    flow(lights, courses.current, width, dt, picked);
    if (repaint) color.current = getComputedStyle(canvas.current!).color;
    g.fillStyle = color.current;
    drawLights(g, lights, courses.current, width, Math.min(1, clock));
  });

  const at = (e: React.PointerEvent) => {
    const area = e.currentTarget.getBoundingClientRect(), { offsetWidth: width, offsetHeight: height } = e.currentTarget as HTMLElement;
    const x = ((e.clientX - area.left) * width) / area.width, y = ((e.clientY - area.top) * height) / area.height; // also when the page shows it smaller
    const lane = courses.current.findIndex(({ middle, half, wide }) => along(wide, x, width) > 0 && Math.abs(y - along(middle, x, width)) <= Math.max(5, along(half, x, width)));
    return { x, y, lane: lane < 0 ? null : lane };
  };
  const leave = () => { river.current.lights.hand.on = false; clearTimeout(rest.current.timer); rest.current.lane = null; pick(null); };
  return (
    <div
      ref={box} data-slot="traffic-river-water" aria-hidden className={cn("absolute inset-0 touch-pan-y", className)}
      onPointerDown={(e) => {
        onPointerDown?.(e);
        if (e.pointerType === "mouse") return;
        const { x, y, lane } = at(e);
        Object.assign(river.current.lights.hand, { x, y, toX: x, toY: y, on: lane !== null });
        pick(lane);
      }}
      onPointerMove={(e) => {
        onPointerMove?.(e);
        const { x, y, lane } = at(e), { hand } = river.current.lights;
        if (!hand.on && hand.size < 1) Object.assign(hand, { x, y });
        Object.assign(hand, { toX: x, toY: y, on: lane !== null });
        // Only once the pointer stays with a stream, so crossing the river doesn't make it flicker.
        if (lane === rest.current.lane) return;
        rest.current.lane = lane;
        clearTimeout(rest.current.timer);
        rest.current.timer = window.setTimeout(() => pick(lane), 110);
      }}
      onPointerUp={(e) => { onPointerUp?.(e); if (e.pointerType !== "mouse") leave(); }}
      onPointerCancel={(e) => { onPointerCancel?.(e); leave(); }} onPointerLeave={(e) => { onPointerLeave?.(e); leave(); }}
      {...props}
    >
      <svg viewBox={`0 0 100 ${heightOf(lanes.length)}`} preserveAspectRatio="none" className="size-full" fill="none">
        <defs>
          <linearGradient id={`${id}mix`} gradientUnits="userSpaceOnUse" x1="58" x2="100" y1="0" y2="0">
            <stop stopColor="var(--river)" stopOpacity="0" /><stop offset="1" stopColor="var(--river)" />
          </linearGradient>
        </defs>
        {lanes.map((_, i) => <path key={i} data-slot="traffic-river-water-bed" data-part={`bed-${i}`} d={still[i] && bedOf(still[i])} className={cn("stroke-border", classNames?.bed)} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />)}
        {lanes.map(({ color }, i) => (
          <path
            key={i} data-slot="traffic-river-water-stream" data-part={`lane-${i}`} d={still[i] && outline(still[i])} style={{ fill: color }}
            className={cn("transition-opacity duration-300", picked !== null && picked !== i && "opacity-30", classNames?.stream)}
          />
        ))}
        <path data-slot="traffic-river-water-river" data-part="mix" d={still.map(outline).join("")} fill={`url(#${id}mix)`} className={cn("transition-opacity duration-300", picked !== null && "opacity-0", classNames?.river)} />
      </svg>
      <canvas ref={canvas} data-slot="traffic-river-water-lights" className={cn("pointer-events-none absolute inset-0 size-full text-white", classNames?.lights)} />
    </div>
  );
}

const TrafficRiver = Object.assign(TrafficRiverRoot, {
  Title: TrafficRiverTitle,
  Value: TrafficRiverValue,
  Note: TrafficRiverNote,
  Map: TrafficRiverMap,
  Water: TrafficRiverWater,
  Sources: TrafficRiverSources,
});

export { TrafficRiver, TrafficRiverTitle, TrafficRiverValue, TrafficRiverNote, TrafficRiverMap, TrafficRiverWater, TrafficRiverSources, type TrafficRiverLabels, type TrafficSource };

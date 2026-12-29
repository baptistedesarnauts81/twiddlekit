"use client";

import * as React from "react";
import { useReducedMotion } from "motion/react";

import { cn } from "@/lib/utils";
import { useCanvas, type Frame } from "@/registry/default/hooks/use-canvas";
import { countryDots, landDots, toVec, type Vec } from "@/registry/default/lib/globe-data";
import { withLabels, type ClassNames } from "@/registry/default/lib/twiddlekit";

type GlobeLabels = {
  /** What the globe is, for screen readers. */
  name: string;
};
const LABELS: GlobeLabels = { name: "Globe" };

/** Anything placed on the globe. The parts below add these, and the globe moves and draws them. */
type Marker = {
  kind: "pin" | "pulse" | "country";
  order: number;
  at: Vec;
  label: React.ReactNode;
  swatch: HTMLElement; // hidden element whose text colour is the marker's colour
  color: string;
  size: number; // 0 to 1: how far it has appeared, or gone away again
  gone: boolean;
  age: number;
  shown: number; // seconds since it came up, below 0 while the globe still turns to it
  tall: number; // the latest pin stands tall, and older ones shrink back
  dots: Vec[]; // countries only
  covers: number[]; // which land dots a country takes the place of
};

type World = {
  markers: Map<string, Marker>;
  made: number;
  yaw: number;
  pitch: number;
  yawSpeed: number;
  pitchSpeed: number;
  aim: { yaw: number; pitch: number } | null;
  held: boolean;
  pointer: { x: number; y: number; until: number } | null;
  land: string;
  dots: Vec[];
};

type GlobeContextValue = {
  /** Puts a marker on the globe and returns a function that takes it away again. */
  add: (id: string, marker: Pick<Marker, "kind" | "dots" | "label" | "swatch"> & { focus: boolean; calm: boolean }) => () => void;
  relabel: (id: string, label: React.ReactNode) => void;
  /** The marker the tooltip is about. */
  active: Marker | null;
  locale: string;
  tooltip: React.RefObject<HTMLDivElement | null>;
};
const GlobeContext = React.createContext<GlobeContextValue | null>(null);

function useGlobe() {
  const context = React.useContext(GlobeContext);
  if (!context) throw new Error("Globe parts must be placed inside <Globe>.");
  return context;
}

const TURN = 2 * Math.PI;
const WAVE = 1.5; // seconds a ripple lasts
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Turn the globe so that a point faces the viewer, slightly above the middle so a pin is seen from the side. */
const facing = ([x, y, z]: Vec) => ({ yaw: -Math.atan2(x, z), pitch: clamp(Math.asin(y) - 0.22, -0.6, 0.8) });

type GlobeProps = React.ComponentProps<"div"> & {
  /** Turns slowly when nobody touches it. */
  autoRotate?: boolean;
  /** The language of the country names. */
  locale?: string;
  labels?: Partial<GlobeLabels>;
  classNames?: ClassNames<"sea" | "dots">;
};

/**
 * A globe made of dots. Put countries, pins and pulses inside it, in any order.
 * Drag it to spin it. Its colours are CSS variables: `--globe-sea` and `--globe-land`.
 */
function GlobeRoot({
  autoRotate = false,
  locale = "en",
  labels,
  classNames,
  className,
  children,
  ...props
}: GlobeProps) {
  const canvas = React.useRef<HTMLCanvasElement>(null);
  const world = React.useRef<World>({
    markers: new Map(), made: 0, yaw: 1.2, pitch: 0.35, yawSpeed: 0, pitchSpeed: 0, aim: null,
    held: false, pointer: null, land: "", dots: [],
  });
  const [active, setActive] = React.useState<Marker | null>(null);
  const calm = useReducedMotion();
  const tooltip = React.useRef<HTMLDivElement>(null);

  // These never change, so a marker is only added again when it has moved.
  const actions = React.useMemo<Pick<GlobeContextValue, "add" | "relabel">>(() => ({
    add(id, { kind, dots, label, swatch, focus, calm }) {
      const w = world.current, at = middle(dots);
      if (!at) return () => {};
      if (!w.dots.length) w.dots = landDots();
      const marker: Marker = {
        kind, at, dots, label, swatch, order: w.made++, color: getComputedStyle(swatch).color,
        size: kind === "pin" || calm ? 1 : 0, gone: false, age: 0, shown: kind === "pin" && !calm ? -1 : 0, tall: 1,
        covers: kind === "country" ? w.dots.flatMap((v, i) => (dots.some((d) => dot(v, d) > 0.99989) ? [i] : [])) : [],
      };
      w.markers.set(id, marker);
      if (focus) w.aim = facing(at);
      return () => { marker.gone = true; };
    },
    relabel(id, label) {
      const marker = world.current.markers.get(id);
      if (marker) marker.label = label;
    },
  }), []);
  const context = React.useMemo(() => ({ ...actions, active, tooltip, locale }), [actions, active, locale]);

  useCanvas(canvas, (frame) => {
    const w = world.current;
    if (!w.dots.length) w.dots = landDots();
    if (frame.repaint) {
      w.land = getComputedStyle(canvas.current!).color;
      for (const m of w.markers.values()) m.color = getComputedStyle(m.swatch).color;
    }
    turnGlobe(w, frame.dt, autoRotate && !calm, !!calm);
    const next = drawGlobe(w, frame, active, tooltip.current, !!calm);
    if (next !== active) setActive(next);
  });

  const local = (e: React.PointerEvent<HTMLElement>) => {
    const el = e.currentTarget, box = el.getBoundingClientRect();
    // It may be in something that is made smaller.
    const x = ((e.clientX - box.left) * el.offsetWidth) / box.width, y = ((e.clientY - box.top) * el.offsetHeight) / box.height;
    return { x, y, until: e.pointerType === "mouse" ? Infinity : performance.now() + 2000 };
  };
  const drop = () => { world.current.held = false; };

  return (
    <GlobeContext.Provider value={context}>
      <div
        data-slot="globe" role="group" aria-label={withLabels(LABELS, labels).name}
        className={cn("relative aspect-square w-full max-w-sm select-none", className)}
        {...props}
      >
        <div data-slot="globe-sea" className={cn("absolute inset-[8.8%] rounded-full bg-(--globe-sea,var(--card))", classNames?.sea)} />
        <canvas
          ref={canvas} data-slot="globe-dots" aria-hidden
          className={cn("absolute inset-0 size-full cursor-grab touch-pan-y text-(--globe-land,color-mix(in_oklab,var(--muted-foreground)_45%,transparent)) active:cursor-grabbing", classNames?.dots)}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            Object.assign(world.current, { held: true, aim: null, yawSpeed: 0, pitchSpeed: 0, pointer: local(e) });
          }}
          onPointerMove={(e) => {
            const w = world.current, was = w.pointer, now = local(e);
            w.pointer = now;
            if (!w.held || !was) return;
            const reach = e.currentTarget.clientWidth * 0.4, dx = (now.x - was.x) / reach, dy = (now.y - was.y) / reach;
            w.yaw += dx; w.pitch += dy;
            w.yawSpeed = w.yawSpeed * 0.6 + dx * 24; w.pitchSpeed = w.pitchSpeed * 0.6 + dy * 24;
          }}
          onPointerUp={drop} onPointerCancel={drop}
          onPointerLeave={(e) => { if (e.pointerType === "mouse") world.current.pointer = null; }}
        />
        {children}
      </div>
    </GlobeContext.Provider>
  );
}

type PartProps = Omit<React.ComponentProps<"span">, "children"> & {
  /** Shown in the tooltip, and read out by screen readers. */
  label?: React.ReactNode;
  /** Turn the globe to it when it appears. */
  focus?: boolean;
};
type PlaceProps = PartProps & { lat: number; lng: number };

/** Adds a marker while the part is on the page. The element it goes on carries the colour and the label. */
function useMarker(kind: Marker["kind"], place: string, label: React.ReactNode, focus: boolean, ref?: React.Ref<HTMLSpanElement>) {
  const { add, relabel } = useGlobe();
  const swatch = React.useRef<HTMLSpanElement>(null);
  React.useImperativeHandle(ref, () => swatch.current!, []);
  const id = React.useId();
  const calm = !!useReducedMotion();
  const first = React.useRef({ label, focus });

  React.useEffect(() => {
    const [lat, lng] = place.split(",").map(Number);
    const dots = kind === "country" ? countryDots(place) : [toVec(lat, lng)];
    if (swatch.current) return add(id, { kind, dots, swatch: swatch.current, calm, ...first.current });
  }, [add, id, kind, place, calm]);
  React.useEffect(() => {
    first.current = { label, focus };
    relabel(id, label);
  }, [relabel, id, label, focus]);
  return swatch;
}

/** The dot closest to all the others, so a country with land overseas still centres on its mainland. */
function middle(dots: Vec[]): Vec | undefined {
  const some = dots.filter((_, i) => i % Math.ceil(dots.length / 60) === 0);
  const far = (v: Vec) => some.reduce((sum, d) => sum + Math.acos(Math.min(1, dot(v, d))), 0);
  return some.sort((a, b) => far(a) - far(b))[0];
}

/** Fills a country with coloured dots. Fade it with an opacity, such as `text-visitor/40`, to make a heat map. */
function GlobeCountry({
  ref,
  code,
  label: ownLabel,
  focus = false,
  className,
  ...props
}: PartProps & { /** Two-letter ISO code, such as "FR". */ code: string }) {
  const { locale } = useGlobe();
  const label = ownLabel ?? countryName(code, locale);
  const swatch = useMarker("country", code, label, focus, ref);
  return <span ref={swatch} data-slot="globe-country" className={cn("sr-only text-visitor", className)} {...props}>{label}</span>;
}

function countryName(code: string, locale: string) {
  try {
    return new Intl.DisplayNames(locale, { type: "region" }).of(code.toUpperCase());
  } catch {
    return code;
  }
}

/** A pin for something that just happened, such as a sale. The globe turns to it, then a beam of light grows out of the ground and sends a ripple. */
function GlobePin({ ref, lat, lng, label, focus = true, className, ...props }: PlaceProps) {
  const swatch = useMarker("pin", `${lat},${lng}`, label, focus, ref);
  return <span ref={swatch} data-slot="globe-pin" className={cn("sr-only text-sale", className)} {...props}>{label}</span>;
}

/** A small beating dot, such as someone on your site right now. */
function GlobePulse({ ref, lat, lng, label, focus = false, className, ...props }: PlaceProps) {
  const swatch = useMarker("pulse", `${lat},${lng}`, label, focus, ref);
  return <span ref={swatch} data-slot="globe-pulse" className={cn("sr-only text-visitor", className)} {...props}>{label}</span>;
}

/** Shows the label of whatever is under the pointer, or else of the latest pin. */
function GlobeTooltip({ className, ...props }: Omit<React.ComponentProps<"div">, "children">) {
  const { active, tooltip } = useGlobe();
  return (
    <div ref={tooltip} aria-hidden data-slot="globe-tooltip" className="pointer-events-none absolute left-0 top-0 z-10 opacity-0 transition-opacity duration-300">
      {active?.label && (
        <div className={cn("whitespace-nowrap rounded-full bg-foreground px-3.5 py-1.5 text-[15px] font-medium text-background", className)} {...props}>
          {active.label}
        </div>
      )}
    </div>
  );
}

/* ---------- motion ---------- */

function turnGlobe(w: World, dt: number, rotate: boolean, calm: boolean) {
  if (!w.held) {
    if (w.aim && calm) {
      Object.assign(w, w.aim, { yawSpeed: 0, pitchSpeed: 0, aim: null });
    } else if (w.aim) {
      const gap = ((((w.aim.yaw - w.yaw) % TURN) + TURN * 1.5) % TURN) - Math.PI;
      // Ease towards a capped speed, so a pin on the far side never whips the globe round.
      const pace = (distance: number, max: number) => clamp(distance * 1.9, -max, max);
      w.yawSpeed += (pace(gap, 1.5) - w.yawSpeed) * Math.min(1, dt * 4);
      w.pitchSpeed += (pace(w.aim.pitch - w.pitch, 0.8) - w.pitchSpeed) * Math.min(1, dt * 4);
      if (Math.abs(gap) < 0.01 && Math.abs(w.yawSpeed) < 0.02) w.aim = null;
    } else {
      w.yawSpeed += ((rotate ? 0.12 : 0) - w.yawSpeed) * Math.min(1, dt * 1.6);
      w.pitchSpeed += (-w.pitchSpeed * 2 + (rotate ? (0.35 - w.pitch) * 0.6 : 0)) * dt;
    }
    w.yaw += w.yawSpeed * dt;
    w.pitch += w.pitchSpeed * dt;
  }
  w.pitch = clamp(w.pitch, -1.2, 1.2);
}

/** Draws one frame and returns the marker the tooltip should be about. */
function drawGlobe(w: World, { g, width, height, dt }: Frame, active: Marker | null, tip: HTMLElement | null, calm: boolean) {
  const size = Math.min(width, height), midX = width / 2, midY = height / 2, R = size * 0.4;
  const cy = Math.cos(w.yaw), sy = Math.sin(w.yaw), cp = Math.cos(w.pitch), sp = Math.sin(w.pitch);
  const spin = (v: Vec): Vec => {
    const x = v[0] * cy + v[2] * sy, z = -v[0] * sy + v[2] * cy;
    return [x, v[1] * cp - z * sp, v[1] * sp + z * cp];
  };
  const disc = (x: number, y: number, r: number) => { g.beginPath(); g.arc(x, y, r, 0, TURN); g.fill(); };

  // Move every marker on by one frame.
  const markers = [...w.markers].sort(([, a], [, b]) => a.order - b.order);
  const ripples: Marker[] = [], hidden = new Float32Array(w.dots.length);
  let latest: Marker | null = null;
  for (const [id, m] of markers) {
    m.age += dt;
    m.size = clamp(m.size + (m.gone ? -dt / 0.25 : dt / 0.5), 0, 1);
    if (m.gone && !m.size) { w.markers.delete(id); continue; }
    if (m.kind === "pin" && !m.gone) latest = m;
    if (m.shown < 0) {
      // Wait until the globe has nearly turned to the spot.
      if (w.aim && m.age < 3 && spin(m.at)[2] < 0.86) continue;
      m.shown = 0;
    } else {
      m.shown += dt;
    }
    if (m.shown < WAVE && !calm && m.kind !== "country") ripples.push(m);
    for (const i of m.covers) hidden[i] = Math.max(hidden[i], m.size);
  }

  // What the pointer is on: the closest pin or pulse, or else the country below it.
  const pointer = w.pointer && w.pointer.until > performance.now() ? w.pointer : null;
  let under: Marker | null = null, closest = size * 0.04;
  const probe = (m: Marker, x: number, y: number) => {
    const d = pointer && m.label && !m.gone ? Math.hypot(x - pointer.x, y - pointer.y) : Infinity;
    if (d < closest) { closest = d; under = m; }
  };

  const drawDot = (v: Vec, color: string, r: number, alpha: number) => {
    const [x, y, z] = spin(v);
    if (z < 0.02) return null;
    let lift = 0, tint = color;
    for (const m of ripples) {
      const away = Math.acos(Math.min(1, dot(v, m.at))), t = m.shown / WAVE;
      const near = Math.max(0, 1 - Math.abs(away - t * (m.kind === "pin" ? 0.75 : 0.22)) / 0.1) * (1 - t);
      if (near > lift) { lift = near; if (near > 0.12) tint = m.color; }
    }
    const out = 1 + lift * 0.025;
    g.globalAlpha = Math.min(1, 0.25 + z) * alpha;
    g.fillStyle = tint;
    const px = midX + x * R * out, py = midY - y * R * out;
    disc(px, py, size * r * (0.45 + 0.55 * z) * (1 + lift * 0.8));
    return [px, py];
  };
  w.dots.forEach((v, i) => { if (hidden[i] < 1) drawDot(v, w.land, 0.0046, 1 - hidden[i]); });
  for (const [, m] of markers) {
    if (m.kind !== "country") continue;
    const r = m.dots.length > 1 ? 0.0039 : 0.0085; // the smallest countries are one bigger dot
    for (const v of m.dots) {
      const spot = drawDot(v, m.color, r * (0.5 + 0.5 * m.size), m.size);
      if (spot) probe(m, spot[0], spot[1]);
    }
  }
  if (under) closest = size * 0.04; // pins and pulses win over the country they stand in

  const front = markers.filter(([, m]) => m.kind !== "country").map(([, m]) => ({ m, at: spin(m.at) })).sort((a, b) => a.at[2] - b.at[2]);
  const spots = new Map<Marker, { x: number; y: number; z: number }>();
  for (const { m, at: [x, y, z] } of front) {
    if (m.shown < 0) continue;
    g.fillStyle = g.strokeStyle = m.color;
    if (m.kind === "pulse") {
      if (z < 0.05) continue;
      const px = midX + x * R, py = midY - y * R, beat = calm ? 0 : (m.age * 0.7) % 1;
      g.globalAlpha = 0.28 * (1 - beat); disc(px, py, size * (0.012 + 0.026 * beat) * m.size);
      g.globalAlpha = 1; disc(px, py, size * 0.0125 * m.size);
      spots.set(m, { x: px, y: py - size * 0.01, z });
      probe(m, px, py);
      continue;
    }
    if (z < -0.45) continue; // too far behind the globe to stick out
    m.tall += ((m === latest ? 1 : 0) - m.tall) * Math.min(1, dt * 3.5);
    const end = drawBeam(g, midX, midY, R, [x, y, z], (0.1 + 0.25 * m.tall) * (calm ? 1 : 1 - (1 - Math.min(1, m.shown / 1.1)) ** 4) * m.size, m.size);
    spots.set(m, { x: end.x, y: end.y + size * 0.012, z });
    probe(m, end.x, end.y);
  }
  g.globalAlpha = 1;

  // Follow the hovered marker, or the latest pin once it is up.
  const next: Marker | null = under ?? (latest && latest.shown >= 0 ? latest : active?.gone ? null : active);
  if (tip) {
    const spot = active && (active.kind === "country" ? pointer && { x: pointer.x, y: pointer.y - size * 0.02, z: 1 } : spots.get(active));
    const show = spot && spot.z > 0 && active === (under ?? latest) && active.label;
    if (spot) tip.style.transform = `translate(${clamp(spot.x - tip.offsetWidth / 2, 0, Math.max(0, width - tip.offsetWidth))}px, ${Math.max(0, spot.y - tip.offsetHeight - size * 0.02)}px)`;
    tip.style.opacity = show ? "1" : "0";
  }
  return next;
}

/** Draws a beam of light that stands on the globe and fades into the air. Returns where it ends. */
function drawBeam(g: CanvasRenderingContext2D, midX: number, midY: number, R: number, [x, y, z]: Vec, length: number, size: number) {
  const footX = midX + x * R, footY = midY - y * R, front = clamp(z / 0.12, 0, 1);
  // Straight out of the globe, and a little up so it still stands when it faces you.
  const along = (t: number) => ({ x: footX + x * R * t, y: footY - (y + 0.68) * R * t });
  // A circle that lies flat on the ground, so it narrows towards the edge of the globe.
  const flat = (r: number) => { g.beginPath(); g.ellipse(footX, footY, r * Math.max(0.08, z), r, Math.atan2(-y, x), 0, TURN); g.fill(); };
  g.save();
  if (z < 0) { g.beginPath(); g.rect(0, 0, midX * 2, midY * 2); g.arc(midX, midY, R, 0, TURN); g.clip("evenodd"); } // the globe hides its foot
  g.lineCap = "butt";
  for (const [width, alpha] of [[0.065, 0.1], [0.035, 0.16], [0.0155, 1]]) { // a wide glow, a closer one, and the light itself
    for (let i = 0; i < 24; i++) {
      const t = i / 24, from = along(length * t), to = along(length * (t + 0.043));
      g.globalAlpha = alpha * (1 - t) ** 1.25;
      g.lineWidth = R * width * (1 - t * 0.55);
      g.beginPath(); g.moveTo(from.x, from.y); g.lineTo(to.x, to.y); g.stroke();
    }
  }
  g.globalAlpha = 0.16 * front * size; flat(R * 0.2 * length + R * 0.012);
  g.globalAlpha = front * size; flat(R * 0.026);
  g.restore();
  return along(length * 0.94);
}

const Globe = Object.assign(GlobeRoot, {
  Country: GlobeCountry,
  Pin: GlobePin,
  Pulse: GlobePulse,
  Tooltip: GlobeTooltip,
});

export { Globe, GlobeCountry, GlobePin, GlobePulse, GlobeTooltip, type GlobeLabels };

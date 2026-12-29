"use client";

import * as React from "react";
import { useReducedMotion } from "motion/react";

import { cn } from "@/lib/utils";
import { withLabels, write, type ClassNames, type Label } from "@/registry/default/lib/twiddlekit";
import { useCanvas } from "@/registry/default/hooks/use-canvas";

/** The texts for screen readers. */
type BeforeAfterLabels = {
  /** What the two pictures are. */
  name: string;
  /** How much of each one shows. */
  value: Label<{ before: string; after: string }>;
};
const LABELS: BeforeAfterLabels = { name: "Before and after", value: "{before} before, {after} after" };

type BeforeAfterContextValue = { value: number; curtain: React.RefObject<HTMLDivElement | null>; print: React.RefObject<HTMLCanvasElement | null>; grip: React.RefObject<HTMLSpanElement | null> };
const BeforeAfterContext = React.createContext<BeforeAfterContextValue | null>(null);

function useBeforeAfter() {
  const context = React.useContext(BeforeAfterContext);
  if (!context) throw new Error("BeforeAfter parts must be placed inside <BeforeAfter>.");
  return context;
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const ROWS = 28; // the hem of the curtain is this many threads high
const FOLDS = 132; // how far from the hem the cloth is folded, in pixels
const SHADE = 46; // how far its shadow reaches
const TUCK = 0.62; // how much cloth hides in the folds when they are deepest, as a share of their width

/** The folds are pressed together at the top, where the curtain hangs, and while it is pushed open. */
const foldWidth = (c: Cloth, down: number) => FOLDS * (1 - 0.3 * c.bunch) * (0.86 + 0.14 * down);

/** The hem, one place and speed for each thread, and the hand that pulls it. All in shares of the width. */
type Cloth = {
  x: Float32Array; v: Float32Array;
  /** Where the hand wants the hem, and at which height it holds it. */
  to: number; at: number; hold: boolean;
  /** How far the hem was from the hand when it was picked up. It closes that gap little by little. */
  off: number; bunch: number; grip: number; near: number | null; still: boolean;
};

type BeforeAfterProps = Omit<React.ComponentProps<"div">, "defaultValue"> & {
  /** How much the curtain covers, from 0 to 100. Set it together with `onValueChange` to control it yourself. */
  value?: number;
  defaultValue?: number;
  onValueChange?: (value: number) => void;
  /** How the two shares are written for screen readers. */
  locale?: string;
  labels?: Partial<BeforeAfterLabels>;
  classNames?: ClassNames<"folds" | "slider">;
};

/** Two pictures, and a soft curtain between them that you pull across. Give it its shape with `className`, such as `aspect-video`. */
function BeforeAfterRoot({ value, defaultValue = 50, onValueChange, locale = "en-US", labels, className, classNames, children, ...props }: BeforeAfterProps) {
  const [own, setOwn] = React.useState(defaultValue);
  const shown = clamp(value ?? own, 0, 100);
  const calm = useReducedMotion();
  const curtain = React.useRef<HTMLDivElement>(null);
  const print = React.useRef<HTMLCanvasElement>(null);
  const grip = React.useRef<HTMLSpanElement>(null);
  const canvas = React.useRef<HTMLCanvasElement>(null);
  const strip = React.useRef<{ folds: HTMLCanvasElement; shade: HTMLCanvasElement } | null>(null);
  const [start] = React.useState(shown);
  const cloth = React.useRef<Cloth>({ x: new Float32Array(ROWS).fill(start / 100), v: new Float32Array(ROWS), to: start / 100, at: 0.5, hold: false, off: 0, bunch: 0, grip: 0.5, near: null, still: false });
  const pull = React.useRef<{ x: number; y: number; at: number; time: number; v: number; going: boolean } | null>(null);
  const told = React.useRef(shown);
  const given = React.useRef(value);
  React.useLayoutEffect(() => { given.current = value; });

  const tell = (to: number) => {
    const next = Math.round(clamp(to, 0, 1) * 1000) / 10;
    if (next === told.current) return;
    told.current = next; setOwn(next); onValueChange?.(next);
  };
  /** When someone lets go, it hangs where `value` says, also if that isn't where they left it. */
  const settle = () => requestAnimationFrame(() => {
    if (given.current === undefined || pull.current) return;
    told.current = clamp(given.current, 0, 100);
    cloth.current.to = told.current / 100; cloth.current.still = false;
  });
  // Moved from outside, or with the keyboard.
  React.useEffect(() => {
    if (told.current === shown && cloth.current.to === shown / 100) return;
    told.current = shown;
    if (!pull.current?.going) { cloth.current.to = shown / 100; cloth.current.still = false; }
  }, [shown]);

  useCanvas(canvas, ({ g, width, height, dt }) => {
    const c = cloth.current;
    strip.current ??= { folds: paintFolds(), shade: paintShade() };
    const { folds, shade } = strip.current;
    if (!c.still) weave(c, dt, !!calm, height / width);
    // The curtain is cut along the hem, and its folds and its shadow follow it thread by thread.
    if (curtain.current && print.current) {
      squeeze(print.current, curtain.current, c, width, height);
      const points = Array.from(c.x, (x, i) => [x * width, (i / (ROWS - 1)) * height]);
      curtain.current.style.clipPath = c.still && c.x[0] === c.x[ROWS - 1] ? `inset(0 ${(1 - c.x[0]) * 100}% 0 0)` : `path("M0 0L${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}L0 ${height}Z")`;
    }
    const step = 3, open = clamp((1 - c.x[ROWS >> 1]) * 6, 0, 1), closed = clamp(c.x[ROWS >> 1] * 6, 0, 1);
    for (let y = 0; curtain.current && y < height; y += step) {
      const f = (y / height) * (ROWS - 1), i = Math.min(ROWS - 2, Math.floor(f)), x = (c.x[i] + (c.x[i + 1] - c.x[i]) * (f - i)) * width;
      const wide = foldWidth(c, y / height);
      g.globalAlpha = open * closed * (0.3 + 0.7 * c.bunch);
      g.drawImage(folds, x - wide, y, wide, step);
      g.globalAlpha = open * closed;
      g.drawImage(shade, x, y, SHADE * (0.7 + 0.5 * c.bunch), step);
    }
    g.globalAlpha = 1;
    if (grip.current) {
      const at = c.grip * (ROWS - 1), i = clamp(Math.round(at), 2, ROWS - 3), x = c.x[Math.floor(at)] + (c.x[Math.ceil(at)] - c.x[Math.floor(at)]) * (at % 1);
      const lean = Math.atan2((c.x[i + 2] - c.x[i - 2]) * width, (4 * height) / (ROWS - 1));
      grip.current.style.left = `${clamp(x * 100, 600 / width, 100 - 600 / width).toFixed(3)}%`; // always far enough in to be seen
      grip.current.style.top = `${(c.grip * 100).toFixed(3)}%`;
      grip.current.style.transform = `rotate(${(-lean).toFixed(4)}rad)`;
    }
  });

  const place = (e: React.PointerEvent) => {
    const box = e.currentTarget.getBoundingClientRect();
    return { x: (e.clientX - box.left) / box.width, y: clamp((e.clientY - box.top) / box.height, 0, 1) };
  };
  const take = (x: number, y: number) => {
    const c = cloth.current, i = Math.round(y * (ROWS - 1));
    c.off = c.x[i] - x; c.hold = true; c.at = y; c.still = false;
  };
  const release = (e: React.PointerEvent) => {
    const held = pull.current, c = cloth.current;
    if (!held) return;
    pull.current = null;
    const { x, y } = place(e);
    if (!held.going && e.type === "pointerup") { c.at = y; c.to = clamp(x, 0, 1); tell(x); } // a tap on a phone
    else if (held.going) {
      // It runs on a little when you let go in the middle of a swing.
      const v = !calm && e.timeStamp - held.time < 60 ? held.v : 0;
      c.to = clamp(c.to + v * 0.13, 0, 1); tell(c.to);
    }
    c.hold = false; c.off = 0; c.still = false;
    settle();
    if (e.pointerType !== "mouse") c.near = null;
  };
  const words = withLabels(LABELS, labels), share = (part: number) => new Intl.NumberFormat(locale, { style: "percent" }).format(part / 100);
  const context = React.useMemo(() => ({ value: start, curtain, print, grip }), [start]);
  return (
    <BeforeAfterContext.Provider value={context}>
      <div data-slot="before-after" className={cn("relative isolate aspect-[4/3] w-full select-none overflow-hidden rounded-3xl bg-muted", className)} {...props}>
        {children}
        <canvas ref={canvas} data-slot="before-after-folds" aria-hidden className={cn("pointer-events-none absolute inset-0 z-20 size-full", classNames?.folds)} />
        <div
          data-slot="before-after-slider" role="slider" tabIndex={0} aria-label={words.name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(shown)}
          aria-valuetext={write(words.value, { before: share(Math.round(shown)), after: share(100 - Math.round(shown)) })}
          className={cn("absolute inset-0 z-40 cursor-ew-resize touch-pan-y rounded-[inherit] outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:ring-inset", classNames?.slider)}
          onPointerDown={(e) => {
            if (e.pointerType === "mouse" && e.button) return;
            const { x, y } = place(e);
            e.currentTarget.setPointerCapture(e.pointerId);
            // A finger may only be on its way to scroll the page, so it has to move sideways first.
            pull.current = { x: e.clientX, y, at: x, time: e.timeStamp, v: 0, going: e.pointerType === "mouse" };
            cloth.current.near = y;
            if (pull.current.going) { take(x, y); cloth.current.to = x; tell(x); }
          }}
          onPointerMove={(e) => {
            const { x, y } = place(e), held = pull.current, c = cloth.current;
            c.near = y; c.still = false;
            if (!held) return;
            if (!held.going) { if (Math.abs(e.clientX - held.x) < 5) return; held.going = true; take(x, y); }
            held.v = held.v * 0.6 + ((x - held.at) / Math.max(0.004, (e.timeStamp - held.time) / 1000)) * 0.4;
            held.at = x; held.time = e.timeStamp;
            c.to = x; c.at = y; tell(x);
          }}
          onPointerUp={release} onPointerCancel={release}
          onPointerLeave={() => { if (!pull.current) { cloth.current.near = null; cloth.current.still = false; } }}
          onKeyDown={(e) => {
            const by = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5, PageDown: -20, PageUp: 20, Home: -100, End: 100 }[e.key];
            if (!by) return;
            e.preventDefault();
            cloth.current.at = cloth.current.grip;
            tell((told.current + by) / 100);
            settle();
          }}
        />
      </div>
    </BeforeAfterContext.Provider>
  );
}

/** Moves the hem. Where the hand is it follows at once, further away it comes along later. It never swings past. */
function weave(c: Cloth, dt: number, calm: boolean, tall: number) {
  c.off *= Math.exp(-9 * dt);
  const to = clamp(c.to + c.off, 0, 1), near = c.near ?? 0.5;
  c.grip += (clamp(near, 0.14, 0.86) - c.grip) * (1 - Math.exp(-7 * dt));
  if (c.hold) c.grip += (clamp(c.at, 0.14, 0.86) - c.grip) * (1 - Math.exp(-14 * dt));
  const steps = 4, h = dt / steps;
  let moving = Math.abs(c.grip - clamp(near, 0.14, 0.86)) > 0.0005 || Math.abs(c.off) > 0.0005, speed = 0;
  for (let i = 0; i < ROWS; i++) {
    const away = (i / (ROWS - 1) - c.at) * Math.min(1.4, tall * 1.3), far = Math.sqrt(away * away + 0.03) - 0.173; // round where the hand is, not a sharp corner
    const pull = c.hold ? 70 / (1 + 7.5 * far) : 15 / (1 + 1.3 * far);
    if (calm) { c.x[i] = to; c.v[i] = 0; continue; }
    for (let s = 0; s < steps; s++) { c.v[i] += (pull * pull * (to - c.x[i]) - 2 * pull * c.v[i]) * h; c.x[i] += c.v[i] * h; }
    speed += c.v[i] / ROWS;
    if (Math.abs(to - c.x[i]) > 0.0002 || Math.abs(c.v[i]) > 0.001) moving = true;
  }
  // Pushing the curtain open gathers the cloth in front of the hand. Drawing it closed pulls it flat.
  const gather = clamp(speed < 0 ? -speed * 0.9 : -speed * 0.25, -0.25, 1);
  c.bunch += (gather - c.bunch) * (1 - Math.exp(-(gather > c.bunch ? 9 : 3.2) * dt));
  if (!moving && !c.hold && Math.abs(c.bunch) < 0.004) { c.x.fill(to); c.v.fill(0); c.bunch = 0; c.still = true; }
}

/** How much a fold leans to the light (above 0) or away from it, from 0 at the flat end to 1 at the hem. They get wider and flatter away from it. */
const fold = (at: number) => Math.sin(5.2 * Math.PI * (1 - at ** 1.4) + 0.7) * at ** 1.7;

/** Which part of the picture shows in each column of the folds. The steeper the cloth, the more of it is hidden there. */
const TUCKED = (() => {
  const at = new Float32Array(FOLDS + 1);
  for (let x = 0; x < FOLDS; x++) at[x + 1] = at[x] + fold((x + 0.5) / FOLDS) ** 2;
  return at.map((sum) => sum / at[FOLDS]);
})();

const sheets: HTMLCanvasElement[] = [];
const sheet = (i: number, width: number, height: number) => {
  const canvas = (sheets[i] ??= document.createElement("canvas"));
  if (canvas.width < width || canvas.height < height) Object.assign(canvas, { width: Math.max(canvas.width, width), height: Math.max(canvas.height, height) });
  const g = canvas.getContext("2d")!;
  g.clearRect(0, 0, width, height);
  return { canvas, g };
};

/** The picture as it shows on the page: at the size of the screen's own pixels. Painted once, and again when that changes. */
const prints = new WeakMap<HTMLImageElement, { canvas: HTMLCanvasElement; of: string }>();
function printed(img: HTMLImageElement, w: number, h: number, { objectPosition: place, objectFit: fit, filter }: CSSStyleDeclaration) {
  const of = [img.currentSrc, w, h, place, fit, filter].join(), old = prints.get(img);
  if (old?.of === of) return old.canvas;
  const canvas = Object.assign(old?.canvas ?? document.createElement("canvas"), { width: w, height: h });
  const zoom = (fit === "contain" ? Math.min : Math.max)(w / img.naturalWidth, h / img.naturalHeight), wide = img.naturalWidth * zoom, tall = img.naturalHeight * zoom;
  const [left, top] = place.split(" ").map((v) => (parseFloat(v) || 0) / 100);
  const g = canvas.getContext("2d")!;
  if (filter !== "none") g.filter = filter;
  g.drawImage(img, (w - wide) * left, (h - tall) * top, wide, tall);
  prints.set(img, { canvas, of });
  return canvas;
}

/**
 * Gathers the picture in the folds, so it bends with the cloth instead of being cut off by the hem.
 * That takes an <img> placed straight inside `Before`. Anything else keeps its shape and only gets the light and the shadow.
 */
function squeeze(print: HTMLCanvasElement, curtain: HTMLElement, c: Cloth, width: number, height: number) {
  const deep = clamp(c.bunch * 1.15, 0, 1), right = Math.max(...c.x) * width;
  const tuck = Math.min(TUCK * deep, (width - right) / FOLDS), used = print.dataset.used === "true"; // it can't show more than there is
  if (tuck < 0.004 && !used) return;
  const g = print.getContext("2d")!, sharp = Math.min(2, window.devicePixelRatio || 1), w = Math.round(width * sharp), h = Math.round(height * sharp);
  if (print.width !== w || print.height !== h) Object.assign(print, { width: w, height: h });
  g.clearRect(0, 0, w, h);
  const pictures = tuck < 0.004 ? [] : [...curtain.querySelectorAll<HTMLImageElement>(":scope > img")].filter((img) => img.complete && img.naturalWidth);
  print.dataset.used = String(!!pictures.length);
  if (!pictures.length) return;

  // First the cloth is pulled straight, then its columns are pushed together, then it goes back along the hem.
  const step = Math.max(1, Math.round(3 * sharp)), flat = Math.round(FOLDS * sharp), long = Math.round(flat * (1 + tuck));
  const rows = Array.from({ length: Math.ceil(h / step) }, (_, i) => {
    const y = i * step, f = Math.min(1, y / h) * (ROWS - 1), n = Math.min(ROWS - 2, Math.floor(f));
    return { y, tall: Math.min(step, h - y), x: (c.x[n] + (c.x[n + 1] - c.x[n]) * (f - n)) * w, wide: foldWidth(c, y / h) * sharp };
  });
  const straight = sheet(0, long, h), folded = sheet(1, flat, h);
  for (const img of pictures) {
    const style = getComputedStyle(img);
    if (style.opacity === "0" || (style.filter !== "none" && !("filter" in straight.g))) continue; // some browsers can't paint a filter
    const picture = printed(img, w, h, style);
    straight.g.globalAlpha = Number(style.opacity);
    for (const { y, tall, x, wide } of rows) straight.g.drawImage(picture, x - wide, y, wide * (1 + tuck), tall, 0, y, long, tall);
  }
  const thin = Math.max(1, Math.round(1.5 * sharp));
  const from = (x: number) => { const at = (x / flat) * FOLDS, n = Math.min(FOLDS - 1, Math.floor(at)); return ((x / flat + tuck * (TUCKED[n] + (TUCKED[n + 1] - TUCKED[n]) * (at - n))) / (1 + tuck)) * long; };
  for (let x = 0; x < flat; x += thin) { const a = from(x), wide = Math.min(thin, flat - x); folded.g.drawImage(straight.canvas, a, 0, from(x + wide) - a, h, x, 0, wide, h); }
  g.globalAlpha = Math.min(1, tuck / 0.012);
  rows.forEach(({ y, tall, x, wide }, i) => {
    if (x <= 0) return;
    g.drawImage(folded.canvas, 0, y, flat, tall, x - wide, y, wide, tall);
    // Where the hem slants, a row ends just short of it. Its last thread fills that corner.
    const short = Math.ceil(Math.abs((rows[i + 1] ?? rows[i - 1] ?? rows[i]).x - x)) + 1;
    g.drawImage(folded.canvas, flat - 1, y, 1, tall, x - 0.5, y, short, tall);
  });
  g.globalAlpha = 1;
}

/** The light on the folds, for one row of pixels. The last pixel is the hem. */
function paintFolds() {
  const canvas = Object.assign(document.createElement("canvas"), { width: FOLDS, height: 1 }), g = canvas.getContext("2d")!;
  for (let x = 0; x < FOLDS; x++) {
    const light = fold(x / FOLDS);
    g.fillStyle = light > 0 ? `rgba(255,255,255,${0.42 * light})` : `rgba(0,0,0,${-0.5 * light})`;
    g.fillRect(x, 0, 1, 1);
  }
  return canvas;
}
/** The shadow it throws on the picture behind it. */
function paintShade() {
  const canvas = Object.assign(document.createElement("canvas"), { width: SHADE, height: 1 }), g = canvas.getContext("2d")!;
  for (let x = 0; x < SHADE; x++) { g.fillStyle = `rgba(0,0,0,${0.34 * (1 - x / SHADE) ** 2.4})`; g.fillRect(x, 0, 1, 1); }
  return canvas;
}

/** The new one, behind the curtain. */
function BeforeAfterAfter({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="before-after-after" className={cn("absolute inset-0 [&>img]:size-full [&>img]:object-cover", className)} {...props} />;
}

/** The old one, printed on the curtain. An `<img>` placed straight inside also bends with the folds. */
function BeforeAfterBefore({ ref, className, style, children, ...props }: React.ComponentProps<"div">) {
  const { value, curtain, print } = useBeforeAfter();
  React.useImperativeHandle(ref, () => curtain.current!);
  return (
    <div ref={curtain} data-slot="before-after-before" className={cn("absolute inset-0 z-10 [&>img]:size-full [&>img]:object-cover", className)} style={{ clipPath: `inset(0 ${100 - value}% 0 0)`, ...style }} {...props}>
      {children}
      <canvas ref={print} aria-hidden className="pointer-events-none absolute inset-0 size-full" />
    </div>
  );
}

/** A name on a picture. Put it inside `Before` or `After`, and the curtain covers it like the rest. */
function BeforeAfterLabel({ className, ...props }: React.ComponentProps<"span">) {
  return <span data-slot="before-after-label" className={cn("absolute bottom-3 z-10 rounded-full bg-black/55 px-3 py-1 text-sm font-medium text-white in-data-[slot=before-after-after]:right-3 in-data-[slot=before-after-before]:left-3", className)} {...props} />;
}

/** The grip on the hem. It comes to the height of your hand. */
function BeforeAfterGrip({ className, ...props }: React.ComponentProps<"span">) {
  const { value, grip } = useBeforeAfter();
  return (
    <span ref={grip} aria-hidden data-slot="before-after-grip" className="pointer-events-none absolute z-30" style={{ left: `${value}%`, top: "50%" }}>
      <span className={cn("absolute -mt-6 -ml-[3px] h-12 w-1.5 rounded-full bg-white shadow-[0_1px_6px_rgba(0,0,0,.4)]", className)} {...props} />
    </span>
  );
}

const BeforeAfter = Object.assign(BeforeAfterRoot, { Before: BeforeAfterBefore, After: BeforeAfterAfter, Label: BeforeAfterLabel, Grip: BeforeAfterGrip });

export { BeforeAfter, BeforeAfterBefore, BeforeAfterAfter, BeforeAfterLabel, BeforeAfterGrip, type BeforeAfterLabels };

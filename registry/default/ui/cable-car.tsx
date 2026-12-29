"use client";

import * as React from "react";
import { AnimatePresence, motion, useInView, useReducedMotion } from "motion/react";

import { cn } from "@/lib/utils";
import { useBatch } from "@/registry/default/hooks/use-uploads";
import { cableAt, FOOT, Ropeway, TOP, weightOf, WHEEL } from "@/registry/default/lib/cable-car";
import { withLabels, write, type ClassNames, type Label } from "@/registry/default/lib/twiddlekit";
import { endingOf, progressOf, writers, type Upload, type Writers } from "@/registry/default/lib/uploads";

const EASE = [0.45, 0, 0.15, 1] as [number, number, number, number];
const EDGE = 38; // from the side of the picture to the middle of a wheel

type Phase = "empty" | "uploading" | "paused" | "failed" | "done";
type CableCarLabels = {
  /** The title. `count` is the number in `files`, for plurals. */
  empty: string;
  uploading: Label<{ files: string; count: number }>;
  paused: string;
  failed: Label<{ files: string; count: number }>;
  done: Label<{ files: string; count: number }>;
  /** Under the title. `left` is one of the next three. */
  percent: Label<{ percent: string }>;
  timeLeft: Label<{ percent: string; left: string }>;
  seconds: Label<{ seconds: string }>;
  minutes: Label<{ minutes: string }>;
  hours: Label<{ hours: string; minutes: string }>;
  arrived: Label<{ done: string; files: string; count: number }>;
  /** On the two stations. */
  stationWaiting: string;
  stationFailed: string;
  stationDone: string;
  /** On a row of the list. */
  rowWaiting: string;
  rowPaused: string;
  rowFailed: string;
  rowDone: string;
  progress: Label<{ percent: string }>;
  retry: string;
  more: Label<{ files: string; count: number }>;
  /** The name of a cabin that holds many files. */
  group: Label<{ files: string; count: number }>;
  /** On a file whose name has no ending, such as ".pdf". */
  noEnding: string;
  /** On the pause button. */
  pause: string;
  resume: string;
  /** For screen readers, on the station when something failed, and on the cross of a row. */
  retryAll: Label<{ files: string; count: number }>;
  remove: Label<{ name: string }>;
};
const LABELS: CableCarLabels = {
  empty: "Nothing to upload",
  uploading: ({ files, count }) => (count === 1 ? "Uploading 1 file" : `Uploading ${files} files`),
  paused: "Paused",
  failed: ({ files, count }) => (count === 1 ? "1 file came back" : `${files} files came back`),
  done: ({ files, count }) => (count === 1 ? "1 file uploaded" : `${files} files uploaded`),
  percent: "{percent}",
  timeLeft: "{percent}, {left} left",
  seconds: "{seconds} s",
  minutes: "{minutes} min",
  hours: "{hours} h {minutes} min",
  arrived: "{done} of {files} uploaded",
  stationWaiting: "waiting",
  stationFailed: "failed",
  stationDone: "done",
  rowWaiting: "Waiting",
  rowPaused: "Paused",
  rowFailed: "Failed",
  rowDone: "Done",
  progress: "{percent}",
  retry: "Try again",
  more: "and {files} more",
  group: ({ files, count }) => (count === 1 ? "1 file" : `${files} files`),
  noEnding: "FILE",
  pause: "Pause",
  resume: "Go on",
  retryAll: ({ files, count }) => (count === 1 ? "Try again: 1 file came back" : `Try again: ${files} files came back`),
  remove: "Remove {name}",
};
const ROWS = { waiting: "rowWaiting", paused: "rowPaused", failed: "rowFailed", done: "rowDone" } as const;
function timeLeft(seconds: number, labels: CableCarLabels, { number }: Writers) {
  if (seconds < 60) return write(labels.seconds, { seconds: number(seconds < 10 ? Math.ceil(seconds) : Math.ceil(seconds / 5) * 5) });
  const minutes = Math.ceil(seconds / 60), hours = Math.floor(minutes / 60);
  return hours ? write(labels.hours, { hours: number(hours), minutes: number(minutes % 60) }) : write(labels.minutes, { minutes: number(minutes) });
}
const counted = (count: number, { number }: Writers) => ({ files: number(count), count });

type CableCarContextValue = {
  files: Upload[];
  phase: Phase;
  /** From 0 to 1. */
  sent: number;
  left: number | null;
  labels: CableCarLabels;
  print: Writers;
  /** The file you point at, on the cable or in the list. */
  pointed: { id: string; onCable: boolean } | null;
  point: (at: { id: string; onCable: boolean } | null) => void;
  onPause?: () => void;
  onResume?: () => void;
  onRetry?: (id?: string) => void;
  onRemove?: (id: string) => void;
};
const CableCarContext = React.createContext<CableCarContextValue | null>(null);

function useCableCar() {
  const context = React.useContext(CableCarContext);
  if (!context) throw new Error("CableCar parts must be placed inside <CableCar>.");
  return context;
}

/** Seconds until everything has arrived, from how fast it went lately. */
function useTimeLeft(batch: Upload[], moving: boolean) {
  const [left, setLeft] = React.useState<number | null>(null);
  const now = React.useRef({ sent: 0, all: 0 });
  React.useEffect(() => {
    let sent = 0, all = 0;
    for (const one of batch) if (one.status !== "failed") { all += one.size; sent += one.status === "done" ? one.size : one.size * one.progress; }
    now.current = { sent, all };
  });
  React.useEffect(() => {
    if (!moving) return;
    let last = now.current.sent, speed: number | null = null, quiet = 0;
    const timer = setInterval(() => {
      const { sent, all } = now.current, gone = Math.max(0, sent - last);
      last = sent; quiet = gone ? 0 : quiet + 1;
      speed = quiet > 3 ? null : speed === null ? gone : speed + (gone - speed) * 0.3; // nothing comes through: nobody can tell
      const seconds = speed ? (all - sent) / speed : Infinity;
      setLeft(seconds < 360000 ? seconds : null);
    }, 1000);
    return () => { clearInterval(timer); setLeft(null); };
  }, [moving]);
  return moving ? left : null;
}

type CableCarProps = React.ComponentProps<"div"> & {
  /** The files, from `useUploads` or your own list. */
  files: Upload[];
  /** Without these there is no button for it. */
  onPause?: () => void;
  onResume?: () => void;
  /** Try a file again, or all that failed when there is no id. */
  onRetry?: (id?: string) => void;
  onRemove?: (id: string) => void;
  /** Change or translate the texts, all of them or only a few. */
  labels?: Partial<CableCarLabels>;
  /** How sizes are written. `locale` also picks the unit, such as "Mo" in French. */
  locale?: string;
  format?: Intl.NumberFormatOptions;
};

/** An upload status where files ride up a cable. Big ones make it sag, and a failed one comes back down. */
function CableCarRoot({ files: all, onPause, onResume, onRetry, onRemove, labels: changed, locale, format, className, children, ...props }: CableCarProps) {
  const labels = React.useMemo(() => withLabels(LABELS, changed), [changed]), print = writers(locale, format);
  const [pointed, point] = React.useState<CableCarContextValue["pointed"]>(null);
  const batch = useBatch(all).filter((one) => one.status !== "ready");
  const is = (status: Upload["status"]) => batch.some((one) => one.status === status);
  const phase: Phase = !batch.length ? "empty" : is("paused") ? "paused" : is("uploading") || is("waiting") ? "uploading" : is("failed") ? "failed" : "done";
  const left = useTimeLeft(batch, phase === "uploading"), failed = batch.filter((one) => one.status === "failed").length;
  return (
    <CableCarContext.Provider value={{ files: batch, phase, sent: progressOf(batch), left, labels, print, pointed, point, onPause, onResume, onRetry, onRemove }}>
      <div
        data-slot="cable-car" data-phase={phase}
        className={cn("w-full max-w-[380px] overflow-hidden rounded-3xl border bg-card text-card-foreground [--cabin:var(--visitor)] [--arrived:var(--sale)]", className)}
        {...props}
      >
        <span role="progressbar" aria-label={write(labels.uploading, counted(batch.length, print))} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(progressOf(batch) * 100)} className="sr-only" />
        <span role="status" className="sr-only">{phase === "empty" ? "" : phase === "paused" ? labels.paused : write(labels[phase], counted(phase === "failed" ? failed : batch.length, print))}</span>
        {children}
      </div>
    </CableCarContext.Provider>
  );
}

/* ---------- the line ---------- */

type Cabin = { id: string; name: string; status: Upload["status"]; progress: number; size: number; url?: string; count: number };

/** One cabin for each file. Many files share them, 10, 100 or 1,000 to a cabin. */
function cabinsFor(all: Upload[], labels: CableCarLabels, print: Writers): Cabin[] {
  const seats = [1, 10, 100, 1000, 10000].find((n) => all.length <= n * 12) ?? 100000;
  if (seats === 1) return all.map((one) => ({ ...one, count: 1 }));
  const cabins: Cabin[] = [];
  for (let i = 0; i < all.length; i += seats) {
    const group = all.slice(i, i + seats), riding = group.filter((one) => one.status !== "failed"), is = (status: Upload["status"]) => riding.some((one) => one.status === status);
    if (!riding.length) continue;
    const progress = progressOf(riding);
    cabins.push({ id: `cabin-${i}`, name: write(labels.group, counted(riding.length, print)), count: riding.length, size: riding.reduce((sum, one) => sum + one.size, 0), progress, status: is("paused") ? "paused" : riding.every((one) => one.status === "done") ? "done" : is("uploading") || progress > 0 ? "uploading" : "waiting" });
  }
  return cabins;
}
const METAL = "bg-[color-mix(in_oklab,var(--card),var(--foreground)_65%)]";
const goalOf = ({ status, progress }: Cabin) => (status === "done" ? 1 : status === "failed" ? 0 : Math.min(0.97, Math.max(0.03, progress)));
const cable = (riders: Iterable<{ x: number; weight: number }> = []) => {
  const list = [...riders];
  return Array.from({ length: 41 }, (_, i) => `${i ? "L" : "M"}${(i * 2.5).toFixed(1)} ${cableAt(i / 40, list).toFixed(2)}`).join("");
};
const place = (x: number, y: number) => `translate(${(x * 100).toFixed(3)}cqw, ${y.toFixed(2)}px)`;
type CableCarLineProps = React.ComponentProps<"div"> & {
  /** `scenery` has a fill and `rope` a stroke. `window` is where you see the file, `count` and `word` are what a station says. */
  classNames?: ClassNames<"scenery" | "rope" | "cabin" | "window" | "tooltip" | "station" | "count" | "word" | "flag">;
};

/** The cable, its two stations and the cabins. Put the title and the pause button in it: there is room at the top left and the bottom right. */
function CableCarLine({ ref, className, classNames, children, ...props }: CableCarLineProps) {
  const { files: all, phase, labels, print, pointed, point, onRetry } = useCableCar();
  const calm = useReducedMotion() ?? false;
  const scene = React.useRef<HTMLDivElement>(null);
  React.useImperativeHandle(ref, () => scene.current!, []);
  const seen = useInView(scene);
  const rope = React.useRef<SVGPathElement>(null);
  const wheels = React.useRef<(SVGGElement | null)[]>([]);
  const [cars] = React.useState(() => new Map<string, HTMLElement>());

  const cabins = cabinsFor(all, labels, print);
  // Cabins that have reached a station, and as what. Then they are inside, out of sight.
  const [home, setHome] = React.useState(() => new Map(cabins.map((one) => [one.id, one.status])));
  const riding = cabins.filter((one) => (one.status === "done" || one.status === "failed" ? home.get(one.id) !== one.status : one.status !== "waiting" || one.progress > 0));
  const [ropeway] = React.useState(() => new Ropeway());
  const [first] = React.useState(() => cable(riding.map((one) => ({ x: goalOf(one), weight: weightOf(one.size) }))));

  const wake = React.useRef(() => {}), paint = React.useRef(() => {});
  React.useEffect(() => {
    if (!seen) return;
    let frame = 0, last = 0;
    const draw = () => {
      const riders = [...ropeway.riders.values()];
      rope.current?.setAttribute("d", cable(riders));
      for (const { id, x, angle } of riders) {
        const car = cars.get(id);
        if (!car) continue;
        car.style.transform = place(x, cableAt(x, riders));
        car.style.setProperty("--swing", `${angle.toFixed(4)}rad`);
      }
      for (const wheel of wheels.current) wheel?.setAttribute("transform", `rotate(${((ropeway.turn * 180) / Math.PI).toFixed(1)})`);
      const there = riders.filter((one) => (one.goal === 1 && one.x > 0.985) || (one.goal === 0 && one.x < 0.015));
      if (there.length) setHome((was) => (there.every((one) => was.get(one.id) === (one.goal ? "done" : "failed")) ? was : new Map([...was, ...there.map((one) => [one.id, one.goal ? "done" : "failed"] as const)])));
      const out = riders.filter((one) => one.goal > 0 && one.goal < 1);
      if (out.length) setHome((was) => { if (!out.some((one) => was.has(one.id))) return was; const next = new Map(was); for (const one of out) next.delete(one.id); return next; });
    };
    const loop = (now: number) => {
      const steps = calm ? 0 : 2, dt = Math.min(0.034, (now - last) / 1000); // two small steps are steadier than a big one
      last = now;
      let moving = false;
      for (let i = 0; i < steps; i++) moving = ropeway.step(dt / steps);
      if (calm) for (const rider of ropeway.riders.values()) Object.assign(rider, { x: rider.goal, speed: 0, angle: 0, spin: 0 });
      draw();
      frame = moving ? requestAnimationFrame(loop) : 0;
    };
    paint.current = draw;
    wake.current = () => { if (!frame) { last = performance.now(); frame = requestAnimationFrame(loop); } };
    wake.current();
    const watch = new ResizeObserver(([entry]) => { ropeway.span = Math.max(80, entry.contentRect.width - EDGE * 2); wake.current(); });
    watch.observe(scene.current!);
    return () => { cancelAnimationFrame(frame); watch.disconnect(); wake.current = paint.current = () => {}; };
  }, [seen, calm, ropeway, cars]);

  const started = React.useRef(false);
  React.useLayoutEffect(() => {
    ropeway.set(riding.map((one) => ({ id: one.id, weight: weightOf(one.size), goal: goalOf(one) })), !started.current || calm);
    started.current = true;
    paint.current(); // a new cabin is in its place from the first frame
    wake.current();
  });

  const failed = all.filter((one) => one.status === "failed").length;
  const waiting = all.filter((one) => one.status === "waiting" && !one.progress).length;
  const onTheWay = riding.reduce((sum, one) => sum + (one.count === 1 && one.status === "done" ? 1 : 0), 0);
  const done = all.filter((one) => one.status === "done").length - onTheWay;
  const rolls = all.length <= 50; // with more, the numbers change too often for that
  const landed = failed - riding.filter((one) => one.status === "failed").length;
  return (
    <div ref={scene} data-slot="cable-car-line" className={cn("relative h-52 w-full overflow-hidden", className)} {...props}>
      <svg aria-hidden viewBox="0 0 100 208" preserveAspectRatio="none" className="absolute inset-0 size-full">
        <path data-slot="cable-car-scenery" d="M0 176C22 166 30 140 46 136S66 118 78 92 92 66 100 62V208H0Z" className={cn("fill-foreground/3", classNames?.scenery)} />
        <path data-slot="cable-car-scenery" d="M0 199C30 197 46 196 60 182S80 132 100 122V208H0Z" className={cn("fill-foreground/6", classNames?.scenery)} />
      </svg>
      <div aria-hidden className="@container absolute inset-y-0" style={{ left: EDGE, right: EDGE }}>
        <svg viewBox="0 0 100 208" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" fill="none">
          <path data-slot="cable-car-rope" d={`M0 ${FOOT - WHEEL * 2}Q50 ${(FOOT + TOP) / 2 - WHEEL * 2 + 9} 100 ${TOP - WHEEL * 2}`} vectorEffect="non-scaling-stroke" className={cn("stroke-foreground/20", classNames?.rope)} strokeWidth="1.25" />
          <path ref={rope} data-slot="cable-car-rope" d={first} vectorEffect="non-scaling-stroke" className={cn("stroke-foreground/55", classNames?.rope)} strokeWidth="1.75" />
        </svg>
        {riding.map((one) => <Car key={one.id} cabin={one} labels={labels} print={print} classNames={classNames} cars={cars} calm={calm} pointed={pointed?.id === one.id} named={pointed?.id === one.id && pointed.onCable} onPoint={(on) => point(on ? { id: one.id, onCable: true } : null)} />)}
      </div>
      <Station className="left-0" classNames={classNames} y={FOOT} wheel={(g) => { wheels.current[0] = g; }}>
        {landed && onRetry
          ? <button type="button" aria-label={write(labels.retryAll, counted(failed, print))} onClick={() => onRetry()} className="pointer-events-auto absolute inset-0 grid cursor-pointer place-items-center rounded-[inherit] text-destructive outline-none hover:bg-destructive/10 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset"><Sign count={landed} rolls={rolls} classNames={classNames} word={labels.stationFailed} /></button>
          : <Sign count={landed || waiting} rolls={rolls} classNames={classNames} word={landed ? labels.stationFailed : labels.stationWaiting} className={landed ? "text-destructive" : !waiting ? "text-muted-foreground/60" : ""} />}
      </Station>
      <Station className="right-0" classNames={classNames} y={TOP} wheel={(g) => { wheels.current[1] = g; }} flag={phase === "done" && !onTheWay}>
        <Sign count={done} rolls={rolls} classNames={classNames} word={labels.stationDone} className={done ? "" : "text-muted-foreground/60"} />
      </Station>
      {children}
    </div>
  );
}

type CarProps = Pick<CableCarLineProps, "classNames"> & { cabin: Cabin; labels: CableCarLabels; print: Writers; cars: Map<string, HTMLElement>; calm: boolean; pointed: boolean; named: boolean; onPoint: (on: boolean) => void };

function Car({ cabin, labels, print, classNames, cars, calm, pointed, named, onPoint }: CarProps) {
  const { id, name, status, progress, size, url, count } = cabin, ending = endingOf(name) || labels.noEnding;
  const [first] = React.useState(() => { const x = goalOf(cabin); return place(x, cableAt(x, [{ x, weight: weightOf(size) }])); });
  const at = Math.round(goalOf(cabin) * 100);
  const color = cn("transition-[background-color,box-shadow] duration-300", status === "failed" ? "bg-destructive" : status === "paused" ? "bg-[color-mix(in_oklab,var(--cabin),var(--card)_35%)]" : "bg-(--cabin)", classNames?.cabin);
  const glow = cn("ring-transparent transition-shadow duration-300", pointed && "ring-4 ring-(--cabin)/25");
  const face = "relative grid place-items-center overflow-hidden bg-card leading-none font-semibold tracking-wide text-card-foreground";
  const file = count > 1 ? <span className="tracking-normal tabular-nums">{print.number(count)}</span> : <Picture url={url} ending={ending} />;
  return (
    <div
      ref={(element) => { if (element) cars.set(id, element); else cars.delete(id); }} data-cabin={status}
      className={cn("absolute top-0 left-0 size-0", pointed ? "z-20" : "z-10")} style={{ transform: first }}
      onPointerEnter={() => onPoint(true)} onPointerLeave={() => onPoint(false)}
    >
      <div className="absolute top-0 left-0 size-0 rotate-(--swing)">
        <span className={cn("absolute -top-[3px] -left-[6px] h-1.5 w-3 rounded-full", METAL)} />
        <span className={cn("absolute top-0 -left-px h-4 w-0.5", METAL)} />
        <span data-slot="cable-car-cabin" className={cn("absolute top-3.5 -left-[23px] flex h-[38px] w-[46px] flex-col rounded-[13px] p-1 pb-0", glow, color)}>
          <span data-slot="cable-car-window" className={cn(face, "h-[23px] w-full rounded-[9px] text-[10px]", count > 1 && "text-xs", classNames?.window)}>{file}</span>
          <span className="mx-auto mt-[4px] h-[3px] w-4 rounded-full bg-white/45" />
        </span>
      </div>
      <AnimatePresence>
        {named && (
          <motion.span
            data-slot="cable-car-tooltip" className={cn("absolute bottom-3 z-10 flex h-7 max-w-44 items-center gap-1.5 rounded-lg bg-foreground px-2.5 text-xs font-medium whitespace-nowrap text-background", classNames?.tooltip)} style={{ x: `${-at}%`, left: (at - 50) * 0.46 }}
            initial={{ opacity: 0, y: calm ? 0 : 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.1 } }} transition={{ duration: 0.18 }}
          >
            <span className="truncate">{name}</span><span className="tabular-nums opacity-65">{write(labels.progress, { percent: print.percent(progress) })}</span>
          </motion.span>
        )}
      </AnimatePresence>
    </div>
  );
}

/** The picture itself, or the ending of the name when there is none, or when it is broken. */
function Picture({ url, ending }: { url?: string; ending: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <>{ending}{url && <img key={url} src={url} alt="" draggable={false} onError={(e) => { e.currentTarget.hidden = true; }} className="absolute inset-0 size-full bg-muted object-cover" />}</>;
}

function Station({ y, wheel, flag = false, className, classNames, children }: Pick<CableCarLineProps, "classNames"> & { y: number; wheel: (g: SVGGElement | null) => void; flag?: boolean; className?: string; children: React.ReactNode }) {
  const calm = useReducedMotion();
  return (
    <div className={cn("pointer-events-none absolute z-20 w-[76px]", className)} style={{ top: y }}>
      <div data-slot="cable-car-station" className={cn("absolute top-0 left-1/2 h-[68px] w-[58px] -translate-x-1/2 rounded-xl border bg-card", classNames?.station)}>{children}</div>
      <svg aria-hidden viewBox="-14 -40 28 54" className="absolute -top-[48px] left-1/2 h-[54px] w-7 -translate-x-1/2 overflow-visible">
        <AnimatePresence>
          {flag && (
            <motion.g initial={{ y: calm ? 0 : 20 }} animate={{ y: 0 }} exit={{ y: calm ? 0 : 20, opacity: 0 }} transition={{ duration: calm ? 0 : 0.7, ease: EASE }}>
              <path d="M0 0V-30" className="stroke-foreground/60" strokeWidth="1.75" strokeLinecap="round" />
              <motion.path
                data-slot="cable-car-flag" className={cn("fill-(--arrived)", classNames?.flag)} initial={{ d: WAVES[0], scaleX: calm ? 1 : 0 }} style={{ originX: 0, originY: 0.5 }}
                animate={{ d: calm ? WAVES[0] : [...WAVES, ...WAVES, WAVES[0]], scaleX: 1 }} transition={{ d: { duration: 5, delay: 0.5, ease: "easeOut" }, scaleX: { delay: 0.45, duration: 0.6, ease: EASE } }}
              />
            </motion.g>
          )}
        </AnimatePresence>
        <circle r={WHEEL} className="fill-card stroke-foreground/55" strokeWidth="1.75" />
        <g ref={wheel} className="stroke-foreground/30" strokeWidth="1.25"><path d="M0-6V6M-5.2-3 5.2 3M-5.2 3 5.2-3" /></g>
        <circle r="2" className="fill-[color-mix(in_oklab,var(--card),var(--foreground)_65%)]" />
      </svg>
    </div>
  );
}
const WAVES = ["M1-30C7-32.5 11-27.5 19-29.5V-18.5C11-16.5 7-21.5 1-19Z", "M1-30C7-27.5 11-32 19-30V-19C11-21 7-16.5 1-19Z"];

function Sign({ count, rolls, word, className, classNames }: Pick<CableCarLineProps, "classNames"> & { count: number; rolls: boolean; word: string; className?: string }) {
  const calm = useReducedMotion() || !rolls, { print } = useCableCar();
  return (
    <span className={cn("absolute inset-0 grid content-center justify-items-center transition-colors", className)}>
      <span data-slot="cable-car-count" className={cn("grid h-6 overflow-hidden text-lg leading-6 font-semibold tracking-tight tabular-nums", classNames?.count)}>
        <AnimatePresence initial={false}>
          <motion.span key={rolls ? count : "all"} className="col-start-1 row-start-1 text-center" initial={{ y: calm ? 0 : 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: calm ? 0 : -24, opacity: 0 }} transition={{ duration: calm ? 0 : 0.4, ease: EASE }}>{print.number(count)}</motion.span>
        </AnimatePresence>
      </span>
      <span data-slot="cable-car-word" className={cn("text-[11px] leading-4 opacity-70", classNames?.word)}>{word}</span>
    </span>
  );
}

/* ---------- the texts ---------- */

/** What is going on. Change the texts with `labels`: children replace all of them. */
function CableCarTitle({ className, children, ...props }: React.ComponentProps<"p">) {
  const { files: all, phase, labels, print } = useCableCar();
  const having = (status: Upload["status"]) => all.filter((one) => one.status === status).length;
  const count = { uploading: all.length - having("done") - having("failed"), failed: having("failed"), done: all.length };
  return (
    <p data-slot="cable-car-title" className={cn("absolute top-4 left-5 max-w-[62%] truncate text-[17px] leading-6 font-semibold tracking-tight", className)} {...props}>
      {children ?? (phase === "empty" || phase === "paused" ? labels[phase] : write(labels[phase], counted(count[phase], print)))}
    </p>
  );
}

/** How far it is, and how long it still takes. Children replace it. */
function CableCarTime({ className, children, ...props }: React.ComponentProps<"p">) {
  const { files: all, phase, sent, left, labels, print } = useCableCar();
  const percent = print.percent(sent);
  const text = {
    empty: () => "",
    uploading: () => (left === null ? write(labels.percent, { percent }) : write(labels.timeLeft, { percent, left: timeLeft(left, labels, print) })),
    paused: () => write(labels.percent, { percent }),
    failed: () => write(labels.arrived, { done: print.number(all.filter((one) => one.status === "done").length), ...counted(all.length, print) }),
    done: () => print.size(all.reduce((sum, one) => sum + one.size, 0)),
  };
  return <p data-slot="cable-car-time" className={cn("absolute top-10 left-5 max-w-[55%] truncate text-sm leading-5 text-muted-foreground tabular-nums", className)} {...props}>{children ?? text[phase]()}</p>;
}

/** Stops the cable, and starts it again. Children replace the icon and the word. */
function CableCarPause({ className, children, onClick, ...props }: React.ComponentProps<"button">) {
  const { phase, labels, onPause, onResume } = useCableCar();
  const paused = phase === "paused", here = (phase === "uploading" && !!onPause) || (paused && !!onResume);
  return (
    <button
      type="button" data-slot="cable-car-pause" data-paused={paused || undefined} disabled={!here} onClick={(e) => { onClick?.(e); if (!e.defaultPrevented) (paused ? onResume : onPause)?.(); }}
      className={cn("absolute right-3 bottom-3 z-30 flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border bg-card pr-3.5 pl-3 text-sm font-medium outline-none transition-[opacity,background-color] duration-300 hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-0 pointer-coarse:h-11", className)} {...props}
    >
      {children ?? <>
        <svg viewBox="0 0 12 12" className="size-3 fill-current" aria-hidden>{paused ? <path d="M3 1.6v8.8a.6.6 0 0 0 .9.5l7-4.4a.6.6 0 0 0 0-1l-7-4.4a.6.6 0 0 0-.9.5z" /> : <path d="M2.5 1h2a.5.5 0 0 1 .5.5v9a.5.5 0 0 1-.5.5h-2a.5.5 0 0 1-.5-.5v-9a.5.5 0 0 1 .5-.5zM7.5 1h2a.5.5 0 0 1 .5.5v9a.5.5 0 0 1-.5.5h-2a.5.5 0 0 1-.5-.5v-9a.5.5 0 0 1 .5-.5z" />}</svg>
        {paused ? labels.resume : labels.pause}
      </>}
    </button>
  );
}

/* ---------- the list ---------- */

const ORDER: Record<Upload["status"], number> = { failed: 0, uploading: 1, paused: 1, waiting: 2, ready: 3, done: 4 };

/** The files to show, the ones that need you first. They change places once a second at most, and never while you are about to press something. */
function useRows(all: Upload[], limit: number, list: React.RefObject<HTMLElement | null>) {
  const sorted = [...all].sort((a, b) => ORDER[a.status] - ORDER[b.status]), wanted = sorted.slice(0, limit).map((one) => one.id).join(" ");
  const [order, setOrder] = React.useState(wanted);
  const last = React.useRef(0);
  React.useEffect(() => {
    const held = () => (matchMedia("(hover: hover)").matches && list.current?.parentElement?.matches(":hover")) || list.current?.querySelector(":focus-visible");
    const sort = () => { if (held()) timer = setTimeout(sort, 500); else { last.current = performance.now(); setOrder(wanted); } };
    let timer = setTimeout(sort, Math.max(0, last.current + 1000 - performance.now()));
    return () => clearTimeout(timer);
  }, [wanted, list]);
  const known = new Map(all.map((one) => [one.id, one])), placed = new Set(order.split(" "));
  return [...order.split(" ").flatMap((id) => known.get(id) ?? []), ...sorted.filter((one) => !placed.has(one.id))].slice(0, limit);
}

type CableCarListProps = Omit<React.ComponentProps<"ul">, "children"> & {
  /** It only shows this many. The ones that need you or are on their way come first. */
  limit?: number;
  /** In the place of the cross on the button that takes a file away. */
  removeIcon?: React.ReactNode;
  /** `more` is the last line, when there are more files than it shows. */
  classNames?: ClassNames<"row" | "thumbnail" | "name" | "status" | "retry" | "remove" | "more" | "scrollbar">;
};

/** As high as what is in it. It slides there when that changes. */
function Slide({ children }: { children: React.ReactNode }) {
  const inner = React.useRef<HTMLDivElement>(null);
  const [height, setHeight] = React.useState<number>();
  React.useLayoutEffect(() => {
    const watch = new ResizeObserver(([entry]) => setHeight(entry.contentRect.height));
    watch.observe(inner.current!);
    return () => watch.disconnect();
  }, []);
  return <div className="overflow-hidden transition-[height] duration-450 ease-[cubic-bezier(.45,0,.15,1)] motion-reduce:transition-none" style={{ height }}><div ref={inner}>{children}</div></div>;
}

/** Shows that there is more: a slim bar that you can drag, and rows that fade at the edge. */
function Scrollbar({ list, rows, className }: { list: React.RefObject<HTMLElement | null>; rows: number; className?: string }) {
  const bar = React.useRef<HTMLDivElement>(null);
  const grip = React.useRef<{ y: number; from: number; scale: number } | null>(null);
  React.useEffect(() => {
    const box = list.current;
    if (!box) return;
    const read = () => {
      const { scrollTop, scrollHeight, clientHeight } = box, hidden = scrollHeight - clientHeight, height = Math.max(28, ((clientHeight - 20) * clientHeight) / scrollHeight);
      if (bar.current) Object.assign(bar.current.style, { opacity: hidden > 1 ? "1" : "0", pointerEvents: hidden > 1 ? "" : "none", height: `${height}px`, translate: `0 ${10 + (clientHeight - 20 - height) * (hidden > 1 ? scrollTop / hidden : 0)}px` });
      box.style.setProperty("--above", String(1 - Math.min(1, scrollTop / 28))); box.style.setProperty("--below", String(1 - Math.min(1, Math.max(0, hidden - scrollTop) / 28)));
    };
    const watch = new ResizeObserver(read);
    watch.observe(box); box.addEventListener("scroll", read, { passive: true });
    return () => { watch.disconnect(); box.removeEventListener("scroll", read); };
  }, [list, rows]);
  return (
    <div
      ref={bar} aria-hidden data-slot="cable-car-scrollbar" style={{ opacity: 0 }}
      onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); const box = list.current!; grip.current = { y: e.clientY, from: box.scrollTop, scale: box.getBoundingClientRect().height / box.offsetHeight || 1 }; }}
      onPointerMove={(e) => { const box = list.current, held = grip.current; if (box && held) box.scrollTo({ top: held.from + (((e.clientY - held.y) / held.scale) * (box.scrollHeight - box.clientHeight)) / (box.clientHeight - 20 - e.currentTarget.offsetHeight), behavior: "instant" }); }}
      onPointerUp={() => { grip.current = null; }} onPointerCancel={() => { grip.current = null; }}
      className={cn("absolute top-0 right-[3px] z-20 w-1 touch-none rounded-full bg-foreground/20 transition-[opacity,background-color] duration-300 before:absolute before:-inset-x-1.5 before:inset-y-0 hover:bg-foreground/40 active:bg-foreground/40", className)}
    />
  );
}

/** Every file by name, with a button to try it again or to take it away. */
function CableCarList({ ref, limit = 30, removeIcon, className, classNames, ...props }: CableCarListProps) {
  const { files: all, labels, print, pointed, point, onRetry, onRemove } = useCableCar();
  const calm = useReducedMotion();
  const list = React.useRef<HTMLUListElement>(null);
  React.useImperativeHandle(ref, () => list.current!);
  const rows = useRows(all, limit, list), rest = all.length - limit;
  return (
    <Slide>{/* A long name must not make it wider. */ all.length > 0 && <div className="relative contain-inline-size"><motion.ul layoutScroll ref={list} data-slot="cable-car-list" className={cn("relative max-h-[194px] overflow-y-auto overscroll-contain [overflow-anchor:none] border-t p-2 [--above:1] [--below:1] [mask-image:linear-gradient(rgb(0_0_0/var(--above)),#000_28px,#000_calc(100%-28px),rgb(0_0_0/var(--below)))] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden", className)} {...(props as React.ComponentProps<typeof motion.ul>)}>
      {rows.map((one) => (
        <motion.li
          key={one.id} layout={calm ? false : "position"} transition={{ duration: 0.45, ease: EASE }} data-slot="cable-car-row" data-status={one.status}
          onPointerEnter={() => point({ id: one.id, onCable: false })} onPointerLeave={() => point(null)}
          className={cn("relative flex h-11 items-center gap-2.5 rounded-xl bg-card pr-1 pl-2.5 text-sm transition-colors", one.status === "done" ? "z-0" : "z-10", pointed?.id === one.id && "bg-muted", classNames?.row)}
        >
          <span aria-hidden data-slot="cable-car-thumbnail" className={cn("relative grid h-6.5 w-8 shrink-0 place-items-center overflow-hidden rounded-md bg-muted text-[9px] font-semibold tracking-wide text-muted-foreground", classNames?.thumbnail)}>
            <Picture url={one.url} ending={endingOf(one.name) || labels.noEnding} />
          </span>
          <span data-slot="cable-car-name" className={cn("min-w-0 flex-1 truncate font-medium", one.status === "done" && "text-muted-foreground", classNames?.name)}>{one.name}</span>
          {one.status === "failed" && onRetry
            ? <button type="button" data-slot="cable-car-retry" title={one.error} onClick={() => onRetry(one.id)} className={cn("h-8 shrink-0 cursor-pointer rounded-lg px-2 font-medium text-destructive outline-none hover:bg-destructive/10 focus-visible:ring-[3px] focus-visible:ring-ring/50 pointer-coarse:h-11", classNames?.retry)}>{labels.retry}</button>
            : <span data-slot="cable-car-status" className={cn("shrink-0 text-muted-foreground tabular-nums", one.status === "failed" && "text-destructive", classNames?.status)}>{one.status === "uploading" ? write(labels.progress, { percent: print.percent(one.progress) }) : labels[ROWS[one.status as keyof typeof ROWS]]}</span>}
          {onRemove && one.status !== "done" ? (
            <button type="button" data-slot="cable-car-remove" aria-label={write(labels.remove, { name: one.name })} onClick={(e) => { if (e.detail === 0) { const row = e.currentTarget.closest("li"), next = row?.nextElementSibling ?? row?.previousElementSibling; next?.querySelector("button")?.focus(); } onRemove(one.id); }} className={cn("grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 pointer-coarse:size-11", classNames?.remove)}>
              {removeIcon ?? <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><path d="M3.5 3.5l9 9M12.5 3.5l-9 9" /></svg>}
            </button>
          ) : <span className="w-2 shrink-0" />}
        </motion.li>
      ))}
      {rest > 0 && <li data-slot="cable-car-more" className={cn("flex h-9 items-center pl-2.5 text-sm text-muted-foreground", classNames?.more)}>{write(labels.more, counted(rest, print))}</li>}
    </motion.ul><Scrollbar list={list} rows={rows.length} className={classNames?.scrollbar} /></div>}</Slide>
  );
}

const CableCar = Object.assign(CableCarRoot, { Line: CableCarLine, Title: CableCarTitle, Time: CableCarTime, Pause: CableCarPause, List: CableCarList });

export { CableCar, CableCarLine, CableCarTitle, CableCarTime, CableCarPause, CableCarList, type CableCarLabels };

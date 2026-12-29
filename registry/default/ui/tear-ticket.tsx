"use client";

import * as React from "react";
import { animate, motion, useMotionValue, useReducedMotion, useSpring, useTransform, type MotionValue } from "motion/react";

import { cn } from "@/lib/utils";

type TearTicketContextValue = { torn: boolean; setTorn: (torn: boolean) => void };
const TearTicketContext = React.createContext<TearTicketContextValue | null>(null);

function useTearTicket() {
  const context = React.useContext(TearTicketContext);
  if (!context) throw new Error("TearTicket parts must be placed inside <TearTicket>.");
  return context;
}

type TearTicketProps = React.ComponentProps<"div"> & {
  /** True once the stub is off. Set it together with `onTornChange` to control it yourself. */
  torn?: boolean;
  defaultTorn?: boolean;
  onTornChange?: (torn: boolean) => void;
};

/**
 * A ticket with a stub you tear off along the perforation. It bends like paper and stays half torn if you stop.
 * Its colours are two CSS variables: `className="[--ticket:var(--primary)] [--ticket-ink:var(--primary-foreground)]"`.
 */
function TearTicketRoot({ torn, defaultTorn = false, onTornChange, className, ...props }: TearTicketProps) {
  const [own, setOwn] = React.useState(defaultTorn);
  const shown = torn ?? own;
  const context = React.useMemo(() => ({
    torn: shown, setTorn: (next: boolean) => { setOwn(next); onTornChange?.(next); },
  }), [shown, onTornChange]);
  return (
    <TearTicketContext.Provider value={context}>
      <div
        data-slot="tear-ticket" data-torn={shown}
        className={cn("w-70 select-none pb-6 [--ticket-ink:white] [--ticket:oklch(0.55_0.22_263)]", className)} {...props}
      />
    </TearTicketContext.Provider>
  );
}

/** Half holes along an edge. Two edges side by side make a perforation. */
const holes = (edge: "0%" | "100%"): React.CSSProperties => ({ mask: `radial-gradient(circle at 50% ${edge}, transparent 2.6px, #000 3.1px) 0 0 / 10px 100%` });

/** The part that stays. */
function TearTicketBody({ className, style, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="tear-ticket-body" className={cn("rounded-t-3xl bg-(--ticket) p-6 text-(--ticket-ink)", className)} style={{ ...holes("100%"), ...style }} {...props} />;
}

const SLICES = 20;
const CURL = 50; // px from the tear until the paper is fully bent
const CALM = { stiffness: 210, damping: 29 }; // settles without overshoot
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const curl = (past: number) => (past > 0 ? past - CURL * (1 - Math.exp(-past / CURL)) : 0);

type TearTicketStubProps = React.ComponentProps<"div"> & {
  /** What is on the other side. The stub turns over once it is off. */
  back?: React.ReactNode;
  /** Read out by screen readers. */
  label?: string;
};

/** The part you tear off, from whichever side you pull. Its children are drawn once per slice, so keep them presentational. */
function TearTicketStub({ back, label = "Tear off the stub", className, children, ...props }: TearTicketStubProps) {
  const { torn, setTorn } = useTearTicket();
  const calm = useReducedMotion();
  const backSide = React.useRef<HTMLDivElement>(null);

  const side = useMotionValue(1); // 1 tears from the right, -1 from the left
  const width = useMotionValue(280);
  const tear = useSpring(0, { stiffness: 260, damping: 33 });
  const bend = useSpring(0, CALM);
  const x = useSpring(0, CALM), y = useSpring(torn ? 16 : 0, CALM), rotate = useSpring(torn ? -2 : 0, CALM);
  const flip = useSpring(torn ? 180 : 0, { stiffness: 60, damping: 16 });
  const shape = useTransform(() => ({ side: side.get(), width: width.get(), tear: tear.get(), bend: bend.get() }));

  const pull = React.useRef({ held: false, auto: false, free: torn, sx: 0, sy: 0, dx: 0, dy: 0, moved: false, want: 0, from: 0, keyboard: false });

  const rest = React.useCallback(() => {
    const s = side.get();
    bend.set(0); x.set(0); y.set(16); rotate.set(-2 * s); flip.set(back ? 180 * s : 0);
  }, [back, bend, flip, rotate, side, x, y]);

  // Outside changes: put a torn stub back, or take one off.
  React.useEffect(() => {
    const p = pull.current;
    if (torn === p.free) return;
    p.free = torn; p.held = p.auto = false; p.want = torn ? 1 : 0;
    if (torn) { tear.jump(1); rest(); return; }
    tear.jump(0); bend.jump(0);
    for (const value of [x, y, rotate, flip]) if (calm) value.jump(0); else value.set(0);
  }, [torn, calm, bend, flip, rest, rotate, tear, x, y]);

  React.useEffect(() => tear.on("change", (t) => {
    const p = pull.current;
    if (p.free || p.want < 1 || t < 0.985) return;
    p.free = true;
    tear.jump(1);
    if (p.held) { bend.set(0.05); x.set(p.dx); y.set(Math.max(8, p.dy)); rotate.set(side.get() * 3); }
    else rest();
    setTorn(true);
    if (p.keyboard) requestAnimationFrame(() => backSide.current?.querySelector("button")?.focus({ preventScroll: true }));
  }), [bend, rest, rotate, setTorn, side, tear, x, y]);

  const tearByItself = (keyboard: boolean) => {
    const p = pull.current;
    if (p.free || p.auto) return;
    p.keyboard = keyboard;
    if (calm) {
      p.free = true; p.want = 1; tear.jump(1); setTorn(true);
      y.jump(16); rotate.jump(-2); flip.jump(back ? 180 : 0);
      if (keyboard) requestAnimationFrame(() => backSide.current?.querySelector("button")?.focus({ preventScroll: true }));
      return;
    }
    p.auto = true;
    animate(p.want, 1, {
      duration: 0.75 * (1 - p.want) + 0.1, ease: "easeIn",
      onUpdate: (want) => { if (!p.auto) return; p.want = Math.max(p.want, want); tear.set(p.want); bend.set(0.08 + 0.2 * want); },
      onComplete: () => { p.want = 1; tear.set(1); p.auto = false; },
    });
  };
  const release = () => {
    const p = pull.current;
    if (!p.held) return;
    p.held = false;
    if (p.free) rest();
    else bend.set(p.want * 0.16);
  };
  return (
    <motion.div data-slot="tear-ticket-stub" className={cn("relative h-24 perspective-[1000px]", className)} style={{ x, y, rotate }} {...(props as object)}>
      <motion.div className="absolute inset-0 transform-3d" style={{ rotateY: flip }}>
        <div aria-hidden inert className="absolute inset-0 text-(--ticket-ink) backface-hidden">
          {Array.from({ length: SLICES }, (_, i) => <Slice key={i} i={i} shape={shape}>{children}</Slice>)}
        </div>
        {back && (
          <div
            ref={backSide} inert={!torn} data-slot="tear-ticket-back"
            className="absolute inset-0 rotate-y-180 rounded-b-3xl bg-card text-card-foreground backface-hidden" style={holes("0%")}
          >
            {back}
          </div>
        )}
      </motion.div>
      <button
        type="button" aria-label={label} aria-hidden={torn} tabIndex={torn ? -1 : 0}
        // The hit area reaches a bit lower, where the loose end hangs once it is half torn.
        className={cn("absolute inset-0 cursor-grab touch-none after:absolute after:inset-x-0 after:top-0 after:-bottom-6 rounded-b-3xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 active:cursor-grabbing", torn && "pointer-events-none")}
        onPointerDown={(e) => {
          const p = pull.current;
          if (p.free || p.auto) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          const box = e.currentTarget.getBoundingClientRect();
          width.set(e.currentTarget.offsetWidth);
          if (p.want === 0) side.set(e.clientX > box.left + box.width / 2 ? 1 : -1);
          Object.assign(p, { held: true, moved: false, sx: e.clientX, sy: e.clientY, dx: 0, dy: 0, keyboard: false, from: p.want });
        }}
        onPointerMove={(e) => {
          const p = pull.current;
          if (!p.held) return;
          p.dx = e.clientX - p.sx; p.dy = e.clientY - p.sy;
          if (Math.hypot(p.dx, p.dy) > 4) p.moved = true;
          if (p.free) { x.set(p.dx); y.set(p.dy); return; }
          const w = width.get(), force = Math.max(0, p.dy) + Math.abs(p.dx) * 0.4;
          p.want = Math.max(p.want, clamp(p.from + Math.max(0, force - 10) / (w * 0.5), 0, 1));
          tear.set(p.want);
          // Bend just enough for the free corner to follow the pointer.
          bend.set(clamp(force / Math.max(30, curl(w * p.want)), 0, 0.42));
        }}
        onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}
        onClick={(e) => { if (e.detail === 0 || !pull.current.moved) tearByItself(e.detail === 0); }}
      />
    </motion.div>
  );
}

type Shape = { side: number; width: number; tear: number; bend: number };

/** One upright strip of the stub. Strips are slanted, not turned, so their edges always meet. */
function Slice({ i, shape, children }: { i: number; shape: MotionValue<Shape>; children: React.ReactNode }) {
  const transform = useTransform(shape, ({ side, width, tear, bend }) => {
    const drop = (at: number) => bend * curl(side > 0 ? at * width - width * (1 - tear) : width * tear - at * width);
    const from = drop(i / SLICES), to = drop((i + 1) / SLICES);
    return `matrix(1, ${(to - from) / (width / SLICES)}, 0, 1, 0, ${from})`;
  });
  const last = i === SLICES - 1;
  return (
    <motion.div className="absolute inset-y-0 origin-top-left overflow-hidden" style={{ transform, left: `${(i * 100) / SLICES}%`, width: last ? `${100 / SLICES}%` : `calc(${100 / SLICES}% + 0.6px)` }}>
      <div className="absolute inset-y-0 rounded-b-3xl bg-(--ticket)" style={{ left: `calc(${-i} * 100% ${last ? "" : `+ ${i * 0.6}px`})`, width: last ? `${SLICES * 100}%` : `calc(${SLICES} * (100% - 0.6px))`, ...holes("0%") }}>{children}</div>
    </motion.div>
  );
}

type TearTicketCodeProps = Omit<React.ComponentProps<"div">, "children"> & {
  value: string;
  /** Texts of the button, before and after copying. */
  labels?: [string, string];
};

/** A code with a button to copy it. Made for the back of the stub. */
function TearTicketCode({ value, labels = ["Copy", "Copied"], className, ...props }: TearTicketCodeProps) {
  const [copied, setCopied] = React.useState(false);
  const code = React.useRef<HTMLSpanElement>(null);
  React.useEffect(() => { if (!copied) return; const t = setTimeout(() => setCopied(false), 1800); return () => clearTimeout(t); }, [copied]);
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); setCopied(true); }
    catch { if (code.current) window.getSelection()?.selectAllChildren(code.current); } // blocked: select it, ready to copy by hand
  };
  return (
    <div data-slot="tear-ticket-code" className={cn("flex h-full items-center justify-between gap-3 pt-1 pr-4 pl-6", className)} {...props}>
      <span ref={code} className="select-all text-2xl font-semibold tracking-tight">{value}</span>
      <button type="button" onClick={copy} className="grid min-h-11 cursor-pointer place-items-center rounded-full bg-muted px-5 text-[15px] font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
        {/* Both texts are there, so the button keeps its width. */}
        {labels.map((label, i) => <span key={label} aria-hidden={copied !== (i === 1)} className={cn("transition-opacity duration-300 [grid-area:1/1]", copied !== (i === 1) && "opacity-0")}>{label}</span>)}
      </button>
      <span role="status" className="sr-only">{copied && labels[1]}</span>
    </div>
  );
}

const TearTicket = Object.assign(TearTicketRoot, { Body: TearTicketBody, Stub: TearTicketStub, Code: TearTicketCode });

export { TearTicket, TearTicketBody, TearTicketStub, TearTicketCode };

"use client";

import * as React from "react";
import { animate, motion, useMotionValue, useReducedMotion, useSpring, useTransform, type MotionValue } from "motion/react";

import { cn } from "@/lib/utils";
import { withLabels, type ClassNames } from "@/registry/default/lib/twiddlekit";

type PromoTicketLabels = {
  /** What the stub is, for screen readers. */
  tear: string;
  /** The button beside the code, before and after. `use` and `used` when there is a `Field`, `copy` and `copied` when there is none. */
  use: string;
  used: string;
  copy: string;
  copied: string;
  /** The field without a placeholder, and what is read out once the code is in it. */
  field: string;
  filled: string;
};
const LABELS: PromoTicketLabels = {
  tear: "Tear off the stub", use: "Use", used: "Used", copy: "Copy", copied: "Copied", field: "Code", filled: "The code is in the field",
};

type PromoTicketContextValue = {
  torn: boolean;
  setTorn: (torn: boolean) => void;
  /** The field that takes the code, if there is one. `near` is true while the stub is held above it. */
  field: HTMLInputElement | null;
  setField: (field: HTMLInputElement | null) => void;
  near: boolean;
  setNear: (near: boolean) => void;
  /** True once the stub went into the field. */
  used: boolean;
  setUsed: (used: boolean) => void;
  codeRef: React.RefObject<string>;
  words: PromoTicketLabels;
};
const PromoTicketContext = React.createContext<PromoTicketContextValue | null>(null);

function usePromoTicket() {
  const context = React.useContext(PromoTicketContext);
  if (!context) throw new Error("PromoTicket parts must be placed inside <PromoTicket>.");
  return context;
}

type PromoTicketProps = React.ComponentProps<"div"> & {
  /** True once the stub is off. Set it together with `onTornChange` to control it yourself. */
  torn?: boolean;
  defaultTorn?: boolean;
  onTornChange?: (torn: boolean) => void;
  /** The stub was dropped on the `Field`, which now holds the code. */
  onUse?: (code: string) => void;
  labels?: Partial<PromoTicketLabels>;
};

/**
 * A ticket with a stub you tear off along the perforation. It turns over to show a code, and dropped on a `Field` it becomes that code.
 * It bends like paper and stays half torn if you stop.
 * Its colours are two CSS variables: `className="[--ticket:var(--primary)] [--ticket-ink:var(--primary-foreground)]"`.
 */
function PromoTicketRoot({ torn, defaultTorn = false, onTornChange, onUse, labels, className, ...props }: PromoTicketProps) {
  const [own, setOwn] = React.useState(defaultTorn);
  const [field, setField] = React.useState<HTMLInputElement | null>(null);
  const [near, setNear] = React.useState(false);
  const [used, setUsed] = React.useState(false);
  const codeRef = React.useRef("");
  const shown = torn ?? own;
  // Back on the ticket, so it can't be in the field any more.
  if (used && !shown) setUsed(false);
  const inField = React.useRef(false);
  React.useEffect(() => {
    if (inField.current === used) return;
    inField.current = used;
    if (!field) return;
    if (used) write(field, codeRef.current);
    else if (field.value === codeRef.current) write(field, "");
  }, [used, field]);
  const context = React.useMemo(() => ({
    torn: shown, setTorn: (next: boolean) => { setOwn(next); onTornChange?.(next); },
    field, setField, near, setNear, codeRef, words: withLabels(LABELS, labels),
    used, setUsed: (next: boolean) => { setUsed(next); if (next) onUse?.(codeRef.current); },
  }), [shown, onTornChange, field, near, used, onUse, labels]);
  return (
    <PromoTicketContext.Provider value={context}>
      <div
        data-slot="promo-ticket" data-torn={shown}
        className={cn("w-70 max-w-full select-none pb-6 [--ticket-ink:white] [--ticket:oklch(0.55_0.22_263)]", className)} {...props}
      />
    </PromoTicketContext.Provider>
  );
}

/** Types into a field the way a person does, so `onChange` runs and forms see it. */
function write(field: HTMLInputElement, text: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(field, text);
  field.dispatchEvent(new Event("input", { bubbles: true }));
}

/** Half holes along an edge. Two edges side by side make a perforation. */
const holes = (edge: "0%" | "100%"): React.CSSProperties => ({ mask: `radial-gradient(circle at 50% ${edge}, transparent 2.6px, #000 3.1px) 0 0 / 10px 100%` });

/** The part that stays. */
function PromoTicketBody({ className, style, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="promo-ticket-body" className={cn("rounded-t-3xl bg-(--ticket) p-6 text-(--ticket-ink)", className)} style={{ ...holes("100%"), ...style }} {...props} />;
}

const SLICES = 20;
const CURL = 50; // px from the tear until the paper is fully bent
const CALM = { stiffness: 210, damping: 29 }; // settles without overshoot
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const curl = (past: number) => (past > 0 ? past - CURL * (1 - Math.exp(-past / CURL)) : 0);

/** From 0 to 1 while the stub takes the shape of the field. */
const FitContext = React.createContext<{ fit: MotionValue<number>; fly: (keyboard: boolean) => void } | null>(null);

type PromoTicketStubProps = React.ComponentProps<"div"> & {
  /** What is on the other side. The stub turns over once it is off. */
  back?: React.ReactNode;
  classNames?: ClassNames<"front" | "back">;
};

/** The part you tear off, from whichever side you pull. Its children are drawn once per slice, so keep them presentational. */
function PromoTicketStub({ back, className, classNames, children, ...props }: PromoTicketStubProps) {
  const { torn, setTorn, field, setNear, used, setUsed, codeRef, words } = usePromoTicket();
  const calm = useReducedMotion();
  const place = React.useRef<HTMLDivElement>(null);
  const backSide = React.useRef<HTMLDivElement>(null);

  const side = useMotionValue(1); // 1 tears from the right, -1 from the left
  const width = useMotionValue(280);
  const tear = useSpring(0, { stiffness: 260, damping: 33 });
  const bend = useSpring(0, CALM);
  const x = useSpring(0, CALM), y = useSpring(torn ? 16 : 0, CALM), rotate = useSpring(torn ? -2 : 0, CALM);
  const flip = useSpring(torn ? 180 : 0, { stiffness: 60, damping: 16 });
  const fit = useMotionValue(0);
  const shape = useTransform(() => ({ side: side.get(), width: width.get(), tear: tear.get(), bend: bend.get() }));
  // How much of the stub goes away above and below, until it is as tall as the field.
  const [trim, setTrim] = React.useState(24);
  const outline = useTransform(fit, (f) => (f ? `inset(${trim * f}px 0 round ${24 - 12 * f}px)` : "none"));

  const pull = React.useRef({ held: false, auto: false, free: torn, sx: 0, sy: 0, dx: 0, dy: 0, fx: 0, fy: 0, moved: false, want: 0, from: 0, keyboard: false, going: false, near: false });

  const rest = React.useCallback(() => {
    const s = side.get();
    bend.set(0); x.set(0); y.set(16); rotate.set(-2 * s); flip.set(back ? 180 * s : 0);
  }, [back, bend, flip, rotate, side, x, y]);

  // Outside changes: put a torn stub back, or take one off.
  React.useEffect(() => {
    const p = pull.current;
    if (torn === p.free) return;
    p.free = torn; p.held = p.auto = p.going = false; p.want = torn ? 1 : 0;
    if (torn) { tear.jump(1); rest(); return; }
    tear.jump(0); bend.jump(0); fit.jump(0);
    for (const value of [x, y, rotate, flip]) if (calm) value.jump(0); else value.set(0);
  }, [torn, calm, bend, fit, flip, rest, rotate, tear, x, y]);

  React.useEffect(() => tear.on("change", (t) => {
    const p = pull.current;
    if (p.free || p.want < 1 || t < 0.985) return;
    p.free = true;
    tear.jump(1);
    if (p.held) { bend.set(0.05); x.set(p.dx); y.set(Math.max(8, p.dy)); rotate.set(side.get() * 3); if (field && back) flip.set(180 * side.get()); }
    else rest();
    setTorn(true);
    if (p.keyboard) requestAnimationFrame(() => backSide.current?.querySelector("button")?.focus({ preventScroll: true }));
  }), [back, bend, field, flip, rest, rotate, setTorn, side, tear, x, y]);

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

  /** The stub goes to the field, takes its shape and becomes its text. */
  const fly = (keyboard: boolean) => {
    const p = pull.current;
    if (!field || !place.current || p.going) return;
    const done = () => { p.going = false; setUsed(true); if (keyboard) field.focus({ preventScroll: true }); };
    if (calm) { done(); return; }
    p.going = true;
    const from = place.current.getBoundingClientRect(), to = field.getBoundingClientRect(), scale = from.width / place.current.offsetWidth || 1;
    setTrim(Math.max(0, (place.current.offsetHeight - field.offsetHeight) / 2));
    x.set((to.left - from.left) / scale); y.set((to.top + to.height / 2 - from.top - from.height / 2) / scale);
    rotate.set(0); bend.set(0); flip.set(180 * side.get());
    animate(fit, 1, { duration: 0.42, delay: 0.3, ease: [0.45, 0, 0.15, 1], onComplete: () => { if (p.going) done(); } });
  };

  const grab = (e: React.PointerEvent<HTMLElement>) => {
    const p = pull.current;
    if (p.auto || p.going || (e.pointerType === "mouse" && e.button)) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    if (!p.free) {
      const box = e.currentTarget.getBoundingClientRect();
      width.set(e.currentTarget.offsetWidth);
      if (p.want === 0) side.set(e.clientX > box.left + box.width / 2 ? 1 : -1);
    }
    Object.assign(p, { held: true, moved: false, sx: e.clientX, sy: e.clientY, dx: 0, dy: 0, fx: p.free ? x.get() : 0, fy: p.free ? y.get() : 0, keyboard: false, from: p.want });
  };
  const move = (e: React.PointerEvent<HTMLElement>) => {
    const p = pull.current;
    if (!p.held) return;
    p.dx = e.clientX - p.sx; p.dy = e.clientY - p.sy;
    if (Math.hypot(p.dx, p.dy) > 4) p.moved = true;
    if (p.free) {
      x.set(p.fx + p.dx); y.set(p.fy + p.dy);
      if (!field || !codeRef.current) return;
      const box = field.getBoundingClientRect(), room = 28;
      p.near = e.clientX > box.left - room && e.clientX < box.right + room && e.clientY > box.top - room && e.clientY < box.bottom + room;
      setNear(p.near);
      return;
    }
    const w = width.get(), force = Math.max(0, p.dy) + Math.abs(p.dx) * 0.4;
    p.want = Math.max(p.want, clamp(p.from + Math.max(0, force - 10) / (w * 0.5), 0, 1));
    tear.set(p.want);
    // Bend just enough for the free corner to follow the pointer.
    bend.set(clamp(force / Math.max(30, curl(w * p.want)), 0, 0.42));
  };
  const release = (e: React.PointerEvent) => {
    const p = pull.current;
    if (!p.held) return;
    const { near } = p;
    p.held = p.near = false;
    setNear(false);
    if (!p.free) bend.set(p.want * 0.16);
    else if (near && e.type === "pointerup") fly(false);
    else rest();
  };
  const hold = { onPointerMove: move, onPointerUp: release, onPointerCancel: release, onLostPointerCapture: release };
  return (
    // The place of the stub, which stays where it is. What moves is inside.
    <div data-slot="promo-ticket-stub" data-used={used} className={cn("relative z-10 h-24", used && "pointer-events-none", className)} {...props}>
      <div ref={place} className="pointer-events-none absolute inset-0" />
      <motion.div className={cn("absolute inset-0 perspective-[1000px] transition-[filter] duration-300", torn && "drop-shadow-[0_6px_14px_rgb(0_0_0/0.12)]", used && "pointer-events-none opacity-0 transition-opacity duration-200")} inert={used} style={{ x, y, rotate }}>
        {/* Both sides lie in the plane of this box, so without `pointer-events-none` it can catch the pointer in front of them. */}
        <motion.div className="pointer-events-none absolute inset-0 transform-3d" style={{ rotateY: flip }}>
          <div aria-hidden inert className="absolute inset-0 text-(--ticket-ink) backface-hidden">
            {Array.from({ length: SLICES }, (_, i) => <Slice key={i} i={i} shape={shape} className={classNames?.front}>{children}</Slice>)}
          </div>
          {back && (
            <motion.div
              ref={backSide} inert={!torn} data-slot="promo-ticket-back"
              className={cn("pointer-events-auto absolute inset-0 rotate-y-180 rounded-b-3xl bg-card text-card-foreground backface-hidden", field && "cursor-grab touch-none active:cursor-grabbing", classNames?.back)}
              style={{ ...holes("0%"), clipPath: outline }}
              onPointerDown={field ? (e) => { if (!(e.target as Element).closest("button, a, input")) grab(e); } : undefined} {...hold}
            >
              <FitContext.Provider value={{ fit, fly }}>{back}</FitContext.Provider>
            </motion.div>
          )}
        </motion.div>
        <button
          type="button" aria-label={words.tear} aria-hidden={torn} tabIndex={torn ? -1 : 0}
          // The hit area reaches a bit lower, where the loose end hangs once it is half torn.
          className={cn("absolute inset-0 cursor-grab touch-none after:absolute after:inset-x-0 after:top-0 after:-bottom-6 rounded-b-3xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 active:cursor-grabbing", torn && "pointer-events-none")}
          onPointerDown={(e) => { if (!pull.current.free) grab(e); }} {...hold}
          onClick={(e) => { if (e.detail === 0 || !pull.current.moved) tearByItself(e.detail === 0); }}
        />
      </motion.div>
    </div>
  );
}

type Shape = { side: number; width: number; tear: number; bend: number };

/** One upright strip of the stub. Strips are slanted, not turned, so their edges always meet. */
function Slice({ i, shape, className, children }: { i: number; shape: MotionValue<Shape>; className?: string; children: React.ReactNode }) {
  const transform = useTransform(shape, ({ side, width, tear, bend }) => {
    const drop = (at: number) => bend * curl(side > 0 ? at * width - width * (1 - tear) : width * tear - at * width);
    const from = drop(i / SLICES), to = drop((i + 1) / SLICES);
    return `matrix(1, ${(to - from) / (width / SLICES)}, 0, 1, 0, ${from})`;
  });
  const last = i === SLICES - 1;
  return (
    <motion.div className="absolute inset-y-0 origin-top-left overflow-hidden" style={{ transform, left: `${(i * 100) / SLICES}%`, width: last ? `${100 / SLICES}%` : `calc(${100 / SLICES}% + 0.6px)` }}>
      <div data-slot="promo-ticket-front" className={cn("absolute inset-y-0 rounded-b-3xl bg-(--ticket)", className)} style={{ left: `calc(${-i} * 100% ${last ? "" : `+ ${i * 0.6}px`})`, width: last ? `${SLICES * 100}%` : `calc(${SLICES} * (100% - 0.6px))`, ...holes("0%") }}>{children}</div>
    </motion.div>
  );
}

type PromoTicketCodeProps = Omit<React.ComponentProps<"div">, "children"> & {
  value: string;
  classNames?: ClassNames<"value" | "button">;
};

/** The code, for the back of the stub. Its button sends the stub to the `Field`, or copies the code when there is no field. */
function PromoTicketCode({ value, className, classNames, ...props }: PromoTicketCodeProps) {
  const { field, codeRef, words } = usePromoTicket();
  const stub = React.useContext(FitContext);
  const still = useMotionValue(0);
  const fit = stub?.fit ?? still;
  const [copied, setCopied] = React.useState(false);
  const code = React.useRef<HTMLSpanElement>(null);
  const texts = field ? [words.use, words.used] : [words.copy, words.copied];
  React.useLayoutEffect(() => { codeRef.current = value; }, [codeRef, value]);
  React.useEffect(() => { if (!copied) return; const t = setTimeout(() => setCopied(false), 1800); return () => clearTimeout(t); }, [copied]);
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); setCopied(true); }
    catch { if (code.current) window.getSelection()?.selectAllChildren(code.current); } // blocked: select it, ready to copy by hand
  };
  // On its way into the field the code takes the size and the place of the field's own text.
  const small = useTransform(fit, () => {
    const at = field && getComputedStyle(field), own = code.current && parseFloat(getComputedStyle(code.current).fontSize);
    return at && own ? { scale: parseFloat(at.fontSize) / own, x: parseFloat(at.paddingLeft) + parseFloat(at.borderLeftWidth) - 24 } : { scale: 1, x: 0 };
  });
  const scale = useTransform(() => 1 + (small.get().scale - 1) * fit.get()), x = useTransform(() => small.get().x * fit.get());
  const rest = useTransform(fit, [0, 0.5], [1, 0]);
  return (
    <div data-slot="promo-ticket-code" className={cn("flex h-full items-center justify-between gap-3 pt-1 pr-4 pl-6", className)} {...props}>
      <motion.span ref={code} data-slot="promo-ticket-code-value" className={cn("origin-left text-2xl font-semibold tracking-tight", !field && "select-all", classNames?.value)} style={{ scale, x }}>{value}</motion.span>
      <motion.button
        type="button" data-slot="promo-ticket-code-button" style={{ opacity: rest }} onClick={(e) => (field && stub ? stub.fly(e.detail === 0) : copy())}
        className={cn("grid min-h-11 cursor-pointer place-items-center rounded-full bg-muted px-5 text-[15px] font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50", classNames?.button)}
      >
        {/* Both texts are there, so the button keeps its width. */}
        {texts.map((label, i) => <span key={i} aria-hidden={copied !== (i === 1)} className={cn("transition-opacity duration-300 [grid-area:1/1]", copied !== (i === 1) && "opacity-0")}>{label}</span>)}
      </motion.button>
      <span role="status" className="sr-only">{copied && texts[1]}</span>
    </div>
  );
}

/** A field for the code, anywhere inside `PromoTicket`. Drop the stub on it, or type. It takes everything an `input` does. */
function PromoTicketField({ className, classNames, ...props }: React.ComponentProps<"input"> & { classNames?: ClassNames<"frame" | "check"> }) {
  const { setField, near, used, words } = usePromoTicket();
  const box = React.useCallback((element: HTMLDivElement | null) => setField(element?.querySelector("input") ?? null), [setField]);
  return (
    <div ref={box} data-slot="promo-ticket-field-frame" className={cn("relative", classNames?.frame)}>
      <input
        type="text" data-slot="promo-ticket-field" autoComplete="off" spellCheck={false} aria-label={props.placeholder ?? words.field} data-near={near}
        className={cn("h-12 w-full select-text rounded-xl border bg-card pr-12 pl-4 text-[17px] font-medium text-card-foreground outline-none transition-[box-shadow,border-color] duration-300 placeholder:font-normal placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 data-[near=true]:border-(--ticket) data-[near=true]:ring-[6px] data-[near=true]:ring-(--ticket)/25", className)}
        {...props}
      />
      <svg data-slot="promo-ticket-field-check" viewBox="0 0 24 24" className={cn("pointer-events-none absolute top-1/2 right-3.5 size-6 -translate-y-1/2 text-(--ticket)", classNames?.check)} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <motion.path d="M5.5 12.5l4.2 4.2L18.5 8" initial={false} animate={{ pathLength: used ? 1 : 0, opacity: used ? 1 : 0 }} transition={{ duration: used ? 0.4 : 0.15, ease: "easeInOut" }} />
      </svg>
      <span role="status" className="sr-only">{used && words.filled}</span>
    </div>
  );
}

const PromoTicket = Object.assign(PromoTicketRoot, { Body: PromoTicketBody, Stub: PromoTicketStub, Code: PromoTicketCode, Field: PromoTicketField });

export { PromoTicket, PromoTicketBody, PromoTicketStub, PromoTicketCode, PromoTicketField, type PromoTicketLabels };

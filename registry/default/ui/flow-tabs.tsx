"use client";

import * as React from "react";
import { animate, AnimatePresence, motion, useMotionValue, useReducedMotion, useTransform, type MotionValue } from "motion/react";

import { cn } from "@/lib/utils";
import type { ClassNames } from "@/registry/default/lib/twiddlekit";

type FlowTabsContextValue = {
  id: string;
  value: string;
  select: (value: string) => void;
  /** 1 when the last change went to the right, -1 when it went to the left. */
  way: 1 | -1;
  setOrder: (order: string[]) => void;
};
const FlowTabsContext = React.createContext<FlowTabsContextValue | null>(null);

function useFlowTabs() {
  const context = React.useContext(FlowTabsContext);
  if (!context) throw new Error("FlowTabs parts must be placed inside <FlowTabs>.");
  return context;
}

const EASE = [0.3, 0, 0.1, 1] as [number, number, number, number];

type FlowTabsProps = Omit<React.ComponentProps<"div">, "defaultValue"> & {
  /** The open tab. Set it together with `onValueChange` to control it yourself. */
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
};

/** Tabs whose highlight is a drop of liquid. It flows to the tab you pick, and you can take hold of it and slide it there. */
function FlowTabsRoot({ value, defaultValue = "", onValueChange, className, ...props }: FlowTabsProps) {
  const id = React.useId();
  const [own, setOwn] = React.useState(defaultValue);
  const [order, setOrderNow] = React.useState<string[]>([]);
  const setOrder = React.useCallback((next: string[]) => setOrderNow((now) => (now.join("\n") === next.join("\n") ? now : next)), []);
  const shown = value ?? own;
  const [last, setLast] = React.useState<{ value: string; way: 1 | -1 }>({ value: shown, way: 1 });
  if (last.value !== shown) setLast({ value: shown, way: order.indexOf(shown) < order.indexOf(last.value) ? -1 : 1 });
  const context = React.useMemo<FlowTabsContextValue>(() => ({
    id, value: shown, way: last.way, setOrder,
    select: (next) => { if (next === shown) return; setOwn(next); onValueChange?.(next); },
  }), [id, shown, last.way, setOrder, onValueChange]);
  return (
    <FlowTabsContext.Provider value={context}>
      <div data-slot="flow-tabs" className={cn("w-full min-w-0", className)} {...props} />
    </FlowTabsContext.Provider>
  );
}

/* ---------- the row of tabs ---------- */

/** A spring that never overshoots. A higher speed means a tighter hold. */
const hold = (speed: number) => ({ type: "spring" as const, stiffness: speed * speed, damping: 2 * speed, restDelta: 0.05, restSpeed: 1 });
const FRONT = 21, BACK = 10.5; // the front of the drop sets off, the back follows
const LEAN = 5; // px the drop reaches out to the tab under the pointer
const THIN = 0.42; // height of the tail when the drop is stretched the most

type Spot = { value: string; left: number; right: number; off: boolean };
type Tray = { top: number; height: number; radius: number };

/**
 * The outline of the drop. There is always the same amount of liquid, so when it gets longer its tail gets thinner.
 * `way` is 1 when the tail is on the left, -1 when it is on the right, and anything between while it turns round.
 */
function outline(left: number, right: number, width: number, way: number, { top, height, radius }: Tray) {
  const length = Math.max(8, right - left), middle = top + height / 2;
  const far = Math.max(0, Math.min(1, (length - width) / Math.max(1, width)));
  const tail = height * (THIN + (1 - THIN) * (1 - far) ** 2);
  const a = height - ((height - tail) * (1 + way)) / 2, b = height - ((height - tail) * (1 - way)) / 2; // how tall it is at each end
  const round = radius + (height / 2 - radius) * Math.min(1, far * 2);
  const ra = Math.min(a / 2, length / 2, round), rb = Math.min(b / 2, length / 2, round);
  const from = left + ra, to = left + length - rb, span = to - from;
  // It widens soon after the tail, like a drop on a window.
  const c = span * (0.45 - 0.25 * way), d = span * (0.45 + 0.25 * way);
  const n = (...values: number[]) => values.map((value) => value.toFixed(2)).join(" ");
  return `path("M${n(from, middle - a / 2)}C${n(from + c, middle - a / 2, to - d, middle - b / 2, to, middle - b / 2)}`
    + `a${n(rb, rb)} 0 0 1 ${n(rb, rb)}V${n(middle + b / 2 - rb)}a${n(rb, rb)} 0 0 1 ${n(-rb, rb)}`
    + `C${n(to - d, middle + b / 2, from + c, middle + a / 2, from, middle + a / 2)}`
    + `a${n(ra, ra)} 0 0 1 ${n(-ra, -ra)}V${n(middle - a / 2 + ra)}a${n(ra, ra)} 0 0 1 ${n(ra, -ra)}Z")`;
}

/** True inside the copy of the tabs that shows through the drop. */
const WetContext = React.createContext(false);
/** False until the drop is placed. Until then the open tab is coloured the plain way, also on the server. */
const PlacedContext = React.createContext(false);

/**
 * The row. When the tabs don't fit it scrolls, and keeps the open one in view.
 * The colours of the drop are two CSS variables: `className="[--tab:var(--sale)] [--tab-foreground:white]"`.
 */
function FlowTabsList({ className, classNames, children, onKeyDown, ...props }: React.ComponentProps<"div"> & { classNames?: ClassNames<"scroller" | "row" | "drop"> }) {
  const { value, select, setOrder } = useFlowTabs();
  const calm = useReducedMotion();
  const scroller = React.useRef<HTMLDivElement>(null);
  const row = React.useRef<HTMLDivElement>(null);
  const spots = React.useRef<Spot[]>([]);
  const held = React.useRef<{ x: number; left: number; right: number; moved: boolean } | null>(null);
  const dragged = React.useRef(false);
  const [placed, setPlaced] = React.useState(false);
  const [ends, setEnds] = React.useState({ left: false, right: false }); // more tabs that way

  const left = useMotionValue(0), right = useMotionValue(0), width = useMotionValue(0);
  const way = useMotionValue(1);
  const tray = useMotionValue<Tray>({ top: 0, height: 0, radius: 0 });
  const shape = useTransform(() => outline(left.get(), right.get(), width.get(), way.get(), tray.get()));

  /** Sends both ends of the drop somewhere. The one in front goes first, so the drop stretches on the way. */
  const flow = React.useCallback((to: { left: number; right: number }, now = false, front = FRONT, back = BACK) => {
    if (now || calm) { left.jump(to.left); right.jump(to.right); return; }
    const forward = to.left + to.right > left.get() + right.get(), turn = forward ? 1 : -1;
    if (right.get() - left.get() < width.get() + 1) way.jump(turn); else animate(way, turn, hold(26));
    animate(left, to.left, hold(forward ? back : front));
    animate(right, to.right, hold(forward ? front : back));
  }, [calm, left, right, way, width]);

  const lookAtEnds = () => {
    const el = scroller.current!;
    const next = { left: el.scrollLeft > 2, right: el.scrollLeft < el.scrollWidth - el.clientWidth - 2 };
    setEnds((was) => (was.left === next.left && was.right === next.right ? was : next));
  };
  const show = React.useCallback((spot: Spot, now: boolean) => {
    const el = scroller.current!;
    const to = Math.max(0, Math.min(el.scrollWidth - el.clientWidth, (spot.left + spot.right - el.clientWidth) / 2));
    if (Math.abs(to - el.scrollLeft) < 1) return () => {};
    if (now || calm) { el.scrollLeft = to; return () => {}; }
    const run = animate(el.scrollLeft, to, { duration: 0.55, ease: EASE, onUpdate: (at) => { el.scrollLeft = at; } });
    return () => run.stop();
  }, [calm]);

  // Measure. When something changes size the drop is just there: it only flows when another tab opens.
  const open = React.useRef(value);
  const measure = React.useCallback(() => {
    const tabs = [...row.current!.querySelectorAll<HTMLButtonElement>("[role=tab]")];
    spots.current = tabs.map((tab) => ({ value: tab.dataset.value ?? "", left: tab.offsetLeft, right: tab.offsetLeft + tab.offsetWidth, off: tab.disabled }));
    setOrder(spots.current.map((spot) => spot.value));
    lookAtEnds();
    const spot = spots.current.find((one) => one.value === open.current);
    if (!spot || held.current) return;
    const tab = tabs[spots.current.indexOf(spot)]!;
    tray.set({ top: tab.offsetTop, height: tab.offsetHeight, radius: Math.min(tab.offsetHeight / 2, parseFloat(getComputedStyle(tab).borderTopLeftRadius) || 0) });
    width.jump(spot.right - spot.left);
    flow(spot, true);
    show(spot, true);
    setPlaced(true);
  }, [flow, setOrder, show, tray, width]);
  React.useLayoutEffect(() => {
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(scroller.current!);
    for (const tab of row.current!.querySelectorAll("[role=tab]")) watch.observe(tab);
    return () => watch.disconnect();
  }, [measure, children]);

  React.useEffect(() => {
    if (open.current === value) return;
    open.current = value;
    const spot = spots.current.find((one) => one.value === value);
    if (!spot) return;
    if (calm) width.jump(spot.right - spot.left); else animate(width, spot.right - spot.left, hold(FRONT));
    flow(spot);
    return show(spot, false);
  }, [value, calm, flow, show, width]);

  const tabAt = (e: React.SyntheticEvent) => (e.target as Element).closest<HTMLElement>("[role=tab]");
  const spotOf = (name: string | undefined) => spots.current.find((spot) => spot.value === name);

  const move = (e: React.PointerEvent) => {
    const grip = held.current, own = spotOf(value);
    if (!own) return;
    if (!grip) {
      // Not held: lean a little towards the tab under the pointer.
      if (e.pointerType !== "mouse" || calm) return;
      const over = spotOf(tabAt(e)?.dataset.value);
      const by = !over || over === own || over.off ? 0 : over.left > own.left ? LEAN : -LEAN;
      flow({ left: own.left + Math.min(0, by), right: own.right + Math.max(0, by) }, false, 14, 14);
      return;
    }
    const by = e.clientX - grip.x;
    if (!grip.moved) {
      if (Math.abs(by) < 4) return;
      grip.moved = dragged.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    const first = spots.current[0]!.left, last = spots.current[spots.current.length - 1]!.right, size = grip.right - grip.left;
    const at = Math.max(first, Math.min(last - size, grip.left + by));
    flow({ left: at, right: at + size }, false, 48, 15);
  };
  const release = (e: React.PointerEvent) => {
    const grip = held.current;
    held.current = null;
    if (!grip?.moved) return;
    const middle = Math.max(spots.current[0]!.left, grip.left + e.clientX - grip.x) + (grip.right - grip.left) / 2;
    const near = spots.current.filter((spot) => !spot.off).reduce((a, b) => (Math.abs((b.left + b.right) / 2 - middle) < Math.abs((a.left + a.right) / 2 - middle) ? b : a));
    if (near.value === value || e.type === "pointercancel") flow(spotOf(value)!);
    else select(near.value);
  };

  return (
    <div
      data-slot="flow-tabs-list" role="tablist"
      className={cn("w-fit max-w-full overflow-hidden rounded-2xl bg-muted [--tab-foreground:var(--primary-foreground)] [--tab:var(--primary)] has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50", className)}
      onKeyDown={(e) => {
        onKeyDown?.(e);
        if (e.defaultPrevented) return;
        const tabs = [...row.current!.querySelectorAll<HTMLButtonElement>("[role=tab]:not(:disabled)")];
        const at = tabs.findIndex((tab) => tab.dataset.value === value);
        const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: tabs.length - 1 }[e.key];
        if (to === undefined || !tabs.length) return;
        e.preventDefault();
        const next = tabs[(to + tabs.length) % tabs.length]!;
        next.focus({ preventScroll: true });
        select(next.dataset.value ?? "");
      }}
      {...props}
    >
      <div
        ref={scroller} data-slot="flow-tabs-list-scroller" onScroll={lookAtEnds}
        className={cn("overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden", classNames?.scroller)}
        style={ends.left || ends.right ? { maskImage: `linear-gradient(to right, ${ends.left ? "transparent" : "#000"}, #000 28px, #000 calc(100% - 28px), ${ends.right ? "transparent" : "#000"})` } : undefined}
      >
        <div
          ref={row} data-slot="flow-tabs-list-row" className={cn("relative flex w-max min-w-full select-none p-1", classNames?.row)}
          onPointerDown={(e) => {
            dragged.current = false;
            const own = spotOf(value);
            if (!own || tabAt(e)?.dataset.value !== value || (e.pointerType === "mouse" && e.button)) return;
            held.current = { x: e.clientX, left: own.left, right: own.right, moved: false };
          }}
          onPointerMove={move} onPointerUp={release} onPointerCancel={release}
          onPointerLeave={() => { const own = spotOf(value); if (own && !held.current) flow(own, false, 14, 14); }}
          onClickCapture={(e) => { if (dragged.current) { e.preventDefault(); e.stopPropagation(); dragged.current = false; } }}
        >
          <PlacedContext.Provider value={placed}>{children}</PlacedContext.Provider>
          {placed && (
            <motion.div data-slot="flow-tabs-list-drop" aria-hidden className={cn("pointer-events-none absolute inset-0 flex bg-(--tab) p-1 text-(--tab-foreground)", classNames?.drop)} style={{ clipPath: shape as MotionValue<string> }}>
              <WetContext.Provider value>{children}</WetContext.Provider>
            </motion.div>
          )}
        </div>
      </div>
    </div>
  );
}

type FlowTabsTabProps = React.ComponentProps<"button"> & { value: string };

/** One tab. Its children are drawn twice, once in each colour, so keep them presentational. */
function FlowTabsTab({ value, className, children, onClick, ...props }: FlowTabsTabProps) {
  const { id, value: open, select } = useFlowTabs();
  const wet = React.useContext(WetContext), placed = React.useContext(PlacedContext);
  const look = "flex h-11 shrink-0 grow items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 text-[15px] font-medium";
  if (wet) return <span className={cn(look, className)}>{children}</span>;
  const on = value === open;
  return (
    <button
      type="button" role="tab" id={`${id}-tab-${value}`} aria-controls={`${id}-panel-${value}`} aria-selected={on} tabIndex={on ? 0 : -1}
      data-slot="flow-tabs-tab" data-value={value}
      className={cn(look, "cursor-pointer text-muted-foreground outline-none transition-colors hover:text-foreground disabled:pointer-events-none disabled:opacity-40", on && "touch-pan-y", on && !placed && "bg-(--tab) text-(--tab-foreground) hover:text-(--tab-foreground)", className)}
      onClick={(e) => { onClick?.(e); if (!e.defaultPrevented) select(value); }}
      {...props}
    >
      {children}
    </button>
  );
}

/* ---------- the panels ---------- */

/** Holds the panels. It glides to the height of the open one, so what comes below never jumps. */
function FlowTabsPanels({ className, children, ...props }: React.ComponentProps<"div">) {
  const calm = useReducedMotion();
  const inside = React.useRef<HTMLDivElement>(null);
  const [height, setHeight] = React.useState<number | "auto">("auto");
  const [ready, setReady] = React.useState(false);
  React.useLayoutEffect(() => {
    const measure = () => setHeight(inside.current!.offsetHeight);
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(inside.current!);
    const timer = setTimeout(() => setReady(true), 100);
    return () => { watch.disconnect(); clearTimeout(timer); };
  }, []);
  return (
    <motion.div data-slot="flow-tabs-panels" className={cn("overflow-y-clip", className)} initial={false} animate={{ height }} transition={{ duration: ready && !calm ? 0.45 : 0, ease: EASE }} {...(props as object)}>
      <div ref={inside} className="relative">{children}</div>
    </motion.div>
  );
}

/** What a tab opens. It comes in from the side the drop is flowing to. */
function FlowTabsPanel({ value, className, children, ...props }: React.ComponentProps<"div"> & { value: string }) {
  const { id, value: open, way } = useFlowTabs();
  const calm = useReducedMotion();
  return (
    <AnimatePresence initial={false} mode="popLayout" custom={way}>
      {value === open && (
        <motion.div
          key={value} role="tabpanel" id={`${id}-panel-${value}`} aria-labelledby={`${id}-tab-${value}`}
          custom={way} initial="from" animate="open" exit="away"
          variants={calm ? {} : {
            from: (to: number) => ({ x: to * 28, opacity: 0 }),
            open: { x: 0, opacity: 1, transition: { duration: 0.45, ease: EASE, opacity: { duration: 0.3, delay: 0.06 } } },
            away: (to: number) => ({ x: to * -28, opacity: 0, transition: { duration: 0.25, ease: EASE, opacity: { duration: 0.14 } } }),
          }}
        >
          <div data-slot="flow-tabs-panel" className={cn("pt-4", className)} {...props}>{children}</div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

const FlowTabs = Object.assign(FlowTabsRoot, { List: FlowTabsList, Tab: FlowTabsTab, Panels: FlowTabsPanels, Panel: FlowTabsPanel });

export { FlowTabs, FlowTabsList, FlowTabsTab, FlowTabsPanels, FlowTabsPanel };

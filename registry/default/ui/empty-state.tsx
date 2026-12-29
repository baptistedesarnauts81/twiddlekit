"use client";

import * as React from "react";
import { animate, usePresence, useReducedMotion } from "motion/react";

import { cn } from "@/lib/utils";
import { useCanvas } from "@/registry/default/hooks/use-canvas";
import { draw, makeScout, step, tell, touches, type Look, type Room, type Scout } from "@/registry/default/lib/empty-state";

/** The slot name of the button that the character points at. */
const ACTION = "empty-state-action";
/** The button it points at. Your own button, or a link, works too. */
const buttonIn = (floor: Element) => floor.querySelector<HTMLElement>(`[data-slot=${ACTION}]`) ?? floor.querySelector<HTMLElement>("button, a");

/**
 * For a page with nothing on it yet. A ball of wool looks around, finds nothing, and points at your button with its loose end.
 * Its colour is one CSS variable: `className="[--scout:var(--primary)]"`.
 * Inside an `AnimatePresence`, its thread is pulled and it unwinds to nothing before the first thing takes its place.
 */
function EmptyStateRoot({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="empty-state" className={cn("w-full max-w-[420px] text-center [--scout:var(--visitor)]", className)} {...props} />;
}

function EmptyStateTitle({ className, ...props }: React.ComponentProps<"h2">) {
  return <h2 data-slot="empty-state-title" className={cn("text-balance text-[22px] font-semibold leading-snug tracking-tight", className)} {...props} />;
}

function EmptyStateDescription({ className, ...props }: React.ComponentProps<"p">) {
  return <p data-slot="empty-state-description" className={cn("mx-auto mt-1 max-w-[34ch] text-balance text-[15px] leading-normal text-muted-foreground", className)} {...props} />;
}

/** Where the character lives. Put the button inside: it stands on the same floor. */
function EmptyStateFloor({ className, children, ...props }: React.ComponentProps<"div">) {
  const canvas = React.useRef<HTMLCanvasElement>(null);
  const calm = useReducedMotion();
  const room = React.useRef<Room>({ width: 0, floor: 0, button: null });
  const scout = React.useRef<Scout | null>(null);
  const look = React.useRef<Look>({ color: "", line: "" });
  const mouse = React.useRef<{ x: number; y: number } | null>(null), stood = React.useRef("");

  const measure = (width: number, height: number) => {
    const floor = canvas.current!.parentElement!, button = buttonIn(floor);
    const css = getComputedStyle(canvas.current!);
    look.current = { color: css.color, line: css.caretColor }; // the caret colour is only a way to read a second one
    const box = canvas.current!.getBoundingClientRect(), b = button?.getBoundingClientRect(), scale = box.width / width || 1; // not 1 where the page shows it smaller
    room.current = {
      width, floor: height - 3,
      button: b ? { left: (b.left - box.left) / scale, right: (b.right - box.left) / scale, top: (b.top - box.top) / scale, bottom: (b.bottom - box.top) / scale, radius: Math.min(b.height / scale / 2, parseFloat(getComputedStyle(button!).borderTopLeftRadius) || 0) } : null,
    };
  };
  const where = React.useCallback(() => room.current, []);

  useCanvas(canvas, ({ g, width, height, dt, repaint }) => {
    if (repaint || !scout.current) measure(width, height);
    // Standing still, it only takes its place again when something around it has moved.
    const place = calm ? JSON.stringify(room.current) : "";
    if (place !== stood.current) { stood.current = place; if (calm) scout.current = null; }
    if (!scout.current) { scout.current = makeScout(room.current); if (calm) stand(scout.current, room.current); }
    const s = scout.current, at = mouse.current;
    const eye = at && { x: Math.tanh((at.x - s.x) / 110), y: Math.tanh((at.y - room.current.floor + 46) / 90) };
    if (!calm) for (let i = 0; i < 2; i++) step(s, room.current, dt / 2, eye, where);
    draw(g, s, room.current, look.current);
  });

  // It leaves before the page changes, if the page waits for it.
  const [here, remove] = usePresence(), leave = React.useRef(remove);
  React.useEffect(() => { leave.current = remove; }); // a new one with every render around it, which must not start the exit again
  React.useEffect(() => {
    const page = canvas.current?.closest<HTMLElement>("[data-slot=empty-state]");
    if (here) {
      // It was on its way out, and the page is empty again after all.
      if (scout.current?.doing === "leave") { scout.current = null; if (page) page.style.opacity = ""; }
      return;
    }
    const done = () => leave.current?.();
    if (calm || !scout.current) { done(); return; }
    tell(scout.current, "leave", where);
    const run = animate(1, 0, { duration: 0.28, delay: 0.42, onUpdate: (on) => { if (page) page.style.opacity = `${on}`; }, onComplete: done });
    return () => run.stop();
  }, [here, calm, where]);

  const say = (what: "day" | "cheer" | "hide") => { if (scout.current && !calm) tell(scout.current, what, where); };
  const spot = (e: React.PointerEvent) => { const el = canvas.current!, box = el.getBoundingClientRect(); return { x: ((e.clientX - box.left) * el.offsetWidth) / box.width, y: ((e.clientY - box.top) * el.offsetHeight) / box.height }; };
  const onAction = (e: React.SyntheticEvent) => !!buttonIn(e.currentTarget)?.contains(e.target as Node);
  return (
    <div
      data-slot="empty-state-floor"
      className={cn("relative mt-2 flex h-[124px] items-end justify-center pb-[3px]", className)}
      {...props}
      onPointerMove={(e) => {
        props.onPointerMove?.(e);
        mouse.current = e.pointerType === "mouse" ? spot(e) : null;
      }}
      onPointerLeave={(e) => { props.onPointerLeave?.(e); mouse.current = null; }}
      onPointerDown={(e) => {
        props.onPointerDown?.(e);
        const at = spot(e);
        if (scout.current && !onAction(e) && touches(scout.current, room.current, at.x, at.y)) say("hide");
      }}
      onPointerOver={(e) => { props.onPointerOver?.(e); if (e.pointerType === "mouse" && onAction(e)) say("cheer"); }}
      onPointerOut={(e) => { props.onPointerOut?.(e); if (e.pointerType === "mouse" && onAction(e) && scout.current?.doing === "cheer") say("day"); }}
      onFocus={(e) => { props.onFocus?.(e); if (onAction(e) && e.target.matches(":focus-visible")) say("cheer"); }}
      onBlur={(e) => { props.onBlur?.(e); if (onAction(e) && scout.current?.doing === "cheer") say("day"); }}
    >
      {children}
      <canvas ref={canvas} aria-hidden className="pointer-events-none absolute inset-0 size-full text-(--scout) caret-[color-mix(in_oklab,var(--foreground)_24%,var(--card))]" />
    </div>
  );
}

/** For people who prefer less motion: it stands next to the button and points at it. */
function stand(s: Scout, room: Room) {
  s.drawn.at = 1; s.gone.at = 0;
  s.script = [][Symbol.iterator]();
  const { button } = room, x = button && Math.max(30, button.left - 48), side = button && button.left > 56;
  if (!button || !side) { s.wait = () => false; if (button) { s.pose = "hold"; s.up.at = s.up.to = 1; } } else { s.x = s.goal = x!; s.pose = "point"; s.smile.at = s.smile.to = 0.8; s.wait = () => false; }
  for (let i = 0; i < 90; i++) step(s, room, 0.02, null, () => room);
  s.blink = 1;
}

/** The first thing to do. The character points at it. */
function EmptyStateAction({ className, ...props }: React.ComponentProps<"button">) {
  return (
    <button
      type="button" data-slot={ACTION}
      className={cn("inline-flex h-12 max-w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-5 font-medium text-primary-foreground outline-none transition-opacity hover:opacity-90 focus-visible:ring-[3px] focus-visible:ring-ring/60", className)}
      {...props}
    />
  );
}

const EmptyState = Object.assign(EmptyStateRoot, { Title: EmptyStateTitle, Description: EmptyStateDescription, Floor: EmptyStateFloor, Action: EmptyStateAction });

export { EmptyState, EmptyStateTitle, EmptyStateDescription, EmptyStateFloor, EmptyStateAction };

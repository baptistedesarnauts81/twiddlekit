"use client";

import * as React from "react";
import { useReducedMotion } from "motion/react";

import { cn } from "@/lib/utils";
import { useCanvas, type Frame } from "@/registry/default/hooks/use-canvas";
import { FONT_HEIGHT, setText, widthOf } from "@/registry/default/lib/dot-font";

type FlipDotsContextValue = {
  columns: number;
  /** Where the pointer is on the screen, for every line of the board to read. */
  hand: React.RefObject<{ x: number; y: number } | null>;
};
const FlipDotsContext = React.createContext<FlipDotsContextValue | null>(null);

/** A card for a board of discs that flip over, like an old departures board. */
function FlipDotsRoot({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="flip-dots" className={cn("w-full max-w-[400px] select-none rounded-3xl border bg-card p-6 pt-5 text-card-foreground", className)} {...props} />;
}

/** A row for the title and anything next to it. */
function FlipDotsHeader({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="flip-dots-header" className={cn("mb-3 flex justify-between gap-4 text-[15px] leading-7 text-muted-foreground", className)} {...props} />;
}

function FlipDotsTitle({ className, ...props }: React.ComponentProps<"span">) {
  return <span data-slot="flip-dots-title" className={className} {...props} />;
}

type FlipDotsBoardProps = React.ComponentProps<"div"> & {
  /** How many discs wide. Fewer means bigger discs. */
  columns?: number;
};

/**
 * The board. Stack as many lines in it as you like, and brush over the discs to turn them.
 * Lit discs take the text colour and the others `--disc`: `className="text-yellow-300 [--disc:#2a2a2e]"`.
 */
function FlipDotsBoard({ columns = 33, className, children, onPointerMove, onPointerDown, onPointerLeave, onPointerUp, onPointerCancel, ...props }: FlipDotsBoardProps) {
  const hand = React.useRef<{ x: number; y: number } | null>(null);
  const context = React.useMemo(() => ({ columns, hand }), [columns]);
  const touch = (e: React.PointerEvent) => { hand.current = { x: e.clientX, y: e.clientY }; };
  const leave = () => { hand.current = null; };
  return (
    <FlipDotsContext.Provider value={context}>
      <div
        data-slot="flip-dots-board"
        className={cn("touch-pan-y text-foreground [--disc:color-mix(in_oklab,var(--foreground)_9%,var(--card))]", className)}
        onPointerDown={(e) => { onPointerDown?.(e); touch(e); }}
        onPointerMove={(e) => { onPointerMove?.(e); touch(e); }}
        onPointerUp={(e) => { onPointerUp?.(e); if (e.pointerType !== "mouse") leave(); }}
        onPointerLeave={(e) => { onPointerLeave?.(e); leave(); }}
        onPointerCancel={(e) => { onPointerCancel?.(e); leave(); }}
        {...props}
      >
        {children}
      </div>
    </FlipDotsContext.Provider>
  );
}

/* ---------- lines ---------- */

type LineProps = Omit<React.ComponentProps<"canvas">, "children">;
type Align = "left" | "center" | "right";

/** Prints a number short enough to fit: 128,400 becomes 128.4K on a narrow board. */
function fit(value: number, columns: number, locale: string, format?: Intl.NumberFormatOptions) {
  const base = { numberingSystem: "latn", maximumFractionDigits: format?.minimumFractionDigits ?? 0, ...format } as Intl.NumberFormatOptions;
  const full = new Intl.NumberFormat(locale, base).format(value);
  if (widthOf(full) <= columns) return full;
  for (const digits of [1, 0]) {
    const short = new Intl.NumberFormat(locale, { ...base, notation: "compact", minimumFractionDigits: 0, maximumFractionDigits: digits }).format(value);
    if (widthOf(short) <= columns || !digits) return short;
  }
  return full;
}

/** A number. It switches to a short form, such as 12.8K, when the board is too narrow. */
function FlipDotsNumber({ value, locale = "en-US", format, align = "right", ...props }: LineProps & { value: number; locale?: string; format?: Intl.NumberFormatOptions; align?: Align }) {
  const { columns } = useBoard();
  const text = fit(value, columns, locale, format);
  const lit = React.useMemo(() => setText(text, columns, FONT_HEIGHT + 2, align), [text, columns, align]);
  return <Line data-slot="flip-dots-number" lit={lit} label={new Intl.NumberFormat(locale, format).format(value)} {...props} />;
}

/** Words. Capital letters, digits and simple signs. */
function FlipDotsText({ children, align = "left", ...props }: LineProps & { children: string; align?: Align }) {
  const { columns } = useBoard();
  const lit = React.useMemo(() => setText(children, columns, FONT_HEIGHT + 2, align), [children, columns, align]);
  return <Line data-slot="flip-dots-text" lit={lit} label={children} {...props} />;
}

/** A bar of discs, for how far along something is. */
function FlipDotsProgress({ value, max = 100, rows = 2, locale = "en-US", ...props }: LineProps & { value: number; max?: number; rows?: number; locale?: string }) {
  const { columns } = useBoard();
  const done = Math.min(columns, Math.max(0, Math.floor((value / Math.max(1e-9, max)) * columns)));
  const lit = React.useMemo(() => Array.from({ length: columns * rows }, (_, i) => i % columns < done), [columns, rows, done]);
  return <Line data-slot="flip-dots-progress" lit={lit} label={new Intl.NumberFormat(locale, { style: "percent" }).format(value / Math.max(1e-9, max))} {...props} />;
}

function useBoard() {
  const context = React.useContext(FlipDotsContext);
  if (!context) throw new Error("FlipDots lines must be placed inside <FlipDots.Board>.");
  return context;
}

const FLIP = 0.36; // seconds a disc takes to turn over
/** `side` goes from 0, dark, to 1, lit. `wait` holds a disc back, `brushed` keeps it turned after a touch. */
type Disc = { side: number; wait: number; brushed: number };
type Memory = { discs: Disc[]; lit: boolean[] | null; on: string; off: string };

function Line({ ref, lit, label, className, style, ...props }: LineProps & { lit: boolean[]; label: string }) {
  const { columns, hand } = useBoard();
  const canvas = React.useRef<HTMLCanvasElement>(null);
  React.useImperativeHandle(ref, () => canvas.current!, []);
  const memory = React.useRef<Memory>({ discs: [], lit: null, on: "", off: "" });
  const calm = useReducedMotion();
  useCanvas(canvas, (frame) => {
    const m = memory.current, el = canvas.current!;
    if (frame.repaint) {
      const css = getComputedStyle(el);
      m.on = css.color;
      m.off = css.caretColor; // only a way to read a second colour
    }
    let touch: { x: number; y: number } | null = null;
    if (hand.current && !calm) {
      const box = el.getBoundingClientRect(), cell = box.width / columns;
      touch = { x: (hand.current.x - box.left) / cell - 0.5, y: (hand.current.y - box.top) / cell - 0.5 };
    }
    turnDiscs(m, lit, columns, touch, frame.dt, !!calm);
    drawDiscs(m, frame, columns);
  });
  return (
    <canvas
      ref={canvas} role="img" aria-label={label}
      className={cn("block w-full caret-(--disc)", className)} style={{ aspectRatio: `${columns} / ${lit.length / columns}`, ...style }}
      {...props}
    />
  );
}

function turnDiscs(m: Memory, lit: boolean[], columns: number, touch: { x: number; y: number } | null, dt: number, calm: boolean) {
  if (m.discs.length !== lit.length) m.discs = lit.map(() => ({ side: 0, wait: 0, brushed: 0 }));
  if (m.lit !== lit) {
    // The discs that change turn one after the other, from left to right and a little downwards.
    const turns = lit.flatMap((on, i) => (on !== (m.lit?.length === lit.length && m.lit[i]) ? [i] : []));
    const order = (i: number) => (i % columns) + Math.floor(i / columns) * 0.7;
    const first = Math.min(...turns.map(order));
    for (const i of turns) m.discs[i].wait = calm ? 0 : (order(i) - first) * 0.024;
    m.lit = lit;
  }
  m.discs.forEach((d, i) => {
    if (touch && Math.hypot((i % columns) - touch.x, Math.floor(i / columns) - touch.y) < 1.5) d.brushed = 0.5;
    d.brushed = Math.max(0, d.brushed - dt);
    if (d.wait > 0 && !d.brushed) { d.wait -= dt; return; }
    const goal = lit[i] !== d.brushed > 0 ? 1 : 0, step = calm ? 1 : dt / FLIP;
    d.side = goal ? Math.min(1, d.side + step) : Math.max(0, d.side - step);
  });
}

function drawDiscs(m: Memory, { g, width }: Frame, columns: number) {
  const cell = width / columns, r = cell * 0.42;
  m.discs.forEach((d, i) => {
    const x = ((i % columns) + 0.5) * cell, y = (Math.floor(i / columns) + 0.5) * cell;
    const turn = Math.cos(Math.PI * d.side * d.side * (3 - 2 * d.side)); // 1 is the dark face, -1 the lit one
    const thin = Math.max(0.1, Math.abs(turn));
    if (thin < 1) { // the hole behind a disc on its way
      g.globalAlpha = 0.5;
      g.fillStyle = m.off;
      g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      g.globalAlpha = 1;
    }
    g.beginPath(); g.ellipse(x, y, r, r * thin, -Math.PI / 4, 0, 7);
    g.fillStyle = turn > 0 ? m.off : m.on;
    g.fill();
    if (thin < 1) { // it turns out of the light
      g.globalAlpha = 0.28 * (1 - thin);
      g.fillStyle = "#000";
      g.fill();
      g.globalAlpha = 1;
    }
  });
}

const FlipDots = Object.assign(FlipDotsRoot, {
  Header: FlipDotsHeader,
  Title: FlipDotsTitle,
  Board: FlipDotsBoard,
  Number: FlipDotsNumber,
  Text: FlipDotsText,
  Progress: FlipDotsProgress,
});

export { FlipDots, FlipDotsHeader, FlipDotsTitle, FlipDotsBoard, FlipDotsNumber, FlipDotsText, FlipDotsProgress };

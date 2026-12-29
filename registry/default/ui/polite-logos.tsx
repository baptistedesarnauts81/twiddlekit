"use client";

import * as React from "react";
import { useAnimationFrame, useInView, useReducedMotion } from "motion/react";

import { cn } from "@/lib/utils";
import { withLabels, type ClassNames } from "@/registry/default/lib/twiddlekit";

type PoliteLogosLabels = {
  /** Whose logos they are, for screen readers. */
  name: string;
};
const LABELS: PoliteLogosLabels = { name: "Our customers" };

/** A logo as the field sees it: its place in the page's own layout, and how far it is pushed from there. */
type Body = { el: HTMLElement; x: number; y: number; row: number; px: number; py: number; vx: number; vy: number; lit: number; at: number };
type Row = { reach: number; slide: number; ahead: number };

type PoliteLogosContextValue = { logos: React.RefObject<Set<HTMLElement>>; setJoined: (all: HTMLElement[]) => void };
const PoliteLogosContext = React.createContext<PoliteLogosContextValue | null>(null);

const REACH = 92; // how far from the pointer the push is strongest, in pixels
const PUSH = 18; // and how far it pushes there
const LEAN = 20; // and how much a logo leans, in degrees
const DIM = 0.62; // how visible a logo is when nobody points at it
const FADE = 56; // how wide the soft edges are

/** How many there are, also when some come in a fragment. */
const countOf = (children: React.ReactNode): number => React.Children.toArray(children).reduce<number>((sum, child) =>
  sum + (React.isValidElement<React.PropsWithChildren>(child) && child.type === React.Fragment ? countOf(child.props.children) : 1), 0);

/** Columns that keep the rows even, for each number of columns that would fit. Eight logos are 4 and 4, never 6 and 2. */
const columnsFor = (count: number) => Object.fromEntries([2, 3, 4, 5, 6].map((most) => [`--fit-${most}`, Math.max(1, Math.ceil(count / Math.max(1, Math.ceil(count / most))))]));
const COLUMNS = "[--columns:var(--fit-2)] @lg:[--columns:var(--fit-3)] @2xl:[--columns:var(--fit-4)] @4xl:[--columns:var(--fit-5)] @6xl:[--columns:var(--fit-6)]";

type PoliteLogosProps = React.ComponentProps<"div"> & {
  /** How fast the logos drift to the left, in pixels a second. A negative number drifts to the right, and 0 lets them float in place. */
  drift?: number;
  /** How hard the pointer pushes. 0 switches it off. */
  strength?: number;
  labels?: Partial<PoliteLogosLabels>;
  classNames?: ClassNames<"list">;
};

/**
 * A wall of logos that drifts by. They make way for the pointer and lean away from it, all but the one you point at.
 * Any number fits, in as many rows as it takes.
 */
function PoliteLogosRoot({ drift = 14, strength = 1, labels, className, classNames, children, ...props }: PoliteLogosProps) {
  const list = React.useRef<HTMLUListElement>(null);
  const logos = React.useRef(new Set<HTMLElement>());
  const [joined, setJoined] = React.useState<HTMLElement[]>([]); // the same, once they are on the page
  const bodies = React.useRef<Body[]>([]);
  const rows = React.useRef<Row[]>([]);
  const hand = React.useRef({ x: 0, y: 0, tx: 0, ty: 0, inside: false, focus: null as HTMLElement | null, on: 0 });
  const pace = React.useRef({ speed: 0, time: 0 });
  const seen = useInView(list);
  const calm = useReducedMotion();

  // Their places come from the page's layout, so they are right before any script runs.
  React.useLayoutEffect(() => {
    const box = list.current!;
    const measure = () => {
      const before = new Map(bodies.current.map((b) => [b.el, b])), tops: number[] = [];
      const reach: number[] = [];
      bodies.current = [...logos.current].map((el, i) => {
        const item = el.parentElement!, top = item.offsetTop;
        if (!tops.includes(top)) tops.push(top);
        const row = tops.indexOf(top), old = before.get(el);
        reach[row] = Math.max(reach[row] ?? 0, el.offsetWidth / 2 + 16);
        return { px: 0, py: 0, vx: 0, vy: 0, lit: 0, at: i, ...old, el, x: item.offsetLeft + item.offsetWidth / 2, y: top + item.offsetHeight / 2, row };
      });
      rows.current = reach.map((r, i) => ({ slide: rows.current[i]?.slide ?? 0, ahead: 0, reach: r }));
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(box);
    for (const el of logos.current) watch.observe(el); // pictures get their size late
    return () => watch.disconnect();
  }, [children, joined]);

  useAnimationFrame((_, delta) => {
    if (!seen || !list.current) return;
    const dt = Math.min(0.034, delta / 1000), h = hand.current, p = pace.current, wide = list.current.clientWidth;
    if (h.focus && !logos.current.has(h.focus)) h.focus = null; // it was taken away
    const active = h.inside || !!h.focus;
    // Everything slows down to a stop while you point at it, so a logo can be read and clicked.
    p.speed += ((active || calm ? 0 : drift) - p.speed) * (1 - Math.exp(-2.4 * dt));
    p.time += dt;
    h.on += ((active ? 1 : 0) - h.on) * (1 - Math.exp(-6 * dt));
    const woken = calm ? 0 : 1 - Math.exp(-p.time / 2);

    const placed = bodies.current.map((b) => {
      const row = rows.current[b.row], loop = wide + 2 * row.reach, by = b.x - row.slide;
      const x = ((((by + row.reach) % loop) + loop) % loop) - row.reach; // out on one side, in again on the other
      return { b, x: x + 2 * Math.sin(p.time * 0.43 + b.at * 2.4) * woken, y: b.y + 3.5 * Math.sin(p.time * 0.61 + b.at * 1.7) * woken };
    });
    if (h.focus) {
      const own = placed.find(({ b }) => b.el === h.focus);
      if (own) {
        h.tx = own.x; h.ty = own.y;
        // Brings a logo that was out of sight back in.
        const row = rows.current[own.b.row], edge = Math.min(wide / 2, row.reach + FADE / 2), off = own.x < edge ? own.x - edge : own.x > wide - edge ? own.x - wide + edge : 0;
        row.ahead = off;
      }
    }
    const follow = h.on < 0.02 ? 1 : 1 - Math.exp(-16 * dt);
    h.x += (h.tx - h.x) * follow; h.y += (h.ty - h.y) * follow;
    rows.current.forEach((row, i) => {
      const go = row.ahead * (1 - Math.exp(-6 * dt));
      row.ahead -= go;
      row.slide += p.speed * (1 + 0.16 * ((i * 2) % 3)) * dt + go; // each row at a speed of its own
    });

    for (const { b, x, y } of placed) {
      const dx = x - h.x, dy = (y - h.y) * 1.15, far = Math.hypot(dx, dy) || 1, k = far / REACH;
      // Nothing right under the pointer, most a little further out, and nothing again far away.
      const force = calm ? 0 : h.on * strength * k * Math.exp((1 - k * k) / 2), to = { x: (dx / far) * force * PUSH, y: (dy / far) * force * PUSH };
      const steps = 2, s = dt / steps, w = 9;
      for (let n = 0; n < steps; n++) {
        b.vx += (w * w * (to.x - b.px) - 2 * w * b.vx) * s; b.vy += (w * w * (to.y - b.py) - 2 * w * b.vy) * s;
        b.px += b.vx * s; b.py += b.vy * s;
      }
      b.lit += (h.on * Math.exp(-((far / 74) ** 2)) - b.lit) * (1 - Math.exp(-10 * dt));
      const lean = LEAN / PUSH;
      b.el.style.transform = `translate(${(x - b.x + b.px).toFixed(2)}px, ${(y - b.y + b.py).toFixed(2)}px) perspective(420px) rotateX(${(-b.py * lean).toFixed(2)}deg) rotateY(${(b.px * lean).toFixed(2)}deg)`;
      b.el.style.opacity = (DIM + (1 - DIM) * Math.min(1, b.lit * 1.25)).toFixed(3);
    }
  });

  const point = (e: React.PointerEvent) => {
    const box = e.currentTarget.getBoundingClientRect(), h = hand.current, zoom = box.width / e.currentTarget.clientWidth || 1; // in case something around it is scaled
    h.tx = (e.clientX - box.left) / zoom; h.ty = (e.clientY - box.top) / zoom;
    if (!h.inside && h.on < 0.02) { h.x = h.tx; h.y = h.ty; }
    h.inside = true;
  };
  const leave = () => { hand.current.inside = false; };
  const context = React.useMemo(() => ({ logos, setJoined }), []);
  return (
    <PoliteLogosContext.Provider value={context}>
      <div data-slot="polite-logos" className={cn("@container w-full text-foreground", className)} {...props}>
      <ul
        ref={list} data-slot="polite-logos-list" aria-label={withLabels(LABELS, labels).name} style={columnsFor(joined.length || countOf(children)) as React.CSSProperties}
        className={cn(COLUMNS, "relative flex list-none flex-wrap justify-center gap-y-3 overflow-clip py-6 touch-pan-y mask-[linear-gradient(to_right,transparent,#000_min(56px,8%),#000_calc(100%-min(56px,8%)),transparent)]", classNames?.list)}
        onPointerMove={point} onPointerDown={point} onPointerLeave={leave} onPointerCancel={leave}
        onPointerUp={(e) => { if (e.pointerType !== "mouse") leave(); }}
        onFocus={(e) => { if (e.target.matches(":focus-visible")) hand.current.focus = e.target.closest<HTMLElement>("[data-slot=polite-logos-logo]"); }}
        onBlur={() => { hand.current.focus = null; }}
      >
        {children}
      </ul>
      </div>
    </PoliteLogosContext.Provider>
  );
}

/** One logo: a picture, an SVG or a word, with a link around it if you like. Its colour is the text colour, and its size follows the text size. */
function PoliteLogosLogo({ ref, className, classNames, style, ...props }: React.ComponentProps<"div"> & { classNames?: ClassNames<"item"> }) {
  const context = React.useContext(PoliteLogosContext);
  if (!context) throw new Error("PoliteLogos.Logo must be placed inside <PoliteLogos>.");
  const { logos, setJoined } = context;
  const own = React.useRef<HTMLDivElement>(null);
  React.useImperativeHandle(ref, () => own.current!);
  React.useLayoutEffect(() => {
    const el = own.current!, all = logos.current;
    all.add(el); setJoined([...all]);
    return () => { all.delete(el); setJoined([...all]); };
  }, [logos, setJoined]);
  return (
    <li data-slot="polite-logos-logo-item" className={cn("flex min-w-0 shrink-0 basis-[calc(100%/var(--columns))] justify-center px-1.5", classNames?.item)}>
      <div ref={own} data-slot="polite-logos-logo" className={cn("flex h-14 max-w-full items-center gap-[0.5em] text-base whitespace-nowrap *:min-w-0 @xs:text-lg @2xl:text-xl [&_img]:h-[1.6em] [&_img]:w-auto [&_img]:max-w-full [&_img]:object-contain [&_svg]:shrink-0", className)} style={{ opacity: DIM, ...style }} {...props} />
    </li>
  );
}

const PoliteLogos = Object.assign(PoliteLogosRoot, { Logo: PoliteLogosLogo });

export { PoliteLogos, PoliteLogosLogo, type PoliteLogosLabels };

"use client";

import * as React from "react";
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";

export type KitOption = { id: string; name: string; short: string };

/** A spring that never overshoots. A higher speed means a tighter hold. */
const hold = (speed: number) => ({ type: "spring" as const, stiffness: speed * speed, damping: 2 * speed, restDelta: 0.05, restSpeed: 1 });
const FRONT = 24, BACK = 13; // the edges in front set off first, so the highlight stretches on its way

const chip = "flex h-10 grow items-center justify-center whitespace-nowrap rounded-full px-2.5 text-sm font-medium sm:grow-0 sm:px-3.5";
const row = "flex flex-wrap p-1";
/** Ends the first row in the middle of the list, so that a small screen gets two even rows. */
const Break = () => <span aria-hidden className="basis-full sm:hidden" />;
const Label = ({ option }: { option: KitOption }) => <><span className="sm:hidden">{option.short}</span><span className="max-sm:hidden">{option.name}</span></>;

/** Picks a kit. On a small screen it takes more rows, and the highlight flows from one to the other. */
export function KitFilter({ options, value, onPick, onAim }: { options: KitOption[]; value: string; onPick: (id: string, chip: HTMLElement) => void; /** Someone is about to pick this one. */ onAim: (id: string) => void }) {
  const calm = useReducedMotion();
  const half = Math.ceil(options.length / 2);
  const tray = React.useRef<HTMLDivElement>(null);
  const open = React.useRef(value);
  const [placed, setPlaced] = React.useState(false);
  const left = useMotionValue(0), right = useMotionValue(0), top = useMotionValue(0), bottom = useMotionValue(0);
  // How far each edge of the highlight is from the same edge of the tray.
  const shape = useTransform(() => `inset(${top.get()}px ${right.get()}px ${bottom.get()}px ${left.get()}px round 20px)`);

  const flow = React.useCallback((now: boolean) => {
    const box = tray.current!, to = box.querySelector<HTMLElement>(`[data-kit="${open.current}"]`);
    if (!to) return;
    const next = { left: to.offsetLeft, right: box.offsetWidth - to.offsetLeft - to.offsetWidth, top: to.offsetTop, bottom: box.offsetHeight - to.offsetTop - to.offsetHeight };
    for (const [edge, end] of [[left, next.left], [right, next.right], [top, next.top], [bottom, next.bottom]] as const) {
      if (now) edge.jump(end); else animate(edge, end, hold(end < edge.get() ? FRONT : BACK));
    }
  }, [left, right, top, bottom]);

  React.useLayoutEffect(() => {
    const watch = new ResizeObserver(() => { flow(true); setPlaced(true); });
    watch.observe(tray.current!);
    return () => watch.disconnect();
  }, [flow]);
  React.useEffect(() => {
    if (open.current === value) return;
    open.current = value;
    flow(!!calm);
  }, [value, calm, flow]);

  return (
    <div ref={tray} role="group" aria-label="Kit" className="relative select-none rounded-3xl bg-muted sm:w-fit">
      <div className={row}>
        {options.map((option, i) => (<React.Fragment key={option.id}>
          {i === half && <Break />}
          <button
            type="button" data-kit={option.id} aria-pressed={option.id === value}
            onPointerEnter={() => onAim(option.id)} onPointerDown={() => onAim(option.id)} onFocus={() => onAim(option.id)} onClick={(e) => onPick(option.id, e.currentTarget)}
            className={`${chip} cursor-pointer text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60 ${placed ? "" : "aria-pressed:bg-primary aria-pressed:text-primary-foreground"}`}
          ><Label option={option} /></button>
        </React.Fragment>))}
      </div>
      {/* The same row in the other colours. Only the part under the highlight shows. */}
      {placed && (
        <motion.div aria-hidden className={`${row} pointer-events-none absolute inset-0 bg-primary text-primary-foreground`} style={{ clipPath: shape }}>
          {options.map((option, i) => <React.Fragment key={option.id}>{i === half && <Break />}<span className={chip}><Label option={option} /></span></React.Fragment>)}
        </motion.div>
      )}
    </div>
  );
}

"use client";

import * as React from "react";
import { animate, AnimatePresence, motion, useMotionValue, useReducedMotion, useTransform, type MotionValue } from "motion/react";

import { cn } from "@/lib/utils";
import { withLabels, write, type ClassNames, type Label } from "@/registry/default/lib/twiddlekit";

type SetupStep = {
  id: string;
  title: string;
  /** A few words shown next to the title while the step waits its turn, such as "2 min". */
  note?: React.ReactNode;
};

/** The texts the checklist writes. `count` is the total as a plain number, for plurals. */
type SetupChecklistLabels = {
  count: Label<{ done: string; total: string; count: number }>;
  /** Read out by screen readers when a step is finished. */
  status: Label<{ done: string; total: string; count: number }>;
  /** A place in the progress row, for screen readers: with a finished step in it, which opens again, and without. */
  reopen: Label<{ step: string }>;
  waiting: Label<{ step: string }>;
};
const LABELS: SetupChecklistLabels = {
  count: "{done} of {total}", status: "{done} of {total} done", reopen: "{step}, done. Open again", waiting: "{step}, not done",
};

type Box = { left: number; top: number; width: number; height: number };
/** A copy of a step's card, on its way to the progress row or back from it. */
type Sheet = {
  key: number; id: string; back: boolean; paper: HTMLElement; from: Box; to: Box;
  /** The card that was in front when this one came back. It clears away underneath. */
  under?: { paper: HTMLElement; box: Box };
};

type SetupChecklistContextValue = {
  steps: SetupStep[];
  done: string[];
  /** The step on the front card. Null when everything is done. */
  current: string | null;
  sheets: Sheet[];
  complete: (id: string) => void;
  reopen: (id: string) => void;
  show: (id: string) => void;
  card: React.RefObject<HTMLDivElement | null>;
  slots: React.RefObject<Map<string, HTMLElement>>;
  words: SetupChecklistLabels;
};
const SetupChecklistContext = React.createContext<SetupChecklistContextValue | null>(null);

function useSetupChecklist() {
  const context = React.useContext(SetupChecklistContext);
  if (!context) throw new Error("SetupChecklist parts must be placed inside <SetupChecklist>.");
  return context;
}

const EASE = [0.45, 0, 0.15, 1] as [number, number, number, number];
const SMOOTH = { duration: 0.5, ease: EASE };
const FOLD = 1.25; // seconds, from flat card to filed
/** Smooth, or at once for people who prefer less motion. */
function useSmooth(duration: number) {
  return useReducedMotion() ? { duration: 0 } : { ...SMOOTH, duration };
}

type SetupChecklistProps = React.ComponentProps<"div"> & {
  steps: SetupStep[];
  /** Ids of the finished steps. Set it together with `onDoneChange` to control it yourself. */
  done?: string[];
  defaultDone?: string[];
  onDoneChange?: (done: string[]) => void;
  labels?: Partial<SetupChecklistLabels>;
};

let sheetKeys = 0;

/**
 * A setup checklist where a finished step folds up like a sheet of paper and is filed in the progress row.
 * The back of the paper and the tick on it are two CSS variables: `className="[--setup:var(--primary)] [--setup-foreground:var(--primary-foreground)]"`.
 */
function SetupChecklistRoot({ ref, steps, done: controlled, defaultDone, onDoneChange, labels, className, children, ...props }: SetupChecklistProps) {
  const [own, setOwn] = React.useState(defaultDone ?? []);
  const [picked, setPicked] = React.useState<string | null>(null);
  const [sheets, setSheets] = React.useState<Sheet[]>([]);
  const calm = useReducedMotion();
  const root = React.useRef<HTMLDivElement>(null);
  React.useImperativeHandle(ref, () => root.current!, []);
  const card = React.useRef<HTMLDivElement>(null);
  const slots = React.useRef(new Map<string, HTMLElement>());

  const done = controlled ?? own;
  const waiting = steps.filter((step) => !done.includes(step.id));
  const current = (waiting.find((step) => step.id === picked) ?? waiting[0])?.id ?? null;

  const hadFocus = React.useRef(false);
  /** What the last render showed, to see which step was just finished or reopened, whoever changed it. */
  const before = React.useRef<{ done: string[]; current: string | null; paper: HTMLElement | null; box: Box | null }>({ done, current, paper: null, box: null });

  const boxOf = (element: HTMLElement): Box => {
    const el = root.current!, a = element.getBoundingClientRect(), b = el.getBoundingClientRect();
    // It may be in something that is made smaller.
    const across = b.width / el.offsetWidth || 1, down = b.height / el.offsetHeight || 1;
    return { left: (a.left - b.left) / across - el.clientLeft, top: (a.top - b.top) / down - el.clientTop, width: a.width / across, height: a.height / down };
  };
  const copyCard = () => {
    const paper = card.current!.cloneNode(true) as HTMLElement;
    const step = paper.querySelector<HTMLElement>("[data-slot=setup-checklist-step]")?.parentElement;
    if (step) step.style.opacity = step.style.transform = ""; // it may still be on its way in
    paper.querySelectorAll("[id]").forEach((element) => element.removeAttribute("id"));
    // cloneNode leaves out what was typed.
    const typed = card.current!.querySelectorAll<HTMLInputElement>("input, textarea, select");
    paper.querySelectorAll<HTMLInputElement>("input, textarea, select").forEach((field, i) => { field.value = typed[i].type === "file" ? "" : typed[i].value; field.removeAttribute("name"); });
    return paper;
  };

  const change = (next: string[]) => { setOwn(next); onDoneChange?.(next); };
  const complete = (id: string) => {
    if (done.includes(id)) return;
    setPicked(null);
    change([...done, id]);
  };
  const reopen = (id: string) => { setPicked(id); change(done.filter((other) => other !== id)); };

  const list = done.join("\n");
  const look = () => {
    if (!card.current || !root.current) return;
    hadFocus.current = card.current.contains(document.activeElement);
    if (!calm) Object.assign(before.current, { paper: copyCard(), box: boxOf(card.current) });
  };
  React.useLayoutEffect(() => {
    const was = before.current;
    const finished = done.find((id) => !was.done.includes(id)), opened = was.done.find((id) => !done.includes(id));
    before.current = { done, current, paper: null, box: null };
    if (calm) return;
    const slot = slots.current.get(finished ?? opened ?? "");
    if (!slot) return;
    if (finished && finished === was.current && was.paper && was.box) {
      const sheet = { key: sheetKeys++, id: finished, back: false, paper: was.paper, from: was.box, to: boxOf(slot) };
      setSheets((all) => [...all, sheet]);
    } else if (opened && opened === current && card.current) {
      const sheet = { key: sheetKeys++, id: opened, back: true, paper: copyCard(), from: boxOf(card.current), to: boxOf(slot), under: was.paper && was.box ? { paper: was.paper, box: was.box } : undefined };
      setSheets((all) => [...all.filter((other) => other.id !== opened), sheet]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a change to the finished steps moves paper
  }, [list]);

  // The button that was pressed leaves with its card, so hand the focus to the next one.
  React.useEffect(() => {
    if (hadFocus.current) card.current?.focus({ preventScroll: true });
    hadFocus.current = false;
  }, [current]);

  const words = withLabels(LABELS, labels);
  const context: SetupChecklistContextValue = {
    steps, done, current, sheets, card, slots, complete, reopen, show: setPicked, words,
  };
  return (
    <SetupChecklistContext.Provider value={context}>
      <div
        ref={root} data-slot="setup-checklist"
        className={cn("relative w-full max-w-[380px] rounded-3xl border bg-card p-4 text-card-foreground [--setup-foreground:white] [--setup:var(--sale)]", className)}
        {...props}
      >
        <LastLook of={list} take={look} />
        {children}
        <span className="sr-only" role="status">{write(words.status, countOf(done, steps))}</span>
        {sheets.map((sheet) => <FoldingSheet key={sheet.key} sheet={sheet} onEnd={() => setSheets((all) => all.filter((other) => other !== sheet))} />)}
      </div>
    </SetupChecklistContext.Provider>
  );
}

/** Calls `take` just before the page changes, while the finished step is still on the card. Only a class can do this in React. */
class LastLook extends React.Component<{ of: string; take: () => void }> {
  getSnapshotBeforeUpdate(last: { of: string }) {
    if (last.of !== this.props.of) this.props.take();
    return null;
  }
  componentDidUpdate() {}
  render() { return null; }
}

/** A row for the title and the count. */
function SetupChecklistHeader({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="setup-checklist-header" className={cn("flex items-baseline justify-between px-1 pt-1", className)} {...props} />;
}

function SetupChecklistTitle({ className, ...props }: React.ComponentProps<"h2">) {
  return <h2 data-slot="setup-checklist-title" className={cn("text-[19px] font-semibold tracking-tight", className)} {...props} />;
}

const countOf = (done: string[], steps: SetupStep[]) => ({ done: `${done.length}`, total: `${steps.length}`, count: steps.length });

/** How many steps are done, such as "2 of 5". */
function SetupChecklistCount({ className, ...props }: Omit<React.ComponentProps<"span">, "children">) {
  const { steps, done, words } = useSetupChecklist();
  return <span data-slot="setup-checklist-count" className={cn("text-[15px] tabular-nums text-muted-foreground", className)} {...props}>{write(words.count, countOf(done, steps))}</span>;
}

/* ---------- progress ---------- */

const Tick = ({ className, ...props }: React.ComponentProps<"svg">) => (
  <svg viewBox="0 0 16 16" className={cn("size-4 text-(--setup-foreground)", className)} aria-hidden {...props}>
    <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** One place for each step. Folded steps are filed here; press one to unfold it again. When all are in, they close up into one bar. */
function SetupChecklistProgress({ className, classNames, ...props }: Omit<React.ComponentProps<"div">, "children"> & { classNames?: ClassNames<"step" | "tick" | "all"> }) {
  const { steps, done, sheets, slots, reopen, words } = useSetupChecklist();
  // A step counts as filed when its paper has arrived.
  const smooth = useSmooth(0.7);
  const filed = (id: string) => done.includes(id) && !sheets.some((sheet) => sheet.id === id);
  const all = steps.every((step) => filed(step.id));
  return (
    <div data-slot="setup-checklist-progress" className={cn("relative mt-4 flex h-8", className)} {...props}>
      {steps.map(({ id, title }, i) => {
        const first = i === 0, last = i === steps.length - 1, full = filed(id);
        return (
          <motion.div
            key={id} className="min-w-0 flex-1" initial={false} transition={smooth}
            animate={{ paddingLeft: all || first ? 0 : 3, paddingRight: all || last ? 0 : 3 }}
          >
            <motion.button
              ref={(element) => { if (element) slots.current.set(id, element); else slots.current.delete(id); }}
              type="button" data-slot="setup-checklist-progress-step" data-done={full} disabled={!full} onClick={() => reopen(id)}
              aria-label={write(full ? words.reopen : words.waiting, { step: title })} title={full ? title : undefined}
              initial={false} transition={smooth}
              animate={{
                borderTopLeftRadius: all && !first ? 0 : 9, borderBottomLeftRadius: all && !first ? 0 : 9,
                borderTopRightRadius: all && !last ? 0 : 9, borderBottomRightRadius: all && !last ? 0 : 9,
              }}
              className={cn(
                "grid size-full place-items-center outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                full ? "cursor-pointer bg-(--setup)" : "bg-muted", classNames?.step,
              )}
            >
              {full && <Tick data-slot="setup-checklist-progress-tick" className={cn("transition-opacity duration-500", classNames?.tick, all && "opacity-0")} />}
            </motion.button>
          </motion.div>
        );
      })}
      <span className={cn("pointer-events-none absolute inset-0 grid place-items-center opacity-0 transition-opacity duration-500", all && "opacity-100 delay-300")}><Tick data-slot="setup-checklist-progress-all" className={cn("size-5", classNames?.all)} /></span>
    </div>
  );
}

/* ---------- the front card ---------- */

const StepContext = React.createContext<string | null>(null);

/** The card for the step to do now. Put every `Step` inside, and `Done` for when there are none left. */
function SetupChecklistCard({ ref, className, classNames, children, ...props }: React.ComponentProps<"div"> & { classNames?: ClassNames<"frame"> }) {
  const { card, current, sheets } = useSetupChecklist();
  React.useImperativeHandle(ref, () => card.current!, [card]);
  const inside = React.useRef<HTMLDivElement>(null);
  const [height, setHeight] = React.useState<number | "auto">("auto");
  const [ready, setReady] = React.useState(false);
  React.useLayoutEffect(() => {
    const measure = () => setHeight(inside.current!.offsetHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(inside.current!);
    // Resizing with the page follows at once; only later changes glide.
    const timer = setTimeout(() => setReady(true), 100);
    return () => { observer.disconnect(); clearTimeout(timer); };
  }, []);
  const smooth = useSmooth(0.6);
  const unfolding = sheets.some((sheet) => sheet.back && sheet.id === current);
  return (
    <motion.div data-slot="setup-checklist-card-frame" className={cn("relative mt-3", classNames?.frame)} initial={false} animate={{ height }} transition={ready ? smooth : { duration: 0 }}>
      <div ref={inside}>
        <div
          ref={card} data-slot="setup-checklist-card" tabIndex={-1}
          className={cn("rounded-2xl border bg-card p-4 outline-none", unfolding && "invisible", className)}
          {...props}
        >
          {children}
        </div>
      </div>
    </motion.div>
  );
}

/** What there is to do in one step. The title comes from `steps`. */
function SetupChecklistStep({ id, className, classNames, children, ...props }: Omit<React.ComponentProps<"div">, "id"> & {
  /** The id from `steps`. */
  id: string;
  classNames?: ClassNames<"title">;
}) {
  const { steps, current } = useSetupChecklist();
  const calm = useReducedMotion();
  const element = React.useRef<HTMLDivElement>(null);
  // Its button can land where the last one was, so the second half of a double click must not press it.
  React.useEffect(() => {
    if (current !== id || !element.current) return;
    const { style } = element.current;
    style.pointerEvents = "none";
    const timer = setTimeout(() => { style.pointerEvents = ""; }, 450);
    return () => { clearTimeout(timer); style.pointerEvents = ""; };
  }, [current, id]);
  if (current !== id) return null;
  return (
    <StepContext.Provider value={id}>
      <motion.div ref={element} initial={calm ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ ...SMOOTH, delay: 0.1 }}>
        <div data-slot="setup-checklist-step" className={cn("text-[15px] leading-normal text-muted-foreground", className)} {...props}>
          <h3 data-slot="setup-checklist-step-title" className={cn("mb-1 text-[17px] font-semibold text-card-foreground", classNames?.title)}>{steps.find((step) => step.id === id)?.title}</h3>
          {children}
        </div>
      </motion.div>
    </StepContext.Provider>
  );
}

/** Finishes the step it is in. To wait for something first, such as a request, call `event.preventDefault()` and change `done` yourself when it is ready. */
function SetupChecklistComplete({ className, onClick, ...props }: React.ComponentProps<"button">) {
  const { complete } = useSetupChecklist();
  const id = React.useContext(StepContext);
  return (
    <button
      type="button" data-slot="setup-checklist-complete"
      onClick={(e) => { onClick?.(e); if (!e.defaultPrevented && id) complete(id); }}
      className={cn("mt-4 flex h-11 cursor-pointer items-center justify-center rounded-xl bg-primary px-5 text-[15px] font-medium text-primary-foreground outline-none transition-opacity hover:opacity-90 focus-visible:ring-[3px] focus-visible:ring-ring/50", className)}
      {...props}
    />
  );
}

/** Shown on the card when every step is done. */
function SetupChecklistDone({ className, ...props }: React.ComponentProps<"div">) {
  const { current } = useSetupChecklist();
  const calm = useReducedMotion();
  if (current !== null) return null;
  return (
    <motion.div initial={calm ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ ...SMOOTH, delay: 0.1 }}>
      <div data-slot="setup-checklist-done" className={cn("text-[15px] leading-normal text-muted-foreground", className)} {...props} />
    </motion.div>
  );
}

/** The steps that wait their turn. Press one to do it first. */
function SetupChecklistNext({ className, classNames, ...props }: Omit<React.ComponentProps<"ul">, "children"> & { classNames?: ClassNames<"button" | "title" | "note"> }) {
  const { steps, done, current, show } = useSetupChecklist();
  const smooth = useSmooth(0.6);
  return (
    <ul data-slot="setup-checklist-next" className={cn("mt-1", className)} {...props}>
      <AnimatePresence initial={false}>
        {steps.filter(({ id }) => id !== current && !done.includes(id)).map(({ id, title, note }) => (
          <motion.li
            key={id} className="overflow-hidden" transition={smooth}
            initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
          >
            <button
              type="button" data-slot="setup-checklist-next-button" onClick={() => show(id)}
              className={cn("flex h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-4 text-left text-[15px] outline-none transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/50", classNames?.button)}
            >
              <span data-slot="setup-checklist-next-title" className={cn("truncate", classNames?.title)}>{title}</span>
              {note && <span data-slot="setup-checklist-next-note" className={cn("shrink-0 text-muted-foreground", classNames?.note)}>{note}</span>}
            </button>
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}

/* ---------- the paper ---------- */

const part = (t: number, from: number, to: number) => {
  const p = Math.max(0, Math.min(1, (t - from) / (to - from)));
  return p * p * (3 - 2 * p);
};

/**
 * Folds bottom to top, then right to left, and shrinks into its place in the progress row.
 * The outer box is the quarter that is left at the end; everything else hangs off it in percentages.
 */
function FoldingSheet({ sheet, onEnd }: { sheet: Sheet; onEnd: () => void }) {
  const { from, to, back, paper, under } = sheet;
  const t = useMotionValue(back ? 1 : 0);
  const end = React.useRef(onEnd);
  React.useEffect(() => { end.current = onEnd; });
  React.useEffect(() => {
    const run = animate(t, back ? 0 : 1, { duration: FOLD, ease: [0.35, 0, 0.3, 1], onComplete: () => end.current() });
    return () => run.stop();
  }, [t, back]);

  const go = (a: number, b: number) => (v: number) => a + (b - a) * part(v, 0.56, 1);
  const left = useTransform(t, go(from.left, to.left)), top = useTransform(t, go(from.top, to.top));
  const width = useTransform(t, go(from.width / 2, to.width)), height = useTransform(t, go(from.height / 2, to.height));
  // The creases are square until the paper is small.
  const corner = useTransform(t, go(16, 9)), crease = useTransform(t, go(0, 9));
  const quarter = { borderTopLeftRadius: corner, borderTopRightRadius: crease, borderBottomLeftRadius: crease, borderBottomRightRadius: crease };
  const flap = { borderTopRightRadius: corner, borderTopLeftRadius: crease, borderBottomLeftRadius: crease, borderBottomRightRadius: crease };
  const clearing = useTransform(t, [1, 0.72], [1, 0]);
  const up = useTransform(t, (v) => `perspective(1100px) rotateX(${180 * part(v, 0, 0.44)}deg)`);
  const over = useTransform(t, (v) => `perspective(1100px) rotateY(${-180 * part(v, 0.4, 0.74)}deg)`);
  const flat = useTransform(t, (v): string => (v < 0.44 ? "visible" : "hidden"));
  const folded = useTransform(t, (v): string => (v < 0.44 ? "hidden" : "visible"));
  const shadeUp = useTransform(t, (v) => 0.22 * Math.sin(Math.PI * part(v, 0, 0.44)));
  const shadeOver = useTransform(t, (v) => 0.22 * Math.sin(Math.PI * part(v, 0.4, 0.74)));
  const tick = useTransform(t, [0.7, 0.95], [0, 1]);

  return (
    <>
    {under && (
      <motion.div aria-hidden inert className="pointer-events-none absolute" style={{ ...under.box, opacity: clearing }}><Copy paper={under.paper} box={under.box} /></motion.div>
    )}
    <motion.div aria-hidden inert className="pointer-events-none absolute z-10" style={{ left, top, width, height }}>
      <motion.div className="absolute left-0 top-0 h-full w-[200%]" style={{ visibility: flat }}><Copy paper={paper} box={from} /></motion.div>
      <motion.div className="absolute left-0 top-full h-full w-[200%] origin-top transform-3d" style={{ visibility: flat, transform: up }}>
        <div className="absolute inset-0 backface-hidden"><Copy paper={paper} box={from} lower /><Shade amount={shadeUp} className="rounded-b-2xl" /></div>
        <div className="absolute inset-0 overflow-hidden rounded-t-2xl bg-(--setup) backface-hidden transform-[rotateX(180deg)]"><Shade amount={shadeUp} /></div>
      </motion.div>
      <motion.div className="absolute inset-0 bg-(--setup)" style={{ visibility: folded, ...quarter }} />
      <motion.div className="absolute left-full top-0 size-full origin-left" style={{ visibility: folded, transform: over }}>
        <motion.div className="absolute inset-0 overflow-hidden bg-(--setup)" style={flap}><Shade amount={shadeOver} /></motion.div>
      </motion.div>
      <motion.span className="absolute inset-0 grid place-items-center" style={{ opacity: tick }}><Tick /></motion.span>
    </motion.div>
    </>
  );
}

function Shade({ amount, className }: { amount: MotionValue<number>; className?: string }) {
  return <motion.span className={cn("absolute inset-0 bg-black", className)} style={{ opacity: amount }} />;
}

/** The upper or lower half of a copied card. */
function Copy({ paper, box, lower }: { paper: HTMLElement; box: Box; lower?: boolean }) {
  const put = React.useCallback((element: HTMLDivElement | null) => { element?.replaceChildren(paper.cloneNode(true)); }, [paper]);
  return (
    <div className="absolute inset-0 overflow-hidden">
      <div ref={put} className="absolute left-0 *:h-full" style={{ top: lower ? -box.height / 2 : 0, width: box.width, height: box.height }} />
    </div>
  );
}

const SetupChecklist = Object.assign(SetupChecklistRoot, {
  Header: SetupChecklistHeader,
  Title: SetupChecklistTitle,
  Count: SetupChecklistCount,
  Progress: SetupChecklistProgress,
  Card: SetupChecklistCard,
  Step: SetupChecklistStep,
  Complete: SetupChecklistComplete,
  Done: SetupChecklistDone,
  Next: SetupChecklistNext,
});

export {
  SetupChecklist, SetupChecklistHeader, SetupChecklistTitle, SetupChecklistCount, SetupChecklistProgress, SetupChecklistCard,
  SetupChecklistStep, SetupChecklistComplete, SetupChecklistDone, SetupChecklistNext,
  type SetupChecklistLabels, type SetupStep,
};

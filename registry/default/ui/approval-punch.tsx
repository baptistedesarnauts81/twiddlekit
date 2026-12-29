"use client";

import * as React from "react";
import { animate, AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring, useTransform, type MotionValue } from "motion/react";

import { cn } from "@/lib/utils";
import { withLabels, write, type ClassNames, type Label } from "@/registry/default/lib/twiddlekit";

/** The `value` of the choice that was punched, `false` when it was refused, and `null` while it waits. */
type ApprovalAnswer = string | false | null;

type ApprovalPunchLabels = {
  /** Under the slip while it waits. Pushing the slip back does the same. */
  refuse: string;
  /** Afterwards, for a choice without its own `result`. `choice` is the text of the choice. */
  allowed: Label<{ choice: string }>;
  refused: string;
};
const LABELS: ApprovalPunchLabels = { refuse: "Don’t allow", allowed: "Allowed", refused: "Not allowed" };

type ApprovalPunchContextValue = {
  answer: ApprovalAnswer;
  give: (answer: ApprovalAnswer) => void;
  /** The discs you can punch, and what the result says, by the value of their choice. */
  discsRef: React.RefObject<Map<string, { disc: HTMLElement; result?: string }>>;
  /** From 0 to 1 while the slot closes, once the slip is gone. */
  shut: MotionValue<number>;
  /** True when the slip was there before the page could move, such as in the server's HTML. */
  early: boolean;
  words: ApprovalPunchLabels;
};
const ApprovalPunchContext = React.createContext<ApprovalPunchContextValue | null>(null);

function useApprovalPunch() {
  const context = React.useContext(ApprovalPunchContext);
  if (!context) throw new Error("ApprovalPunch parts must be placed inside <ApprovalPunch>.");
  return context;
}

const EASE = [0.45, 0, 0.15, 1] as [number, number, number, number];
const FALL = 0.4; // seconds
const never = () => () => {};

type ApprovalPunchProps = React.ComponentProps<"div"> & {
  /** Set it together with `onAnswer` to control it yourself. */
  answer?: ApprovalAnswer;
  defaultAnswer?: ApprovalAnswer;
  onAnswer?: (answer: string | false) => void;
  labels?: Partial<ApprovalPunchLabels>;
};

/**
 * An AI asks before it does something: it pushes a slip out of a slot. Punch the choice you mean, or push the slip back.
 * Its colour is two CSS variables: `className="[--punch:var(--sale)] [--punch-ink:white]"`.
 */
function ApprovalPunchRoot({ answer, defaultAnswer = null, onAnswer, labels, className, ...props }: ApprovalPunchProps) {
  const [own, setOwn] = React.useState(defaultAnswer);
  const live = React.useSyncExternalStore(never, () => true, () => false), [early] = React.useState(!live);
  const discsRef = React.useRef(new Map<string, { disc: HTMLElement; result?: string }>());
  const shown = answer === undefined ? own : answer, shut = useMotionValue(shown === null ? 0 : 1);
  const context = React.useMemo(() => ({
    answer: shown, early, discsRef, shut, words: withLabels(LABELS, labels),
    give: (next: ApprovalAnswer) => { if (shown !== null || next === null) return; setOwn(next); onAnswer?.(next); },
  }), [shown, early, shut, labels, onAnswer]);
  return (
    <ApprovalPunchContext.Provider value={context}>
      <div data-slot="approval-punch" data-answer={shown === null ? "waiting" : shown === false ? "refused" : "allowed"} className={cn("w-full min-w-0 max-w-[400px] text-card-foreground [--paper:var(--card)] [--punch-ink:white] [--punch:var(--visitor)] dark:[--paper:color-mix(in_oklab,var(--card),var(--foreground)_6%)]", className)} {...props} />
    </ApprovalPunchContext.Provider>
  );
}

type SlipProps = React.ComponentProps<"div"> & { classNames?: ClassNames<"slot" | "content"> };

/** The slip and the slot it comes out of. Put in it what the AI wants to do, and the choices. */
function ApprovalPunchSlip({ className, classNames, children, ref, style, onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onLostPointerCapture, ...props }: SlipProps) {
  const { answer, give, early, shut } = useApprovalPunch();
  const calm = useReducedMotion();
  const waiting = answer === null;
  const paper = React.useRef<HTMLDivElement>(null);
  React.useImperativeHandle(ref, () => paper.current!, []);
  // How far the slip is out: 1 is all of it, 0 is nothing.
  const out = useMotionValue(waiting && (early || calm) ? 1 : 0);
  const tall = () => paper.current?.offsetHeight ?? 0;
  const y = useTransform(out, (o) => (o === 1 ? 0 : (o - 1) * tall())), height = useTransform(out, (o) => (o >= 1 ? "auto" : o <= 0 ? 0 : o * tall()));
  const tilt = useSpring(0, { stiffness: 190, damping: 28 });
  const slot = useTransform(shut, (s) => ({ height: 6 * (1 - s), opacity: 1 - s }));
  const slotHeight = useTransform(() => slot.get().height), slotOpacity = useTransform(() => slot.get().opacity);
  const [gone, setGone] = React.useState(!waiting);
  const hand = React.useRef<{ y: number; x: number; zoom: number; from: number; tall: number; at: number; when: number; speed: number; moved: boolean; mouse: boolean } | null>(null);
  if (waiting && gone) setGone(false);

  React.useEffect(() => {
    const time = (seconds: number) => (calm ? 0 : seconds);
    if (answer === null) {
      const open = animate(shut, 0, { duration: time(0.2), ease: EASE });
      const push = animate(out, 1, { duration: time(0.75 * (1 - Math.min(1, out.get()))), ease: EASE });
      return () => { open.stop(); push.stop(); };
    }
    hand.current = null; // the answer can come from somewhere else while someone holds the slip
    tilt.set(0);
    if (shut.get() === 1) return;
    // The disc falls first, and then the slip is taken back in.
    const pull = animate(out, 0, { duration: time(answer === false ? 0.2 + 0.3 * Math.min(1, out.get()) : 0.6), delay: time(answer === false ? 0 : FALL + 0.16), ease: answer === false ? "easeOut" : EASE, onComplete: () => { setGone(true); animate(shut, 1, { duration: time(0.28), ease: EASE }); } });
    return () => pull.stop();
  }, [answer, calm, out, shut, tilt]);

  /** `letGo` is false when the browser took the pointer away, which says nothing about the answer. */
  const release = (letGo: boolean) => {
    const h = hand.current;
    if (!h) return;
    hand.current = null;
    tilt.set(0);
    const pushed = h.from - out.get();
    // A quick flick is enough with a mouse. With a finger it is more likely that someone wants to scroll.
    if (letGo && h.moved && (pushed > 0.4 || (h.mouse && h.speed < -0.55 && pushed > 0.06))) give(false);
    // It comes out again, unless the answer pulls it in.
    animate(out, 1, { duration: calm ? 0 : 0.35, ease: "easeOut" });
  };
  return (
    <div className="relative">
      <motion.span aria-hidden data-slot="approval-punch-slot" style={{ height: slotHeight, opacity: slotOpacity }} className={cn("relative z-10 block w-full rounded-full bg-[color-mix(in_oklab,var(--card),var(--foreground)_26%)] inset-shadow-[0_1.5px_2px_rgb(0_0_0/0.35)]", classNames?.slot)} />
      {/* Cut off at the slot, and nowhere else. */}
      <motion.div className="-mt-[3px] px-2.5" style={{ height, clipPath: "inset(0 -40px -80px -40px)" }}>
        <motion.div
          ref={paper} data-slot="approval-punch-slip" inert={!waiting} style={{ ...(style as object), y, rotate: tilt, visibility: gone ? "hidden" : "visible" }}
          className={cn("relative origin-top cursor-grab touch-pan-x select-none rounded-b-2xl border border-t-0 bg-(--paper) shadow-[0_8px_20px_-12px_rgb(0_0_0/0.25)] before:absolute before:-inset-x-px before:bottom-full before:h-10 before:border-x before:bg-(--paper) active:cursor-grabbing", className)}
          onPointerDown={(e: React.PointerEvent<HTMLDivElement>) => {
            onPointerDown?.(e);
            if (e.defaultPrevented || !waiting || (e.pointerType === "mouse" && e.button) || (e.target as Element).closest("button, a, input, textarea, select, [data-no-push]")) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            const zoom = e.currentTarget.getBoundingClientRect().width / e.currentTarget.offsetWidth || 1;
            out.stop();
            hand.current = { y: e.clientY, x: e.clientX, zoom, from: out.get(), tall: tall(), at: e.clientY, when: e.timeStamp, speed: 0, moved: false, mouse: e.pointerType === "mouse" };
          }}
          onPointerMove={(e: React.PointerEvent<HTMLDivElement>) => {
            onPointerMove?.(e);
            const h = hand.current;
            if (!h) return;
            const by = (e.clientY - h.y) / h.zoom, past = h.from * h.tall + by - h.tall;
            if (Math.abs(by) > 3) h.moved = true;
            // Someone holds it on the other side, so it hardly comes out any further.
            out.set(Math.max(0, past > 0 ? 1 + (14 * (1 - Math.exp(-past / 60))) / h.tall : 1 + past / h.tall));
            if (!calm) tilt.set(Math.max(-1.6, Math.min(1.6, (h.x - e.clientX) / h.zoom / 60)));
            const passed = e.timeStamp - h.when;
            if (passed > 0) { h.speed = h.speed * 0.6 + ((e.clientY - h.at) / passed) * 0.4; h.at = e.clientY; h.when = e.timeStamp; }
          }}
          onPointerUp={(e: React.PointerEvent<HTMLDivElement>) => { onPointerUp?.(e); release(true); }} onPointerCancel={(e: React.PointerEvent<HTMLDivElement>) => { onPointerCancel?.(e); release(false); }} onLostPointerCapture={(e: React.PointerEvent<HTMLDivElement>) => { onLostPointerCapture?.(e); release(false); }}
          {...(props as object)}
        >
          {/* The shadow of the slot on the paper. */}
          <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-3 bg-linear-to-b from-foreground/10 to-transparent" />
          <div data-slot="approval-punch-content" className={cn("grid grid-cols-[minmax(0,1fr)] gap-3 p-5 [overflow-wrap:anywhere] [&_pre]:whitespace-pre-wrap", classNames?.content)}>{children}</div>
        </motion.div>
      </motion.div>
    </div>
  );
}

/** What it wants to do, in a few words. */
function ApprovalPunchTitle({ className, ...props }: React.ComponentProps<"p">) {
  return <p data-slot="approval-punch-title" className={cn("text-[17px] leading-6 font-semibold tracking-tight", className)} {...props} />;
}

/** The details: who, how many, how much, or the command itself. */
function ApprovalPunchDetail({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="approval-punch-detail" className={cn("text-[15px] leading-6 text-muted-foreground", className)} {...props} />;
}

/** The edge of the slip with the choices on it. */
function ApprovalPunchChoices({ className, ...props }: React.ComponentProps<"div">) {
  return <div role="group" data-slot="approval-punch-choices" className={cn("-mx-2 -mb-2 flex flex-wrap gap-x-1", className)} {...props} />;
}

const Check = ({ className }: { className?: string }) => (
  <svg aria-hidden viewBox="0 0 24 24" className={cn("size-full", className)} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M7 12.500l3.4 3.400L17 9" /></svg>
);

type ChoiceProps = Omit<React.ComponentProps<"button">, "value"> & {
  /** What `onAnswer` gets, such as "once". */
  value: string;
  /** What `Result` says after this choice, such as "Allowed this time". */
  result?: string;
  classNames?: ClassNames<"disc">;
};

/** One thing you can say yes to. Press it, and the punch goes through its disc. */
function ApprovalPunchChoice({ value, result, className, classNames, children, onClick, ...props }: ChoiceProps) {
  const { answer, give, discsRef } = useApprovalPunch();
  const punched = answer === value;
  const disc = React.useCallback((element: HTMLSpanElement | null) => { const all = discsRef.current; if (element) all.set(value, { disc: element, result }); else all.delete(value); }, [discsRef, value, result]);
  return (
    <button
      type="button" data-slot="approval-punch-choice" data-punched={punched}
      className={cn("group/choice flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl px-2 pr-3 text-left text-[15px] leading-5 font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50", className)}
      onClick={(e) => { onClick?.(e); if (!e.defaultPrevented) give(value); }} {...props}
    >
      <span
        ref={disc} data-slot="approval-punch-choice-disc"
        className={cn(
          "relative size-6 shrink-0 rounded-full transition-[scale,background-color,color] duration-150",
          punched ? "bg-foreground/20 inset-shadow-[0_2px_3px_rgb(0_0_0/0.4)]" : "text-muted-foreground group-hover/choice:bg-(--punch)/12 group-hover/choice:text-(--punch) group-active/choice:scale-88 group-active/choice:bg-(--punch)/25 group-active/choice:text-(--punch)",
          classNames?.disc,
        )}
      >
        {!punched && (
          <>
            <svg aria-hidden viewBox="0 0 24 24" className="absolute inset-0 size-full" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><circle cx="12" cy="12" r="11.2" pathLength="60" strokeDasharray="2.6 2.4" /></svg>
            <Check className="relative" />
          </>
        )}
      </span>
      {children}
    </button>
  );
}

type ResultProps = Omit<React.ComponentProps<"div">, "children"> & {
  /** Shown after the answer in place of the text in `labels`, such as what the AI is doing now. */
  children?: React.ReactNode;
  classNames?: ClassNames<"refuse" | "disc" | "text">;
};

/** Under the slip. It says no while the slip waits, and then keeps the answer. */
function ApprovalPunchResult({ children, className, classNames, ...props }: ResultProps) {
  const { answer, give, discsRef, early, shut, words } = useApprovalPunch();
  const calm = useReducedMotion();
  const mark = React.useRef<HTMLSpanElement>(null), sentence = React.useRef<HTMLSpanElement>(null), refuse = React.useRef<HTMLButtonElement>(null);
  const [chip, setChip] = React.useState<{ from: { x: number; y: number } | null; text: string } | null>(typeof answer === "string" ? { from: null, text: write(words.allowed, { choice: answer }) } : null);
  if (answer === null && chip) setChip(null);
  const x = useTransform(shut, (s) => -19 * s); // in line with the text around it, once there is no slip
  const last = React.useRef<ApprovalAnswer | undefined>(undefined); // at first, so an answer from before gets the words of its choice too
  React.useLayoutEffect(() => {
    if (last.current === answer) return;
    const before = last.current, own = typeof answer === "string" ? discsRef.current.get(answer) : undefined, disc = own?.disc;
    last.current = answer;
    if (answer === null) return;
    // The button that was pressed goes away, so the focus goes to the answer.
    const slip = document.activeElement?.closest("[data-slot=approval-punch-slip]"), mine = !!slip && !!sentence.current?.closest("[data-slot=approval-punch]")?.contains(slip);
    if (before === null && (mine || refuse.current === document.activeElement)) sentence.current?.focus({ preventScroll: true });
    if (answer === false) return;
    const text = own?.result ?? write(words.allowed, { choice: disc?.parentElement?.textContent?.trim() || answer });
    if (!disc || !mark.current || before !== null) { setChip({ from: null, text: text }); return; }
    const a = disc.getBoundingClientRect(), b = mark.current.getBoundingClientRect(), zoom = b.width / mark.current.offsetWidth || 1;
    setChip({ from: { x: (a.left - b.left) / zoom, y: (a.top - b.top) / zoom }, text: text });
  }, [answer, discsRef, words]);
  const waiting = answer === null, said = answer === false ? words.refused : chip?.text;
  const slow = answer === false ? 0.15 : FALL - 0.1;
  return (
    <motion.div data-slot="approval-punch-result" className={cn("relative mt-1.5 flex min-h-11 items-center text-[15px]", className)} {...(props as object)} style={{ ...props.style, x }}>
      <span ref={mark} aria-hidden className="absolute left-[19px] size-6">
        {typeof answer === "string" && chip && (
          <motion.span
            key={String(answer)} data-slot="approval-punch-result-disc" className={cn("absolute inset-0 rounded-full bg-(--punch) text-(--punch-ink)", classNames?.disc)}
            initial={calm || !chip.from ? false : { x: chip.from.x, y: chip.from.y, rotateX: 0, rotateZ: 0 }}
            animate={{ x: 0, y: 0, rotateX: chip.from ? 360 : 0, rotateZ: chip.from ? [0, -22, 0] : 0 }}
            transition={{ x: { duration: FALL, ease: "easeOut" }, y: { duration: FALL, ease: [0.5, 0, 0.9, 0.7] }, rotateX: { duration: FALL + 0.1, ease: "easeOut" }, rotateZ: { duration: FALL + 0.1, ease: "easeInOut" } }}
          ><Check /></motion.span>
        )}
      </span>
      <AnimatePresence initial={false}>
        {waiting ? (
          <motion.button
            key="no" ref={refuse} type="button" data-slot="approval-punch-result-refuse" onClick={() => give(false)}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: calm ? 0 : 0.2 }}
            className={cn("absolute left-2.5 flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl px-2 pr-3 font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50", classNames?.refuse)}
          >
            <svg aria-hidden viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M6 5h12M12 19V10M8.5 13L12 9.500l3.5 3.5" /></svg>
            {words.refuse}
          </motion.button>
        ) : null}
      </AnimatePresence>
      <span ref={sentence} role="status" tabIndex={-1} data-slot="approval-punch-result-text" className={cn("outline-none", classNames?.text)}>
        {!waiting && (
          <motion.span className="flex items-center" initial={early || calm ? false : { opacity: 0, x: -4 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.3, delay: slow }}>
            {answer === false && <svg aria-hidden viewBox="0 0 24 24" className="absolute left-[19px] size-6 text-muted-foreground" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M7 12h10" /></svg>}
            <span className="pl-[53px]">{children ?? said}</span>
          </motion.span>
        )}
      </span>
    </motion.div>
  );
}

const ApprovalPunch = Object.assign(ApprovalPunchRoot, { Slip: ApprovalPunchSlip, Title: ApprovalPunchTitle, Detail: ApprovalPunchDetail, Choices: ApprovalPunchChoices, Choice: ApprovalPunchChoice, Result: ApprovalPunchResult });

export { ApprovalPunch, ApprovalPunchSlip, ApprovalPunchTitle, ApprovalPunchDetail, ApprovalPunchChoices, ApprovalPunchChoice, ApprovalPunchResult, type ApprovalAnswer, type ApprovalPunchLabels };

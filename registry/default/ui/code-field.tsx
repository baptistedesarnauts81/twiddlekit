"use client";

import * as React from "react";
import { animate, AnimatePresence, motion, motionValue, useReducedMotion, useTransform, type MotionValue } from "motion/react";

import { cn } from "@/lib/utils";
import { withLabels, write, type ClassNames, type Label } from "@/registry/default/lib/twiddlekit";

/** "right" is while the discs fall in line, "wrong" lasts until someone types again, "open" until the code changes. */
type Status = "typing" | "checking" | "right" | "wrong" | "open";

type CodeFieldLabels = {
  /** What the input is, for screen readers, when there is no `CodeField.Label`. */
  input: string;
  /** Read out while the code is being checked. */
  checking: string;
  /** Shown when the code is not right, and when checking it failed without a message of its own. */
  wrong: string;
  failed: string;
  /** What is behind the doors, unless you put something there yourself. */
  open: string;
  /** The button for a new code, and what it says while it has to wait. */
  resend: string;
  wait: Label<{ seconds: number }>;
};
const LABELS: CodeFieldLabels = {
  input: "Code", checking: "Checking the code", wrong: "That code isn't right. Try again.", failed: "That didn't work. Try again.",
  open: "Code accepted", resend: "Send a new code", wait: "New code in {seconds} s",
};

type CodeFieldContextValue = {
  code: string;
  length: number;
  letters: boolean;
  status: Status;
  message: string | null;
  /** Puts a code in, and has it checked once it is complete. `later` waits with that, while a disc is still being turned. */
  enter: (code: string, later?: boolean) => void;
  /** How far each disc is turned, in degrees. At 0 its slot lies along the line between the doors. */
  turns: MotionValue<number>[];
  /** The disc that someone is turning by hand. It follows the hand and nothing else. */
  heldRef: React.RefObject<number | null>;
  name?: string;
  inputRef: React.RefObject<HTMLInputElement | null>;
  labelId: string;
  noteId: string;
  /** Whether there is a `CodeField.Label` to name the input. */
  labelled: boolean;
  setLabelled: (labelled: boolean) => void;
  words: CodeFieldLabels;
};
const CodeFieldContext = React.createContext<CodeFieldContextValue | null>(null);

function useCodeField() {
  const context = React.useContext(CodeFieldContext);
  if (!context) throw new Error("CodeField parts must be placed inside <CodeField>.");
  return context;
}

const EASE = [0.3, 0, 0.1, 1] as [number, number, number, number];
const REST = 90; // an empty disc has its slot straight up, across the line
const SYMBOLS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** Where the disc of a digit ends up. The higher the digit, the further, but never in line: only the right code does that. */
const angleOf = (symbol: string | undefined, letters: boolean) => (symbol ? 26 + (Math.max(0, SYMBOLS.indexOf(symbol)) / (letters ? 35 : 9)) * 128 : REST);
/** The same angle, a number of half turns further, so that it is the first one past `from`. A slot looks the same upside down. */
const after = (angle: number, from: number) => angle + Math.ceil((from - angle) / 180) * 180;
const nearest = (angle: number, to: number) => angle + Math.round((to - angle) / 180) * 180;

type CodeFieldProps = Omit<React.ComponentProps<"div">, "defaultValue"> & {
  /** Checks a complete code. Return whether it is right. Throw an `Error` to show its message instead. */
  onCheck: (code: string) => boolean | Promise<boolean>;
  /** Called once the doors are open. */
  onOpen?: () => void;
  /** Set it together with `onValueChange` to control it yourself. Emptying it closes the doors again. */
  value?: string;
  defaultValue?: string;
  onValueChange?: (code: string) => void;
  /** How many digits the code has. */
  length?: number;
  /** Also takes letters, and writes them as capitals. */
  letters?: boolean;
  /** Sends the code along with a form. */
  name?: string;
  labels?: Partial<CodeFieldLabels>;
};

/**
 * A field for a one-time code, behind two doors. Each digit turns a disc that holds the doors together.
 * The right code lines up all the slots, and nothing is left to keep them shut.
 */
function CodeFieldRoot({
  onCheck, onOpen, value, defaultValue = "", onValueChange, length = 6, letters = false, name, labels, className, ...props
}: CodeFieldProps) {
  const calm = useReducedMotion();
  const clean = React.useCallback((text: string) => text.toUpperCase().replace(letters ? /[^0-9A-Z]/g : /[^0-9]/g, "").slice(0, length), [letters, length]);
  const [own, setOwn] = React.useState(() => clean(defaultValue));
  const [status, setStatus] = React.useState<Status>("typing");
  const [message, setMessage] = React.useState<string | null>(null);
  const [labelled, setLabelled] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const id = React.useId();
  const code = clean(value ?? own), words = withLabels(LABELS, labels);
  const [first] = React.useState(code);
  const turns = React.useMemo(() => Array.from({ length }, (_, i) => motionValue(angleOf(first[i], letters))), [length, letters, first]);

  const latest = React.useRef({ onCheck, onOpen, onValueChange, words, calm, code, status });
  React.useLayoutEffect(() => { latest.current = { onCheck, onOpen, onValueChange, words, calm, code, status }; });
  const round = React.useRef(0); // the answer to an older code no longer counts
  const asked = React.useRef(""); // the code that is being checked, or was
  const heldRef = React.useRef<number | null>(null);
  React.useEffect(() => () => { round.current++; asked.current = ""; }, []);

  const check = React.useCallback(async (full: string) => {
    const mine = ++round.current, { calm } = latest.current, pause = (ms: number) => new Promise((done) => setTimeout(done, calm ? 0 : ms));
    const settled = pause(480); // the last disc finishes its turn first
    asked.current = full;
    setStatus("checking"); setMessage(null);
    let right = false, reason: string | null = null;
    try { right = await latest.current.onCheck(full); } catch (error) { reason = error instanceof Error && error.message ? error.message : latest.current.words.failed; }
    await settled;
    if (mine !== round.current) return;
    if (right) {
      // One disc after the other falls in line. Only then can the doors go.
      setStatus("right");
      turns.forEach((turn, i) => animate(turn, after(0, turn.get() + 40), { duration: calm ? 0 : 0.42, delay: calm ? 0 : i * 0.05, ease: EASE }));
      await pause(420 + turns.length * 50);
      if (mine !== round.current) return;
      setStatus("open");
      await pause(700);
      if (mine === round.current) latest.current.onOpen?.();
      return;
    }
    setMessage(reason ?? latest.current.words.wrong); setStatus("wrong");
    await pause(560); // the doors pull, and the discs hold them
    if (mine !== round.current) return;
    setOwn(""); latest.current.onValueChange?.("");
  }, [turns]);

  const enter = React.useCallback((text: string, later = false) => {
    const next = clean(text), now = latest.current;
    if (now.status !== "typing" && now.status !== "wrong") return;
    if (next !== now.code || now.status === "wrong") {
      round.current++;
      setStatus("typing"); setMessage(null);
      if (next !== now.code) { now.code = next; setOwn(next); now.onValueChange?.(next); }
    }
    if (!later && next.length === length) void check(next);
  }, [clean, length, check]);

  // A code can also come from outside: the answer to the one before no longer counts, and a complete one is checked.
  React.useEffect(() => {
    if (code !== asked.current && !["typing", "wrong"].includes(latest.current.status)) { round.current++; setStatus("typing"); setMessage(null); }
    if (code.length < length) asked.current = "";
    else if (code !== asked.current && heldRef.current === null) void check(code);
  }, [code, length, check]);

  // The discs follow the code, wherever it comes from.
  const shown = React.useRef(code);
  React.useEffect(() => {
    const was = shown.current;
    shown.current = code;
    if (was === code) return;
    turns.forEach((turn, i) => {
      if (was[i] === code[i] || heldRef.current === i) return;
      const to = angleOf(code[i], letters), from = turn.get(), last = code[i] === undefined ? turns.length - 1 - i : 0;
      // A new digit turns it on by at least a quarter, an empty one turns it back.
      const at = code[i] === undefined ? after(to, from - 200) : after(to, from + 90);
      animate(turn, at, { duration: calm ? 0 : 0.5, delay: calm ? 0 : last * 0.03, ease: EASE });
    });
  }, [code, letters, turns, calm]);

  // While it is being checked, someone seems to try the discs one by one.
  React.useEffect(() => {
    if (status !== "checking" || calm) return;
    const wait = setTimeout(() => {
      tries = turns.map((turn, i) => { const at = turn.get(); return animate(turn, [at, at + 9, at - 9, at], { duration: 1.5, delay: i * 0.13, ease: "easeInOut", repeat: Infinity, repeatDelay: turns.length * 0.06 }); });
    }, 520);
    let tries: { stop: () => void }[] = [];
    return () => { clearTimeout(wait); tries.forEach((one) => one.stop()); };
  }, [status, calm, turns]);

  const context: CodeFieldContextValue = { code, length, letters, status, message, enter, turns, heldRef, name, inputRef, labelId: `${id}label`, noteId: `${id}note`, labelled, setLabelled, words };
  return (
    <CodeFieldContext.Provider value={context}>
      <div data-slot="code-field" data-status={status} className={cn("w-full max-w-[360px] text-foreground [--open:var(--sale)]", className)} {...props} />
    </CodeFieldContext.Provider>
  );
}

/** What the code is for. A press on it goes to the field. */
function CodeFieldLabel({ className, ...props }: React.ComponentProps<"label">) {
  const { labelId, setLabelled } = useCodeField();
  React.useEffect(() => { setLabelled(true); return () => setLabelled(false); }, [setLabelled]);
  return <label data-slot="code-field-label" htmlFor={labelId} className={cn("mb-3 block text-[15px] font-medium leading-6", className)} {...props} />;
}

/* ---------- the doors ---------- */

type CodeFieldLockProps = React.ComponentProps<"div"> & {
  /** For what is inside. `door` is each half, `line` where they meet, `disc` what holds them, `slot` the mark on it, `digit` and `caret` what is in it. */
  classNames?: ClassNames<"door" | "line" | "disc" | "slot" | "digit" | "caret">;
};

/** The two doors and the discs that hold them. Its children are what is behind them. */
function CodeFieldLock({ className, classNames, children, onPointerDown, onPointerMove, onPointerUp, onPointerCancel, ...props }: CodeFieldLockProps) {
  const { code, length, letters, status, enter, turns, heldRef, name, inputRef, labelId, noteId, labelled, words } = useCodeField();
  const calm = useReducedMotion();
  const behind = React.useRef<HTMLDivElement>(null);
  const [caret, setCaret] = React.useState<number | null>(null);
  const open = status === "open";

  // The field is out of reach behind an open door, so go on to what was behind it. A screen reader then reads that.
  React.useEffect(() => { if (open && document.activeElement === inputRef.current) behind.current?.focus({ preventScroll: true }); }, [open, inputRef]);

  /** Puts the caret on a disc: on its digit, so that typing replaces it. */
  const goTo = (at: number) => {
    const input = inputRef.current!, last = Math.min(length - 1, input.value.length), i = Math.max(0, Math.min(at, last));
    input.setSelectionRange(i, Math.min(i + 1, input.value.length));
    setCaret(i);
  };
  const follow = () => { const input = inputRef.current; if (input && document.activeElement === input && input.selectionEnd! - input.selectionStart! < 2) goTo(input.selectionStart!); };
  React.useEffect(follow, [code]); // eslint-disable-line react-hooks/exhaustive-deps

  /* A disc can also be turned by hand, like the dial it is. */
  const hand = React.useRef<{ pointer: number; i: number; before: string; x: number; y: number; angle: number; turned: number; from: number; start: number; moved: boolean } | null>(null);
  const discAt = (e: React.PointerEvent) => {
    const discs = [...e.currentTarget.querySelectorAll<HTMLElement>("[data-disc]")].slice(0, length).map((disc) => disc.getBoundingClientRect());
    let i = 0;
    discs.forEach((box, k) => { if (Math.abs(e.clientX - box.left - box.width / 2) < Math.abs(e.clientX - discs[i].left - discs[i].width / 2)) i = k; });
    return { i, box: discs[i] };
  };
  const angleIn = (e: React.PointerEvent, box: DOMRect) => (Math.atan2(e.clientY - box.top - box.height / 2, e.clientX - box.left - box.width / 2) * 180) / Math.PI;
  const ready = status === "typing" || status === "wrong";
  const symbols = letters ? 36 : 10;

  const face = <Face code={code} turns={turns} caret={ready ? caret : null} open={open} classNames={classNames} />;
  const swift = { duration: calm ? 0 : open ? 0.72 : 0.5, ease: open ? ([0.65, 0, 0.15, 1] as [number, number, number, number]) : EASE };
  // A wrong code: the doors part as far as the discs let them, and close again.
  const pull = (way: number) => (open ? { y: `${way * 101}%` } : status === "wrong" && !calm ? { y: [0, way * 4, way * 4, 0] } : { y: 0 });
  const how = status === "wrong" && !calm ? { duration: 0.52, times: [0, 0.35, 0.55, 1], ease: "easeInOut" as const } : swift;
  const door = (way: -1 | 1) => (
    <motion.div
      key={way} data-slot="code-field-door" aria-hidden initial={false} animate={pull(way)} transition={how}
      className={cn("absolute inset-x-0 h-1/2 overflow-hidden bg-[color-mix(in_oklab,var(--foreground)_4%,var(--card))]", way < 0 ? "top-0" : "bottom-0", classNames?.door)}
    >
      <i data-slot="code-field-line" className={cn("absolute inset-x-0 h-[1.5px] bg-[color-mix(in_oklab,var(--foreground)_28%,var(--card))] transition-colors duration-300", way < 0 ? "bottom-0" : "top-0", classNames?.line, (open || status === "right") && "bg-(--open)")} />
      {/* Once they are open, each door has its half of every disc. */}
      {open && <div className={cn("absolute inset-x-0 h-[200%]", way < 0 ? "top-0" : "bottom-0")}>{face}</div>}
    </motion.div>
  );

  return (
    <div
      data-slot="code-field-lock"
      className={cn("relative h-24 touch-manipulation select-none overflow-hidden rounded-2xl border bg-[color-mix(in_oklab,var(--open)_12%,var(--card))] transition-shadow has-[input:focus-visible]:ring-[3px] has-[input:focus-visible]:ring-ring/50", className)}
      onPointerDown={(e) => {
        onPointerDown?.(e);
        if (e.defaultPrevented || !ready || e.button || (e.target as Element) !== inputRef.current) return;
        const { i, box } = discAt(e);
        hand.current = { pointer: e.pointerId, i, before: code, x: e.clientX, y: e.clientY, angle: angleIn(e, box), turned: 0, from: turns[i].get(), start: code[i] ? SYMBOLS.indexOf(code[i]) : -1, moved: false };
      }}
      onPointerMove={(e) => {
        onPointerMove?.(e);
        const h = hand.current;
        if (!h || h.pointer !== e.pointerId || !ready || e.defaultPrevented) return;
        if (!e.buttons) { hand.current = null; return; } // let go outside, where nothing told us
        const box = e.currentTarget.querySelectorAll<HTMLElement>("[data-disc]")[h.i].getBoundingClientRect();
        const angle = angleIn(e, box), by = ((angle - h.angle + 540) % 360) - 180;
        h.angle = angle; h.turned += by;
        if (!h.moved) {
          if (h.i > code.length || Math.hypot(e.clientX - h.x, e.clientY - h.y) < 7 || Math.abs(h.turned) < 12) return;
          h.moved = true;
          heldRef.current = h.i;
          e.currentTarget.setPointerCapture(e.pointerId);
          h.turned = 0;
        }
        e.preventDefault();
        turns[h.i].stop();
        turns[h.i].set(h.from + h.turned);
        const steps = Math.round(h.turned / (letters ? 20 : 30)), next = (((Math.max(0, h.start) + steps) % symbols) + symbols) % symbols;
        if (h.start < 0 && !steps) return;
        if (SYMBOLS[next] !== code[h.i]) enter(code.slice(0, h.i) + SYMBOLS[next] + code.slice(h.i + 1), true);
      }}
      onPointerUp={(e) => {
        onPointerUp?.(e);
        const h = hand.current;
        if (!h || h.pointer !== e.pointerId) return;
        hand.current = heldRef.current = null;
        if (h.moved) {
          animate(turns[h.i], nearest(angleOf(code[h.i], letters), turns[h.i].get()), { duration: calm ? 0 : 0.3, ease: EASE });
          enter(code);
        }
        requestAnimationFrame(() => goTo(h.i));
        if (h.moved) e.preventDefault();
      }}
      onPointerCancel={(e) => {
        onPointerCancel?.(e);
        const h = hand.current;
        if (!h || h.pointer !== e.pointerId) return;
        hand.current = heldRef.current = null;
        // Something else took the touch, so the disc goes back to the digit it had.
        if (h.moved) { animate(turns[h.i], nearest(angleOf(h.before[h.i], letters), turns[h.i].get()), { duration: calm ? 0 : 0.3, ease: EASE }); enter(h.before, true); }
      }}
      {...props}
    >
      {/* Everything else here is absolute, so this asks for a width where the parent leaves it open. */}
      <svg aria-hidden width="360" height="0" className="max-w-full" />
      <div ref={behind} tabIndex={-1} inert={!open} data-slot="code-field-behind" className={cn("absolute inset-0 grid place-items-center outline-none", (ready || status === "checking") && "invisible")}>
        {children ?? <CodeFieldBehind />}
      </div>
      <div inert={open} className={cn("absolute inset-0", open && "pointer-events-none")}>
        {door(-1)}{door(1)}
        {!open && face}
        <input
          ref={inputRef} id={labelId} name={name} value={code} type="text" inputMode={letters ? "text" : "numeric"} autoComplete="one-time-code" autoCapitalize={letters ? "characters" : "off"} autoCorrect="off" spellCheck={false}
          aria-label={labelled ? undefined : words.input} aria-invalid={status === "wrong"} aria-describedby={noteId} readOnly={!ready}
          data-slot="code-field-input"
          className="absolute inset-0 size-full cursor-text touch-none bg-transparent text-base text-transparent caret-transparent outline-none selection:bg-transparent selection:text-transparent"
          onChange={(e) => {
            const typed = e.target.value, next = typed.toUpperCase().replace(letters ? /[^0-9A-Z]/g : /[^0-9]/g, ""), at = caret ?? code.length;
            // Something that can't be in a code took the place of a digit: leave the digit.
            if (next.length < code.length && typed.length > next.length) { requestAnimationFrame(() => goTo(at)); return; }
            enter(typed);
          }}
          // The Tab key selects everything, and the next digit would replace it all.
          onFocus={() => requestAnimationFrame(() => { const input = inputRef.current; if (input && input.selectionEnd! - input.selectionStart! > 1) goTo(input.value.length); else follow(); })}
          onBlur={() => setCaret(null)}
          onSelect={follow}
          onPaste={(e) => {
            e.preventDefault();
            const text = e.clipboardData.getData("text").toUpperCase().replace(letters ? /[^0-9A-Z]/g : /[^0-9]/g, ""), at = text.length >= length ? 0 : caret ?? 0;
            if (text) enter(code.slice(0, at) + text + code.slice(at + text.length));
          }}
          onKeyDown={(e) => {
            const to = { ArrowLeft: (caret ?? 0) - 1, ArrowRight: (caret ?? 0) + 1, Home: 0, End: length - 1 }[e.key];
            if (to === undefined || e.shiftKey || e.metaKey || e.ctrlKey) return;
            e.preventDefault(); goTo(to);
          }}
        />
      </div>
    </div>
  );
}

/** All the discs, on the line between the doors. */
function Face({ code, turns, caret, open, classNames }: { code: string; turns: MotionValue<number>[]; caret: number | null; open: boolean; classNames: CodeFieldLockProps["classNames"] }) {
  return (
    <div aria-hidden className="absolute inset-0 flex items-center justify-center gap-[2.5%] px-[4%]">
      {turns.map((turn, i) => <Disc key={i} symbol={code[i]} turn={turn} here={caret === i} open={open} classNames={classNames} />)}
    </div>
  );
}

function Disc({ symbol, turn, here, open, classNames }: { symbol: string | undefined; turn: MotionValue<number>; here: boolean; open: boolean; classNames: CodeFieldLockProps["classNames"] }) {
  const calm = useReducedMotion();
  const rotate = useTransform(turn, (angle) => angle);
  // The slot goes green as it falls in line.
  const lit = useTransform(turn, (angle) => { const off = Math.abs(angle - nearest(0, angle)); return `color-mix(in oklab, var(--open) ${Math.round(Math.max(0, 1 - off / 14) * 100)}%, var(--slot))`; });
  const slot = cn("absolute top-1/2 h-[3px] w-[19%] -translate-y-1/2 bg-current", classNames?.slot);
  return (
    <span data-disc data-slot="code-field-disc" className={cn("@container relative grid aspect-square min-w-0 max-w-11 flex-1 place-items-center rounded-full bg-card dark:bg-[color-mix(in_oklab,var(--foreground)_9%,var(--card))] shadow-[0_0_0_1.5px_color-mix(in_oklab,var(--foreground)_16%,var(--card)),0_2px_5px_rgb(0_0_0/.08)] transition-shadow duration-200 [--slot:color-mix(in_oklab,var(--foreground)_28%,var(--card))]", symbol && "[--slot:var(--foreground)]", here && "shadow-[0_0_0_1.5px_var(--foreground),0_2px_5px_rgb(0_0_0/.08)]", classNames?.disc)}>
      <motion.span className="absolute inset-0 overflow-hidden rounded-full" style={{ rotate, color: lit }}>
        <i data-slot="code-field-slot" className={cn(slot, "left-0")} /><i data-slot="code-field-slot" className={cn(slot, "right-0")} />
      </motion.span>
      <AnimatePresence initial={false} mode="popLayout">
        {symbol && (
          <motion.span
            key={symbol} data-slot="code-field-digit" className={cn("text-[48cqw] font-semibold leading-none tabular-nums", classNames?.digit)}
            initial={calm ? false : { rotate: -70, scale: 0.5, opacity: 0 }} animate={{ rotate: 0, scale: 1, opacity: 1 }} exit={{ rotate: calm ? 0 : 70, scale: calm ? 1 : 0.5, opacity: 0 }} transition={{ duration: calm || open ? 0 : 0.34, ease: EASE }}
          >{symbol}</motion.span>
        )}
      </AnimatePresence>
      {here && !symbol && <i data-slot="code-field-caret" className={cn("absolute h-[42%] w-[1.5px] animate-[code-field-caret_1.1s_steps(1)_infinite] rounded-full bg-foreground", classNames?.caret)} />}
      {here && !symbol && <style href="code-field-caret" precedence="default">{"@keyframes code-field-caret{0%,100%{opacity:1}50%{opacity:0}}"}</style>}
    </span>
  );
}

type CodeFieldBehindProps = React.ComponentProps<"p"> & {
  /** For what is inside: `mark` is the tick before the text. */
  classNames?: ClassNames<"mark">;
};

/** What is behind the doors: a check mark and a few words. Put anything else in `CodeField.Lock` instead, or this with your own words. */
function CodeFieldBehind({ className, classNames, children, ...props }: CodeFieldBehindProps) {
  const { words } = useCodeField();
  return (
    <p data-slot="code-field-behind-text" className={cn("flex items-center gap-2.5 px-4 text-[17px] font-semibold tracking-tight", className)} {...props}>
      <svg aria-hidden data-slot="code-field-mark" viewBox="0 0 24 24" className={cn("size-6 shrink-0 text-(--open)", classNames?.mark)} fill="none"><circle cx="12" cy="12" r="11" fill="currentColor" /><path d="M7.2 12.4l3.2 3.2 6.4-6.8" stroke="var(--card)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
      {children ?? words.open}
    </p>
  );
}

/** A line under the field. It gives way to the message when a code is not right, and keeps its height. */
function CodeFieldNote({ className, children, ...props }: React.ComponentProps<"p">) {
  const { status, message, noteId, words } = useCodeField();
  return (
    <p id={noteId} role="status" data-slot="code-field-note" className={cn("mt-3 min-h-6 text-[15px] leading-6 text-muted-foreground transition-[color,opacity] duration-300", message && "text-destructive", status === "open" && "opacity-0", className)} {...props}>
      {message ?? children}
      {status === "checking" && <span className="sr-only"> {words.checking}</span>}
    </p>
  );
}

type CodeFieldResendProps = React.ComponentProps<"button"> & {
  /** Sends a new code. */
  onResend: () => void;
  /** Seconds before another one can be sent, from the start and after each one. */
  seconds?: number;
};

/** Asks for a new code, and counts down until it may. */
function CodeFieldResend({ onResend, seconds = 30, className, onClick, children, ...props }: CodeFieldResendProps) {
  const { enter, inputRef, status, words } = useCodeField();
  const [left, setLeft] = React.useState(seconds), [sent, setSent] = React.useState(0);
  React.useEffect(() => {
    // By the clock, because a page in the background counts slower, and that is where people look for their code.
    const end = Date.now() + seconds * 1000;
    const look = () => { const now = Math.max(0, Math.ceil((end - Date.now()) / 1000)); setLeft(now); if (!now) clearInterval(tick); };
    const tick = setInterval(look, 1000);
    document.addEventListener("visibilitychange", look);
    return () => { clearInterval(tick); document.removeEventListener("visibilitychange", look); };
  }, [seconds, sent]);
  const waiting = left > 0, busy = status !== "typing" && status !== "wrong";
  return (
    <button
      type="button" data-slot="code-field-resend" aria-disabled={waiting || busy || undefined} inert={status === "open"}
      className={cn("-mx-2 inline-flex h-11 cursor-pointer items-center rounded-lg px-2 text-[15px] font-medium outline-none transition-[color,opacity] duration-300 focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-disabled:cursor-default aria-disabled:text-muted-foreground aria-disabled:tabular-nums", status === "open" && "pointer-events-none opacity-0", className)}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented || waiting || busy) return;
        onResend(); setLeft(seconds); setSent((n) => n + 1); enter(""); inputRef.current?.focus();
      }}
      {...props}
    >
      {waiting ? write(words.wait, { seconds: left }) : children ?? words.resend}
    </button>
  );
}

const CodeField = Object.assign(CodeFieldRoot, { Label: CodeFieldLabel, Lock: CodeFieldLock, Behind: CodeFieldBehind, Note: CodeFieldNote, Resend: CodeFieldResend });

export { CodeField, CodeFieldLabel, CodeFieldLock, CodeFieldBehind, CodeFieldNote, CodeFieldResend, type CodeFieldLabels };

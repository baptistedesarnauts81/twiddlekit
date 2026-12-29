"use client";

import * as React from "react";
import { animate, motion, useMotionValue, useReducedMotion, useTransform, type MotionValue } from "motion/react";

import { cn } from "@/lib/utils";
import { withLabels, type ClassNames } from "@/registry/default/lib/twiddlekit";
import { RollingNumber } from "@/registry/default/ui/rolling-number";

type Status = "idle" | "sending" | "joined";

type WaitlistFieldLabels = {
  join: string;
  /** Shown when the email doesn't look like one, and when saving it failed without a message of its own. */
  invalid: string;
  failed: string;
  /** What the input is, for screen readers, and what stands in it while it is empty. */
  email: string;
  placeholder: string;
};
const LABELS: WaitlistFieldLabels = {
  join: "Join", invalid: "That email looks incomplete.", failed: "That didn't work. Try again.", email: "Email", placeholder: "you@example.com",
};

type WaitlistFieldContextValue = {
  status: Status; email: string; setEmail: (email: string) => void;
  place: number; error: string | null; noteId: string;
  submit: () => void; reset: () => void;
  input: React.RefObject<HTMLInputElement | null>;
  words: WaitlistFieldLabels;
};
const WaitlistFieldContext = React.createContext<WaitlistFieldContextValue | null>(null);

function useWaitlistField() {
  const context = React.useContext(WaitlistFieldContext);
  if (!context) throw new Error("WaitlistField parts must be placed inside <WaitlistField>.");
  return context;
}

const EASE = [0.45, 0, 0.15, 1] as [number, number, number, number];

type WaitlistFieldProps = React.ComponentProps<"div"> & {
  /** Save the email and return the person's place in line. Throw an `Error` to show its message instead. */
  onJoin: (email: string) => number | Promise<number>;
  labels?: Partial<WaitlistFieldLabels>;
};

/** An email field that folds into a ticket with your place in line. It keeps its height, so nothing around it moves. */
function WaitlistFieldRoot({ onJoin, labels, className, ...props }: WaitlistFieldProps) {
  const [status, setStatus] = React.useState<Status>("idle");
  const [email, setEmail] = React.useState("");
  const [place, setPlace] = React.useState(0);
  const [error, setError] = React.useState<string | null>(null);
  const input = React.useRef<HTMLInputElement>(null);
  const noteId = React.useId();
  const words = withLabels(LABELS, labels);

  const submit = async () => {
    if (status !== "idle") return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError(words.invalid); input.current?.focus(); return; }
    setError(null); setStatus("sending");
    try {
      setPlace(await onJoin(email.trim()));
      setStatus("joined");
    } catch (reason) {
      setError(reason instanceof Error && reason.message ? reason.message : words.failed);
      setStatus("idle");
    }
  };
  const context: WaitlistFieldContextValue = {
    status, email, place, error, input, noteId, submit, words,
    setEmail: (next) => { setEmail(next); setError(null); },
    reset: () => { setStatus("idle"); setError(null); },
  };
  return (
    <WaitlistFieldContext.Provider value={context}>
      <div
        data-slot="waitlist-field" data-status={status}
        className={cn("w-full max-w-[400px] [--ticket-ink:white] [--ticket:oklch(0.55_0.22_263)]", className)} {...props}
      />
    </WaitlistFieldContext.Provider>
  );
}

type WaitlistFieldPaperProps = Omit<React.ComponentProps<"div">, "children"> & {
  /** What is on the outside of the paper, once it is folded. */
  ticket: React.ReactNode;
  /** The input and the button. */
  children: React.ReactNode;
  classNames?: ClassNames<"form">;
};

/** The strip of paper. The input and button are on the inside, the ticket is on the outside. */
function WaitlistFieldPaper({ ref, ticket, className, classNames, children, ...props }: WaitlistFieldPaperProps) {
  const { status, submit, input } = useWaitlistField();
  const calm = useReducedMotion();
  const joined = status === "joined";
  const [folded, setFolded] = React.useState(false); // true from the first crease until it is flat again
  const [closed, setClosed] = React.useState(false);
  const fold = useMotionValue(0);
  const punch = useMotionValue(0);
  const form = React.useRef<HTMLFormElement>(null);
  const paper = React.useRef<HTMLDivElement>(null);
  React.useImperativeHandle(ref, () => paper.current!, []);
  const was = React.useRef(joined);

  if (joined && !folded) setFolded(true);
  React.useEffect(() => {
    if (was.current === joined) return;
    was.current = joined;
    const at = (seconds: number) => (calm ? 0 : seconds);
    let live = true;
    (async () => {
      if (joined) {
        await animate(fold, 1, { duration: at(1.05), ease: "linear" });
        if (!live) return;
        setClosed(true);
        // The input is gone, so move on to the ticket. Screen readers then read the place in line.
        if (document.activeElement === document.body) paper.current?.focus({ preventScroll: true });
        animate(punch, 6, { duration: at(0.3), ease: EASE });
      } else {
        await animate(punch, 0, { duration: at(0.15) });
        if (!live) return;
        setClosed(false);
        await animate(fold, 0, { duration: at(0.95), ease: "linear" });
        if (!live) return;
        setFolded(false);
      }
    })();
    return () => { live = false; };
  }, [joined, calm, fold, punch, input]);

  // Flat again: carry on typing.
  const wasFolded = React.useRef(folded);
  React.useEffect(() => {
    if (wasFolded.current && !folded) input.current?.focus({ preventScroll: true });
    wasFolded.current = folded;
  }, [folded, input]);

  // Each side has its own part of the fold, so one starts just before the other.
  const left = useTransform(fold, [0, 0.82], [0, 180], { ease: easeFold });
  const right = useTransform(fold, [0.18, 1], [0, -180], { ease: easeFold });
  const corner = useTransform(fold, [0.6, 1], [0, 12]); // the creases become the ticket's round corners
  const outer = useTransform(fold, [0, 0.5], [16, 0]); // the ends of the paper turn square, to meet in the middle
  const middle = useTransform(corner, (r) => `inset(0 25% round ${r}px)`);
  const holes = useTransform(punch, (r) => `radial-gradient(circle at 59% 0, transparent ${r}px, #000 ${r + 0.5}px) top / 100% 51% no-repeat, radial-gradient(circle at 59% 100%, transparent ${r}px, #000 ${r + 0.5}px) bottom / 100% 51% no-repeat`);
  return (
    <div ref={paper} tabIndex={-1} role="group" data-slot="waitlist-field-paper" className={cn("relative h-16 outline-none perspective-[1100px]", className)} {...props}>
      <motion.form
        ref={form} data-slot="waitlist-field-paper-form" noValidate inert={folded}
        onSubmit={(e) => { e.preventDefault(); submit(); }}
        className={cn("absolute inset-0 flex items-center gap-2 rounded-2xl border bg-card p-2 pl-5 text-card-foreground transition-[box-shadow] has-[input:focus-visible]:ring-[3px] has-[input:focus-visible]:ring-ring/50", classNames?.form, closed && "invisible")}
        style={{ clipPath: folded ? middle : "none" }}
      >
        {children}
      </motion.form>
      {folded && (
        <motion.div className="absolute inset-0 transform-3d" style={closed ? { mask: holes } : undefined}>
          <Flap side="left" turn={left} corner={corner} outer={outer} form={form}>{ticket}</Flap>
          <Flap side="right" turn={right} corner={corner} outer={outer} form={form}>{ticket}</Flap>
        </motion.div>
      )}
    </div>
  );
}

const easeFold = (t: number) => (1 - Math.cos(Math.PI * t)) / 2;

/** A quarter of the paper. Its inside is a picture of the form, its outside is half of the ticket. */
function Flap({ side, turn, corner, outer, form, children }: {
  side: "left" | "right"; turn: MotionValue<number>; corner: MotionValue<number>; outer: MotionValue<number>; form: React.RefObject<HTMLFormElement | null>; children: React.ReactNode;
}) {
  const inside = React.useRef<HTMLDivElement>(null);
  const isLeft = side === "left";
  const shade = useTransform(turn, (a) => Math.sin((Math.abs(a) * Math.PI) / 180) * 0.22);
  const ends = (l: number, r: number) => `${l}px ${r}px ${r}px ${l}px`;
  const front = useTransform(outer, (o) => (isLeft ? ends(o, 0) : ends(0, o)));
  const behind = useTransform(() => (isLeft ? ends(corner.get(), outer.get()) : ends(outer.get(), corner.get()))); // seen from behind, so the other way round
  React.useLayoutEffect(() => {
    const copy = form.current?.cloneNode(true) as HTMLElement | undefined;
    if (!copy || !inside.current) return;
    copy.style.clipPath = "none"; copy.style.borderRadius = "inherit"; copy.style.width = "400%"; copy.style[isLeft ? "right" : "left"] = "auto";
    copy.classList.remove("invisible");
    copy.querySelectorAll("[id]").forEach((el) => el.removeAttribute("id"));
    inside.current.replaceChildren(copy);
  }, [form, isLeft]);
  return (
    <motion.div className={cn("absolute inset-y-0 w-1/4 transform-3d", isLeft ? "left-0 origin-right" : "right-0 origin-left")} style={{ rotateY: turn }}>
      <motion.div aria-hidden inert className="absolute inset-0 overflow-hidden backface-hidden" style={{ borderRadius: front }}>
        <div ref={inside} className="absolute inset-0 rounded-[inherit]" />
        <motion.span className="absolute inset-0 bg-black" style={{ opacity: shade }} />
      </motion.div>
      <motion.div aria-hidden={!isLeft} className="absolute inset-0 rotate-y-180 overflow-hidden bg-(--ticket) text-(--ticket-ink) backface-hidden" style={{ borderRadius: behind }}>
        {/* The whole ticket, twice as wide as this half. */}
        <div className={cn("absolute inset-y-0 w-[200%]", isLeft ? "left-0" : "right-0")}>{children}</div>
        <motion.span className="absolute inset-0 bg-black" style={{ opacity: shade }} />
      </motion.div>
    </motion.div>
  );
}

function WaitlistFieldInput({ ref, className, onChange, ...props }: Omit<React.ComponentProps<"input">, "value" | "type">) {
  const { email, setEmail, input, error, noteId, status, words } = useWaitlistField();
  React.useImperativeHandle(ref, () => input.current!, [input]);
  return (
    <input
      ref={input} type="email" autoComplete="email" inputMode="email" aria-label={words.email} placeholder={words.placeholder}
      aria-invalid={error !== null} aria-describedby={noteId} readOnly={status === "sending"}
      data-slot="waitlist-field-input" value={email}
      onChange={(e) => { setEmail(e.target.value); onChange?.(e); }}
      className={cn("h-full min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground", className)}
      {...props}
    />
  );
}

/** The submit button. A light passes over it while the email is being saved. */
function WaitlistFieldButton({ className, classNames, children, ...props }: React.ComponentProps<"button"> & { classNames?: ClassNames<"light"> }) {
  const { status, words } = useWaitlistField();
  const calm = useReducedMotion();
  const sending = status === "sending";
  return (
    <button
      type="submit" aria-disabled={sending} data-slot="waitlist-field-button"
      className={cn("relative h-full shrink-0 cursor-pointer overflow-hidden rounded-xl bg-primary px-5 text-[15px] font-medium text-primary-foreground outline-none transition-opacity focus-visible:ring-[3px] focus-visible:ring-ring/50", sending && calm && "opacity-60", className)}
      {...props}
    >
      {children === undefined ? words.join : children}
      {sending && !calm && (
        <motion.span
          data-slot="waitlist-field-button-light" aria-hidden className={cn("absolute inset-y-0 left-0 w-full bg-linear-to-r from-transparent via-primary-foreground/45 to-transparent", classNames?.light)}
          initial={{ x: "-100%" }} animate={{ x: "100%" }} transition={{ duration: 0.9, ease: "easeInOut", repeat: Infinity }}
        />
      )}
    </button>
  );
}

/** The face of the ticket: what you put in, a perforation, and a stub. */
function WaitlistFieldTicket({ stub, className, classNames, children, ...props }: React.ComponentProps<"div"> & { stub?: React.ReactNode; classNames?: ClassNames<"main" | "stub"> }) {
  return (
    <div data-slot="waitlist-field-ticket" className={cn("flex h-full items-center text-[13px] font-medium whitespace-nowrap", className)} {...props}>
      <div data-slot="waitlist-field-ticket-main" className={cn("flex h-full w-[68%] items-center justify-center", classNames?.main)}>{children}</div>
      <div data-slot="waitlist-field-ticket-stub" className={cn("flex h-full w-[32%] items-center justify-center border-l-2 border-dotted border-current/50", classNames?.stub)}>{stub}</div>
    </div>
  );
}

/** Your place in line. The last few people ahead of you roll by as the ticket closes. */
function WaitlistFieldPlace({ className, ...props }: Omit<React.ComponentProps<typeof RollingNumber>, "value">) {
  const { place } = useWaitlistField();
  const [ahead, setAhead] = React.useState(4);
  React.useEffect(() => { const t = setTimeout(() => setAhead(0), 550); return () => clearTimeout(t); }, []);
  return <RollingNumber data-slot="waitlist-field-place" value={place + ahead} className={cn("text-[28px] font-semibold tracking-tight", className)} {...props} />;
}

type WaitlistFieldNoteProps = React.ComponentProps<"div"> & {
  /** Shown once the person is on the list. */
  joined?: React.ReactNode | ((email: string, place: number) => React.ReactNode);
  classNames?: ClassNames<"text" | "error">;
};

/** The line below. Shows its children, then an error or the `joined` text in the same place. */
function WaitlistFieldNote({ joined, className, classNames, children, ...props }: WaitlistFieldNoteProps) {
  const { status, error, email, place, noteId } = useWaitlistField();
  const key = error ? "error" : status === "joined" ? "joined" : "idle";
  return (
    <div id={noteId} role="status" data-slot="waitlist-field-note" className={cn("mt-2 flex min-h-11 items-center justify-center text-center text-[15px] text-muted-foreground", className)} {...props}>
      <motion.div
        key={key} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4, delay: key === "joined" ? 0.7 : 0 }}
        data-slot={error ? "waitlist-field-note-error" : "waitlist-field-note-text"}
        className={cn("min-w-0", classNames?.text, error && "text-[color-mix(in_oklab,var(--destructive)_85%,var(--foreground))]", error && classNames?.error)}
      >
        {error ?? (key === "joined" ? (typeof joined === "function" ? joined(email, place) : joined) : children)}
      </motion.div>
    </div>
  );
}

/** Unfolds the paper again, to use another email. */
function WaitlistFieldReset({ className, onClick, ...props }: React.ComponentProps<"button">) {
  const { reset } = useWaitlistField();
  return (
    <button
      type="button" data-slot="waitlist-field-reset" onClick={(e) => { onClick?.(e); if (!e.defaultPrevented) reset(); }}
      className={cn("min-h-11 cursor-pointer rounded-md font-medium text-foreground underline decoration-current/30 underline-offset-4 outline-none hover:decoration-current focus-visible:ring-[3px] focus-visible:ring-ring/50", className)}
      {...props}
    />
  );
}

const WaitlistField = Object.assign(WaitlistFieldRoot, {
  Paper: WaitlistFieldPaper,
  Input: WaitlistFieldInput,
  Button: WaitlistFieldButton,
  Ticket: WaitlistFieldTicket,
  Place: WaitlistFieldPlace,
  Note: WaitlistFieldNote,
  Reset: WaitlistFieldReset,
});

export {
  WaitlistField, WaitlistFieldPaper, WaitlistFieldInput, WaitlistFieldButton, WaitlistFieldTicket, WaitlistFieldPlace, WaitlistFieldNote, WaitlistFieldReset,
  type WaitlistFieldLabels,
};

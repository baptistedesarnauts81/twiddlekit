"use client";

import * as React from "react";
import { animate, motion, useMotionValue, useReducedMotion, useSpring, useTransform, type MotionValue } from "motion/react";

import { cn } from "@/lib/utils";
import { withLabels, write, type ClassNames, type Label } from "@/registry/default/lib/twiddlekit";

type StepFormLabels = {
  back: string;
  next: string;
  /** In place of `next` at the last question. */
  finish: string;
  /** What is wrong with an answer: there is none, or it isn't valid. `message` is the browser's own text, in the browser's language. */
  missing: Label<{ message: string }>;
  invalid: Label<{ message: string }>;
  /** The line, for screen readers. */
  progress: string;
};
const LABELS: StepFormLabels = { back: "Back", next: "Next", finish: "Finish", missing: "{message}", invalid: "{message}", progress: "Progress" };

type StepFormContextValue = {
  /** The question being asked. Equal to `count` when all are answered. */
  at: number;
  count: number;
  setCount: (count: number) => void;
  /** Follows `at` smoothly, for anything that slides along. */
  slide: MotionValue<number>;
  /** True when the question being asked has a valid answer. */
  answered: boolean;
  error: string | null;
  errorId: string;
  next: () => void;
  back: () => void;
  steps: React.RefObject<HTMLDivElement | null>;
  words: StepFormLabels;
};
const StepFormContext = React.createContext<StepFormContextValue | null>(null);

function useStepForm() {
  const context = React.useContext(StepFormContext);
  if (!context) throw new Error("StepForm parts must be placed inside <StepForm>.");
  return context;
}

const EASE = [0.45, 0, 0.15, 1] as [number, number, number, number];

type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

type StepFormProps = Omit<React.ComponentProps<"form">, "onSubmit"> & {
  /** Called once, after the last answer. */
  onComplete?: (answers: FormData) => void;
  /** Called with the number of the question that comes up, from 0. */
  onStepChange?: (step: number) => void;
  labels?: Partial<StepFormLabels>;
};

/**
 * A form that asks one question at a time. It is one real `<form>`: answers stay when you go back,
 * and the browser's own rules, such as `required` and `type="email"`, are checked at each step.
 * The line's colour is one CSS variable: `className="[--step:var(--primary)]"`.
 */
function StepFormRoot({ ref, onComplete, onStepChange, labels, className, children, onInput, ...props }: StepFormProps) {
  const [at, setAt] = React.useState(0);
  const [count, setCount] = React.useState(0);
  const [answered, setAnswered] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const calm = useReducedMotion();
  const form = React.useRef<HTMLFormElement>(null);
  React.useImperativeHandle(ref, () => form.current!, []);
  const steps = React.useRef<HTMLDivElement>(null);
  const slide = useMotionValue(0);
  const moved = React.useRef(false);
  const words = withLabels(LABELS, labels);

  const fields = React.useCallback(() => [...(steps.current?.children[at]?.querySelectorAll<Field>("input, textarea, select") ?? [])], [at]);
  const check = React.useCallback(() => {
    const all = fields();
    const filled = all.some((field) => (field instanceof HTMLInputElement && (field.type === "radio" || field.type === "checkbox") ? field.checked : field.value.trim() !== ""));
    setAnswered(filled && all.every((field) => field.validity.valid));
  }, [fields]);

  React.useEffect(() => {
    const look = requestAnimationFrame(check);
    if (calm) slide.jump(at);
    const run = calm ? null : animate(slide, at, { duration: 0.65, ease: EASE });
    if (moved.current) { // not on the first render, so the page doesn't scroll to the form
      const target = fields().find((field) => !(field instanceof HTMLInputElement) || field.type !== "radio" || field.checked) ?? fields()[0];
      (target ?? steps.current?.children[at] as HTMLElement | undefined)?.focus({ preventScroll: true });
    }
    return () => { cancelAnimationFrame(look); run?.stop(); };
  }, [at, calm, slide, check, fields]);

  const go = (to: number) => { moved.current = true; setError(null); setAt(to); onStepChange?.(to); };
  const next = () => {
    if (at >= count) return;
    const wrong = fields().find((field) => !field.checkValidity());
    if (wrong) {
      const { validationMessage: message, validity } = wrong;
      // A message of your own, from `setCustomValidity`, is shown as it is.
      setError(validity.customError ? message : write(validity.valueMissing ? words.missing : words.invalid, { message }));
      wrong.focus({ preventScroll: true });
      return;
    }
    if (at === count - 1 && form.current) onComplete?.(new FormData(form.current));
    go(at + 1);
  };
  const context: StepFormContextValue = { at, count, setCount, slide, answered, error, errorId: React.useId(), next, back: () => { if (at > 0) go(at - 1); }, steps, words };
  return (
    <StepFormContext.Provider value={context}>
      <form
        ref={form} noValidate data-slot="step-form"
        onSubmit={(e) => { e.preventDefault(); next(); }}
        onInput={(e) => { onInput?.(e); setError(null); check(); }}
        className={cn("w-full max-w-[380px] rounded-3xl border bg-card p-6 text-card-foreground [--step:var(--visitor)]", className)}
        {...props}
      >
        {children}
      </form>
    </StepFormContext.Provider>
  );
}

/* ---------- the line ---------- */

/**
 * An elastic line from one mark to the next. A good answer stretches it most of the way, thinner as it gets longer,
 * and "next" lets it slide home. After the last answer it bends into a tick.
 */
function StepFormProgress({ ref, className, classNames, ...props }: Omit<React.ComponentProps<"div">, "children"> & { classNames?: ClassNames<"line" | "marks"> }) {
  const { at, count, answered, words } = useStepForm();
  const calm = useReducedMotion();
  const finished = count > 0 && at >= count;
  const box = React.useRef<HTMLDivElement>(null);
  React.useImperativeHandle(ref, () => box.current!, []);
  const [width, setWidth] = React.useState(0);
  React.useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  // Anchor: what is done, in steps. Tip: where the front end of the line is. Neither overshoots.
  const goal = at + (answered && !finished ? 0.62 : 0.12);
  const anchor = useSpring(0, { stiffness: 90, damping: 19 });
  const tip = useSpring(0, { stiffness: 210, damping: 29 });
  const bend = useMotionValue(0);
  React.useEffect(() => {
    if (calm) { anchor.jump(at); tip.jump(goal); } else { anchor.set(at); tip.set(goal); }
  }, [at, goal, calm, anchor, tip]);
  React.useEffect(() => {
    if (calm) { bend.jump(finished ? 1 : 0); return; }
    const run = animate(bend, finished ? 1 : 0, { duration: finished ? 0.9 : 0.5, delay: finished ? 0.35 : 0, ease: EASE });
    return () => run.stop();
  }, [finished, calm, bend]);

  const steps = Math.max(1, count), middle = 14;
  const line = useTransform([anchor, tip, bend], ([a, t, b]: number[]) => {
    const end = Math.max(3, Math.min(1, t / steps) * (width - 3)), pull = Math.min(1, Math.max(0, t - a));
    // Three points: they lie on the line, or on a tick above the words in `Done`.
    const from = [[3, middle], [3 + (end - 3) * 0.34, middle], [end, middle]], to = [[width / 2 - 15, middle + 31], [width / 2 - 4, middle + 42], [width / 2 + 17, middle + 18]];
    const [p, q, r] = from.map(([x, y], i) => [x + (to[i][0] - x) * b, y + (to[i][1] - y) * b]);
    // An elastic keeps its volume: the longer it's pulled, the thinner it gets.
    const thick = (6 - 3 * pull) * (1 - b) + 6 * b;
    return { d: `M${p[0]} ${p[1]}L${q[0]} ${q[1]}L${r[0]} ${r[1]}`, thick };
  });
  const d = useTransform(line, (l) => l.d), strokeWidth = useTransform(line, (l) => l.thick);
  const rail = useTransform(bend, [0, 0.4], [1, 0]);
  return (
    <div
      ref={box} data-slot="step-form-progress" role="progressbar" aria-label={words.progress} aria-valuemin={0} aria-valuemax={count} aria-valuenow={Math.min(at, count)}
      className={cn("h-7 w-full text-(--step)", className)} {...props}
    >
      {width > 0 && count > 0 && (
        <svg width={width} height="28" className="block overflow-visible" aria-hidden>
          <motion.g data-slot="step-form-progress-marks" style={{ opacity: rail }} className={cn("fill-foreground/15", classNames?.marks)}>
            {Array.from({ length: count }, (_, i) => <circle key={i} cx={3 + ((i + 1) / count) * (width - 6)} cy={middle} r="2.5" />)}
          </motion.g>
          <motion.path data-slot="step-form-progress-line" className={classNames?.line} d={d} strokeWidth={strokeWidth} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </div>
  );
}

/* ---------- questions ---------- */

const PlaceContext = React.createContext(0);

/** Holds the questions, each in a `Step`, and at the end `Done`. As high as the tallest one, so nothing around it moves. */
function StepFormSteps({ ref, className, children, ...props }: React.ComponentProps<"div">) {
  const { steps, setCount } = useStepForm();
  React.useImperativeHandle(ref, () => steps.current!, [steps]);
  const all = React.Children.toArray(children);
  // Done has no fields of its own to ask for, so it is counted out by what is on the page.
  React.useLayoutEffect(() => { setCount(steps.current!.querySelectorAll(":scope > :has(> [data-slot=step-form-step])").length); }, [all.length, setCount, steps]);
  return (
    <div ref={steps} data-slot="step-form-steps" className={cn("-mx-6 mt-5 grid overflow-x-clip", className)} {...props}>
      {all.map((child, i) => <PlaceContext.Provider key={i} value={i}>{child}</PlaceContext.Provider>)}
    </div>
  );
}

/** `page` is the box that slides, with the room at both sides. It matches the padding of the form. */
type StepFormPageProps = React.ComponentProps<"div"> & { classNames?: ClassNames<"page"> };

function Page({ classNames, ...props }: StepFormPageProps & { "data-slot": string }) {
  const { at, slide } = useStepForm();
  const i = React.useContext(PlaceContext);
  const away = useTransform(slide, (s) => i - s);
  const x = useTransform(away, (a) => `${Math.max(-1, Math.min(1, a)) * 100}%`);
  const opacity = useTransform(away, (a) => Math.max(0, 1 - Math.abs(a) * 1.15));
  return (
    <motion.div data-slot="step-form-page" className={cn("col-start-1 row-start-1 min-w-0 px-6 outline-none", classNames?.page)} tabIndex={-1} inert={at !== i} style={{ x, opacity }}>
      <div {...props} />
    </motion.div>
  );
}

/** One question with its field. */
function StepFormStep(props: StepFormPageProps) {
  return <Page data-slot="step-form-step" {...props} />;
}

/** Comes after the last question. The line ends up here as a tick, in the room at the top. */
function StepFormDone({ className, ...props }: StepFormPageProps) {
  return <Page data-slot="step-form-done" className={cn("pt-14 text-center text-[15px] leading-normal text-muted-foreground", className)} {...props} />;
}

/** The question. Give it the `htmlFor` of its field. */
function StepFormQuestion({ className, ...props }: React.ComponentProps<"label">) {
  return <label data-slot="step-form-question" className={cn("block text-[23px] font-semibold leading-tight tracking-tight", className)} {...props} />;
}

function StepFormHint({ className, ...props }: React.ComponentProps<"p">) {
  return <p data-slot="step-form-hint" className={cn("mt-1.5 text-[15px] leading-normal text-muted-foreground", className)} {...props} />;
}

/** A text field. Any other field works too, as long as it has a `name`. */
function StepFormInput({ className, ...props }: React.ComponentProps<"input">) {
  const { error, errorId, at } = useStepForm();
  const place = React.useContext(PlaceContext);
  const wrong = error !== null && at === place;
  return (
    <input
      data-slot="step-form-input" aria-invalid={wrong || undefined} aria-describedby={wrong ? errorId : undefined}
      className={cn("mt-4 h-12 w-full rounded-xl border bg-transparent px-4 text-[17px] outline-none transition-[border-color,box-shadow] placeholder:text-muted-foreground/70 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30 aria-invalid:border-destructive aria-invalid:ring-destructive/20", className)}
      {...props}
    />
  );
}

type StepFormChoicesProps = Omit<React.ComponentProps<"div">, "children" | "onChange"> & {
  name: string;
  options: { value: string; label: React.ReactNode }[];
  /** What the choice is about, for screen readers. */
  label: string;
  required?: boolean;
  defaultValue?: string;
  classNames?: ClassNames<"choice">;
};

/** Answers to pick from. A tap also goes on to the next question; the arrow keys only choose. */
function StepFormChoices({ name, options, label, required = true, defaultValue, className, classNames, ...props }: StepFormChoicesProps) {
  const { next, at } = useStepForm();
  const place = React.useContext(PlaceContext);
  // Someone may press "next" before the tap does.
  const latest = React.useRef(() => {});
  React.useEffect(() => { latest.current = () => { if (at === place) next(); }; });
  const timer = React.useRef<ReturnType<typeof setTimeout>>(undefined);
  React.useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <div data-slot="step-form-choices" role="radiogroup" aria-label={label} className={cn("mt-4 grid grid-cols-2 gap-2", className)} {...props}>
      {options.map((option) => (
        <label
          key={option.value} data-slot="step-form-choices-choice"
          className={cn("relative flex h-12 cursor-pointer items-center justify-center rounded-xl border px-3 text-center text-[15px] font-medium transition-colors duration-300 hover:border-foreground/30 has-checked:border-(--step) has-checked:bg-(--step)/10 has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50", classNames?.choice)}
        >
          <input
            type="radio" name={name} value={option.value} required={required} defaultChecked={option.value === defaultValue} className="absolute inset-0 size-full cursor-pointer opacity-0"
            onClick={(e) => { // the keyboard sends clicks too, but without a position
              if (!e.clientX && !e.clientY) return;
              clearTimeout(timer.current);
              timer.current = setTimeout(() => latest.current(), 420);
            }}
          />
          {option.label}
        </label>
      ))}
    </div>
  );
}

/* ---------- buttons ---------- */

/** A row for the buttons, with room above it for up to two lines on what is wrong with an answer. */
function StepFormFooter({ className, classNames, children, ...props }: React.ComponentProps<"div"> & { classNames?: ClassNames<"error" | "buttons"> }) {
  const { at, count, error, errorId } = useStepForm();
  const finished = count > 0 && at >= count;
  return (
    <div data-slot="step-form-footer" inert={finished} className={cn("transition-opacity duration-500", finished && "opacity-0", className)} {...props}>
      <p id={errorId} data-slot="step-form-footer-error" role="alert" className={cn("flex h-12 items-center text-sm leading-tight text-[color-mix(in_oklab,var(--destructive)_85%,var(--foreground))] transition-opacity duration-300", classNames?.error, !error && "opacity-0")}>{error}</p>
      <div data-slot="step-form-footer-buttons" className={cn("flex justify-between gap-2", classNames?.buttons)}>{children}</div>
    </div>
  );
}

function StepFormBack({ className, children, onClick, ...props }: React.ComponentProps<"button">) {
  const { at, back, words } = useStepForm();
  return (
    <button
      type="button" data-slot="step-form-back" onClick={(e) => { onClick?.(e); if (!e.defaultPrevented) back(); }} inert={at === 0}
      className={cn("h-11 cursor-pointer rounded-xl px-4 text-[15px] font-medium text-muted-foreground outline-none transition-[opacity,color] duration-300 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50", at === 0 && "opacity-0", className)}
      {...props}
    >
      {children === undefined ? words.back : children}
    </button>
  );
}

/** Goes on, if the answer is fine. Enter does the same. */
function StepFormNext({ className, children, last, ...props }: React.ComponentProps<"button"> & { /** In place of the children at the last question. */ last?: React.ReactNode }) {
  const { at, count, words } = useStepForm();
  return (
    <button
      type="submit" data-slot="step-form-next"
      className={cn("h-11 min-w-24 cursor-pointer rounded-xl bg-primary px-5 text-[15px] font-medium text-primary-foreground outline-none transition-opacity hover:opacity-90 focus-visible:ring-[3px] focus-visible:ring-ring/50", className)}
      {...props}
    >
      {count > 0 && at >= count - 1 ? last ?? words.finish : children === undefined ? words.next : children}
    </button>
  );
}

const StepForm = Object.assign(StepFormRoot, {
  Progress: StepFormProgress,
  Steps: StepFormSteps,
  Step: StepFormStep,
  Question: StepFormQuestion,
  Hint: StepFormHint,
  Input: StepFormInput,
  Choices: StepFormChoices,
  Done: StepFormDone,
  Footer: StepFormFooter,
  Back: StepFormBack,
  Next: StepFormNext,
});

export {
  StepForm, StepFormProgress, StepFormSteps, StepFormStep, StepFormQuestion, StepFormHint, StepFormInput, StepFormChoices, StepFormDone,
  StepFormFooter, StepFormBack, StepFormNext, type StepFormLabels,
};

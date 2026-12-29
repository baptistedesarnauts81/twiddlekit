"use client";

import * as React from "react";
import { useMotionValue, useMotionValueEvent, useReducedMotion, type MotionValue } from "motion/react";

import { cn } from "@/lib/utils";
import { withLabels, write, type ClassNames, type Label } from "@/registry/default/lib/twiddlekit";
import { RollingNumber } from "@/registry/default/ui/rolling-number";

type Plan = {
  name: string;
  /** What it costs, or a text such as "Let's talk". */
  price: number | string;
  /** What it adds to the plan before it. */
  features: string[];
};
/** The texts the telescope writes. */
type PlanTelescopeLabels = {
  /** Under the price: before someone picks a feature, once the plan has all they picked, and while it doesn't. */
  hint: string;
  covered: Label<{ plan: string; count: number }>;
  missing: Label<{ plan: string; feature: string; count: number }>;
  /** On the button. */
  choose: Label<{ plan: string }>;
  /** For screen readers: the plans, and a feature with the plan it comes with. */
  plans: string;
  feature: Label<{ plan: string; feature: string }>;
};
const LABELS: PlanTelescopeLabels = {
  hint: "Pull, or tap what you need",
  covered: ({ plan, count }) => (count === 1 ? `${plan} has what you need` : `${plan} has ${count === 2 ? "both" : `all ${count}`} things you need`),
  missing: ({ plan, feature, count }) => (count === 1 ? `${feature} comes with ${plan}` : `${count} of them come with ${plan}`),
  choose: "Choose {plan}", plans: "Plans", feature: "{feature}, comes with {plan}",
};

type PlanTelescopeContextValue = {
  plans: Plan[];
  at: number;
  /** How far it is out right now, in plans. It ends up at `at`. */
  far: MotionValue<number>;
  /** Stops it from going there by itself, for as long as a hand has it. */
  hold: (on: boolean) => void;
  go: (plan: number) => void;
  needs: string[];
  /** Picks a feature, or takes it back. The telescope goes to the first plan that has all of them. */
  need: (feature: string) => void;
  /** The first plan with everything that is picked. */
  enough: number;
  words: PlanTelescopeLabels;
  locale?: string;
  format?: Intl.NumberFormatOptions;
};
const PlanTelescopeContext = React.createContext<PlanTelescopeContextValue | null>(null);

function usePlanTelescope() {
  const context = React.useContext(PlanTelescopeContext);
  if (!context) throw new Error("PlanTelescope parts must be placed inside <PlanTelescope>.");
  return context;
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const PACE = 11; // how fast a section slides, a spring that never goes past

type PlanTelescopeProps = React.ComponentProps<"div"> & {
  /** From the smallest to the biggest. Each has everything the one before it has. */
  plans: Plan[];
  /** The name of the plan it is pulled out to. Set it together with `onPlanChange` to control it yourself. */
  plan?: string;
  defaultPlan?: string;
  onPlanChange?: (plan: string) => void;
  /** Called with the features someone picked. */
  onNeedsChange?: (features: string[]) => void;
  locale?: string;
  /** Any `Intl.NumberFormat` options, such as `{ style: "currency", currency: "EUR" }`. */
  format?: Intl.NumberFormatOptions;
  labels?: Partial<PlanTelescopeLabels>;
};

/** Plans as a telescope: a bigger one is pulled out further. Pull it by hand, or tap the features you need and it comes out just far enough. */
function PlanTelescopeRoot({ plans, plan, defaultPlan, onPlanChange, onNeedsChange, locale, format, labels, className, children, ...props }: PlanTelescopeProps) {
  const [own, setOwn] = React.useState(defaultPlan ?? plans[0]?.name);
  const [picked, setPicked] = React.useState<string[]>([]);
  const at = Math.max(0, plans.findIndex((one) => one.name === (plan ?? own)));
  const far = useMotionValue(at), calm = useReducedMotion() ?? false;
  const held = React.useRef(false), wake = React.useRef(() => {});
  const planOf = (feature: string) => plans.findIndex((one) => one.features.includes(feature));
  const needs = picked.filter((feature) => planOf(feature) >= 0); // the plans can change

  React.useEffect(() => {
    let frame = 0, last = 0, speed = 0;
    const loop = (time: number) => {
      frame = 0;
      if (held.current) { speed = 0; return; }
      const dt = clamp((time - last) / 1000, 0, 0.034), now = far.get();
      last = time;
      speed += ((at - now) * PACE * PACE - 2 * PACE * speed) * dt;
      const next = now + speed * dt, there = calm || (Math.abs(at - next) < 0.001 && Math.abs(speed) < 0.01);
      far.set(there ? at : next);
      if (!there) frame = requestAnimationFrame(loop);
    };
    wake.current = () => { if (!frame) { last = performance.now(); frame = requestAnimationFrame(loop); } };
    wake.current();
    return () => { cancelAnimationFrame(frame); wake.current = () => {}; };
  }, [at, calm, far]);

  const go = (to: number) => { if (to !== at && plans[to]) { setOwn(plans[to].name); onPlanChange?.(plans[to].name); } };
  const context: PlanTelescopeContextValue = {
    plans, at, far, go, needs, hold: (on) => { held.current = on; if (!on) wake.current(); }, enough: Math.max(0, ...needs.map(planOf)), locale, format, words: withLabels(LABELS, labels),
    need: (feature) => {
      const next = needs.includes(feature) ? needs.filter((one) => one !== feature) : [...needs, feature];
      setPicked(next); onNeedsChange?.(next);
      if (next.length) go(Math.max(0, ...next.map(planOf)));
    },
  };
  return (
    <PlanTelescopeContext.Provider value={context}>
      <div data-slot="plan-telescope" data-plan={plans[at]?.name} className={cn("w-full max-w-[360px] rounded-3xl border bg-card p-6 text-card-foreground max-[359px]:p-4 [--plan:var(--visitor)]", className)} {...props}>
        {children}
      </div>
    </PlanTelescopeContext.Provider>
  );
}

/** Cents only when there are some, and the currency has them. */
const priceFormat = (price: number, format?: Intl.NumberFormatOptions): Intl.NumberFormatOptions => ({ style: "currency", currency: "USD", ...(Math.abs(price - Math.round(price)) < 0.005 && format?.notation !== "compact" ? { minimumFractionDigits: 0 } : {}), ...format });

/* ---------- words ---------- */

/** What the plan costs. The numbers roll as it comes out. Put what it is for behind it as children, such as "a month". */
function PlanTelescopePrice({ className, classNames, children, ...props }: React.ComponentProps<"p"> & { classNames?: ClassNames<"amount" | "digit" | "symbol"> }) {
  const { plans, at, locale, format } = usePlanTelescope();
  const price = plans[at]?.price ?? 0;
  return (
    <p data-slot="plan-telescope-price" className={cn("flex items-baseline gap-1.5 text-muted-foreground", className)} {...props}>
      {typeof price === "number"
        ? <><RollingNumber data-slot="plan-telescope-amount" value={price} locale={locale} format={priceFormat(price, format)} classNames={{ digit: classNames?.digit, symbol: classNames?.symbol }} className={cn("text-5xl leading-tight font-semibold tracking-tight text-foreground", classNames?.amount)} />{children}</>
        : <span data-slot="plan-telescope-amount" className={cn("text-[2.25rem] leading-[calc(3rem*1.25)] font-semibold tracking-tight text-foreground", classNames?.amount)}>{price}</span>}
    </p>
  );
}

/** Whether the plan has what someone picked, and else which one does. Change the texts with `labels`. */
function PlanTelescopeNote({ className, ...props }: Omit<React.ComponentProps<"p">, "children">) {
  const { plans, at, needs, enough, words } = usePlanTelescope();
  const missing = needs.filter((feature) => !plans.slice(0, at + 1).some((one) => one.features.includes(feature)));
  const text = !needs.length ? (plans.length > 1 ? words.hint : "\u00a0")
    : missing.length ? write(words.missing, { plan: plans[enough].name, feature: missing[0], count: missing.length })
    : write(words.covered, { plan: plans[at].name, count: needs.length });
  return <p data-slot="plan-telescope-note" role="status" className={cn("truncate text-[15px] leading-7 text-muted-foreground", className)} {...props}>{text}</p>;
}

/** A button for the plan it is pulled out to. Children replace the text. */
function PlanTelescopeAction({ className, children, ...props }: React.ComponentProps<"button">) {
  const { plans, at, words } = usePlanTelescope();
  return (
    <button
      type="button" data-slot="plan-telescope-action"
      className={cn("mt-3 h-12 w-full cursor-pointer truncate rounded-2xl bg-primary px-4 text-[15px] font-medium text-primary-foreground outline-none transition-opacity hover:opacity-90 focus-visible:ring-[3px] focus-visible:ring-ring/50", className)} {...props}
    >
      {children ?? write(words.choose, { plan: plans[at]?.name ?? "" })}
    </button>
  );
}

/* ---------- the telescope ---------- */

const UNDER = 10; // px a section reaches under the one before it
/** How many px each of those that are still inside shows of itself. */
const peekOf = (plans: number) => Math.min(4, 9 / Math.max(1, plans - 1));

/** How far section `i` is out, from 0 to 1. The first one always is, and each waits for the one before it. */
const outOf = (i: number, far: number) => (i ? clamp(far - i + 1, 0, 1) : 1);
/** The section at the end, where the grip is, and the first one that still has to come out. */
const tipOf = (far: number) => Math.max(0, Math.ceil(far - 0.0005));
const nextOf = (far: number, plans: number) => Math.min(plans - 1, Math.floor(far + 0.0005) + 1);
/** What of a section is to be seen: all, a part, or nothing yet. */
const placeOf = (i: number, far: number, plans: number) => ({ out: outOf(i, far).toFixed(4), tip: i === tipOf(far), next: i === nextOf(far, plans), inside: i > nextOf(far, plans) });

/** Every section is a little narrower than the one before it, and lighter. */
const deep = (i: number, plans: number): React.CSSProperties => { const inset = Math.min(4, 12 / Math.max(1, plans - 1)) * i; return { top: inset, bottom: inset, ["--deep" as string]: i }; };
const TONE = "bg-[color-mix(in_oklab,var(--foreground)_calc(100%-var(--deep)*13%),var(--card))]";

type PlanTelescopeTubeProps = Omit<React.ComponentProps<"div">, "children"> & {
  /** `plan` is the place of a plan with its name, `section` the tube that slides over it. */
  classNames?: ClassNames<"plan" | "section" | "name" | "price" | "grip">;
};

/** The telescope itself, one section for each plan. Pull it to the side from anywhere, or press a plan. A swipe up or down still scrolls the page. */
function PlanTelescopeTube({ ref, className, classNames, ...props }: PlanTelescopeTubeProps) {
  const { plans, at, go, far, hold, words, locale, format } = usePlanTelescope();
  const tube = React.useRef<HTMLDivElement>(null);
  React.useImperativeHandle(ref, () => tube.current!, []);
  const [start] = React.useState(at);
  const pull = React.useRef<{ pointer: number; x: number; zoom: number; ends: number[]; from: number; going: boolean; last: number; time: number; speed: number } | null>(null);
  const dragged = React.useRef(false);
  const [held, setHeld] = React.useState(false), peek = peekOf(plans.length);

  React.useLayoutEffect(() => {
    const element = tube.current!;
    const draw = (now: number) => {
      element.querySelectorAll<HTMLElement>("[data-place]").forEach((place, i) => {
        const { out, ...is } = placeOf(i, now, plans.length);
        place.style.setProperty("--out", out);
        for (const [key, on] of Object.entries(is)) place.toggleAttribute(`data-${key}`, on);
      });
    };
    draw(far.get());
    return far.on("change", draw);
  }, [far, plans]);

  const drop = (e: React.PointerEvent) => {
    const held = pull.current;
    if (held?.pointer !== e.pointerId) return;
    pull.current = null; setHeld(false);
    if (!held.going) return;
    // Let go in a swing, it slides on to the next one.
    const swing = e.timeStamp - held.time < 80 ? clamp(held.speed / 900, -0.6, 0.6) : 0;
    go(clamp(Math.round(far.get() + swing), 0, plans.length - 1));
    hold(false);
  };

  return (
    <div
      ref={tube} dir="ltr" data-slot="plan-telescope-tube" role="radiogroup" aria-label={words.plans} data-held={held || undefined}
      className={cn("group/tube @container relative isolate mt-4 flex h-15 cursor-grab touch-pan-y rounded-2xl bg-foreground/6 select-none data-held:cursor-grabbing", className)} {...props}
      onPointerDown={(e) => {
        props.onPointerDown?.(e);
        if (pull.current?.going) return; // a second finger
        dragged.current = false;
        if (e.defaultPrevented || (e.pointerType === "mouse" && e.button) || plans.length < 2) return;
        const box = tube.current!, ends = [...box.querySelectorAll<HTMLElement>("[data-place]")].map((place) => place.offsetLeft + place.offsetWidth);
        pull.current = { pointer: e.pointerId, x: e.clientX, zoom: box.getBoundingClientRect().width / box.offsetWidth || 1, ends, from: endAt(far.get(), ends), going: false, last: e.clientX, time: e.timeStamp, speed: 0 };
      }}
      onPointerMove={(e) => {
        props.onPointerMove?.(e);
        const now = pull.current;
        if (now?.pointer !== e.pointerId) return;
        if (e.pointerType === "mouse" && !e.buttons) { drop(e); return; }
        const by = (e.clientX - now.x) / now.zoom;
        if (!now.going) {
          if (Math.abs(by) < 4) return;
          now.going = dragged.current = true; setHeld(true); hold(true);
          e.currentTarget.setPointerCapture(e.pointerId);
        }
        now.speed = now.speed * 0.6 + ((e.clientX - now.last) / now.zoom / Math.max(0.004, (e.timeStamp - now.time) / 1000)) * 0.4;
        now.last = e.clientX; now.time = e.timeStamp;
        far.set(farAt(now.from + by, now.ends));
        go(Math.round(far.get()));
      }}
      onPointerUp={(e) => { props.onPointerUp?.(e); drop(e); }}
      onPointerCancel={(e) => { props.onPointerCancel?.(e); if (pull.current?.pointer === e.pointerId) dragged.current = false; drop(e); }}
      onClickCapture={(e) => { props.onClickCapture?.(e); if (dragged.current && e.detail) { e.preventDefault(); e.stopPropagation(); } dragged.current = false; }}
    >
      {plans.map((plan, i) => {
        const first = placeOf(i, start, plans.length), price = typeof plan.price === "number" ? new Intl.NumberFormat(locale ?? "en-US", priceFormat(plan.price, format)).format(plan.price) : plan.price;
        const words = (tone?: string) => (
          <span className={cn("flex h-full min-w-0 flex-col justify-center pr-2 pl-2.5 text-left @3xs:pr-3 @2xs:pl-3 @xs:pr-4 @xs:pl-4", tone)}>
            <span data-slot="plan-telescope-name" className={cn("truncate text-[13px] leading-5 font-medium @max-[232px]:text-xs @max-[232px]:leading-5 @xs:text-sm", classNames?.name)}>{plan.name}</span>
            <span data-slot="plan-telescope-section-price" className={cn("truncate text-xs leading-4 tabular-nums opacity-75", classNames?.price)}>{price}</span>
          </span>
        );
        return (
          <div key={i} data-place={i} data-tip={first.tip ? "" : undefined} data-next={first.next ? "" : undefined} data-inside={first.inside ? "" : undefined} className="group/place relative min-w-0 flex-auto" style={{ ["--out" as string]: first.out }}>
            <button
              type="button" role="radio" aria-checked={i === at} tabIndex={i === at ? 0 : -1} data-slot="plan-telescope-plan" data-plan={i}
              className={cn("peer relative z-20 block h-full w-full cursor-[inherit] rounded-2xl text-muted-foreground outline-none", classNames?.plan)}
              onClick={() => go(i)}
              onKeyDown={(e) => {
                const to = { ArrowRight: at + 1, ArrowDown: at + 1, ArrowLeft: at - 1, ArrowUp: at - 1, Home: 0, End: plans.length - 1 }[e.key];
                if (to === undefined) return;
                e.preventDefault();
                const next = clamp(to, 0, plans.length - 1);
                go(next);
                tube.current?.querySelector<HTMLElement>(`[data-plan="${next}"]`)?.focus();
              }}
            >
              {words()}
            </button>
            {/* The section slides out from under the one before it, name and all. */}
            <span aria-hidden className="pointer-events-none absolute inset-y-0 right-0 overflow-clip" style={{ left: i ? -UNDER : 0, zIndex: 30 + plans.length - i }}>
              <span
                data-slot="plan-telescope-section"
                className={cn("absolute inset-x-0 rounded-r-[10px] text-background group-data-inside/place:invisible", TONE, !i && "rounded-l-2xl", classNames?.section)}
                style={{ ...deep(i, plans.length), paddingLeft: i ? UNDER : 0, transform: `translateX(calc((var(--out) - 1) * (100% - ${UNDER + peek}px)))` }}
              >
                {words()}
              </span>
            </span>
            {/* The ends of those that are still inside. */}
            {plans.slice(i + 1).map((one, k) => (
              <span key={one.name} aria-hidden className={cn("pointer-events-none invisible absolute rounded-r-[5px] group-data-next/place:visible", TONE)} style={{ ...deep(i + 1 + k, plans.length), zIndex: plans.length - k, width: UNDER + peek, left: `calc(var(--out) * (100% - ${peek}px) + ${(k + 1) * peek - UNDER}px)` }} />
            ))}
            {plans.length > 1 && (
              <span aria-hidden data-slot="plan-telescope-grip" className={cn("pointer-events-none invisible absolute top-1/2 left-[calc(var(--out)*100%-6px)] z-50 @3xs:left-[calc(var(--out)*100%-9px)] h-5 w-[3px] -translate-y-1/2 rounded-full bg-background/50 transition-[height,background-color] duration-200 group-hover/tube:h-7 group-hover/tube:bg-background/80 group-data-held/tube:h-7 group-data-held/tube:bg-background group-data-tip/place:visible motion-reduce:transition-none", classNames?.grip)} />
            )}
            <span aria-hidden className="pointer-events-none absolute inset-1 z-50 hidden rounded-xl ring-[3px] ring-ring peer-focus-visible:block" />
          </div>
        );
      })}
    </div>
  );
}

/** Where the end of the telescope is, in px, and back. `ends` are the stops. */
const endAt = (far: number, ends: number[]) => { const i = Math.min(ends.length - 1, Math.floor(far)); return ends[i] + (far - i) * ((ends[i + 1] ?? ends[i]) - ends[i]); };
const farAt = (x: number, ends: number[]) => { for (let i = 1; i < ends.length; i++) if (x < ends[i]) return i - 1 + Math.max(0, (x - ends[i - 1]) / Math.max(1, ends[i] - ends[i - 1])); return ends.length - 1; };

/* ---------- the features ---------- */

type PlanTelescopeFeaturesProps = Omit<React.ComponentProps<"ul">, "children"> & {
  /** `mark` is the circle, `tag` the name of the plan that adds the features below it. */
  classNames?: ClassNames<"group" | "feature" | "mark" | "tag">;
};

/** What each plan adds. The lines tick themselves as the telescope passes them. Tap the ones you need and it comes out just far enough. */
function PlanTelescopeFeatures({ className, classNames, ...props }: PlanTelescopeFeaturesProps) {
  const { plans, at, far, needs, need, words } = usePlanTelescope();
  /** How many features of each plan it has passed. */
  const lit = (now: number) => plans.map((plan, i) => (i ? plan.features.filter((_, k) => now - i + 1 > (k + 0.6) / plan.features.length).length : plan.features.length));
  const [reached, setReached] = React.useState(at);
  // Only drawn again when it passes one, and when it is there.
  useMotionValueEvent(far, "change", (now) => setReached((was) => (Number.isInteger(now) || lit(was).join() !== lit(now).join() ? now : was)));
  const upTo = lit(reached);
  return (
    <ul data-slot="plan-telescope-features" className={cn("mt-3", className)} {...props}>
      {plans.map((plan, i) => (
        <li key={plan.name} data-slot="plan-telescope-group" className={cn("border-foreground/8 py-1.5 not-first:border-t", classNames?.group)}>
          <ul aria-label={plan.name}>
            {plan.features.map((feature, k) => {
              const picked = needs.includes(feature);
              return (
                <li key={feature}>
                  <button
                    type="button" aria-pressed={picked} aria-label={write(words.feature, { feature, plan: plan.name })} onClick={() => need(feature)}
                    data-slot="plan-telescope-feature" data-picked={picked || undefined} data-in={k < (upTo[i] ?? 0) || undefined}
                    className={cn("group/feature flex min-h-8 w-full cursor-pointer items-center gap-2.5 rounded-lg text-left text-[15px] leading-5 text-muted-foreground outline-none transition-colors duration-200 focus-visible:ring-[3px] focus-visible:ring-ring/50 data-in:text-foreground pointer-coarse:min-h-11", classNames?.feature)}
                  >
                    <span data-slot="plan-telescope-mark" className={cn("grid size-[18px] shrink-0 place-items-center rounded-full border border-foreground/25 text-foreground transition-colors duration-200 group-hover/feature:border-(--plan) group-data-picked/feature:border-(--plan) group-data-picked/feature:text-(--plan) group-data-picked/feature:group-data-in/feature:bg-(--plan) group-data-picked/feature:group-data-in/feature:text-white", classNames?.mark)}>
                      <svg viewBox="0 0 10 10" aria-hidden className="size-3 fill-none stroke-current" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M2 5.3 4.2 7.4 8 3" pathLength={1} className="[stroke-dasharray:1_2] [stroke-dashoffset:1.2] transition-[stroke-dashoffset] duration-300 group-data-in/feature:[stroke-dashoffset:0] motion-reduce:transition-none" /></svg>
                    </span>
                    <span className="min-w-0 flex-1 py-0.5">{feature}</span>
                    {i > 0 && !k && <span aria-hidden data-slot="plan-telescope-tag" className={cn("max-w-2/5 shrink-0 truncate text-xs text-muted-foreground", classNames?.tag)}>{plan.name}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </li>
      ))}
    </ul>
  );
}

const PlanTelescope = Object.assign(PlanTelescopeRoot, { Price: PlanTelescopePrice, Note: PlanTelescopeNote, Tube: PlanTelescopeTube, Features: PlanTelescopeFeatures, Action: PlanTelescopeAction });

export { PlanTelescope, PlanTelescopePrice, PlanTelescopeNote, PlanTelescopeTube, PlanTelescopeFeatures, PlanTelescopeAction, type Plan, type PlanTelescopeLabels };

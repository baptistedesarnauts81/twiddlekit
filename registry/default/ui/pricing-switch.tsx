"use client";

import * as React from "react";
import { animate, motion, useMotionValue, useReducedMotion, useTransform, type MotionValue } from "motion/react";

import { cn } from "@/lib/utils";
import { withLabels, type ClassNames } from "@/registry/default/lib/twiddlekit";
import { RollingNumber } from "@/registry/default/ui/rolling-number";

type Period = "monthly" | "yearly";

type PricingSwitchLabels = {
  /** The two periods, beside the switch and for screen readers. */
  monthly: string;
  yearly: string;
};
const LABELS: PricingSwitchLabels = { monthly: "Monthly", yearly: "Yearly" };

type PricingSwitchContextValue = { period: Period; setPeriod: (period: Period) => void; monthsFree: number; words: PricingSwitchLabels };
const PricingSwitchContext = React.createContext<PricingSwitchContextValue | null>(null);

function usePricingSwitch() {
  const context = React.useContext(PricingSwitchContext);
  if (!context) throw new Error("PricingSwitch parts must be placed inside <PricingSwitch>.");
  return context;
}

const EASE = [0.4, 0, 0.1, 1] as [number, number, number, number];

type PricingSwitchProps = React.ComponentProps<"div"> & {
  /** How many of the twelve months a yearly plan gives away. */
  monthsFree?: number;
  /** Set it together with `onPeriodChange` to control it yourself. */
  period?: Period;
  defaultPeriod?: Period;
  onPeriodChange?: (period: Period) => void;
  labels?: Partial<PricingSwitchLabels>;
};

/** Holds the period. Put the control and any number of prices inside, in any layout. */
function PricingSwitchRoot({ monthsFree = 2, period, defaultPeriod = "monthly", onPeriodChange, labels, className, ...props }: PricingSwitchProps) {
  const [own, setOwn] = React.useState(defaultPeriod);
  const shown = period ?? own;
  const context = React.useMemo(() => ({
    period: shown, monthsFree, words: withLabels(LABELS, labels),
    setPeriod: (next: Period) => { if (next !== shown) { setOwn(next); onPeriodChange?.(next); } },
  }), [shown, monthsFree, onPeriodChange, labels]);
  return (
    <PricingSwitchContext.Provider value={context}>
      <div data-slot="pricing-switch" data-period={shown} className={className} {...props} />
    </PricingSwitchContext.Provider>
  );
}

const MONTHS = Array.from({ length: 12 }, (_, i) => i);

/** Where month `i` sits on the track. The first and last are in the middle of the round ends. */
const spot = (i: number) => `(1.25rem + (100% - 2.5rem) * ${i / 11})`;
const dot = "absolute top-1/2 -mt-0.5 -ml-0.5 size-1 rounded-full";

/** A month that is filled in. It lights up as the end of the bar reaches it. */
function Month({ i, year, free, className }: { i: number; year: MotionValue<number>; free: boolean; className?: string }) {
  const opacity = useTransform(year, (t) => Math.max(0, Math.min(1, t * 11 - i + 1)));
  return <motion.i aria-hidden data-slot="pricing-switch-toggle-month" data-free={free} className={cn(dot, free ? "bg-white" : "bg-primary-foreground", className)} style={{ left: `calc${spot(i)}`, opacity }} />;
}

type PricingSwitchToggleProps = Omit<React.ComponentProps<"div">, "children"> & {
  /** `dot` is a month on the empty track and `month` one that is lit. `paid` and `free` are the bars below them. */
  classNames?: ClassNames<"label" | "track" | "dot" | "month" | "paid" | "free">;
};

/** One month, or a whole year: twelve dots that fill up, and the free ones come in green. Click it or drag it. */
function PricingSwitchToggle({ className, classNames, ...props }: PricingSwitchToggleProps) {
  const { period, setPeriod, monthsFree, words } = usePricingSwitch();
  const calm = useReducedMotion();
  const yearly = period === "yearly";
  const year = useMotionValue(yearly ? 1 : 0); // 0 is one month, 1 is all twelve
  const all = useTransform(year, (t) => `inset(0 calc((100% - 2.5rem) * ${1 - t}) 0 0 round 1.25rem)`);
  // The paid months stop early, and what is left of the year shows in green behind them.
  const paid = useTransform(year, (t) => `inset(0 max((100% - 2.5rem) * ${1 - t}, ${monthsFree > 0 ? `100% - ${spot(11.5 - monthsFree)}` : "0px"}) 0 0 round 1.25rem)`);
  const drag = React.useRef<{ x: number; from: number; moved: boolean } | null>(null);
  const dragged = React.useRef(false);

  const settle = React.useCallback((to: number) => {
    if (calm) year.jump(to);
    else animate(year, to, { duration: 0.25 + 0.5 * Math.abs(to - year.get()), ease: EASE });
  }, [calm, year]);
  React.useEffect(() => { if (!drag.current) settle(yearly ? 1 : 0); }, [yearly, settle]);

  const drop = () => {
    const held = drag.current;
    drag.current = null;
    if (held?.moved) settle(yearly ? 1 : 0);
  };
  const label = "min-h-11 cursor-pointer rounded-lg px-1 text-[15px] font-medium transition-colors duration-300 max-[359px]:px-0";
  return (
    <div data-slot="pricing-switch-toggle" className={cn("flex items-center justify-center gap-2 select-none max-[359px]:gap-1", className)} {...props}>
      <button type="button" data-slot="pricing-switch-toggle-label" tabIndex={-1} aria-hidden onClick={() => setPeriod("monthly")} className={cn(label, yearly && "text-muted-foreground", classNames?.label)}>{words.monthly}</button>
      <button
        type="button" data-slot="pricing-switch-toggle-track" role="switch" aria-checked={yearly} aria-label={words.yearly}
        className={cn("relative h-10 max-w-52 min-w-24 flex-1 cursor-pointer touch-pan-y rounded-full bg-muted outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50", classNames?.track)}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          dragged.current = false;
          drag.current = { x: e.clientX, from: year.get(), moved: false };
        }}
        onPointerMove={(e) => {
          const held = drag.current;
          if (!held) return;
          const by = e.clientX - held.x;
          if (!held.moved && Math.abs(by) < 4) return;
          held.moved = dragged.current = true;
          year.stop();
          const at = Math.max(0, Math.min(1, held.from + by / (e.currentTarget.offsetWidth - 40)));
          year.set(at);
          setPeriod(at > 0.5 ? "yearly" : "monthly");
        }}
        onPointerUp={drop} onPointerCancel={drop}
        onClick={(e) => { if (dragged.current && e.detail) { dragged.current = false; return; } setPeriod(yearly ? "monthly" : "yearly"); }}
      >
        {MONTHS.map((i) => <i key={i} data-slot="pricing-switch-toggle-dot" className={cn(dot, "bg-muted-foreground/60", classNames?.dot)} style={{ left: `calc${spot(i)}` }} />)}
        <motion.span data-slot="pricing-switch-toggle-free" aria-hidden className={cn("absolute inset-0 bg-sale", classNames?.free)} style={{ clipPath: all }} />
        <motion.span data-slot="pricing-switch-toggle-paid" aria-hidden className={cn("absolute inset-0 bg-primary", classNames?.paid)} style={{ clipPath: paid }} />
        {MONTHS.map((i) => <Month key={i} i={i} year={year} free={i >= 12 - monthsFree} className={classNames?.month} />)}
      </button>
      <button type="button" data-slot="pricing-switch-toggle-label" tabIndex={-1} aria-hidden onClick={() => setPeriod("yearly")} className={cn(label, !yearly && "text-muted-foreground", classNames?.label)}>{words.yearly}</button>
    </div>
  );
}

type PricingSwitchPriceProps = Omit<React.ComponentProps<typeof RollingNumber>, "value"> & {
  /** Price of a month, paid monthly. */
  monthly: number;
  /** Price of a month, paid yearly. Worked out from `monthsFree` when left out. */
  yearly?: number;
};

/** The price of one month. It rolls when the period changes. */
function PricingSwitchPrice({ monthly, yearly, format, className, ...props }: PricingSwitchPriceProps) {
  const { period, monthsFree } = usePricingSwitch();
  const value = period === "monthly" ? monthly : yearly ?? (monthly * (12 - monthsFree)) / 12;
  const cents = Math.abs(value - Math.round(value)) < 0.005 ? 0 : 2;
  return (
    <RollingNumber
      data-slot="pricing-switch-price" value={value}
      format={{
        style: "currency", currency: "USD",
        minimumFractionDigits: Math.min(cents, format?.maximumFractionDigits ?? cents), maximumFractionDigits: Math.max(cents, format?.minimumFractionDigits ?? cents), ...format,
      }}
      className={cn("text-5xl font-semibold tracking-tight", className)} {...props}
    />
  );
}

/** Holds a text for each period in the same place, so nothing around it moves. */
function PricingSwitchNote({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="pricing-switch-note" className={cn("grid overflow-hidden text-[15px] text-muted-foreground", className)} {...props} />;
}

type PricingSwitchWhenProps = Omit<React.ComponentProps<typeof motion.div>, "animate" | "initial"> & { period: Period };

/** Shown during one of the two periods. */
function PricingSwitchWhen({ period: mine, className, ...props }: PricingSwitchWhenProps) {
  const { period } = usePricingSwitch();
  const calm = useReducedMotion();
  const on = mine === period;
  return (
    <motion.div
      data-slot="pricing-switch-when" aria-hidden={!on} inert={!on}
      className={cn("[grid-area:1/1]", className)}
      initial={false} animate={{ opacity: on ? 1 : 0, y: on || calm ? "0%" : mine === "yearly" ? "100%" : "-100%" }}
      transition={{ duration: calm ? 0 : 0.5, ease: EASE }}
      {...props}
    />
  );
}

const PricingSwitch = Object.assign(PricingSwitchRoot, {
  Toggle: PricingSwitchToggle,
  Price: PricingSwitchPrice,
  Note: PricingSwitchNote,
  When: PricingSwitchWhen,
});

export { PricingSwitch, PricingSwitchToggle, PricingSwitchPrice, PricingSwitchNote, PricingSwitchWhen, type Period, type PricingSwitchLabels };

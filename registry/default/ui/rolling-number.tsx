"use client";

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion, useSpring, useTransform, type MotionValue } from "motion/react";

import { cn } from "@/lib/utils";

const SMOOTH = { duration: 0.35, ease: [0.3, 0, 0.1, 1] as [number, number, number, number] };

type RollingNumberProps = Omit<React.ComponentProps<"span">, "children"> & {
  value: number;
  locale?: string;
  /** Any `Intl.NumberFormat` options, such as `{ style: "currency", currency: "EUR" }`. */
  format?: Intl.NumberFormatOptions;
};

/** A number on wheels. Its digits roll to each new value, everything else stays as it is. */
function RollingNumber({ value, locale = "en-US", format, className, ...props }: RollingNumberProps) {
  const parts = new Intl.NumberFormat(locale, { numberingSystem: "latn", ...format }).formatToParts(value);
  const chars = parts.flatMap(({ type, value: text }) =>
    type === "integer" || type === "fraction" ? [...text].map((char) => ({ char, digit: true })) : [{ char: text, digit: false }]);
  const digits = chars.filter((c) => c.digit).map((c) => c.char).join("");
  const decimals = parts.find((p) => p.type === "fraction")?.value.length ?? 0;
  let seen = 0;
  return (
    <span data-slot="rolling-number" className={cn("inline-flex whitespace-pre tabular-nums", className)} {...props}>
      <span className="sr-only">{parts.map((p) => p.value).join("")}</span>
      <span aria-hidden className="inline-flex leading-[1.2]">
        {/* A wheel has no baseline. This empty text gives the number the one of the words around it. */}
        <span>{"\u200b"}</span>
        <AnimatePresence initial={false}>
          {chars.map(({ char, digit }) => {
            if (digit) {
              seen++;
              const place = digits.length - decimals - seen; // 0 for units, 1 for tens, -1 for tenths
              return <Digit key={`d${place}`} place={place} turns={Number(digits.slice(0, seen))} />;
            }
            const key = seen === 0 ? "before" : seen === digits.length ? "after" : `m${digits.length - decimals - seen}`;
            return (
              <motion.span key={key + char} transition={SMOOTH} initial={{ width: 0, opacity: 0 }} animate={{ width: "auto", opacity: 1 }} exit={{ width: 0, opacity: 0 }}>
                {char}
              </motion.span>
            );
          })}
        </AnimatePresence>
      </span>
    </span>
  );
}

function Digit({ turns, place }: { turns: number; place: number }) {
  const calm = useReducedMotion();
  const stiffness = 150 - Math.min(8, Math.max(0, place)) * 14;
  const wheel = useSpring(turns, { stiffness, damping: 2 * Math.sqrt(stiffness) }); // settles without overshoot
  React.useEffect(() => {
    if (calm) { wheel.jump(turns); return; }
    const now = wheel.get(), gap = turns - now;
    // Skip whole turns, so a wheel never travels more than one turn however big the change.
    if (Math.abs(gap) > 10) wheel.jump(now + Math.sign(gap) * 10 * Math.floor(Math.abs(gap) / 10));
    wheel.set(turns);
  }, [turns, wheel, calm]);
  return (
    <motion.span
      initial={{ width: 0, opacity: 0 }} animate={{ width: "0.62em", opacity: 1 }} exit={{ width: 0, opacity: 0 }} transition={SMOOTH}
      className="relative inline-block h-[1.2em] overflow-hidden [mask-image:linear-gradient(transparent,#000_7%,#000_93%,transparent)]"
    >
      {Array.from({ length: 10 }, (_, n) => <Face key={n} n={n} wheel={wheel} />)}
    </motion.span>
  );
}

function Face({ n, wheel }: { n: number; wheel: MotionValue<number> }) {
  const y = useTransform(wheel, (turns) => {
    const away = (((n - turns) % 10) + 10) % 10;
    return `${(away > 5 ? away - 10 : away) * 100}%`;
  });
  return <motion.span style={{ y }} className="absolute inset-0 grid place-items-center">{n}</motion.span>;
}

export { RollingNumber };

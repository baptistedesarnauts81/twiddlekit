"use client";

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ranges } from "@/components/demos/data";
import { StatCard } from "@/components/ui/stat-card";
import { cn } from "@/lib/utils";

const focus = "outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60";

/** The parts someone can take out of the card, in the order they appear in the code. */
const parts = [["Title", 2], ["Change", 2], ["Value", 1], ["Chart", 1], ["Ranges", 2]] as const;
type PartName = (typeof parts)[number][0];

/** Folds a part away instead of cutting it, so the rest of the card glides into place. */
function Fold({ on, children }: { on: boolean; children: React.ReactNode }) {
  const calm = useReducedMotion();
  const shut = { height: 0, opacity: 0 };
  return (
    <AnimatePresence initial={false}>
      {on && (
        <motion.div className="overflow-hidden" initial={shut} animate={{ height: "auto", opacity: 1 }} exit={shut} transition={{ duration: calm ? 0 : 0.35, ease: [0.3, 0, 0.1, 1] }}>
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default function Parts() {
  const [off, setOff] = React.useState<PartName[]>([]);
  const on = (name: PartName) => !off.includes(name);
  const flip = (name: PartName) => setOff((all) => (all.includes(name) ? all.filter((n) => n !== name) : [...all, name]));
  const line = (name: PartName, indent: number) => (
    <button key={name} type="button" role="switch" aria-checked={on(name)} aria-label={`${name} part`} onClick={() => flip(name)}
      className={cn("group flex h-11 w-full cursor-pointer items-center rounded-xl pr-3 text-left hover:bg-card", focus)} style={{ paddingLeft: `${indent * 1.25 + 0.75}rem` }}>
      <span className={cn("transition-opacity", !on(name) && "line-through opacity-45")}>{`<StatCard.${name} />`}</span>
      <span aria-hidden className={cn("ml-auto h-5 w-8 rounded-full p-0.5 transition-colors", on(name) ? "bg-primary" : "bg-muted-foreground/50")}><span className={cn("block size-4 rounded-full bg-card transition-transform", on(name) && "translate-x-3")} /></span>
    </button>
  );
  const fixed = (text: string, indent: number) => <div className="flex h-9 items-center text-muted-foreground" style={{ paddingLeft: `${indent * 1.25 + 0.75}rem` }}>{text}</div>;
  return (
    <div className="grid min-w-0 overflow-hidden rounded-[28px] bg-muted md:grid-cols-2">
      <div className="p-4 font-mono text-[13px] sm:p-6 sm:text-sm">
        {fixed("<StatCard ranges={ranges}>", 0)}
        {fixed("<StatCard.Header>", 1)}
        {line("Title", 2)}{line("Change", 2)}
        {fixed("</StatCard.Header>", 1)}
        {line("Value", 1)}{line("Chart", 1)}
        {fixed("<StatCard.Footer>", 1)}
        {line("Ranges", 2)}
        {fixed("</StatCard.Footer>", 1)}
        {fixed("</StatCard>", 0)}
      </div>
      <div className="grid min-h-[400px] place-items-center p-4 sm:p-6">
        <StatCard ranges={ranges} defaultRange="30 days" className="border-transparent [--stat:var(--visitor)]">
          <StatCard.Header>
            <div><Fold on={on("Title")}><StatCard.Title>Visitors</StatCard.Title></Fold></div>
            <Fold on={on("Change")}><StatCard.Change /></Fold>
          </StatCard.Header>
          <Fold on={on("Value")}><StatCard.Value /></Fold>
          <Fold on={on("Chart")}><StatCard.Chart /></Fold>
          <StatCard.Footer><Fold on={on("Ranges")}><StatCard.Ranges /></Fold></StatCard.Footer>
        </StatCard>
      </div>
    </div>
  );
}

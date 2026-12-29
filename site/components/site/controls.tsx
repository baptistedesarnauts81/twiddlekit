"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

const focus = "outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60";

export function PushButton({ className, ...props }: React.ComponentProps<"button">) {
  return <button type="button" className={cn("h-11 cursor-pointer rounded-full bg-card px-5 text-[15px] font-medium text-foreground transition-transform duration-150 active:scale-[.97] motion-reduce:transition-none", focus, className)} {...props} />;
}

export function Toggle({ on, onChange, children }: { on: boolean; onChange: (on: boolean) => void; children: React.ReactNode }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className={cn("flex h-11 cursor-pointer items-center gap-3 rounded-full bg-card pl-5 pr-3 text-[15px] font-medium", focus)}>
      {children}
      <span className={cn("flex h-6 w-10 rounded-full p-0.5 transition-colors", on ? "bg-primary" : "bg-muted-foreground/60")}>
        <span className={cn("size-5 rounded-full bg-card transition-transform", on && "translate-x-4")} />
      </span>
    </button>
  );
}

export function Choice<T extends string | number>({ label, items, value, onChange, className }: { label: string; items: readonly (readonly [T, string])[]; value: T; onChange: (value: T) => void; className?: string }) {
  return (
    <div role="group" aria-label={label} className={cn("flex rounded-full bg-card p-1", className)}>
      {items.map(([v, name]) => (
        <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)} className={cn("h-10 flex-1 cursor-pointer whitespace-nowrap rounded-full px-2.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground aria-pressed:bg-primary aria-pressed:text-primary-foreground", focus)}>
          {name}
        </button>
      ))}
    </div>
  );
}

/** A copy button that says so when it worked, and when it did not. */
export function Copy({ text, className, children = "Copy", onCopied }: { text: string | (() => string); className?: string; children?: React.ReactNode; onCopied?: () => void }) {
  const [state, setState] = React.useState<"idle" | "done" | "blocked">("idle");
  React.useEffect(() => {
    if (state === "idle") return;
    const timer = setTimeout(() => setState("idle"), 1800);
    return () => clearTimeout(timer);
  }, [state]);
  return (
    <button
      type="button" className={cn("h-11 shrink-0 cursor-pointer rounded-full px-4 text-sm font-medium transition-colors", focus, className)}
      onClick={() => navigator.clipboard.writeText(typeof text === "string" ? text : text()).then(() => { setState("done"); onCopied?.(); }, () => setState("blocked"))}
    >
      <span aria-live="polite">{state === "done" ? "Copied" : state === "blocked" ? "Select it to copy" : children}</span>
    </button>
  );
}

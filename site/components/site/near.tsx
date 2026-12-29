"use client";

import * as React from "react";
import { useInView } from "motion/react";
import { cn } from "@/lib/utils";

/** Loads what is inside just before it scrolls into view, and keeps its place free until then. */
export function Near({ room, now = false, className, children }: { room: string; now?: boolean; className?: string; children: React.ReactNode }) {
  const box = React.useRef<HTMLDivElement>(null);
  const near = useInView(box, { once: true, margin: "700px 0px" });
  const space = <div aria-hidden className={cn("w-full", room)} />;
  return <div ref={box} className={className}>{now || near ? <React.Suspense fallback={space}>{children}</React.Suspense> : space}</div>;
}

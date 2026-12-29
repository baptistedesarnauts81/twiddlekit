"use client";

import * as React from "react";

export type DemoProps = { /** Show buttons to try the options. */ controls?: boolean };
type Entry = {
  /** Loaded on its own, so a page only carries the components it shows. */
  Demo: React.ComponentType<DemoProps>;
  /** What to do with it, in one short line. */
  hint: string;
  /** Classes for the space the wall keeps free until the demo has loaded, so nothing moves when it arrives. */
  room?: string;
};

export const demos: Record<string, Entry> = {
  globe: { Demo: React.lazy(() => import("./globe")), hint: "Drag it to spin it, or point at a country.", room: "aspect-square max-w-[540px]" },
  "visitor-jar": { Demo: React.lazy(() => import("./visitor-jar")), hint: "Pick someone up and toss them.", room: "h-[420px]" },
  "stat-card": { Demo: React.lazy(() => import("./stat-card")), hint: "Switch the range, or slide along the line.", room: "h-[310px]" },
  "post-lift": { Demo: React.lazy(() => import("./post-lift")), hint: "Slide the window, or pull an edge.", room: "h-[405px]" },
  "theme-switch": { Demo: React.lazy(() => import("./theme-switch")), hint: "Tap it. It changes this site too.", room: "h-40 sm:h-56" },
};

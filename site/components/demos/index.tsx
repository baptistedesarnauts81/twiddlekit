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
  /** Gets the wider place in its row on the wall. */
  wide?: boolean;
};

export const demos: Record<string, Entry> = {
  globe: { Demo: React.lazy(() => import("./globe")), hint: "Drag it to spin it, or point at a country.", room: "aspect-square max-w-[540px]" },
  "visitor-jar": { Demo: React.lazy(() => import("./visitor-jar")), hint: "Pick someone up and toss them.", room: "h-[420px]" },
  "stat-card": { Demo: React.lazy(() => import("./stat-card")), hint: "Switch the range, or slide along the line.", room: "h-[310px]" },
  "post-lift": { Demo: React.lazy(() => import("./post-lift")), hint: "Slide the window, or pull an edge.", room: "h-[405px]" },
  "theme-switch": { Demo: React.lazy(() => import("./theme-switch")), hint: "Tap it. It changes this site too.", room: "h-40 sm:h-56" },
  "tear-ticket": { Demo: React.lazy(() => import("./tear-ticket")), hint: "Pull the stub down, from either side.", room: "h-[428px]" },
  "pricing-switch": { Demo: React.lazy(() => import("./pricing-switch")), hint: "Click the switch or drag it, and watch the months.", room: "h-[215px]" },
  "waitlist-field": { Demo: React.lazy(() => import("./waitlist-field")), hint: "Type any email and join. Nothing is sent.", room: "h-[116px]" },
  "testimonial-pile": { Demo: React.lazy(() => import("./testimonial-pile")), hint: "Flick the top card away, or spread them all out.", room: "h-[264px]" },
  "goal-bar": { Demo: React.lazy(() => import("./goal-bar")), hint: "Add a sale, or run your pointer through the surface.", room: "h-[354px]" },
  "streak-calendar": { Demo: React.lazy(() => import("./streak-calendar")), hint: "Pick what to count, then slide along the year.", room: "h-[424px] sm:h-[325px]", wide: true },
  "flip-dots": { Demo: React.lazy(() => import("./flip-dots")), hint: "Brush over the discs, or add a few followers.", room: "h-[242px] sm:h-[267px]" },
  "string-slider": { Demo: React.lazy(() => import("./string-slider")), hint: "Drag the bead, or pluck the string.", room: "h-[218px]" },
  "setup-checklist": { Demo: React.lazy(() => import("./setup-checklist")), hint: "Finish a step to fold it away. Press it to get it back.", room: "h-[432px]" },
  "step-form": { Demo: React.lazy(() => import("./step-form")), hint: "Answer, and the line stretches. Nothing is sent.", room: "h-[353px]" },
  spotlight: { Demo: React.lazy(() => import("./spotlight")), hint: "Take the tour. The arrow keys work too.", room: "h-[399px]" },
  "welcome-guide": { Demo: React.lazy(() => import("./welcome-guide")), hint: "Type a password and see if it behaves. Nothing is sent.", room: "h-[321px]" },
  "flow-tabs": { Demo: React.lazy(() => import("./flow-tabs")), hint: "Pick a tab, or slide the drop there.", room: "h-[196px]" },
  "toast-stack": { Demo: React.lazy(() => import("./toast-stack")), hint: "Send a few, then flick them away or point at the pile.", room: "h-[380px]" },
  shredder: { Demo: React.lazy(() => import("./shredder")), hint: "Drag something into the slot, or press its bin.", room: "h-[384px]" },
  "file-tray": { Demo: React.lazy(() => import("./file-tray")), hint: "Drop your own files, or toss these. They stay on your device.", room: "h-[380px]" },
};

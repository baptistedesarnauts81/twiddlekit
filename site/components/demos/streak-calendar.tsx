"use client";

import * as React from "react";
import { PushButton } from "@/components/site/controls";
import { FlowTabs } from "@/components/ui/flow-tabs";
import { StreakCalendar } from "@/components/ui/streak-calendar";
import type { DemoProps } from ".";

const DAY = 86400000, TODAY = Date.UTC(2026, 11, 29);
/** A made-up year. `read` gets how long ago a day is, its weekday (0 is Sunday) and some noise from 0 to 1, and gives the day's value. */
const year = (seed: number, read: (ago: number, weekday: number, noise: number) => number) =>
  Array.from({ length: 365 }, (_, i) => {
    const ago = 364 - i, date = new Date(TODAY - ago * DAY);
    const noise = Math.abs(Math.sin(i * 12.9898 + seed) * 43758.5453) % 1;
    return { date: date.toISOString().slice(0, 10), value: ago ? Math.max(0, Math.round(read(ago, date.getUTCDay(), noise))) : 0 };
  });

/** Posts that took off: how long ago, how far they went, and how slowly they faded. */
const posts = [[338, 0.3, 3], [301, 1, 9], [236, 0.4, 5], [221, 0.25, 3], [160, 2.6, 8], [97, 0.5, 4], [71, 0.9, 5], [12, 0.7, 5]];

const examples = {
  // A few long streaks and a holiday.
  Commits: {
    title: "Shipping streak", unit: ["commit", "commits"], add: 1, action: "Commit today", color: "",
    days: year(0, (ago, _, noise) => {
      const busy = 0.45 + 0.4 * Math.sin((364 - ago) / 34);
      const rest = ago > 23 && !(ago > 120 && ago < 162) && (noise > busy + 0.12 || (ago > 224 && ago < 238));
      return ago === 24 || rest ? 0 : 1 + (Math.floor(noise * 41) % 9);
    }),
  },
  // Only days with 1,000 views or more count. Posts take off now and then, and stay busy for a while.
  Views: {
    title: "1,000+ a day", unit: ["view", "views"], add: 1000, action: "Pass 1,000 views", color: "[--streak:oklch(0.62_0.2_300)]",
    days: year(3, (ago, _, noise) => {
      const buzz = posts.reduce((sum, [start, reach, lasts]) => sum + (ago <= start ? reach * Math.exp((ago - start) / lasts) : 0), 0);
      const views = 420 + noise * 740 + buzz * 9000 * (0.6 + noise * 0.8) + (ago < 13 ? 900 : 0);
      return ago === 13 || views < 1000 ? 0 : views;
    }),
  },
  // Opened in spring, slow at first, quiet at weekends.
  Sales: {
    title: "Days with a sale", unit: ["sale", "sales"], add: 1, action: "Make a sale", color: "[--streak:var(--sale)]",
    days: year(7, (ago, weekday, noise) => {
      const grown = 1 - ago / 262, weekend = weekday === 0 || weekday === 6;
      return grown <= 0 || ago === 10 || (ago > 9 && noise > 0.3 + grown * 0.75 - (weekend ? 0.3 : 0)) ? 0 : 1 + noise * grown * (weekend ? 6 : 13);
    }),
  },
  // Three or four a week, with the long one on Sunday.
  Runs: {
    title: "Running", unit: ["km", "km"], add: 5, action: "Go for a run", color: "[--streak:oklch(0.67_0.18_45)]",
    days: year(11, (ago, weekday, noise) => {
      const off = ago === 4 || (ago > 3 && (noise > [0.86, 0.2, 0.7, 0.45, 0.7, 0.15, 0.55][weekday] || (ago > 176 && ago < 199)));
      return off ? 0 : weekday === 0 ? 12 + noise * 10 : 4 + noise * 6;
    }),
  },
} satisfies Record<string, { title: string; unit: [string, string]; add: number; action: string; color: string; days: { date: string; value: number }[] }>;
type Example = keyof typeof examples;
const names = Object.keys(examples) as Example[];

function StreakCalendarDemo({ controls }: DemoProps) {
  const id = React.useId();
  const [name, setName] = React.useState<Example>("Commits");
  const [today, setToday] = React.useState<Partial<Record<Example, number>>>({});
  const { title, unit, add, action, color, days: before } = examples[name], value = today[name] ?? 0;
  const days = React.useMemo(() => before.map((day, i) => (i === 364 ? { ...day, value } : day)), [before, value]);
  return (
    <div className="flex w-full min-w-0 flex-col items-center gap-4">
      <FlowTabs value={name} onValueChange={(next) => setName(next as Example)} className="flex justify-center">
        <FlowTabs.List aria-label="What to count" className="bg-card">
          {names.map((one) => <FlowTabs.Tab key={one} value={one} id={`${id}-${one}`} aria-controls={`${id}-year`} className="px-3 sm:px-4">{one}</FlowTabs.Tab>)}
        </FlowTabs.List>
      </FlowTabs>
      {/* One calendar for all of them, so the days grow and shrink into the next example. */}
      <StreakCalendar role="tabpanel" id={`${id}-year`} aria-labelledby={`${id}-${name}`} days={days} today="2026-12-29" unit={unit as [string, string]} className={`border-transparent ${color}`}>
        <StreakCalendar.Header>
          <StreakCalendar.Title>{title}</StreakCalendar.Title>
          <StreakCalendar.Total />
        </StreakCalendar.Header>
        <StreakCalendar.Count />
        <StreakCalendar.Detail />
        <StreakCalendar.Grid className="[&_canvas]:transition-colors [&_canvas]:duration-500" />
      </StreakCalendar>
      {controls && (
        <div className="flex flex-wrap justify-center gap-2">
          <PushButton onClick={() => setToday((all) => ({ ...all, [name]: value + add }))}>{action}</PushButton>
          <PushButton onClick={() => setToday((all) => ({ ...all, [name]: 0 }))}>Start over</PushButton>
        </div>
      )}
    </div>
  );
}

export default StreakCalendarDemo;

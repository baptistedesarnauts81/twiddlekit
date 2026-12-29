"use client";

import * as React from "react";
import { PushButton } from "@/components/site/controls";
import { StreakCalendar } from "@/components/ui/streak-calendar";
import type { DemoProps } from ".";

// A made-up year with a few long streaks, a holiday, and one that is still going.
const DAY = 86400000, TODAY = Date.UTC(2026, 11, 29);
const year = Array.from({ length: 365 }, (_, i) => {
  const ago = 364 - i, noise = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1, busy = 0.45 + 0.4 * Math.sin(i / 34);
  const rest = ago > 23 && !(ago > 120 && ago < 162) && (noise > busy + 0.12 || (ago > 224 && ago < 238));
  return { date: new Date(TODAY - ago * DAY).toISOString().slice(0, 10), value: ago === 0 || ago === 24 || rest ? 0 : 1 + (Math.floor(noise * 41) % 9) };
});

function StreakCalendarDemo({ controls }: DemoProps) {
  const [days, setDays] = React.useState(year);
  return (
    <div className="flex w-full flex-col items-center gap-5">
      <StreakCalendar days={days} today="2026-12-29" unit={["commit", "commits"]} className="border-transparent">
        <StreakCalendar.Header>
          <StreakCalendar.Title>Shipping streak</StreakCalendar.Title>
          <StreakCalendar.Total />
        </StreakCalendar.Header>
        <StreakCalendar.Count />
        <StreakCalendar.Detail />
        <StreakCalendar.Grid />
      </StreakCalendar>
      {controls && (
        <div className="flex flex-wrap justify-center gap-2">
          <PushButton onClick={() => setDays((all) => all.map((d, i) => (i === 364 ? { ...d, value: d.value + 1 } : d)))}>Commit today</PushButton>
          <PushButton onClick={() => setDays(year)}>Start over</PushButton>
        </div>
      )}
    </div>
  );
}

export default StreakCalendarDemo;

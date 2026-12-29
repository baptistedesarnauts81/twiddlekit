"use client";

import { StreakCalendar } from "@/components/ui/streak-calendar";

// One entry for each day with something on it. Days you leave out are empty.
const days = Array.from({ length: 365 }, (_, i) => ({
  date: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10),
  value: i > 340 || (i * 7) % 11 > 3 ? 1 + ((i * 13) % 6) : 0,
}));

export default function StreakCalendarDemo() {
  return (
    <StreakCalendar days={days} today="2026-12-29" unit={["commit", "commits"]}>
      <StreakCalendar.Header>
        <StreakCalendar.Title>Shipping streak</StreakCalendar.Title>
        <StreakCalendar.Total />
      </StreakCalendar.Header>
      <StreakCalendar.Count />
      <StreakCalendar.Detail />
      <StreakCalendar.Grid />
    </StreakCalendar>
  );
}

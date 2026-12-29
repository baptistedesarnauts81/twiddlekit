"use client";

import * as React from "react";
import { Choice } from "@/components/site/controls";
import { DatePicker, type DateRange } from "@/components/ui/date-picker";
import type { DemoProps } from ".";

const DAY = 86400000;
const never = () => () => {};
/** Today where the visitor is, such as "2026-12-29". Empty until the page runs, because the server can't know it. */
const useToday = () => React.useSyncExternalStore(never, () => { const now = new Date(); return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())).toISOString().slice(0, 10); }, () => "");
const later = (date: string, days: number) => new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);
const between = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);

const Top = () => <DatePicker.Header><DatePicker.Title /><DatePicker.Previous /><DatePicker.Next /></DatePicker.Header>;
type UseProps = { today: string };

function Trip({ today }: UseProps) {
  return (
    <DatePicker mode="range" min={today || undefined} defaultValue={today ? { from: later(today, 4), to: later(today, 13) } : null} className="border-transparent">
      <Top /><DatePicker.Months />
      <DatePicker.Footer><DatePicker.Value>Pick your dates</DatePicker.Value><DatePicker.Length /></DatePicker.Footer>
    </DatePicker>
  );
}

function Deadline({ today }: UseProps) {
  const [day, setDay] = React.useState(today && later(today, 9)), left = day ? between(today, day) : 0;
  return (
    <DatePicker min={today || undefined} value={day || null} onValueChange={setDay} className="border-transparent">
      <Top /><DatePicker.Months />
      <DatePicker.Footer>
        <DatePicker.Value format={{ weekday: "short", month: "short", day: "numeric" }}>Pick a day</DatePicker.Value>
        {day && <span className="text-muted-foreground tabular-nums">{left === 0 ? "Today" : left === 1 ? "Tomorrow" : `In ${left} days`}</span>}
      </DatePicker.Footer>
    </DatePicker>
  );
}

const NIGHT = 94; // dollars
function Stay({ today }: UseProps) {
  const [taken] = React.useState(() => new Set(today ? [2, 3, 11, 12, 13, 14, 22, 23, 24, 33, 34, 35, 36].map((days) => later(today, days)) : []));
  const [stay, setStay] = React.useState<DateRange | null>(today ? { from: later(today, 5), to: later(today, 8) } : null), nights = stay ? between(stay.from, stay.to) : 0;
  return (
    <DatePicker mode="range" min={today || undefined} maxDays={8} disabled={(day) => taken.has(day)} value={stay} onValueChange={setStay} className="border-transparent">
      <Top /><DatePicker.Months />
      <DatePicker.Footer>
        <DatePicker.Value>Pick your nights</DatePicker.Value>
        {stay && <span className="text-muted-foreground tabular-nums">{nights ? `${nights} ${nights === 1 ? "night" : "nights"}, $${nights * NIGHT}` : "Pick the last day"}</span>}
      </DatePicker.Footer>
    </DatePicker>
  );
}

const uses = { Trip, Deadline, Stay };
const names = [["Trip", "Trip"], ["Deadline", "Deadline"], ["Stay", "Booked days"]] as const;

function DatePickerDemo({ controls }: DemoProps) {
  const today = useToday(), [use, setUse] = React.useState<keyof typeof uses>("Trip"), Use = uses[use];
  return (
    <div className="flex w-full min-w-0 flex-col items-center gap-5">
      <Use key={`${use}${today}`} today={today} />
      {controls && <Choice label="What it is used for" items={names} value={use} onChange={setUse} className="w-full max-w-[320px]" />}
    </div>
  );
}

export default DatePickerDemo;

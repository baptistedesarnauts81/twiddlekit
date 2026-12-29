"use client";

import * as React from "react";
import { Choice } from "@/components/site/controls";
import { UsageRunway } from "@/components/ui/usage-runway";

type Example = { title: string; limit: number; format?: Intl.NumberFormatOptions; usage: number[]; from: string; to: string };
const examples = {
  Emails: { title: "Emails", limit: 8000, usage: [212, 348, 391, 402, 377, 164, 141, 366, 429, 418, 397, 402, 188, 153, 421, 446, 433, 409], from: "2026-12-01", to: "2026-12-31" },
  "Ad budget": { title: "Ad budget", limit: 1500, format: { style: "currency", currency: "USD", maximumFractionDigits: 0 }, usage: [38, 41, 36, 44, 52, 47, 39, 43, 40, 45, 58], from: "2026-12-01", to: "2026-12-31" },
  "One week": { title: "API calls", limit: 1000000, format: { notation: "compact", maximumFractionDigits: 1 }, usage: [151000, 238000, 264000], from: "2026-12-28", to: "2027-01-03" },
} satisfies Record<string, Example>;
type Name = keyof typeof examples;
const names = Object.keys(examples).map((name) => [name as Name, name] as const);

function UsageRunwayDemo() {
  const [name, setName] = React.useState<Name>("Emails");
  const [capped, setCapped] = React.useState(false);
  const { title, ...data } = examples[name];
  return (
    <div className="flex w-full min-w-0 flex-col items-center gap-4">
      <UsageRunway key={name} {...data} onValueChange={() => setCapped(false)} className="border-transparent">
        <UsageRunway.Header>
          <UsageRunway.Title>{title}</UsageRunway.Title>
          <UsageRunway.Left />
        </UsageRunway.Header>
        <UsageRunway.Pace>a day</UsageRunway.Pace>
        <UsageRunway.Note />
        <UsageRunway.Chart />
        <UsageRunway.Action onClick={() => setCapped(true)}>{capped ? "Capped" : undefined}</UsageRunway.Action>
      </UsageRunway>
      <Choice label="What is used" items={names} value={name} onChange={(next) => { setName(next); setCapped(false); }} className="w-full max-w-[340px]" />
    </div>
  );
}

export default UsageRunwayDemo;

"use client";

import * as React from "react";
import { Choice, PushButton } from "@/components/site/controls";
import { TrafficRiver } from "@/components/ui/traffic-river";
import type { DemoProps } from ".";

const usd = { style: "currency", currency: "USD", maximumFractionDigits: 0 } as const;
type Example = { title: string; of: string; format?: Intl.NumberFormatOptions; max: number; sources: [label: string, value: number][]; action: string; more: Record<string, number> };
const examples: Record<string, Example> = {
  Visits: { title: "Visitors today", of: "all traffic", max: 7000, sources: [["Newsletter", 310], ["Google", 1240], ["X", 1610], ["Direct", 480], ["Product Hunt", 190]], action: "A post takes off", more: { X: 1900, Direct: 260 } },
  Revenue: { title: "Revenue this month", of: "revenue", format: usd, max: 21000, sources: [["Solo", 3480], ["Team", 6900], ["Studio", 2160], ["Add-ons", 940]], action: "Sell to a studio", more: { Studio: 5200, "Add-ons": 800 } },
  Support: { title: "Questions this week", of: "questions", max: 420, sources: [["Email", 96], ["Chat", 58], ["Discord", 71], ["X", 22]], action: "Something breaks", more: { Chat: 90, X: 66 } },
};
const names = Object.keys(examples).map((name) => [name, name] as const);

function TrafficRiverDemo({ controls }: DemoProps) {
  const [name, setName] = React.useState("Visits");
  const [flood, setFlood] = React.useState(false);
  const { title, of, format, max, sources, action, more } = examples[name];
  return (
    <div className="flex w-full min-w-0 flex-col items-center gap-4">
      {/* One river for all of them, so the old streams run dry while the new ones arrive. */}
      <TrafficRiver sources={sources.map(([label, value]) => ({ label, value: value + (flood ? (more[label] ?? 0) : 0) }))} max={max} format={format} labels={{ biggest: `{source} brings {share} of ${of}`, share: `{share} of ${of}` }} className="border-transparent">
        <TrafficRiver.Title>{title}</TrafficRiver.Title>
        <TrafficRiver.Value />
        <TrafficRiver.Note />
        <TrafficRiver.Map>
          <TrafficRiver.Water />
          <TrafficRiver.Sources />
        </TrafficRiver.Map>
      </TrafficRiver>
      <Choice label="What flows" items={names} value={name} onChange={(next) => { setName(next); setFlood(false); }} className="w-full max-w-[340px]" />
      {controls && <PushButton onClick={() => setFlood(!flood)}>{flood ? "Back to normal" : action}</PushButton>}
    </div>
  );
}

export default TrafficRiverDemo;

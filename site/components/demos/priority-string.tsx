"use client";

import * as React from "react";
import { Choice } from "@/components/site/controls";
import { PriorityString, type PriorityItem } from "@/components/ui/priority-string";
import type { DemoProps } from ".";

type Use = { name: string; now: string; later: string; note: string; limit?: number; format?: Intl.NumberFormatOptions; kept: number; items: PriorityItem[] };
const uses: Record<string, Use> = {
  week: {
    name: "My week", now: "This week", later: "Later", note: "Slide the knot to take on more.", limit: 16, format: { style: "unit", unit: "hour" }, kept: 3,
    items: [
      { id: "export", name: "Fix Safari export", amount: 4 }, { id: "invoice", name: "Send Kim’s invoice", amount: 1 }, { id: "launch", name: "Write launch post", amount: 6 },
      { id: "onboarding", name: "Simpler onboarding", amount: 8 }, { id: "emails", name: "Dark mode emails", amount: 5 }, { id: "photos", name: "New team photos", amount: 3 },
    ],
  },
  budget: {
    name: "Budget", now: "Buy now", later: "Can wait", note: "The most needed first.", limit: 1200, format: { style: "currency", currency: "USD", maximumFractionDigits: 0 }, kept: 2,
    items: [
      { id: "chair", name: "Desk chair", amount: 420 }, { id: "screen", name: "Second screen", amount: 380 }, { id: "lamp", name: "Reading lamp", amount: 90 },
      { id: "desk", name: "Standing desk", amount: 640 }, { id: "headphones", name: "Headphones", amount: 280 }, { id: "plants", name: "A few plants", amount: 60 },
    ],
  },
  version: {
    name: "Launch", now: "In the first version", later: "After the launch", note: "What would people miss?", kept: 3,
    items: [
      { id: "signup", name: "Sign up and log in" }, { id: "projects", name: "Create a project" }, { id: "invite", name: "Invite a teammate" },
      { id: "comments", name: "Comments" }, { id: "csv", name: "Import a spreadsheet" }, { id: "dark", name: "Dark mode" },
    ],
  },
};
const names = Object.entries(uses).map(([id, { name }]) => [id, name] as const);

function PriorityStringDemo({ controls }: DemoProps) {
  const [use, setUse] = React.useState("week"), { now, later, note, limit, format, kept, items } = uses[use], ids = items.map((item) => item.id);
  return (
    <div className="grid w-full max-w-[400px] justify-items-center gap-6">
      <div className="w-full rounded-3xl bg-card px-3 py-5">
        <PriorityString key={use} className="max-w-none" items={items} defaultValue={{ now: ids.slice(0, kept), later: ids.slice(kept) }} limit={limit} format={format} labels={{ now, later }}>
          <PriorityString.Header />
          <PriorityString.List />
          <PriorityString.Note>{note}</PriorityString.Note>
        </PriorityString>
      </div>
      {controls && <Choice label="What to put in order" items={names} value={use} onChange={setUse} className="w-full max-w-[300px]" />}
    </div>
  );
}

export default PriorityStringDemo;

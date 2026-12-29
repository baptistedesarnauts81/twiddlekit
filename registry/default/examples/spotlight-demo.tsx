"use client";

import * as React from "react";
import { Spotlight } from "@/components/ui/spotlight";

const steps = [
  { target: "#tour-new", title: "Start here", text: "Every project begins with this button." },
  { target: "#tour-search", title: "Find anything", text: "Search looks through projects, files and people." },
];

export default function SpotlightDemo() {
  const [open, setOpen] = React.useState(false);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button id="tour-new" className="h-11 rounded-xl border px-4">New project</button>
      <input id="tour-search" placeholder="Search" className="h-11 w-36 rounded-xl border px-4" />
      <button onClick={() => setOpen(true)} className="h-11 rounded-xl px-4 underline">Take the tour</button>
      <Spotlight steps={steps} open={open} onOpenChange={setOpen}>
        <Spotlight.Light />
        <Spotlight.Tip>
          <Spotlight.Text />
          <Spotlight.Footer>
            <Spotlight.Count />
            <Spotlight.Skip />
            <Spotlight.Next />
          </Spotlight.Footer>
        </Spotlight.Tip>
      </Spotlight>
    </div>
  );
}

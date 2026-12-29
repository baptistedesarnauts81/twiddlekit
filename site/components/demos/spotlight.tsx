"use client";

import * as React from "react";
import { Spotlight, type SpotlightStep } from "@/components/ui/spotlight";
import { cn } from "@/lib/utils";

const projects: [name: string, edited: string, color: string][] = [["Spring launch", "Edited today", "bg-visitor"], ["Pricing page", "Edited Sunday", "bg-visitor/50"], ["Newsletter", "Edited 18 Dec", "bg-visitor/25"]];
const team: [initials: string, color: string][] = [["AK", "bg-primary text-primary-foreground"], ["JM", "bg-muted"], ["RS", "bg-visitor text-white"]];

function SpotlightDemo() {
  const [open, setOpen] = React.useState(false);
  const create = React.useRef<HTMLDivElement>(null), search = React.useRef<HTMLDivElement>(null), recent = React.useRef<HTMLDivElement>(null), people = React.useRef<HTMLDivElement>(null);
  const [steps] = React.useState<SpotlightStep[]>(() => [
    { target: create, title: "Start here", text: "Every project begins with this button." },
    { target: search, title: "Find anything", text: "Search looks through projects, files and people at once." },
    { target: recent, title: "Pick up where you left off", text: "The project you touched last is always first." },
    { target: people, title: "Bring your team", text: "Up to five people can join for free." },
  ]);
  return (
    <div className="w-full max-w-[420px]">
      {/* A small picture of an app, to have something to show around. */}
      <div className="rounded-3xl bg-card p-4">
        <div className="flex gap-2">
          <div ref={search} className="flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-xl bg-muted px-3.5 text-[15px] text-muted-foreground">
            <svg viewBox="0 0 16 16" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><circle cx="7" cy="7" r="4.5" /><path d="M10.5 10.5l3.5 3.5" /></svg>Search
          </div>
          <div ref={create} className="grid h-11 place-items-center rounded-xl bg-primary px-4 text-[15px] font-medium text-primary-foreground">New</div>
        </div>
        <div className="mt-4 grid gap-1">
          {projects.map(([name, edited, color], i) => (
            <div key={name} ref={i ? undefined : recent} className="flex items-center gap-3 rounded-xl p-2">
              <span className={cn("size-10 shrink-0 rounded-[10px]", color)} />
              <span className="grid text-[15px] leading-snug"><b className="font-medium">{name}</b><span className="text-sm text-muted-foreground">{edited}</span></span>
            </div>
          ))}
        </div>
        <div className="mt-3 flex items-center justify-between border-t pt-4">
          <span className="text-[15px] text-muted-foreground">3 people here</span>
          <div ref={people} className="flex pl-2">{team.map(([initials, color]) => <span key={initials} className={cn("-ml-2 grid size-9 place-items-center rounded-full border-2 border-card text-xs font-semibold", color)}>{initials}</span>)}</div>
        </div>
      </div>
      <button type="button" onClick={() => setOpen(true)} className="mt-4 h-12 w-full cursor-pointer rounded-full bg-primary font-medium text-primary-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60">Take the tour</button>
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

export default SpotlightDemo;

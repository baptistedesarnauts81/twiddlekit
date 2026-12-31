"use client";

import * as React from "react";
import { demos } from "@/components/demos";
import { kits } from "@/content/kits";
import { items, type Item } from "@/content/library";
import { addCommand, site } from "@/content/site";
import { cn } from "@/lib/utils";
import { Copy } from "./controls";
import { KitFilter } from "./kit-filter";
import { Link } from "./link";
import { Near } from "./near";
import { rearrange } from "./rearrange";
import { countCopy } from "./visits";

const focus = "outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60";

/** Uneven rows, so the wall never looks like a table. It repeats, and a last tile on its own takes the whole row. */
const rhythm = ["lg:col-span-7", "lg:col-span-5", "lg:col-span-5", "lg:col-span-7", "lg:col-span-6", "lg:col-span-6"];
function widthOf(shown: Item[], i: number) {
  if (i === shown.length - 1 && i % 2 === 0) return "lg:col-span-12";
  const other = shown[i % 2 ? i - 1 : i + 1], mine = demos[shown[i].name].wide, theirs = demos[other.name].wide;
  return mine === theirs ? rhythm[i % rhythm.length] : mine ? "lg:col-span-7" : "lg:col-span-5";
}
/** The wall opens with these two, side by side. The others follow in the library's order. */
const opening = ["globe", "post-lift"];
const wall = [...opening.flatMap((name) => items.filter((item) => item.name === name)), ...items.filter((item) => !opening.includes(item.name))];
const inKit = (kit: string) => (kit === "all" ? wall : wall.filter((item) => item.category === kit));
/** With more components than this, visitors can filter the wall by kit. */
const FILTER_FROM = 8;
/** Tiles that can be on the screen right after a change. Their demos are there from the start. */
const IN_VIEW = 4;
const options = [{ id: "all", name: "All", short: "All" }, ...kits];

const loadKit = (kit: string) => Promise.allSettled(inKit(kit).slice(0, IN_VIEW).map((item) => demos[item.name].load()));

function Tile({ item, width, now }: { item: Item; width: string; now: boolean }) {
  const { Demo, hint, room = "h-[360px]" } = demos[item.name];
  const more = site.github ? "Get the code" : "See details";
  return (
    <article data-demo={item.name} className={cn("flex min-w-0 flex-col rounded-[28px] bg-muted p-4 sm:p-6", width)}>
      <Near room={room} now={now} className="grid flex-1 grid-cols-1 place-items-center py-6 lg:py-10"><Demo /></Near>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 px-1">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">{item.title}</h2>
          <p className="text-[15px] text-muted-foreground">{hint}</p>
        </div>
        <div className="flex flex-wrap">
          <Link href={`/components/${item.name}`} aria-label={`${more}: ${item.title}`} className={cn("inline-flex h-11 shrink-0 items-center whitespace-nowrap rounded-full bg-card px-5 text-sm font-medium", focus)}>{more}</Link>
          {site.github && <Copy text={addCommand("npm", item.name)} onCopied={() => countCopy(item.name, "command")} className="hover:bg-card">Copy<span className="max-[359px]:sr-only"> command</span></Copy>}
        </div>
      </div>
    </article>
  );
}

export function Wall() {
  const [kit, setKit] = React.useState("all"); // what the filter says
  const [shown, setShown] = React.useState("all"); // what the wall shows, a moment later
  const grid = React.useRef<HTMLDivElement>(null);
  const latest = React.useRef("all");
  const tiles = inKit(shown);

  const pick = async (next: string) => {
    if (next === latest.current) return;
    latest.current = next;
    setKit(next);
    // Give the new demos a moment to load, so they are part of the change.
    await Promise.race([loadKit(next), new Promise((done) => setTimeout(done, 400))]);
    if (latest.current === next) rearrange(grid.current!, () => setShown(next));
  };

  return (
    <>
      {items.length > FILTER_FROM && (
        <div className="mb-5">
          <KitFilter options={options} value={kit} onPick={pick} onAim={loadKit} />
          <p role="status" className="sr-only">{shown === "all" ? "" : `${tiles.length} components`}</p>
        </div>
      )}
      <div ref={grid} className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5">
        {tiles.map((item, i) => <Tile key={item.name} item={item} width={widthOf(tiles, i)} now={shown === "all" ? i < 2 : i < IN_VIEW} />)}
      </div>
    </>
  );
}

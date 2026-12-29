"use client";

import * as React from "react";
import { demos } from "@/components/demos";
import { addCommand, questions } from "@/content/site";
import { kits } from "@/content/kits";
import { items, type Item } from "@/content/library";
import { cn } from "@/lib/utils";
import { Choice, Copy } from "./controls";
import { Link } from "./link";
import { Near } from "./near";

const Parts = React.lazy(() => import("./parts"));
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
/** With more components than this, visitors can filter the wall by kit. */
const FILTER_FROM = 8;

function Tile({ item, width, first }: { item: Item; width: string; first: boolean }) {
  const { Demo, hint, room = "h-[360px]" } = demos[item.name];
  return (
    <article data-demo={item.name} className={cn("flex min-w-0 flex-col rounded-[28px] bg-muted p-4 sm:p-6", width)}>
      <Near room={room} now={first} className="grid flex-1 place-items-center py-6 lg:py-10"><Demo /></Near>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 px-1">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">{item.title}</h2>
          <p className="text-[15px] text-muted-foreground">{hint}</p>
        </div>
        <div className="flex">
          <Link href={`/components/${item.name}`} aria-label={`${item.title}: code and options`} className={cn("inline-flex h-11 items-center rounded-full bg-card px-5 text-sm font-medium", focus)}>Get the code</Link>
          <Copy text={addCommand("npm", item.name)} className="hover:bg-card">Copy command</Copy>
        </div>
      </div>
    </article>
  );
}

function Wall() {
  const [kit, setKit] = React.useState("all");
  const shown = kit === "all" ? wall : wall.filter((item) => item.category === kit);
  return (
    <>
      {items.length > FILTER_FROM && (
        <div className="-mx-4 mb-5 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <Choice label="Kit" items={[["all", "All"], ...kits.map(({ id, name }) => [id, name] as const)]} value={kit} onChange={setKit} className="w-fit bg-muted" />
        </div>
      )}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5">
        {shown.map((item, i) => <Tile key={item.name} item={item} width={widthOf(shown, i)} first={i < 2} />)}
      </div>
    </>
  );
}

export function HomePage() {
  return (
    <main>
      <div className="mx-auto max-w-[1320px] px-4 sm:px-6">
        <div className="grid gap-6 pb-10 pt-10 sm:pb-12 sm:pt-16 lg:grid-cols-12 lg:items-end">
          <h1 className="text-[clamp(2.75rem,6.4vw,5.25rem)] font-semibold leading-[.98] tracking-[-.045em] lg:col-span-8">UI components made to be twiddled&nbsp;with</h1>
          <p className="max-w-[40ch] text-lg text-muted-foreground lg:col-span-4 lg:pb-2">Go ahead, they all work. Copy the ones you like into your React project with one shadcn command. They&apos;re free.</p>
        </div>
        <Wall />
      </div>
      <section className="mx-auto grid max-w-[1320px] items-center gap-10 px-4 pt-28 sm:px-6 lg:grid-cols-12 lg:gap-6">
        <div className="lg:col-span-4 lg:pr-6">
          <h2 className="text-4xl font-semibold leading-[1.05] tracking-tight">Take out what you don&apos;t need</h2>
          <p className="mt-4 text-[17px] text-muted-foreground">Most components are a handful of small parts. Leave some out, change their order, or put your own in between. Switch a line off to try it.</p>
        </div>
        <Near room="h-[868px] md:h-[484px]" className="min-w-0 lg:col-span-8"><Parts /></Near>
      </section>
      <section className="mx-auto grid max-w-[1320px] gap-10 px-4 pt-28 sm:px-6 lg:grid-cols-12 lg:gap-6">
        <h2 className="text-4xl font-semibold leading-[1.05] tracking-tight lg:col-span-4">Good to know</h2>
        <dl className="grid gap-x-10 gap-y-9 sm:grid-cols-2 lg:col-span-8">
          {questions.map(([q, a]) => <div key={q}><dt className="text-lg font-semibold tracking-tight">{q}</dt><dd className="mt-1.5 text-muted-foreground">{a}</dd></div>)}
        </dl>
      </section>
    </main>
  );
}

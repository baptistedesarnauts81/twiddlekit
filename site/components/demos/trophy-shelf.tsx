"use client";

import * as React from "react";
import { Choice, PushButton } from "@/components/site/controls";
import { TrophyShelf } from "@/components/ui/trophy-shelf";
import type { DemoProps } from ".";

const icon = (d: string) => <svg viewBox="0 0 24 24" fill="currentColor" fillRule="evenodd" aria-hidden><path d={d} /></svg>;
const rocket = icon("M12 1c4 3 5 7 5 11l3 4v5l-5-3H9l-5 3v-5l3-4c0-4 1-8 5-11zm0 7a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4z");
const heart = icon("M12 21C5 16 2 12.5 2 8.5A5 5 0 0 1 12 6.5a5 5 0 0 1 10 2c0 4-3 7.5-10 12.5z");
const star = icon("m12 2 3 6.6 7.2.8-5.4 4.9 1.5 7.1-6.3-3.6-6.3 3.6 1.5-7.1L1.8 9.4 9 8.6z");
const moon = icon("M20 14.5A9 9 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z");
const orange = "oklch(0.7 0.16 60)", red = "oklch(0.64 0.19 20)", purple = "oklch(0.58 0.17 305)", green = "var(--sale)", blue = "var(--visitor)";

type Trophy = { value: string; label: string; detail: string; todo: string; color: string; big?: boolean; face: React.ReactNode };
const few: Trophy[] = [
  { value: "launch", label: "Launch day", detail: "Earned on 2 February", todo: "Ship the first version", color: blue, face: rocket },
  { value: "first", label: "First sale", detail: "Earned on 3 March", todo: "Sell one", color: green, face: "1" },
  { value: "week", label: "Seven days in a row", detail: "Earned on 9 March", todo: "Three days to go", color: orange, face: "7d" },
  { value: "hundred", label: "100 sales", detail: "Earned on 21 June", todo: "12 to go", color: green, big: true, face: "100" },
  { value: "love", label: "First kind email", detail: "Earned on 4 July", todo: "Someone will write", color: red, face: heart },
  { value: "night", label: "Fixed it before midnight", detail: "Earned just now", todo: "Fix a bug the same day", color: purple, face: moon },
  { value: "month", label: "30 days in a row", detail: "Earned just now", todo: "12 days to go", color: orange, face: "30d" },
  { value: "stars", label: "50 stars", detail: "Earned just now", todo: "8 to go", color: blue, face: star },
  { value: "thousand", label: "1,000 sales", detail: "Earned just now", todo: "388 to go", color: green, big: true, face: "1k" },
];
const many = (count: number): Trophy[] => Array.from({ length: count }, (_, i) => ({
  value: `t${i}`, label: `Trophy number ${i + 1}`, detail: "Earned at some point", todo: "Not yet", big: i % 9 === 4,
  color: [green, blue, orange, red, purple][(i * 7 + (i >> 3)) % 5], face: [rocket, heart, star, moon][i % 7] ?? String(i + 1),
}));
const sets = { "9": { all: few, start: 5 }, "30": { all: many(30), start: 21 }, "100": { all: many(100), start: 88 } };
type Size = keyof typeof sets;

function Shelf({ all, start }: { all: Trophy[]; start: number }) {
  const [got, setGot] = React.useState(() => all.slice(0, start).map((t) => t.value));
  const next = all.find((t) => !got.includes(t.value));
  return (
    <>
      <TrophyShelf className="border-transparent max-[430px]:px-4">
        <TrophyShelf.Header>
          <TrophyShelf.Title>Trophies</TrophyShelf.Title>
          <span>{got.length} of {all.length}</span>
        </TrophyShelf.Header>
        <TrophyShelf.Shelves>
          {all.map(({ value, label, detail, todo, color, big, face }) => {
            const earned = got.includes(value);
            return <TrophyShelf.Badge key={value} value={value} label={label} detail={earned ? detail : todo} color={color} big={big} earned={earned} onClick={() => { if (!earned) setGot((g) => [...g, value]); }}>{face}</TrophyShelf.Badge>;
          })}
        </TrophyShelf.Shelves>
        <TrophyShelf.Detail>Point at a trophy to see what it is for. Press an empty one to earn it.</TrophyShelf.Detail>
      </TrophyShelf>
      <div className="flex flex-wrap justify-center gap-2">
        <PushButton onClick={() => (next ? setGot((g) => [...g, next.value]) : setGot(all.slice(0, start).map((t) => t.value)))}>{next ? "Earn the next one" : "Start over"}</PushButton>
        <PushButton disabled={!got.length} onClick={() => setGot((g) => g.slice(0, -1))} className="disabled:cursor-default disabled:opacity-40">Lose one</PushButton>
      </div>
    </>
  );
}

function TrophyShelfDemo({ controls }: DemoProps) {
  const [size, setSize] = React.useState<Size>("9");
  return (
    <div className="flex w-full flex-col items-center gap-5">
      <Shelf key={size} {...sets[size]} />
      {controls && <Choice label="How many" items={[["9", "9 trophies"], ["30", "30"], ["100", "100"]] as const} value={size} onChange={setSize} className="w-full max-w-[300px]" />}
    </div>
  );
}

export default TrophyShelfDemo;

"use client";

import * as React from "react";
import { Choice } from "@/components/site/controls";
import { TeamChairs, type Member } from "@/components/ui/team-chairs";

const people = (names: string) => names.split(", ").map((name): Member => ({ name }));
const first = "Aïcha, Bruno, Clara, Diego, Elena, Farid, Grace, Hugo, Ines, Jonas".split(", "), last = ["Abadi", "Bell", "Cruz", "Diaz"];
const crowd = Array.from({ length: 38 }, (_, i): Member => ({ name: `${first[i % 10]} ${last[(i * 3 + Math.floor(i / 10)) % 4]}` }));
const nobody: Member[] = [];
/** The more people, the lower the price of a seat. */
const examples = {
  Team: { start: 8, max: 100, members: people("Ana Costa, Ben Okafor, Chloé Roy, Dev Patel, Emi Sato"), price: (seats: number) => (seats >= 50 ? 8 : seats >= 20 ? 10 : 12) },
  Company: { start: 60, max: 1000, members: crowd, price: (seats: number) => (seats >= 500 ? 4 : seats >= 100 ? 6 : 8) },
  "New team": { start: 1, max: 25, members: nobody, price: () => 7.5 },
};
type Example = keyof typeof examples;
const names = Object.keys(examples).map((name) => [name as Example, name] as const);

function TeamChairsDemo() {
  const [name, setName] = React.useState<Example>("Team");
  const [seats, setSeats] = React.useState<Partial<Record<Example, number>>>({});
  const { start, ...data } = examples[name];
  return (
    <div className="flex w-full min-w-0 flex-col items-center gap-4">
      {/* One table for all of them, so it grows and shrinks to the next team. */}
      <TeamChairs value={seats[name] ?? start} onValueChange={(next) => setSeats((all) => ({ ...all, [name]: next }))} {...data} className="border-transparent">
        <TeamChairs.Count />
        <TeamChairs.Price>
          a month, <TeamChairs.Each />
        </TeamChairs.Price>
        <TeamChairs.Table />
        <TeamChairs.Footer>
          <TeamChairs.Remove />
          <TeamChairs.Note className="flex-1 text-center" />
          <TeamChairs.Add />
        </TeamChairs.Footer>
      </TeamChairs>
      <Choice label="Who it is for" items={names} value={name} onChange={setName} className="w-full max-w-[340px]" />
    </div>
  );
}

export default TeamChairsDemo;

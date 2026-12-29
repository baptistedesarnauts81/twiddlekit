"use client";

import { TeamChairs } from "@/components/ui/team-chairs";

const members = [{ name: "Ana Costa" }, { name: "Ben Okafor" }, { name: "Chloé Roy" }, { name: "Dev Patel" }, { name: "Emi Sato" }];
const price = (seats: number) => (seats >= 50 ? 8 : seats >= 20 ? 10 : 12);

export default function TeamChairsDemo() {
  return (
    <TeamChairs defaultValue={8} max={100} members={members} price={price}>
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
  );
}

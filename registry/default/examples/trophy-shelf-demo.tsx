"use client";

import { TrophyShelf } from "@/components/ui/trophy-shelf";

const Rocket = () => <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M12 1c4 3 5 7 5 11l3 4v5l-5-3H9l-5 3v-5l3-4c0-4 1-8 5-11zm0 7a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4z" fillRule="evenodd" /></svg>;

export default function TrophyShelfDemo() {
  return (
    <TrophyShelf>
      <TrophyShelf.Header>
        <TrophyShelf.Title>Trophies</TrophyShelf.Title>
        <span>4 of 6</span>
      </TrophyShelf.Header>
      <TrophyShelf.Shelves>
        <TrophyShelf.Badge value="launch" label="Launch day" detail="Earned on 2 February"><Rocket /></TrophyShelf.Badge>
        <TrophyShelf.Badge value="first" label="First sale" detail="Earned on 3 March" color="var(--sale)">1</TrophyShelf.Badge>
        <TrophyShelf.Badge value="week" label="Seven days in a row" detail="Earned on 9 March" color="oklch(0.7 0.16 60)">7d</TrophyShelf.Badge>
        <TrophyShelf.Badge value="hundred" label="100 sales" detail="Earned on 21 June" color="var(--sale)" big>100</TrophyShelf.Badge>
        <TrophyShelf.Badge value="month" label="30 days in a row" detail="12 days to go" earned={false}>30d</TrophyShelf.Badge>
        <TrophyShelf.Badge value="thousand" label="1,000 sales" detail="388 to go" earned={false} big>1k</TrophyShelf.Badge>
      </TrophyShelf.Shelves>
      <TrophyShelf.Detail>Point at a trophy to see what it is for.</TrophyShelf.Detail>
    </TrophyShelf>
  );
}

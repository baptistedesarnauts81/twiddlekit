"use client";

import * as React from "react";
import { Choice } from "@/components/site/controls";
import { TestimonialPile } from "@/components/ui/testimonial-pile";
import type { DemoProps } from ".";

// Made up, as you can tell.
const colors = ["var(--visitor)", "var(--sale)", "oklch(0.72 0.16 65)", "oklch(0.64 0.19 20)", "oklch(0.58 0.17 305)"];
const few: [quote: string, name: string][] = [
  ["I sat on the keyboard and it still shipped.", "Somebody's cat"], ["Finally, a landing page that gets less sun than I do.", "The office cactus"],
  ["I quacked once and the bug was gone.", "A rubber duck"], ["You will be so glad you did this on a Tuesday.", "Future you"],
  ["Ten out of ten. I only count to ten.", "An abacus"], ["It's quiet in here now. I miss the support tickets.", "The inbox"],
];
const many = Array.from({ length: 100 }, (_, i): [string, string] => [`Sample quote number ${i + 1}, to show that a big pile stays smooth.`, `Made-up person ${i + 1}`]);

function TestimonialPileDemo({ controls }: DemoProps) {
  const [size, setSize] = React.useState(6);
  return (
    <div className="flex w-full max-w-[560px] flex-col items-center gap-5">
      <TestimonialPile key={size}>
        <TestimonialPile.Cards>
          {(size === 6 ? few : many).map(([quote, name], i) => (
            <TestimonialPile.Card key={name}>
              <TestimonialPile.Quote>{quote}</TestimonialPile.Quote>
              <TestimonialPile.Author color={colors[i % 5]}>{name}</TestimonialPile.Author>
            </TestimonialPile.Card>
          ))}
        </TestimonialPile.Cards>
        <TestimonialPile.Controls>
          <TestimonialPile.Previous />
          <TestimonialPile.Spread />
          <TestimonialPile.Next />
        </TestimonialPile.Controls>
      </TestimonialPile>
      {controls && <Choice label="Quotes in the pile" items={[[6, "6 quotes"], [100, "100 quotes"]] as const} value={size} onChange={setSize} className="w-full max-w-[300px]" />}
    </div>
  );
}

export default TestimonialPileDemo;

"use client";

import { TestimonialPile } from "@/components/ui/testimonial-pile";

// Made up, as you can tell. Put your own here.
const testimonials = [
  { quote: "I sat on the keyboard and it still shipped.", name: "Somebody's cat", color: "var(--visitor)" },
  { quote: "Finally, a landing page that gets less sun than I do.", name: "The office cactus", color: "var(--sale)" },
  { quote: "I quacked once and the bug was gone.", name: "A rubber duck", color: "oklch(0.72 0.16 65)" },
  { quote: "You will be so glad you did this on a Tuesday.", name: "Future you", color: "oklch(0.64 0.19 20)" },
  { quote: "Ten out of ten. I only count to ten.", name: "An abacus", color: "oklch(0.58 0.17 305)" },
  { quote: "It's quiet in here now. I miss the support tickets.", name: "The inbox", color: "var(--visitor)" },
];

export default function TestimonialPileDemo() {
  return (
    <TestimonialPile>
      <TestimonialPile.Cards>
        {testimonials.map(({ quote, name, color }) => (
          <TestimonialPile.Card key={name}>
            <TestimonialPile.Quote>{quote}</TestimonialPile.Quote>
            <TestimonialPile.Author color={color}>{name}</TestimonialPile.Author>
          </TestimonialPile.Card>
        ))}
      </TestimonialPile.Cards>
      <TestimonialPile.Controls>
        <TestimonialPile.Previous />
        <TestimonialPile.Spread />
        <TestimonialPile.Next />
      </TestimonialPile.Controls>
    </TestimonialPile>
  );
}

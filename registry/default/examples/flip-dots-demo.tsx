"use client";

import { FlipDots } from "@/components/ui/flip-dots";

export default function FlipDotsDemo() {
  return (
    <FlipDots>
      <FlipDots.Header>
        <FlipDots.Title>Followers</FlipDots.Title>
        <span>Goal 2,000</span>
      </FlipDots.Header>
      <FlipDots.Board columns={33}>
        <FlipDots.Number value={1284} />
        <FlipDots.Progress value={1284} max={2000} />
      </FlipDots.Board>
    </FlipDots>
  );
}

"use client";

import { GoalBar } from "@/components/ui/goal-bar";

const usd = { style: "currency", currency: "USD" } as const;

export default function GoalBarDemo() {
  return (
    <GoalBar value={6480} goal={10000} format={usd}>
      <GoalBar.Tank>
        <GoalBar.Title>Monthly revenue</GoalBar.Title>
        <GoalBar.Mark />
        <GoalBar.Mark value={5000} />
        <GoalBar.Footer>
          <GoalBar.Value />
          <GoalBar.Remaining />
        </GoalBar.Footer>
      </GoalBar.Tank>
    </GoalBar>
  );
}

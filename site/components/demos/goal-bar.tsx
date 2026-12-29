"use client";

import * as React from "react";
import { PushButton } from "@/components/site/controls";
import { GoalBar } from "@/components/ui/goal-bar";
import type { DemoProps } from ".";

const usd = { style: "currency", currency: "USD", maximumFractionDigits: 0 } as const;

function GoalBarDemo({ controls }: DemoProps) {
  const [value, setValue] = React.useState(6480);
  return (
    <div className="flex w-full flex-col items-center gap-5">
      <GoalBar value={value} goal={10000} format={usd} className="border-transparent">
        <GoalBar.Tank>
          <GoalBar.Title>Monthly revenue</GoalBar.Title>
          <GoalBar.Mark />
          <GoalBar.Mark value={5000} />
          <GoalBar.Footer><GoalBar.Value /><GoalBar.Remaining /></GoalBar.Footer>
        </GoalBar.Tank>
      </GoalBar>
      <div className="flex flex-wrap justify-center gap-2">
        <PushButton onClick={() => setValue((v) => v + 49)}>+$49</PushButton>
        <PushButton onClick={() => setValue((v) => v + 900)}>+$900</PushButton>
        {controls && <PushButton onClick={() => setValue((v) => Math.max(v, 10000))}>Reach the goal</PushButton>}
        <PushButton onClick={() => setValue(1200)}>Start over</PushButton>
      </div>
    </div>
  );
}

export default GoalBarDemo;

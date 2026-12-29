"use client";

import * as React from "react";
import { Choice, PushButton } from "@/components/site/controls";
import { FlipDots } from "@/components/ui/flip-dots";
import type { DemoProps } from ".";

const looks = { theme: "", night: "-m-2 rounded-xl bg-[#111113] p-2 text-[#f3f23a] [--disc:#2b2b2f]", accent: "text-visitor" };

function FlipDotsDemo({ controls }: DemoProps) {
  const [count, setCount] = React.useState(1284);
  const [look, setLook] = React.useState<keyof typeof looks>("theme");
  const goal = count < 2000 && count >= 1000 ? 2000 : 10 ** Math.max(1, Math.ceil(Math.log10(count + 1)));
  return (
    <div className="flex w-full flex-col items-center gap-5">
      <FlipDots className="border-transparent">
        <FlipDots.Header>
          <FlipDots.Title>Followers</FlipDots.Title>
          <span>Goal {goal.toLocaleString("en-US")}</span>
        </FlipDots.Header>
        <FlipDots.Board className={looks[look]}>
          <FlipDots.Number value={count} />
          <FlipDots.Progress value={count} max={goal} />
        </FlipDots.Board>
      </FlipDots>
      {controls && <Choice label="Look" items={[["theme", "Your theme"], ["night", "Night bus"], ["accent", "Accent"]] as const} value={look} onChange={setLook} className="w-full max-w-[400px]" />}
      <div className="flex flex-wrap justify-center gap-2">
        <PushButton onClick={() => setCount((n) => n + 1)}>+1</PushButton>
        <PushButton onClick={() => setCount((n) => n + 137)}>+137</PushButton>
        {controls && [10, 1284, 128400].map((n) => <PushButton key={n} onClick={() => setCount(n)}>{n.toLocaleString("en-US")}</PushButton>)}
      </div>
    </div>
  );
}

export default FlipDotsDemo;

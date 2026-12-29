"use client";

import * as React from "react";
import { Choice } from "@/components/site/controls";
import { Funnel, type FunnelStep } from "@/components/ui/funnel";

const step = (label: string, value: number): FunnelStep => ({ label, value });
/** Each one leaks somewhere else. */
const examples = {
  Product: { title: "From visit to sale", steps: [step("Visited", 4820), step("Signed up", 1310), step("Started a project", 742), step("Paid", 168)] },
  Shop: { title: "From product to order", steps: [step("Saw a product", 9340), step("Filled a cart", 2890), step("Went to checkout", 2310), step("Ordered", 1040)] },
  Email: { title: "From inbox to seat", steps: [step("Got the email", 12400), step("Opened it", 6170), step("Read the page", 940), step("Booked a seat", 312)] },
  Hiring: { title: "From application to hire", steps: [step("Applied", 386), step("First call", 214), step("Interview", 41), step("Hired", 6)] },
};
type Example = keyof typeof examples;
const names = Object.keys(examples).map((name) => [name as Example, name] as const);

function FunnelDemo() {
  const [name, setName] = React.useState<Example>("Product");
  return (
    <div className="flex w-full min-w-0 flex-col items-center gap-4">
      {/* One funnel for all of them, so the stream flows into its next shape. */}
      <Funnel steps={examples[name].steps} className="border-transparent">
        <Funnel.Title>{examples[name].title}</Funnel.Title>
        <Funnel.Value />
        <Funnel.Note />
        <Funnel.Flow>
          <Funnel.Stream />
          <Funnel.Steps />
          <Funnel.WhatIf />
        </Funnel.Flow>
      </Funnel>
      <Choice label="What to follow" items={names} value={name} onChange={setName} className="w-full max-w-[340px]" />
    </div>
  );
}

export default FunnelDemo;

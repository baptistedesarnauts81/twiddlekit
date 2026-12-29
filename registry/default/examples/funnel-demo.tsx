"use client";

import { Funnel } from "@/components/ui/funnel";

const steps = [
  { label: "Visited", value: 4820 },
  { label: "Signed up", value: 1310 },
  { label: "Started a project", value: 742 },
  { label: "Paid", value: 168 },
];

export default function FunnelDemo() {
  return (
    <Funnel steps={steps}>
      <Funnel.Title>From visit to sale</Funnel.Title>
      <Funnel.Value />
      <Funnel.Note />
      <Funnel.Flow>
        <Funnel.Stream />
        <Funnel.Steps />
        <Funnel.WhatIf />
      </Funnel.Flow>
    </Funnel>
  );
}

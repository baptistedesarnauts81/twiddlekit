"use client";

import { TrafficRiver } from "@/components/ui/traffic-river";

const sources = [
  { label: "Newsletter", value: 310 },
  { label: "Google", value: 1240 },
  { label: "X", value: 1610 },
  { label: "Direct", value: 480 },
  { label: "Product Hunt", value: 190 },
];

export default function TrafficRiverDemo() {
  return (
    <TrafficRiver sources={sources}>
      <TrafficRiver.Title>Visitors today</TrafficRiver.Title>
      <TrafficRiver.Value />
      <TrafficRiver.Note />
      <TrafficRiver.Map>
        <TrafficRiver.Water />
        <TrafficRiver.Sources />
      </TrafficRiver.Map>
    </TrafficRiver>
  );
}

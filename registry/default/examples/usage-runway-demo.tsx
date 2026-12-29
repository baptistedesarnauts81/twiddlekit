"use client";

import { UsageRunway } from "@/components/ui/usage-runway";

// What each day used, up to yesterday.
const usage = [212, 348, 391, 402, 377, 164, 141, 366, 429, 418, 397, 402, 188, 153, 421, 446, 433, 409];

export default function UsageRunwayDemo() {
  return (
    <UsageRunway limit={8000} usage={usage} from="2026-12-01" to="2026-12-31">
      <UsageRunway.Header>
        <UsageRunway.Title>Emails</UsageRunway.Title>
        <UsageRunway.Left />
      </UsageRunway.Header>
      <UsageRunway.Pace>a day</UsageRunway.Pace>
      <UsageRunway.Note />
      <UsageRunway.Chart />
      <UsageRunway.Action />
    </UsageRunway>
  );
}

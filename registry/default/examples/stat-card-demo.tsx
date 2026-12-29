"use client";

import { StatCard } from "@/components/ui/stat-card";

const ranges = [
  {
    label: "Today", value: 584, previous: 402, against: "yesterday",
    points: [19, 0, 0, 29, 48, 29, 78, 49, 127, 98, 58, 49].map((value, i) => ({ label: `${i * 2}:00`, value })),
  },
  {
    label: "7 days", value: 2799, previous: 3391, against: "last week",
    points: [512, 471, 233, 146, 398, 455, 584].map((value, i) => ({ label: `${22 + i} Dec`, value })),
  },
];

export default function StatCardDemo() {
  return (
    <StatCard ranges={ranges}>
      <StatCard.Header>
        <StatCard.Title>Sales</StatCard.Title>
        <StatCard.Change />
      </StatCard.Header>
      <StatCard.Value format={{ style: "currency", currency: "USD" }} />
      <StatCard.Chart />
      <StatCard.Footer>
        <StatCard.Ranges />
      </StatCard.Footer>
    </StatCard>
  );
}

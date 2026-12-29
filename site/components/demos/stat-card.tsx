"use client";

import { StatCard } from "@/components/ui/stat-card";
import { ranges } from "./data";

const StatCardDemo = () => (
  <StatCard ranges={ranges} defaultRange="7 days" className="border-transparent">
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

export default StatCardDemo;

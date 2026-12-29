"use client";

import * as React from "react";
import { Choice } from "@/components/site/controls";
import type { DemoProps } from "./index";
import { PlanTelescope, type Plan } from "@/components/ui/plan-telescope";

const offers: Record<3 | 4, Plan[]> = {
  3: [
    { name: "Starter", price: 9, features: ["3 projects", "Custom domain", "Email support"] },
    { name: "Pro", price: 29, features: ["Unlimited projects", "Remove our badge", "Password pages"] },
    { name: "Team", price: 79, features: ["Shared workspace", "Single sign-on", "Audit log"] },
  ],
  4: [
    { name: "Free", price: 0, features: ["1 website", "7 days of history"] },
    { name: "Solo", price: 12, features: ["5 websites", "Weekly email report"] },
    { name: "Studio", price: 39, features: ["Client dashboards", "Your own logo"] },
    { name: "Enterprise", price: "Let’s talk", features: ["EU data hosting", "Phone support"] },
  ],
};

function PlanTelescopeDemo({ controls }: DemoProps) {
  const [count, setCount] = React.useState<3 | 4>(3);
  const [plan, setPlan] = React.useState(offers[3][0].name), [taken, setTaken] = React.useState<string>();
  return (
    <div className="flex w-full min-w-0 flex-col items-center gap-4">
      <PlanTelescope key={count} plans={offers[count]} plan={plan} onPlanChange={(next) => { setPlan(next); setTaken(undefined); }} className="border-transparent">
        <PlanTelescope.Price>a month</PlanTelescope.Price>
        <PlanTelescope.Note />
        <PlanTelescope.Tube />
        <PlanTelescope.Features />
        <PlanTelescope.Action onClick={() => setTaken(plan)}>{taken === plan ? `${plan} it is` : undefined}</PlanTelescope.Action>
      </PlanTelescope>
      {controls && <Choice label="How many plans" items={[[3, "3 plans"], [4, "4 plans"]]} value={count} onChange={(next) => { setCount(next); setPlan(offers[next][0].name); setTaken(undefined); }} className="w-full max-w-[340px]" />}
    </div>
  );
}

export default PlanTelescopeDemo;

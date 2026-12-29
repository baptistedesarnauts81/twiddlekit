"use client";

import { PlanTelescope } from "@/components/ui/plan-telescope";

const plans = [
  { name: "Starter", price: 9, features: ["3 projects", "Custom domain", "Email support"] },
  { name: "Pro", price: 29, features: ["Unlimited projects", "Remove our badge", "Password pages"] },
  { name: "Team", price: 79, features: ["Shared workspace", "Single sign-on", "Audit log"] },
];

export default function PlanTelescopeDemo() {
  return (
    <PlanTelescope plans={plans} defaultPlan="Starter">
      <PlanTelescope.Price>a month</PlanTelescope.Price>
      <PlanTelescope.Note />
      <PlanTelescope.Tube />
      <PlanTelescope.Features />
      <PlanTelescope.Action />
    </PlanTelescope>
  );
}

"use client";

import { PricingSwitch } from "@/components/ui/pricing-switch";

export default function PricingSwitchDemo() {
  return (
    <PricingSwitch monthsFree={2} className="w-full max-w-[360px] rounded-3xl border bg-card p-6 text-center text-card-foreground">
      <PricingSwitch.Toggle />
      <p className="mt-6 flex items-baseline justify-center gap-1.5">
        <PricingSwitch.Price monthly={30} className="text-6xl" />
        <span className="text-muted-foreground">a month</span>
      </p>
      <PricingSwitch.Note className="mt-1">
        <PricingSwitch.When period="monthly">$360 over a year</PricingSwitch.When>
        <PricingSwitch.When period="yearly">$300 a year, 2 months free</PricingSwitch.When>
      </PricingSwitch.Note>
    </PricingSwitch>
  );
}

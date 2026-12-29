"use client";

import * as React from "react";
import { Choice } from "@/components/site/controls";
import { PricingSwitch } from "@/components/ui/pricing-switch";
import type { DemoProps } from ".";

const plans: [name: string, monthly: number][] = [["Solo", 12], ["Team", 30], ["Studio", 60]];

const OnePlan = () => (
  <PricingSwitch monthsFree={2} className="w-full max-w-[360px] rounded-3xl bg-card p-6 text-center text-card-foreground">
    <PricingSwitch.Toggle />
    <p className="mt-6 flex items-baseline justify-center gap-1.5"><PricingSwitch.Price monthly={30} className="text-6xl" /><span className="text-muted-foreground">a month</span></p>
    <PricingSwitch.Note className="mt-1">
      <PricingSwitch.When period="monthly">$360 over a year</PricingSwitch.When>
      <PricingSwitch.When period="yearly">$300 a year, 2 months free</PricingSwitch.When>
    </PricingSwitch.Note>
  </PricingSwitch>
);

const ThreePlans = () => (
  <PricingSwitch monthsFree={2} className="w-full max-w-[400px]">
    <PricingSwitch.Toggle className="[&_[role=switch]]:bg-card" />
    <div className="mt-5 grid gap-2">
      {plans.map(([name, monthly]) => (
        <div key={name} className="flex items-center justify-between rounded-2xl bg-card px-5 py-3">
          <div>
            <p className="text-[17px] font-medium">{name}</p>
            <PricingSwitch.Note>
              <PricingSwitch.When period="monthly">Paid monthly</PricingSwitch.When>
              <PricingSwitch.When period="yearly">${monthly * 10} a year</PricingSwitch.When>
            </PricingSwitch.Note>
          </div>
          <PricingSwitch.Price monthly={monthly} className="text-4xl" />
        </div>
      ))}
    </div>
  </PricingSwitch>
);

function PricingSwitchDemo({ controls }: DemoProps) {
  const [show, setShow] = React.useState<"one" | "three">("one");
  return (
    <div className="flex w-full flex-col items-center gap-5">
      <div className={controls ? "grid min-h-[330px] w-full place-items-center" : "contents"}>{show === "one" ? <OnePlan /> : <ThreePlans />}</div>
      {controls && <Choice label="Plans" items={[["one", "One plan"], ["three", "Three plans"]] as const} value={show} onChange={setShow} className="w-full max-w-[300px]" />}
    </div>
  );
}

export default PricingSwitchDemo;

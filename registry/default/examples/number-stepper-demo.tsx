"use client";

import { NumberStepper } from "@/components/ui/number-stepper";

export default function NumberStepperDemo() {
  return (
    <NumberStepper defaultValue={8} min={1} max={500} className="w-full max-w-[280px]">
      <NumberStepper.Label>Seats in your plan</NumberStepper.Label>
      <NumberStepper.Field>
        <NumberStepper.Decrease />
        <NumberStepper.Value />
        <NumberStepper.Increase />
      </NumberStepper.Field>
    </NumberStepper>
  );
}

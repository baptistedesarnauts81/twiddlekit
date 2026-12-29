"use client";

import * as React from "react";
import { Choice } from "@/components/site/controls";
import { NumberStepper } from "@/components/ui/number-stepper";
import { RollingNumber } from "@/components/ui/rolling-number";

const usd = { style: "currency", currency: "USD", maximumFractionDigits: 0, minimumFractionDigits: 0 } as const;
const warmth = (degrees: number) => (degrees < 17 ? "Bring a jumper" : degrees < 20 ? "Fresh" : degrees < 22.5 ? "Cosy" : "Warm");
type Example = { label: string; start: number; min: number; max: number; step: number; format?: Intl.NumberFormatOptions; unit?: string; note: (value: number) => React.ReactNode };
const strong = "font-medium text-foreground";
const examples: Record<string, Example> = {
  Seats: { label: "Seats in your plan", start: 8, min: 1, max: 500, step: 1, note: (n) => <><RollingNumber value={n * 12} format={usd} className={strong} /> a month</> },
  Budget: { label: "Ad budget for a month", start: 1250, min: 0, max: 20000, step: 50, format: usd, note: (n) => <><RollingNumber value={Math.round(n / 30)} format={usd} className={strong} /> a day</> },
  Heating: { label: "Living room", start: 20.5, min: 5, max: 30, step: 0.5, unit: "°C", note: (n) => <span className={strong}>{warmth(n)}</span> },
};
const names = Object.keys(examples).map((name) => [name, name] as const);

function NumberStepperDemo() {
  const [name, setName] = React.useState("Seats");
  const [values, setValues] = React.useState<Record<string, number>>({});
  const { label, start, min, max, step, format, unit, note } = examples[name], value = values[name] ?? start;
  return (
    <div className="flex w-full min-w-0 flex-col items-center gap-6">
      {/* One stepper for all of them, so the wheels roll to the next number. */}
      <NumberStepper value={value} onValueChange={(next) => setValues((all) => ({ ...all, [name]: next }))} min={min} max={max} step={step} format={format} className="w-full max-w-[300px]">
        <NumberStepper.Label className="text-center">{label}</NumberStepper.Label>
        <NumberStepper.Field className="border-transparent">
          <NumberStepper.Decrease />
          <NumberStepper.Value>{unit}</NumberStepper.Value>
          <NumberStepper.Increase />
        </NumberStepper.Field>
        <p className="mt-3 text-center text-[15px] leading-6 text-muted-foreground">{note(value)}</p>
      </NumberStepper>
      <Choice label="What to set" items={names} value={name} onChange={setName} className="w-full max-w-[300px]" />
    </div>
  );
}

export default NumberStepperDemo;

"use client";

import { StringSlider } from "@/components/ui/string-slider";

const usd = { style: "currency", currency: "USD", maximumFractionDigits: 0 } as const;

export default function StringSliderDemo() {
  return (
    <StringSlider defaultValue={29} min={0} max={99} format={usd}>
      <StringSlider.Label>Your price</StringSlider.Label>
      <StringSlider.Value>a month</StringSlider.Value>
      <StringSlider.String />
    </StringSlider>
  );
}

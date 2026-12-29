"use client";

import { StringSlider } from "@/components/ui/string-slider";

const StringSliderDemo = () => (
  <StringSlider defaultValue={29} min={0} max={99} format={{ style: "currency", currency: "USD", maximumFractionDigits: 0 }} className="border-transparent">
    <StringSlider.Label>Your price</StringSlider.Label>
    <StringSlider.Value>a month</StringSlider.Value>
    <StringSlider.String />
  </StringSlider>
);

export default StringSliderDemo;

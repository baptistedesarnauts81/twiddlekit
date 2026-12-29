"use client";

import * as React from "react";
import { Choice } from "@/components/site/controls";
import { BeforeAfter } from "@/components/ui/before-after";
import { cn } from "@/lib/utils";

// The shop is made up. The photos in the pictures are both CC0: the raccoon is by Judy Weggelaar (pixnio.com),
// and its "before" is the same photo with its colours taken down. The coffee is by Rachel Michetti (scikit-image).
const examples = {
  shop: { name: "Redesign", files: ["shop-then", "shop-now"], labels: ["Before", "After"], about: ["A coffee shop's website from 2004", "The same shop's website now"] },
  orders: { name: "Dark mode", files: ["orders-light", "orders-dark"], labels: ["Light", "Dark"], about: ["The shop's dashboard in light mode", "The same dashboard in dark mode"] },
  raccoon: { name: "Photo", files: ["raccoon-before", "raccoon-after"], labels: ["Before", "After"], about: ["A raccoon in dull colours", "The same photo in full colour"] },
};
type Example = keyof typeof examples;
const names = Object.keys(examples) as Example[];

function BeforeAfterDemo() {
  const [shown, setShown] = React.useState<Example>("shop");
  // All of them stay on the page, so one fades into the next while the curtain hangs still.
  const side = (i: 0 | 1) => names.map((name) => {
    const { files, labels, about } = examples[name], fade = cn("transition-opacity duration-500 motion-reduce:transition-none", name !== shown && "opacity-0");
    return (
      <React.Fragment key={name}>
        <img src={`/demos/${files[i]}.webp`} alt={name === shown ? about[i] : ""} draggable={false} className={cn("absolute inset-0", fade)} />
        <BeforeAfter.Label aria-hidden={name !== shown} className={cn("text-xs sm:text-sm", fade)}>{labels[i]}</BeforeAfter.Label>
      </React.Fragment>
    );
  });
  return (
    <div className="flex w-full max-w-[720px] flex-col items-center gap-5">
      <BeforeAfter defaultValue={56} labels={{ name: `${examples[shown].name}, before and after` }}>
        <BeforeAfter.After>{side(1)}</BeforeAfter.After>
        <BeforeAfter.Before>{side(0)}</BeforeAfter.Before>
        <BeforeAfter.Grip />
      </BeforeAfter>
      <Choice label="Pictures" items={names.map((name) => [name, examples[name].name] as const)} value={shown} onChange={setShown} className="w-full max-w-[320px]" />
    </div>
  );
}

export default BeforeAfterDemo;

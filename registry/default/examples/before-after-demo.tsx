"use client";

import { BeforeAfter } from "@/components/ui/before-after";

// Two sample pictures. Use your own instead, in the same shape and size.
export default function BeforeAfterDemo() {
  return (
    <BeforeAfter defaultValue={55} labels={{ name: "Our homepage before and after the redesign" }} className="max-w-[720px]">
      <BeforeAfter.After>
        <img src="https://twiddlekit.dev/demos/shop-now.webp" alt="The new homepage" />
        <BeforeAfter.Label>After</BeforeAfter.Label>
      </BeforeAfter.After>
      <BeforeAfter.Before>
        <img src="https://twiddlekit.dev/demos/shop-then.webp" alt="The old homepage" />
        <BeforeAfter.Label>Before</BeforeAfter.Label>
      </BeforeAfter.Before>
      <BeforeAfter.Grip />
    </BeforeAfter>
  );
}

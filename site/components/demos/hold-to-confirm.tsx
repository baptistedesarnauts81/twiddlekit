"use client";

import * as React from "react";
import { Toggle } from "@/components/site/controls";
import { HoldToConfirm } from "@/components/ui/hold-to-confirm";
import type { DemoProps } from ".";

/** Stands in for a real payment. */
const pay = (works: boolean) => new Promise<void>((done, fail) => setTimeout(works ? done : fail, 1200));

function HoldToConfirmDemo({ controls }: DemoProps) {
  const [works, setWorks] = React.useState(true);
  return (
    <div className="flex w-full flex-col items-center gap-3">
      <HoldToConfirm resetAfter={2200} className="w-full max-w-[280px] inset-ring-transparent">
        <HoldToConfirm.Label>Hold to publish</HoldToConfirm.Label>
        <HoldToConfirm.Done>Published</HoldToConfirm.Done>
      </HoldToConfirm>
      <HoldToConfirm onConfirm={() => pay(works)} resetAfter={2200} className="w-full max-w-[280px] inset-ring-transparent [--hold:color-mix(in_oklab,var(--sale)_64%,var(--foreground))]">
        <HoldToConfirm.Label wait="Paying">Hold to pay $49</HoldToConfirm.Label>
        <HoldToConfirm.Done>Paid</HoldToConfirm.Done>
      </HoldToConfirm>
      <HoldToConfirm resetAfter={2200} className="w-full max-w-[280px] inset-ring-transparent [--hold-foreground:white] [--hold:var(--destructive)]">
        <HoldToConfirm.Label>Hold to delete</HoldToConfirm.Label>
        <HoldToConfirm.Done>Deleted</HoldToConfirm.Done>
      </HoldToConfirm>
      {controls && <div className="mt-3"><Toggle on={!works} onChange={(on) => setWorks(!on)}>Refuse the payment</Toggle></div>}
    </div>
  );
}

export default HoldToConfirmDemo;

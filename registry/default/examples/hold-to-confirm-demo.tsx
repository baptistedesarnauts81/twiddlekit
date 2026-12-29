"use client";

import { HoldToConfirm } from "@/components/ui/hold-to-confirm";

export default function HoldToConfirmDemo() {
  return (
    <HoldToConfirm onConfirm={() => console.log("Published")} resetAfter={2400}>
      <HoldToConfirm.Label>Hold to publish</HoldToConfirm.Label>
      <HoldToConfirm.Done>Published</HoldToConfirm.Done>
    </HoldToConfirm>
  );
}

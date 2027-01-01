"use client";

import * as React from "react";
import { Choice } from "@/components/site/controls";
import { useGo } from "@/components/site/go";
import { AddressFix } from "@/components/ui/address-fix";
import { pages } from "@/content/pages";
import type { DemoProps } from ".";

const addresses = { typo: "/components/flp-dosts", moved: "/ui/2025/stat-card", none: "/wp-admin" };
const names = [["typo", "Typo"], ["moved", "Moved page"], ["none", "No match"]] as const;

function AddressFixDemo({ controls }: DemoProps) {
  const [wrong, setWrong] = React.useState<keyof typeof addresses>("typo"), go = useGo();
  return (
    <div className="grid w-full max-w-[440px] grid-cols-[minmax(0,1fr)] justify-items-center gap-5">
      <AddressFix key={wrong} address={addresses[wrong]} pages={pages} onGo={({ href }) => go(href)}>
        <AddressFix.Status />
        <AddressFix.Field />
        <AddressFix.Matches />
      </AddressFix>
      {controls && <Choice label="What is wrong with the address" items={names} value={wrong} onChange={setWrong} className="w-full max-w-[340px]" />}
    </div>
  );
}

export default AddressFixDemo;

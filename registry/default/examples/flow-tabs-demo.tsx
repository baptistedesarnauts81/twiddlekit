"use client";

import { FlowTabs } from "@/components/ui/flow-tabs";

const orders = [
  ["#1042", "Notebook, dotted", "$18"],
  ["#1041", "Desk lamp", "$64"],
  ["#1040", "Two mugs", "$27"],
];

export default function FlowTabsDemo() {
  return (
    <FlowTabs defaultValue="overview" className="max-w-[400px] rounded-3xl border bg-card p-4 text-card-foreground">
      <FlowTabs.List className="w-full">
        <FlowTabs.Tab value="overview">Overview</FlowTabs.Tab>
        <FlowTabs.Tab value="orders">Orders</FlowTabs.Tab>
        <FlowTabs.Tab value="notes">Notes</FlowTabs.Tab>
      </FlowTabs.List>
      <FlowTabs.Panels>
        <FlowTabs.Panel value="overview" className="px-2 pb-1">
          <p className="text-[42px] font-semibold leading-tight tracking-tight">$109</p>
          <p className="text-[15px] text-muted-foreground">Three orders today, all paid.</p>
        </FlowTabs.Panel>
        <FlowTabs.Panel value="orders" className="px-2 pb-1">
          <ul className="grid gap-2.5 text-[15px]">
            {orders.map(([id, name, price]) => (
              <li key={id} className="flex gap-3"><span className="text-muted-foreground">{id}</span>{name}<span className="ml-auto">{price}</span></li>
            ))}
          </ul>
        </FlowTabs.Panel>
        <FlowTabs.Panel value="notes" className="px-2 pb-1 text-[15px] leading-normal">
          The lamp ships in two boxes. Tell the customer that they may not arrive together.
        </FlowTabs.Panel>
      </FlowTabs.Panels>
    </FlowTabs>
  );
}

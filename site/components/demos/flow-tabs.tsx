"use client";

import * as React from "react";
import { Choice } from "@/components/site/controls";
import { FlowTabs } from "@/components/ui/flow-tabs";
import type { DemoProps } from ".";

const orders = [["#1042", "Notebook, dotted", "$18"], ["#1041", "Desk lamp", "$64"], ["#1040", "Two mugs", "$27"]];
const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const card = "rounded-3xl bg-card p-4 text-card-foreground";
const Big = ({ children }: { children: React.ReactNode }) => <p className="text-[42px] font-semibold leading-tight tracking-tight">{children}</p>;

const Few = () => (
  <FlowTabs defaultValue="overview" className={card}>
    <FlowTabs.List className="w-full">
      <FlowTabs.Tab value="overview">Overview</FlowTabs.Tab>
      <FlowTabs.Tab value="orders">Orders</FlowTabs.Tab>
      <FlowTabs.Tab value="notes">Notes</FlowTabs.Tab>
    </FlowTabs.List>
    <FlowTabs.Panels>
      <FlowTabs.Panel value="overview" className="px-2 pb-1"><Big>$109</Big><p className="text-[15px] text-muted-foreground">Three orders today, all paid.</p></FlowTabs.Panel>
      <FlowTabs.Panel value="orders" className="px-2 pb-1">
        <ul className="grid gap-2.5 text-[15px]">
          {orders.map(([id, name, price]) => <li key={id} className="flex gap-3"><span className="text-muted-foreground">{id}</span>{name}<span className="ml-auto">{price}</span></li>)}
        </ul>
      </FlowTabs.Panel>
      <FlowTabs.Panel value="notes" className="px-2 pb-1 text-[15px] leading-normal">The lamp ships in two boxes. Tell the customer that they may not arrive together.</FlowTabs.Panel>
    </FlowTabs.Panels>
  </FlowTabs>
);

const Year = () => (
  <FlowTabs defaultValue="January" className={card}>
    <FlowTabs.List>{months.map((month) => <FlowTabs.Tab key={month} value={month}>{month}</FlowTabs.Tab>)}</FlowTabs.List>
    <FlowTabs.Panels>
      {months.map((month, i) => <FlowTabs.Panel key={month} value={month} className="px-2 pb-1"><Big>{31 - ((i * 7) % 5)}</Big><p className="text-[15px] text-muted-foreground">orders in {month}</p></FlowTabs.Panel>)}
    </FlowTabs.Panels>
  </FlowTabs>
);

function FlowTabsDemo({ controls }: DemoProps) {
  const [count, setCount] = React.useState(3);
  return (
    <div className="flex w-full min-w-0 max-w-[400px] flex-col items-center gap-4">
      {/* As high as the tallest panel, so the page stays still. */}
      <div className="min-h-[196px] w-full">{count === 3 ? <Few /> : <Year />}</div>
      {controls && <Choice label="Tabs" items={[[3, "3 tabs"], [12, "12 tabs"]]} value={count} onChange={setCount} className="w-full max-w-[280px]" />}
    </div>
  );
}

export default FlowTabsDemo;

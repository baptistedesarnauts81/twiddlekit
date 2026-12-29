"use client";

import * as React from "react";
import { Choice } from "@/components/site/controls";
import { PoliteLogos } from "@/components/ui/polite-logos";
import type { DemoProps } from ".";

// All of these companies are made up.
const companies: [name: string, mark: string, font: string][] = [
  ["Moonloaf", "M12 2a10 10 0 1 0 10 10A7 7 0 0 1 12 2z", "font-semibold tracking-tight"],
  ["pebblish", "M8 5c5-4 13 0 13 7s-7 8-12 7S1 15 2 11s3-4 6-6z", "font-medium"],
  ["Fernwobble", "M12 22V9M12 14C6 14 4 10 4 5c5 0 8 3 8 9zm0-3c0-5 3-8 8-8 0 5-3 8-8 8z", "font-serif italic"],
  ["SNOOZELY", "M4 4h16L8 20h12v-4M4 4v4", "text-[0.82em] font-bold tracking-widest"],
  ["Kettlefox", "M3 3l5 4h8l5-4v10l-9 9-9-9z", "font-bold tracking-tight"],
  ["dotsworth", "M6 5v2M18 5v2M6 17v2M18 17v2M12 11v2", "font-mono text-[0.82em]"],
  ["Plumpkin", "M12 6c9-4 13 14 3 15h-6C-1 20 3 2 12 6zm0 0V2", "font-serif font-semibold"],
  ["zigzaggle", "M2 16l5-9 5 9 5-9 5 9", "font-semibold tracking-tighter"],
];
const counts = { "8": companies, "24": [...companies, ...companies, ...companies] };

function PoliteLogosDemo({ controls }: DemoProps) {
  const [count, setCount] = React.useState<"8" | "24">("8");
  const [drift, setDrift] = React.useState<"on" | "off">("on");
  return (
    <div className="flex w-full flex-col items-center gap-5">
      <PoliteLogos labels={{ name: "Made-up customers" }} drift={drift === "on" ? 14 : 0}>
        {counts[count].map(([name, mark, font], i) => (
          <PoliteLogos.Logo key={i}>
            <svg viewBox="0 0 24 24" className="size-[1.4em]" aria-hidden fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={mark} /></svg>
            <span className={font}>{name}</span>
          </PoliteLogos.Logo>
        ))}
      </PoliteLogos>
      {controls && (
        <div className="flex w-full flex-wrap justify-center gap-2">
          <Choice label="How many" items={[["8", "8 logos"], ["24", "24 logos"]] as const} value={count} onChange={setCount} className="w-full max-w-[250px]" />
          <Choice label="Movement" items={[["on", "Drift by"], ["off", "Float in place"]] as const} value={drift} onChange={setDrift} className="w-full max-w-[250px]" />
        </div>
      )}
    </div>
  );
}

export default PoliteLogosDemo;

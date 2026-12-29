"use client";

import { PoliteLogos } from "@/components/ui/polite-logos";

// Made-up companies. Use an <img> or an <svg> of your own instead, with a link around it if you like.
const customers = [
  { name: "Moonloaf", mark: "M12 2a10 10 0 1 0 10 10A7 7 0 0 1 12 2z", font: "font-semibold tracking-tight" },
  { name: "pebblish", mark: "M8 5c5-4 13 0 13 7s-7 8-12 7S1 15 2 11s3-4 6-6z", font: "font-medium" },
  { name: "Fernwobble", mark: "M12 22V9M12 14C6 14 4 10 4 5c5 0 8 3 8 9zm0-3c0-5 3-8 8-8 0 5-3 8-8 8z", font: "font-serif italic" },
  { name: "SNOOZELY", mark: "M4 4h16L8 20h12v-4M4 4v4", font: "text-[0.9em] font-bold tracking-widest" },
  { name: "Kettlefox", mark: "M3 3l5 4h8l5-4v10l-9 9-9-9z", font: "font-bold tracking-tight" },
  { name: "dotsworth", mark: "M6 5v2M18 5v2M6 17v2M18 17v2M12 11v2", font: "font-mono text-[0.9em]" },
  { name: "Plumpkin", mark: "M12 6c9-4 13 14 3 15h-6C-1 20 3 2 12 6zm0 0V2", font: "font-serif font-semibold" },
  { name: "zigzaggle", mark: "M2 16l5-9 5 9 5-9 5 9", font: "font-semibold tracking-tighter" },
];

export default function PoliteLogosDemo() {
  return (
    <PoliteLogos labels={{ name: "Companies that use us" }}>
      {customers.map(({ name, mark, font }) => (
        <PoliteLogos.Logo key={name}>
          <svg viewBox="0 0 24 24" className="size-[1.4em]" aria-hidden fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={mark} /></svg>
          <span className={font}>{name}</span>
        </PoliteLogos.Logo>
      ))}
    </PoliteLogos>
  );
}

"use client";

import { Porthole, type PortholePage } from "@/components/ui/porthole";

// A view is anything that looks like the page. A screenshot works: <img src="/home.webp" alt="" className="w-full" />
const pages: PortholePage[] = [
  {
    href: "/", title: "Home",
    view: (
      <div className="flex h-full flex-col justify-center bg-[#ffd9c7] px-[8vw] text-[#43150a]">
        <p className="text-[9vw] font-semibold leading-none tracking-tight">Bread, baked at six</p>
        <p className="mt-6 text-2xl">Still warm at seven, gone by noon.</p>
      </div>
    ),
  },
  {
    href: "/menu", title: "Menu",
    view: (
      <ul className="grid h-full content-center gap-[2vh] bg-[#164a3b] px-[8vw] text-[5vw] font-semibold leading-tight tracking-tight text-[#e9f5d8]">
        {[["Rye loaf", "$7"], ["Cardamom bun", "$4"], ["Plum tart", "$6"], ["Seeded roll", "$2"]].map(([name, price]) => <li key={name} className="flex justify-between border-b border-current/25 pb-[2vh]"><span>{name}</span><span>{price}</span></li>)}
      </ul>
    ),
  },
  {
    href: "/visit", title: "Visit us",
    view: (
      <div className="flex h-full flex-col justify-center bg-[#2f3fd0] px-[8vw] text-white">
        <p className="text-[8vw] font-semibold leading-none tracking-tight">Come by, it smells good</p>
        <p className="mt-6 text-2xl">Tuesday to Sunday, from seven.</p>
      </div>
    ),
  },
];

// On your own 404 page, leave `onGo` out and the page opens. Here it returns false, to come back out of the hole.
export default function PortholeDemo() {
  return (
    <Porthole pages={pages} onGo={() => new Promise<false>((back) => setTimeout(() => back(false), 1200))}>
      <Porthole.Code />
      <Porthole.Pages />
    </Porthole>
  );
}

"use client";

import * as React from "react";
import { Porthole, type PortholePage } from "@/components/ui/porthole";
import { cn } from "@/lib/utils";
import { useWouldOpen } from "./missing";

// The coffee shop is made up, and its products are drawn on a computer. The photo of the cup is CC0, by Rachel Michetti (scikit-image).
const photo = (name: string) => `/demos/${name}.webp`;

/** The top of each page. `night` is for a dark one. */
function Top({ at, night }: { at?: string; night?: boolean }) {
  return (
    <div className={cn("flex h-16 items-center gap-7 px-5 text-[15px] sm:h-20 sm:px-12", night ? "text-[#f3eee2]" : "text-[#5b4a3f]")}>
      <span className={cn("flex flex-1 items-center gap-2.5 text-lg font-semibold tracking-tight", !night && "text-[#2b1d14]")}><i className={cn("block h-5 w-4 rounded-[3px_3px_6px_6px]", night ? "bg-[#e2a12f]" : "bg-[#c8502d]")} />Thimblewick</span>
      {["Shop", "Journal", "Visit us"].map((one) => <span key={one} className={cn("max-sm:hidden", one === at && "font-medium", one === at && !night && "text-[#2b1d14]")}>{one}</span>)}
      <span className={cn("rounded-full px-4 py-2 text-sm font-medium", night ? "bg-[#f3eee2] text-[#1f3a34]" : "bg-[#2b1d14] text-[#fbf4ea]")}>Bag, 2</span>
    </div>
  );
}

const roasts = [["First Light", "Honey, apricot, black tea", "$17", "#e2a12f"], ["Low Tide", "Cocoa, hazelnut, sea salt", "$16", "#2f7c80"], ["Night Train", "Molasses, plum, dark sugar", "$18", "#3b2a4d"]];
function Home() {
  return (
    <div className="h-full bg-[#fbf4ea] text-[#2b1d14]">
      <Top />
      <div className="mx-5 flex flex-col overflow-hidden rounded-3xl bg-[#efdcc3] sm:mx-12 sm:grid sm:h-[62vh] sm:grid-cols-2">
        <div className="p-7 sm:self-center sm:p-14">
          <p className="text-[clamp(38px,5vw,76px)] font-semibold leading-none tracking-[-.04em]">Roasted Monday, poured by Thursday.</p>
          <p className="mt-5 max-w-[32ch] text-lg leading-7 text-[#5b4a3f]">Three small roasts a week, sent the day they leave the drum.</p>
          <p className="mt-7 inline-block rounded-full bg-[#c8502d] px-6 py-3.5 font-medium text-white">Shop this week</p>
        </div>
        <img src={photo("coffee")} alt="" className="h-[50vh] w-full object-cover max-sm:order-first sm:h-full" />
      </div>
      <div className="mx-5 mt-7 grid grid-cols-2 gap-4 sm:mx-12 sm:grid-cols-3">
        {roasts.map(([name, taste, price, color], i) => (
          <div key={name} className={cn("flex gap-4 rounded-2xl bg-white p-4", i > 1 && "max-sm:hidden")}>
            <i className="h-16 w-12 shrink-0 rounded-lg" style={{ background: color }} />
            <div><p className="font-semibold">{name}</p><p className="text-sm text-[#7a685b] max-sm:hidden">{taste}</p><p className="mt-1 font-medium">{price}</p></div>
          </div>
        ))}
      </div>
    </div>
  );
}

const goods = [["shop-dripper", "Ember dripper", "$34"], ["shop-kettle", "Sage kettle", "$89"], ["shop-mug", "Dipped mug", "$24"], ["shop-beans", "House blend", "$17"]];
function Shop() {
  return (
    <div className="h-full bg-white text-[#2b1d14]">
      <Top at="Shop" />
      <p className="px-5 pt-3 text-[clamp(38px,4.6vw,64px)] font-semibold leading-none tracking-[-.04em] sm:px-12">Everything for a slow cup</p>
      <div className="mt-8 grid grid-cols-2 gap-4 px-5 sm:grid-cols-4 sm:gap-6 sm:px-12">
        {goods.map(([file, name, price]) => (
          <div key={name}>
            <img src={photo(file)} alt="" className="aspect-[4/5] w-full rounded-2xl object-cover" />
            <p className="mt-3 flex justify-between text-[17px] font-medium"><span>{name}</span><span className="text-[#7a685b]">{price}</span></p>
          </div>
        ))}
      </div>
    </div>
  );
}

function Journal() {
  return (
    <div className="h-full bg-[#1f3a34] text-[#f3eee2]">
      <Top at="Journal" night />
      <div className="mx-auto max-w-[760px] px-5 pt-6 sm:pt-12">
        <p className="text-[15px] font-medium text-[#e2a12f]">Journal, four minutes</p>
        <p className="mt-3 text-[clamp(40px,5vw,72px)] font-semibold leading-[1.02] tracking-[-.04em]">How to pour slowly when you are in a hurry</p>
        <p className="mt-6 text-xl leading-8">Boil more water than you need. Pour a little over the paper first, so the cup is warm and the coffee tastes of coffee.</p>
        <p className="mt-5 text-xl leading-8">Then count to thirty. It is the longest part, and the only one that you can’t skip.</p>
        <div className="mt-8 flex gap-4">{["shop-dripper", "shop-mug"].map((file) => <img key={file} src={photo(file)} alt="" className="h-64 w-1/2 rounded-2xl object-cover" />)}</div>
      </div>
    </div>
  );
}

const pages: PortholePage[] = [
  { href: "#home", title: "Home", at: [0.68, 0.42], view: <Home /> },
  { href: "#shop", title: "Shop", view: <Shop /> },
  { href: "#journal", title: "Journal", view: <Journal /> },
];

function PortholeDemo() {
  const { tell, line } = useWouldOpen();
  return (
    <div className="grid w-full max-w-[480px] grid-cols-[minmax(0,1fr)] justify-items-center gap-3">
      <Porthole
        pages={pages}
        onGo={async ({ title }) => {
          await new Promise((done) => setTimeout(done, 1700));
          tell(`On your site you would now be on ${title}`);
          return false; // comes back out of the hole
        }}
      >
        <Porthole.Code />
        <Porthole.Pages />
      </Porthole>
      {line}
    </div>
  );
}

export default PortholeDemo;

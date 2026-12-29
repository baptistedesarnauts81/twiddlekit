"use client";

import * as React from "react";
import { site } from "@/content/site";
import { kits } from "@/content/kits";
import { cn } from "@/lib/utils";
import { ThemeSwitch } from "@/components/ui/theme-switch";
import { Link } from "./link";
import { Palette } from "./palette";
import { useDark } from "./theme";

const focus = "rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60";

/** The logo looks at your pointer, like the people in the visitor jar. */
function Logo() {
  const face = React.useRef<SVGGElement>(null);
  React.useEffect(() => {
    const look = (e: PointerEvent) => {
      const box = face.current?.ownerSVGElement?.getBoundingClientRect();
      if (!box) return;
      const x = e.clientX - box.left - box.width / 2, y = e.clientY - box.top - box.height / 2, far = Math.max(90, Math.hypot(x, y));
      face.current!.style.transform = `translate(${(x / far) * 5}px, ${(y / far) * 5}px)`;
    };
    addEventListener("pointermove", look, { passive: true });
    return () => removeEventListener("pointermove", look);
  }, []);
  return (
    <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden className="text-visitor">
      <circle cx="16" cy="16" r="16" fill="currentColor" />
      <g ref={face} className="transition-transform duration-200 ease-out motion-reduce:transition-none">
        <circle cx="11.6" cy="15" r="4" fill="#fff" /><circle cx="20.4" cy="15" r="4" fill="#fff" />
        <circle cx="12.2" cy="15.4" r="2" fill="#171717" /><circle cx="21" cy="15.4" r="2" fill="#171717" />
      </g>
    </svg>
  );
}

function SiteThemeSwitch() {
  const [dark, setDark] = useDark();
  return <ThemeSwitch checked={dark} onCheckedChange={setDark} className="-mr-1.5 sm:ml-1" />;
}

const nav = "inline-flex h-11 items-center px-4 text-[15px] font-medium hover:bg-muted";

export function Header() {
  return (
    <header className="mx-auto flex h-18 max-w-[1320px] items-center justify-between px-4 sm:px-6">
      <Link href="/" className={cn("flex h-11 items-center gap-2 text-xl sm:gap-2.5 sm:pr-2 font-semibold tracking-tight", focus)}><Logo />{site.name}</Link>
      <nav aria-label="Main" className="flex items-center">
        <Link href="/components" className={cn(nav, focus, "max-sm:px-2 max-[359px]:hidden")}>Components</Link>
        <Link href="/install" className={cn(nav, focus, "max-sm:hidden")}>Install</Link>
        {site.github && <a href={`https://github.com/${site.repo}`} className={cn(nav, focus, "max-sm:hidden")}>GitHub</a>}
        <Palette />
        <SiteThemeSwitch />
      </nav>
    </header>
  );
}

const footLink = "inline-flex min-h-8 items-center rounded-sm text-[15px] text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60 max-sm:min-h-11";

export function Footer() {
  return (
    <footer className="mx-auto mt-24 max-w-[1320px] px-4 pb-12 sm:px-6">
      <div className="flex flex-wrap justify-between gap-x-16 gap-y-10 border-t pt-10">
        <p className="max-w-[34ch] text-muted-foreground">Playful UI components for React. Free under the MIT licence, and yours to change.</p>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-14 gap-y-8">
          {kits.map((kit) => (
            <div key={kit.id}>
              <p className="mb-1 text-[15px] font-medium">{kit.name}</p>
              <ul>{kit.items.map((item) => <li key={item.name}><Link href={`/components/${item.name}`} className={footLink}>{item.title}</Link></li>)}</ul>
            </div>
          ))}
          <div>
            <p className="mb-1 text-[15px] font-medium">Start</p>
            <ul>
              <li><Link href="/components" className={footLink}>All components</Link></li>
              <li><Link href="/install" className={footLink}>Install</Link></li>
              {site.github && <li><a href={`https://github.com/${site.repo}`} className={footLink}>GitHub</a></li>}
              <li><Link href="/privacy" className={footLink}>Privacy</Link></li>
            </ul>
          </div>
        </nav>
      </div>
      <p className="mt-10 text-sm text-muted-foreground">All numbers, names and quotes in the demos are made up, and nothing you type in them is sent. The globe uses map data from Natural Earth.</p>
    </footer>
  );
}

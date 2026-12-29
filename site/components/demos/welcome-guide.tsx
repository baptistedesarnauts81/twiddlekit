"use client";

import * as React from "react";
import { Choice } from "@/components/site/controls";
import { WelcomeGuide } from "@/components/ui/welcome-guide";
import { cn } from "@/lib/utils";
import type { DemoProps } from ".";

const ways = [["shut", "Eyes closed"], ["hands", "Hands"], ["turn", "Turn around"]] as const;
const field = "h-12 w-full rounded-xl border bg-transparent px-4 text-[17px] outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30";

function WelcomeGuideDemo({ controls }: DemoProps) {
  const [shy, setShy] = React.useState<(typeof ways)[number][0]>("shut");
  const [sent, setSent] = React.useState(false);
  const [readable, setReadable] = React.useState(false);
  const password = React.useRef<HTMLInputElement>(null);
  return (
    <div className="flex w-full max-w-[380px] flex-col items-center gap-5">
      <WelcomeGuide shy={shy} mood={sent ? "happy" : "calm"} className="w-full">
        <WelcomeGuide.Character />
        {/* The form goes nowhere, whatever is typed stays in the page. */}
        <form
          className="grid gap-3 rounded-3xl bg-card p-6 pt-7" onInput={() => setSent(false)}
          onSubmit={(e) => { e.preventDefault(); setSent(true); (document.activeElement as HTMLElement | null)?.blur(); }}
        >
          <input name="email" type="email" aria-label="Email" placeholder="Email" autoComplete="off" required className={field} />
          <div className="relative">
            <input ref={password} name="password" type={readable ? "text" : "password"} aria-label="Password" placeholder="Made-up password" autoComplete="new-password" required className={cn(field, "pr-20")} />
            <button
              type="button" aria-pressed={readable} aria-label="Show password" onPointerDown={(e) => e.preventDefault()} onClick={() => { password.current?.focus(); setReadable(!readable); }}
              className="absolute right-1 top-1 h-10 cursor-pointer rounded-lg px-3 text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60"
            >{readable ? "Hide" : "Show"}</button>
          </div>
          <button className="h-12 cursor-pointer rounded-xl bg-primary font-medium text-primary-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60">{sent ? "Account created" : "Create account"}</button>
        </form>
      </WelcomeGuide>
      {controls && <Choice label="What it does for passwords" items={ways} value={shy} onChange={(way) => { setShy(way); setSent(false); password.current?.focus({ preventScroll: true }); }} className="w-full" />}
    </div>
  );
}

export default WelcomeGuideDemo;

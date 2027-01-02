"use client";

import * as React from "react";
import { shortName, site } from "@/content/site";
import { Toggle } from "./controls";
import { setVisitsCounted, visitsAreCounted } from "./visits";

const link = "font-medium text-foreground underline underline-offset-4";
const Part = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="grid gap-3 border-t pt-8 text-[17px] text-muted-foreground"><h2 className="text-2xl font-semibold tracking-tight text-foreground">{title}</h2>{children}</section>
);

const still = () => () => {};
function VisitsSwitch() {
  const before = React.useSyncExternalStore<boolean | null>(still, visitsAreCounted, () => null);
  const [chosen, setChosen] = React.useState<boolean | null>(null);
  const on = chosen ?? before;
  return (
    <div className="flex min-h-11 flex-wrap items-center gap-x-5 gap-y-2">
      {on !== null && (
        <>
          <div className="rounded-full bg-muted p-1"><Toggle on={on} onChange={(next) => { setChosen(next); setVisitsCounted(next); }}>Count my visits and copies</Toggle></div>
          <p role="status" className="text-[15px]">{on ? "" : "Your visits and copies aren't counted, and the cookie is gone."}</p>
        </>
      )}
    </div>
  );
}

export function PrivacyPage() {
  return (
    <main className="mx-auto max-w-[868px] px-4 pt-10 sm:px-6 sm:pt-16">
      <h1 className="text-5xl font-semibold leading-none tracking-[-.04em] sm:text-6xl">Privacy</h1>
      <p className="mb-14 mt-5 max-w-[56ch] text-lg text-muted-foreground">This site counts its visits, and how often each component is copied and installed. There are no accounts and no ads, and what you type or drop into the demos stays on your device.</p>
      <div className="grid max-w-[68ch] grid-cols-1 gap-12">
        <Part title="What is counted">
          <p>For each page you open: its address, the page you came from, whether the browser is run by a program, and a random code that stands for your browser. While a page stays open, it also reports that someone is still there.</p>
          <p>This goes to <a href={new URL(site.visits.src).origin} className={link}>StorePin</a>, the service that does the counting. As with any website, your IP address comes with each request. The pages themselves are hosted by Cloudflare.</p>
        </Part>
        <Part title="Copies and installs">
          <p>When you copy the command, code or prompt of a component, or open its prompt in an app, one is added to that component&apos;s number for the day. The same happens when shadcn&apos;s command line downloads a component from this site.</p>
          <p>Only these totals are kept, at Cloudflare. They hold nothing about you, your device or your project, so nobody can tell who copied or installed something. One install downloads the same file several times. To count it once, your IP address stays in memory for up to ten minutes. It is never stored.</p>
          <p>The switch below also stops the counting of what you copy in this browser. The command line doesn&apos;t know about that switch.{site.github && <> To install without being counted, use <code className="font-mono text-[15px] text-foreground [overflow-wrap:anywhere]">{site.repo}/globe</code> in the command instead of <code className="font-mono text-[15px] text-foreground">{shortName("globe")}</code>, with the name of your component. It then comes from GitHub.</>}</p>
        </Part>
        <Part title="The cookie">
          <p>The random code is kept in a cookie named <code className="font-mono text-[15px] text-foreground">{site.visits.cookie}</code>, for a year after your last visit. It doesn&apos;t contain your name or anything else about you.</p>
          <p>You can turn the counting off. This removes the cookie, and your browser remembers your choice.</p>
          <VisitsSwitch />
        </Part>
        {site.github && (
          <Part title="Questions">
            <p>Ask them <a href={`https://github.com/${site.repo}/issues`} className={link}>on GitHub</a>. Anyone can read what you write there.</p>
          </Part>
        )}
      </div>
    </main>
  );
}

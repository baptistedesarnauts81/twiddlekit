"use client";

import * as React from "react";
import { questions, site } from "@/content/site";
import { Near } from "./near";
import { Wall } from "./wall";

const Parts = React.lazy(() => import("./parts"));
export function HomePage() {
  return (
    <main>
      <div className="mx-auto max-w-[1320px] px-4 sm:px-6">
        <div className="grid gap-6 pb-10 pt-10 sm:pb-12 sm:pt-16 lg:grid-cols-12 lg:items-end">
          <h1 className="text-[clamp(2.75rem,6.4vw,5.25rem)] font-semibold leading-[.98] tracking-[-.045em] lg:col-span-8">UI components made to be twiddled&nbsp;with</h1>
          <p className="max-w-[40ch] text-lg text-muted-foreground lg:col-span-4 lg:pb-2">Go ahead, they all work. {site.github ? "Copy the ones you like into your React project with one shadcn command. They’re free." : "Soon you can copy the ones you like into your React project with one shadcn command, for free."}</p>
        </div>
        <Wall />
      </div>
      <section data-below-wall className="mx-auto grid max-w-[1320px] items-center gap-10 px-4 pt-28 sm:px-6 lg:grid-cols-12 lg:gap-6">
        <div className="lg:col-span-4 lg:pr-6">
          <h2 className="text-4xl font-semibold leading-[1.05] tracking-tight">Take out what you don&apos;t need</h2>
          <p className="mt-4 text-[17px] text-muted-foreground">Most components are a handful of small parts. Leave some out, change their order, or put your own in between. Switch a line off to try it.</p>
        </div>
        <Near room="h-[868px] md:h-[484px]" className="min-w-0 lg:col-span-8"><Parts /></Near>
      </section>
      <section className="mx-auto grid max-w-[1320px] gap-10 px-4 pt-28 sm:px-6 lg:grid-cols-12 lg:gap-6">
        <h2 className="text-4xl font-semibold leading-[1.05] tracking-tight lg:col-span-4">Good to know</h2>
        <dl className="grid gap-x-10 gap-y-9 sm:grid-cols-2 lg:col-span-8">
          {questions.map(([q, a]) => <div key={q}><dt className="text-lg font-semibold tracking-tight">{q}</dt><dd className="mt-1.5 text-muted-foreground">{a}</dd></div>)}
        </dl>
      </section>
    </main>
  );
}

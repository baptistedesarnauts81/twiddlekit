"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { Link } from "./link";

/** Loaded on its own, because Next.js sends what is in this file along with every page. */
const FetchPage = dynamic(() => import("./fetch-page"));

/** For an address that doesn't exist. */
export function MissingPage() {
  return (
    <main className="mx-auto grid max-w-[1320px] grid-cols-[minmax(0,1fr)] gap-x-10 px-4 pt-6 sm:px-6 sm:pt-10 lg:grid-cols-[minmax(0,1fr)_auto]">
      <div>
        <h1 className="text-5xl font-semibold leading-none tracking-[-.04em] sm:text-7xl">This page twiddled off</h1>
        <p className="mt-5 max-w-[62ch] text-lg text-muted-foreground">There is nothing here, but the dog can look for your page.</p>
      </div>
      <p className="self-end max-lg:order-last max-lg:mt-8"><Link href="/components" className="inline-flex h-12 items-center rounded-full bg-primary px-6 font-medium text-primary-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60">See the components</Link></p>
      {/* No room above the yard, so a ball that is thrown high leaves through the edge. */}
      <div className="mt-8 @container overflow-clip rounded-[28px] bg-muted pb-8 sm:mt-10 sm:pb-12 lg:col-span-2">
        {/* The rest of the page already works while the dog is on its way. Its place is kept free: the yard, and 152 px below it. */}
        <React.Suspense fallback={<div aria-hidden className="h-[calc(clamp(170px,42.5cqi,212.5px)+152px)]" />}><FetchPage /></React.Suspense>
      </div>
    </main>
  );
}

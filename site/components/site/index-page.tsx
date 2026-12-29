"use client";

import { kits } from "@/content/kits";
import { site } from "@/content/site";
import { Link } from "./link";

/** Every component by name, for people who know what they are looking for. */
export function IndexPage() {
  return (
    <main className="mx-auto max-w-[1320px] px-4 pt-10 sm:px-6 sm:pt-16">
      <h1 className="text-5xl font-semibold leading-none tracking-[-.04em] sm:text-6xl">Components</h1>
      <p className="mb-14 mt-5 max-w-[56ch] text-lg text-muted-foreground">Animated React components for shadcn and Tailwind CSS. Each page has a live demo, {site.github && "the command to add it, "}its options and its full source.</p>
      <div className="grid gap-14">
        {kits.map((kit) => (
          <section key={kit.id} className="grid grid-cols-1 gap-x-6 border-t pt-8 lg:grid-cols-12">
            <h2 className="mb-4 text-2xl font-semibold tracking-tight lg:col-span-4">{kit.name}</h2>
            <ul className="lg:col-span-8">
              {kit.items.map((item) => (
                <li key={item.name} className="border-b last:border-0">
                  <Link href={`/components/${item.name}`} className="group -mx-4 grid gap-x-6 gap-y-1 rounded-2xl px-4 py-5 outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/60 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
                    <h3 className="text-lg font-semibold tracking-tight">{item.title}</h3>
                    <p className="text-muted-foreground">{item.description}</p>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </main>
  );
}

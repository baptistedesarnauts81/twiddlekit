import type { Metadata } from "next";
import { Link } from "@/components/site/link";

export const metadata: Metadata = { title: { absolute: "Page not found | twiddlekit" }, robots: { index: false } };

export default function NotFound() {
  return (
    <main className="mx-auto max-w-[1320px] px-4 pt-20 sm:px-6 sm:pt-32">
      <h1 className="max-w-[14ch] text-5xl font-semibold leading-none tracking-[-.04em] sm:text-7xl">This page twiddled off</h1>
      <p className="mb-8 mt-5 max-w-[46ch] text-lg text-muted-foreground">There is nothing at this address. The components are all still here.</p>
      <Link href="/components" className="inline-flex h-12 items-center rounded-full bg-primary px-6 font-medium text-primary-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60">See the components</Link>
    </main>
  );
}

"use client";

import { FetchDog } from "@/components/ui/fetch-dog";
import { pages } from "@/content/pages";
import { useGo } from "./go";

/** The dog that brings the pages closest to the address in the browser. Its yard is as wide as the page. */
export default function FetchPage() {
  const go = useGo();
  return (
    <FetchDog pages={pages} onGo={({ href }) => go(href)} className="max-w-none">
      <FetchDog.Yard />
      <FetchDog.Page className="px-4" />
      <FetchDog.Button className="rounded-full px-6" />
    </FetchDog>
  );
}

"use client";

import { useGo } from "@/components/site/go";
import { FetchDog } from "@/components/ui/fetch-dog";
import { pages } from "@/content/pages";

function FetchDogDemo() {
  const go = useGo();
  return (
    <FetchDog address="/components/cabel-car" pages={pages} onGo={({ href }) => go(href)}>
      <FetchDog.Yard />
      <FetchDog.Page />
      <FetchDog.Button />
    </FetchDog>
  );
}

export default FetchDogDemo;

"use client";

import { FetchDog } from "@/components/ui/fetch-dog";

const pages = [
  { href: "/", title: "Home" },
  { href: "/pricing", title: "Pricing" },
  { href: "/docs/installation-guide", title: "Installation guide" },
  { href: "/docs/integrations", title: "Integrations" },
  { href: "/blog/launch-week", title: "Launch week" },
];

// On your own 404 page, leave `address` and `onGo` out: the address is read from the browser, and the link opens.
export default function FetchDogDemo() {
  return (
    <FetchDog address="/docs/instalation-gude" pages={pages} onGo={() => {}}>
      <FetchDog.Yard />
      <FetchDog.Page />
      <FetchDog.Button />
    </FetchDog>
  );
}

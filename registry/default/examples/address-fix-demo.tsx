"use client";

import { AddressFix } from "@/components/ui/address-fix";

const pages = [
  { href: "/", title: "Home" },
  { href: "/pricing", title: "Pricing" },
  { href: "/docs", title: "Documentation" },
  { href: "/docs/installation-guide", title: "Installation guide" },
  { href: "/docs/integrations", title: "Integrations" },
  { href: "/blog/launch-week", title: "Launch week" },
];

// On your own 404 page, leave `address` and `onGo` out: the address is read from the browser, and the links open.
export default function AddressFixDemo() {
  return (
    <AddressFix address="/docs/instalation-gude" pages={pages} onGo={() => {}}>
      <AddressFix.Status />
      <AddressFix.Field />
      <AddressFix.Matches />
    </AddressFix>
  );
}
